package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.api.RefusalCode.COURSE_ALREADY_TAKEN
import io.github.algibran18.warkrs.api.RefusalCode.CREDIT_LIMIT_EXCEEDED
import io.github.algibran18.warkrs.api.RefusalCode.NOT_FOUND
import io.github.algibran18.warkrs.api.RefusalCode.SCHEDULE_CONFLICT
import io.github.algibran18.warkrs.api.RefusalCode.SECTION_FULL
import io.github.algibran18.warkrs.api.RefusalCode.TERM_CLOSED
import io.github.algibran18.warkrs.run.Engine
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionTemplate
import java.time.OffsetDateTime

/**
 * The pattern of many tutorials: read, compare, save. Every check is correct for one request at a time.
 *
 * Between counting the seats and committing the enrollment, other requests can count the same free
 * seat. Nothing here is slowed down to make that happen. The idempotency key is ignored.
 */
@Component
class NaiveEngine(
    private val jdbc: JdbcTemplate,
    private val transaction: TransactionTemplate,
) : EnrollmentEngine {
    override val engine = Engine.NAIVE

    override fun enroll(request: EnrollRequest): EnrollResult =
        checkNotNull(transaction.execute { decide(request.studentId, request.sectionId) })

    private fun decide(
        student: Long,
        sectionId: Long,
    ): EnrollResult {
        if (!exists("SELECT 1 FROM naive.students WHERE id = ?", student)) return refused(NOT_FOUND)
        val section = loadSection(sectionId) ?: return refused(NOT_FOUND)
        if (!section.termIsOpen) return refused(TERM_CLOSED)
        if (hasCourse(student, section)) return refused(COURSE_ALREADY_TAKEN)
        if (currentCredits(student, section) + section.credits > section.maxCredits) return refused(CREDIT_LIMIT_EXCEEDED)
        if (hasScheduleConflict(student, section)) return refused(SCHEDULE_CONFLICT)
        if (enrolledStudents(section) >= section.capacity) return refused(SECTION_FULL)
        return EnrollResult.Accepted(insert(student, section))
    }

    private fun loadSection(id: Long): SectionToEnroll? =
        jdbc
            .query(
                """
                SELECT s.id, s.term_id, s.course_id, s.capacity, c.credits, t.max_credits, clock.decided_at,
                       clock.decided_at >= t.opens_at AND clock.decided_at < t.closes_at AS term_is_open
                FROM naive.sections s
                JOIN naive.courses c ON c.id = s.course_id
                JOIN naive.terms t ON t.id = s.term_id
                CROSS JOIN (SELECT clock_timestamp() AS decided_at) clock
                WHERE s.id = ?
                """,
                { row, _ ->
                    SectionToEnroll(
                        id = row.getLong("id"),
                        termId = row.getLong("term_id"),
                        courseId = row.getLong("course_id"),
                        capacity = row.getInt("capacity"),
                        credits = row.getInt("credits"),
                        maxCredits = row.getInt("max_credits"),
                        decidedAt = row.getObject("decided_at", OffsetDateTime::class.java),
                        termIsOpen = row.getBoolean("term_is_open"),
                    )
                },
                id,
            ).firstOrNull()

    private fun hasCourse(
        student: Long,
        section: SectionToEnroll,
    ) = exists(
        """
        SELECT 1 FROM naive.enrollments
        WHERE student_id = ? AND term_id = ? AND course_id = ? AND cancelled_at IS NULL
        LIMIT 1
        """,
        student,
        section.termId,
        section.courseId,
    )

    private fun currentCredits(
        student: Long,
        section: SectionToEnroll,
    ) = number(
        """
        SELECT coalesce(sum(c.credits), 0)
        FROM naive.enrollments e JOIN naive.courses c ON c.id = e.course_id
        WHERE e.student_id = ? AND e.term_id = ? AND e.cancelled_at IS NULL
        """,
        student,
        section.termId,
    )

    private fun hasScheduleConflict(
        student: Long,
        section: SectionToEnroll,
    ) = exists(
        """
        SELECT 1
        FROM naive.enrollments e
        JOIN naive.section_meetings a ON a.section_id = e.section_id
        JOIN naive.section_meetings b ON b.section_id = ?
                                     AND b.day_of_week = a.day_of_week
                                     AND a.starts_at < b.ends_at
                                     AND b.starts_at < a.ends_at
        WHERE e.student_id = ? AND e.term_id = ? AND e.cancelled_at IS NULL
        LIMIT 1
        """,
        section.id,
        student,
        section.termId,
    )

    private fun enrolledStudents(section: SectionToEnroll) =
        number("SELECT count(*) FROM naive.enrollments WHERE section_id = ? AND cancelled_at IS NULL", section.id)

    private fun insert(
        student: Long,
        section: SectionToEnroll,
    ): Long =
        checkNotNull(
            jdbc.queryForObject(
                """
                INSERT INTO naive.enrollments (student_id, section_id, term_id, course_id, created_at)
                VALUES (?, ?, ?, ?, ?)
                RETURNING id
                """,
                Long::class.java,
                student,
                section.id,
                section.termId,
                section.courseId,
                section.decidedAt,
            ),
        )

    private fun refused(code: RefusalCode) = EnrollResult.Refused(code)

    private fun exists(
        sql: String,
        vararg arguments: Any,
    ): Boolean = jdbc.queryForList(sql, Int::class.java, *arguments).isNotEmpty()

    private fun number(
        sql: String,
        vararg arguments: Any,
    ): Int = checkNotNull(jdbc.queryForObject(sql, Int::class.java, *arguments))
}

private data class SectionToEnroll(
    val id: Long,
    val termId: Long,
    val courseId: Long,
    val capacity: Int,
    val credits: Int,
    val maxCredits: Int,
    val decidedAt: OffsetDateTime,
    val termIsOpen: Boolean,
)
