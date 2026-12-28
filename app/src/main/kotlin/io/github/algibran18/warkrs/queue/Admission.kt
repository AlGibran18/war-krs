package io.github.algibran18.warkrs.queue

import io.github.algibran18.warkrs.run.RunGate
import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.scheduling.annotation.EnableScheduling
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

/** Lets the next students of the active run in, several times per second. */
@Component
@EnableScheduling
class Admission(
    private val gate: RunGate,
    private val queue: WaitingQueue,
) {
    private val log = LoggerFactory.getLogger(javaClass)
    private var working = true

    @Scheduled(fixedDelayString = "\${krs.queue.admission-interval}")
    fun admitNext() {
        val run = gate.current() ?: return
        try {
            queue.admit(run.id)
            if (!working) log.info("The queue works again.")
            working = true
        } catch (ex: DataAccessException) {
            // Only the first failure, or a stopped Redis would fill the log.
            if (working) log.warn("The queue has stopped. Enrolling with a valid permit still works.", ex)
            working = false
        }
    }
}
