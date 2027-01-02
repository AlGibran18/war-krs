package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.run.Engine
import io.micrometer.core.instrument.MeterRegistry
import io.micrometer.core.instrument.Timer
import org.springframework.beans.factory.annotation.Value
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionTemplate
import java.time.Duration
import java.util.concurrent.TimeUnit.NANOSECONDS

/**
 * The transaction of every engine, with limits for waiting. PostgreSQL ends a transaction that goes over
 * a limit, and the student gets BUSY. The limits end with the transaction, so creating and checking a
 * run on the same connection has none.
 */
@Component
class EnrollmentTransaction(
    private val jdbc: JdbcTemplate,
    private val transaction: TransactionTemplate,
    metrics: MeterRegistry,
    @Value("\${krs.lock-timeout}") lockTimeout: Duration,
    @Value("\${krs.statement-timeout}") statementTimeout: Duration,
) {
    private val limits =
        "SELECT set_config('lock_timeout', '${lockTimeout.toMillis()}', true), " +
            "set_config('statement_timeout', '${statementTimeout.toMillis()}', true)"

    /** From the start, so that an engine without requests is a zero and not a gap. */
    private val timers =
        Engine.entries.associateWith { engine ->
            Timers(
                connectionWait = metrics.timer("krs.connection.wait", "engine", engine.schema),
                transaction = metrics.timer("krs.transaction.duration", "engine", engine.schema),
            )
        }

    /** Not called `run`: Kotlin has a `run` for every object, and a call without the engine would then have no transaction. */
    fun <T : Any> execute(
        engine: Engine,
        block: () -> T,
    ): T {
        val timers = timers.getValue(engine)
        val asked = System.nanoTime()
        var began: Long? = null
        try {
            return checkNotNull(
                transaction.execute {
                    began = System.nanoTime()
                    jdbc.query(limits) { _ -> }
                    block()
                },
            )
        } finally {
            // After the commit or the rollback, when the connection is free again.
            val ended = System.nanoTime()
            timers.connectionWait.record((began ?: ended) - asked, NANOSECONDS)
            began?.let { timers.transaction.record(ended - it, NANOSECONDS) }
        }
    }

    private class Timers(
        /** Also counts a wait that ended without a connection. */
        val connectionWait: Timer,
        /** How long the request kept its connection. */
        val transaction: Timer,
    )
}
