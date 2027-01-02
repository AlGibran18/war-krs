package io.github.algibran18.warkrs.rush

import io.github.algibran18.warkrs.run.Engine
import java.util.Locale

/** Decided before the measurement: a change below this is not worth a new setting. */
private const val WORTHWHILE_PERCENT = 10.0

/** Also decided before: almost every seed has to agree, here 7 of 8. */
private const val AGREEING_SEEDS = 0.875

/** The rushes of one engine with one size of the pool, compared with the same seeds and the smallest size. */
data class PoolComparison(
    val fasterPercent: Double,
    val fasterSeeds: Int,
    val seeds: Int,
) {
    val isWorthwhile get() = fasterPercent >= WORTHWHILE_PERCENT && fasterSeeds >= seeds * AGREEING_SEEDS
}

/** Every seed is compared with itself, because both rushes then had the same requests. */
fun compare(
    smallest: List<PoolRun>,
    other: List<PoolRun>,
): PoolComparison {
    val before = smallest.associateBy { it.seed }
    val ratios = other.map { it.duration / before.getValue(it.seed).duration }
    return PoolComparison((1 - median(ratios)) * 100, ratios.count { it < 1 }, ratios.size)
}

fun median(values: List<Double>): Double = values.sorted().let { (it[(it.size - 1) / 2] + it[it.size / 2]) / 2 }

