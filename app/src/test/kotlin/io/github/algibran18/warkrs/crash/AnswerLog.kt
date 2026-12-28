package io.github.algibran18.warkrs.crash

import io.github.algibran18.warkrs.ApiResponse
import io.github.algibran18.warkrs.rush.Received
import io.github.algibran18.warkrs.rush.StudentPlan
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

data class Seat(
    val enrollment: Long,
    val student: Long,
    val section: Long,
)

/** What the students were told: the first definite answer to each request. */
class AnswerLog {
    private val known = mutableMapOf<Pair<Long, UUID>, ApiResponse>()

    /** Remembers new definite answers, and returns how many differ from the first one. */
    fun add(received: List<Received>): Int = received.count { it.contradicts() }

    fun accepted(): Set<Seat> =
        known
            .filterValues { it.status == 201 }
            .map { (request, answer) ->
                Seat(answer.body.path("enrollmentId").longValue(), request.first, answer.body.path("sectionId").longValue())
            }.toSet()

    /** The number of requests of this student that have no decision yet. */
    fun undecided(student: StudentPlan): Int =
        student.steps
            .flatMap { it.requests }
            .distinct()
            .count { student.student to it.key !in known }

    private fun Received.contradicts(): Boolean {
        if (!isDefinite) return false
        val answer = checkNotNull(response)
        return known.putIfAbsent(student to request.key, answer).let { it != null && it != answer }
    }
}

/** The active enrollments of the safe engine. */
fun seats(jdbc: JdbcTemplate): Set<Seat> =
    jdbc
        .query("SELECT id, student_id, section_id FROM safe.enrollments WHERE cancelled_at IS NULL") { row, _ ->
            Seat(row.getLong(1), row.getLong(2), row.getLong(3))
        }.toSet()
