package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.run.RunService
import io.github.algibran18.warkrs.run.Scenario
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate

/** The rules that a rush must reach. TERM_CLOSED is not among them, because the term stays open. */
val RUSH_REFUSALS = listOf("SECTION_FULL", "COURSE_ALREADY_TAKEN", "CREDIT_LIMIT_EXCEEDED", "SCHEDULE_CONFLICT")

@IntegrationTest
class NaiveRushTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val runs: RunService,
    @Autowired private val jdbc: JdbcTemplate,
) {
    /** Overselling depends on timing, so it is measured by the rushReport task and not required here. */
    @Test
    fun `every answer of a rush matches the database`() {
        val run = campus.startRun(seed = 1, students = 300)
        val starting = jdbc.queryForList("SELECT id FROM naive.enrollments", Long::class.java)

        val result = Rush(api, concurrentStudents = 50).send(run, RushPlan.of(Scenario.of(1, 300)))
        val report = checkNotNull(runs.finish(run))

        val recorded = jdbc.queryForList("SELECT id FROM naive.enrollments", Long::class.java) - starting.toSet()
        assertThat(result.errors).isEmpty()
        assertThat(result.acceptedEnrollments).isEqualTo(recorded.toSet())
        assertThat(report.acceptedEnrollments).isEqualTo(recorded.size)
        assertThat(result.answers).containsKeys(*RUSH_REFUSALS.toTypedArray())
    }
}
