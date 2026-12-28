package io.github.algibran18.warkrs.crash

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.imageFromCompose
import io.github.algibran18.warkrs.queue.Permits
import io.github.algibran18.warkrs.run.Scenario
import io.github.algibran18.warkrs.rush.Rush
import io.github.algibran18.warkrs.rush.RushPlan
import io.github.algibran18.warkrs.rush.StudentQueue
import io.github.algibran18.warkrs.rush.measurementEnvironment
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.mock.env.MockEnvironment
import tools.jackson.databind.json.JsonMapper
import java.io.File
import java.util.Locale
import java.util.Random
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

private const val STUDENTS = 1000

/** More than the 200 places of the queue, so that students have to wait. */
private const val CONCURRENT_STUDENTS = 500

/** Without it, admitted students can be done before Redis has stopped, and nobody would test an old permit. */
private const val THINKING_TIME_MS = 500L
private const val MAX_REPEATS = 5
private const val FILE = "phase-5a-queue"

/** Refusals that no student of this rush should ever get. */
private val UNEXPECTED = setOf("PERMIT_INVALID", "KEY_REUSED", "TERM_CLOSED", "NOT_FOUND", "INVALID_REQUEST")

/** One kill of Redis. Everything that [problems] adds up should be 0. */
data class QueueLoss(
    val seed: Long,
    /** Accepted answers that the students had received when the kill was ordered. */
    val killedAfterAccepted: Int,
    val secondsWithoutRedis: Double,
    /** From the start of Redis until the queue answered again. */
    val secondsUntilQueueWorked: Double,
    /** Accepted answers that arrived while Redis was not running. */
    val acceptedWithoutRedis: Int,
    val studentsWhoWaited: Long,
    val studentsWhoLostTheirPosition: Long,
    val busyAnswersOfTheQueue: Long,
    val queueRequestsWithoutResponse: Long,
    val answers: Map<String, Long>,
    val acceptedEnrollments: Int,
    val lostEnrollments: Int,
    /** Enrollments in the table that no student knows of. */
    val unknownEnrollments: Int,
    val changedAnswers: Int,
    val requestsWithoutDecision: Int,
    val violations: Map<String, Int>,
) {
    val serverErrors: Long get() = answers.filterKeys { it.startsWith("ERROR") }.values.sum()
    val unexpectedRefusals: Long get() = answers.filterKeys { it in UNEXPECTED }.values.sum()
    val problems: Int
        get() =
            lostEnrollments + unknownEnrollments + changedAnswers + requestsWithoutDecision + violations.values.sum() +
                serverErrors.toInt() + unexpectedRefusals.toInt()
}

/**
 * Kills Redis during rushes in which every student goes through the queue. Not part of `check`.
 * Run it with `./gradlew queueReport -Pkills=20`.
 */
@Tag("queue-report")
class QueueReportTest {
    private val json = JsonMapper.builder().findAndAddModules().build()
    private val repository = File(System.getProperty("krs.repository"))

    @Test
    fun `losing Redis does not affect seats`() {
        val kills = System.getProperty("krs.kills").toInt()
        val secret = "${UUID.randomUUID()}${UUID.randomUUID()}"
        CrashingPostgres().use { postgres ->
            CrashingRedis().use { redis ->
                val redisVersion = imageFromCompose("redis").asCanonicalNameString().substringAfter(':').substringBefore('@')
                val environment = measurementEnvironment(repository, postgres.jdbc) + ("Redis" to "$redisVersion, in Docker")
                CrashingApplication(postgres, secret, redis.port).use { application ->
                    application.start()
                    application.waitUntilReady()
                    val port = MockEnvironment().withProperty("local.server.port", "${application.port}")
                    val api = ApiClient(port, json, Permits(secret))

                    val losses = (1L..kills).map { seed -> lose(redis, postgres, api, seed).also(::println) }
                    save(environment, losses)

                    assertThat(losses.filter { it.problems > 0 }).isEmpty()
                    assertThat(losses).allMatch { it.acceptedWithoutRedis > 0 && it.studentsWhoLostTheirPosition > 0 }
                }
            }
        }
    }

