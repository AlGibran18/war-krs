package io.github.algibran18.warkrs.load

import io.github.algibran18.warkrs.run.Engine
import io.github.algibran18.warkrs.run.RunReport
import io.github.algibran18.warkrs.rush.SeatUse
import java.util.Locale

private const val LATENCY_TARGET_MS = 500
private const val ERROR_TARGET_PERCENT = 0.1

/** One run, with all numbers that the report shows. Times are in milliseconds. */
data class LoadRun(
    /** Statistics of the time from sending a request to enroll to its complete answer. */
    val enrollment: Map<String, Double>,
    /** Statistics of the time from joining the queue to getting the permit. */
    val queueTime: Map<String, Double>,
    val answers: Map<String, Long>,
    /** No definite answer to a request to enroll: BUSY, any other status 5xx, or no response. */
    val enrollmentErrors: Long,
    val enrollmentRequests: Long,
    val queueErrors: Long,
    val queueRequests: Long,
    val finishedStudents: Long,
    val startedStudents: Long,
    /** How much later than planned k6 started a student. */
    val arrivalDelay: Map<String, Double>,
    val highestSimulatedStudents: Long,
    val longestQueue: Long,
    val changedRepeats: Long,
    /** Accepted answers that are not in the table. */
    val lostEnrollments: Int,
    /** Enrollments in the table that no student was told about. */
    val unknownEnrollments: Int,
    val report: RunReport,
    val seats: SeatUse,
    val usage: Map<String, Usage>,
) {
    val p95: Double get() = enrollment.getValue("p(95)")
    val enrollmentErrorPercent: Double get() = 100.0 * enrollmentErrors / enrollmentRequests
    val queueErrorPercent: Double get() = 100.0 * queueErrors / queueRequests
    val violations: Int get() = report.violations.values.sum()

    val reachesLatency: Boolean get() = p95 < LATENCY_TARGET_MS
    val reachesErrors: Boolean get() = maxOf(enrollmentErrorPercent, queueErrorPercent) < ERROR_TARGET_PERCENT

    companion object {
        private const val PREFIX = "answer_"
        private val NO_DECISION = setOf("BUSY", "ERROR", "NO_RESPONSE")

        fun of(
            result: K6Result,
            report: RunReport,
            recorded: Set<Long>,
            longestQueue: Long,
            seats: SeatUse,
        ): LoadRun {
            val answers =
                result.metrics.keys
                    .filter { it.startsWith(PREFIX) }
                    .associate { it.removePrefix(PREFIX) to result.count(it) }
                    .filterValues { it > 0 }
                    .toSortedMap()
            return LoadRun(
                enrollment = result.metrics.getValue("enrollment_duration"),
                queueTime = result.metrics.getValue("queue_time"),
                answers = answers,
                enrollmentErrors = answers.filterKeys { it in NO_DECISION }.values.sum(),
                enrollmentRequests = answers.values.sum(),
                queueErrors = result.count("queue_busy") + result.count("queue_errors") + result.count("queue_unanswered"),
                queueRequests = result.count("queue_request_duration") + result.count("queue_unanswered"),
                finishedStudents = result.count("students_finished"),
                startedStudents = result.count("students_started"),
                arrivalDelay = result.metrics.getValue("arrival_delay"),
                highestSimulatedStudents = result.value("vus", "max").toLong(),
                longestQueue = longestQueue,
                changedRepeats = result.count("changed_repeats"),
                lostEnrollments = (result.acceptedEnrollments - recorded).size,
                unknownEnrollments = (recorded - result.acceptedEnrollments).size,
                report = report,
                seats = seats,
                usage = result.usage,
            )
        }
    }
}

