package io.github.algibran18.warkrs.queue

import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import java.security.MessageDigest
import java.time.Instant
import java.util.Base64
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

private const val ALGORITHM = "HmacSHA256"
private const val MIN_SECRET_LENGTH = 32

data class Permit(
    val runId: Long,
    val studentId: Long,
    val expiresAt: Instant,
)

/**
 * Signs and checks permits of the form `run.student.expiry.signature`. The content is readable, but only
 * somebody with the secret can create or change it.
 */
@Component
class Permits(
    @Value("\${krs.permit-secret}") secret: String,
) {
    init {
        require(secret.length >= MIN_SECRET_LENGTH) {
            "Set KRS_PERMIT_SECRET to a random value of at least $MIN_SECRET_LENGTH characters. The README shows how."
        }
    }

    private val key = SecretKeySpec(secret.toByteArray(), ALGORITHM)

    fun sign(permit: Permit): String {
        val content = "${permit.runId}.${permit.studentId}.${permit.expiresAt.toEpochMilli()}"
        return "$content.${signature(content)}"
    }

    /**
     * Returns null when the permit was not signed here or belongs to another run. The expiry is not
     * checked here, because the engine judges it with the database clock.
     */
    fun verify(
        token: String?,
        runId: Long,
    ): Permit? {
        val content = token?.substringBeforeLast('.', missingDelimiterValue = "") ?: return null
        val given = token.substringAfterLast('.')
        // Takes the same time for every wrong signature, so the time gives nothing away.
        if (!MessageDigest.isEqual(given.toByteArray(), signature(content).toByteArray())) return null
        val (run, student, expiry) = content.split('.').map(String::toLong)
        return Permit(run, student, Instant.ofEpochMilli(expiry)).takeIf { it.runId == runId }
    }

    private fun signature(content: String): String {
        val mac = Mac.getInstance(ALGORITHM).apply { init(key) }
        return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(content.toByteArray()))
    }
}
