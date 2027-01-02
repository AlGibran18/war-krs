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
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

private const val LOCK_STUDENT = "SELECT id FROM safe.students WHERE id = 1 FOR UPDATE"

/** BR-08 to BR-10 over HTTP, because the student must see the same answer and not only the same result. */
@IntegrationTest
class RepeatedRequestTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val checker: ViolationChecker,
    @Autowired private val permits: Permits,
    @Autowired private val rowLock: RowLock,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val dataSource: DataSource,
    @Autowired private val busyAnswers: BusyAnswers,
) {
    private var run = 0L
    private val key = UUID.randomUUID()

    @BeforeEach
    fun prepare() {
        run = campus.startSimpleRun(Engine.SAFE)
    }

    @Test
    fun `BR-08 - the same request 20 times at the same time`() {
        val sent = rowLock.whileHeld(LOCK_STUDENT, waiting = 20, { List(20) { api.enrollAsync(run, 1, 1, key) } })
        val answers = sent.map { it.join() }

        assertThat(answers.map { it.status }).containsOnly(201)
        assertThat(answers.distinct()).hasSize(1)
        assertThat(enrollments()).isEqualTo(1)
        assertClean()
        assertNoLimitsLeftOnConnections()
    }

    @Test
    fun `BR-08 - a refusal is repeated even when the seat is free again`() {
        (2L..41L).forEach { campus.record(it, section = 1) }
        val refused = api.enroll(run, 1, 1, key)
        assertThat(refused.code).isEqualTo("SECTION_FULL")
        val enrollment = checkNotNull(jdbc.queryForObject("SELECT min(id) FROM safe.enrollments", Long::class.java))
        assertThat(api.cancel(run, 2, enrollment).status).isEqualTo(200)

        assertThat(api.enroll(run, 1, 1, key)).isEqualTo(refused)
        assertThat(api.enroll(run, 1, 1).status).isEqualTo(201)
    }

    @Test
    fun `BR-08 - the first answer stays after a cancellation and after the closing`() {
        val first = api.enroll(run, 1, 1, key)
        api.cancel(run, 1, enrollmentId(first))
        assertThat(api.enroll(run, 1, 1, key)).isEqualTo(first)

        campus.update("UPDATE {schema}.terms SET closes_at = clock_timestamp() - interval '10 seconds'")
        assertThat(api.enroll(run, 1, 1, key)).isEqualTo(first)
        assertThat(enrollments()).isZero()
    }

    @Test
    fun `BR-08 - a finished run answers no repeats, and a new run knows no old keys`() {
        assertThat(api.enroll(run, 1, 1, key).status).isEqualTo(201)
        api.post("/runs/$run/finish")
        assertThat(api.enroll(run, 1, 1, key).code).isEqualTo("TERM_CLOSED")

        val next = campus.startSimpleRun(Engine.SAFE)
        assertThat(api.enroll(next, 1, 2, key).status).isEqualTo(201)
    }

    @Test
    fun `BR-09 - the same key for another section is refused`() {
        val first = api.enroll(run, 1, 1, key)

        val other = api.enroll(run, 1, 2, key)

        assertThat(other.status to other.code).isEqualTo(422 to "KEY_REUSED")
        assertThat(api.enroll(run, 1, 1, key)).isEqualTo(first)
        assertThat(enrollments()).isEqualTo(1)
        assertThat(api.enroll(run, 2, 2, key).status).describedAs("another student with the same key").isEqualTo(201)
    }

    @Test
    fun `an expired permit and an unknown section leave the key free`() {
        val expired = permits.sign(Permit(run, 1, Instant.now().minusSeconds(60)))
        assertThat(api.enrollAsync(run, 1, key, expired).join().code).isEqualTo("PERMIT_INVALID")
        assertThat(api.enroll(run, 1, 9999, key).code).isEqualTo("NOT_FOUND")

        assertThat(api.enroll(run, 1, 1, key).status).isEqualTo(201)
    }

    @Test
    fun `BR-10 - the same cancellation 20 times at the same time`() {
        campus.record(2, section = 1)
        val enrollment = enrollmentId(api.enroll(run, 1, 1))

        val sent = rowLock.whileHeld(LOCK_STUDENT, waiting = 20, { List(20) { api.cancelAsync(run, 1, enrollment) } })
        val answers = sent.map { it.join() }

        assertThat(answers.map { it.status }).containsOnly(200)
        assertThat(answers.distinct()).hasSize(1)
        assertThat(seats()).isEqualTo(1)
        assertClean()
    }

    @Test
    fun `an enrollment is undone when its answer cannot be stored`() {
        withTrigger("safe.idempotent_requests", "RAISE EXCEPTION 'simulated failure'") {
            assertThat(api.enroll(run, 1, 1, key).status).isEqualTo(500)
        }

        assertThat(enrollments()).isZero()
        assertThat(seats()).isZero()
        assertThat(api.enroll(run, 1, 1, key).status).isEqualTo(201)
    }

    @Test
    fun `BUSY - a request that waits too long for a lock can be repeated`() {
        lateinit var answer: ApiResponse
        val counted =
            busyAnswers.during {
                val first =
                    rowLock.whileHeld(LOCK_STUDENT, waiting = 1, { api.enrollAsync(run, 1, 1, key) }) {
                        answer = api.enroll(run, 1, 1, key)
                    }
                assertBusy(first.join())
            }

        assertBusy(answer)
        // The limit counts again for every lock. The second request first waits behind the first one, then for the
        // row itself, and so it reaches the limit of the whole statement before its second wait takes 2 seconds.
        assertThat(counted).isEqualTo(mapOf(BusyCause.LOCK_TIMEOUT to 1L, BusyCause.STATEMENT_TIMEOUT to 1L))
        assertThat(api.enroll(run, 1, 1, key).status).isEqualTo(201)
        assertThat(enrollments()).isEqualTo(1)
    }

    @Test
    fun `BUSY - a slow statement is stopped and its seat is returned`() {
        for (engine in Engine.entries) {
            run = campus.startSimpleRun(engine)
            val counted =
                busyAnswers.during {
                    withTrigger("${engine.schema}.enrollments", "PERFORM pg_sleep(20)") {
                        assertBusy(api.enroll(run, 1, 1, key))
                    }
                }
            assertThat(counted).isEqualTo(mapOf(BusyCause.STATEMENT_TIMEOUT to 1L))

            assertThat(enrollments()).isZero()
            assertThat(seats()).isZero()
            assertThat(api.enroll(run, 1, 1, key).status).isEqualTo(201)
        }
    }

    private fun assertBusy(answer: ApiResponse) {
        assertThat(answer.status to answer.code).isEqualTo(503 to "BUSY")
        assertThat(answer.retryAfter).isEqualTo("1")
    }

    private fun assertClean() {
        assertThat(checker.check("safe", countsSeats = true).violations.values).containsOnly(0)
    }

    /** Creating and checking a run use the same connections and may take longer. */
    private fun assertNoLimitsLeftOnConnections() {
        val connections = List(20) { dataSource.connection }
        try {
            for (connection in connections) {
                val limits = "SELECT current_setting('lock_timeout') || ' ' || current_setting('statement_timeout')"
                connection.createStatement().use { statement ->
                    statement.executeQuery(limits).use {
                        it.next()
                        assertThat(it.getString(1)).isEqualTo("0 0")
                    }
                }
            }
        } finally {
            connections.forEach { it.close() }
        }
    }

    private fun withTrigger(
        table: String,
        action: String,
        block: () -> Unit,
    ) {
        jdbc.execute(
            "CREATE FUNCTION control.test_action() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN $action; RETURN NEW; END $$",
        )
        try {
            jdbc.execute("CREATE TRIGGER test_action BEFORE INSERT ON $table FOR EACH ROW EXECUTE FUNCTION control.test_action()")
            block()
        } finally {
            jdbc.execute("DROP FUNCTION control.test_action() CASCADE")
        }
    }

    private fun enrollmentId(answer: ApiResponse) = answer.body.path("enrollmentId").longValue()

    private fun enrollments() = number("SELECT count(*) FROM {schema}.enrollments WHERE cancelled_at IS NULL")

    private fun seats() = number("SELECT enrolled_count FROM {schema}.sections WHERE id = 1")

    private fun number(sql: String) = jdbc.queryForObject(campus.inSchema(sql), Int::class.java)
}
