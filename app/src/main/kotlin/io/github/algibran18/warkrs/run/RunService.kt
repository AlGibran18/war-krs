package io.github.algibran18.warkrs.run

import io.github.algibran18.warkrs.checker.ViolationChecker
import io.github.algibran18.warkrs.queue.QueueState
import io.github.algibran18.warkrs.queue.WaitingQueue
import jakarta.annotation.PostConstruct
import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.json.JsonMapper
import java.time.Instant
import java.time.OffsetDateTime

data class Run(
    val id: Long,
    val engine: String,
    val seed: Long,
    val students: Int,
    val status: String,
    val startedAt: Instant,
    val finishedAt: Instant?,
)

data class RunReport(
    val engine: String,
    val seed: Long,
    val students: Int,
    /** Enrollments that the seed created before the rush. */
    val startingEnrollments: Int,
    /** Enrollments that the engine accepted during the run, also those that were cancelled later. */
    val acceptedEnrollments: Int,
    val violations: Map<String, Int>,
    val seatsOverCapacity: Int,
    /** Enrolled students in the fullest oversold section, or 0 when no section was oversold. */
    val fullestOversoldSection: Int,
)

data class SectionView(
    val id: Long,
    val course: String,
    val name: String,
    val credits: Int,
    val capacity: Int,
    val enrolled: Int,
    val freeSeats: Int,
    val meetings: List<Meeting>,
)

data class Meeting(
    val dayOfWeek: Int,
    val startsAt: String,
    val endsAt: String,
)

