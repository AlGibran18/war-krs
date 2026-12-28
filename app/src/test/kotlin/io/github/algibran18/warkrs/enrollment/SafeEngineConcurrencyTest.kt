package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.RowLock
import io.github.algibran18.warkrs.checker.ViolationChecker
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.CannotCreateTransactionException
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit

/** Closed for more seconds than a clock is set back. */
private const val CLOSE_TERM = "UPDATE {schema}.terms SET closes_at = clock_timestamp() - interval '10 seconds'"

/**
 * Requests that really overlap. The tests hold a row lock until every request waits for something, so
 * the overlap does not depend on luck.
 */
@IntegrationTest
class SafeEngineConcurrencyTest(
    @Autowired private val engine: SafeEngine,
    @Autowired private val campus: Campus,
    @Autowired private val checker: ViolationChecker,
    @Autowired private val rowLock: RowLock,
    @Autowired private val jdbc: JdbcTemplate,
) {
    private val threads = Executors.newCachedThreadPool()

    @BeforeEach
    fun prepare() {
        campus.startSimpleRun(Engine.SAFE)
    }

    @AfterEach
    fun stop() {
        threads.shutdownNow()
        // Otherwise a failed test could still write while the next one prepares its data.
        check(threads.awaitTermination(20, TimeUnit.SECONDS)) { "A thread did not end." }
    }

    @Test
    fun `BR-01 and BR-02 - 200 students get exactly 40 seats`() {
        // The run has 100 students, and this test needs 200.
        campus.update(
            "INSERT INTO {schema}.students (id, student_number, name) OVERRIDING SYSTEM VALUE " +
                "SELECT n, 'X' || n, 'Extra student' FROM generate_series(101, 200) n",
        )
        val start = CyclicBarrier(200)

        val answers =
            (1L..200L)
                .map {
                    enrollLater(it, section = 1) { start.await() }
                }.map { it.get(20, TimeUnit.SECONDS) }

        assertThat(answers.groupingBy { it }.eachCount()).isEqualTo(mapOf("ACCEPTED" to 40, "SECTION_FULL" to 160))
        assertClean()
    }

    @Test
    fun `BR-03 - two sections of the same course at the same time`() {
        assertThat(sendTogether(1, 26)).containsExactlyInAnyOrder("ACCEPTED", "COURSE_ALREADY_TAKEN")
        assertClean()
    }

    @Test
    fun `BR-03 - the same section twice at the same time`() {
        assertThat(sendTogether(1, 1)).containsExactlyInAnyOrder("ACCEPTED", "COURSE_ALREADY_TAKEN")
        assertClean()
    }

    @Test
    fun `BR-04 - two sections at the same time with 21 credits`() {
        (51L..57L).forEach { campus.record(1, it) }

        assertThat(sendTogether(1, 2)).containsExactlyInAnyOrder("ACCEPTED", "CREDIT_LIMIT_EXCEEDED")
        assertClean()
    }

    @Test
    fun `BR-05 - two overlapping sections at the same time`() {
        campus.meeting(1, day = 1, from = "08:00", to = "09:40")
        campus.meeting(2, day = 1, from = "09:00", to = "10:40")

        assertThat(sendTogether(1, 2)).containsExactlyInAnyOrder("ACCEPTED", "SCHEDULE_CONFLICT")
        assertClean()
    }

    @Test
    fun `BR-06 - a request that was checked before the closing may commit after it`() {
        // The closing is compared with a decision a few milliseconds earlier, which means nothing when the clock
        // was set back in between. That does not depend on the engine, so only such an attempt is repeated.
        do {
            campus.startSimpleRun(Engine.SAFE)
            val clockWasSteady =
                whileClockIsWatched {
                    val answer =
                        whileLocked(
                            "SELECT id FROM safe.sections WHERE id = 1 FOR UPDATE",
                            waiting = 1,
                            { listOf(enrollLater(1, section = 1)) },
                        ) {
                            campus.update("UPDATE {schema}.terms SET closes_at = clock_timestamp()")
                        }
                    assertThat(answer).containsExactly("ACCEPTED")
                }
        } while (!clockWasSteady)
        assertClean()

        campus.update(CLOSE_TERM)
        assertThat(enrollLater(2, section = 1).get(10, TimeUnit.SECONDS)).isEqualTo("TERM_CLOSED")
    }

    @Test
    fun `BR-06 - the clock is read after the wait for the student`() {
        val answer =
            whileLocked("SELECT id FROM safe.students WHERE id = 1 FOR UPDATE", waiting = 1, { listOf(enrollLater(1, section = 1)) }) {
                campus.update(CLOSE_TERM)
            }

        assertThat(answer).containsExactly("TERM_CLOSED")
    }

    @Test
    fun `enrolling and cancelling at the same time keeps the seat counter right`() {
        val start = CyclicBarrier(60)
        val permit = Instant.now().plusSeconds(120)

        val cancellations =
            (1L..60L)
                .map { student ->
                    threads.submit(
                        Callable {
                            start.await()
                            (1..5).count {
                                val request = EnrollRequest(student, 1, UUID.randomUUID(), permit)
                                val result = withConnection { engine.enroll(request) }
                                result is EnrollResult.Accepted &&
                                    withConnection {
                                        engine.cancel(
                                            CancelRequest(student, result.enrollmentId, permit),
                                        )
                                    } is CancelResult.Cancelled
                            }
                        },
                    )
                }.sumOf { it.get(30, TimeUnit.SECONDS) }

        assertThat(cancellations).isGreaterThan(40)
        assertClean()
        // Every seat is free again, so 40 students fit and the next one does not.
        val answers = (1L..41L).map { enrollLater(it, section = 1).get(10, TimeUnit.SECONDS) }
        assertThat(answers.count { it == "ACCEPTED" }).isEqualTo(40)
        assertThat(answers.last()).isEqualTo("SECTION_FULL")
    }

    /** Returns false when the clock of PostgreSQL was set back or forward while [block] ran. */
    private fun whileClockIsWatched(block: () -> Unit): Boolean {
        val before = clockOffset()
        block()
        return Duration.between(before, clockOffset()).abs() < Duration.ofMillis(200)
    }

    /** The clock of PostgreSQL without the time that has passed. It stays the same until somebody sets the clock. */
    private fun clockOffset(): Instant {
        val time = checkNotNull(jdbc.queryForObject("SELECT clock_timestamp()", OffsetDateTime::class.java))
        return time.toInstant().minusNanos(System.nanoTime())
    }

    /** Student 1 enrolls in both sections. Neither request can take its seat before both of them wait. */
    private fun sendTogether(
        first: Long,
        second: Long,
    ): List<String> =
        whileLocked(
            "SELECT id FROM safe.sections WHERE id IN ($first, $second) FOR UPDATE",
            waiting = 2,
            { listOf(enrollLater(1, first), enrollLater(1, second)) },
        )

    private fun whileLocked(
        lock: String,
        waiting: Int,
        send: () -> List<Future<String>>,
        meanwhile: () -> Unit = {},
    ): List<String> = rowLock.whileHeld(lock, waiting, send, meanwhile).map { it.get(10, TimeUnit.SECONDS) }

    private fun enrollLater(
        student: Long,
        section: Long,
        before: () -> Unit = {},
    ): Future<String> {
        val request = EnrollRequest(student, section, UUID.randomUUID(), Instant.now().plusSeconds(120))
        return threads.submit(
            Callable {
                before()
                when (val result = withConnection { engine.enroll(request) }) {
                    is EnrollResult.Accepted -> "ACCEPTED"
                    is EnrollResult.Refused -> result.code.name
                    is EnrollResult.Repeated -> error("Every request has a new key.")
                }
            },
        )
    }

    /**
     * These tests use more threads than there are database connections. On a busy computer a thread may wait
     * too long for one. Nothing has happened then, and the student repeats the request, as after a BUSY.
     */
    private fun <T> withConnection(request: () -> T): T {
        while (true) {
            try {
                return request()
            } catch (ex: CannotCreateTransactionException) {
                if (Thread.currentThread().isInterrupted) throw ex
            }
        }
    }

    private fun assertClean() {
        assertThat(checker.check("safe", countsSeats = true).violations.values).containsOnly(0)
    }
}
