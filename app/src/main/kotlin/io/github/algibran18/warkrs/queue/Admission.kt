package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.run.RunGate
import jakarta.annotation.PostConstruct
import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.scheduling.annotation.EnableScheduling
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

/** Lets the next students of the active run in, several times per second, and notices when Redis is away. */
@Component
@EnableScheduling
class Admission(
    private val gate: RunGate,
    private val queue: WaitingQueue,
    private val state: QueueState,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    /** Before the first request, so the queue is open as soon as the application is ready. */
    @PostConstruct
    fun connect() = attempt(firstTime = true) { queue.ping() }

    @Scheduled(fixedDelayString = "\${krs.queue.admission-interval}")
    fun admitNext() = attempt { gate.current()?.let { queue.admit(it.id) } ?: queue.ping() }

    private fun attempt(
        firstTime: Boolean = false,
        work: () -> Unit,
    ) {
        try {
            work()
            if (!state.works && !firstTime) log.info("The queue works again.")
            state.works = true
        } catch (ex: DataAccessException) {
            // Only the first failure, or a stopped Redis would fill the log.
            if (state.works || firstTime) log.warn("The queue has stopped. Enrolling with a valid permit still works.", ex)
            state.works = false
        }
    }
}
