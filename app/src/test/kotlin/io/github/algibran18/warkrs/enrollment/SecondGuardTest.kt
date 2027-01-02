package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.RowLock
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.dao.DataAccessException
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.jdbc.core.JdbcTemplate
import java.sql.SQLException

/**
 * Guards that another one covers as long as the engine is correct. A test of the engine cannot see that they
 * are missing, so they are tested on their own.
 */
@IntegrationTest
class SecondGuardTest(
    @Autowired private val campus: Campus,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val transaction: EnrollmentTransaction,
    @Autowired private val rowLock: RowLock,
) {
    @BeforeEach
    fun prepare() {
        campus.startSimpleRun(Engine.SAFE)
    }

    @Test
    fun `BR-01 - the table accepts no seat over the capacity and none below zero`() {
        campus.update("UPDATE {schema}.sections SET enrolled_count = 40 WHERE id = 1")

        for (seats in listOf(41, -1)) {
            assertThatThrownBy { campus.update("UPDATE {schema}.sections SET enrolled_count = $seats WHERE id = 1") }
                .isInstanceOf(DataIntegrityViolationException::class.java)
                .hasMessageContaining("capacity_guard")
        }
    }

    @Test
    fun `BR-03 - the table accepts no second active enrollment in a course`() {
        campus.record(1, section = 1)

        assertThatThrownBy { campus.record(1, section = 26) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
            .hasMessageContaining("one_active_course")
        campus.record(2, section = 26)
        campus.update("UPDATE {schema}.enrollments SET cancelled_at = clock_timestamp()")
        campus.record(1, section = 26)
    }

    @Test
    fun `BR-03 - an enrollment cannot name another course than its section`() {
        val wrongCourse =
            """
            INSERT INTO {schema}.enrollments (student_id, section_id, term_id, course_id)
            SELECT 1, id, term_id, course_id + 1 FROM {schema}.sections WHERE id = 1
            """

        assertThatThrownBy { campus.update(wrongCourse) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
            .hasMessageContaining("enrollments_section_id_term_id_course_id_fkey")
        campus.update(wrongCourse.replace("course_id + 1", "course_id"))
    }

    @Test
    fun `BR-08 - the table keeps one answer for a key of a student`() {
        fun answer(student: Int) =
            campus.update(
                """
                INSERT INTO {schema}.idempotent_requests (student_id, idempotency_key, fingerprint, http_status, response)
                VALUES (?, '00000000-0000-0000-0000-000000000001', 'enroll:1', 201, '{}')
                """,
                student,
            )
        answer(student = 1)

        assertThatThrownBy { answer(student = 1) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
            .hasMessageContaining("idempotent_requests_pkey")
        answer(student = 2)
    }

    /** The application also checks this, but only for the run that it knows. */
    @Test
    fun `the table accepts no second active run`() {
        assertThatThrownBy { jdbc.update("INSERT INTO control.runs (engine, seed, students) VALUES ('safe', 1, 100)") }
            .isInstanceOf(DataIntegrityViolationException::class.java)
            .hasMessageContaining("one_active_run")
    }

    /** The limit for a statement would also end the wait, but a second later. */
    @Test
    fun `a wait for a lock ends at the limit for locks`() {
        val lock = "SELECT id FROM safe.students WHERE id = 1 FOR UPDATE"
        lateinit var failure: DataAccessException

        rowLock.whileHeld(lock, waiting = 0, {}) {
            failure = assertThrows { transaction.execute(Engine.SAFE) { jdbc.queryForList(lock) } }
        }

        assertThat((failure.rootCause as SQLException).sqlState).describedAs("lock_not_available").isEqualTo("55P03")
    }
}
