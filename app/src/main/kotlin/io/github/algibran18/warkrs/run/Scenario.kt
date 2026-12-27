package io.github.algibran18.warkrs.run

import java.time.LocalTime
import java.util.Random

const val MAX_CREDITS = 24
const val RUSH_SECTIONS = 50
const val POPULAR_SECTIONS = 5
const val SEATS = 40

data class Course(
    val id: Long,
    val credits: Int,
)

data class Section(
    val id: Long,
    val courseId: Long,
    val name: String,
    val capacity: Int,
    val dayOfWeek: Int,
    val startsAt: LocalTime,
) {
    val endsAt: LocalTime = startsAt.plusMinutes(MEETING_MINUTES)
}

/**
 * The simulated campus. The same seed and number of students always give the same campus.
 *
 * Sections 1 to 50 are the rush, and sections 1 to 5 are the popular ones. The regular sections after
 * them have a seat for everybody. About 10% of the students start with 18 or 21 credits from regular
 * sections, because students who start with nothing could never reach the credit limit.
 */
data class Scenario(
    val seed: Long,
    val students: Int,
    val courses: List<Course>,
    val sections: List<Section>,
    /** Student ID to the regular sections that the student already has. */
    val startingSections: Map<Long, List<Long>>,
) {
    companion object {
        fun of(
            seed: Long,
            students: Int,
        ): Scenario {
            // java.util.Random, because its algorithm is part of the Java specification.
            val random = Random(seed)
            val rushCourses = (1L..RUSH_COURSES).map { Course(it, credits = 2 + random.nextInt(3)) }
            val regularCourses = (1L..REGULAR_COURSES).map { Course(RUSH_COURSES + it, credits = 3) }
            val rush =
                (0 until RUSH_SECTIONS).map {
                    Section(
                        id = it + 1L,
                        courseId = it % RUSH_COURSES + 1L,
                        name = if (it < RUSH_COURSES) "A" else "B",
                        capacity = SEATS,
                        dayOfWeek = 1 + random.nextInt(DAYS),
                        startsAt = RUSH_TIMES[random.nextInt(RUSH_TIMES.size)],
                    )
                }
            // In the evening, so that they overlap neither each other nor the rush.
            val regular =
                regularCourses.mapIndexed { index, course ->
                    Section(
                        id = RUSH_SECTIONS + index + 1L,
                        courseId = course.id,
                        name = "A",
                        capacity = students,
                        dayOfWeek = 1 + index % DAYS,
                        startsAt = REGULAR_TIMES[index / DAYS],
                    )
                }
            val starting =
                (1L..students)
                    .filter { random.nextInt(10) == 0 }
                    .associateWith { regular.take(if (random.nextBoolean()) 6 else 7).map(Section::id) }
            return Scenario(seed, students, rushCourses + regularCourses, rush + regular, starting)
        }

        private const val RUSH_COURSES = 25
        private const val REGULAR_COURSES = 7
        private const val DAYS = 6

        // 08:00 to 09:40 and 09:40 to 11:20 touch but do not overlap.
        private val RUSH_TIMES = listOf("08:00", "09:40", "13:00", "14:40").map(LocalTime::parse)
        private val REGULAR_TIMES = listOf("17:00", "18:40").map(LocalTime::parse)
    }
}

private const val MEETING_MINUTES = 100L
