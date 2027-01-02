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
 * One transaction that locks the student first and then at most one section. The fixed order prevents
 * deadlocks. The steps are explained in docs/DESIGN.md.
 */
@Component
class SafeEngine(
    private val jdbc: JdbcTemplate,
    private val transaction: EnrollmentTransaction,
    private val answers: StoredAnswers,
) : EnrollmentEngine {
    override val engine = Engine.SAFE

    private val queries = EnrollmentQueries(jdbc, engine.schema)

    override fun enroll(request: EnrollRequest): EnrollResult =
        transaction.execute(engine) {
            // Other requests of this student wait here. The next statements then see what those have committed.
            if (lockStudent(request.studentId)) {
                // The answer is stored in this transaction: both the enrollment and its answer exist, or neither.
                answers.find(request) ?: decide(request).also { answers.save(request, it) }
            } else {
                refused(NOT_FOUND)
            }
        }

    override fun cancel(request: CancelRequest): CancelResult =
        transaction.execute(engine) {
            if (lockStudent(request.studentId)) decide(request) else notCancelled(NOT_FOUND)
        }

    private fun decide(request: CancelRequest): CancelResult {
        val moment = queries.loadEnrollment(request)
        if (!moment.isBefore(request.permitExpiresAt)) return notCancelled(PERMIT_INVALID)
        if (!moment.found) return notCancelled(NOT_FOUND)
        // Before the term check, so that a repeat also succeeds after the closing.
        if (moment.cancelledAt != null) return CancelResult.Cancelled(moment.cancelledAt.toInstant())
        if (!moment.termIsOpen) return notCancelled(TERM_CLOSED)

        // Only the statement that changed the enrollment gives the seat back.
        queries.cancel(request, moment.decidedAt)?.let(::returnSeat)
        return CancelResult.Cancelled(moment.decidedAt.toInstant())
    }

    private fun decide(request: EnrollRequest): EnrollResult {
        val student = request.studentId
        val moment = queries.loadSection(request.sectionId)
        if (!moment.isBefore(request.permitExpiresAt)) return refused(PERMIT_INVALID)
        val section = moment.section ?: return refused(NOT_FOUND)
        if (!section.termIsOpen) return refused(TERM_CLOSED)

        if (queries.hasCourse(student, section)) return refused(COURSE_ALREADY_TAKEN)
        if (queries.currentCredits(student, section) + section.credits > section.maxCredits) {
            return refused(CREDIT_LIMIT_EXCEEDED)
        }
        if (queries.hasScheduleConflict(student, section)) return refused(SCHEDULE_CONFLICT)

        // Last, so that the row of a popular section is locked as briefly as possible.
        if (!takeSeat(section)) return refused(SECTION_FULL)
        return EnrollResult.Accepted(queries.insert(student, section, moment.decidedAt))
    }

    private fun lockStudent(id: Long) = queries.exists("SELECT id FROM safe.students WHERE id = ? FOR UPDATE", id)

    /** The check and the change are one statement, so no other request can come between them. */
    private fun takeSeat(section: SectionToEnroll) =
        queries.exists(
            """
            UPDATE safe.sections SET enrolled_count = enrolled_count + 1
            WHERE id = ? AND enrolled_count < capacity
            RETURNING id
            """,
            section.id,
        )

    private fun returnSeat(section: Long) {
        jdbc.update("UPDATE safe.sections SET enrolled_count = enrolled_count - 1 WHERE id = ?", section)
    }

    private fun refused(code: RefusalCode) = EnrollResult.Refused(code)

    private fun notCancelled(code: RefusalCode) = CancelResult.Refused(code)
}
