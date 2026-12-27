package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.api.refusal
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import tools.jackson.databind.json.JsonMapper
import java.time.Instant

data class Enrolled(
    val enrollmentId: Long,
    val sectionId: Long,
)

data class Cancelled(
    val enrollmentId: Long,
    val cancelledAt: Instant,
)

fun EnrollResult.toResponse(request: EnrollRequest): ResponseEntity<Any> =
    when (this) {
        is EnrollResult.Accepted -> {
            ResponseEntity.status(HttpStatus.CREATED).body(Enrolled(enrollmentId, request.sectionId))
        }

        is EnrollResult.Refused -> {
            refusal(code, "Student ${request.studentId} cannot enroll in section ${request.sectionId}.")
        }

        is EnrollResult.Repeated -> {
            val type = if (status < 400) MediaType.APPLICATION_JSON else MediaType.APPLICATION_PROBLEM_JSON
            ResponseEntity.status(status).contentType(type).body(body)
        }
    }

fun CancelResult.toResponse(request: CancelRequest): ResponseEntity<Any> =
    when (this) {
        is CancelResult.Cancelled -> {
            ResponseEntity.ok(Cancelled(request.enrollmentId, at))
        }

        is CancelResult.Refused -> {
            refusal(code, "Student ${request.studentId} cannot cancel enrollment ${request.enrollmentId}.")
        }
    }

/** Refusals that may change when the same request is sent again, so they are not kept. */
private val NOT_KEPT = setOf(RefusalCode.PERMIT_INVALID, RefusalCode.NOT_FOUND)

/**
 * The answers of decided requests, by student and idempotency key. Both functions must run in the
 * transaction of the decision, after the student is locked.
 */
@Component
class StoredAnswers(
    private val jdbc: JdbcTemplate,
    private val json: JsonMapper,
) {
    /** Returns null for a new key. */
    fun find(request: EnrollRequest): EnrollResult? =
        jdbc
            .query(
                """
                SELECT fingerprint, http_status, response::text AS response
                FROM safe.idempotent_requests WHERE student_id = ? AND idempotency_key = ?
                """,
                { row, _ ->
                    if (row.getString("fingerprint") == fingerprint(request)) {
                        EnrollResult.Repeated(row.getInt("http_status"), json.readTree(row.getString("response")))
                    } else {
                        EnrollResult.Refused(RefusalCode.KEY_REUSED)
                    }
                },
                request.studentId,
                request.idempotencyKey,
            ).firstOrNull()

    fun save(
        request: EnrollRequest,
        result: EnrollResult,
    ) {
        if (result is EnrollResult.Refused && result.code in NOT_KEPT) return
        val answer = result.toResponse(request)
        jdbc.update(
            """
            INSERT INTO safe.idempotent_requests (student_id, idempotency_key, fingerprint, http_status, response)
            VALUES (?, ?, ?, ?, ?::jsonb)
            """,
            request.studentId,
            request.idempotencyKey,
            fingerprint(request),
            answer.statusCode.value(),
            json.writeValueAsString(answer.body),
        )
    }

    /** What makes two requests of a student the same. */
    private fun fingerprint(request: EnrollRequest) = "enroll:${request.sectionId}"
}
