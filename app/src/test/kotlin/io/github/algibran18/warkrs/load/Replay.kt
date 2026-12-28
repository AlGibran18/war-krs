package io.github.algibran18.warkrs.load

import org.springframework.jdbc.core.JdbcTemplate

/** The seats of one section over time: the number of enrolled students at the end of every step. */
data class ReplaySection(
    val id: Long,
    val capacity: Int,
    val enrolled: List<Int>,
)

/** What the public page plays. It has totals only, not one record per student. */
data class Replay(
    val engine: String,
    val seed: Long,
    val students: Int,
    val stepMillis: Int,
    val sections: List<ReplaySection>,
)

const val REPLAY_STEP_MILLIS = 250

/**
 * Reads the 50 rush sections of the last run. The time starts with the first decision of the rush. A cancelled
 * enrollment counts until its cancellation. The tables must still belong to this run.
 */
fun readReplay(
    jdbc: JdbcTemplate,
    schema: String,
    seed: Long,
    students: Int,
    rushSections: Int,
): Replay {
    // step, section, and the change of its enrolled students
    val changes =
        jdbc.query(
            """
            WITH rush AS (
              SELECT section_id, created_at, cancelled_at FROM $schema.enrollments WHERE section_id <= ?
            ), changes AS (
              SELECT section_id, created_at AS at, 1 AS change FROM rush
              UNION ALL
              SELECT section_id, cancelled_at, -1 FROM rush WHERE cancelled_at IS NOT NULL
            )
            SELECT floor(extract(epoch FROM at - (SELECT min(created_at) FROM rush)) * 1000 / $REPLAY_STEP_MILLIS)::int AS step,
                   section_id, sum(change)::int AS change
            FROM changes GROUP BY step, section_id
            """,
            { row, _ -> Triple(row.getInt("step"), row.getLong("section_id"), row.getInt("change")) },
            rushSections,
        )
    val steps = (changes.maxOfOrNull { it.first } ?: -1) + 1
    val sections =
        jdbc.query(
            "SELECT id, capacity FROM $schema.sections WHERE id <= ? ORDER BY id",
            { row, _ -> row.getLong("id") to row.getInt("capacity") },
            rushSections,
        )
    val bySection = changes.groupBy { it.second }
    return Replay(
        schema,
        seed,
        students,
        REPLAY_STEP_MILLIS,
        sections.map { (id, capacity) ->
            val byStep = bySection[id].orEmpty().associate { it.first to it.third }
            ReplaySection(id, capacity, (0 until steps).runningFold(0) { sum, step -> sum + (byStep[step] ?: 0) }.drop(1))
        },
    )
}
