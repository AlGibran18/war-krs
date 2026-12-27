package io.github.algibran18.warkrs.enrollment

import org.springframework.beans.factory.annotation.Value
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionTemplate
import java.time.Duration

/**
 * The transaction of both engines, with limits for waiting. PostgreSQL ends a transaction that goes over
 * a limit, and the student gets BUSY. The limits end with the transaction, so creating and checking a
 * run on the same connection has none.
 */
@Component
class EnrollmentTransaction(
    private val jdbc: JdbcTemplate,
    private val transaction: TransactionTemplate,
    @Value("\${krs.lock-timeout}") lockTimeout: Duration,
    @Value("\${krs.statement-timeout}") statementTimeout: Duration,
) {
    private val limits =
        "SELECT set_config('lock_timeout', '${lockTimeout.toMillis()}', true), " +
            "set_config('statement_timeout', '${statementTimeout.toMillis()}', true)"

    fun <T : Any> run(block: () -> T): T =
        checkNotNull(
            transaction.execute {
                jdbc.query(limits) { _ -> }
                block()
            },
        )
}
