package io.github.algibran18.warkrs

import io.github.algibran18.warkrs.crash.waitUntil
import io.github.algibran18.warkrs.queue.Permit
import io.github.algibran18.warkrs.queue.Permits
import org.springframework.boot.test.context.TestComponent
import org.springframework.core.env.Environment
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CompletableFuture

data class ApiResponse(
    val status: Int,
    val body: JsonNode,
    val retryAfter: String? = null,
) {
    /** The refusal code, or null for a success. */
    val code: String? get() = body.path("code").stringValue(null)
}

/** Far above every limit of the application. Without it, a missing limit would hang a test instead of failing it. */
private val PATIENCE = Duration.ofSeconds(30)

@TestComponent
class ApiClient(
    private val environment: Environment,
    private val json: JsonMapper,
    private val permits: Permits,
) {
    private val http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()

    fun get(path: String): ApiResponse = send(request(path).GET())

    fun post(
        path: String,
        body: Any? = null,
        headers: Map<String, String> = emptyMap(),
    ): ApiResponse = postAsync(path, body, headers).join()

    fun enroll(
        run: Long,
        student: Long,
        section: Long,
        key: UUID = UUID.randomUUID(),
    ): ApiResponse = enrollAsync(run, student, section, key).join()

    fun enrollAsync(
        run: Long,
        student: Long,
        section: Long,
        key: UUID,
    ): CompletableFuture<ApiResponse> = enrollAsync(run, section, key, permits.sign(Permit(run, student, Instant.now().plusSeconds(120))))

    fun enrollAsync(
        run: Long,
        section: Long,
        key: UUID,
        permit: String,
    ): CompletableFuture<ApiResponse> =
        postAsync(
            "/runs/$run/enrollments",
            mapOf("sectionId" to section),
            mapOf("X-Queue-Permit" to permit, "Idempotency-Key" to "$key"),
        )

    fun cancel(
        run: Long,
        student: Long,
        enrollment: Long,
    ): ApiResponse = cancelAsync(run, student, enrollment).join()

    fun cancelAsync(
        run: Long,
        student: Long,
        enrollment: Long,
        permitExpiresAt: Instant = Instant.now().plusSeconds(120),
    ): CompletableFuture<ApiResponse> =
        http
            .sendAsync(
                request("/runs/$run/enrollments/$enrollment")
                    .header("X-Queue-Permit", permits.sign(Permit(run, student, permitExpiresAt)))
                    .DELETE()
                    .build(),
                HttpResponse.BodyHandlers.ofString(),
            ).thenApply(::read)

    fun joinQueue(
        run: Long,
        student: Long,
    ): ApiResponse = post("/runs/$run/queue", mapOf("studentId" to student))

    fun queueStatus(
        run: Long,
        student: Long,
    ): ApiResponse = get("/runs/$run/queue/$student")

    fun leaveQueue(
        run: Long,
        student: Long,
    ): ApiResponse = send(request("/runs/$run/queue/$student").DELETE())

    /** Asks until the student is admitted, more often than a real student should. */
    fun waitForPermit(
        run: Long,
        student: Long,
    ): String {
        var permit: String? = null
        waitUntil("student $student has a permit") {
            permit = queueStatus(run, student).body.path("permit").stringValue(null)
            permit != null
        }
        return checkNotNull(permit)
    }

    private fun postAsync(
        path: String,
        body: Any?,
        headers: Map<String, String>,
    ): CompletableFuture<ApiResponse> {
        val content = body?.let { HttpRequest.BodyPublishers.ofString(json.writeValueAsString(it)) }
        val request = request(path).header("Content-Type", "application/json")
        headers.forEach { (name, value) -> request.header(name, value) }
        return http
            .sendAsync(
                request.POST(content ?: HttpRequest.BodyPublishers.noBody()).build(),
                HttpResponse.BodyHandlers.ofString(),
            ).thenApply(::read)
    }

    private fun request(path: String) =
        HttpRequest.newBuilder(URI("http://localhost:${environment["local.server.port"]}/api/v1$path")).timeout(PATIENCE)

    private fun send(request: HttpRequest.Builder) = read(http.send(request.build(), HttpResponse.BodyHandlers.ofString()))

    private fun read(response: HttpResponse<String>) =
        ApiResponse(
            response.statusCode(),
            json.readTree(response.body().ifEmpty { "{}" }),
            response.headers().firstValue("Retry-After").orElse(null),
        )
}

private operator fun Environment.get(name: String) = getRequiredProperty(name)
