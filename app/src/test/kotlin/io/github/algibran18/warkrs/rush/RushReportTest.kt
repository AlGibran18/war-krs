package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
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

data class MeasuredRun(
    val answers: Map<String, Long>,
    val report: RunReport,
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
    fun `measure the naive engine`() {
        val count = System.getProperty("krs.runs").toInt()
        val environment = environment()
        // The first requests of a new JVM are slow, so one run is not counted. Its answers are still reported.
        val warmUp = measure(seed = 0)

        val measured =
            (1L..count).map { seed ->
                measure(seed).also {
                    println("run $seed: over capacity by ${it.report.seatsOverCapacity} seats, violations ${it.report.violations}")
                }
            }

        val results = repository.resolve("docs/results").apply { mkdirs() }
        val report = mapOf("environment" to environment, "warmUp" to warmUp, "runs" to measured)
        results.resolve("phase-2-naive.json").writeText(json.writeValueAsString(report) + "\n")
        results.resolve("phase-2-naive.md").writeText(markdown(environment, warmUp, measured))

        assertThat(measured.flatMap { it.answers.keys }.filter { it.startsWith("ERROR") }).isEmpty()
        assertThat(measured).allSatisfy { assertThat(it.answers).containsKeys(*RUSH_REFUSALS.toTypedArray()) }
        assertThat(measured.count { it.report.seatsOverCapacity > 0 }).isGreaterThanOrEqualTo(count * 9 / 10)
    }

    private fun measure(seed: Long): MeasuredRun {
        val run = campus.startRun(seed, STUDENTS)
        val result = Rush(api, CONCURRENT_STUDENTS).send(run, RushPlan.of(Scenario.of(seed, STUDENTS)))
        val report = checkNotNull(runs.finish(run))
        check(report.acceptedEnrollments == result.acceptedEnrollments.size) { "Answers and database differ in seed $seed" }
        return MeasuredRun(result.answers, report)
    }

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
        warmUp: MeasuredRun,
        runs: List<MeasuredRun>,
    ): String {
        val reports = runs.map { it.report }
        val overCapacity = reports.count { it.seatsOverCapacity > 0 }
        val rules =
            reports.first().violations.keys.joinToString("\n|") { rule ->
                "| $rule | ${reports.count { it.violations.getValue(rule) > 0 }} | ${reports.sumOf { it.violations.getValue(rule) }} |"
            }
        val answers =
            runs.flatMap { it.answers.entries }.groupBy({ it.key }, { it.value }).toSortedMap().entries.joinToString("\n|") {
                "| ${it.key} | ${it.value.sum()} |"
            }
        val machine = environment.entries.joinToString("\n|") { "| ${it.key} | ${it.value} |" }
        return """
            |# Naive engine: ${runs.size} runs
            |
            |Written by `./gradlew rushReport -Pruns=${runs.size}`. Every run is in [phase-2-naive.json](phase-2-naive.json).
            |
            |**$overCapacity of ${runs.size} runs exceeded the capacity of at least one section.** The fullest section had
            |${reports.maxOf { it.fullestOversoldSection }} students in 40 seats.
            |
            |Each run had $STUDENTS simulated students, up to $CONCURRENT_STUDENTS of them at the same time, and seeds 1 to ${runs.size}.
            |The load generator and the application shared one computer and one process, so this report says
            |nothing about speed.
            |
            |One earlier run with seed 0 warmed up the application and is not counted. It had ${busy(warmUp)} `BUSY`
            |answers. The counted runs had ${runs.sumOf(
            ::busy,
        )}, in ${runs.count { busy(it) > 0 }} of the runs. `BUSY` means that no database
            |connection became free within 2 seconds, so nothing was recorded. It counts as a server error, and
            |the simulated students do not repeat it. The counted runs had ${runs.sumOf(::errors)} other server errors.
            |
            || Rule | Runs with a violation | Violations in all runs |
            || --- | ---: | ---: |
            |$rules
            |
            || Answer | Requests in all runs |
            || --- | ---: |
            |$answers
            |
            || Environment | |
            || --- | --- |
            |$machine
            |
            """.trimMargin()
    }
}
