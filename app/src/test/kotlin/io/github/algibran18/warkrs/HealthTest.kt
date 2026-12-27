package io.github.algibran18.warkrs

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT
import org.springframework.boot.test.web.server.LocalServerPort
import org.springframework.context.annotation.Import
import org.springframework.test.annotation.DirtiesContext
import org.testcontainers.postgresql.PostgreSQLContainer
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse

// Nothing listens on port 1, so a connection to it is refused at once.
private const val REDIS_DOWN = "spring.data.redis.port=1"

class HealthTest {
    @Nested
    @IntegrationTest
    inner class EverythingRuns {
        @LocalServerPort
        private var port = 0

        @Test
        fun `the application is healthy and ready`() {
            assertThat(status(port, "/actuator/health")).isEqualTo(200)
            assertThat(status(port, "/actuator/health/readiness")).isEqualTo(200)
        }
    }

    @Nested
    @SpringBootTest(webEnvironment = RANDOM_PORT, properties = [REDIS_DOWN])
    @Import(PostgresContainerConfig::class)
    inner class RedisIsDown {
        @LocalServerPort
        private var port = 0

        @Test
        fun `the failure is visible but the application stays ready`() {
            assertThat(status(port, "/actuator/health")).isEqualTo(503)
            assertThat(status(port, "/actuator/health/readiness")).isEqualTo(200)
        }
    }

    // The migrations need PostgreSQL at the start, so it stops only after that.
    @Nested
    @SpringBootTest(webEnvironment = RANDOM_PORT, properties = [REDIS_DOWN, "spring.application.name=postgres-stops"])
    @Import(PostgresContainerConfig::class)
    @DirtiesContext
    inner class PostgresStops(
        @Autowired private val postgres: PostgreSQLContainer,
    ) {
        @LocalServerPort
        private var port = 0

        @Test
        fun `the application stays alive but is not ready any more`() {
            assertThat(status(port, "/actuator/health/readiness")).isEqualTo(200)

            postgres.stop()

            assertThat(status(port, "/actuator/health/liveness")).isEqualTo(200)
            assertThat(status(port, "/actuator/health/readiness")).isEqualTo(503)
        }
    }

    private fun status(
        port: Int,
        path: String,
    ): Int {
        val request = HttpRequest.newBuilder(URI("http://localhost:$port$path")).build()
        return HttpClient.newHttpClient().use {
            it.send(request, HttpResponse.BodyHandlers.discarding()).statusCode()
        }
    }
}
