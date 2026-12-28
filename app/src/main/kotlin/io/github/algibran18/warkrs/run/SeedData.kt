package io.github.algibran18.warkrs.run

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component

private const val TERM_ID = 1L

/** Empties the schema of an engine and fills it from a scenario. The caller owns the transaction. */
@Component
class SeedData(
    private val jdbc: JdbcTemplate,
) {
    fun replace(
        engine: Engine,
        scenario: Scenario,
    ) {
        val schema = engine.schema
        val answers = if (engine.storesAnswers) ", $schema.idempotent_requests" else ""
        jdbc.execute(
            """
            TRUNCATE $schema.terms, $schema.students, $schema.courses, $schema.sections,
                     $schema.section_meetings, $schema.enrollments$answers RESTART IDENTITY
            """,
        )
        // The term is open for a minute already, so a clock that is set back does not close it again.
        jdbc.update(
            """
            INSERT INTO $schema.terms (id, name, opens_at, closes_at, max_credits) OVERRIDING SYSTEM VALUE
            SELECT ?, 'Simulated term', now - interval '1 minute', now + interval '1 hour', ?
            FROM (SELECT clock_timestamp() AS now) clock
            """,
            TERM_ID,
            MAX_CREDITS,
        )
        jdbc.update(
            """
            INSERT INTO $schema.students (id, student_number, name) OVERRIDING SYSTEM VALUE
            SELECT n, 'S' || lpad(n::text, 6, '0'), 'Simulated student ' || n FROM generate_series(1, ?) n
            """,
            scenario.students,
        )
        jdbc.batchUpdate(
            "INSERT INTO $schema.courses (id, code, name, credits) OVERRIDING SYSTEM VALUE VALUES (?, ?, ?, ?)",
            scenario.courses.map { arrayOf<Any>(it.id, "C%03d".format(it.id), "Course ${it.id}", it.credits) },
        )
        jdbc.batchUpdate(
            """
            INSERT INTO $schema.sections (id, term_id, course_id, name, capacity) OVERRIDING SYSTEM VALUE
            VALUES (?, $TERM_ID, ?, ?, ?)
            """,
            scenario.sections.map { arrayOf<Any>(it.id, it.courseId, it.name, it.capacity) },
        )
        jdbc.batchUpdate(
            "INSERT INTO $schema.section_meetings (section_id, day_of_week, starts_at, ends_at) VALUES (?, ?, ?, ?)",
            scenario.sections.map { arrayOf<Any>(it.id, it.dayOfWeek, it.startsAt, it.endsAt) },
        )
        jdbc.batchUpdate(
            """
            INSERT INTO $schema.enrollments (student_id, section_id, term_id, course_id, created_at)
            SELECT ?, s.id, s.term_id, s.course_id, t.opens_at
            FROM $schema.sections s JOIN $schema.terms t ON t.id = s.term_id WHERE s.id = ?
            """,
            scenario.startingSections.flatMap { (student, sections) -> sections.map { arrayOf<Any>(student, it) } },
        )
        if (engine.countsSeats) {
            jdbc.update(
                """
                UPDATE $schema.sections s SET enrolled_count =
                  (SELECT count(*) FROM $schema.enrollments e WHERE e.section_id = s.id AND e.cancelled_at IS NULL)
                """,
            )
        }
        jdbc.execute(
            "ANALYZE $schema.terms, $schema.students, $schema.courses, $schema.sections, " +
                "$schema.section_meetings, $schema.enrollments",
        )
    }
}
