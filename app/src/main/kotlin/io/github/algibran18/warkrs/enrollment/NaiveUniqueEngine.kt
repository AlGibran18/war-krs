package io.github.algibran18.warkrs.enrollment

import io.github.algibran18.warkrs.api.RefusalCode.COURSE_ALREADY_TAKEN
import io.github.algibran18.warkrs.run.Engine
import org.postgresql.util.PSQLException
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component

private const val REPEATED_COURSE_INDEX = "one_active_course"

/**
 * The code of the naive engine on tables with a unique index against repeated courses. When the index
 * refuses an enrollment, the transaction has been rolled back before the answer is chosen here.
 */
@Component
class NaiveUniqueEngine(
    jdbc: JdbcTemplate,
    transaction: EnrollmentTransaction,
) : EnrollmentEngine {
    override val engine = Engine.NAIVE_UNIQUE

    private val naive = NaiveEngine(jdbc, transaction, engine)

    override fun enroll(request: EnrollRequest): EnrollResult =
        try {
            naive.enroll(request)
        } catch (ex: DuplicateKeyException) {
            if (!isRepeatedCourse(ex)) throw ex
            EnrollResult.Refused(COURSE_ALREADY_TAKEN)
        }

    override fun cancel(request: CancelRequest): CancelResult = naive.cancel(request)

    /** Every other error of the database stays an error. */
    private fun isRepeatedCourse(ex: DuplicateKeyException): Boolean =
        (ex.cause as? PSQLException)?.serverErrorMessage?.constraint == REPEATED_COURSE_INDEX
}
