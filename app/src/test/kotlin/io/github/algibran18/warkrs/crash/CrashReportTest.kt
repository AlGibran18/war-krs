package io.github.algibran18.warkrs.crash

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.ApiResponse
import io.github.algibran18.warkrs.checker.ViolationChecker
import io.github.algibran18.warkrs.queue.Permits
import io.github.algibran18.warkrs.run.Scenario
import io.github.algibran18.warkrs.rush.Received
import io.github.algibran18.warkrs.rush.Rush
import io.github.algibran18.warkrs.rush.RushPlan
import io.github.algibran18.warkrs.rush.measurementEnvironment
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.mock.env.MockEnvironment
import tools.jackson.databind.json.JsonMapper
import java.io.File
import java.util.Random
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

private const val STUDENTS = 1000
private const val CONCURRENT_STUDENTS = 200
private const val MAX_REPEATS = 5
private const val FILE = "phase-4-crashes"

private data class Seat(
    val enrollment: Long,
    val student: Long,
    val section: Long,
)

/** One kill. Everything except [killedAfterAccepted] and the counts of the crash itself should be 0. */
data class Crash(
    val component: String,
    val seed: Long,
    /** Accepted answers that the students had received when the kill was ordered. */
    val killedAfterAccepted: Int,
    /** Requests that were on their way at the kill and got no definite answer. Without any, the crash hit nothing. */
    val requestsHit: Int,
    val secondsUntilReady: Double,
    val acceptedBeforeRepeating: Int,
    /** Committed enrollments whose student never got the answer. */
    val committedWithoutAnswer: Int,
    val lostEnrollments: Int,
    val violationsAfterCrash: Map<String, Int>,
    val answersDuringRush: Map<String, Long>,
    val answersDuringRepeat: Map<String, Long>,
    val changedAnswers: Int,
    val requestsWithoutDecision: Int,
    val violationsAtEnd: Map<String, Int>,
    val lostAtEnd: Int,
    /** Enrollments in the table that no student knows of, after every request was repeated. */
    val unknownAtEnd: Int,
) {
    val serverErrors: Long
        get() = (answersDuringRush.entries + answersDuringRepeat.entries).filter { it.key.startsWith("ERROR 5") }.sumOf { it.value }
    val problems: Int
        get() =
            lostEnrollments + lostAtEnd + unknownAtEnd + changedAnswers + requestsWithoutDecision + serverErrors.toInt() +
                violationsAfterCrash.values.sum() + violationsAtEnd.values.sum()
}

/**
 * Kills the application and PostgreSQL during rushes of the safe engine, and compares what the students
 * were told with the tables. Not part of `check`. Run it with `./gradlew crashReport -Pkills=20`.
 */
@Tag("crash-report")
class CrashReportTest {
    private val json = JsonMapper.builder().findAndAddModules().build()
    private val repository = File(System.getProperty("krs.repository"))

    @Test
    fun `an accepted enrollment survives every crash`() {
        val kills = System.getProperty("krs.kills").toInt()
        val secret = "${UUID.randomUUID()}${UUID.randomUUID()}"
        CrashingPostgres().use { postgres ->
            val environment = measurementEnvironment(repository, postgres.jdbc)
            CrashingApplication(postgres, secret).use { application ->
                application.start()
                application.waitUntilReady()
                val port = MockEnvironment().withProperty("local.server.port", "${application.port}")
                val scene = Scene(application, postgres, ApiClient(port, json, Permits(secret)))

                val crashes = mutableListOf<Crash>()
                for (seed in 1L..kills) {
                    for (component in listOf(application, postgres)) {
                        crashes += scene.crash(component, seed).also(::println)
                    }
                }
                save(environment, crashes)

                assertThat(crashes.filter { it.problems > 0 }).isEmpty()
                assertThat(crashes.filter { it.requestsHit == 0 }).describedAs("crashes that hit no request").isEmpty()
            }
        }
    }

