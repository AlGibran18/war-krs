package io.github.algibran18.warkrs.rush

import org.springframework.jdbc.core.JdbcTemplate
import java.util.Locale
import kotlin.math.abs

private const val ALLOWED_ERROR_PERCENT = 1.0

/**
 * Compares the clock that measures durations inside Docker with the one of the computer. Docker Desktop has a
 * Linux of its own, and its clock once ran 5% too fast. Every duration that k6 measured was then 5% too long.
 */
class DockerClock(
    private val jdbc: JdbcTemplate,
) {
    private val start = read()

    /** Waits long enough for a first comparison. */
    fun checkBefore(): Double {
        Thread.sleep(10_000)
        return check()
    }

    /** The error since this object was created. A measurement with a wrong clock must not be published. */
    fun check(): Double {
        val end = read()
        val error = errorPercent(docker = end.docker - start.docker, computer = end.computer - start.computer)
        check(abs(error) <= ALLOWED_ERROR_PERCENT) {
            "The clock of Docker is wrong by %.2f%%. Restart Docker and WSL, and measure again.".format(Locale.ROOT, error)
        }
        return error
    }

    private fun read(): Reading {
        // PostgreSQL runs in Docker, and this file has the seconds since Linux started.
        val uptime = checkNotNull(jdbc.queryForObject("SELECT pg_read_file('/proc/uptime')", String::class.java))
        return Reading(docker = uptime.substringBefore(" ").toDouble(), computer = System.nanoTime() / 1e9)
    }

    private class Reading(
        val docker: Double,
        val computer: Double,
    )
}

/** For the table of the environment. */
fun clockError(percent: Double): String =
    "%.2f%% too %s, compared with the computer during the whole measurement"
        .format(Locale.ROOT, abs(percent), if (percent < 0) "slow" else "fast")

fun errorPercent(
    docker: Double,
    computer: Double,
): Double = (docker / computer - 1) * 100
