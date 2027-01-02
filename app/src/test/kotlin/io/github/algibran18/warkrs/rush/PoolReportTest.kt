package io.github.algibran18.warkrs.rush

import com.sun.management.OperatingSystemMXBean
import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.crash.CrashingPostgres
import io.github.algibran18.warkrs.crash.CrashingRedis
import io.github.algibran18.warkrs.queue.Permits
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.Scenario
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.mock.env.MockEnvironment
import tools.jackson.databind.json.JsonMapper
import java.io.File
import java.lang.management.ManagementFactory
import java.util.Locale
import java.util.UUID

private const val STUDENTS = 1000
private const val CONCURRENT_STUDENTS = 200

/** Anything smaller is a trial and does not touch docs/results. */
private const val FULL_SIZE = 4
private const val SEEDS_PER_BLOCK = 2
private const val FILE = "phase-9d-pool"

/** One rush. All times are in milliseconds. The engine is timed by the application, the answers by the students. */
data class PoolRun(
    val seed: Long,
    val answers: Map<String, Long>,
    val violations: Map<String, Int>,
    val busyCauses: Map<BusyCause, Long>,
    val duration: Double,
    val medianAnswer: Double,
    val p95Answer: Double,
    val averageConnectionWait: Double,
    val averageTransaction: Double,
    val transactions: Long,
    val medianRoundTrip: Double,
    val garbageCollection: Double,
    /** Logical processors in use, on average. In the same process, the students are part of the first number. */
    val applicationProcessors: Double,
    val studentsProcessProcessors: Double,
    val computerProcessors: Double,
    val postgresProcessors: Double,
    /** Everything in Docker together, with PostgreSQL. */
    val dockerProcessors: Double,
    val averageWaits: Map<String, Double>,
)

data class PoolStart(
    val block: Int,
    val place: Place,
    val size: Int,
    /** Before the first rush, when nothing else happens. */
    val idleRoundTrip: Double,
    /** Used by everything else on the computer, before the first rush. */
    val idleProcessors: Double,
    val warmUp: Map<Engine, PoolRun>,
    val runs: Map<Engine, List<PoolRun>>,
)

/** Not part of `check`. Run it with `./gradlew poolReport -Pblocks=4`. */
@Tag("pool-report")
class PoolReportTest {
    private val json = JsonMapper.builder().findAndAddModules().build()
    private val repository = File(System.getProperty("krs.repository"))
    private val system = ManagementFactory.getOperatingSystemMXBean() as OperatingSystemMXBean
    private val secret = "${UUID.randomUUID()}${UUID.randomUUID()}"

    @Test
    fun `compare the sizes of the connection pool`() {
        val blocks = System.getProperty("krs.blocks").toInt()
        val arguments = System.getProperty("krs.arguments").split(" ").filter { it.isNotBlank() }
        val sizes = System.getProperty("krs.sizes").split(",").map { it.toInt() }
        val variants = Place.entries.flatMap { place -> sizes.map { place to it } }
        val starts = mutableListOf<PoolStart>()
        val trials = repository.resolve("load/output/results").apply { mkdirs() }
        CrashingPostgres().use { postgres ->
            CrashingRedis().use { redis ->
                val clock = DockerClock(postgres.jdbc).apply { checkBefore() }
                val environment =
                    measurementEnvironment(repository, postgres.jdbc) +
                        ("Other programs before the start" to "%.1f logical processors in use".format(Locale.ROOT, processorsInUse()))
                for (block in 1..blocks) {
                    // Every variant is once early and once late, so a computer that gets slower is fair to all.
                    for ((place, size) in if (block % 2 == 0) variants.reversed() else variants) {
                        val pool = listOf("--spring.datasource.hikari.maximum-pool-size=$size")
                        MeasuredApplication.start(place, postgres, redis, secret, pool + arguments).use {
                            starts += Scene(it, postgres).measure(block, place, size)
                        }
                        // A measurement that stops early keeps what it has.
                        trials.resolve("$FILE-unfinished.json").writeText(json.writeValueAsString(starts))
                        clock.check()
                    }
                }
                val checked = environment + ("Clock of Docker" to clockError(clock.check()))
                val results = if (blocks >= FULL_SIZE) repository.resolve("docs/results") else trials
                val report = mapOf("environment" to checked, "arguments" to arguments, "starts" to starts)
                results.resolve("$FILE.json").writeText(json.writeValueAsString(report) + "\n")
                results.resolve("$FILE.md").writeText(PoolReport(starts).markdown(FILE, checked))
            }
        }
        val counted = starts.flatMap { it.runs.values.flatten() }
        assertThat(starts.flatMap { it.runs.getValue(Engine.SAFE) }.flatMap { it.violations.values }).containsOnly(0)
        assertThat(counted.flatMap { it.answers.keys }.filter { it.startsWith("ERROR") }).isEmpty()
    }

    private fun processorsInUse(): Double {
        system.cpuLoad
        Thread.sleep(3_000)
        return system.cpuLoad * system.availableProcessors
    }

