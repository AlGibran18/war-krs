package io.github.algibran18.warkrs.rush

import org.springframework.jdbc.core.JdbcTemplate

/**
 * The seats of the rush sections after a run. The checker counts enrollments, because each of them takes a
 * seat. A student who was saved twice in a section has two of them, so the number of students is lower.
 */
data class SeatUse(
    val seats: Int,
    val enrollments: Int,
    /** Like [enrollments], but a student counts once per section. */
    val differentStudents: Int,
    val sectionsOverCapacity: Int,
    val enrollmentsOverCapacity: Int,
    /** Sections with more different students than seats. */
    val sectionsWithTooManyStudents: Int,
    val studentsOverCapacity: Int,
    val mostEnrollmentsInSection: Int,
    val mostStudentsInSection: Int,
)

/** The tables must still belong to this run. */
fun readSeatUse(
    jdbc: JdbcTemplate,
    schema: String,
    rushSections: Int,
): SeatUse =
    checkNotNull(
        jdbc.queryForObject(
            """
            SELECT sum(capacity) AS seats, sum(enrolled) AS enrolled, sum(students) AS students,
                   count(*) FILTER (WHERE enrolled > capacity) AS sections_over,
                   sum(greatest(enrolled - capacity, 0)) AS enrolled_over,
                   count(*) FILTER (WHERE students > capacity) AS sections_with_too_many,
                   sum(greatest(students - capacity, 0)) AS students_over,
                   max(enrolled) AS most_enrolled, max(students) AS most_students
            FROM (
              SELECT s.capacity, count(e.id) AS enrolled, count(DISTINCT e.student_id) AS students
              FROM $schema.sections s
              LEFT JOIN $schema.enrollments e ON e.section_id = s.id AND e.cancelled_at IS NULL
              WHERE s.id <= ?
              GROUP BY s.id
            ) section
            """,
            { row, _ ->
                SeatUse(
                    seats = row.getInt("seats"),
                    enrollments = row.getInt("enrolled"),
                    differentStudents = row.getInt("students"),
                    sectionsOverCapacity = row.getInt("sections_over"),
                    enrollmentsOverCapacity = row.getInt("enrolled_over"),
                    sectionsWithTooManyStudents = row.getInt("sections_with_too_many"),
                    studentsOverCapacity = row.getInt("students_over"),
                    mostEnrollmentsInSection = row.getInt("most_enrolled"),
                    mostStudentsInSection = row.getInt("most_students"),
                )
            },
            rushSections,
        ),
    )
