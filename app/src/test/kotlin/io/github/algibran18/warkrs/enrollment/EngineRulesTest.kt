package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.api.RefusalCode
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.util.UUID

/** One request at a time, every engine must obey every rule. Only a rush may break the naive ones. */
@IntegrationTest
abstract class EngineRulesTest(
    private val engine: EnrollmentEngine,
    private val studentIndex: String,
) {
    @Autowired
    private lateinit var campus: Campus

    @Autowired
    private lateinit var jdbc: JdbcTemplate

    @BeforeEach
    fun prepare() {
        campus.startSimpleRun(engine.engine)
    }

    @Test
    fun `BR-01 and BR-02 - refuses the student after the last seat`() {
        val results = (1L..41L).map { enroll(it, section = 1) }

        assertThat(results.take(40)).containsOnly("ACCEPTED")
        assertThat(results.last()).isEqualTo("SECTION_FULL")
    }

    @Test
    fun `BR-03 - refuses a second section of the same course`() {
        assertThat(enroll(1, section = 1)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 26)).isEqualTo("COURSE_ALREADY_TAKEN")
    }

    @Test
    fun `BR-04 - accepts exactly 24 credits and refuses more`() {
        (51L..57L).forEach { campus.record(1, it) }

        assertThat(enroll(1, section = 1)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 2)).isEqualTo("CREDIT_LIMIT_EXCEEDED")
    }

    @Test
    fun `BR-05 - meetings may touch but not overlap`() {
        campus.meeting(1, day = 1, from = "08:00", to = "09:40")
        campus.meeting(2, day = 1, from = "09:40", to = "11:20")
        campus.meeting(3, day = 1, from = "11:19", to = "12:00")

        assertThat(enroll(1, section = 1)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 2)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 3)).isEqualTo("SCHEDULE_CONFLICT")
    }

    @Test
    fun `BR-05 - the same time on another day is free`() {
        campus.meeting(1, day = 1, from = "08:00", to = "09:40")
        campus.meeting(2, day = 2, from = "08:00", to = "09:40")

        assertThat(enroll(1, section = 1)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 2)).isEqualTo("ACCEPTED")
    }

    @Test
    fun `BR-06 - refuses before the opening and after the closing`() {
        campus.update("UPDATE {schema}.terms SET opens_at = clock_timestamp() + interval '30 minutes'")
        assertThat(enroll(1, section = 1)).isEqualTo("TERM_CLOSED")

        campus.update(
            "UPDATE {schema}.terms SET opens_at = clock_timestamp() - interval '1 hour', closes_at = clock_timestamp() - interval '10 seconds'",
        )
        assertThat(enroll(1, section = 1)).isEqualTo("TERM_CLOSED")
    }

    @Test
    fun `BR-07 - refuses an expired permit`() {
        assertThat(enroll(1, section = 1, permitExpiresAt = Instant.now().minusSeconds(60))).isEqualTo("PERMIT_INVALID")
        assertThat(enroll(1, section = 1)).isEqualTo("ACCEPTED")
    }

    @Test
    fun `BR-10 - a cancellation frees the seat and the course`() {
        (1L..40L).forEach { assertThat(enroll(it, section = 1)).isEqualTo("ACCEPTED") }
        assertThat(enroll(41, section = 1)).isEqualTo("SECTION_FULL")

        val first = cancel(1, enrollmentOf(1))
        assertThat(first).isInstanceOf(CancelResult.Cancelled::class.java)
        assertThat(cancel(1, enrollmentOf(1))).isEqualTo(first)

        assertThat(enroll(41, section = 1)).isEqualTo("ACCEPTED")
        assertThat(enroll(42, section = 1)).isEqualTo("SECTION_FULL")
        assertThat(enroll(1, section = 26)).isEqualTo("ACCEPTED")
    }

    @Test
    fun `BR-04 and BR-10 - a cancellation frees the credits`() {
        (51L..57L).forEach { campus.record(1, it) }
        assertThat(enroll(1, section = 1)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 2)).isEqualTo("CREDIT_LIMIT_EXCEEDED")

        cancel(1, enrollmentOf(1, section = 1))

        assertThat(enroll(1, section = 2)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 3)).isEqualTo("CREDIT_LIMIT_EXCEEDED")
    }

    @Test
    fun `BR-05 and BR-10 - a cancellation frees the time`() {
        campus.meeting(2, day = 1, from = "07:30", to = "08:30")
        assertThat(enroll(1, section = 1)).isEqualTo("ACCEPTED")
        assertThat(enroll(1, section = 2)).isEqualTo("SCHEDULE_CONFLICT")

        cancel(1, enrollmentOf(1))

        assertThat(enroll(1, section = 2)).isEqualTo("ACCEPTED")
    }

    @Test
    fun `BR-06 and BR-10 - refuses a cancellation before the opening`() {
        enroll(1, section = 1)
        campus.update("UPDATE {schema}.terms SET opens_at = clock_timestamp() + interval '30 minutes'")

        assertThat(cancel(1, enrollmentOf(1))).isEqualTo(CancelResult.Refused(RefusalCode.TERM_CLOSED))
        assertThat(campus.enrolledStudents(1)).containsExactly(1)
    }

    @Test
    fun `BR-06 and BR-10 - after the closing only a repeated cancellation succeeds`() {
        enroll(1, section = 1)
        enroll(2, section = 1)
        val first = cancel(1, enrollmentOf(1))
        campus.update("UPDATE {schema}.terms SET closes_at = clock_timestamp() - interval '10 seconds'")

        assertThat(cancel(1, enrollmentOf(1))).isEqualTo(first)
        assertThat(cancel(2, enrollmentOf(2))).isEqualTo(CancelResult.Refused(RefusalCode.TERM_CLOSED))
    }

    @Test
    fun `a student cannot cancel for somebody else or with an expired permit`() {
        enroll(1, section = 1)
        val enrollment = enrollmentOf(1)

        assertThat(cancel(2, enrollment)).isEqualTo(CancelResult.Refused(RefusalCode.NOT_FOUND))
        assertThat(cancel(9999, enrollment)).isEqualTo(CancelResult.Refused(RefusalCode.NOT_FOUND))
        assertThat(cancel(1, enrollment + 1000)).isEqualTo(CancelResult.Refused(RefusalCode.NOT_FOUND))
        assertThat(cancel(1, enrollment, Instant.now().minusSeconds(60))).isEqualTo(CancelResult.Refused(RefusalCode.PERMIT_INVALID))
        assertThat(enroll(1, section = 1)).isEqualTo("COURSE_ALREADY_TAKEN")
    }

    @Test
    fun `an unknown student or section is not found`() {
        assertThat(enroll(9999, section = 1)).isEqualTo("NOT_FOUND")
        assertThat(enroll(1, section = 9999)).isEqualTo("NOT_FOUND")
    }

    @Test
    fun `student lookups use an index`() {
        campus.startRun(students = 5000, engine = engine.engine)

        val plan =
            jdbc.queryForList(
                campus.inSchema(
                    """
                    EXPLAIN SELECT 1 FROM {schema}.enrollments
                    WHERE student_id = 77 AND term_id = 1 AND course_id = 1 AND cancelled_at IS NULL
                    """,
                ),
                String::class.java,
            )

        assertThat(plan.joinToString("\n")).contains(studentIndex)
    }

    private fun enrollmentOf(
        student: Long,
        section: Long = 1,
    ): Long =
        checkNotNull(
            jdbc.queryForObject(
                campus.inSchema("SELECT min(id) FROM {schema}.enrollments WHERE student_id = ? AND section_id = ?"),
                Long::class.java,
                student,
                section,
            ),
        )

    private fun cancel(
        student: Long,
        enrollment: Long,
        permitExpiresAt: Instant = Instant.now().plusSeconds(120),
    ) = engine.cancel(CancelRequest(student, enrollment, permitExpiresAt))

    private fun enroll(
        student: Long,
        section: Long,
        permitExpiresAt: Instant = Instant.now().plusSeconds(120),
    ): String =
        when (val result = engine.enroll(EnrollRequest(student, section, UUID.randomUUID(), permitExpiresAt))) {
            is EnrollResult.Accepted -> "ACCEPTED"
            is EnrollResult.Refused -> result.code.name
            is EnrollResult.Repeated -> error("Every request has a new key.")
        }
}

class NaiveEngineRulesTest(
    @Autowired engine: NaiveEngine,
) : EngineRulesTest(engine, studentIndex = "active_enrollments_by_student")

class NaiveUniqueEngineRulesTest(
    @Autowired engine: NaiveUniqueEngine,
) : EngineRulesTest(engine, studentIndex = "one_active_course")

class SafeEngineRulesTest(
    @Autowired engine: SafeEngine,
) : EngineRulesTest(engine, studentIndex = "one_active_course")
