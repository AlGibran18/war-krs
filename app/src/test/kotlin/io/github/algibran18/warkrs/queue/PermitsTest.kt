package io.github.algibran18.warkrs.queue

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import java.time.Instant

class PermitsTest {
    private val permits = Permits("a secret that is long enough for a test")
    private val permit = Permit(runId = 7, studentId = 42, expiresAt = Instant.ofEpochMilli(1_800_000_000_000))

    @Test
    fun `a signed permit can be read again`() {
        assertThat(permits.verify(permits.sign(permit), runId = 7)).isEqualTo(permit)
    }

    @Test
    fun `every changed character makes the permit invalid`() {
        val token = permits.sign(permit)

        for (index in token.indices) {
            val changed = token.replaceRange(index, index + 1, if (token[index] == '1') "2" else "1")
            assertThat(permits.verify(changed, runId = 7)).describedAs(changed).isNull()
        }
    }

    @Test
    fun `the application needs a long secret`() {
        assertThrows<IllegalArgumentException> { Permits("") }
        assertThrows<IllegalArgumentException> { Permits("short") }
    }
}
