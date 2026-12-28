package io.github.algibran18.warkrs.queue

import io.lettuce.core.ClientOptions.DisconnectedBehavior
import io.lettuce.core.resource.Delay
import org.springframework.boot.data.redis.autoconfigure.ClientResourcesBuilderCustomizer
import org.springframework.boot.data.redis.autoconfigure.LettuceClientOptionsBuilderCustomizer
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Duration

/** What happens while Redis is away. The defaults of the client are made for commands that can wait. */
@Configuration(proxyBeanMethods = false)
class RedisConnection {
    /** Without this, every request to the queue would wait for the full command timeout and block a thread. */
    @Bean
    fun failAtOnce() = LettuceClientOptionsBuilderCustomizer { it.disconnectedBehavior(DisconnectedBehavior.REJECT_COMMANDS) }

    /** By default the pause between two attempts grows up to 30 seconds, and the queue would stay closed as long. */
    @Bean
    fun reconnectSoon() = ClientResourcesBuilderCustomizer { it.reconnectDelay(Delay.constant(Duration.ofMillis(200))) }
}
