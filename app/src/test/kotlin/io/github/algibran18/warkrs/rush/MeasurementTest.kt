package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.run.RUSH_SECTIONS
import io.github.algibran18.warkrs.run.Scenario
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate

/** The parts of the reports that decide what a published number means. */
@IntegrationTest
class MeasurementTest(
    @Autowired private val campus: Campus,
    @Autowired private val jdbc: JdbcTemplate,
) {
    @Test
    fun `a student who was saved twice is one student with two enrollments`() {
        campus.startSimpleRun()
        // 41 enrollments of 39 students in section 1, and 42 different students in section 2
        (1L..39L).forEach { campus.record(it, section = 1) }
        (1L..2L).forEach { campus.record(it, section = 1) }
        (1L..42L).forEach { campus.record(it, section = 2) }
        campus.record(1, section = 51)

        assertThat(readSeatUse(jdbc, "naive", RUSH_SECTIONS)).isEqualTo(
            SeatUse(
                seats = 2000,
                enrollments = 83,
                differentStudents = 81,
                sectionsOverCapacity = 2,
                enrollmentsOverCapacity = 3,
                sectionsWithTooManyStudents = 1,
                studentsOverCapacity = 2,
                mostEnrollmentsInSection = 42,
                mostStudentsInSection = 42,
            ),
        )
    }

    @Test
    fun `a cancelled enrollment takes no seat`() {
        campus.startSimpleRun()
        (1L..2L).forEach { campus.record(it, section = 1) }
        campus.update("UPDATE {schema}.enrollments SET cancelled_at = clock_timestamp() WHERE student_id = 1")

        val use = readSeatUse(jdbc, "naive", RUSH_SECTIONS)

        assertThat(use.enrollments to use.differentStudents).isEqualTo(1 to 1)
    }

    @Test
    fun `without double clicks the plan is the same, but every request is sent once`() {
        val scenario = Scenario.of(seed = 1, students = 1000)
        val normal = RushPlan.of(scenario)

        val single = RushPlan.of(scenario, doubleClicks = false)

        val expected = normal.students.map { plan -> plan.copy(steps = plan.steps.map { Step(it.requests.distinct()) }) }
        assertThat(single.students).isEqualTo(expected)
        assertThat(single).isNotEqualTo(normal)
    }

    @Test
    fun `the error of a clock has the right direction`() {
        assertThat(errorPercent(docker = 10.5, computer = 10.0)).isCloseTo(5.0, within(0.001))
        assertThat(errorPercent(docker = 9.9, computer = 10.0)).isCloseTo(-1.0, within(0.001))
    }
}
