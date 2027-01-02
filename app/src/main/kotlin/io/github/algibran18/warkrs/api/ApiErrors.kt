package io.github.algibran18.warkrs.api

import io.lettuce.core.RedisCommandExecutionException
import io.lettuce.core.RedisException
import org.springframework.core.NestedRuntimeException
import org.springframework.dao.DataAccessException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.HttpStatusCode
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.transaction.TransactionException
import org.springframework.transaction.TransactionSystemException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.context.request.WebRequest
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler
import java.sql.SQLException
import java.sql.SQLTransientConnectionException

fun refusal(
    code: RefusalCode,
    detail: String,
): ResponseEntity<Any> {
    val problem = ProblemDetail.forStatusAndDetail(code.status, detail)
    problem.title = code.title
    problem.setProperty("code", code.name)
    return ResponseEntity.status(code.status).body(problem)
}

/** lock_not_available and query_canceled: the request went over a limit of EnrollmentTransaction. */
private const val LOCK_NOT_AVAILABLE = "55P03"
private const val QUERY_CANCELED = "57014"

/** The class connection_exception, and the states of a server that stops, crashed, or still starts. */
private val LOST_CONNECTION = Regex("08...|57P0[123]")

/** Gives the errors that Spring finds before a controller runs the same format as the refusals. */
@RestControllerAdvice
class ApiErrors(
    private val busy: BusyAnswers,
) : ResponseEntityExceptionHandler() {
    /**
     * There is no definite answer: no connection became free in time, the request went over a time limit, or
     * the connection to PostgreSQL or Redis was lost. In the last case even the commit may have succeeded, so
     * the student has to repeat the request, with the same key if it has one. Any other error of the database
     * or of a queue script stays a server error.
     */
    @ExceptionHandler(DataAccessException::class, TransactionException::class)
    fun handleNoDefiniteAnswer(ex: NestedRuntimeException): ResponseEntity<Any> {
        val causes = generateSequence<Throwable>(ex) { it.cause }
        val busyCause = if (rollbackFailed(ex)) BusyCause.CONNECTION_LOST else causes.firstNotNullOfOrNull(::busyCause)
        return busy.answer(busyCause ?: throw ex)
    }

    /**
     * The pool closes a broken connection at once, so Spring cannot roll back any more and reports only that.
     * This error comes from the pool and has no SQL state, unlike every error of PostgreSQL.
     */
    private fun rollbackFailed(ex: Exception): Boolean {
        val cause = ex.cause
        return ex is TransactionSystemException && cause is SQLException && cause.sqlState == null
    }

    /** Null when this is an error that repeating does not solve. */
    private fun busyCause(error: Throwable): BusyCause? {
        val state = (error as? SQLException)?.sqlState.orEmpty()
        return when {
            // Redis itself answered with an error in the excluded case. Anything else means that no answer came.
            error is RedisException && error !is RedisCommandExecutionException -> BusyCause.REDIS

            state == LOCK_NOT_AVAILABLE -> BusyCause.LOCK_TIMEOUT

            state == QUERY_CANCELED -> BusyCause.STATEMENT_TIMEOUT

            // Before the next case: the pool passes on the state when it could not connect at all.
            LOST_CONNECTION.matches(state) -> BusyCause.CONNECTION_LOST

            error is SQLTransientConnectionException -> BusyCause.NO_CONNECTION

            else -> null
        }
    }

    override fun handleExceptionInternal(
        ex: Exception,
        body: Any?,
        headers: HttpHeaders,
        statusCode: HttpStatusCode,
        request: WebRequest,
    ): ResponseEntity<Any>? =
        when (statusCode) {
            HttpStatus.BAD_REQUEST -> refusal(RefusalCode.INVALID_REQUEST, "The request is incomplete or malformed.")
            HttpStatus.NOT_FOUND -> refusal(RefusalCode.NOT_FOUND, "There is nothing at this address.")
            else -> super.handleExceptionInternal(ex, body, headers, statusCode, request)
        }
}
