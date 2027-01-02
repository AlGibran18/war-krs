package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.ApiResponse
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.RowLock
import io.github.algibran18.warkrs.api.BusyAnswers
import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.checker.ViolationChecker
import io.github.algibran18.warkrs.during
import io.github.algibran18.warkrs.queue.Permit
import io.github.algibran18.warkrs.queue.Permits
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.web.server.LocalServerPort
import org.springframework.jdbc.core.JdbcTemplate
import java.net.Socket
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import javax.sql.DataSource

/** A student who gets no definite answer repeats the request with the same key, and nothing is lost or doubled. */
@IntegrationTest
class LostConnectionTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val checker: ViolationChecker,
    @Autowired private val permits: Permits,
    @Autowired private val rowLock: RowLock,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val dataSource: DataSource,
    @Autowired private val busyAnswers: BusyAnswers,
) {
    @LocalServerPort
    private var port = 0
    private var run = 0L
    private val key = UUID.randomUUID()

    @BeforeEach
    fun prepare() {
        run = campus.startSimpleRun(Engine.SAFE)
    }

    @Test
    fun `the response is lost after the commit`() {
        sendWithoutReadingTheAnswer { waitUntil("the enrollment is committed") { enrollments().size == 1 } }

        val repeated = api.enroll(run, 1, 1, key)

        assertThat(repeated.status).isEqualTo(201)
        assertRecordedOnce(repeated)
    }

    @Test
    fun `the database connection is lost before the commit`() {
        assertLostConnection {
            rowLock
                .whileHeld("SELECT id FROM safe.students WHERE id = 1 FOR UPDATE", waiting = 1, { api.enrollAsync(run, 1, 1, key) }) {
                    terminate("wait_event_type = 'Lock'")
                }.join()
        }

        assertThat(enrollments()).isEmpty()
        assertRecordedOnce(api.enroll(run, 1, 1, key))
    }

    @Test
    fun `the database connection is lost after the commit, before the application knows`() {
        assertLostConnection { loseConnectionAfterCommit { api.enrollAsync(run, 1, 1, key) } }

        assertThat(enrollments()).describedAs("the enrollment behind the BUSY").hasSize(1)
        assertRecordedOnce(api.enroll(run, 1, 1, key))
    }

    @Test
    fun `the connection is lost after the commit of a cancellation`() {
        campus.record(2, section = 1)
        val enrollment =
            api
                .enroll(run, 1, 1, key)
                .body
                .path("enrollmentId")
                .longValue()

        assertLostConnection { loseConnectionAfterCommit { api.cancelAsync(run, 1, enrollment) } }

        assertThat(api.cancel(run, 1, enrollment).status).isEqualTo(200)
        assertThat(seats()).isEqualTo(1)
        assertClean()
    }

    /** Writes the request to a plain socket and closes it without reading, as if the student lost the network. */
    private fun sendWithoutReadingTheAnswer(beforeClosing: () -> Unit) {
        val body = """{"sectionId": 1}"""
        val permit = permits.sign(Permit(run, 1, Instant.now().plusSeconds(120)))
        val request =
            listOf(
                "POST /api/v1/runs/$run/enrollments HTTP/1.1",
                "Host: localhost",
                "Content-Type: application/json",
                "Content-Length: ${body.length}",
                "X-Queue-Permit: $permit",
                "Idempotency-Key: $key",
                "",
                body,
            ).joinToString("\r\n")
        Socket("localhost", port).use {
            it.getOutputStream().write(request.toByteArray())
            it.getOutputStream().flush()
            beforeClosing()
        }
    }

    /**
     * PostgreSQL commits on its own disk and then waits for a standby that does not exist. The commit is
     * final at that moment, but the application has not heard of it. Ending the connection there gives the
     * one failure that no timing could produce reliably.
     */
    private fun loseConnectionAfterCommit(send: () -> CompletableFuture<ApiResponse>): ApiResponse {
        val stop = AtomicBoolean()
        jdbc.execute("ALTER SYSTEM SET synchronous_standby_names = 'nobody'")
        jdbc.execute("SELECT pg_reload_conf()")
        // The setting works from an unknown moment on. This connection commits until one commit has to wait.
        val probe =
            CompletableFuture.runAsync {
                dataSource.connection.use { connection ->
                    connection.createStatement().use {
                        while (!stop.get()) it.execute("SELECT pg_logical_emit_message(true, 'probe', '')")
                    }
                }
            }
        try {
            waitUntil("a commit waits for the standby") { commitsWaiting() == 1 }
            val probePid = jdbc.queryForObject("SELECT pid FROM pg_stat_activity WHERE wait_event = 'SyncRep'", Int::class.java)
            val sent = send()
            waitUntil("the commit of the request waits, too") { commitsWaiting() == 2 }
            terminate("wait_event = 'SyncRep' AND pid <> $probePid")
            return sent.join()
        } finally {
            stop.set(true)
            jdbc.execute("ALTER SYSTEM RESET synchronous_standby_names")
            jdbc.execute("SELECT pg_reload_conf()")
            probe.get(10, TimeUnit.SECONDS)
        }
    }

    private fun commitsWaiting() = number("SELECT count(*) FROM pg_stat_activity WHERE wait_event = 'SyncRep'")

    private fun terminate(condition: String) {
        val ended = jdbc.queryForList("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE $condition", Boolean::class.java)
        assertThat(ended).containsExactly(true)
    }

    private fun waitUntil(
        what: String,
        condition: () -> Boolean,
    ) {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        while (!condition()) {
            check(System.nanoTime() < deadline) { "Waited too long until $what." }
            Thread.onSpinWait()
        }
    }

    private fun assertLostConnection(send: () -> ApiResponse) {
        val counted =
            busyAnswers.during {
                val answer = send()
                assertThat(answer.status to answer.code).isEqualTo(503 to "BUSY")
                assertThat(answer.retryAfter).isEqualTo("1")
            }
        assertThat(counted).isEqualTo(mapOf(BusyCause.CONNECTION_LOST to 1L))
    }

    private fun assertRecordedOnce(answer: ApiResponse) {
        assertThat(answer.status).isEqualTo(201)
        assertThat(enrollments()).containsExactly(answer.body.path("enrollmentId").longValue())
        assertThat(seats()).isEqualTo(1)
        assertClean()
    }

    private fun assertClean() {
        assertThat(checker.check("safe", countsSeats = true).violations.values).containsOnly(0)
    }

    private fun enrollments() = jdbc.queryForList("SELECT id FROM safe.enrollments WHERE cancelled_at IS NULL", Long::class.java)

    private fun seats() = number("SELECT enrolled_count FROM safe.sections WHERE id = 1")

    private fun number(sql: String) = jdbc.queryForObject(sql, Int::class.java)
}
