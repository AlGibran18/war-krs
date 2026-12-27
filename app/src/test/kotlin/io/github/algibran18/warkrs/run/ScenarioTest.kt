package io.github.algibran18.warkrs.run

import io.github.algibran18.warkrs.rush.RushPlan
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class ScenarioTest {
    @Test
    fun `the same seed gives the same campus and the same requests`() {
        val first = Scenario.of(seed = 42, students = 1000)
        val second = Scenario.of(seed = 42, students = 1000)

        assertThat(second).isEqualTo(first)
        assertThat(RushPlan.of(second)).isEqualTo(RushPlan.of(first))
    }

    @Test
    fun `another seed gives another campus and other requests`() {
        val first = Scenario.of(seed = 42, students = 1000)
        val second = Scenario.of(seed = 43, students = 1000)

        assertThat(second.sections).isNotEqualTo(first.sections)
        assertThat(RushPlan.of(second)).isNotEqualTo(RushPlan.of(first))
    }

    @Test
    fun `the rush has the planned mix`() {
        val scenario = Scenario.of(seed = 42, students = 10_000)
        val steps = RushPlan.of(scenario).students.flatMap { it.steps }
        val attempts = steps.flatMap { it.requests }.distinctBy { it.key }

        assertThat(scenario.startingSections).hasSizeBetween(900, 1100)
        assertThat(scenario.startingSections.values.map { it.size * 3 }).containsOnly(18, 21)
        assertThat(attempts).hasSize(40_000)
        assertThat(attempts.count { it.section <= POPULAR_SECTIONS }).isBetween(23_500, 24_500)
        assertThat(steps.count { step -> step.requests.distinctBy { it.key }.size == 2 }).isBetween(900, 1100)
        assertThat(steps.count { step -> step.requests.groupBy { it.key }.any { it.value.size == 2 } }).isGreaterThan(5000)
    }
}
