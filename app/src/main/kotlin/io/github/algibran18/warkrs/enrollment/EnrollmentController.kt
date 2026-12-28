package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.api.refusal
import io.github.algibran18.warkrs.queue.Permit
import io.github.algibran18.warkrs.queue.Permits
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RunGate
import io.github.algibran18.warkrs.run.RunService
import io.github.algibran18.warkrs.run.notActive
import io.micrometer.core.instrument.MeterRegistry
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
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

@RestController
@RequestMapping("/api/v1/runs/{run}/enrollments")
class EnrollmentController(
    engines: List<EnrollmentEngine>,
    private val gate: RunGate,
    private val runs: RunService,
    private val permits: Permits,
    private val metrics: MeterRegistry,
) {
    private val engines = engines.associateBy { it.engine }

    @PostMapping
    fun enroll(
        @PathVariable run: Long,
        @RequestHeader("X-Queue-Permit", required = false) token: String?,
        @RequestHeader("Idempotency-Key") key: UUID,
        @RequestBody body: Enroll,
    ): ResponseEntity<Any> =
        withPermit(run, token) { permit ->
            val request = EnrollRequest(permit.studentId, body.sectionId, key, permit.expiresAt)
            enroll(request).also { count(engine, it) }.toResponse(request)
        }

    @DeleteMapping("/{enrollment}")
    fun cancel(
        @PathVariable run: Long,
        @PathVariable enrollment: Long,
        @RequestHeader("X-Queue-Permit", required = false) token: String?,
    ): ResponseEntity<Any> =
        withPermit(run, token) { permit ->
            val request = CancelRequest(permit.studentId, enrollment, permit.expiresAt)
            cancel(request).toResponse(request)
        }

    /** Only decisions. The metrics of the HTTP server count requests without one, such as BUSY. */
    private fun count(
        engine: Engine,
        result: EnrollResult,
    ) {
        val answer =
            when (result) {
                is EnrollResult.Accepted -> "ACCEPTED"
                is EnrollResult.Refused -> result.code.name
                is EnrollResult.Repeated -> "REPEATED"
            }
        metrics.counter("krs.enrollment.answers", "engine", engine.schema, "answer", answer).increment()
    }

    /**
     * Calls the engine of the active run. The student comes from the signed permit, never from the request
     * itself. A finished run answers nothing any more, also no repeats, because the next run empties its tables.
     */
    private fun withPermit(
        run: Long,
        token: String?,
        block: EnrollmentEngine.(Permit) -> ResponseEntity<Any>,
    ): ResponseEntity<Any> {
        val permit =
            permits.verify(token, run)
                ?: return refusal(RefusalCode.PERMIT_INVALID, "Join the queue to get a permit for run $run.")
        return gate.enter(run) { engines.getValue(it.engine).block(permit) }
            ?: runs.notActive(run)
    }
}
