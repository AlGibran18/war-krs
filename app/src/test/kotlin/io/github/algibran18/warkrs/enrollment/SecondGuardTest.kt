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

    /** The limit for a statement would also end the wait, but a second later. */
    @Test
    fun `a wait for a lock ends at the limit for locks`() {
        val lock = "SELECT id FROM safe.students WHERE id = 1 FOR UPDATE"
        lateinit var failure: DataAccessException

        rowLock.whileHeld(lock, waiting = 0, {}) {
            failure = assertThrows { transaction.run { jdbc.queryForList(lock) } }
        }

        assertThat((failure.rootCause as SQLException).sqlState).describedAs("lock_not_available").isEqualTo("55P03")
    }
}
