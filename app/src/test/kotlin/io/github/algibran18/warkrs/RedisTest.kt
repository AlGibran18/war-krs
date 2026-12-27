package io.github.algibran18.warkrs

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.data.redis.core.StringRedisTemplate

@SpringBootTest
@Import(PostgresContainerConfig::class, RedisContainerConfig::class)
class RedisTest(
    @Autowired private val redis: StringRedisTemplate,
) {
    @Test
    fun `stores and returns a value`() {
        redis.opsForValue().set("test:greeting", "hello")

        assertThat(redis.opsForValue().get("test:greeting")).isEqualTo("hello")
    }
}
