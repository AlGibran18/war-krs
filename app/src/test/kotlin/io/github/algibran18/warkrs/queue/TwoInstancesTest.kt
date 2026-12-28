package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.WarKrsApplication
import io.github.algibran18.warkrs.crash.waitUntil
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.builder.SpringApplicationBuilder
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory
import org.springframework.data.redis.core.StringRedisTemplate
import org.testcontainers.postgresql.PostgreSQLContainer
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors

private const val STUDENTS = 1000
private const val PLACES = 200

@IntegrationTest
class TwoInstancesTest(
    @Autowired private val campus: Campus,
    @Autowired private val queue: WaitingQueue,
    @Autowired private val redis: StringRedisTemplate,
    @Autowired private val redisServer: LettuceConnectionFactory,
    @Autowired private val postgres: PostgreSQLContainer,
) {
    @Test
    fun `two instances together never admit more students than the limit`() {
        val run = campus.startRun(students = STUDENTS)
        val second =
            SpringApplicationBuilder(WarKrsApplication::class.java).run(
                "--server.port=0",
                "--spring.data.redis.host=${redisServer.hostName}",
                "--spring.data.redis.port=${redisServer.port}",
                "--spring.datasource.url=${postgres.jdbcUrl}",
                "--spring.datasource.username=${postgres.username}",
                "--spring.datasource.password=${postgres.password}",
            )
        second.use {
            val queues = listOf(queue, second.getBean(WaitingQueue::class.java))
            assertThat(queues.distinct()).hasSize(2)

            // Both also admit on their own every 100 ms. Calling it after each join makes them meet far more often.
            together(16) { worker ->
                for (student in 1L..STUDENTS) {
                    if (student.toInt() % 16 != worker) continue
                    queues[worker % 2].join(run, student)
                    queues[worker / 2 % 2].admit(run)
                    assertThat(active(run)).isLessThanOrEqualTo(PLACES.toLong())
                }
            }
            assertThat(active(run)).isEqualTo(PLACES.toLong())
            assertThat(waitingArrivals(run)).describedAs("the first ones were admitted").isEqualTo((PLACES + 1L..STUDENTS).toList())

            // Places become free one after another, and both instances want to fill them.
            val admitted = checkNotNull(redis.opsForZSet().range("krs:$run:active", 0, -1)).map(String::toLong)
            together(16) { worker ->
                admitted.filterIndexed { index, _ -> index % 16 == worker }.forEach {
                    queues[worker % 2].leave(run, it)
                    queues[worker / 2 % 2].admit(run)
                    assertThat(active(run)).isLessThanOrEqualTo(PLACES.toLong())
                }
            }
            waitUntil("every place is taken again") { active(run) == PLACES.toLong() }
            assertThat(waitingArrivals(run)).isEqualTo((2 * PLACES + 1L..STUDENTS).toList())
        }
    }

    private fun active(run: Long) = checkNotNull(redis.opsForZSet().zCard("krs:$run:active"))

    private fun waitingArrivals(run: Long) =
        checkNotNull(redis.opsForZSet().rangeWithScores("krs:$run:waiting", 0, -1)).map { checkNotNull(it.score).toLong() }

    private fun together(
        workers: Int,
        work: (Int) -> Unit,
    ) {
        val start = CyclicBarrier(workers)
        Executors.newFixedThreadPool(workers).use { threads ->
            List(workers) { worker ->
                threads.submit {
                    start.await()
                    work(worker)
                }
            }.forEach { it.get() }
        }
    }
}
