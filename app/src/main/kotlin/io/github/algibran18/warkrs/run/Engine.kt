package io.github.algibran18.warkrs.run

/** Each engine has its own database schema. The schema name is a constant, so it is safe inside SQL text. */
enum class Engine(
    val schema: String,
) {
    NAIVE("naive"),
    ;

    companion object {
        fun find(name: String): Engine? = entries.find { it.schema == name }
    }
}
