package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.run.Engine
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
}

interface EnrollmentEngine {
    val engine: Engine

    /** The decision is committed when this function returns. A refusal is a result, not an exception. */
    fun enroll(request: EnrollRequest): EnrollResult
}