    private inner class Scene(
        private val application: MeasuredApplication,
        private val postgres: CrashingPostgres,
    ) {
        private val port = MockEnvironment().withProperty("local.server.port", "${application.port}")
        private val api = ApiClient(port, json, Permits(secret))

        fun measure(
            block: Int,
            place: Place,
            size: Int,
        ): PoolStart {
            val idle = connect().use { connection -> List(100) { roundTripNanos(connection) / 1e6 } }
            val idleProcessors = processorsInUse()
            // The second application of a process calls its pool HikariPool-2.
            val limit = application.metrics().filterKeys { it.startsWith("hikaricp_connections_max{") }.values
            check(limit.toList() == listOf(size.toDouble())) { "The pool has $limit connections, not $size" }
            val order = if (block % 2 == 0) Engine.entries.reversed() else Engine.entries
            // The naive engine is always the first one here, as in the other reports.
            val warmUp = Engine.entries.associateWith { rush(it, seed = 0) }
            val runs = Engine.entries.associateWith { mutableListOf<PoolRun>() }
            for (seed in (block - 1L) * SEEDS_PER_BLOCK + 1..block.toLong() * SEEDS_PER_BLOCK) {
                for (engine in order) runs.getValue(engine) += rush(engine, seed)
            }
            return PoolStart(block, place, size, median(idle), idleProcessors, warmUp, runs).also {
                println(
                    "block $block $place $size: idle processors %.1f, first rush ${warmUp.getValue(
                        Engine.NAIVE,
                    ).answers}".format(idleProcessors),
                )
                for ((engine, list) in runs) {
                    for (run in list) {
                        println(
                            "block $block $place $size ${engine.schema} seed ${run.seed}: %.0f ms, wait %.1f, transaction %.1f, trip %.2f, app %.1f, students %.1f, postgres %.1f, docker %.1f, all %.1f processors, BUSY ${run.busyCauses.values.sum()}"
                                .format(
                                    run.duration,
                                    run.averageConnectionWait,
                                    run.averageTransaction,
                                    run.medianRoundTrip,
                                    run.applicationProcessors,
                                    run.studentsProcessProcessors,
                                    run.postgresProcessors,
                                    run.dockerProcessors,
                                    run.computerProcessors,
                                ),
                        )
                    }
                }
            }
        }

        /** The processor time of the container of PostgreSQL, and of the Linux that runs all containers. */
        private fun dockerSeconds(): List<Double> {
            fun file(path: String) = checkNotNull(postgres.jdbc.queryForObject("SELECT pg_read_file(?)", String::class.java, path)).lines()

            val container = file("/sys/fs/cgroup/cpu.stat").first { it.startsWith("usage_usec ") }.substringAfter(" ").toDouble() / 1e6
            // In hundredths of a second: user, nice, system, idle, waiting for the disk, two kinds of interrupts.
            val linux =
                file("/proc/stat")
                    .first()
                    .split(Regex("\\s+"))
                    .drop(1)
                    .map { it.toDouble() / 100 }
            return listOf(container, linux.take(7).sum() - linux[3] - linux[4])
        }

        private fun connect() = checkNotNull(postgres.jdbc.dataSource).connection

        private fun rush(
            engine: Engine,
            seed: Long,
        ): PoolRun {
            val created = api.post("/runs", mapOf("engine" to engine.schema, "seed" to seed, "students" to STUDENTS))
            check(created.status == 201) { "No run: $created" }
            val run = created.body.path("id").longValue()
            val plan = RushPlan.of(Scenario.of(seed, STUDENTS))

            val before = application.metrics()
            val processBefore = system.processCpuTime
            system.cpuLoad
            val loads = mutableListOf<Double>()
            val dockerBefore = dockerSeconds()
            val start = System.nanoTime()
            val (sent, samples) =
                WaitWatcher(::connect) { loads += system.cpuLoad }.watch { Rush(api, CONCURRENT_STUDENTS).send(run, plan) }
            val nanos = (System.nanoTime() - start).toDouble()
            val process = system.processCpuTime - processBefore
            val (postgresSeconds, dockerSeconds) = dockerSeconds().zip(dockerBefore) { now, then -> now - then }
            val after = application.metrics()

            fun change(metric: String) = (after[metric] ?: 0.0) - (before[metric] ?: 0.0)

            fun timer(name: String) =
                change("${name}_seconds_count{engine=\"${engine.schema}\"}") to change("${name}_seconds_sum{engine=\"${engine.schema}\"}")

            // A rush in which every request stops early would be fast and say nothing.
            check(sent.answers.keys.containsAll(RUSH_REFUSALS + "ACCEPTED")) { "Not a normal rush: ${sent.answers}" }
            val finished = api.post("/runs/$run/finish")
            check(finished.status == 200) { "The run was not finished: $finished" }
            val accepted = finished.body.path("acceptedEnrollments").intValue()
            check(accepted == sent.acceptedEnrollments.size) { "Answers and database differ in seed $seed" }

            val answerTimes = sent.received.map { (it.endedAt - it.sentAt) / 1e6 }.sorted()
            val (waits, waited) = timer("krs_connection_wait")
            val (transactions, held) = timer("krs_transaction_duration")
            val loadsSeen = loads.filter { it >= 0 }
            return PoolRun(
                seed = seed,
                answers = sent.answers,
                violations =
                    finished.body
                        .path("violations")
                        .properties()
                        .associate { it.key to it.value.intValue() },
                busyCauses =
                    BusyCause.entries.associateWith { change("krs_busy_answers_total{cause=\"$it\"}").toLong() }.filterValues {
                        it >
                            0
                    },
                duration = nanos / 1e6,
                medianAnswer = median(answerTimes),
                p95Answer = answerTimes[answerTimes.size * 95 / 100],
                averageConnectionWait = waited / waits * 1000,
                averageTransaction = held / transactions * 1000,
                transactions = transactions.toLong(),
                medianRoundTrip = median(samples.map { it.roundTripNanos / 1e6 }),
                garbageCollection = after.keys.filter { it.startsWith("jvm_gc_pause_seconds_sum") }.sumOf(::change) * 1000,
                applicationProcessors = change("process_cpu_time_ns_total") / nanos,
                studentsProcessProcessors = process / nanos,
                computerProcessors = loadsSeen.average() * system.availableProcessors,
                postgresProcessors = postgresSeconds / nanos * 1e9,
                dockerProcessors = dockerSeconds / nanos * 1e9,
                averageWaits = averageWaits(samples),
            )
        }
    }
}
