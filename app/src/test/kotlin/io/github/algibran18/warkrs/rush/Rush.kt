package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import io.github.algibran18.warkrs.ApiResponse
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.LongAdder

/** What one request got. [response] is null when the connection broke or no answer came in time. */
data class Received(
    val student: Long,
    val request: PlannedRequest,
    val sentAt: Long,
    val response: ApiResponse?,
    /** Why there is no response. */
    val failure: String? = null,
) {
    /** A refusal is definite, too. After anything else the student has to repeat the request. */
    val isDefinite: Boolean get() = response != null && response.status < 500
}

data class RushResult(
    /** Number of answers by refusal code, or ACCEPTED, or an error. */
    val answers: Map<String, Long>,
    val acceptedEnrollments: Set<Long>,
    /** Double clicks whose two answers differ. A pair with a BUSY or an error is not compared. */
    val changedRepeats: Long,
    val received: List<Received>,
) {
    val errors: Map<String, Long> get() = answers.filterKeys { it.startsWith("ERROR") }
}

/** Sends a plan over HTTP. All workers start together, and each one plays one student after another. */
class Rush(
    private val api: ApiClient,
    private val concurrentStudents: Int = 200,
    /** Gets the number of accepted answers so far, as soon as each one arrives. */
    private val onAccepted: (Int) -> Unit = {},
    /** Called before each step. It may wait, like a student who sees that the site is down. */
    private val beforeStep: () -> Unit = {},
    /** Without a queue, the students sign their own permits. */
    private val queue: StudentQueue? = null,
) {
    fun send(
        run: Long,
        plan: RushPlan,
    ): RushResult {
        val waiting = ConcurrentLinkedQueue(plan.students)
        val answers = ConcurrentHashMap<String, LongAdder>()
        val accepted = ConcurrentHashMap.newKeySet<Long>()
        val changedRepeats = LongAdder()
        val acceptedSoFar = AtomicInteger()
        val everything = ConcurrentLinkedQueue<Received>()
        val start = CyclicBarrier(concurrentStudents)

        fun count(name: String) = answers.computeIfAbsent(name) { LongAdder() }.increment()

        fun play(student: StudentPlan) {
            val permit = queue?.enter(run, student.student)
            for (step in student.steps) {
                beforeStep()
                val sent =
                    step.requests.map { request ->
                        val sentAt = System.nanoTime()
                        val answered =
                            if (permit == null) {
                                api.enrollAsync(run, student.student, request.section, request.key)
                            } else {
                                api.enrollAsync(run, request.section, request.key, permit)
                            }
                        val response =
                            answered.whenComplete { answer, _ ->
                                if (answer?.status == 201) onAccepted(acceptedSoFar.incrementAndGet())
                            }
                        Triple(request, sentAt, response)
                    }
                val received =
                    sent.map { (request, sentAt, response) ->
                        val result = runCatching { response.join() }
                        val failure = result.exceptionOrNull()?.let { generateSequence(it) { ex -> ex.cause }.last().javaClass.simpleName }
                        Received(student.student, request, sentAt, result.getOrNull(), failure)
                    }
                everything += received
                for ((_, _, _, answer, failure) in received) {
                    when {
                        answer == null -> {
                            count("ERROR no response: $failure")
                        }

                        answer.status == 201 -> {
                            count("ACCEPTED")
                            accepted += answer.body.path("enrollmentId").longValue()
                        }

                        answer.code != null -> {
                            count(answer.code!!)
                        }

                        else -> {
                            count("ERROR ${answer.status}")
                        }
                    }
                }
                val answersByKey = received.filter { it.isDefinite }.groupBy({ it.request.key }, { it.response })
                changedRepeats.add(answersByKey.values.count { it.distinct().size > 1 }.toLong())
            }
            queue?.leave(run, student.student)
        }

        Executors.newFixedThreadPool(concurrentStudents).use { workers ->
            val work =
                List(concurrentStudents) {
                    workers.submit {
                        start.await()
                        while (true) play(waiting.poll() ?: break)
                    }
                }
            work.forEach { it.get() }
        }
        return RushResult(answers.mapValues { it.value.sum() }.toSortedMap(), accepted, changedRepeats.sum(), everything.toList())
    }
}
