package io.github.algibran18.warkrs.run

import org.springframework.stereotype.Component
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

data class ActiveRun(
    val id: Long,
    val engine: Engine,
    /** The students have the ids from 1 to this number. */
    val students: Int,
)

/**
 * Lets enrollments run side by side, but never while a run is created or finished. Finishing therefore
 * waits for every request in progress. This works inside one application instance only.
 */
@Component
class RunGate {
    private val lock = ReentrantReadWriteLock()
    private var active: ActiveRun? = null

    /** Returns null without calling [block] when this run is not the active one. */
    fun <T : Any> enter(
        runId: Long,
        block: (ActiveRun) -> T,
    ): T? = lock.read { active?.takeIf { it.id == runId }?.let(block) }

    fun current(): ActiveRun? = lock.read { active }

    fun <T> exclusively(block: Change.() -> T): T = lock.write { Change().block() }

    inner class Change {
        var run: ActiveRun?
            get() = active
            set(value) {
                active = value
            }
    }
}
