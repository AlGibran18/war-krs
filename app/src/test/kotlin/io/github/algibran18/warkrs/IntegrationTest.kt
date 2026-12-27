package io.github.algibran18.warkrs

import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import

/** The whole application on a random port, with real PostgreSQL and Redis. Tests share one instance. */
@Target(AnnotationTarget.CLASS)
@Retention(AnnotationRetention.RUNTIME)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresContainerConfig::class, RedisContainerConfig::class, Campus::class, ApiClient::class, RowLock::class)
annotation class IntegrationTest
