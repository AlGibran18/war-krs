package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.RowLock
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.EnumSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

private const val LOCK_STUDENT = "SELECT 1 FROM {schema}.students WHERE id = 1 FOR UPDATE"
private const val LOCK_SECTION = "SELECT 1 FROM {schema}.sections WHERE id = 1 FOR UPDATE"

/**
 * What the unique index stops, and what it does not. A test holds a lock that both enrollments need when
 * they are saved, so both have checked the rules before one of them is committed.
 */
@IntegrationTest
class NaiveUniqueEngineTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val rowLock: RowLock,
    @Autowired private val jdbc: JdbcTemplate,
) {
    @Test
    fun `BR-03 - only the unique index stops the same course at the same moment`() {
        for (second in listOf(1L, 26L)) {
            assertThat(together(Engine.NAIVE, LOCK_STUDENT, 1L to 1L, 1L to second)).containsExactly("ACCEPTED", "ACCEPTED")
            assertThat(together(Engine.NAIVE_UNIQUE, LOCK_STUDENT, 1L to 1L, 1L to second))
                .containsExactly("ACCEPTED", "COURSE_ALREADY_TAKEN")
            assertThat(enrollments()).isEqualTo(1)
        }
    }

    @ParameterizedTest
    @EnumSource(Engine::class, names = ["NAIVE", "NAIVE_UNIQUE"])
    fun `BR-01 - two students still get the last seat`(engine: Engine) {
        val answers = together(engine, LOCK_SECTION, 40L to 1L, 41L to 1L) { (1L..39L).forEach { campus.record(it, section = 1) } }

        assertThat(answers).containsExactly("ACCEPTED", "ACCEPTED")
        assertThat(campus.enrolledStudents(1)).hasSize(41).doesNotHaveDuplicates()
    }

    @ParameterizedTest
    @EnumSource(Engine::class, names = ["NAIVE", "NAIVE_UNIQUE"])
    fun `BR-04 - two courses at the same moment still exceed the credit limit`(engine: Engine) {
        val answers = together(engine, LOCK_STUDENT, 1L to 1L, 1L to 2L) { (51L..57L).forEach { campus.record(1, it) } }

        assertThat(answers).containsExactly("ACCEPTED", "ACCEPTED")
    }

    @ParameterizedTest
    @EnumSource(Engine::class, names = ["NAIVE", "NAIVE_UNIQUE"])
    fun `BR-05 - two courses at the same moment still overlap`(engine: Engine) {
        val answers =
            together(engine, LOCK_STUDENT, 1L to 1L, 1L to 2L) {
                campus.meeting(1, day = 1, from = "08:00", to = "09:40")
                campus.meeting(2, day = 1, from = "09:00", to = "10:40")
            }

        assertThat(answers).containsExactly("ACCEPTED", "ACCEPTED")
    }

    @Test
    fun `another unique index is not reported as a repeated course`() {
        val run = campus.startSimpleRun(Engine.NAIVE_UNIQUE)
        jdbc.execute("CREATE UNIQUE INDEX test_index ON naive_unique.enrollments (section_id)")
        try {
            assertThat(api.enroll(run, student = 1, section = 1).status).isEqualTo(201)
            assertThat(api.enroll(run, student = 2, section = 1).status).isEqualTo(500)
        } finally {
            jdbc.execute("DROP INDEX naive_unique.test_index")
        }

        assertThat(enrollments()).isEqualTo(1)
        assertThat(api.enroll(run, student = 2, section = 1).status).isEqualTo(201)
    }

    /** The answers of two enrollments, each a student and a section, in alphabetical order. */
    private fun together(
        engine: Engine,
        lock: String,
        first: Pair<Long, Long>,
        second: Pair<Long, Long>,
        prepare: () -> Unit = {},
    ): List<String> {
        val run = campus.startSimpleRun(engine)
        prepare()
        val answers =
            rowLock.whileHeld(campus.inSchema(lock), waiting = 2, send = {
                listOf(first, second).map { (student, section) -> api.enrollAsync(run, student, section, UUID.randomUUID()) }
            })
        return answers.map { it.join() }.map { if (it.status == 201) "ACCEPTED" else checkNotNull(it.code) }.sorted()
    }

    private fun enrollments() =
        jdbc.queryForObject(campus.inSchema("SELECT count(*) FROM {schema}.enrollments WHERE cancelled_at IS NULL"), Int::class.java)
}
