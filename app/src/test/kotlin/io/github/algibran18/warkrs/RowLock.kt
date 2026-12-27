package io.github.algibran18.warkrs

import com.zaxxer.hikari.HikariDataSource
import org.springframework.boot.test.context.TestComponent
import java.sql.Connection
import java.sql.DriverManager
import java.util.concurrent.TimeUnit

/** Holds a row lock on its own connections, so that all connections of the application stay free. */
@TestComponent
class RowLock(
    private val dataSource: HikariDataSource,
) {
    /**
     * Locks the rows of [query], calls [send], waits until [waiting] requests wait for a lock, and calls
     * [meanwhile]. The requests overlap for certain, and the lock is released at the end.
     */
    fun <T> whileHeld(
        query: String,
        waiting: Int,
        send: () -> T,
        meanwhile: () -> Unit = {},
    ): T =
        connect().use { blocker ->
            blocker.autoCommit = false
            blocker.createStatement().use { it.execute(query) }
            send().also {
                waitForLockWaits(waiting)
                meanwhile()
            }
        }

    private fun waitForLockWaits(count: Int) {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        connect().use { observer ->
            while (lockWaits(observer) < count) {
                check(System.nanoTime() < deadline) { "Fewer than $count requests wait for a lock." }
                Thread.onSpinWait()
            }
        }
    }

    private fun lockWaits(connection: Connection): Int =
        connection.createStatement().use { statement ->
            statement
                .executeQuery(
                    "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
                ).use {
                    it.next()
                    it.getInt(1)
                }
        }

    private fun connect() = DriverManager.getConnection(dataSource.jdbcUrl, dataSource.username, dataSource.password)
}
