package io.github.algibran18.warkrs.rush

import com.zaxxer.hikari.HikariDataSource
import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.api.BusyAnswers
import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.during
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RUSH_SECTIONS
import io.github.algibran18.warkrs.run.RunReport
import io.github.algibran18.warkrs.run.RunService
import io.github.algibran18.warkrs.run.Scenario
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import org.testcontainers.postgresql.PostgreSQLContainer
import tools.jackson.databind.json.JsonMapper
import java.io.File
import java.time.Instant
import java.util.Locale

private const val STUDENTS = 1000
private const val CONCURRENT_STUDENTS = 200

/** The number of runs of the published measurement. Anything smaller is a trial and does not touch docs/results. */
private const val FULL_SIZE = 100
private const val FILE = "phase-9c-busy"

/** One request that got BUSY. Both times are in milliseconds, the first one since the start of the run. */
data class BusyRequest(
    val sentAfter: Long,
    val waited: Long,
)

/** What happened in PostgreSQL and on the computer, to find out why a limit was reached. */
data class Background(
    val startedAt: String,
    val durationMillis: Long,
    val slowestAnswerMillis: Long,
    val longestGapMillis: Long,
    val averageWaits: Map<String, Double>,
    /** Only while at least one request waited that got BUSY in the end. */
    val averageWaitsDuringBusy: Map<String, Double>,
)

data class MeasuredRun(
    val answers: Map<String, Long>,
    val report: RunReport,
    val seats: SeatUse,
    val changedRepeats: Long,
    val busyCauses: Map<BusyCause, Long>,
    val busyRequests: List<BusyRequest>,
    val background: Background,
)

private typealias Runs = Map<Engine, List<MeasuredRun>>

