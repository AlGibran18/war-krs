package io.github.algibran18.warkrs.queue

import org.springframework.stereotype.Component

/**
 * Whether the last admission reached Redis. Connecting to a missing Redis, or waiting for a frozen one, takes
 * seconds. Only the admission may wait that long. Requests look here first, or they would use up all threads
 * of the application, and enrollments would stop, too.
 */
@Component
class QueueState {
    @Volatile
    var works = false
}
