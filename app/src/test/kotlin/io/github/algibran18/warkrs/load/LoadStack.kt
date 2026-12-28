package io.github.algibran18.warkrs.load

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DriverManagerDataSource
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.io.File
import java.net.ServerSocket
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

private const val PROJECT = "war-krs-load"

/** CPU in percent of one logical processor, and memory in MiB. */
data class Usage(
    val averageCpu: Double,
    val highestCpu: Double,
    val highestMemory: Double,
)

/** What k6 measured. [acceptedEnrollments] are the ids that the students got. */
data class K6Result(
    val metrics: Map<String, Map<String, Double>>,
    val acceptedEnrollments: Set<Long>,
    val usage: Map<String, Usage>,
) {
    fun count(metric: String): Long = metrics[metric]?.get("count")?.toLong() ?: 0

    fun value(
        metric: String,
        statistic: String,
    ): Double = metrics.getValue(metric).getValue(statistic)
}

/**
 * The application of compose.yaml with k6 and Prometheus, as a Docker Compose project of its own. It has other
 * ports and another volume than a normal installation, and nothing of it stays.
 */
class LoadStack(
    private val repository: File,
    private val json: JsonMapper,
) : AutoCloseable {
    private val output = repository.resolve("load/output").apply { mkdirs() }
    private val password = "${UUID.randomUUID()}"
    private val appPort = freePort()
    private val postgresPort = freePort()
    private val prometheusPort = freePort()
    private val settings =
        mapOf(
            "KRS_APP_PORT" to "$appPort",
            "KRS_POSTGRES_PORT" to "$postgresPort",
            "KRS_REDIS_PORT" to "${freePort()}",
            "KRS_PROMETHEUS_PORT" to "$prometheusPort",
            "KRS_POSTGRES_PASSWORD" to password,
            "KRS_PERMIT_SECRET" to "${UUID.randomUUID()}${UUID.randomUUID()}",
        )
    private val http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()

    val jdbc = JdbcTemplate(DriverManagerDataSource("jdbc:postgresql://127.0.0.1:$postgresPort/krs", "krs", password))

    fun start() {
        // A cancelled measurement can leave containers behind, and their volume has another password.
        close()
        Runtime.getRuntime().addShutdownHook(Thread(::close))
        compose("up", "--build", "--wait", "postgres", "redis", "app", "prometheus")
    }

    fun createRun(
        engine: String,
        seed: Long,
        students: Int,
    ): Long = post("/runs", mapOf("engine" to engine, "seed" to seed, "students" to students)).path("id").longValue()

    fun finishRun(run: Long): JsonNode = post("/runs/$run/finish", null)

    /** Sends the rush and waits until the last student has finished. */
    fun sendRush(
        run: Long,
        plan: Any,
        rush: RushSettings,
    ): K6Result {
        val directory = output.resolve("plan").apply { mkdirs() }
        directory.resolve("plan.json").writeText(json.writeValueAsString(plan))
        val environment =
            mapOf(
                "KRS_LOAD_PLAN" to directory.path.replace('\\', '/'),
                "KRS_LOAD_RUN" to "$run",
                "KRS_LOAD_VUS" to "${rush.simulatedUsers}",
                "KRS_LOAD_ARRIVAL_SECONDS" to "${rush.arrivalSeconds}",
                "KRS_LOAD_THINKING_MS" to "${rush.thinkingMillis}",
            )
        val summary = output.resolve("k6-summary.json")
        val messages = output.resolve("k6-messages.log")
        val name = "$PROJECT-k6"
        val arguments = listOf("run", "--rm", "-T", "--no-deps", "--name", name, "k6")
        val process =
            command(composeCommand(arguments), environment)
                .redirectOutput(summary)
                .redirectError(messages)
                .start()
        val samples = mutableListOf<Map<String, Pair<Double, Double>>>()
        val sampler = thread { while (process.isAlive) samples += sampleUsage() }
        if (!process.waitFor(10, TimeUnit.MINUTES)) {
            process.destroyForcibly()
            error("k6 did not finish within 10 minutes. See $messages")
        }
        sampler.join()
        check(process.exitValue() == 0) { "k6 failed. See $messages" }

        val metrics =
            json.readTree(summary).properties().associate { (metric, values) ->
                metric to values.properties().associate { (statistic, value) -> statistic to value.doubleValue() }
            }
        val accepted =
            messages
                .readLines()
                .filter { it.startsWith("accepted ") }
                .flatMap { it.removePrefix("accepted ").split(" ") }
                .mapTo(mutableSetOf()) { it.toLong() }
        return K6Result(metrics, accepted, usage(samples))
    }

    /** The highest value of a metric during the last minutes, as Prometheus saw it. */
    fun highest(
        metric: String,
        seconds: Long,
    ): Double {
        val query = "max_over_time($metric[${seconds}s])".replace("\"", "%22").replace("{", "%7B").replace("}", "%7D")
        val answer = send(HttpRequest.newBuilder(URI("http://127.0.0.1:$prometheusPort/api/v1/query?query=$query")))
        return answer
            .path("data")
            .path("result")
            .path(0)
            .path("value")
            .path(1)
            .stringValue()
            .toDouble()
    }

    /** What a program inside a container prints. */
    fun ask(
        service: String,
        vararg command: String,
    ): String = compose("exec", "-T", service, *command).trim()

    override fun close() {
        compose("--profile", "*", "down", "--volumes", "--remove-orphans", "--timeout", "5")
    }

    private fun usage(samples: List<Map<String, Pair<Double, Double>>>) =
        mapOf("Application" to "app-1", "PostgreSQL" to "postgres-1", "Redis" to "redis-1", "k6" to "k6").mapValues { (_, container) ->
            val found = samples.mapNotNull { it["$PROJECT-$container"] }
            check(found.isNotEmpty()) { "Docker reported nothing about $container." }
            Usage(found.map { it.first }.average(), found.maxOf { it.first }, found.maxOf { it.second })
        }

    private fun sampleUsage(): Map<String, Pair<Double, Double>> {
        val lines = run(listOf("docker", "stats", "--no-stream", "--format", "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}"))
        // A container that is starting or stopping has no numbers yet, or none any more.
        return lines
            .lines()
            .mapNotNull { SAMPLE.matchEntire(it.trim()) }
            .associate { match ->
                val (name, cpu, memory, unit) = match.destructured
                name to (cpu.toDouble() to memory.toDouble() * if (unit == "GiB") 1024 else 1)
            }
    }

    private fun post(
        path: String,
        body: Any?,
    ): JsonNode {
        val content = body?.let { HttpRequest.BodyPublishers.ofString(json.writeValueAsString(it)) }
        return send(
            HttpRequest
                .newBuilder(URI("http://127.0.0.1:$appPort/api/v1$path"))
                .header("Content-Type", "application/json")
                .POST(content ?: HttpRequest.BodyPublishers.noBody()),
        )
    }

    private fun send(request: HttpRequest.Builder): JsonNode {
        val response = http.send(request.timeout(Duration.ofMinutes(2)).build(), HttpResponse.BodyHandlers.ofString())
        check(response.statusCode() in 200..299) { "Unexpected answer ${response.statusCode()}: ${response.body()}" }
        return json.readTree(response.body())
    }

    private fun compose(vararg arguments: String) = run(composeCommand(arguments.toList()))

    private fun composeCommand(arguments: List<String>) =
        listOf("docker", "compose", "-p", PROJECT, "-f", "compose.yaml", "-f", "load/compose.yaml") + arguments

    /** Returns only the normal output. The messages of Docker go to a file. */
    private fun run(command: List<String>): String {
        val messages = output.resolve("docker-messages.log")
        val process = command(command).redirectError(ProcessBuilder.Redirect.appendTo(messages)).start()
        val text = process.inputStream.bufferedReader().readText()
        check(process.waitFor() == 0) { "${command.take(2).joinToString(" ")} failed. See $messages" }
        return text
    }

    private fun command(
        command: List<String>,
        more: Map<String, String> = emptyMap(),
    ) = ProcessBuilder(command).directory(repository).apply { environment() += settings + more }

    private companion object {
        val SAMPLE = Regex("""([^|]+)\|([\d.]+)%\|([\d.]+)(MiB|GiB) / .*""")

        fun freePort() = ServerSocket(0).use { it.localPort }
    }
}

data class RushSettings(
    val students: Int,
    /** All students arrive within this time. */
    val arrivalSeconds: Int = 60,
    /** The pause between two attempts to enroll. */
    val thinkingMillis: Int = 500,
) {
    /** Up to 5,800 students were there at the same time in the trials with 10,000. */
    val simulatedUsers = maxOf(100, students * 8 / 10)
}
