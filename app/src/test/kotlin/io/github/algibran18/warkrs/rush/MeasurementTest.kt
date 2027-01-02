package io.github.algibran18.warkrs.rush

import com.zaxxer.hikari.HikariDataSource
import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.RowLock
import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RUSH_SECTIONS
import io.github.algibran18.warkrs.run.Scenario
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

/** The parts of the reports that decide what a published number means. */
@IntegrationTest
class MeasurementTest(
    @Autowired private val campus: Campus,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val api: ApiClient,
    @Autowired private val rowLock: RowLock,
    @Autowired private val dataSource: HikariDataSource,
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
    fun `a request that waits for a lock is visible while it waits`() {
        val run = campus.startSimpleRun(Engine.SAFE)
        val lock = "SELECT id FROM safe.students WHERE id = 1 FOR UPDATE"

        val (answer, samples) =
            WaitWatcher(dataSource).watch {
                // Longer than two samples of the watcher, which has no signal to wait for.
                rowLock.whileHeld(lock, waiting = 1, { api.enrollAsync(run, 1, 1, UUID.randomUUID()) }) { Thread.sleep(300) }.join()
            }

        assertThat(answer.status).isEqualTo(201)
        assertThat(samples.flatMap { it.connections.keys }).contains("Lock transactionid", "idle in transaction")
    }

    @Test
    fun `only the samples during a BUSY describe it`() {
        val samples = listOf(WaitSample(1, mapOf("a" to 4)), WaitSample(5, mapOf("a" to 2, "b" to 6)), WaitSample(6, mapOf("b" to 2)))

        assertThat(averageWaits(samplesDuring(samples, listOf(4L..5L, 6L..9L)))).isEqualTo(mapOf("b" to 4.0, "a" to 1.0))
        assertThat(averageWaits(samplesDuring(samples, emptyList()))).isEmpty()
        assertThat(longestGapMillis(listOf(WaitSample(0, emptyMap()), WaitSample(3_000_000, emptyMap())))).isEqualTo(3)
    }

    @Test
    fun `a larger pool is only worthwhile when it is clearly faster for almost every seed`() {
        fun runs(vararg durations: Double) = durations.mapIndexed { index, duration -> poolRun(index + 1L, duration) }
        val smallest = runs(10.0, 20.0, 10.0, 10.0, 10.0, 10.0, 10.0, 10.0)

        // Seed 2 is slow with both sizes, so it is not a difference.
        val clear = compare(smallest, runs(8.0, 16.0, 8.0, 8.0, 8.0, 8.0, 8.0, 11.0).reversed())
        assertThat(clear.fasterPercent).isCloseTo(20.0, within(0.001))
        assertThat(clear.fasterSeeds to clear.seeds).isEqualTo(7 to 8)
        assertThat(clear.isWorthwhile).isTrue()

        assertThat(compare(smallest, runs(8.0, 16.0, 8.0, 8.0, 8.0, 8.0, 11.0, 11.0)).isWorthwhile).isFalse()
        assertThat(compare(smallest, runs(9.1, 18.2, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1)).isWorthwhile).isFalse()
    }

    private fun poolRun(
        seed: Long,
        duration: Double,
    ) = PoolRun(seed, emptyMap(), emptyMap(), emptyMap(), duration, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, emptyMap())

    @Test
    fun `the error of a clock has the right direction`() {
        assertThat(errorPercent(docker = 10.5, computer = 10.0)).isCloseTo(5.0, within(0.001))
        assertThat(errorPercent(docker = 9.9, computer = 10.0)).isCloseTo(-1.0, within(0.001))
    }
}
