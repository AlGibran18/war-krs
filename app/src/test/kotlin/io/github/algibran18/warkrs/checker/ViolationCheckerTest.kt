package io.github.algibran18.warkrs.checker

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired

/** Every rule is tested at its limit, which is clean, and then one step over it. */
@IntegrationTest
class ViolationCheckerTest(
    @Autowired private val checker: ViolationChecker,
    @Autowired private val campus: Campus,
) {
    @BeforeEach
    fun prepare() {
        campus.startSimpleRun()
    }

    @Test
    fun `BR-01 - a section over capacity`() {
        (1L..40L).forEach { campus.record(it, section = 1) }
        assertViolations()

        (41L..43L).forEach { campus.record(it, section = 1) }
        assertViolations("BR-01" to 1)
        val result = checker.check("naive")
        assertThat(result.seatsOverCapacity).isEqualTo(3)
        assertThat(result.fullestSection).isEqualTo(43)
    }

    @Test
    fun `BR-03 - the same course twice`() {
        campus.meeting(26, day = 6, from = "20:00", to = "21:00")
        campus.record(1, section = 1)
        campus.record(2, section = 26)
        assertViolations()

        campus.record(1, section = 26)
        assertViolations("BR-03" to 1)
    }

    @Test
    fun `BR-03 - the same section twice is counted once and not as a schedule conflict`() {
        campus.record(1, section = 1)
        campus.record(1, section = 1)

        assertViolations("BR-03" to 1)
    }

    @Test
    fun `BR-04 - more than 24 credits`() {
        (1L..8L).forEach { campus.record(1, it) }
        assertViolations()

        campus.record(1, section = 9)
        assertViolations("BR-04" to 1)
    }

    @Test
    fun `BR-05 - overlapping meetings`() {
        campus.meeting(1, day = 1, from = "08:00", to = "09:40")
        campus.meeting(2, day = 1, from = "09:40", to = "11:20")
        campus.record(1, section = 1)
        campus.record(1, section = 2)
        assertViolations()

        campus.meeting(2, day = 1, from = "09:39", to = "11:20")
        assertViolations("BR-05" to 1)
    }

    @Test
    fun `BR-06 - decided outside the term`() {
        campus.record(1, section = 1)
        campus.record(2, section = 1)
        assertViolations()

        campus.update("UPDATE naive.enrollments SET created_at = (SELECT closes_at FROM naive.terms) WHERE student_id = 1")
        assertViolations("BR-06" to 1)

        campus.update(
            "UPDATE naive.enrollments SET created_at = (SELECT opens_at - interval '1 microsecond' FROM naive.terms) WHERE student_id = 2",
        )
        assertViolations("BR-06" to 2)
    }

    @Test
    fun `cancelled enrollments break no rule`() {
        (1L..43L).forEach { campus.record(it, section = 1) }
        campus.record(1, section = 1)
        campus.update("UPDATE naive.enrollments SET cancelled_at = clock_timestamp() WHERE student_id IN (1, 42, 43)")

        assertViolations()
    }

    private fun assertViolations(vararg expected: Pair<String, Int>) {
        val none = listOf("BR-01", "BR-03", "BR-04", "BR-05", "BR-06").associateWith { 0 }
        assertThat(checker.check("naive").violations).isEqualTo(none + expected)
    }
}