fun loadReport(
    name: String,
    environment: Map<String, String>,
    settings: RushSettings,
    measured: Map<Engine, List<LoadRun>>,
): String {
    val naive = measured.getValue(Engine.NAIVE)
    val safe = measured.getValue(Engine.SAFE)
    val runs = naive + safe
    val students = "%,d".format(Locale.ROOT, settings.students)
    val names = naive.indices.map { "Naive ${it + 1}" } + safe.indices.map { "Safe ${it + 1}" }
    val header =
        listOf(
            "| | " + names.joinToString(" | ") + " |",
            "| --- |" + " ---: |".repeat(runs.size),
        )

    fun row(
        title: String,
        value: (LoadRun) -> Any,
    ) = "| $title | " + runs.joinToString(" | ") { "${value(it)}" } + " |"

    fun reached(test: (LoadRun) -> Boolean) = "${safe.count(test)} of ${safe.size} runs"

    val rules =
        safe
            .first()
            .report.violations.keys
    val codes = runs.flatMap { it.answers.keys }.toSortedSet()
    val containers = runs.first().usage.keys
    val lines =
        listOf(
            "# Load test: $students students",
            "",
            "Written by `./gradlew loadReport -Pruns=${naive.size}`. Every number is in [$name.json]($name.json), and the seats " +
                "over time are in [$name-replay]($name-replay).",
            "",
            "**Safe engine: ${safe.sumOf { it.violations }} violations. Naive engine: ${naive.sumOf { it.violations }} violations, " +
                "and ${naive.sumOf { it.seats.enrollmentsOverCapacity }} enrollments over capacity.** " +
                "This page shows every run, not only the best one.",
            "",
            "$students simulated students arrived within ${settings.arrivalSeconds} seconds. Each one joined the queue, asked for the " +
                "position once per second, tried to enroll 4 times with ${settings.thinkingMillis} ms between the steps, and left. Both " +
                "engines got the same requests for each seed, with the same settings, and took turns in going first.",
            "",
            "## Targets of the safe engine",
            "",
            "| Target | Reached in |",
            "| --- | --- |",
            "| No violation | ${reached { it.violations == 0 }} |",
            "| p95 of the enrollment latency below $LATENCY_TARGET_MS ms, without queue time | ${reached { it.reachesLatency }} |",
            "| Less than $ERROR_TARGET_PERCENT% server errors, including `BUSY` | ${reached { it.reachesErrors }} |",
            "",
            "## Speed",
            "",
        ) + header +
            listOf(
                row("Enrollment p50, ms") { ms(it.enrollment, "med") },
                row("**Enrollment p95, ms**") { ms(it.enrollment, "p(95)") },
                row("Enrollment p99, ms") { ms(it.enrollment, "p(99)") },
                row("Slowest enrollment, ms") { ms(it.enrollment, "max") },
                row("Queue time p50, s") { seconds(it.queueTime, "med") },
                row("Queue time p95, s") { seconds(it.queueTime, "p(95)") },
                row("Longest queue time, s") { seconds(it.queueTime, "max") },
                row("Longest queue, students") { it.longestQueue },
                "",
                "The latency is measured by k6, from sending a request to the end of its answer. A student first sees the permit " +
                    "about a second after joining, because students ask once per second.",
                "",
                "## Correctness",
                "",
            ) + header +
            rules.map { rule -> row("Violations of $rule") { it.report.violations[rule] ?: "not used" } } +
            listOf(
                row("Seats") { it.seats.seats },
                row("Enrollments in these seats") { it.seats.enrollments },
                row("The same, but each student counts once per section") { it.seats.differentStudents },
                row("Sections over capacity") { it.seats.sectionsOverCapacity },
                row("Enrollments over capacity") { it.seats.enrollmentsOverCapacity },
                row("Sections with more different students than seats") { it.seats.sectionsWithTooManyStudents },
                row("Different students over capacity") { it.seats.studentsOverCapacity },
                row("Accepted enrollments") { it.report.acceptedEnrollments },
                row("**Accepted enrollments lost**") { it.lostEnrollments },
                row("Enrollments that no student knows of") { it.unknownEnrollments },
                row("Double clicks with two different answers") { it.changedRepeats },
                "",
                "The checker counts enrollments, because each of them takes a seat. A student who was saved twice in a section has " +
                    "two enrollments. The naive engine stores no answers, so a double click gets two different answers even when " +
                    "nothing happens at the same moment.",
                "",
                "## Answers",
                "",
            ) + header +
            codes.map { code -> row("`$code`") { it.answers[code] ?: 0 } } +
            listOf(
                row("Errors while enrolling") { percent(it.enrollmentErrorPercent) },
                row("Requests to the queue") { it.queueRequests },
                row("Errors of the queue") { percent(it.queueErrorPercent) },
                "",
                "An error is `BUSY`, any other status 5xx, or no response. An accepted double click counts twice under `ACCEPTED` when " +
                    "the safe engine repeats its answer.",
                "",
                "## Computer during the runs",
                "",
            ) + header +
            containers.map { container ->
                row("$container, average and highest CPU") {
                    val usage = it.usage.getValue(container)
                    "%.0f%%, %.0f%%".format(Locale.ROOT, usage.averageCpu, usage.highestCpu)
                }
            } +
            containers.map { container ->
                row("$container, highest memory, MiB") { "%.0f".format(Locale.ROOT, it.usage.getValue(container).highestMemory) }
            } +
            listOf(
                row("Students that k6 did not start") { settings.students - it.startedStudents },
                row("Arrival later than planned, p95 and highest, ms") { "${ms(it.arrivalDelay, "p(95)")}, ${ms(it.arrivalDelay, "max")}" },
                row("Students who finished") { it.finishedStudents },
                row("Highest number of students at the same time") { it.highestSimulatedStudents },
                "",
                "100% is one of the ${environment["Logical processors"]} logical processors. Docker was asked about every 2 seconds, " +
                    "so a shorter peak can be missing.",
                "",
                "## Limits of this measurement",
                "",
                "- k6, the application, PostgreSQL, Redis, and Prometheus shared one computer and competed for its processors.",
                "- All requests stayed inside this computer, so there was no real network.",
                "- The latency contains the time in which a request waits for a free thread of the application. While thousands of " +
                    "students ask for their position, all 200 threads can be in use.",
                "- The rush contains no cancellations. Separate concurrent tests cover them.",
                "- Students do not repeat a request to enroll that got no definite answer. It counts as an error.",
                "- One earlier run of each engine with fewer students warmed up the application and is not counted.",
                "",
                "## Environment",
                "",
                "| | |",
                "| --- | --- |",
            ) + environment.map { "| ${it.key} | ${it.value} |" }
    return lines.joinToString("\n", postfix = "\n")
}

private fun ms(
    statistics: Map<String, Double>,
    name: String,
) = "%.0f".format(Locale.ROOT, statistics.getValue(name))

private fun seconds(
    statistics: Map<String, Double>,
    name: String,
) = "%.1f".format(Locale.ROOT, statistics.getValue(name) / 1000)

private fun percent(value: Double) = "%.3f%%".format(Locale.ROOT, value)
