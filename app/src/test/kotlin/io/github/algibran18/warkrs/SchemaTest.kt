package io.github.algibran18.warkrs

import org.assertj.core.api.Assertions.assertThat
import org.flywaydb.core.Flyway
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.beans.factory.annotation.Value
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.testcontainers.postgresql.PostgreSQLContainer

@IntegrationTest
class SchemaTest(
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val postgres: PostgreSQLContainer,
    @Value("\${spring.flyway.locations}") private val locations: Array<String>,
) {
    @Test
    fun `the naive tables differ only in the unique index`() {
        val naive = describe("naive")
        val unique = describe("naive_unique")

        assertThat(naive).hasSizeGreaterThan(50)
        assertThat(naive - unique.toSet()).containsExactly(
            "CREATE INDEX active_enrollments_by_student ON enrollments USING btree $COLUMNS",
        )
        assertThat(unique - naive.toSet()).containsExactly(
            "CREATE UNIQUE INDEX one_active_course ON enrollments USING btree $COLUMNS",
        )
    }

    @Test
    fun `a database of version 1_1_1 gets the new tables and keeps its data`() {
        jdbc.execute("CREATE DATABASE upgrade")
        try {
            val url = postgres.jdbcUrl.replace("/${postgres.databaseName}", "/upgrade")
            val source = DriverManagerDataSource(url, postgres.username, postgres.password)
            val flyway = Flyway.configure().dataSource(source).defaultSchema("control")
            flyway
                .schemas("control", "naive", "safe")
                .locations("classpath:db/control", "classpath:db/naive", "classpath:db/safe")
                .load()
                .migrate()
            val old = JdbcTemplate(source)
            old.update("INSERT INTO safe.students (student_number, name) VALUES ('S1', 'Ani')")

            flyway
                .locations(*locations)
                .load()
                .migrate()

            assertThat(old.queryForObject("SELECT count(*) FROM naive_unique.enrollments", Int::class.java)).isZero()
            assertThat(old.queryForList("SELECT name FROM safe.students", String::class.java)).containsExactly("Ani")
        } finally {
            jdbc.execute("DROP DATABASE upgrade WITH (FORCE)")
        }
    }

    /** Every column, constraint, and index of a schema as text, without the name of the schema. */
    private fun describe(schema: String): List<String> =
        jdbc
            .queryForList(
                """
                SELECT concat_ws(' ', table_name, column_name, data_type, is_nullable, column_default, identity_generation)
                FROM information_schema.columns WHERE table_schema = ?
                UNION ALL
                SELECT conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid)
                FROM pg_constraint WHERE connamespace = ?::regnamespace
                UNION ALL
                SELECT indexdef FROM pg_indexes WHERE schemaname = ?
                """,
                String::class.java,
                schema,
                schema,
                schema,
            ).map { checkNotNull(it).replace("$schema.", "") }
            .sorted()

    private companion object {
        const val COLUMNS = "(student_id, term_id, course_id) WHERE (cancelled_at IS NULL)"
    }
}
