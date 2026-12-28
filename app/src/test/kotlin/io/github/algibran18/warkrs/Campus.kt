package io.github.algibran18.warkrs

import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RunGate
import io.github.algibran18.warkrs.run.RunService
import org.springframework.boot.test.context.TestComponent
import org.springframework.jdbc.core.JdbcTemplate

/** Prepares runs for tests. Sections 1 and 26 belong to the same course, and 51 to 57 are regular ones. */
@TestComponent
class Campus(
    private val jdbc: JdbcTemplate,
    private val runs: RunService,
    private val gate: RunGate,
) {
    private val engine get() = checkNotNull(gate.current()).engine

    fun startRun(
        seed: Long = 1,
        students: Int = 100,
        engine: Engine = Engine.NAIVE,
    ): Long {
        gate.current()?.let { runs.finish(it.id) }
        return checkNotNull(runs.create(engine, seed, students)).id
    }

    /**
     * A run in which nobody is enrolled, every course has 3 credits, and no two of the sections 1 to 24
     * overlap. A test then arranges only what its rule needs.
     */
    fun startSimpleRun(engine: Engine = Engine.NAIVE): Long {
        val run = startRun(engine = engine)
        update("DELETE FROM {schema}.enrollments")
        update("UPDATE {schema}.sections SET enrolled_count = 0")
        update("UPDATE {schema}.courses SET credits = 3")
        for (section in 1L..24L) {
            val hour = 7 + 2 * ((section - 1) / 6)
            meeting(section, day = 1 + ((section - 1) % 6).toInt(), from = "$hour:00", to = "${hour + 1}:40")
        }
        return run
    }

    fun meeting(
        section: Long,
        day: Int,
        from: String,
        to: String,
    ) {
        update(
            "UPDATE {schema}.section_meetings SET day_of_week = ?, starts_at = ?::time, ends_at = ?::time WHERE section_id = ?",
            day,
            from,
            to,
            section,
        )
    }

    /** Writes an enrollment without any check, as a broken engine would. */
    fun record(
        student: Long,
        section: Long,
    ) {
        update(
            """
            INSERT INTO {schema}.enrollments (student_id, section_id, term_id, course_id)
            SELECT ?, id, term_id, course_id FROM {schema}.sections WHERE id = ?
            """,
            student,
            section,
        )
        if (engine.countsSeats) update("UPDATE {schema}.sections SET enrolled_count = enrolled_count + 1 WHERE id = ?", section)
    }

    fun enrolledStudents(section: Long): List<Long> =
        jdbc.query(
            inSchema("SELECT student_id FROM {schema}.enrollments WHERE section_id = ? AND cancelled_at IS NULL ORDER BY id"),
            { row, _ -> row.getLong("student_id") },
            section,
        )

    /** `{schema}` stands for the schema of the active run. */
    fun update(
        sql: String,
        vararg arguments: Any,
    ) = jdbc.update(inSchema(sql), *arguments)

    fun inSchema(sql: String) = sql.replace("{schema}", engine.schema)
}