    private class Scene(
        private val application: CrashingApplication,
        private val postgres: CrashingPostgres,
        private val api: ApiClient,
    ) {
        private val checker = ViolationChecker(postgres.jdbc)

        fun crash(
            component: Component,
            seed: Long,
        ): Crash {
            val created = api.post("/runs", mapOf("engine" to "safe", "seed" to seed, "students" to STUDENTS))
            check(created.status == 201) { "No run: $created" }
            val run = created.body.path("id").longValue()
            val starting = seats()
            val plan = RushPlan.of(Scenario.of(seed, STUDENTS))

            // A rush has about 2,000 accepted answers, so the kill comes early, in the middle, or late.
            val killAfter = 50 + Random(seed * 31 + component.name.length).nextInt(1500)
            val reached = CompletableFuture<Unit>()
            // While the application is down, the students wait. Thousands of refused connections would only make
            // it likely that one of them takes the port of the application, so that it cannot start again.
            val down = AtomicBoolean()
            val ready = CountDownLatch(1)
            val killer =
                reached.thenApplyAsync {
                    val killedAt = System.nanoTime()
                    try {
                        // The requests on their way are hit, and no student starts a new one.
                        down.set(component == application)
                        component.kill()
                        component.start()
                        application.waitUntilReady()
                    } finally {
                        ready.countDown()
                    }
                    killedAt to (System.nanoTime() - killedAt) / 1e9
                }
            val rush =
                Rush(
                    api,
                    CONCURRENT_STUDENTS,
                    onAccepted = { if (it == killAfter) reached.complete(Unit) },
                    beforeStep = { if (down.get()) ready.await() },
                ).send(run, plan)
            check(reached.isDone) { "The rush of seed $seed ended before $killAfter accepted answers." }
            val (killedAt, seconds) = killer.get(90, TimeUnit.SECONDS)

            val known = mutableMapOf<Pair<Long, UUID>, ApiResponse>()
            var changed = rush.received.count { it.contradicts(known) }
            val acceptedInRush = accepted(known)
            val afterCrash = seats() - starting
            val violationsAfterCrash = checker.check("safe", countsSeats = true).violations

            // Every request once more, and then only the students who still miss a decision.
            var waiting = plan.students
            val repeatAnswers = mutableMapOf<String, Long>()
            repeat(MAX_REPEATS) {
                if (waiting.isEmpty()) return@repeat
                val again = Rush(api, CONCURRENT_STUDENTS).send(run, RushPlan(waiting))
                again.answers.forEach { (answer, count) -> repeatAnswers.merge(answer, count, Long::plus) }
                changed += again.received.count { it.contradicts(known) }
                waiting = waiting.filter { student -> student.requests().any { student.student to it.key !in known } }
            }
            val finished = api.post("/runs/$run/finish")
            check(finished.status == 200) { "The run was not finished: $finished" }
            val atEnd = seats() - starting

            return Crash(
                component = component.name,
                seed = seed,
                killedAfterAccepted = killAfter,
                requestsHit = rush.received.count { it.sentAt < killedAt && !it.isDefinite },
                secondsUntilReady = seconds,
                acceptedBeforeRepeating = acceptedInRush.size,
                committedWithoutAnswer = (afterCrash - acceptedInRush).size,
                lostEnrollments = (acceptedInRush - afterCrash).size,
                violationsAfterCrash = violationsAfterCrash,
                answersDuringRush = rush.answers,
                answersDuringRepeat = repeatAnswers.toSortedMap(),
                changedAnswers = changed,
                requestsWithoutDecision =
                    waiting.sumOf { student ->
                        student
                            .requests()
                            .distinct()
                            .count { student.student to it.key !in known }
                    },
                violationsAtEnd =
                    finished.body
                        .path("violations")
                        .properties()
                        .associate { it.key to it.value.intValue() },
                lostAtEnd = (accepted(known) - atEnd).size,
                unknownAtEnd = (atEnd - accepted(known)).size,
            )
        }

        /** Remembers the first definite answer to each request, and tells whether this one differs from it. */
        private fun Received.contradicts(known: MutableMap<Pair<Long, UUID>, ApiResponse>): Boolean {
            if (!isDefinite) return false
            val answer = checkNotNull(response)
            return known.putIfAbsent(student to request.key, answer).let { it != null && it != answer }
        }

        private fun accepted(known: Map<Pair<Long, UUID>, ApiResponse>): Set<Seat> =
            known
                .filterValues { it.status == 201 }
                .map { (request, answer) ->
                    Seat(answer.body.path("enrollmentId").longValue(), request.first, answer.body.path("sectionId").longValue())
                }.toSet()

        private fun seats(): Set<Seat> =
            postgres.jdbc
                .query("SELECT id, student_id, section_id FROM safe.enrollments WHERE cancelled_at IS NULL") { row, _ ->
                    Seat(row.getLong(1), row.getLong(2), row.getLong(3))
                }.toSet()

        private fun io.github.algibran18.warkrs.rush.StudentPlan.requests() = steps.flatMap { it.requests }
    }

    private fun save(
        environment: Map<String, String>,
        crashes: List<Crash>,
    ) {
        val results = repository.resolve("docs/results").apply { mkdirs() }
        val report = mapOf("environment" to environment, "crashes" to crashes)
        results.resolve("$FILE.json").writeText(json.writeValueAsString(report) + "\n")
        results.resolve("$FILE.md").writeText(markdown(environment, crashes))
    }

