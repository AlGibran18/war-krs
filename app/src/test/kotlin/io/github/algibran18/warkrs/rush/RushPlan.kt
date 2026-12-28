package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.run.POPULAR_SECTIONS
import io.github.algibran18.warkrs.run.RUSH_SECTIONS
import io.github.algibran18.warkrs.run.Scenario
import java.util.Random
import java.util.UUID

data class PlannedRequest(
    val section: Long,
    val key: UUID,
)

/** Requests that are sent at the same moment. The student waits for all answers before the next step. */
data class Step(
    val requests: List<PlannedRequest>,
)

data class StudentPlan(
    val student: Long,
    val steps: List<Step>,
)

/**
 * What every student sends, in a random order of students. The same scenario always gives the same plan.
 *
 * Every student makes 4 attempts, and 60% of them go to the popular sections. 20% of the attempts are
 * double clicks: the same request twice, with the same key. About 10% of the students send their first
 * two attempts together, like two open browser tabs. Half of these already have 18 or 21 credits.
 */
data class RushPlan(
    val students: List<StudentPlan>,
) {
    companion object {
        /** Without [doubleClicks], every request is sent once, and everything else stays the same. */
        fun of(
            scenario: Scenario,
            doubleClicks: Boolean = true,
        ): RushPlan {
            // Not the seed itself, or the plan would repeat the random numbers of the scenario.
            val random = Random(scenario.seed xor 0x5EED)
            val plans =
                (1L..scenario.students).map { student ->
                    val twoTabs = random.nextInt(if (student in scenario.startingSections) 2 else 18) == 0
                    val attempts = List(4) { attempt(random) }
                    val steps =
                        if (twoTabs) {
                            listOf(attempts[0] + attempts[1], attempts[2], attempts[3])
                        } else {
                            attempts
                        }
                    StudentPlan(student, steps.map { Step(if (doubleClicks) it else it.distinct()) })
                }
            return RushPlan(plans.shuffled(random))
        }

        private fun attempt(random: Random): List<PlannedRequest> {
            val section =
                if (random.nextDouble() < 0.6) {
                    1L + random.nextInt(POPULAR_SECTIONS)
                } else {
                    1L + POPULAR_SECTIONS + random.nextInt(RUSH_SECTIONS - POPULAR_SECTIONS)
                }
            val request = PlannedRequest(section, UUID(random.nextLong(), random.nextLong()))
            return List(if (random.nextInt(5) == 0) 2 else 1) { request }
        }
    }
}
