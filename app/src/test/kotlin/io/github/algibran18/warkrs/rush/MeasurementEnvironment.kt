package io.github.algibran18.warkrs.rush

import org.springframework.boot.SpringBootVersion
import org.springframework.jdbc.core.JdbcTemplate
import java.io.File
import java.lang.management.ManagementFactory
import java.time.Instant
import java.util.Locale
import java.util.concurrent.TimeUnit

/** The computer, the versions, and the commit, which every published report must name. */
fun measurementEnvironment(
    repository: File,
    jdbc: JdbcTemplate,
): Map<String, String> {
    fun git(vararg arguments: String) = command(repository, "git", *arguments)

    fun postgres(setting: String) = checkNotNull(jdbc.queryForObject("SELECT current_setting(?)", String::class.java, setting))

    val system = ManagementFactory.getOperatingSystemMXBean() as com.sun.management.OperatingSystemMXBean
    val changes = git("status", "--porcelain", "--", "app", "compose.yaml", "Dockerfile", "gradle", "load", "monitoring").isNotEmpty()
    return linkedMapOf(
        "Date" to Instant.now().toString(),
        "Commit" to git("rev-parse", "HEAD") + if (changes) " with uncommitted changes" else "",
        "Processor" to processor(repository),
        "Logical processors" to "${Runtime.getRuntime().availableProcessors()}",
        "Memory" to "%.1f GB".format(Locale.ROOT, system.totalMemorySize / 1024.0 / 1024 / 1024),
        "Operating system" to "${System.getProperty("os.name")} ${System.getProperty("os.version")}",
        "Java" to System.getProperty("java.vm.version"),
        "Spring Boot" to SpringBootVersion.getVersion(),
        "PostgreSQL" to postgres("server_version") + ", in Docker",
        "Durability" to "fsync = ${postgres("fsync")}, synchronous_commit = ${postgres("synchronous_commit")}",
    )
}

private fun processor(repository: File): String =
    if (System.getProperty("os.name").startsWith("Windows")) {
        val key = "HKLM\\HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0"
        command(repository, "reg", "query", key, "/v", "ProcessorNameString").substringAfter("REG_SZ").trim()
    } else {
        val info = File("/proc/cpuinfo").takeIf { it.exists() }?.readLines().orEmpty()
        info.find { it.startsWith("model name") }?.substringAfter(":")?.trim() ?: System.getProperty("os.arch")
    }

private fun command(
    directory: File,
    vararg command: String,
): String {
    val process = ProcessBuilder(*command).directory(directory).redirectErrorStream(true).start()
    val output = process.inputStream.bufferedReader().readText()
    check(process.waitFor(10, TimeUnit.SECONDS) && process.exitValue() == 0) { "${command.first()} failed: $output" }
    return output.trim()
}
