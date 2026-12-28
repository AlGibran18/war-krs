package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.ApiResponse
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.LongAdder

/** The way of a student through the queue: join, ask once per second, and leave at the end. */
class StudentQueue(
    private val api: ApiClient,
) {
    /** Students who had to wait at least once. */
    val waited = LongAdder()

    /** Students who had a position and were told to join again. */
    val lostPosition = LongAdder()
    val busy = LongAdder()

    /** Returns the permit. */
    fun enter(
        run: Long,
        student: Long,
    ): String {
        val deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(2)
        var joined = false
        var hasWaited = false
        while (System.nanoTime() < deadline) {
            val answer = if (joined) api.queueStatus(run, student) else api.joinQueue(run, student)
            when {
                answer.has("ADMITTED") -> {
                    return checkNotNull(answer.body.path("permit").stringValue(null))
                }

                answer.has("WAITING") -> {
                    if (!hasWaited) waited.increment()
                    hasWaited = true
                    joined = true
                }

                answer.code == "NOT_IN_QUEUE" -> {
                    lostPosition.increment()
                    joined = false
                    continue
                }

                answer.code == "BUSY" -> {
                    busy.increment()
                }

                else -> {
                    error("Unexpected answer from the queue: $answer")
                }
            }
            TimeUnit.SECONDS.sleep(1)
        }
        error("Student $student got no permit within 2 minutes.")
    }

    /** A student does not try again when this fails. The place becomes free when the permit expires. */
    fun leave(
        run: Long,
        student: Long,
    ) {
        val answer = api.leaveQueue(run, student)
        if (answer.code == "BUSY") busy.increment() else check(answer.status == 204) { "Unexpected answer from the queue: $answer" }
    }

    private fun ApiResponse.has(status: String) = body.path("status").stringValue(null) == status
}
