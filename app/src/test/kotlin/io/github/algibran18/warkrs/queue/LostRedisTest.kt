package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.ApiResponse
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.PostgresContainerConfig
import io.github.algibran18.warkrs.api.ApiErrors
import io.github.algibran18.warkrs.api.BusyAnswers
import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.checker.ViolationChecker
import io.github.algibran18.warkrs.crash.CrashingRedis
import io.github.algibran18.warkrs.crash.waitUntil
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RunGate
import io.github.algibran18.warkrs.run.RunService
import io.github.algibran18.warkrs.run.SeedData
import io.micrometer.core.instrument.simple.SimpleMeterRegistry
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.dao.DataAccessException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.annotation.DirtiesContext
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.json.JsonMapper
import java.time.Duration
import java.util.UUID

/** Kills Redis, so it needs one of its own. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresContainerConfig::class, Campus::class, ApiClient::class)
@DirtiesContext
class LostRedisTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val state: QueueState,
    @Autowired private val queue: WaitingQueue,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val transaction: TransactionTemplate,
    @Autowired private val gate: RunGate,
    @Autowired private val seedData: SeedData,
    @Autowired private val checker: ViolationChecker,
    @Autowired private val json: JsonMapper,
    @Autowired private val busyAnswers: BusyAnswers,
) {
    @Test
    fun `losing Redis stops only the queue`() {
        val run = campus.startSimpleRun(Engine.SAFE)
        waitUntil("the queue works") { api.joinQueue(run, 1).status == 202 }
        val permit = api.waitForPermit(run, 1)

        redis.kill()
        val counted = busyAnswers.counts().getValue(BusyCause.REDIS)

        // One after another, so a request that waits for the full command timeout of 2 seconds would show.
        assertThat(api.joinQueue(run, 2)).satisfies(::isBusy)
        val before = System.nanoTime()
        assertThat(api.joinQueue(run, 2)).satisfies(::isBusy)
        assertThat(api.queueStatus(run, 1)).satisfies(::isBusy)
        assertThat(api.leaveQueue(run, 1)).satisfies(::isBusy)
        assertThat(Duration.ofNanos(System.nanoTime() - before)).isLessThan(Duration.ofSeconds(2))
        assertThat(busyAnswers.counts().getValue(BusyCause.REDIS) - counted).isEqualTo(4)

        assertThat(api.enrollAsync(run, 1, UUID.randomUUID(), permit).join().status).isEqualTo(201)
        assertThat(api.post("/runs/$run/finish").body.path("violations")).allMatch { it.intValue() == 0 }
        val next = campus.startRun(engine = Engine.SAFE)

        redis.start()

        waitUntil("the queue works again") { api.joinQueue(next, 3).status == 202 }
        api.waitForPermit(next, 3)
        assertThat(api.queueStatus(next, 4).code).isEqualTo("NOT_IN_QUEUE")
    }

    @Test
    fun `a frozen Redis does not hold up the requests`() {
        val run = campus.startSimpleRun(Engine.SAFE)
        waitUntil("the queue works") { api.joinQueue(run, 1).status == 202 }
        val permit = api.waitForPermit(run, 1)

        redis.freeze()
        try {
            waitUntil("the application has noticed it") { api.queueStatus(run, 1).code == "BUSY" && !state.works }

            // Each of them would wait for 2 seconds.
            val before = System.nanoTime()
            repeat(5) { assertThat(api.queueStatus(run, 1)).satisfies(::isBusy) }
            assertThat(Duration.ofNanos(System.nanoTime() - before)).isLessThan(Duration.ofSeconds(2))
            assertThat(api.enrollAsync(run, 1, UUID.randomUUID(), permit).join().status).isEqualTo(201)
        } finally {
            redis.thaw()
        }

        waitUntil("the queue works again") { api.queueStatus(run, 1).status == 200 }
        assertThat(api.waitForPermit(run, 1)).describedAs("Redis has kept its data").isEqualTo(permit)
    }

    /** Until the next admission fails, up to 100 ms after Redis has stopped, the requests still try to reach it. */
    @Test
    fun `the first moment without Redis is safe, too`() {
        val run = campus.startSimpleRun(Engine.SAFE)
        waitUntil("the queue works") { api.joinQueue(run, 1).status == 202 }
        val unaware = QueueState().apply { works = true }
        val runs = RunService(jdbc, transaction, gate, seedData, checker, json, queue, unaware)

        redis.kill()
        try {
            val before = System.nanoTime()
            val failures = List(3) { assertThrows<DataAccessException> { queue.join(run, 2) } }
            val busy = BusyAnswers(SimpleMeterRegistry())
            assertThat(Duration.ofNanos(System.nanoTime() - before)).describedAs("nobody waits").isLessThan(Duration.ofSeconds(2))
            assertThat(failures.map { ApiErrors(busy).handleNoDefiniteAnswer(it).statusCode.value() }).containsOnly(503)
            assertThat(busy.counts().filterValues { it > 0 }).isEqualTo(mapOf(BusyCause.REDIS to 3L))

            assertThat(runs.finish(run)).isNotNull()
            assertThat(unaware.works).isTrue()
        } finally {
            redis.start()
        }
    }

    private fun isBusy(answer: ApiResponse) {
        assertThat(answer.status).isEqualTo(503)
        assertThat(answer.code).isEqualTo("BUSY")
        assertThat(answer.retryAfter).isEqualTo("1")
    }

    companion object {
        private val redis = CrashingRedis()

        @JvmStatic
        @DynamicPropertySource
        fun address(registry: DynamicPropertyRegistry) {
            registry.add("spring.data.redis.port") { redis.port }
        }

        @JvmStatic
        @AfterAll
        fun stop() = redis.close()
    }
}