    private fun markdown(
        environment: Map<String, String>,
        crashes: List<Crash>,
    ): String {
        val groups = crashes.groupBy { it.component }.values.toList()
        val kills = groups.first().size

        fun row(
            name: String,
            value: (List<Crash>) -> Any,
        ) = "| $name | ${groups.joinToString(" | ") { "${value(it)}" }} |"

        fun range(
            crashes: List<Crash>,
            value: (Crash) -> Int,
        ) = "${crashes.minOf(value)} to ${crashes.maxOf(value)}"

        fun answers(crash: Crash) = crash.answersDuringRush.entries + crash.answersDuringRepeat.entries

        fun silent(answers: Map<String, Long>) = answers.filterKeys { it.startsWith("ERROR no response") }.values.sum()

        val head = "| | ${groups.joinToString(" | ") { it.first().component }} |"
        val line = "| --- |${" ---: |".repeat(groups.size)}"
        val result =
            listOf(
                row("Kills") { it.size },
                row("Kills that hit requests on their way") { list -> list.count { it.requestsHit > 0 } },
                row("**Accepted enrollments lost**") { list -> "**${list.sumOf { it.lostEnrollments + it.lostAtEnd }}**" },
                row("Violations after the restart") { list -> list.sumOf { it.violationsAfterCrash.values.sum() } },
                row("Violations after repeating every request") { list -> list.sumOf { it.violationsAtEnd.values.sum() } },
                row("Definite answers that changed") { list -> list.sumOf { it.changedAnswers } },
                row("Requests without a decision at the end") { list -> list.sumOf { it.requestsWithoutDecision } },
                row("Enrollments that no student knows of at the end") { list -> list.sumOf { it.unknownAtEnd } },
                row("Server errors other than `BUSY`") { list -> list.sumOf { it.serverErrors } },
            )
        val crash =
            listOf(
                row("Accepted answers before the kill, per kill") { list -> range(list) { it.killedAfterAccepted } },
                row("Enrollments accepted before repeating, all kills") { list -> list.sumOf { it.acceptedBeforeRepeating } },
                row("Requests on their way without a definite answer, all kills") { list -> list.sumOf { it.requestsHit } },
                row("Committed, but the student got no answer, all kills") { list -> list.sumOf { it.committedWithoutAnswer } },
                row("Kills with such an enrollment") { list -> list.count { it.committedWithoutAnswer > 0 } },
                row("Seconds until the application was ready again") { list ->
                    val seconds = list.map { it.secondsUntilReady }
                    "%.1f to %.1f".format(java.util.Locale.ROOT, seconds.min(), seconds.max())
                },
                row("`BUSY` answers") { list -> list.sumOf { one -> answers(one).filter { it.key == "BUSY" }.sumOf { it.value } } },
                row("Requests without any response, during the rush") { list -> list.sumOf { silent(it.answersDuringRush) } },
                row("Requests without any response, while repeating") { list -> list.sumOf { silent(it.answersDuringRepeat) } },
            )
        val lines =
            listOf(
                "# Crashes: $kills kills of each component",
                "",
                "Written by `./gradlew crashReport -Pkills=$kills`. Every kill is in [$FILE.json]($FILE.json).",
                "",
                "**${crashes.sumOf { it.lostEnrollments + it.lostAtEnd }} accepted enrollments were lost, and " +
                    "${crashes.count { it.problems > 0 }} of ${crashes.size} crashes led to a problem.**",
                "",
                "Each kill hit a rush of $STUDENTS simulated students, up to $CONCURRENT_STUDENTS at the same time, on the safe " +
                    "engine. The component was started again at once, and the rush went on. While the application was down, the " +
                    "students waited. Then their answers were compared with the table, every request was sent once more with the " +
                    "same key, and the run was finished.",
                "",
                head,
                line,
            ) + result + listOf("", "## The crashes", "", head, line) + crash +
                listOf(
                    "",
                    "A request that was committed without an answer is the hard case: the student cannot know the result. Repeating it " +
                        "with the same key returned the enrollment that already existed.",
                    "",
                    "## Limits of this measurement",
                    "",
                    "- Only processes were killed. The operating system kept running and still wrote its cached data to the disk. This " +
                        "report therefore proves nothing about a power failure or a broken disk.",
                    "- The students, the application, and PostgreSQL shared one computer.",
                    "- The rush contains no cancellations, and no kill happened while a run was created or finished.",
                    "- Redis was not running. It is tested in Phase 5A.",
                    "",
                    "## Environment",
                    "",
                    "| | |",
                    "| --- | --- |",
                ) + environment.map { "| ${it.key} | ${it.value} |" }
        return lines.joinToString("\n", postfix = "\n")
    }
}
