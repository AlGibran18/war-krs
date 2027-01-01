package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.Campus
import io.github.algibran18.warkrs.IntegrationTest
import io.github.algibran18.warkrs.run.Engine
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.EnumSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant

/**
 * The exact opening and closing. A request never hits them by chance, so inside one transaction another
 * function takes the place of `clock_timestamp()`. The queries are the ones of both engines.
 */
@IntegrationTest
class TermLimitTest(
    @Autowired private val campus: Campus,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val transaction: TransactionTemplate,
) {
    @ParameterizedTest
    @EnumSource(Engine::class)
    fun `BR-06 - a term is open from its opening until just before its closing`(engine: Engine) {
        campus.startSimpleRun(engine)
        campus.record(1, section = 1)

        assertThat(openAt("opens_at - interval '1 microsecond'")).containsOnly(false)
        assertThat(openAt("opens_at")).containsOnly(true)
        assertThat(openAt("closes_at - interval '1 microsecond'")).containsOnly(true)
        assertThat(openAt("closes_at")).containsOnly(false)
    }

    /** Whether the term is open at this time for an enrollment and for a cancellation. */
    private fun openAt(time: String): List<Boolean> =
        checkNotNull(
            transaction.execute { status ->
                val queries = EnrollmentQueries(jdbc, campus.inSchema("{schema}"))
                val now = jdbc.queryForObject(campus.inSchema("SELECT ($time)::text FROM {schema}.terms"), String::class.java)
                val enrollment = jdbc.queryForObject(campus.inSchema("SELECT id FROM {schema}.enrollments"), Long::class.java)
                jdbc.execute("CREATE SCHEMA fixed_clock")
                jdbc.execute(
                    "CREATE FUNCTION fixed_clock.clock_timestamp() RETURNS timestamptz LANGUAGE sql AS \$\$ SELECT '$now'::timestamptz \$\$",
                )
                // PostgreSQL looks into its own schema first, unless the path names it later.
                jdbc.execute("SET LOCAL search_path = fixed_clock, pg_catalog")
                status.setRollbackOnly()
                listOf(
                    checkNotNull(queries.loadSection(1).section).termIsOpen,
                    queries.loadEnrollment(CancelRequest(1, checkNotNull(enrollment), Instant.now())).termIsOpen,
                )
            },
        )
}
