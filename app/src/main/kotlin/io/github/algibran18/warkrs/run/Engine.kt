package io.github.algibran18.warkrs.run

/** Each engine has its own database schema. The schema name is a constant, so it is safe inside SQL text. */
enum class Engine(
    val schema: String,
    /** Whether the engine keeps `sections.enrolled_count` up to date. */
    val countsSeats: Boolean,
    /** Whether the engine keeps its answers for repeated requests. */
    val storesAnswers: Boolean,
) {
    NAIVE("naive", countsSeats = false, storesAnswers = false),

    /** The naive engine on tables with a unique index against repeated courses. */
    NAIVE_UNIQUE("naive_unique", countsSeats = false, storesAnswers = false),
    SAFE("safe", countsSeats = true, storesAnswers = true),
    ;

    companion object {
        fun find(name: String): Engine? = entries.find { it.schema == name }
    }
}
