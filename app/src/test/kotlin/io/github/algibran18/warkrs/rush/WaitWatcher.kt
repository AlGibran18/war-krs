package io.github.algibran18.warkrs.rush

import com.zaxxer.hikari.HikariDataSource
import java.sql.Connection
import java.sql.DriverManager
import java.util.concurrent.CompletableFuture
import java.util.concurrent.atomic.AtomicBoolean

private const val INTERVAL_MILLIS = 100L

/**
 * What every busy connection waits for. "idle in transaction" means that PostgreSQL waits for the application.
 * The background processes of PostgreSQL count only while they write to the disk.
 */
private const val WAITS =
    """
    SELECT CASE
             WHEN backend_type <> 'client backend' THEN backend_type || ' ' || wait_event
             WHEN state <> 'active' THEN state
             ELSE coalesce(wait_event_type || ' ' || wait_event, 'running')
           END AS wait, count(*)
    FROM pg_stat_activity
    WHERE pid <> pg_backend_pid()
      AND (backend_type = 'client backend' AND state <> 'idle' OR backend_type <> 'client backend' AND wait_event_type = 'IO')
    GROUP BY 1
    """

data class WaitSample(
    val at: Long,
    val connections: Map<String, Int>,
    /** One `SELECT 1` and back, which costs PostgreSQL almost nothing. So this is the way and not the work. */
    val roundTripNanos: Long = 0,
)

/**
 * Looks ten times per second at the connections of PostgreSQL, over a connection of its own. A BUSY says which
 * limit was reached. Only this shows what the other requests did at that time.
 */
class WaitWatcher(
    private val connect: () -> Connection,
    /** Called with every sample. */
    private val onSample: () -> Unit = {},
) {
    constructor(dataSource: HikariDataSource) :
        this({ DriverManager.getConnection(dataSource.jdbcUrl, dataSource.username, dataSource.password) })

    fun <T> watch(block: () -> T): Pair<T, List<WaitSample>> {
        val stop = AtomicBoolean()
        val samples =
            CompletableFuture.supplyAsync {
                connect().use { connection ->
                    buildList {
                        do {
                            add(WaitSample(System.nanoTime(), read(connection), roundTripNanos(connection)))
                            onSample()
                            Thread.sleep(INTERVAL_MILLIS)
                        } while (!stop.get())
                    }
                }
            }
        val result =
            try {
                block()
            } finally {
                stop.set(true)
            }
        return result to samples.join()
    }

    private fun read(connection: Connection): Map<String, Int> =
        connection.createStatement().use { statement ->
            statement.executeQuery(WAITS).use {
                buildMap { while (it.next()) put(it.getString(1), it.getInt(2)) }
            }
        }
}

fun roundTripNanos(connection: Connection): Long =
    connection.createStatement().use { statement ->
        val start = System.nanoTime()
        statement.executeQuery("SELECT 1").use { it.next() }
        System.nanoTime() - start
    }

/** The average number of connections with each wait, highest first. */
fun averageWaits(samples: List<WaitSample>): Map<String, Double> =
    samples
        .flatMap { it.connections.entries }
        .groupBy({ it.key }, { it.value })
        .mapValues { it.value.sum().toDouble() / samples.size }
        .toList()
        .sortedByDescending { it.second }
        .toMap()

/** The samples that were taken during at least one of the [times]. */
fun samplesDuring(
    samples: List<WaitSample>,
    times: List<LongRange>,
): List<WaitSample> = samples.filter { sample -> times.any { sample.at in it } }

/** A long gap means that PostgreSQL, the application, or the whole computer stood still. */
fun longestGapMillis(samples: List<WaitSample>): Long = samples.zipWithNext { a, b -> (b.at - a.at) / 1_000_000 }.maxOrNull() ?: 0
