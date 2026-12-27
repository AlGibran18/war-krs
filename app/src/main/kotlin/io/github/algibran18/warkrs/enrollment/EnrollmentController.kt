package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.api.refusal
import io.github.algibran18.warkrs.run.RunGate
import io.github.algibran18.warkrs.run.RunService
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

data class Enroll(
    val sectionId: Long,
)

data class Enrolled(
    val enrollmentId: Long,
    val sectionId: Long,
)

@RestController
@RequestMapping("/api/v1/runs/{run}/enrollments")
class EnrollmentController(
    engines: List<EnrollmentEngine>,
    private val gate: RunGate,
    private val runs: RunService,
) {
    private val engines = engines.associateBy { it.engine }

    /** The student header is a stand-in without any protection. The signed permit replaces it in Phase 3A. */
    @PostMapping
    fun enroll(
        @PathVariable run: Long,
        @RequestHeader("X-Test-Student") student: Long,
        @RequestHeader("Idempotency-Key") key: UUID,
        @RequestBody body: Enroll,
    ): ResponseEntity<Any> {
        val request = EnrollRequest(student, body.sectionId, key)
        val result =
            gate.enter(run) { engines.getValue(it.engine).enroll(request) }
                ?: EnrollResult.Refused(
                    if (runs.find(run) == null) RefusalCode.NOT_FOUND else RefusalCode.TERM_CLOSED,
                )
        return when (result) {
            is EnrollResult.Accepted -> {
                ResponseEntity.status(HttpStatus.CREATED).body(Enrolled(result.enrollmentId, body.sectionId))
            }

            is EnrollResult.Refused -> {
                refusal(result.code, "Student $student cannot enroll in section ${body.sectionId}.")
            }
        }
    }
}
