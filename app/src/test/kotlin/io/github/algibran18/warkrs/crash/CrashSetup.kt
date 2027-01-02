package io.github.algibran18.warkrs.crash

import com.github.dockerjava.api.DockerClient
import io.github.algibran18.warkrs.imageFromCompose
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.testcontainers.containers.GenericContainer
import org.testcontainers.postgresql.PostgreSQLContainer
import java.io.File
import java.net.ServerSocket
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.UUID
import java.util.concurrent.TimeUnit

/** Something that can be ended without any warning, and started again with the same data. */
interface Component {
    val name: String

    fun kill()

    fun start()
}

/** Killing the first process of a container also ends all others at once. */
class KillableContainer(
    private val container: GenericContainer<*>,
    // A fixed port, because Docker would choose another random one after a restart.
    val port: Int,
    portInside: Int,
) : AutoCloseable {
    private val docker: DockerClient = container.dockerClient

    init {
        container.portBindings = listOf("127.0.0.1:$port:$portInside")
        container.start()
    }

    fun kill() {
        docker.killContainerCmd(container.containerId).withSignal("KILL").exec()
        waitUntil("the container has stopped") { !isRunning() }
    }

    fun start() {
        docker.startContainerCmd(container.containerId).exec()
    }

    /** The processes stop where they are, but the connections stay open. */
    fun freeze() {
        docker.pauseContainerCmd(container.containerId).exec()
    }

    fun thaw() {
        docker.unpauseContainerCmd(container.containerId).exec()
    }

    /** Other containers reach this one here, without the computer in between. */
    val addressInDocker: String
        get() =
            checkNotNull(
                container.containerInfo.networkSettings.networks.values
                    .first()
                    .ipAddress,
            )

    private fun isRunning() =
        docker
            .inspectContainerCmd(container.containerId)
            .exec()
            .state.running == true

    override fun close() = container.stop()
}

/** A throwaway PostgreSQL, which keeps its data. */
class CrashingPostgres :
    Component,
    AutoCloseable {
    override val name = "PostgreSQL"
    val password = "${UUID.randomUUID()}"
    private val container =
        KillableContainer(
            PostgreSQLContainer(imageFromCompose("postgres"))
                .withCommand("postgres")
                .withDatabaseName("krs")
                .withUsername("krs")
                .withPassword(password),
            freePort(),
            5432,
        )
    val port = container.port

    val addressInDocker get() = container.addressInDocker

    val jdbc = JdbcTemplate(DriverManagerDataSource("jdbc:postgresql://127.0.0.1:$port/krs", "krs", password))

    override fun kill() = container.kill()

    override fun start() = container.start()

    override fun close() = container.close()
}

/** A throwaway Redis with the settings of compose.yaml: it is empty after a restart. */
class CrashingRedis :
    Component,
    AutoCloseable {
    override val name = "Redis"
    private val container =
        KillableContainer(
            GenericContainer(imageFromCompose("redis"))
                .withExposedPorts(6379)
                .withCommand("redis-server", "--save", "", "--appendonly", "no"),
            freePort(),
            6379,
        )
    val port = container.port
    val addressInDocker get() = container.addressInDocker

    override fun kill() = container.kill()

    override fun start() = container.start()

    fun freeze() = container.freeze()

    fun thaw() = container.thaw()

    override fun close() = container.close()
}

/** The packaged application in a process of its own, so that it can die without its tests. */
class CrashingApplication(
    private val postgres: CrashingPostgres,
    private val secret: String,
    /** Nothing listens on port 1. Enrollments do not need Redis. */
    private val redisPort: Int = 1,
    private val javaArguments: List<String> = emptyList(),
    private val arguments: List<String> = emptyList(),
) : Component,
    AutoCloseable {
    override val name = "Application"
    val port = freePort()

    private val log = File(System.getProperty("krs.repository"), "app/build/crash-report/application.log")
    private lateinit var process: Process
    private val http = HttpClient.newHttpClient()

    init {
        log.parentFile.mkdirs()
        log.delete()
        // Also when the build is cancelled. A second call does nothing.
        Runtime.getRuntime().addShutdownHook(Thread(::close))
    }

    override fun start() {
        val java = File(System.getProperty("java.home"), "bin/java").path
        val builder =
            ProcessBuilder(listOf(java) + javaArguments + listOf("-jar", System.getProperty("krs.jar"), "--server.port=$port") + arguments)
        builder.environment() +=
            mapOf(
                "KRS_POSTGRES_HOST" to "127.0.0.1",
                "KRS_POSTGRES_PORT" to "${postgres.port}",
                "KRS_POSTGRES_PASSWORD" to postgres.password,
                "KRS_PERMIT_SECRET" to secret,
                "KRS_REDIS_PORT" to "$redisPort",
            )
        process =
            builder
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.appendTo(log))
                .start()
    }

    override fun kill() {
        // SIGKILL on Linux and TerminateProcess on Windows. The application cannot react to either.
        process.destroyForcibly()
        check(process.waitFor(10, TimeUnit.SECONDS)) { "The application did not stop." }
    }

    /** Ready means that the application reaches PostgreSQL. */
    fun waitUntilReady() =
        waitUntil("the application is ready") {
            check(process.isAlive) { "The application ended by itself. See $log" }
            val request =
                HttpRequest
                    .newBuilder(URI("http://localhost:$port/actuator/health/readiness"))
                    .timeout(Duration.ofSeconds(5))
                    .build()
            runCatching { http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode() }.getOrNull() == 200
        }

    override fun close() {
        if (::process.isInitialized) process.destroyForcibly().waitFor(10, TimeUnit.SECONDS)
    }
}

private fun freePort() = ServerSocket(0).use { it.localPort }

fun waitUntil(
    what: String,
    condition: () -> Boolean,
) {
    val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(60)
    while (!condition()) {
        check(System.nanoTime() < deadline) { "Waited too long until $what." }
        Thread.sleep(20)
    }
}
