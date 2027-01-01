package io.github.algibran18.warkrs.load

import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RUSH_SECTIONS
import io.github.algibran18.warkrs.run.RunReport
import io.github.algibran18.warkrs.run.Scenario
import io.github.algibran18.warkrs.rush.DockerClock
import io.github.algibran18.warkrs.rush.RUSH_REFUSALS
import io.github.algibran18.warkrs.rush.RushPlan
import io.github.algibran18.warkrs.rush.clockError
import io.github.algibran18.warkrs.rush.measurementEnvironment
import io.github.algibran18.warkrs.rush.readSeatUse
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import tools.jackson.databind.json.JsonMapper
import java.io.File
import java.util.Locale

/** The size of the published measurement. Anything smaller is a trial and does not touch docs/results. */
private const val FULL_SIZE = 10_000

/** Not part of `check`. Run it with `./gradlew loadReport -Pruns=6`. */
@Tag("load-report")
class LoadReportTest {
    private val json = JsonMapper.builder().findAndAddModules().build()
    private val repository = File(System.getProperty("krs.repository"))
    private val name = System.getProperty("krs.report")

    @Test
    fun `measure both engines with the same load`() {
        val count = System.getProperty("krs.runs").toInt()
        val settings = RushSettings(System.getProperty("krs.students").toInt())
        val results = repository.resolve(if (settings.students >= FULL_SIZE) "docs/results" else "load/output/results")
        val engines = listOf(Engine.NAIVE, Engine.SAFE)
        val measured = engines.associateWith { mutableListOf<LoadRun>() }

        LoadStack(repository, json).use { stack ->
            stack.start()
            val clock = DockerClock(stack.jdbc).apply { checkBefore() }
            val environment = environment(stack)
            // The first requests of a new JVM are slow, so a shorter run of each engine is not counted. As many
            // students per second arrive as in the full measurement.
            val warmUp = RushSettings(minOf(settings.students, 3000), arrivalSeconds = 18)
            engines.forEach { measure(stack, it, seed = 0, warmUp) }

            for (seed in 1L..count) {
                // The engines take turns in going first, so both meet the same condition of the computer.
                val order = if (seed % 2 == 0L) engines.reversed() else engines
                for (engine in order) {
                    val run = measure(stack, engine, seed, settings)
                    measured.getValue(engine) += run
                    // The next run empties the tables.
                    val replay = readReplay(stack.jdbc, engine.schema, seed, settings.students, RUSH_SECTIONS)
                    write(results.resolve("$name-replay/${engine.schema}-$seed.json"), json.writeValueAsString(replay) + "\n")
                    println("seed $seed ${engine.schema}: p95 ${run.p95} ms, ${run.enrollmentErrors} errors, ${run.report}, ${run.seats}")
                    clock.check()
                }
            }
            val checked = environment + ("Clock of Docker" to clockError(clock.check()))
            val report = mapOf("environment" to checked, "settings" to settings, "runs" to measured)
            write(results.resolve("$name.json"), json.writeValueAsString(report) + "\n")
            write(results.resolve("$name.md"), loadReport(name, checked, settings, measured))
        }

        val runs = measured.values.flatten()
        assertThat(runs).allSatisfy { run ->
            assertThat(run.lostEnrollments).describedAs("lost enrollments").isZero()
            assertThat(run.startedStudents).describedAs("students that k6 started").isEqualTo(settings.students.toLong())
            assertThat(run.finishedStudents).describedAs("students who finished").isEqualTo(settings.students.toLong())
            assertThat(run.answers).containsKeys(*RUSH_REFUSALS.toTypedArray())
        }
        assertThat(measured.getValue(Engine.SAFE)).allSatisfy { run ->
            assertThat(run.report.violations.values).describedAs("violations").containsOnly(0)
            assertThat(run.changedRepeats).describedAs("double clicks with two different answers").isZero()
        }
    }

    private fun measure(
        stack: LoadStack,
        engine: Engine,
        seed: Long,
        settings: RushSettings,
    ): LoadRun {
        val run = stack.createRun(engine.schema, seed, settings.students)
        val start = System.nanoTime()
        val result = stack.sendRush(run, planOf(seed, settings.students), settings)
        val seconds = (System.nanoTime() - start) / 1_000_000_000
        val longestQueue = stack.highest("krs_queue_students{place=\"waiting\"}", seconds).toLong()
        val report = json.treeToValue(stack.finishRun(run), RunReport::class.java)
        val recorded =
            stack.jdbc
                .query("SELECT id FROM ${engine.schema}.enrollments WHERE section_id <= $RUSH_SECTIONS") { row, _ -> row.getLong("id") }
                .toSet()
        return LoadRun.of(result, report, recorded, longestQueue, readSeatUse(stack.jdbc, engine.schema, RUSH_SECTIONS))
    }

    /** The same plan as in the other measurements, in the short form that load/rush.js reads. */
    private fun planOf(
        seed: Long,
        students: Int,
    ) = RushPlan.of(Scenario.of(seed, students)).students.map { plan ->
        mapOf(
            "student" to plan.student,
            "steps" to plan.steps.map { step -> step.requests.map { listOf(it.section, "${it.key}") } },
        )
    }

    private fun environment(stack: LoadStack): Map<String, String> {
        val java = stack.ask("app", "bash", "-c", "java -version 2>&1").lines().last()
        val (processors, memory) = command("docker", "info", "--format", "{{.NCPU}} {{.MemTotal}}").split(" ")
        return measurementEnvironment(repository, stack.jdbc) +
            mapOf(
                "Java" to "$java, in Docker",
                "Redis" to stack.ask("redis", "redis-server", "--version").substringAfter("v=").substringBefore(" ") + ", in Docker",
                "k6" to imageVersion("load/compose.yaml", "grafana/k6") + ", in Docker",
                "Docker" to
                    "$processors processors and %.1f GB for all containers".format(Locale.ROOT, memory.toLong() / 1024.0 / 1024 / 1024),
            )
    }

    private fun imageVersion(
        file: String,
        image: String,
    ) = checkNotNull(Regex("$image:([^@]+)@").find(repository.resolve(file).readText())).groupValues[1]

    private fun command(vararg command: String) =
        ProcessBuilder(*command)
            .start()
            .inputStream
            .bufferedReader()
            .readText()
            .trim()

    private fun write(
        file: File,
        text: String,
    ) {
        file.parentFile.mkdirs()
        file.writeText(text)
    }
}
