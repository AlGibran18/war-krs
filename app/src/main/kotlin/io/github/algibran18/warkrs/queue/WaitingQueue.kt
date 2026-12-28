package io.github.algibran18.warkrs.queue

import org.springframework.beans.factory.annotation.Value
import org.springframework.core.io.ClassPathResource
import org.springframework.data.redis.core.RedisCallback
import org.springframework.data.redis.core.StringRedisTemplate
import org.springframework.data.redis.core.script.RedisScript
import org.springframework.stereotype.Component
import java.time.Duration
import java.time.Instant

sealed interface Place {
    /** The first student in the queue has position 1. */
    data class Waiting(
        val position: Long,
    ) : Place

    data class Admitted(
        val permitExpiresAt: Instant,
    ) : Place
}

data class QueueLength(
    val waiting: Long,
    val admitted: Long,
)

/**
 * The queue in Redis. It limits how many students hold a permit, and knows nothing about seats. Every
 * change that depends on what was read before is one Lua script, so several application instances
 * cannot disagree. The clock is always the one of Redis.
 */
@Component
class WaitingQueue(
    private val redis: StringRedisTemplate,
    @Value("\${krs.queue.max-active}") private val maxActive: Int,
    @Value("\${krs.queue.permit-lifetime}") private val permitLifetime: Duration,
) {
    /** Joining again does not change the position, and an admitted student stays admitted. */
    fun join(
        run: Long,
        student: Long,
    ): Place = checkNotNull(place(redis.execute(JOIN, listOf(waiting(run), arrivals(run), active(run)), "$student")))

    /** Returns null when the student never joined, has left, or has an expired permit. */
    fun find(
        run: Long,
        student: Long,
    ): Place? = place(redis.execute(STATUS, listOf(waiting(run), active(run)), "$student"))

    /**
     * Removes the expired permits and admits the next students, as many as there are free places.
     * Returns the admitted students in the order of their arrival.
     */
    fun admit(run: Long): List<Long> =
        redis
            .execute(ADMIT, listOf(waiting(run), active(run)), "$maxActive", "${permitLifetime.toMillis()}")
            .chunked(2) { (student, _) -> "$student".toLong() }

    /** The waiting place goes first: in the other order, the student could be admitted in between. */
    fun leave(
        run: Long,
        student: Long,
    ) {
        redis.opsForZSet().remove(waiting(run), "$student")
        redis.opsForZSet().remove(active(run), "$student")
    }

    fun length(run: Long) =
        QueueLength(
            waiting = redis.opsForZSet().zCard(waiting(run)) ?: 0,
            admitted = redis.opsForZSet().zCard(active(run)) ?: 0,
        )

    fun ping() {
        redis.execute(RedisCallback { it.ping() })
    }

    fun clear(run: Long) {
        redis.delete(listOf(waiting(run), arrivals(run), active(run)))
    }

    private fun place(answer: List<*>): Place? {
        val (position, expiry) = answer.map { it as Long }
        return when {
            expiry > 0 -> Place.Admitted(Instant.ofEpochMilli(expiry))
            position > 0 -> Place.Waiting(position)
            else -> null
        }
    }

    private fun waiting(run: Long) = "krs:$run:waiting"

    private fun arrivals(run: Long) = "krs:$run:arrivals"

    private fun active(run: Long) = "krs:$run:active"

    private companion object {
        val JOIN = script("join")
        val STATUS = script("status")
        val ADMIT = script("admit")

        fun script(name: String): RedisScript<List<*>> = RedisScript.of(ClassPathResource("queue/$name.lua"), List::class.java)
    }
}
