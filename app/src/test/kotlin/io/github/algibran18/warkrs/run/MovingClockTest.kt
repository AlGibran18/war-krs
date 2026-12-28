package io.github.algibran18.warkrs.run

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.EnumSource
import org.springframework.beans.factory.annotation.Autowired

/**
 * The clock of a computer can be set back, and in Docker on Windows it happened several times per minute.
 * A test cannot move the clock of PostgreSQL. It moves the recorded times forward instead, which is the same
 * for everything that compares them with the clock.
 */
@IntegrationTest
class MovingClockTest(
    @Autowired private val api: ApiClient,
    @Autowired private val campus: Campus,
    @Autowired private val runs: RunService,
) {
    @ParameterizedTest
    @EnumSource(Engine::class)
    fun `BR-06 - a new run stays open when the clock goes back`(engine: Engine) {
        val run = campus.startSimpleRun(engine)
        campus.update("UPDATE {schema}.terms SET opens_at = opens_at + $JUMP, closes_at = closes_at + $JUMP")

        assertThat(api.enroll(run, student = 1, section = 1).status).isEqualTo(201)
    }

    @ParameterizedTest
    @EnumSource(Engine::class)
    fun `BR-06 - an enrollment is not late when the clock goes back before the end of the run`(engine: Engine) {
        val run = campus.startSimpleRun(engine)
        api.enroll(run, student = 1, section = 1)
        campus.update("UPDATE {schema}.enrollments SET created_at = created_at + $JUMP")

        assertThat(violations(run)).isZero()
    }

    @ParameterizedTest
    @EnumSource(Engine::class)
    fun `BR-06 - a cancellation is not late when the clock goes back before the end of the run`(engine: Engine) {
        val run = campus.startSimpleRun(engine)
        val enrollment = api.enroll(run, student = 1, section = 1).body.path("enrollmentId")
        api.cancel(run, student = 1, enrollment = enrollment.longValue())
        campus.update("UPDATE {schema}.enrollments SET cancelled_at = cancelled_at + $JUMP")

        assertThat(violations(run)).isZero()
    }

    /** Otherwise the end of a run would hide what the checker has to find. */
    @ParameterizedTest
    @EnumSource(Engine::class)
    fun `BR-06 - an enrollment after the scheduled closing is still late`(engine: Engine) {
        val run = campus.startSimpleRun(engine)
        campus.record(1, section = 1)
        campus.record(2, section = 2)
        campus.update("UPDATE {schema}.terms SET closes_at = (SELECT max(created_at) FROM {schema}.enrollments)")

        assertThat(violations(run)).isEqualTo(1)
    }

    private fun violations(run: Long): Int = checkNotNull(runs.finish(run)).violations.getValue("BR-06")

    private companion object {
        const val JUMP = "interval '10 seconds'"
    }
}