    private fun lose(
        redis: CrashingRedis,
        postgres: CrashingPostgres,
        api: ApiClient,
        seed: Long,
    ): QueueLoss {
        val created = api.post("/runs", mapOf("engine" to "safe", "seed" to seed, "students" to STUDENTS))
        check(created.status == 201) { "No run: $created" }
        val run = created.body.path("id").longValue()
        val starting = seats(postgres.jdbc)
        val plan = RushPlan.of(Scenario.of(seed, STUDENTS))

        // A rush has about 2,000 accepted answers. The kill comes in the first half, while many students wait.
        val killAfter = 50 + Random(seed * 31).nextInt(1000)
        val reached = CompletableFuture<Unit>()
        val accepted = AtomicInteger()
        val killer =
            reached.thenApplyAsync {
                redis.kill()
                val killedAt = System.nanoTime()
                val before = accepted.get()
                // Long enough that every waiting student asks at least once while Redis is away.
                TimeUnit.SECONDS.sleep(2)
                val during = accepted.get() - before
                val startedAt = System.nanoTime()
                redis.start()
                waitUntil("the queue works again") { api.queueStatus(run, 1).status != 503 }
                Triple(during, (startedAt - killedAt) / 1e9, (System.nanoTime() - startedAt) / 1e9)
            }
        val queue = StudentQueue(api)
        val rush =
            Rush(
                api,
                CONCURRENT_STUDENTS,
                onAccepted = {
                    accepted.incrementAndGet()
                    if (it == killAfter) reached.complete(Unit)
                },
                beforeStep = { TimeUnit.MILLISECONDS.sleep(THINKING_TIME_MS) },
                queue = queue,
            ).send(run, plan)
        check(reached.isDone) { "The rush of seed $seed ended before $killAfter accepted answers." }
        val (during, secondsWithoutRedis, secondsUntilQueueWorked) = killer.get(90, TimeUnit.SECONDS)

        val log = AnswerLog()
        var changed = log.add(rush.received)
        val answers = rush.answers.toMutableMap()
        // Only the students who still miss a decision, for example after BUSY.
        repeat(MAX_REPEATS) {
            val waiting = plan.students.filter { log.undecided(it) > 0 }
            if (waiting.isEmpty()) return@repeat
            val again = Rush(api, CONCURRENT_STUDENTS, queue = StudentQueue(api)).send(run, RushPlan(waiting))
            again.answers.forEach { (answer, count) -> answers.merge(answer, count, Long::plus) }
            changed += log.add(again.received)
        }
        val finished = api.post("/runs/$run/finish")
        check(finished.status == 200) { "The run was not finished: $finished" }
        val atEnd = seats(postgres.jdbc) - starting

        return QueueLoss(
            seed = seed,
            killedAfterAccepted = killAfter,
            secondsWithoutRedis = secondsWithoutRedis,
            secondsUntilQueueWorked = secondsUntilQueueWorked,
            acceptedWithoutRedis = during,
            studentsWhoWaited = queue.waited.sum(),
            studentsWhoLostTheirPosition = queue.lostPosition.sum(),
            busyAnswersOfTheQueue = queue.busy.sum(),
            queueRequestsWithoutResponse = queue.unanswered.sum(),
            answers = answers.toSortedMap(),
            acceptedEnrollments = log.accepted().size,
            lostEnrollments = (log.accepted() - atEnd).size,
            unknownEnrollments = (atEnd - log.accepted()).size,
            changedAnswers = changed,
            requestsWithoutDecision = plan.students.sumOf(log::undecided),
            violations =
                finished.body
                    .path("violations")
                    .properties()
                    .associate { it.key to it.value.intValue() },
        )
    }

    private fun save(
        environment: Map<String, String>,
        losses: List<QueueLoss>,
    ) {
        val results = repository.resolve("docs/results").apply { mkdirs() }
        val report = mapOf("environment" to environment, "kills" to losses)
        results.resolve("$FILE.json").writeText(json.writeValueAsString(report) + "\n")
        results.resolve("$FILE.md").writeText(markdown(environment, losses))
    }

