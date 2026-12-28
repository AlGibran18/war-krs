package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.crash.waitUntil
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.data.redis.core.StringRedisTemplate
import java.time.Duration
import java.util.concurrent.Callable
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** Uses a run that does not exist, so the application never admits anybody in between. */
private const val RUN = -1L

@IntegrationTest
class WaitingQueueTest(
    @Autowired private val redis: StringRedisTemplate,
) {
    private val queue = queue(maxActive = 2)

    @BeforeEach
    fun empty() = queue.clear(RUN)

    @Test
    fun `students are admitted in the order of their arrival`() {
        val arrivals = (1L..20L).shuffled()

        val positions = arrivals.map { queue.join(RUN, it) }

        assertThat(positions).isEqualTo((1L..20L).map(Place::Waiting))
        assertThat(queue(maxActive = 5).admit(RUN)).isEqualTo(arrivals.take(5))
        assertThat(queue(maxActive = 20).admit(RUN)).isEqualTo(arrivals.drop(5))
    }

    @Test
    fun `joining again does not change the position`() {
        for (student in 1L..3L) queue.join(RUN, student)

        assertThat(queue.join(RUN, 1)).isEqualTo(Place.Waiting(1))
        assertThat(queue.join(RUN, 2)).isEqualTo(Place.Waiting(2))
    }

    @Test
    fun `concurrent joins keep one position per student`() {
        val students = 1L..50L
        val start = CyclicBarrier(200)

        // Four requests of every student, all at the same moment.
        val answers =
            Executors.newFixedThreadPool(200).use { threads ->
                List(200) { index ->
                    threads.submit(
                        Callable {
                            val student = 1L + index % 50
                            start.await()
                            student to queue.join(RUN, student)
                        },
                    )
                }.map { it.get() }
            }

        // Nobody was admitted, so a position can never change.
        val places = answers.groupBy({ it.first }, { it.second }).mapValues { it.value.distinct() }
        assertThat(places.values).allMatch { it.size == 1 }
        assertThat(places.values.map { it.single() }).containsExactlyInAnyOrderElementsOf(students.map(Place::Waiting))
        val order = places.entries.sortedBy { (it.value.single() as Place.Waiting).position }.map { it.key }
        assertThat(queue(maxActive = 50).admit(RUN)).isEqualTo(order)
    }

    @Test
    fun `asking twice gives the same permit time`() {
        queue.join(RUN, 1)
        queue.admit(RUN)

        val place = queue.find(RUN, 1)

        assertThat(place).isInstanceOf(Place.Admitted::class.java)
        assertThat(queue.join(RUN, 1)).isEqualTo(place)
        queue.admit(RUN)
        assertThat(queue.find(RUN, 1)).isEqualTo(place)
    }

    @Test
    fun `nobody is admitted while every place is taken, and leaving frees one`() {
        for (student in 1L..4L) queue.join(RUN, student)
        assertThat(queue.admit(RUN)).containsExactly(1, 2)
        assertThat(queue.admit(RUN)).isEmpty()

        queue.leave(RUN, 1)

        assertThat(queue.find(RUN, 1)).isNull()
        assertThat(queue.admit(RUN)).containsExactly(3)
    }

    @Test
    fun `a student can also leave while waiting`() {
        for (student in 1L..4L) queue.join(RUN, student)

        queue.leave(RUN, 1)

        assertThat(queue.find(RUN, 2)).isEqualTo(Place.Waiting(1))
        assertThat(queue.admit(RUN)).containsExactly(2, 3)
    }

    /** One thread admits all the time, so it often runs while a student leaves. */
    @Test
    fun `a student who leaves is never admitted afterwards`() {
        val large = queue(maxActive = 5000)
        val students = 1L..2000L
        val done = AtomicBoolean()

        Executors.newSingleThreadExecutor().use { thread ->
            val admissions = thread.submit { while (!done.get()) large.admit(RUN) }
            try {
                for (student in students) {
                    large.join(RUN, student)
                    large.leave(RUN, student)
                }
            } finally {
                done.set(true)
            }
            admissions.get()
        }

        assertThat(large.length(RUN)).isEqualTo(QueueLength(waiting = 0, admitted = 0))
    }

    @Test
    fun `a student who disappears loses the place when the permit expires`() {
        val shortQueue = queue(maxActive = 1, permitLifetime = Duration.ofMillis(200))
        for (student in 1L..2L) shortQueue.join(RUN, student)
        assertThat(shortQueue.admit(RUN)).containsExactly(1)
        assertThat(shortQueue.find(RUN, 1)).isInstanceOf(Place.Admitted::class.java)

        waitUntil("the permit has expired") { shortQueue.find(RUN, 1) == null }

        assertThat(shortQueue.admit(RUN)).containsExactly(2)
    }

    @Test
    fun `a student with a permit that has just expired starts again at the end`() {
        val shortQueue = queue(maxActive = 1, permitLifetime = Duration.ofMillis(200))
        for (student in 1L..2L) shortQueue.join(RUN, student)
        shortQueue.admit(RUN)
        waitUntil("the permit has expired") { shortQueue.find(RUN, 1) == null }

        // Nothing has removed the expired permit yet.
        assertThat(shortQueue.join(RUN, 1)).isEqualTo(Place.Waiting(2))
        assertThat(queue(maxActive = 1).admit(RUN)).containsExactly(2)
    }

    private fun queue(
        maxActive: Int,
        permitLifetime: Duration = Duration.ofMinutes(2),
    ) = WaitingQueue(redis, maxActive, permitLifetime)
}
