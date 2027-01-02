package io.github.algibran18.warkrs.run

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.api.BusyAnswers
import io.github.algibran18.warkrs.api.BusyCause
import io.github.algibran18.warkrs.during
import io.github.algibran18.warkrs.queue.Permit
import io.github.algibran18.warkrs.queue.Permits
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import javax.sql.DataSource

@IntegrationTest
class RunApiTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val dataSource: DataSource,
    @Autowired private val runs: RunService,
    @Autowired private val gate: RunGate,
    @Autowired private val permits: Permits,
    @Autowired private val busyAnswers: BusyAnswers,
) {
    @Test
    fun `a run goes from creation to a saved report`() {
        api.post("/runs/${campus.startRun()}/finish")

        val created = api.post("/runs", mapOf("engine" to "naive", "seed" to 7, "students" to 50))
        assertThat(created.status).isEqualTo(201)
        val run = created.body.path("id").longValue()
        assertThat(
            api
                .get("/runs/$run")
                .body
                .path("status")
                .stringValue(),
        ).isEqualTo("ACTIVE")
        assertThat(api.get("/runs/$run/report").status).isEqualTo(404)

        val finished = api.post("/runs/$run/finish")
        assertThat(finished.status).isEqualTo(200)
        assertThat(finished.body.path("seed").longValue()).isEqualTo(7)
        assertThat(finished.body.path("violations").size()).isEqualTo(5)
        assertThat(api.get("/runs/$run/report").body).isEqualTo(finished.body)
        assertThat(api.post("/runs/$run/finish").body).isEqualTo(finished.body)
    }

    @Test
    fun `the report also counts accepted enrollments that were cancelled`() {
        for (engine in Engine.entries) {
            val run = campus.startRun(engine = engine)
            campus.update("DELETE FROM {schema}.enrollments WHERE student_id = 1")
            val starting = checkNotNull(jdbc.queryForObject(campus.inSchema("SELECT count(*) FROM {schema}.enrollments"), Int::class.java))
            val seeded =
                Scenario
                    .of(1, 100)
                    .startingSections.values
                    .sumOf { it.size }
            val enrollment =
                api
                    .enroll(run, student = 1, section = 1)
                    .body
                    .path("enrollmentId")
                    .longValue()
            assertThat(api.cancel(run, student = 1, enrollment = enrollment).status).isEqualTo(200)

            assertThat(checkNotNull(runs.finish(run)).acceptedEnrollments).isEqualTo(starting + 1 - seeded)
        }
    }

    @Test
    fun `only one run can be active`() {
        val run = campus.startRun()

        val second = api.post("/runs", mapOf("engine" to "naive", "seed" to 1, "students" to 10))

        assertThat(second.status).isEqualTo(409)
        assertThat(second.code).isEqualTo("RUN_ACTIVE")
        assertThat(gate.current()?.id).isEqualTo(run)
    }

    @Test
    fun `an active run survives a restart of the application`() {
        val run = campus.startRun()
        gate.exclusively { this.run = null }

        runs.resumeActiveRun()

        assertThat(gate.current()).isEqualTo(ActiveRun(run, Engine.NAIVE, students = 100))
    }

    @Test
    fun `the same seed writes the same campus for both engines`() {
        val runs = listOf(5L to Engine.NAIVE, 5L to Engine.SAFE, 6L to Engine.NAIVE)
        val fingerprints =
            runs.map { (seed, engine) ->
                campus.startRun(seed, engine = engine)
                jdbc.queryForObject(
                    campus.inSchema(
                        """
                    SELECT md5(string_agg(line, ',' ORDER BY line)) FROM (
                      SELECT 'c' || id || code || credits AS line FROM {schema}.courses
                      UNION ALL SELECT 's' || id || ':' || course_id || name || capacity FROM {schema}.sections
                      UNION ALL SELECT 'm' || section_id || ':' || day_of_week || starts_at || ends_at FROM {schema}.section_meetings
                      UNION ALL SELECT 'e' || student_id || ':' || section_id FROM {schema}.enrollments
                    ) campus
                    """,
                    ),
                    String::class.java,
                )
            }

        assertThat(fingerprints[1]).isEqualTo(fingerprints[0])
        assertThat(fingerprints[2]).isNotEqualTo(fingerprints[0])
    }

    @Test
    fun `the section list shows the free seats`() {
        val run = campus.startSimpleRun()
        assertThat(api.enroll(run, student = 1, section = 3).status).isEqualTo(201)

        val sections = api.get("/runs/$run/sections").body

        assertThat(sections.size()).isEqualTo(57)
        assertThat(sections[2].path("enrolled").intValue()).isEqualTo(1)
        assertThat(sections[2].path("freeSeats").intValue()).isEqualTo(39)
        assertThat(sections[2].path("credits").intValue()).isEqualTo(3)
        assertThat(sections[2].path("meetings")[0].path("startsAt").stringValue()).isEqualTo("07:00")
    }

    @Test
    fun `a refusal uses problem details with a code`() {
        val run = campus.startSimpleRun()
        api.enroll(run, student = 1, section = 1)

        val refused = api.enroll(run, student = 1, section = 26)

        assertThat(refused.status).isEqualTo(409)
        assertThat(refused.code).isEqualTo("COURSE_ALREADY_TAKEN")
        assertThat(refused.body.path("status").intValue()).isEqualTo(409)
    }

    @Test
    fun `wrong requests get a clear answer`() {
        val run = campus.startRun()
        val permit = permits.sign(Permit(run, 1, Instant.now().plusSeconds(120)))
        val headers = mapOf("X-Queue-Permit" to permit, "Idempotency-Key" to "not-a-uuid")

        assertThat(api.post("/runs", mapOf("engine" to "magic", "seed" to 1, "students" to 1)).code).isEqualTo("INVALID_REQUEST")
        assertThat(api.post("/runs", mapOf("engine" to "naive", "seed" to 1, "students" to 0)).code).isEqualTo("INVALID_REQUEST")
        assertThat(api.post("/runs", mapOf("engine" to "naive")).code).isEqualTo("INVALID_REQUEST")
        assertThat(
            api.post("/runs/$run/enrollments", mapOf("sectionId" to 1), headers - "Idempotency-Key").code,
        ).isEqualTo("INVALID_REQUEST")
        assertThat(api.post("/runs/$run/enrollments", mapOf("sectionId" to 1), headers).code).isEqualTo("INVALID_REQUEST")
        assertThat(api.enroll(run = 999_999, student = 1, section = 1).code).isEqualTo("NOT_FOUND")
        assertThat(api.get("/runs/999999").code).isEqualTo("NOT_FOUND")
    }

    @Test
    fun `BR-07 - a permit that is missing, changed, expired, or from another run is refused`() {
        for (engine in Engine.entries) {
            val run = campus.startSimpleRun(engine)
            val valid = Permit(run, studentId = 1, Instant.now().plusSeconds(120))
            val otherStudent = permits.sign(valid).replaceFirst("$run.1.", "$run.2.")
            val refused =
                listOf(
                    "",
                    "nonsense",
                    otherStudent,
                    permits.sign(valid) + "x",
                    permits.sign(valid.copy(runId = run + 1)),
                    permits.sign(valid.copy(expiresAt = Instant.now().minusSeconds(60))),
                    Permits("another secret that is long enough to be used").sign(valid),
                )

            for (permit in refused) {
                val answer = api.enrollAsync(run, section = 1, key = UUID.randomUUID(), permit = permit).join()
                assertThat(answer.status to answer.code).describedAs("$engine $permit").isEqualTo(403 to "PERMIT_INVALID")
            }
            val missing = api.post("/runs/$run/enrollments", mapOf("sectionId" to 1), mapOf("Idempotency-Key" to "${UUID.randomUUID()}"))
            assertThat(missing.code).isEqualTo("PERMIT_INVALID")
            assertThat(jdbc.queryForObject(campus.inSchema("SELECT count(*) FROM {schema}.enrollments"), Int::class.java)).isZero()

            val accepted = api.enrollAsync(run, section = 1, key = UUID.randomUUID(), permit = permits.sign(valid)).join()
            assertThat(accepted.status).isEqualTo(201)
        }
    }

    @Test
    fun `a finished run accepts no more enrollments`() {
        val run = campus.startSimpleRun()
        api.post("/runs/$run/finish")

        assertThat(api.enroll(run, student = 1, section = 1).code).isEqualTo("TERM_CLOSED")
    }

    @Test
    fun `a run can be finished before its term opens`() {
        val run = campus.startRun()
        campus.update("UPDATE naive.terms SET opens_at = opens_at + interval '30 minutes'")

        assertThat(api.post("/runs/$run/finish").status).isEqualTo(200)
    }

    @Test
    fun `a request without a free database connection is busy and can be repeated`() {
        for (engine in Engine.entries) {
            val run = campus.startSimpleRun(engine)
            val key = UUID.randomUUID()

            val counted =
                busyAnswers.during {
                    val connections = List(20) { dataSource.connection }
                    val busy =
                        try {
                            api.enroll(run, student = 1, section = 1, key = key)
                        } finally {
                            connections.forEach { it.close() }
                        }
                    assertThat(busy.status to busy.code).isEqualTo(503 to "BUSY")
                    assertThat(busy.retryAfter).isEqualTo("1")
                }

            fun enrollments() = jdbc.queryForObject("SELECT count(*) FROM ${engine.schema}.enrollments", Int::class.java)
            assertThat(counted).isEqualTo(mapOf(BusyCause.NO_CONNECTION to 1L))
            assertThat(enrollments()).isZero()
            assertThat(api.enroll(run, student = 1, section = 1, key = key).status).isEqualTo(201)
            assertThat(enrollments()).isEqualTo(1)
        }
    }

    @Test
    fun `finishing waits for a request in progress`() {
        val run = campus.startSimpleRun()
        val before = runs.sections(run).orEmpty().sumOf { it.enrolled }

        dataSource.connection.use { blocker ->
            blocker.autoCommit = false
            // Reading stays possible, but the enrollment stops at its INSERT until this lock is gone.
            blocker.createStatement().use { it.execute("LOCK TABLE naive.enrollments IN EXCLUSIVE MODE") }
            val enrollment = CompletableFuture.supplyAsync { api.enroll(run, student = 1, section = 1) }
            waitUntilBlocked()

            val finish = CompletableFuture.supplyAsync { api.post("/runs/$run/finish") }
            assertThrows<TimeoutException> { finish.get(1, TimeUnit.SECONDS) }

            blocker.rollback()
            assertThat(enrollment.get(10, TimeUnit.SECONDS).status).isEqualTo(201)
            finish.get(10, TimeUnit.SECONDS)
        }

        val recorded = jdbc.queryForObject("SELECT count(*) FROM naive.enrollments", Int::class.java)
        assertThat(recorded).isEqualTo(before + 1)
        assertThat(
            runs
                .report(run)
                ?.violations
                ?.values,
        ).containsOnly(0)
    }

    private fun waitUntilBlocked() {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        val query = "SELECT count(*) FROM pg_locks WHERE NOT granted AND relation = 'naive.enrollments'::regclass"
        while (jdbc.queryForObject(query, Int::class.java) == 0) {
            check(System.nanoTime() < deadline) { "The enrollment never reached the lock." }
            Thread.onSpinWait()
        }
    }
}
