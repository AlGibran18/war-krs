package io.github.algibran18.warkrs

import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.crash.waitUntil
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.web.server.LocalServerPort
import java.net.URI
import java.util.UUID

/** The dashboard and the load report depend on these names. */
@IntegrationTest
class MetricsTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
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

    /** From the start, so that a missing cause is a zero and not a gap. */
    @Test
    fun `every cause of a BUSY is visible`() {
        for (cause in BusyCause.entries) assertThat(value("krs_busy_answers_total", """cause="$cause"""")).describedAs("$cause").isNotNull()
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
