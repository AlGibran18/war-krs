package io.github.algibran18.warkrs

import io.github.algibran18.warkrs.api.BusyAnswers
import io.github.algibran18.warkrs.api.BusyCause

/** The BUSY answers by cause while [block] runs. The tests share one application, so only the difference counts. */
fun BusyAnswers.during(block: () -> Unit): Map<BusyCause, Long> {
    val before = counts()
    block()
    return counts().mapValues { it.value - before.getValue(it.key) }.filterValues { it > 0 }
}