    private fun markdown(
        environment: Map<String, String>,
        losses: List<QueueLoss>,
    ): String {
        val kills = losses.size

        fun range(value: (QueueLoss) -> Number) = "${losses.minOf { value(it).toLong() }} to ${losses.maxOf { value(it).toLong() }}"

        fun seconds(value: (QueueLoss) -> Double) = "%.1f to %.1f".format(Locale.ROOT, losses.minOf(value), losses.maxOf(value))

        val lines =
            listOf(
                "# Queue: $kills kills of Redis",
                "",
                "Written by `./gradlew queueReport -Pkills=$kills`. Every kill is in [$FILE.json]($FILE.json).",
                "",
                "**${losses.sumOf {
                    it.violations.values.sum()
                }} violations, ${losses.sumOf { it.lostEnrollments }} lost enrollments, and " +
                    "${losses.count { it.problems > 0 }} of $kills kills led to a problem.**",
                "",
                "Each kill hit a rush of $STUDENTS simulated students on the safe engine. Up to $CONCURRENT_STUDENTS of them were there " +
                    "at the same time, for 200 places. Every student joined the queue, asked once per second, thought for " +
                    "$THINKING_TIME_MS ms before each attempt to enroll, and left. Redis stayed away for 2 seconds and came back empty.",
                "",
                "| All $kills kills together | |",
                "| --- | ---: |",
                "| Accepted enrollments | ${losses.sumOf { it.acceptedEnrollments }} |",
                "| **Accepted enrollments lost** | **${losses.sumOf { it.lostEnrollments }}** |",
                "| **Violations** | **${losses.sumOf { it.violations.values.sum() }}** |",
                "| Definite answers that changed | ${losses.sumOf { it.changedAnswers }} |",
                "| Requests without a decision at the end | ${losses.sumOf { it.requestsWithoutDecision }} |",
                "| Enrollments that no student knows of | ${losses.sumOf { it.unknownEnrollments }} |",
                "| Valid permits that were refused, and other unexpected refusals | ${losses.sumOf { it.unexpectedRefusals }} |",
                "| Server errors while enrolling, other than `BUSY` | ${losses.sumOf { it.serverErrors }} |",
                "| `BUSY` answers while enrolling | ${losses.sumOf { it.answers["BUSY"] ?: 0 }} |",
                "",
                "| Per kill | |",
                "| --- | ---: |",
                "| Accepted answers before the kill | ${range { it.killedAfterAccepted }} |",
                "| Accepted answers while Redis was away | ${range { it.acceptedWithoutRedis }} |",
                "| Students who had to wait in the queue | ${range { it.studentsWhoWaited }} |",
                "| Students who lost their position and joined again | ${range { it.studentsWhoLostTheirPosition }} |",
                "| `BUSY` answers of the queue | ${range { it.busyAnswersOfTheQueue }} |",
                "| Requests to the queue without any response | ${range { it.queueRequestsWithoutResponse }} |",
                "| Seconds until the queue worked, from the start of Redis | ${seconds { it.secondsUntilQueueWorked }} |",
                "",
                "The $CONCURRENT_STUDENTS students arrive at the same moment, and the computer can refuse some of these connections. " +
                    "A student without a response from the queue tries again after a second. An attempt to enroll without a response " +
                    "counts as a server error.",
                "",
                "## Limits of this measurement",
                "",
                "- Redis was killed, not frozen. A Redis that accepts commands but never answers was not tested.",
                "- After Redis came back empty, more than 200 students could hold a permit. How many was not measured.",
                "- One application instance. A separate test checks the limit of the queue with two.",
                "- The students, the application, PostgreSQL, and Redis shared one computer.",
                "",
                "## Environment",
                "",
                "| | |",
                "| --- | --- |",
            ) + environment.map { "| ${it.key} | ${it.value} |" }
        return lines.joinToString("\n", postfix = "\n")
    }
}
