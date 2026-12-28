package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.ApiResponse
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.PostgresContainerConfig
import io.github.algibran18.warkrs.crash.CrashingRedis
import io.github.algibran18.warkrs.crash.waitUntil
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.test.annotation.DirtiesContext
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import java.time.Duration
import java.util.UUID

/** Kills Redis, so it needs one of its own. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresContainerConfig::class, Campus::class, ApiClient::class)
@DirtiesContext
class LostRedisTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
) {
    @Test
    fun `losing Redis stops only the queue`() {
        val run = campus.startSimpleRun(Engine.SAFE)
        api.joinQueue(run, 1)
        val permit = api.waitForPermit(run, 1)

        redis.kill()

        // One after another, so a request that waits for the full command timeout of 2 seconds would show.
        assertThat(api.joinQueue(run, 2)).satisfies(::isBusy)
        val before = System.nanoTime()
        assertThat(api.joinQueue(run, 2)).satisfies(::isBusy)
        assertThat(api.queueStatus(run, 1)).satisfies(::isBusy)
        assertThat(api.leaveQueue(run, 1)).satisfies(::isBusy)
        assertThat(Duration.ofNanos(System.nanoTime() - before)).isLessThan(Duration.ofSeconds(2))

        assertThat(api.enrollAsync(run, 1, UUID.randomUUID(), permit).join().status).isEqualTo(201)
        assertThat(api.post("/runs/$run/finish").body.path("violations")).allMatch { it.intValue() == 0 }
        val next = campus.startRun(engine = Engine.SAFE)

        redis.start()

        waitUntil("the queue works again") { api.joinQueue(next, 3).status == 202 }
        api.waitForPermit(next, 3)
        assertThat(api.queueStatus(next, 4).code).isEqualTo("NOT_IN_QUEUE")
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
