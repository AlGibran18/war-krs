package io.github.algibran18.warkrs

import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.context.annotation.Bean
import org.testcontainers.containers.GenericContainer
import org.testcontainers.postgresql.PostgreSQLContainer
import org.testcontainers.utility.DockerImageName
import java.io.File

private val composeText = File(System.getProperty("krs.compose-file")).readText()

internal fun imageFromCompose(name: String): DockerImageName {
    val image =
        Regex("""image:\s*($name:\S+)""").find(composeText)?.groupValues?.get(1)
            ?: error("compose.yaml has no pinned image for $name")
    return DockerImageName.parse(image).asCompatibleSubstituteFor(name)
}

@TestConfiguration(proxyBeanMethods = false)
class PostgresContainerConfig {
    // Testcontainers starts PostgreSQL with fsync=off by default. The plain command restores the
    // durable settings that the project promises.
    @Bean
    @ServiceConnection
    fun postgres(): PostgreSQLContainer = PostgreSQLContainer(imageFromCompose("postgres")).withCommand("postgres")
}

@TestConfiguration(proxyBeanMethods = false)
class RedisContainerConfig {
    @Bean
    @ServiceConnection(name = "redis")
    fun redis(): GenericContainer<*> = GenericContainer(imageFromCompose("redis")).withExposedPorts(6379)
}
