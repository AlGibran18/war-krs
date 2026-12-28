package io.github.algibran18.warkrs.api

import org.springframework.http.HttpStatus

enum class RefusalCode(
    val status: HttpStatus,
    val title: String,
) {
    SECTION_FULL(HttpStatus.CONFLICT, "Section is full"),
    COURSE_ALREADY_TAKEN(HttpStatus.CONFLICT, "Course is already taken"),
    SCHEDULE_CONFLICT(HttpStatus.CONFLICT, "Schedule conflict"),
    RUN_ACTIVE(HttpStatus.CONFLICT, "Another run is active"),
    CREDIT_LIMIT_EXCEEDED(HttpStatus.UNPROCESSABLE_CONTENT, "Credit limit exceeded"),
    KEY_REUSED(HttpStatus.UNPROCESSABLE_CONTENT, "Idempotency key belongs to another request"),
    INVALID_REQUEST(HttpStatus.BAD_REQUEST, "Invalid request"),
    TERM_CLOSED(HttpStatus.FORBIDDEN, "Registration is closed"),
    PERMIT_INVALID(HttpStatus.FORBIDDEN, "Queue permit is not valid"),
    NOT_FOUND(HttpStatus.NOT_FOUND, "Not found"),
    NOT_IN_QUEUE(HttpStatus.NOT_FOUND, "Not in the queue"),
    BUSY(HttpStatus.SERVICE_UNAVAILABLE, "Too busy"),
}
