package io.github.algibran18.warkrs.api

import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.HttpStatusCode
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.context.request.WebRequest
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler

fun refusal(
    code: RefusalCode,
    detail: String,
): ResponseEntity<Any> {
    val problem = ProblemDetail.forStatusAndDetail(code.status, detail)
    problem.title = code.title
    problem.setProperty("code", code.name)
    return ResponseEntity.status(code.status).body(problem)
}

/** Gives the errors that Spring finds before a controller runs the same format as the refusals. */
@RestControllerAdvice
class ApiErrors : ResponseEntityExceptionHandler() {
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
