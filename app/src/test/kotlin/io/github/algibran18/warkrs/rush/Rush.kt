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
        val start = CyclicBarrier(concurrentStudents)

        fun count(name: String) = answers.computeIfAbsent(name) { LongAdder() }.increment()

        fun play(student: StudentPlan) {
            for (step in student.steps) {
                val sent = step.requests.map { api.enrollAsync(run, student.student, it.section, it.key) }
                for (response in sent) {
                    val answer = runCatching { response.join() }.getOrNull()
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
        return RushResult(answers.mapValues { it.value.sum() }.toSortedMap(), accepted)
    }
}
