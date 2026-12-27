package io.github.algibran18.warkrs

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.JdbcTemplate

@SpringBootTest
@Import(PostgresContainerConfig::class, RedisContainerConfig::class)
class PostgresTest(
    @Autowired private val jdbc: JdbcTemplate,
) {
    @Test
    fun `runs on PostgreSQL 16 like the prototype`() {
        assertThat(setting("server_version")).startsWith("16.")
    }

    @Test
    fun `keeps the settings that make a commit durable`() {
        assertThat(setting("fsync")).isEqualTo("on")
        assertThat(setting("synchronous_commit")).isEqualTo("on")
    }

    private fun setting(name: String) = jdbc.queryForObject("SELECT current_setting(?)", String::class.java, name)
}