/** Not part of `check`. Run it with `./gradlew rushReport -Pruns=100`. With `-Pwarmup=10`, more runs are not counted. */
@Tag("rush-report")
@IntegrationTest
class RushReportTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val runs: RunService,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val json: JsonMapper,
    @Autowired private val busyAnswers: BusyAnswers,
    @Autowired private val dataSource: HikariDataSource,
    @Autowired private val postgres: PostgreSQLContainer,
) {
    private val repository = File(System.getProperty("krs.repository"))

    @Test
    fun `measure every engine with the same rush`() {
        val count = System.getProperty("krs.runs").toInt()
        val clock = DockerClock(jdbc).apply { checkBefore() }
        val environment = measurementEnvironment(repository, jdbc)
        // The first requests of a new JVM are slow, so at least one run of each engine is not counted.
        val warmUp = Engine.entries.associateWith { mutableListOf<MeasuredRun>() }
        repeat(System.getProperty("krs.warmup").toInt()) {
            for (engine in Engine.entries) warmUp.getValue(engine) += measure(engine, seed = 0, doubleClicks = true)
        }

        val clicked = Engine.entries.associateWith { mutableListOf<MeasuredRun>() }
        val single = Engine.entries.associateWith { mutableListOf<MeasuredRun>() }
        for (seed in 1L..count) {
            // The order of the engines turns around with every seed, so all meet the same condition of the computer.
            val order = if (seed % 2 == 0L) Engine.entries.reversed() else Engine.entries
            for ((doubleClicks, measured) in listOf(true to clicked, false to single)) {
                for (engine in order) {
                    val run = measure(engine, seed, doubleClicks)
                    measured.getValue(engine) += run
                    println(
                        "seed $seed ${engine.schema}, double clicks $doubleClicks: ${run.seats}, violations ${run.report.violations}, BUSY ${run.busyCauses}",
                    )
                }
            }
            clock.check()
        }

        val checked = environment + ("Clock of Docker" to clockError(clock.check()))
        val results = repository.resolve(if (count >= FULL_SIZE) "docs/results" else "load/output/results").apply { mkdirs() }
        val report =
            mapOf(
                "environment" to checked,
                "warmUp" to warmUp,
                "runs" to clicked,
                "runsWithoutDoubleClicks" to single,
                "checkpoints" to postgres.logs.lines().filter { "checkpoint" in it },
            )
        results.resolve("$FILE.json").writeText(json.writeValueAsString(report) + "\n")
        results.resolve("$FILE.md").writeText(markdown(checked, warmUp, clicked, single))

        val safe = clicked.getValue(Engine.SAFE) + single.getValue(Engine.SAFE)
        val unique = clicked.getValue(Engine.NAIVE_UNIQUE) + single.getValue(Engine.NAIVE_UNIQUE)
        val all = (clicked.values + single.values).flatten()
        assertThat(safe.filter(::hasViolation)).isEmpty()
        assertThat(safe.sumOf { it.changedRepeats }).isZero()
        assertThat(unique.sumOf { it.report.violations.getValue("BR-03") }).isZero()
        assertThat(clicked.getValue(Engine.NAIVE).count(::isOversold)).isGreaterThanOrEqualTo(count * 9 / 10)
        assertThat(all.sumOf(::errors)).isZero()
        assertThat(all).allSatisfy { assertThat(it.answers).containsKeys(*RUSH_REFUSALS.toTypedArray()) }
    }

    private fun measure(
        engine: Engine,
        seed: Long,
        doubleClicks: Boolean,
    ): MeasuredRun {
        val run = campus.startRun(seed, STUDENTS, engine)
        val plan = RushPlan.of(Scenario.of(seed, STUDENTS), doubleClicks)
        val startedAt = Instant.now().toString()
        val start = System.nanoTime()
        lateinit var result: RushResult
        lateinit var samples: List<WaitSample>
        val busyCauses =
            busyAnswers.during {
                val (sent, watched) = WaitWatcher(dataSource).watch { Rush(api, CONCURRENT_STUDENTS).send(run, plan) }
                result = sent
                samples = watched
            }
        val durationMillis = millis(System.nanoTime() - start)
        val busy = result.received.filter { it.response?.code == "BUSY" }
        check(busyCauses.values.sum() == busy.size.toLong()) { "A BUSY has no cause in seed $seed: $busyCauses, but ${busy.size} answers" }
        val report = checkNotNull(runs.finish(run))
        check(report.acceptedEnrollments == result.acceptedEnrollments.size) { "Answers and database differ in seed $seed" }
        return MeasuredRun(
            result.answers,
            report,
            readSeatUse(jdbc, engine.schema, RUSH_SECTIONS),
            result.changedRepeats,
            busyCauses,
            busy.map { BusyRequest(millis(it.sentAt - start), millis(it.endedAt - it.sentAt)) }.sortedBy { it.sentAfter },
            Background(
                startedAt,
                durationMillis,
                result.received.maxOf { millis(it.endedAt - it.sentAt) },
                longestGapMillis(samples),
                averageWaits(samples),
                averageWaits(samplesDuring(samples, busy.map { it.sentAt..it.endedAt })),
            ),
        )
    }

    private fun millis(nanos: Long) = nanos / 1_000_000

    private fun hasViolation(run: MeasuredRun) =
        run.report.violations.values
            .any { it > 0 }

    private fun isOversold(run: MeasuredRun) = run.seats.sectionsOverCapacity > 0

    private fun busy(run: MeasuredRun): Long = run.answers["BUSY"] ?: 0

    private fun errors(run: MeasuredRun): Long =
        run.answers
            .filterKeys { it.startsWith("ERROR") }
            .values
            .sum()

    private fun markdown(
        environment: Map<String, String>,
        warmUp: Runs,
        clicked: Runs,
        single: Runs,
    ): String {
        val count = clicked.getValue(Engine.SAFE).size
        val lines =
            listOf(
                "# Causes of `BUSY`: $count rushes each for three engines, with and without double clicks",
                "",
                "Written by `./gradlew rushReport -Pruns=$count`. Every run is in [$FILE.json]($FILE.json).",
                "",
                "The question is which limit the requests reach that get `BUSY`, and what PostgreSQL does at that moment. The engine in " +
                    "the middle runs the code of the naive one, on tables with a unique index for the active courses of a student.",
                "",
                "Each run had $STUDENTS simulated students, up to $CONCURRENT_STUDENTS of them at the same time. All engines got the " +
                    "same requests for seeds 1 to $count, and their order turned around with every seed. A seed repeats the " +
                    "requests, not their exact timing.",
                "",
                "## Causes",
                "",
                "All rushes together. `BUSY` means that there was no definite answer.",
                "",
            ) + causes(clicked, single) +
                listOf(
                    "",
                    "## With double clicks",
                    "",
                    "20% of the attempts are double clicks: the same request twice at the same moment.",
                    "",
                ) + tables(clicked) +
                listOf(
                    "",
                    "Only the safe engine stores its answers. A double click gets two different answers from the others even when " +
                        "nothing else happens at the same moment, so that row is a missing feature and not a race.",
                    "",
                    "## Without double clicks",
                    "",
                    "Every request is sent once.",
                    "",
                ) + tables(single) +
                listOf(
                    "",
                    "## Limits of this measurement",
                    "",
                    "- The load generator and the application shared one computer and one process. This report says nothing about speed.",
                    "- The rush contains no cancellations. Separate concurrent tests cover them.",
                    "- `BUSY` means that there was no definite answer, for example because of a time limit. It counts as " +
                        "a server error, and the simulated students do not repeat it.",
                    "- An accepted double click counts twice under ACCEPTED when the safe engine repeats its answer.",
                    "- During every run, one more connection asked PostgreSQL ten times per second what the others were waiting " +
                        "for. The measurement of Phase 9B had none.",
                    "- Before the first seed, each engine ran seed 0 to warm up the application, here ${warmUp.getValue(
                        Engine.SAFE,
                    ).size} " +
                        "time(s). These runs are not counted. `BUSY` answers in them: " +
                        warmUp.map { "${name(it.key)} ${it.value.sumOf(::busy)}" }.joinToString() + ".",
                    "",
                    "## Environment",
                    "",
                    "| | |",
                    "| --- | --- |",
                ) + environment.map { "| ${it.key} | ${it.value} |" }
        return lines.joinToString("\n", postfix = "\n")
    }

    private fun name(engine: Engine) =
        when (engine) {
            Engine.NAIVE -> "Naive"
            Engine.NAIVE_UNIQUE -> "Naive with a unique index"
            Engine.SAFE -> "Safe"
        }

    /** How often each limit was reached, and what the connections waited for, with and without a BUSY. */
    private fun causes(
        clicked: Runs,
        single: Runs,
    ): List<String> {
        val all = clicked.mapValues { it.value + single.getValue(it.key) }

        fun average(
            list: List<MeasuredRun>,
            wait: String,
            waits: (Background) -> Map<String, Double>,
        ) = "%.1f".format(Locale.ROOT, list.map { waits(it.background)[wait] ?: 0.0 }.average())

        val withBusy = all.mapValues { runs -> runs.value.filter { it.busyRequests.isNotEmpty() } }
        val waits =
            all.values
                .flatten()
                .flatMap { it.background.averageWaits.entries }
                .groupBy({ it.key }, { it.value })
                .mapValues { it.value.sum() }
                .toList()
                .sortedByDescending { it.second }
                .map { it.first }
                .take(8)
        val head = all.keys.joinToString(" | ") { name(it) }
        return listOf("| Cause | $head |", "| --- |" + " ---: |".repeat(all.size)) +
            BusyCause.entries.map { cause ->
                "| `$cause` | ${all.values.joinToString(" | ") { runs -> "${runs.sumOf { it.busyCauses[cause] ?: 0 }}" }} |"
            } +
            "| Slowest answer without a `BUSY` in the run | ${all.values.joinToString(" | ") { runs ->
                "${runs.filter { it.busyRequests.isEmpty() }.maxOfOrNull { it.background.slowestAnswerMillis } ?: "-"} ms"
            }} |" +
            listOf(
                "",
                "Average number of the 20 connections in each state, during all rushes, and only while a request waited that got `BUSY`:",
                "",
                "| State of the connection | ${all.keys.joinToString(" | ") { "${name(it)}, all | ${name(it)}, `BUSY`" }} |",
                "| --- |" + " ---: |".repeat(all.size * 2),
            ) +
            waits.map { wait ->
                "| $wait | " +
                    all.keys.joinToString(" | ") { engine ->
                        average(all.getValue(engine), wait) { it.averageWaits } + " | " +
                            if (withBusy
                                    .getValue(
                                        engine,
                                    ).isEmpty()
                            ) {
                                "-"
                            } else {
                                average(withBusy.getValue(engine), wait) { it.averageWaitsDuringBusy }
                            }
                    } + " |"
            }
    }

    /** The results, the violations, and the answers of all engines. */
    private fun tables(measured: Runs): List<String> {
        fun row(
            name: String,
            value: (List<MeasuredRun>) -> Any,
        ) = "| $name | ${measured.values.joinToString(" | ") { "${value(it)}" }} |"

        fun sum(
            name: String,
            value: (SeatUse) -> Int,
        ) = row(name) { list -> list.sumOf { value(it.seats) } }

        fun header(name: String) =
            listOf("| $name | ${measured.keys.joinToString(" | ", transform = ::name)} |", "| --- |" + " ---: |".repeat(measured.size))

        fun violated(
            list: List<MeasuredRun>,
            rule: String,
        ): String {
            val found = list.map { it.report.violations[rule] ?: return "not used" }
            return "${found.sum()} in ${found.count { it > 0 }} runs"
        }

        val rules =
            measured
                .getValue(Engine.SAFE)
                .first()
                .report.violations.keys
        val codes =
            measured.values
                .flatten()
                .flatMap { it.answers.keys }
                .toSortedSet()
        return header("Result") +
            listOf(
                row("Runs with a violation") { it.count(::hasViolation) },
                row("Runs with a section over capacity") { it.count(::isOversold) },
                row("Runs with more different students than seats in a section") { list ->
                    list.count { it.seats.sectionsWithTooManyStudents > 0 }
                },
                sum("Sections over capacity, all runs") { it.sectionsOverCapacity },
                sum("Enrollments over capacity, all runs") { it.enrollmentsOverCapacity },
                sum("Sections with more different students than seats, all runs") { it.sectionsWithTooManyStudents },
                sum("Different students over capacity, all runs") { it.studentsOverCapacity },
                row("Most enrollments in a section of 40 seats") { list -> list.maxOf { it.seats.mostEnrollmentsInSection } },
                row("Most different students in a section of 40 seats") { list -> list.maxOf { it.seats.mostStudentsInSection } },
                row("Double clicks with two different answers") { list -> list.sumOf { it.changedRepeats } },
                row("Requests") { list -> list.sumOf { it.answers.values.sum() } },
                row("Accepted enrollments") { list -> list.sumOf { it.report.acceptedEnrollments } },
                row("`BUSY` answers") { it.sumOf(::busy) },
                row("Runs with a `BUSY` answer") { list -> list.count { busy(it) > 0 } },
                row("Other server errors") { it.sumOf(::errors) },
                "",
            ) + header("Violations of a rule") + rules.map { rule -> row(rule) { violated(it, rule) } } + "" +
            header("Answer") + codes.map { code -> row(code) { list -> list.sumOf { it.answers[code] ?: 0 } } }
    }
}
