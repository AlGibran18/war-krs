package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.ApiClient
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.atomic.LongAdder

data class RushResult(
    /** Number of answers by refusal code, or ACCEPTED, or an error. */
    val answers: Map<String, Long>,
    val acceptedEnrollments: Set<Long>,
    /** Double clicks whose two answers differ. A pair with a BUSY or an error is not compared. */
    val changedRepeats: Long,
) {
    val errors: Map<String, Long> get() = answers.filterKeys { it.startsWith("ERROR") }
}

/** Sends a plan over HTTP. All workers start together, and each one plays one student after another. */
class Rush(
    private val api: ApiClient,
    private val concurrentStudents: Int = 200,
) {
    fun send(
        run: Long,
        plan: RushPlan,
    ): RushResult {
        val waiting = ConcurrentLinkedQueue(plan.students)
        val answers = ConcurrentHashMap<String, LongAdder>()
        val accepted = ConcurrentHashMap.newKeySet<Long>()
        val changedRepeats = LongAdder()
        val start = CyclicBarrier(concurrentStudents)

        fun count(name: String) = answers.computeIfAbsent(name) { LongAdder() }.increment()

        fun play(student: StudentPlan) {
            for (step in student.steps) {
                val sent = step.requests.map { it.key to api.enrollAsync(run, student.student, it.section, it.key) }
                val received = sent.map { (key, response) -> key to runCatching { response.join() }.getOrNull() }
                for ((_, answer) in received) {
                    when {
                        answer == null -> {
                            count("ERROR no response")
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
                val decided = received.filter { (_, answer) -> answer != null && answer.status < 500 }
                val answersByKey = decided.groupBy({ it.first }, { it.second?.status to it.second?.body })
                changedRepeats.add(answersByKey.values.count { it.distinct().size > 1 }.toLong())
            }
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
        return RushResult(answers.mapValues { it.value.sum() }.toSortedMap(), accepted, changedRepeats.sum())
    }
}