@Service
class RunService(
    private val jdbc: JdbcTemplate,
    private val transaction: TransactionTemplate,
    private val gate: RunGate,
    private val seedData: SeedData,
    private val checker: ViolationChecker,
    private val json: JsonMapper,
    private val queue: WaitingQueue,
    private val queueState: QueueState,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    /** A run that was active when the application stopped stays active. */
    @PostConstruct
    fun resumeActiveRun() =
        gate.exclusively {
            run =
                jdbc
                    .query("SELECT id, engine, students FROM control.runs WHERE status = 'ACTIVE'") { row, _ ->
                        ActiveRun(row.getLong("id"), requireNotNull(Engine.find(row.getString("engine"))), row.getInt("students"))
                    }.firstOrNull()
        }

    /** Returns null when another run is still active. */
    fun create(
        engine: Engine,
        seed: Long,
        students: Int,
    ): Run? =
        gate.exclusively {
            if (run != null) return@exclusively null
            val id =
                checkNotNull(
                    transaction.execute {
                        seedData.replace(engine, Scenario.of(seed, students))
                        jdbc.queryForObject(
                            "INSERT INTO control.runs (engine, seed, students) VALUES (?, ?, ?) RETURNING id",
                            Long::class.java,
                            engine.schema,
                            seed,
                            students,
                        )
                    },
                )
            clearQueue(id)
            run = ActiveRun(id, engine, students)
            find(id)
        }

    /** Closes the term, checks the result, and saves the report. Finishing again returns the same report. */
    fun finish(id: Long): RunReport? =
        gate.exclusively {
            val active = run?.takeIf { it.id == id } ?: return@exclusively report(id)
            val report =
                checkNotNull(
                    transaction.execute {
                        val schema = active.engine.schema
                        closeTerm(schema)
                        createReport(checkNotNull(find(id)), active.engine).also {
                            jdbc.update(
                                """
                                UPDATE control.runs
                                SET status = 'FINISHED', finished_at = clock_timestamp(), report = ?::jsonb
                                WHERE id = ?
                                """,
                                json.writeValueAsString(it),
                                id,
                            )
                        }
                    },
                )
            run = null
            clearQueue(id)
            report
        }

    /**
     * No request is in progress here, so the term closes after every decision. The clock alone cannot say so,
     * because it may have been set back since the last one. The scheduled closing never moves to a later time:
     * the checker must still find a decision after it. A term must also close after it opens, even when the
     * run is finished before the opening.
     */
    private fun closeTerm(schema: String) {
        jdbc.update(
            """
            UPDATE $schema.terms
            SET closes_at = greatest(
              least(
                closes_at,
                greatest(
                  clock_timestamp(),
                  (SELECT max(greatest(created_at, cancelled_at)) FROM $schema.enrollments) + interval '1 microsecond'
                )
              ),
              opens_at + interval '1 microsecond'
            )
            """,
        )
    }

    /**
     * A new run needs an empty queue, because its number can occur again after the database was recreated.
     * Without Redis there is nothing to remove: it keeps no data, and a run must work without the queue.
     */
    private fun clearQueue(run: Long) {
        try {
            if (queueState.works) queue.clear(run)
        } catch (ex: DataAccessException) {
            log.warn("The queue of run {} was not removed: {}", run, ex.message)
        }
    }

    private fun createReport(
        run: Run,
        engine: Engine,
    ): RunReport {
        val schema = engine.schema
        val starting =
            Scenario
                .of(run.seed, run.students)
                .startingSections.values
                .sumOf { it.size }
        val enrollments =
            jdbc.queryForObject(
                "SELECT count(*) FROM $schema.enrollments",
                Int::class.java,
            ) ?: 0
        val result = checker.check(schema, engine.countsSeats)
        return RunReport(
            engine = run.engine,
            seed = run.seed,
            students = run.students,
            startingEnrollments = starting,
            acceptedEnrollments = enrollments - starting,
            violations = result.violations,
            seatsOverCapacity = result.seatsOverCapacity,
            fullestOversoldSection = result.fullestSection,
        )
    }

    fun find(id: Long): Run? =
        jdbc
            .query("SELECT * FROM control.runs WHERE id = ?", { row, _ ->
                Run(
                    id = row.getLong("id"),
                    engine = row.getString("engine"),
                    seed = row.getLong("seed"),
                    students = row.getInt("students"),
                    status = row.getString("status"),
                    startedAt = row.getObject("started_at", OffsetDateTime::class.java).toInstant(),
                    finishedAt = row.getObject("finished_at", OffsetDateTime::class.java)?.toInstant(),
                )
            }, id)
            .firstOrNull()

    /** Returns null when the run does not exist or is not finished. */
    fun report(id: Long): RunReport? =
        jdbc
            .queryForList(
                "SELECT report::text FROM control.runs WHERE id = ? AND status = 'FINISHED'",
                String::class.java,
                id,
            ).firstOrNull()
            ?.let { json.readValue(it, RunReport::class.java) }

    /** Returns null when this run is not active, because its tables may belong to a newer run. */
    fun sections(id: Long): List<SectionView>? =
        gate.enter(id) { active ->
            val schema = active.engine.schema
            val meetings =
                jdbc
                    .query(
                        """
                        SELECT section_id, day_of_week, to_char(starts_at, 'HH24:MI') AS starts_at,
                               to_char(ends_at, 'HH24:MI') AS ends_at
                        FROM $schema.section_meetings ORDER BY day_of_week, starts_at
                        """,
                    ) { row, _ ->
                        row.getLong("section_id") to
                            Meeting(row.getInt("day_of_week"), row.getString("starts_at"), row.getString("ends_at"))
                    }.groupBy({ it.first }, { it.second })
            jdbc.query(
                """
                SELECT s.id, c.code, s.name, c.credits, s.capacity, count(e.id) AS enrolled
                FROM $schema.sections s
                JOIN $schema.courses c ON c.id = s.course_id
                LEFT JOIN $schema.enrollments e ON e.section_id = s.id AND e.cancelled_at IS NULL
                GROUP BY s.id, c.id ORDER BY s.id
                """,
            ) { row, _ ->
                val capacity = row.getInt("capacity")
                val enrolled = row.getInt("enrolled")
                SectionView(
                    id = row.getLong("id"),
                    course = row.getString("code"),
                    name = row.getString("name"),
                    credits = row.getInt("credits"),
                    capacity = capacity,
                    enrolled = enrolled,
                    freeSeats = maxOf(0, capacity - enrolled),
                    meetings = meetings[row.getLong("id")].orEmpty(),
                )
            }
        }
}
