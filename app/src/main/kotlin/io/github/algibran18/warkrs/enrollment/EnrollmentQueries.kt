package io.github.algibran18.warkrs.enrollment

import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.OffsetDateTime

/**
 * What both engines ask the database, so that the comparison is about their order and their locks only.
 * No query here takes a lock on purpose.
 */
class EnrollmentQueries(
    private val jdbc: JdbcTemplate,
    private val schema: String,
) {
    /** The section and the decision time, both read by one statement with the database clock. */
    fun loadSection(id: Long): Moment =
        checkNotNull(
            jdbc.queryForObject(
                """
                SELECT clock.decided_at, s.id, s.term_id, s.course_id, s.capacity, c.credits, t.max_credits,
                       clock.decided_at >= t.opens_at AND clock.decided_at < t.closes_at AS term_is_open
                FROM (SELECT clock_timestamp() AS decided_at) clock
                LEFT JOIN $schema.sections s ON s.id = ?
                LEFT JOIN $schema.courses c ON c.id = s.course_id
                LEFT JOIN $schema.terms t ON t.id = s.term_id
                """,
                { row, _ ->
                    val sectionId = row.getLong("id").takeUnless { row.wasNull() }
                    Moment(
                        decidedAt = row.getObject("decided_at", OffsetDateTime::class.java),
                        section =
                            if (sectionId == null) {
                                null
                            } else {
                                SectionToEnroll(
                                    id = sectionId,
                                    termId = row.getLong("term_id"),
                                    courseId = row.getLong("course_id"),
                                    capacity = row.getInt("capacity"),
                                    credits = row.getInt("credits"),
                                    maxCredits = row.getInt("max_credits"),
                                    termIsOpen = row.getBoolean("term_is_open"),
                                )
                            },
                    )
                },
                id,
            ),
        )

    fun hasCourse(
        student: Long,
        section: SectionToEnroll,
    ) = exists(
        """
        SELECT 1 FROM $schema.enrollments
        WHERE student_id = ? AND term_id = ? AND course_id = ? AND cancelled_at IS NULL
        LIMIT 1
        """,
        student,
        section.termId,
        section.courseId,
    )

    fun currentCredits(
        student: Long,
        section: SectionToEnroll,
    ): Int =
        number(
            """
            SELECT coalesce(sum(c.credits), 0)
            FROM $schema.enrollments e JOIN $schema.courses c ON c.id = e.course_id
            WHERE e.student_id = ? AND e.term_id = ? AND e.cancelled_at IS NULL
            """,
            student,
            section.termId,
        )

    fun hasScheduleConflict(
        student: Long,
        section: SectionToEnroll,
    ) = exists(
        """
        SELECT 1
        FROM $schema.enrollments e
        JOIN $schema.section_meetings a ON a.section_id = e.section_id
        JOIN $schema.section_meetings b ON b.section_id = ?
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

    /** The decision time is stored, because the commit can come after the term has closed. */
    fun insert(
        student: Long,
        section: SectionToEnroll,
        decidedAt: OffsetDateTime,
    ): Long =
        checkNotNull(
            jdbc.queryForObject(
                """
                INSERT INTO $schema.enrollments (student_id, section_id, term_id, course_id, created_at)
                VALUES (?, ?, ?, ?, ?)
                RETURNING id
                """,
                Long::class.java,
                student,
                section.id,
                section.termId,
                section.courseId,
                decidedAt,
            ),
        )

    /** The enrollment of this student and the decision time, both read by one statement. */
    fun loadEnrollment(request: CancelRequest): CancelMoment =
        checkNotNull(
            jdbc.queryForObject(
                """
                SELECT clock.decided_at, e.id, e.cancelled_at,
                       clock.decided_at >= t.opens_at AND clock.decided_at < t.closes_at AS term_is_open
                FROM (SELECT clock_timestamp() AS decided_at) clock
                LEFT JOIN $schema.enrollments e ON e.id = ? AND e.student_id = ?
                LEFT JOIN $schema.terms t ON t.id = e.term_id
                """,
                { row, _ ->
                    CancelMoment(
                        decidedAt = row.getObject("decided_at", OffsetDateTime::class.java),
                        found = row.getObject("id") != null,
                        cancelledAt = row.getObject("cancelled_at", OffsetDateTime::class.java),
                        termIsOpen = row.getBoolean("term_is_open"),
                    )
                },
                request.enrollmentId,
                request.studentId,
            ),
        )

    /** Returns the section, or null when the enrollment was already cancelled. */
    fun cancel(
        request: CancelRequest,
        decidedAt: OffsetDateTime,
    ): Long? =
        jdbc
            .queryForList(
                """
                UPDATE $schema.enrollments SET cancelled_at = ?
                WHERE id = ? AND student_id = ? AND cancelled_at IS NULL
                RETURNING section_id
                """,
                Long::class.java,
                decidedAt,
                request.enrollmentId,
                request.studentId,
            ).firstOrNull()

    fun exists(
        sql: String,
        vararg arguments: Any,
    ): Boolean = jdbc.queryForList(sql, Long::class.java, *arguments).isNotEmpty()

    fun number(
        sql: String,
        vararg arguments: Any,
    ): Int = checkNotNull(jdbc.queryForObject(sql, Int::class.java, *arguments))
}

data class Moment(
    val decidedAt: OffsetDateTime,
    val section: SectionToEnroll?,
) {
    fun isBefore(expiry: Instant): Boolean = decidedAt.toInstant() < expiry
}

data class CancelMoment(
    val decidedAt: OffsetDateTime,
    val found: Boolean,
    val cancelledAt: OffsetDateTime?,
    val termIsOpen: Boolean,
) {
    fun isBefore(expiry: Instant): Boolean = decidedAt.toInstant() < expiry
}

data class SectionToEnroll(
    val id: Long,
    val termId: Long,
    val courseId: Long,
    val capacity: Int,
    val credits: Int,
    val maxCredits: Int,
    val termIsOpen: Boolean,
)
