package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.run.Engine
import tools.jackson.databind.JsonNode
import java.time.Instant
import java.util.UUID

data class EnrollRequest(
    val studentId: Long,
    val sectionId: Long,
    val idempotencyKey: UUID,
    val permitExpiresAt: Instant,
)

sealed interface EnrollResult {
    data class Accepted(
        val enrollmentId: Long,
    ) : EnrollResult

    data class Refused(
        val code: RefusalCode,
    ) : EnrollResult

    /** The request was decided before, and this was its answer. */
    data class Repeated(
        val status: Int,
        val body: JsonNode,
    ) : EnrollResult
}

data class CancelRequest(
    val studentId: Long,
    val enrollmentId: Long,
    val permitExpiresAt: Instant,
)

sealed interface CancelResult {
    /** Also the result of a repeat, with the time of the first cancellation. */
    data class Cancelled(
        val at: Instant,
    ) : CancelResult

    data class Refused(
        val code: RefusalCode,
    ) : CancelResult
}

/** The decision is committed when a function returns. A refusal is a result, not an exception. */
interface EnrollmentEngine {
    val engine: Engine

    fun enroll(request: EnrollRequest): EnrollResult

    fun cancel(request: CancelRequest): CancelResult
}
