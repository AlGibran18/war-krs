package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.crash.waitUntil
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RunService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.EnumSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.data.redis.core.StringRedisTemplate
import java.util.UUID

@IntegrationTest
class QueueApiTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val runs: RunService,
    @Autowired private val queue: WaitingQueue,
    @Autowired private val redis: StringRedisTemplate,
) {
    @ParameterizedTest
    @EnumSource(Engine::class)
    fun `a student joins, gets a permit, enrolls, and leaves`(engine: Engine) {
        val run = campus.startSimpleRun(engine)

        assertThat(api.joinQueue(run, 5).status).isEqualTo(202)
        val permit = api.waitForPermit(run, 5)
        assertThat(api.waitForPermit(run, 5)).describedAs("asking again").isEqualTo(permit)

        assertThat(api.enrollAsync(run, 1, UUID.randomUUID(), permit).join().status).isEqualTo(201)
        assertThat(campus.enrolledStudents(section = 1)).containsExactly(5)
        assertThat(api.leaveQueue(run, 5).status).isEqualTo(204)
        assertThat(api.leaveQueue(run, 5).status).describedAs("leaving again").isEqualTo(204)
        assertThat(api.queueStatus(run, 5).code).isEqualTo("NOT_IN_QUEUE")
    }

    @Test
    fun `a waiting student sees the position and when to ask again`() {
        val run = campus.startRun(students = 300)
        // More than the 200 places, so the last ones have to wait.
        for (student in 1L..203L) queue.join(run, student)
        waitUntil("the first students are admitted") { queue.find(run, 200) is Place.Admitted }

        val answer = api.queueStatus(run, 203)

        assertThat(answer.status).isEqualTo(200)
        assertThat(answer.body.path("status").stringValue()).isEqualTo("WAITING")
        assertThat(answer.body.path("position").longValue()).isEqualTo(3)
        assertThat(answer.retryAfter).isEqualTo("1")
    }

    @Test
    fun `only students of the run can join`() {
        val run = campus.startRun(students = 10)

        assertThat(api.joinQueue(run, 10).status).isEqualTo(202)
        for (stranger in listOf(0L, 11L, -1L)) assertThat(api.joinQueue(run, stranger).code).isEqualTo("NOT_FOUND")
        assertThat(api.queueStatus(run, 9).code).describedAs("never joined").isEqualTo("NOT_IN_QUEUE")
        assertThat(api.post("/runs/$run/queue", emptyMap<String, Any>()).code).isEqualTo("INVALID_REQUEST")
    }

    @Test
    fun `finishing a run closes its queue and removes it`() {
        val run = campus.startRun()
        api.joinQueue(run, 1)
        api.waitForPermit(run, 1)
        assertThat(redis.keys("krs:$run:*")).isNotEmpty()

        runs.finish(run)

        assertThat(redis.keys("krs:$run:*")).isEmpty()
        assertThat(api.joinQueue(run, 2).code).isEqualTo("TERM_CLOSED")
        assertThat(api.queueStatus(run, 1).code).isEqualTo("TERM_CLOSED")
        assertThat(api.leaveQueue(run, 1).code).isEqualTo("TERM_CLOSED")
        assertThat(api.joinQueue(run + 1000, 2).code).isEqualTo("NOT_FOUND")
    }

    @Test
    fun `a new run starts with an empty queue, even when its number was used before`() {
        val next = campus.startRun() + 1
        queue.join(next, 7)

        val run = campus.startRun()

        assertThat(run).isEqualTo(next)
        assertThat(queue.find(run, 7)).isNull()
    }
}
