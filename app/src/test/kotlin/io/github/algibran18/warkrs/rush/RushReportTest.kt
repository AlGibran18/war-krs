package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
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
import tools.jackson.databind.json.JsonMapper
import java.io.File

private const val STUDENTS = 1000
private const val CONCURRENT_STUDENTS = 200

/** The number of runs of the published measurement. Anything smaller is a trial and does not touch docs/results. */
private const val FULL_SIZE = 100
private const val FILE = "phase-7b-rushes"

data class MeasuredRun(
    val answers: Map<String, Long>,
    val report: RunReport,
    val seats: SeatUse,
    val changedRepeats: Long,
)

private typealias Runs = Map<Engine, List<MeasuredRun>>

/** Not part of `check`. Run it with `./gradlew rushReport -Pruns=100`. */
@Tag("rush-report")
@IntegrationTest
class RushReportTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val runs: RunService,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val json: JsonMapper,
) {
    private val repository = File(System.getProperty("krs.repository"))

    @Test
    fun `measure both engines with the same rush`() {
        val count = System.getProperty("krs.runs").toInt()
        val clock = DockerClock(jdbc).apply { checkBefore() }
        val environment = measurementEnvironment(repository, jdbc)
        // The first requests of a new JVM are slow, so one run of each engine is not counted.
        val warmUp = Engine.entries.associateWith { measure(it, seed = 0, doubleClicks = true) }

        val clicked = Engine.entries.associateWith { mutableListOf<MeasuredRun>() }
        val single = Engine.entries.associateWith { mutableListOf<MeasuredRun>() }
        for (seed in 1L..count) {
            // The engines take turns in going first, so both meet the same condition of the computer.
            val order = if (seed % 2 == 0L) Engine.entries.reversed() else Engine.entries
            for ((doubleClicks, measured) in listOf(true to clicked, false to single)) {
                for (engine in order) {
                    val run = measure(engine, seed, doubleClicks)
                    measured.getValue(engine) += run
                    println("seed $seed ${engine.schema}, double clicks $doubleClicks: ${run.seats}, violations ${run.report.violations}")
                }
            }
            clock.check()
        }

        val checked = environment + ("Clock of Docker" to clockError(clock.check()))
        val results = repository.resolve(if (count >= FULL_SIZE) "docs/results" else "load/output/results").apply { mkdirs() }
        val report =
            mapOf("environment" to checked, "warmUp" to warmUp, "runs" to clicked, "runsWithoutDoubleClicks" to single)
        results.resolve("$FILE.json").writeText(json.writeValueAsString(report) + "\n")
        results.resolve("$FILE.md").writeText(markdown(checked, warmUp, clicked, single))

        val safe = clicked.getValue(Engine.SAFE) + single.getValue(Engine.SAFE)
        val all = safe + clicked.getValue(Engine.NAIVE) + single.getValue(Engine.NAIVE)
        assertThat(safe.filter(::hasViolation)).isEmpty()
        assertThat(safe.sumOf { it.changedRepeats }).isZero()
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
        val result = Rush(api, CONCURRENT_STUDENTS).send(run, RushPlan.of(Scenario.of(seed, STUDENTS), doubleClicks))
        val report = checkNotNull(runs.finish(run))
        check(report.acceptedEnrollments == result.acceptedEnrollments.size) { "Answers and database differ in seed $seed" }
        return MeasuredRun(result.answers, report, readSeatUse(jdbc, engine.schema, RUSH_SECTIONS), result.changedRepeats)
    }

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
        warmUp: Map<Engine, MeasuredRun>,
        clicked: Runs,
        single: Runs,
    ): String {
        val columns = listOf(clicked, single).flatMap { listOf(it.getValue(Engine.NAIVE), it.getValue(Engine.SAFE)) }
        val (naive, _, singleNaive) = columns
        val count = naive.size

        fun row(
            name: String,
            value: (List<MeasuredRun>) -> Any,
        ) = "| $name | ${columns.joinToString(" | ") { "${value(it)}" }} |"

        fun sum(
            name: String,
            value: (SeatUse) -> Int,
        ) = row(name) { list -> list.sumOf { value(it.seats) } }

        fun header(name: String) =
            listOf(
                "| $name | Naive | Safe | Naive, no double clicks | Safe, no double clicks |",
                "| --- |" + " ---: |".repeat(4),
            )

        fun violated(
            list: List<MeasuredRun>,
            rule: String,
        ): String {
            val found = list.map { it.report.violations[rule] ?: return "not used" }
            return "${found.sum()} in ${found.count { it > 0 }} runs"
        }

        val violations = columns.filterIndexed { index, _ -> index % 2 == 1 }.sumOf { list -> list.count(::hasViolation) }
        val rules =
            columns[1]
                .first()
                .report.violations.keys
        val codes = columns.flatten().flatMap { it.answers.keys }.toSortedSet()
        val lines =
            listOf(
                "# Both engines: $count rushes each, with and without double clicks",
                "",
                "Written by `./gradlew rushReport -Pruns=$count`. Every run is in [$FILE.json]($FILE.json).",
                "",
                "**The safe engine had a violation in $violations of ${2 * count} runs. The naive engine had sections with more " +
                    "enrollments than seats in ${naive.count(::isOversold)} of $count runs, and in ${singleNaive.count(::isOversold)} " +
                    "of $count runs without double clicks.**",
                "",
                "Each run had $STUDENTS simulated students, up to $CONCURRENT_STUDENTS of them at the same time. Both engines got the " +
                    "same requests for seeds 1 to $count and took turns in going first. A seed repeats the requests, not their exact timing.",
                "",
                "Normally, 20% of the attempts are double clicks: the same request twice at the same moment. The naive engine often " +
                    "saves both, so one student takes two seats of a section. Without double clicks, every request is sent once, and " +
                    "the naive engine shows how many **different** students it puts in a section.",
                "",
            ) + header("") +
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
                    "The naive engine stores no answers. A double click gets two different answers from it even when nothing happens at " +
                        "the same moment, so that row is a missing feature and not a race.",
                    "",
                    "## Violations",
                    "",
                ) + header("Rule") + rules.map { rule -> row(rule) { violated(it, rule) } } +
                listOf(
                    "",
                    "The naive schema has no unique index against repeated courses (BR-03). Many tutorials leave it out, and with it " +
                        "PostgreSQL would stop the second enrollment with an error.",
                    "",
                    "## Answers",
                    "",
                ) + header("Answer") + codes.map { code -> row(code) { list -> list.sumOf { it.answers[code] ?: 0 } } } +
                listOf(
                    "",
                    "An accepted double click counts twice under ACCEPTED when the safe engine repeats its answer.",
                    "",
                    "## Limits of this measurement",
                    "",
                    "- The load generator and the application shared one computer and one process. This report says nothing about speed.",
                    "- The rush contains no cancellations. Separate concurrent tests cover them.",
                    "- `BUSY` means that there was no definite answer, for example because of a time limit. It counts as " +
                        "a server error, and the simulated students do not repeat it.",
                    "- One earlier run of each engine with seed 0 warmed up the application and is not counted. It had " +
                        "${busy(warmUp.getValue(Engine.NAIVE))} `BUSY` answers with the naive engine and " +
                        "${busy(warmUp.getValue(Engine.SAFE))} with the safe engine.",
                    "",
                    "## Environment",
                    "",
                    "| | |",
                    "| --- | --- |",
                ) + environment.map { "| ${it.key} | ${it.value} |" }
        return lines.joinToString("\n", postfix = "\n")
    }
}
