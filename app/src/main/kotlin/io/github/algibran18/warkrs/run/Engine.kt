package io.github.algibran18.warkrs.run

/** Each engine has its own database schema. The schema name is a constant, so it is safe inside SQL text. */
enum class Engine(
    val schema: String,
    /** Whether the engine keeps `sections.enrolled_count` up to date. */
    val countsSeats: Boolean,
) {
    NAIVE("naive", countsSeats = false),
    SAFE("safe", countsSeats = true),
    ;

    companion object {
        fun find(name: String): Engine? = entries.find { it.schema == name }
    }
}
