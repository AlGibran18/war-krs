package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.api.BusyAnswers
import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.api.refusal
import io.github.algibran18.warkrs.run.ActiveRun
import io.github.algibran18.warkrs.run.RunGate
import io.github.algibran18.warkrs.run.RunService
import io.github.algibran18.warkrs.run.notActive
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.time.Instant

data class JoinQueue(
    val studentId: Long,
)

data class WaitingAnswer(
    val position: Long,
) {
    val status = "WAITING"
}

data class AdmittedAnswer(
    val permit: String,
    val expiresAt: Instant,
) {
    val status = "ADMITTED"
}

@RestController
@RequestMapping("/api/v1/runs/{run}/queue")
class QueueController(
    private val queue: WaitingQueue,
    private val state: QueueState,
    private val permits: Permits,
    private val gate: RunGate,
    private val runs: RunService,
    private val busy: BusyAnswers,
) {
    @PostMapping
    fun join(
        @PathVariable run: Long,
        @RequestBody body: JoinQueue,
    ): ResponseEntity<Any> =
        inRun(run) { active ->
            val student = body.studentId
            if (student in 1..active.students) {
                queue.join(run, student).toResponse(HttpStatus.ACCEPTED, run, student)
            } else {
                refusal(RefusalCode.NOT_FOUND, "Student $student does not exist.")
            }
        }

    @GetMapping("/{student}")
    fun find(
        @PathVariable run: Long,
        @PathVariable student: Long,
    ): ResponseEntity<Any> =
        inRun(run) {
            queue.find(run, student)?.toResponse(HttpStatus.OK, run, student)
                ?: refusal(RefusalCode.NOT_IN_QUEUE, "Student $student has not joined, has left, or has an expired permit.")
        }

    /** Leaving twice is a success, too. */
    @DeleteMapping("/{student}")
    fun leave(
        @PathVariable run: Long,
        @PathVariable student: Long,
    ): ResponseEntity<Any> =
        inRun(run) {
            queue.leave(run, student)
            ResponseEntity.noContent().build()
        }

    private fun inRun(
        run: Long,
        block: (ActiveRun) -> ResponseEntity<Any>,
    ): ResponseEntity<Any> = gate.enter(run) { if (state.works) block(it) else busy.answer(BusyCause.REDIS) } ?: runs.notActive(run)

    /** The same expiry gives the same permit, however often the student asks. */
    private fun Place.toResponse(
        status: HttpStatus,
        run: Long,
        student: Long,
    ): ResponseEntity<Any> =
        when (this) {
            is Place.Waiting -> {
                ResponseEntity.status(status).header(HttpHeaders.RETRY_AFTER, "1").body(WaitingAnswer(position))
            }

            is Place.Admitted -> {
                ResponseEntity
                    .status(status)
                    .body(AdmittedAnswer(permits.sign(Permit(run, student, permitExpiresAt)), permitExpiresAt))
            }
        }
}