/** Turns the measured starts into the published text. */
class PoolReport(
    private val starts: List<PoolStart>,
) {
    private val sizes = starts.map { it.size }.distinct().sorted()

    fun markdown(
        file: String,
        environment: Map<String, String>,
    ): String {
        val seeds = runs(Place.OWN_PROCESS, sizes.first(), Engine.SAFE).size
        val lines =
            listOf(
                "# Connection pool: why the connections are in use for so long",
                "",
                "Written by `./gradlew poolReport -Pblocks=${starts.maxOf { it.block }}`. Every rush is in [$file.json]($file.json).",
                "",
                "Each rush had 1,000 simulated students, up to 200 of them at the same time, with double clicks. Every number is the " +
                    "median of $seeds rushes, and all variants got the same requests. The application started again for every " +
                    "variant, and its first three rushes are not counted. The order turned around with every block.",
                "",
                "The application ran in three places:",
                "",
                "- **Same process:** on Windows, in the process of the students. All other reports about rushes use this place.",
                "- **Own process:** on Windows, in a process of its own.",
                "- **Docker:** in a container next to PostgreSQL, as with Docker Compose.",
                "",
                "PostgreSQL was always in Docker, and the students were always on Windows.",
                "",
                "## Does a larger pool help?",
                "",
                "The duration of one rush. In brackets: how much faster it was than with ${sizes.first()} connections for the same " +
                    "seed, and for how many seeds it was faster.",
                "",
                "| Place | Engine | ${sizes.joinToString(" | ") { "$it connections" }} |",
                "| --- | --- |" + " ---: |".repeat(sizes.size),
            ) + variants { place, engine -> sizes.joinToString(" | ") { size -> duration(place, engine, size) } } +
                listOf(
                    "",
                    "The rule was written down before the measurement. A larger pool is only proposed when the rushes of the safe " +
                        "engine are at least ${WORTHWHILE_PERCENT.toInt()}% faster and almost all seeds agree (7 of 8), in the same " +
                        "process and in a process of its own.",
                    "",
                ) + sizes.drop(1).map { "- $it connections: ${decision(it)}" } +
                listOf(
                    "",
                    "The rule does not look at Docker. There, the same comparison for the safe engine gives:",
                    "",
                ) +
                sizes.drop(1).map { size ->
                    "- $size connections: ${gain(Place.DOCKER, sizes.first(), Place.DOCKER, size, Engine.SAFE)}"
                } +
                listOf(
                    "",
                    "## Does the place matter?",
                    "",
                    "With ${sizes.first()} connections: how much faster a rush was than in the same process, for the same seed. " +
                        "A negative number means slower.",
                    "",
                    "| Place | ${Engine.entries.joinToString(" | ") { name(it) }} |",
                    "| --- |" + " ---: |".repeat(Engine.entries.size),
                ) +
                listOf(Place.OWN_PROCESS, Place.DOCKER).map { place ->
                    "| ${name(place)} | " +
                        Engine.entries.joinToString(" | ") { gain(Place.SAME_PROCESS, sizes.first(), place, sizes.first(), it) } + " |"
                } +
                listOf(
                    "",
                    "## Where does the time go?",
                    "",
                    "Averages for one request of the safe engine, in milliseconds. A request first waits for a connection, and " +
                        "then keeps it " +
                        "until its transaction ends. The round trip is one empty `SELECT 1` from Windows and back.",
                    "",
                    "| Place | Connections | Wait for a connection | Transaction | Round trip during the rush | Round trip before it |",
                    "| --- | ---: | ---: | ---: | ---: | ---: |",
                ) + places { place, size -> times(place, size) } +
                listOf(
                    "",
                    "The application in Docker does not use the way from Windows, so it has no round trip here.",
                    "",
                    "## What uses the processors?",
                    "",
                    "Logical processors in use during the rushes of the safe engine. Docker contains PostgreSQL, and also the " +
                        "application when it runs there. In the same process, the application and the students cannot be separated. " +
                        "The last column was measured after the start of the application and before its first rush.",
                    "",
                    "| Place | Connections | Application | Students | PostgreSQL | All of Docker | Whole computer | Before the rushes |",
                    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
                ) + places { place, size -> processors(place, size) } +
                listOf(
                    "",
                    "## What do the connections wait for?",
                    "",
                    "Average number of connections in each state, safe engine. `idle in transaction` means that PostgreSQL " +
                        "waits for the next " +
                        "command of the application, or that the command is still on its way.",
                    "",
                    "| Place | Connections | Idle in transaction | Waiting for a lock | Everything else |",
                    "| --- | ---: | ---: | ---: | ---: |",
                ) + places { place, size -> states(place, size) } +
                listOf(
                    "",
                    "## `BUSY` and refused connections",
                    "",
                    "All engines together. The first rush after a start is not counted in the tables above.",
                    "",
                    "| Place | Connections | `BUSY`, counted rushes | `BUSY`, first rush of each start | Refused connections, " +
                        "first rush | " +
                        "Refused connections, counted rushes |",
                    "| --- | ---: | ---: | ---: | ---: | ---: |",
                ) + places { place, size -> failures(place, size) } +
                listOf(
                    "",
                    "## Violations",
                    "",
                    "Counted rushes with at least one broken rule.",
                    "",
                    "| Place | Engine | ${sizes.joinToString(" | ") { "$it connections" }} |",
                    "| --- | --- |" + " ---: |".repeat(sizes.size),
                ) +
                variants { place, engine ->
                    sizes.joinToString(" | ") { size ->
                        val runs = runs(place, size, engine)
                        "${runs.count { run -> run.violations.values.any { it > 0 } }} of ${runs.size}"
                    }
                } +
                listOf(
                    "",
                    "## Limits of this measurement",
                    "",
                    "- Everything ran on one laptop, also the students. In a process of their own they still share its processors.",
                    "- Docker Desktop on Windows runs PostgreSQL in a small virtual machine. Without Windows, this way is different.",
                    "- In Docker, the application also runs on Linux instead of Windows. So the shorter way to PostgreSQL is not " +
                        "the only difference.",
                    "- Other programs of the laptop used some processors, too, and not always the same number.",
                    "- During every rush, one more connection asked PostgreSQL ten times per second what the others were waiting for.",
                    "- The memory of the application was limited to 512 MB in all places.",
                    "",
                    "## Environment",
                    "",
                    "| | |",
                    "| --- | --- |",
                ) + environment.map { "| ${it.key} | ${it.value} |" }
        return lines.joinToString("\n", postfix = "\n")
    }

    private fun starts(
        place: Place,
        size: Int,
    ) = starts.filter { it.place == place && it.size == size }

    private fun runs(
        place: Place,
        size: Int,
        engine: Engine,
    ) = starts(place, size).flatMap { it.runs.getValue(engine) }

    private fun variants(cells: (Place, Engine) -> String) =
        Place.entries.flatMap { place -> Engine.entries.map { engine -> "| ${name(place)} | ${name(engine)} | ${cells(place, engine)} |" } }

    private fun places(cells: (Place, Int) -> String) =
        Place.entries.flatMap { place -> sizes.map { size -> "| ${name(place)} | $size | ${cells(place, size)} |" } }

    private fun name(place: Place) =
        when (place) {
            Place.SAME_PROCESS -> "Same process"
            Place.OWN_PROCESS -> "Own process"
            Place.DOCKER -> "Docker"
        }

    private fun name(engine: Engine) =
        when (engine) {
            Engine.NAIVE -> "Naive"
            Engine.NAIVE_UNIQUE -> "Naive with a unique index"
            Engine.SAFE -> "Safe"
        }

    private fun duration(
        place: Place,
        engine: Engine,
        size: Int,
    ): String {
        val runs = runs(place, size, engine)
        val seconds = "%.1f s".format(Locale.ROOT, median(runs.map { it.duration }) / 1000)
        if (size == sizes.first()) return seconds
        val comparison = compare(runs(place, sizes.first(), engine), runs)
        return "$seconds (%.0f%%, ${comparison.fasterSeeds} of ${comparison.seeds})".format(Locale.ROOT, comparison.fasterPercent)
    }

    private fun gain(
        fromPlace: Place,
        fromSize: Int,
        toPlace: Place,
        toSize: Int,
        engine: Engine,
    ): String {
        val result = compare(runs(fromPlace, fromSize, engine), runs(toPlace, toSize, engine))
        return "%.1f%% in ${result.fasterSeeds} of ${result.seeds} seeds".format(Locale.ROOT, result.fasterPercent).replace("-0.0%", "0.0%")
    }

    private fun decision(size: Int): String {
        val results =
            listOf(Place.SAME_PROCESS, Place.OWN_PROCESS).map { place ->
                place to compare(runs(place, sizes.first(), Engine.SAFE), runs(place, size, Engine.SAFE))
            }
        val details =
            results.joinToString(", ") { (place, result) ->
                "%.1f%% in ${result.fasterSeeds} of ${result.seeds} seeds (${name(
                    place,
                ).lowercase()})".format(Locale.ROOT, result.fasterPercent)
            }
        return "$details. The rule is ${if (results.all { it.second.isWorthwhile }) "fulfilled" else "not fulfilled"}."
    }

    private fun safe(
        place: Place,
        size: Int,
        value: (PoolRun) -> Double,
    ) = number(median(runs(place, size, Engine.SAFE).map(value)))

    private fun number(value: Double) = "%.1f".format(Locale.ROOT, value)

    private fun times(
        place: Place,
        size: Int,
    ): String {
        val trips =
            if (place == Place.DOCKER) {
                "- | -"
            } else {
                safe(place, size) { it.medianRoundTrip } + " | " + number(median(starts(place, size).map { it.idleRoundTrip }))
            }
        return safe(place, size) { it.averageConnectionWait } + " | " + safe(place, size) { it.averageTransaction } + " | " + trips
    }

    private fun processors(
        place: Place,
        size: Int,
    ) = listOf(
        safe(place, size) { it.applicationProcessors },
        if (place == Place.SAME_PROCESS) "included" else safe(place, size) { it.studentsProcessProcessors },
        safe(place, size) { it.postgresProcessors },
        safe(place, size) { it.dockerProcessors },
        safe(place, size) { it.computerProcessors },
        number(median(starts(place, size).map { it.idleProcessors })),
    ).joinToString(" | ")

    private fun states(
        place: Place,
        size: Int,
    ): String {
        fun waits(
            run: PoolRun,
            belongs: (String) -> Boolean,
        ) = run.averageWaits
            .filterKeys(belongs)
            .values
            .sum()

        val isIdle = { wait: String -> wait == "idle in transaction" }
        val isLock = { wait: String -> wait.startsWith("Lock ") }
        return listOf<(String) -> Boolean>(isIdle, isLock, { !isIdle(it) && !isLock(it) })
            .joinToString(" | ") { state -> safe(place, size) { waits(it, state) } }
    }

    private fun failures(
        place: Place,
        size: Int,
    ): String {
        val first = starts(place, size).map { it.warmUp.getValue(Engine.NAIVE) }
        val counted = Engine.entries.flatMap { runs(place, size, it) }

        fun answers(
            runs: List<PoolRun>,
            belongs: (String) -> Boolean,
        ): String {
            val sum =
                runs.sumOf {
                    it.answers
                        .filterKeys(belongs)
                        .values
                        .sum()
                }
            return "$sum in ${runs.count { it.answers.keys.any(belongs) }} of ${runs.size} rushes"
        }

        val isBusy = { answer: String -> answer == "BUSY" }
        val isRefused = { answer: String -> answer.startsWith("ERROR no response: ConnectException") }
        return listOf(answers(counted, isBusy), answers(first, isBusy), answers(first, isRefused), answers(counted, isRefused))
            .joinToString(" | ")
    }
}
