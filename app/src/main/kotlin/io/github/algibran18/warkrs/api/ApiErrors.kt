package io.github.algibran18.warkrs.api

import org.springframework.core.NestedRuntimeException
import org.springframework.dao.DataAccessException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.HttpStatusCode
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.CannotGetJdbcConnectionException
import org.springframework.transaction.CannotCreateTransactionException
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

/** lock_not_available and query_canceled */
private val TIME_LIMIT_STATES = setOf("55P03", "57014")

/** Gives the errors that Spring finds before a controller runs the same format as the refusals. */
@RestControllerAdvice
class ApiErrors : ResponseEntityExceptionHandler() {
    /**
     * No database connection became free in time, so nothing was decided or recorded. Any other database
     * error is thrown again and stays a server error.
     */
    @ExceptionHandler(CannotCreateTransactionException::class, CannotGetJdbcConnectionException::class)
    fun handleNoConnection(ex: NestedRuntimeException): ResponseEntity<Any> {
        if (ex.rootCause !is SQLTransientConnectionException) throw ex
        return busy()
    }

    /** The request went over a limit of EnrollmentTransaction, and PostgreSQL rolled everything back. */
    @ExceptionHandler(DataAccessException::class)
    fun handleTimeLimit(ex: DataAccessException): ResponseEntity<Any> {
        if ((ex.rootCause as? SQLException)?.sqlState !in TIME_LIMIT_STATES) throw ex
        return busy()
    }

    private fun busy(): ResponseEntity<Any> {
        val busy = refusal(RefusalCode.BUSY, "The system is busy. Repeat the request with the same key.")
        return ResponseEntity.status(busy.statusCode).header(HttpHeaders.RETRY_AFTER, "1").body(busy.body)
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
