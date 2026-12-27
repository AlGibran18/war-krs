package io.github.algibran18.warkrs.checker

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component

const val SEAT_COUNTER = "seat counter"

/** Violations by rule, and how far the capacity was exceeded. */
data class CheckResult(
    val violations: Map<String, Int>,
    val seatsOverCapacity: Int,
    val fullestSection: Int,
) {
    val clean: Boolean get() = violations.values.all { it == 0 }
}

/**
 * Judges the recorded enrollments after a run. It reads only the tables and shares no code with the
 * engines, so a mistake in an engine cannot hide here. Every query returns one row per violation.
 */
@Component
class ViolationChecker(
    private val jdbc: JdbcTemplate,
) {
    /** With [countsSeats], `enrolled_count` must also equal the number of active enrollments. */
    fun check(
        schema: String,
        countsSeats: Boolean,
    ): CheckResult {
        val oversold = jdbc.queryForList(overCapacity(schema))
        return CheckResult(
            violations =
                mapOf(
                    "BR-01" to oversold.size,
                    "BR-03" to count(repeatedCourse(schema)),
                    "BR-04" to count(overCreditLimit(schema)),
                    "BR-05" to count(overlappingMeetings(schema)),
                    "BR-06" to count(outsideTerm(schema)),
                ) + if (countsSeats) mapOf(SEAT_COUNTER to count(wrongSeatCounter(schema))) else emptyMap(),
            seatsOverCapacity = oversold.sumOf { (it["enrolled"] as Number).toInt() - (it["capacity"] as Number).toInt() },
            fullestSection = oversold.maxOfOrNull { (it["enrolled"] as Number).toInt() } ?: 0,
        )
    }

    private fun count(query: String): Int = jdbc.queryForList(query).size

    private fun overCapacity(schema: String) =
        """
        SELECT s.id, s.capacity, count(*) AS enrolled
        FROM $schema.sections s
        JOIN $schema.enrollments e ON e.section_id = s.id AND e.cancelled_at IS NULL
        GROUP BY s.id, s.capacity
        HAVING count(*) > s.capacity
        """

    private fun repeatedCourse(schema: String) =
        """
        SELECT student_id, term_id, course_id
        FROM $schema.enrollments
        WHERE cancelled_at IS NULL
        GROUP BY student_id, term_id, course_id
        HAVING count(*) > 1
        """

    private fun overCreditLimit(schema: String) =
        """
        SELECT e.student_id, e.term_id
        FROM $schema.enrollments e
        JOIN $schema.courses c ON c.id = e.course_id
        JOIN $schema.terms t ON t.id = e.term_id
        WHERE e.cancelled_at IS NULL
        GROUP BY e.student_id, e.term_id, t.max_credits
        HAVING sum(c.credits) > t.max_credits
        """

    // Two enrollments in the same section also overlap, but BR-03 already counts them.
    private fun overlappingMeetings(schema: String) =
        """
        SELECT DISTINCT e.id, f.id
        FROM $schema.enrollments e
        JOIN $schema.enrollments f ON f.student_id = e.student_id AND f.term_id = e.term_id
                                  AND f.id > e.id AND f.section_id <> e.section_id
        JOIN $schema.section_meetings a ON a.section_id = e.section_id
        JOIN $schema.section_meetings b ON b.section_id = f.section_id
                                       AND b.day_of_week = a.day_of_week
                                       AND a.starts_at < b.ends_at
                                       AND b.starts_at < a.ends_at
        WHERE e.cancelled_at IS NULL AND f.cancelled_at IS NULL
        """

    private fun wrongSeatCounter(schema: String) =
        """
        SELECT s.id, s.enrolled_count
        FROM $schema.sections s
        WHERE s.enrolled_count <> (SELECT count(*) FROM $schema.enrollments e
                                   WHERE e.section_id = s.id AND e.cancelled_at IS NULL)
        """

    private fun outsideTerm(schema: String) =
        """
        SELECT e.id
        FROM $schema.enrollments e
        JOIN $schema.terms t ON t.id = e.term_id
        WHERE e.created_at < t.opens_at OR e.created_at >= t.closes_at
           OR e.cancelled_at < t.opens_at OR e.cancelled_at >= t.closes_at
        """
}
