package io.github.algibran18.warkrs.load

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate

@IntegrationTest
class ReplayTest(
    @Autowired private val campus: Campus,
    @Autowired private val jdbc: JdbcTemplate,
) {
    @Test
    fun `the replay shows the enrolled students of each section at the end of every step`() {
        campus.startSimpleRun()
        val start = "2026-01-01T08:00:00Z"
        listOf(1L to 0, 2L to 249, 3L to 250, 4L to 800).forEach { (student, millis) ->
            campus.record(student, section = 1)
            moveTo(student, start, millis)
        }
        campus.record(5, section = 2)
        moveTo(5, start, 600)
        jdbc.update("UPDATE naive.enrollments SET cancelled_at = created_at + interval '300 milliseconds' WHERE student_id = 3")

        val replay = readReplay(jdbc, "naive", seed = 1, students = 100, rushSections = 3)

        assertThat(replay.sections.map { it.enrolled })
            .containsExactly(listOf(2, 3, 2, 3), listOf(0, 0, 1, 1), listOf(0, 0, 0, 0))
        assertThat(replay.sections.map { it.capacity }).containsOnly(40)
    }

    private fun moveTo(
        student: Long,
        start: String,
        millis: Int,
    ) = jdbc.update(
        "UPDATE naive.enrollments SET created_at = ?::timestamptz + make_interval(secs => ? / 1000.0) WHERE student_id = ?",
        start,
        millis,
        student,
    )
}
