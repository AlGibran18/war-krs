package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RunReport
import io.github.algibran18.warkrs.run.RunService
import io.github.algibran18.warkrs.run.Scenario
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate

/** The rules that a rush must reach. TERM_CLOSED is not among them, because the term stays open. */
val RUSH_REFUSALS = listOf("SECTION_FULL", "COURSE_ALREADY_TAKEN", "CREDIT_LIMIT_EXCEEDED", "SCHEDULE_CONFLICT")

@IntegrationTest
class RushTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val runs: RunService,
    @Autowired private val jdbc: JdbcTemplate,
) {
    /** Overselling depends on timing, so it is measured by the rushReport task and not required here. */
    @Test
    fun `every answer of the naive engine matches the database`() {
        rush(Engine.NAIVE)
    }

    @Test
    fun `with the unique index every answer matches the database and no course is saved twice`() {
        assertThat(rush(Engine.NAIVE_UNIQUE).violations).containsEntry("BR-03", 0)
    }

    @Test
    fun `the safe engine survives a rush without a violation`() {
        for (seed in 1L..3L) {
            assertThat(rush(Engine.SAFE, seed).violations.values).containsOnly(0)
        }
    }

    private fun rush(
        engine: Engine,
        seed: Long = 1,
    ): RunReport {
        val run = campus.startRun(seed, students = 300, engine)
        val starting = enrollments()

        val result = Rush(api, concurrentStudents = 50).send(run, RushPlan.of(Scenario.of(seed, 300)))
        val recorded = enrollments() - starting
        val report = checkNotNull(runs.finish(run))

        assertThat(result.errors).isEmpty()
        assertThat(result.acceptedEnrollments).isEqualTo(recorded)
        assertThat(report.acceptedEnrollments).isEqualTo(recorded.size)
        if (engine == Engine.SAFE) assertThat(result.changedRepeats).isZero()
        assertThat(result.answers).containsKeys(*RUSH_REFUSALS.toTypedArray())
        return report
    }

    private fun enrollments() = jdbc.queryForList(campus.inSchema("SELECT id FROM {schema}.enrollments"), Long::class.java).toSet()
}
