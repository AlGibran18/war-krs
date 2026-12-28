package io.github.algibran18.warkrs.run

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.api.refusal
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

/** The answer to a request that needs an active run. */
fun RunService.notActive(run: Long): ResponseEntity<Any> =
    refusal(if (find(run) == null) RefusalCode.NOT_FOUND else RefusalCode.TERM_CLOSED, "Run $run is not active.")

private const val MAX_STUDENTS = 20_000

data class CreateRun(
    val engine: String,
    val seed: Long,
    val students: Int,
)

@RestController
@RequestMapping("/api/v1/runs")
class RunController(
    private val runs: RunService,
) {
    @PostMapping
    fun create(
        @RequestBody request: CreateRun,
    ): ResponseEntity<Any> {
        val engine =
            Engine.find(request.engine)
                ?: return refusal(RefusalCode.INVALID_REQUEST, "Unknown engine. Available: ${Engine.entries.joinToString { it.schema }}.")
        if (request.students !in 1..MAX_STUDENTS) {
            return refusal(RefusalCode.INVALID_REQUEST, "The number of students must be between 1 and $MAX_STUDENTS.")
        }
        val run =
            runs.create(engine, request.seed, request.students)
                ?: return refusal(RefusalCode.RUN_ACTIVE, "Finish the active run first.")
        return ResponseEntity.status(HttpStatus.CREATED).body(run)
    }

    @GetMapping("/{run}")
    fun find(
        @PathVariable run: Long,
    ) = okOrNotFound(runs.find(run), "Run $run does not exist.")

    @PostMapping("/{run}/finish")
    fun finish(
        @PathVariable run: Long,
    ) = okOrNotFound(runs.finish(run), "Run $run does not exist.")

    @GetMapping("/{run}/report")
    fun report(
        @PathVariable run: Long,
    ) = okOrNotFound(runs.report(run), "Run $run has no report yet.")

    @GetMapping("/{run}/sections")
    fun sections(
        @PathVariable run: Long,
    ) = okOrNotFound(runs.sections(run), "Run $run is not active.")

    private fun okOrNotFound(
        body: Any?,
        missing: String,
    ): ResponseEntity<Any> = body?.let { ResponseEntity.ok(it) } ?: refusal(RefusalCode.NOT_FOUND, missing)
}
