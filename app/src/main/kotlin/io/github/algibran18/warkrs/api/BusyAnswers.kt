package io.github.algibran18.warkrs.api

import io.micrometer.core.instrument.Counter
import io.micrometer.core.instrument.MeterRegistry
import org.springframework.http.HttpHeaders
import org.springframework.http.ResponseEntity
import org.springframework.stereotype.Component

/** Why there was no definite answer. The student does not learn it, because the next step is always the same. */
enum class BusyCause {
    /** No database connection became free in time. */
    NO_CONNECTION,

    /** One wait for a lock took too long. */
    LOCK_TIMEOUT,

    /**
     * One SQL statement took too long. This can be a wait for locks, too: behind other waiting requests, a
     * statement waits for two locks, and the limit for a lock starts again with the second one.
     */
    STATEMENT_TIMEOUT,

    /** The connection to PostgreSQL broke, perhaps after the commit. */
    CONNECTION_LOST,

    /** Redis did not answer. */
    REDIS,
}

/** The one place that answers BUSY, so that every BUSY is counted with its cause. */
@Component
class BusyAnswers(
    metrics: MeterRegistry,
) {
    private val counters: Map<BusyCause, Counter> =
        BusyCause.entries.associateWith { metrics.counter("krs.busy.answers", "cause", it.name) }

    fun answer(cause: BusyCause): ResponseEntity<Any> {
        counters.getValue(cause).increment()
        val refusal =
            refusal(RefusalCode.BUSY, "There is no definite answer yet. Repeat the same request, with the same key if it has one.")
        return ResponseEntity.status(refusal.statusCode).header(HttpHeaders.RETRY_AFTER, "1").body(refusal.body)
    }

    /** All answers since the start of the application. */
    fun counts(): Map<BusyCause, Long> = counters.mapValues { it.value.count().toLong() }
}
