package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode
import io.github.algibran18.warkrs.api.RefusalCode.COURSE_ALREADY_TAKEN
import io.github.algibran18.warkrs.api.RefusalCode.CREDIT_LIMIT_EXCEEDED
import io.github.algibran18.warkrs.api.RefusalCode.NOT_FOUND
import io.github.algibran18.warkrs.api.RefusalCode.PERMIT_INVALID
import io.github.algibran18.warkrs.api.RefusalCode.SCHEDULE_CONFLICT
import io.github.algibran18.warkrs.api.RefusalCode.SECTION_FULL
import io.github.algibran18.warkrs.api.RefusalCode.TERM_CLOSED
import io.github.algibran18.warkrs.run.Engine
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component

/**
 * The pattern of many tutorials: read, compare, save. Every check is correct for one request at a time.
 *
 * Between counting the seats and committing the enrollment, other requests can count the same free
 * seat. Nothing here is slowed down to make that happen. The idempotency key is ignored.
 */
@Component
class NaiveEngine(
    jdbc: JdbcTemplate,
    private val transaction: EnrollmentTransaction,
) : EnrollmentEngine {
    override val engine = Engine.NAIVE

    private val queries = EnrollmentQueries(jdbc, engine.schema)

    override fun enroll(request: EnrollRequest): EnrollResult = transaction.run { decide(request) }

    override fun cancel(request: CancelRequest): CancelResult =
        transaction.run {
            val moment = queries.loadEnrollment(request)
            when {
                !moment.isBefore(request.permitExpiresAt) -> {
                    notCancelled(PERMIT_INVALID)
                }

                !moment.found -> {
                    notCancelled(NOT_FOUND)
                }

                moment.cancelledAt != null -> {
                    CancelResult.Cancelled(moment.cancelledAt.toInstant())
                }

                !moment.termIsOpen -> {
                    notCancelled(TERM_CLOSED)
                }

                else -> {
                    queries.cancel(request, moment.decidedAt)
                    CancelResult.Cancelled(moment.decidedAt.toInstant())
                }
            }
        }

    private fun decide(request: EnrollRequest): EnrollResult {
        val student = request.studentId
        if (!queries.exists("SELECT id FROM naive.students WHERE id = ?", student)) return refused(NOT_FOUND)

        val moment = queries.loadSection(request.sectionId)
        if (!moment.isBefore(request.permitExpiresAt)) return refused(PERMIT_INVALID)
        val section = moment.section ?: return refused(NOT_FOUND)
        if (!section.termIsOpen) return refused(TERM_CLOSED)

        if (queries.hasCourse(student, section)) return refused(COURSE_ALREADY_TAKEN)
        if (queries.currentCredits(student, section) + section.credits > section.maxCredits) {
            return refused(CREDIT_LIMIT_EXCEEDED)
        }
        if (queries.hasScheduleConflict(student, section)) return refused(SCHEDULE_CONFLICT)

        if (enrolledStudents(section) >= section.capacity) return refused(SECTION_FULL)
        return EnrollResult.Accepted(queries.insert(student, section, moment.decidedAt))
    }

    private fun enrolledStudents(section: SectionToEnroll) =
        queries.number(
            "SELECT count(*) FROM naive.enrollments WHERE section_id = ? AND cancelled_at IS NULL",
            section.id,
        )

    private fun refused(code: RefusalCode) = EnrollResult.Refused(code)

    private fun notCancelled(code: RefusalCode) = CancelResult.Refused(code)
}
