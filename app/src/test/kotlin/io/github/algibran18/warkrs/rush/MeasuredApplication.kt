package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.WarKrsApplication
import io.github.algibran18.warkrs.crash.CrashingApplication
import io.github.algibran18.warkrs.crash.CrashingPostgres
import io.github.algibran18.warkrs.crash.CrashingRedis
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory
import org.springframework.boot.builder.SpringApplicationBuilder
import org.springframework.boot.context.TypeExcludeFilter
import org.springframework.context.ApplicationContextInitializer
import org.springframework.context.ConfigurableApplicationContext
import org.springframework.core.type.classreading.MetadataReader
import org.springframework.core.type.classreading.MetadataReaderFactory
import org.testcontainers.containers.GenericContainer
import org.testcontainers.containers.wait.strategy.Wait
import org.testcontainers.utility.MountableFile
import java.io.File
import java.net.URI

/** Where the application runs, seen from the simulated students. */
enum class Place {
    /** Inside the process of the students, as in the other reports of rushes. */
    SAME_PROCESS,

    /** On the same computer, in a process of its own. */
    OWN_PROCESS,

    /** In a container next to PostgreSQL, as with Docker Compose. */
    DOCKER,
}

/** A freshly started application, and the numbers that it publishes about itself. */
class MeasuredApplication private constructor(
    val port: Int,
    private val stop: () -> Unit,
) : AutoCloseable {
    /** Every line of the metrics, with its labels, and its value. */
    fun metrics(): Map<String, Double> =
        URI("http://localhost:$port/actuator/prometheus")
            .toURL()
            .readText()
            .lines()
            .filter { it.isNotBlank() && !it.startsWith("#") }
            .associate { it.substringBeforeLast(" ") to it.substringAfterLast(" ").toDouble() }

    override fun close() = stop()

    companion object {
        fun start(
            place: Place,
            postgres: CrashingPostgres,
            redis: CrashingRedis,
            secret: String,
            arguments: List<String>,
        ): MeasuredApplication =
            when (place) {
                Place.SAME_PROCESS -> {
                    val settings =
                        mapOf(
                            "server.port" to "0",
                            "KRS_POSTGRES_HOST" to "127.0.0.1",
                            "KRS_POSTGRES_PORT" to "${postgres.port}",
                            "KRS_POSTGRES_PASSWORD" to postgres.password,
                            // The tests have a secret of their own, which would win against KRS_PERMIT_SECRET.
                            "krs.permit-secret" to secret,
                            "KRS_REDIS_PORT" to "${redis.port}",
                        ).map { "--${it.key}=${it.value}" }
                    val context =
                        SpringApplicationBuilder(WarKrsApplication::class.java)
                            .initializers(ApplicationContextInitializer<ConfigurableApplicationContext> { it.beanFactory.leaveOutTests() })
                            .run(*(settings + arguments).toTypedArray())
                    MeasuredApplication(context.environment.getRequiredProperty("local.server.port").toInt(), context::close)
                }

                Place.OWN_PROCESS -> {
                    val application = CrashingApplication(postgres, secret, redis.port, listOf(memory), arguments)
                    application.start()
                    application.waitUntilReady()
                    MeasuredApplication(application.port, application::close)
                }

                Place.DOCKER -> {
                    val container =
                        GenericContainer(javaImage())
                            .withCopyFileToContainer(MountableFile.forHostPath(System.getProperty("krs.jar")), "/app.jar")
                            .withCommand("java", memory, "-jar", "/app.jar", *arguments.toTypedArray())
                            .withEnv("KRS_POSTGRES_HOST", postgres.addressInDocker)
                            .withEnv("KRS_POSTGRES_PORT", "5432")
                            .withEnv("KRS_POSTGRES_PASSWORD", postgres.password)
                            .withEnv("KRS_PERMIT_SECRET", secret)
                            .withEnv("KRS_REDIS_HOST", redis.addressInDocker)
                            .withEnv("KRS_REDIS_PORT", "6379")
                            .withExposedPorts(8080)
                            .waitingFor(Wait.forHttp("/actuator/health/readiness"))
                    container.start()
                    MeasuredApplication(container.getMappedPort(8080), container::stop)
                }
            }

        /** The memory of the test process, so that the application has the same everywhere. */
        private val memory = "-Xmx${Runtime.getRuntime().maxMemory() / 1024 / 1024}m"

        /** The one that the Dockerfile runs the application with. */
        private fun javaImage() =
            File(System.getProperty("krs.repository"), "Dockerfile").readLines().last { it.startsWith("FROM ") }.substringAfter(" ")

        /** Without this, the application would also find the components of the tests and start their containers. */
        private fun ConfigurableListableBeanFactory.leaveOutTests() = registerSingleton("leaveOutTests", LeaveOutTests)
    }
}

private object LeaveOutTests : TypeExcludeFilter() {
    private val tests =
        LeaveOutTests::class.java.protectionDomain.codeSource.location
            .toString()

    override fun match(
        reader: MetadataReader,
        factory: MetadataReaderFactory,
    ): Boolean =
        reader.resource.url
            .toString()
            .startsWith(tests)

    override fun equals(other: Any?) = this === other

    override fun hashCode() = System.identityHashCode(this)
}
