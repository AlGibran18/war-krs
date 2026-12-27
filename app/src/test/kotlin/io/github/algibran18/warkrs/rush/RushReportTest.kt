package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RunReport
import io.github.algibran18.warkrs.run.RunService
import io.github.algibran18.warkrs.run.Scenario
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.SpringBootVersion
import org.springframework.jdbc.core.JdbcTemplate
import tools.jackson.databind.json.JsonMapper
import java.io.File
import java.lang.management.ManagementFactory
import java.time.Instant
import java.util.concurrent.TimeUnit

private const val STUDENTS = 1000
private const val CONCURRENT_STUDENTS = 200
private const val FILE = "phase-3b-engines"

data class MeasuredRun(
    val answers: Map<String, Long>,
    val report: RunReport,
    val changedRepeats: Long,
)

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
        val environment = environment()
        // The first requests of a new JVM are slow, so one run of each engine is not counted.
        val warmUp = Engine.entries.associateWith { measure(it, seed = 0) }

        val measured = Engine.entries.associateWith { mutableListOf<MeasuredRun>() }
        for (seed in 1L..count) {
            // The engines take turns in going first, so both meet the same condition of the computer.
            val order = if (seed % 2 == 0L) Engine.entries.reversed() else Engine.entries
            for (engine in order) {
                val run = measure(engine, seed)
                measured.getValue(engine) += run
                println("seed $seed ${engine.schema}: ${run.report.seatsOverCapacity} seats over, violations ${run.report.violations}")
            }
        }

        val results = repository.resolve("docs/results").apply { mkdirs() }
        val report = mapOf("environment" to environment, "warmUp" to warmUp, "runs" to measured)
        results.resolve("$FILE.json").writeText(json.writeValueAsString(report) + "\n")
        results.resolve("$FILE.md").writeText(markdown(environment, warmUp, measured))

        val naive = measured.getValue(Engine.NAIVE)
        val safe = measured.getValue(Engine.SAFE)
        assertThat(safe.filter(::hasViolation)).isEmpty()
        assertThat(safe.sumOf { it.changedRepeats }).isZero()
        assertThat(naive.count { it.report.seatsOverCapacity > 0 }).isGreaterThanOrEqualTo(count * 9 / 10)
        assertThat((naive + safe).sumOf(::errors)).isZero()
        assertThat(naive + safe).allSatisfy { assertThat(it.answers).containsKeys(*RUSH_REFUSALS.toTypedArray()) }
    }

    private fun measure(
        engine: Engine,
        seed: Long,
    ): MeasuredRun {
        val run = campus.startRun(seed, STUDENTS, engine)
        val result = Rush(api, CONCURRENT_STUDENTS).send(run, RushPlan.of(Scenario.of(seed, STUDENTS)))
        val report = checkNotNull(runs.finish(run))
        check(report.acceptedEnrollments == result.acceptedEnrollments.size) { "Answers and database differ in seed $seed" }
        return MeasuredRun(result.answers, report, result.changedRepeats)
    }

    private fun hasViolation(run: MeasuredRun) =
        run.report.violations.values
            .any { it > 0 }

    private fun busy(run: MeasuredRun): Long = run.answers["BUSY"] ?: 0

    private fun errors(run: MeasuredRun): Long =
        run.answers
            .filterKeys { it.startsWith("ERROR") }
            .values
            .sum()

    private fun environment(): Map<String, String> {
        val system = ManagementFactory.getOperatingSystemMXBean() as com.sun.management.OperatingSystemMXBean
        val changes = command("git", "status", "--porcelain", "--", "app", "compose.yaml", "gradle").isNotEmpty()
        return linkedMapOf(
            "Date" to Instant.now().toString(),
            "Commit" to command("git", "rev-parse", "HEAD") + if (changes) " with uncommitted changes" else "",
            "Processor" to processor(),
            "Logical processors" to "${Runtime.getRuntime().availableProcessors()}",
            "Memory" to "%.1f GB".format(java.util.Locale.ROOT, system.totalMemorySize / 1024.0 / 1024 / 1024),
            "Operating system" to "${System.getProperty("os.name")} ${System.getProperty("os.version")}",
            "Java" to System.getProperty("java.vm.version"),
            "Spring Boot" to SpringBootVersion.getVersion(),
            "PostgreSQL" to checkNotNull(jdbc.queryForObject("SHOW server_version", String::class.java)) + ", in Docker",
        )
    }

    private fun processor(): String =
        if (System.getProperty("os.name").startsWith("Windows")) {
            val key = "HKLM\\HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0"
            command("reg", "query", key, "/v", "ProcessorNameString").substringAfter("REG_SZ").trim()
        } else {
            val info = File("/proc/cpuinfo").takeIf { it.exists() }?.readLines().orEmpty()
            info.find { it.startsWith("model name") }?.substringAfter(":")?.trim() ?: System.getProperty("os.arch")
        }

    private fun command(vararg command: String): String {
        val process = ProcessBuilder(*command).directory(repository).redirectErrorStream(true).start()
        val output = process.inputStream.bufferedReader().readText()
        check(process.waitFor(10, TimeUnit.SECONDS) && process.exitValue() == 0) { "${command.first()} failed: $output" }
        return output.trim()
    }

    private fun markdown(
        environment: Map<String, String>,
        warmUp: Map<Engine, MeasuredRun>,
        runs: Map<Engine, List<MeasuredRun>>,
    ): String {
        val naive = runs.getValue(Engine.NAIVE)
        val safe = runs.getValue(Engine.SAFE)
        val count = naive.size

        fun both(value: (List<MeasuredRun>) -> Any) = "${value(naive)} | ${value(safe)}"

        fun row(
            name: String,
            value: (List<MeasuredRun>) -> Any,
        ) = "| $name | ${both(value)} |"

        fun violated(
            list: List<MeasuredRun>,
            rule: String,
        ): String {
            if (rule !in list.first().report.violations) return "not used"
            val found = list.map { it.report.violations.getValue(rule) }
            return "${found.sum()} in ${found.count { it > 0 }} runs"
        }

        val summary =
            listOf(
                row("Runs with a violation") { it.count(::hasViolation) },
                row("Runs over capacity") { list -> list.count { it.report.seatsOverCapacity > 0 } },
                row("Seats over capacity, all runs") { list -> list.sumOf { it.report.seatsOverCapacity } },
                row("Double clicks with two different answers") { list -> list.sumOf { it.changedRepeats } },
                row("Requests") { list -> list.sumOf { it.answers.values.sum() } },
                row("Accepted enrollments") { list -> list.sumOf { it.report.acceptedEnrollments } },
                row("`BUSY` answers") { it.sumOf(::busy) },
                row("Runs with a `BUSY` answer") { list -> list.count { busy(it) > 0 } },
                row("Other server errors") { it.sumOf(::errors) },
            )
        val rules =
            safe
                .first()
                .report.violations.keys
                .map { rule -> row(rule) { violated(it, rule) } }
        val answers =
            (naive + safe).flatMap { it.answers.keys }.toSortedSet().map { code ->
                row(code) { list -> list.sumOf { it.answers[code] ?: 0 } }
            }
        val fullest = naive.maxOf { it.report.fullestOversoldSection }
        val lines =
            listOf(
                "# Both engines: $count runs each",
                "",
                "Written by `./gradlew rushReport -Pruns=$count`. Every run is in [$FILE.json]($FILE.json).",
                "",
                "**The safe engine had a violation in ${safe.count(
                    ::hasViolation,
                )} of $count runs. The naive engine exceeded the capacity " +
                    "in ${naive.count { it.report.seatsOverCapacity > 0 }} of $count runs**, with up to $fullest students in 40 seats.",
                "",
                "Each run had $STUDENTS simulated students, up to $CONCURRENT_STUDENTS of them at the same time. Both engines got the " +
                    "same requests for seeds 1 to $count and took turns in going first. A seed repeats the requests, not their exact timing.",
                "",
                "| | Naive | Safe |",
                "| --- | ---: | ---: |",
            ) + summary +
                listOf("", "## Violations", "", "| Rule | Naive | Safe |", "| --- | ---: | ---: |") + rules +
                listOf("", "## Answers", "", "| Answer | Naive | Safe |", "| --- | ---: | ---: |") + answers +
                listOf(
                    "",
                    "An accepted double click counts twice under ACCEPTED when the safe engine repeats its answer.",
                    "",
                    "## Limits of this measurement",
                    "",
                    "- The load generator and the application shared one computer and one process. This report says nothing about speed.",
                    "- The rush contains no cancellations. Separate concurrent tests cover them.",
                    "- `BUSY` means that a time limit was reached and nothing was recorded. It counts as a server error, and the " +
                        "simulated students do not repeat it.",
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
