package io.github.algibran18.warkrs

import com.zaxxer.hikari.HikariDataSource
import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.crash.waitUntil
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.web.server.LocalServerPort
import java.io.File
import java.net.URI
import java.util.UUID

/** The dashboard and the load report depend on these names. */
@IntegrationTest
class MetricsTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val rowLock: RowLock,
    @Autowired private val dataSource: HikariDataSource,
) {
    @LocalServerPort
    private var port = 0

    @Test
    fun `answers are counted by engine and reason`() {
        val run = campus.startRun(engine = Engine.SAFE)
        val accepted = answers("ACCEPTED")
        val refused = answers("COURSE_ALREADY_TAKEN")
        val repeated = answers("REPEATED")
        val key = UUID.randomUUID()

        assertThat(api.enroll(run, 1, 1, key).status).isEqualTo(201)
        api.enroll(run, 1, 1, key)
        assertThat(api.enroll(run, 1, 1).code).isEqualTo("COURSE_ALREADY_TAKEN")

        assertThat(answers("ACCEPTED") - accepted).isEqualTo(1.0)
        assertThat(answers("COURSE_ALREADY_TAKEN") - refused).isEqualTo(1.0)
        assertThat(answers("REPEATED") - repeated).isEqualTo(1.0)
        assertThat(scrape()).contains("tomcat_threads_busy_threads", "hikaricp_connections_active")
        assertThat(scrape()).contains("http_server_requests_seconds_bucket", """uri="/api/v1/runs/{run}/enrollments"""")
    }

    /** A panel with a wrong name stays empty and shows no error. */
    @Test
    fun `every metric of the dashboard exists`() {
        val run = campus.startRun(engine = Engine.SAFE)
        api.enroll(run, 1, 1)
        val dashboard = File(System.getProperty("krs.compose-file")).resolveSibling("monitoring/grafana/dashboards/war-krs.json")
        val names =
            Regex(
                """\b(?:krs|http|hikaricp|tomcat|process|system)_[a-z_]+""",
            ).findAll(dashboard.readText()).map { it.value }.toSet()

        val published = scrape().lines().map { it.substringBefore("{").substringBefore(" ") }.toSet()
        assertThat(names).contains("krs_busy_answers_total", "krs_transaction_duration_seconds_bucket")
        assertThat(published).containsAll(names)
    }

    /** From the start, so that a missing cause is a zero and not a gap. */
    @Test
    fun `every cause of a BUSY is visible`() {
        for (cause in BusyCause.entries) assertThat(value("krs_busy_answers_total", """cause="$cause"""")).describedAs("$cause").isNotNull()
    }

    @Test
    fun `a transaction is timed for its own engine`() {
        for (engine in Engine.entries) {
            val run = campus.startSimpleRun(engine)
            val before = Engine.entries.associateWith(::timed)

            // Longer than any normal transaction, and the connection is free all the time.
            rowLock
                .whileHeld("SELECT id FROM ${engine.schema}.students WHERE id = 1 FOR UPDATE", waiting = 1, {
                    api.enrollAsync(run, 1, 1, UUID.randomUUID())
                }) { Thread.sleep(300) }
                .join()

            for (other in Engine.entries) {
                val requests = if (other == engine) 1.0 else 0.0
                val (waits, _, transactions, seconds) = timed(other).zip(before.getValue(other)) { now, then -> now - then }
                assertThat(listOf(waits, transactions)).describedAs("$engine, timers of $other").containsOnly(requests)
                if (other == engine) assertThat(seconds).isGreaterThanOrEqualTo(0.3)
            }
        }
        assertThat(scrape()).contains("krs_transaction_duration_seconds_bucket", "krs_connection_wait_seconds_bucket")
    }

    /** The wait is the whole story of this request, so it must not be missing. */
    @Test
    fun `a wait without a connection is timed, too`() {
        val run = campus.startSimpleRun(Engine.SAFE)
        val before = timed(Engine.SAFE)

        val connections = List(20) { dataSource.connection }
        try {
            assertThat(api.enroll(run, 1, 1).code).isEqualTo("BUSY")
        } finally {
            connections.forEach { it.close() }
        }

        val (waits, waited, transactions, _) = timed(Engine.SAFE).zip(before) { now, then -> now - then }
        assertThat(waits to transactions).isEqualTo(1.0 to 0.0)
        assertThat(waited).isGreaterThanOrEqualTo(2.0)
    }

    /** Only the setting. The load report shows what happens when it is too low. */
    @Test
    fun `10,000 students can be connected at the same time`() {
        assertThat(scrape().lines().filter { it.startsWith("tomcat_connections_config_max_connections{") })
            .singleElement()
            .satisfies({ assertThat(it.substringAfterLast(" ").toDouble()).isGreaterThanOrEqualTo(20_000.0) })
    }

    @Test
    fun `the length of the queue is visible`() {
        val run = campus.startRun()

        api.joinQueue(run, 1)

        waitUntil("the admitted student is visible") { value("krs_queue_students", """place="admitted"""") == 1.0 }
        assertThat(value("krs_queue_students", """place="waiting"""")).isZero()
    }

    /** Waits for a connection, their seconds, transactions, and their seconds. */
    private fun timed(engine: Engine): List<Double> =
        listOf("krs_connection_wait_seconds", "krs_transaction_duration_seconds").flatMap { timer ->
            listOf("count", "sum").map { checkNotNull(value("${timer}_$it", """engine="${engine.schema}"""")) }
        }

    private fun answers(name: String) = value("krs_enrollment_answers_total", """answer="$name"""", """engine="safe"""") ?: 0.0

    private fun value(
        metric: String,
        vararg labels: String,
    ): Double? =
        scrape()
            .lines()
            .find { line -> line.startsWith("$metric{") && labels.all { it in line } }
            ?.substringAfterLast(" ")
            ?.toDouble()

    private fun scrape() = URI("http://localhost:$port/actuator/prometheus").toURL().readText()
}
