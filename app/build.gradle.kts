plugins {
    kotlin("jvm") version "2.4.21"
    kotlin("plugin.spring") version "2.4.21"
    id("org.springframework.boot") version "4.2.1"
    id("com.diffplug.spotless") version "8.12.0"
}

group = "io.github.algibran18"
version = "1.3.0"

repositories {
    mavenCentral()
}

kotlin {
    jvmToolchain(25)
    compilerOptions {
        allWarningsAsErrors = true
        freeCompilerArgs.add("-Xjsr305=strict")
    }
}

dependencies {
    implementation(platform(org.springframework.boot.gradle.plugin.SpringBootPlugin.BOM_COORDINATES))
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-jdbc")
    implementation("org.springframework.boot:spring-boot-starter-data-redis")
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    implementation("org.jetbrains.kotlin:kotlin-reflect")
    implementation("org.postgresql:postgresql")
    implementation("tools.jackson.module:jackson-module-kotlin")
    implementation("io.micrometer:micrometer-registry-prometheus")
    runtimeOnly("org.flywaydb:flyway-database-postgresql")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:testcontainers-postgresql")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

spotless {
    kotlin {
        ktlint("1.8.0")
    }
    kotlinGradle {
        target("*.gradle.kts", "../*.gradle.kts")
        ktlint("1.8.0")
    }
}

tasks.withType<Test>().configureEach {
    // The tests take the database images from compose.yaml, so both always use the same versions.
    val composeFile = rootProject.layout.projectDirectory.file("compose.yaml")
    inputs.file(composeFile)
    inputs.dir(rootProject.layout.projectDirectory.dir("monitoring"))
    systemProperty("krs.compose-file", composeFile.asFile.path)
}

tasks.test {
    useJUnitPlatform { excludeTags("rush-report", "pool-report", "crash-report", "queue-report", "load-report") }
}

/** A measurement that writes docs/results. It is slow, so it is not part of `check`. */
fun registerReport(
    name: String,
    about: String,
    tag: String,
    countedBy: String,
    default: Int,
    configure: Test.() -> Unit = {},
) = tasks.register<Test>(name) {
    group = "verification"
    description = about
    testClassesDirs =
        sourceSets.test
            .get()
            .output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform { includeTags(tag) }
    systemProperty("krs.$countedBy", providers.gradleProperty(countedBy).getOrElse("$default"))
    systemProperty("krs.repository", rootProject.projectDir.path)
    outputs.upToDateWhen { false }
    outputs.cacheIf { false }
    testLogging.showStandardStreams = true
    configure()
}

/** Runs the packaged application in a process of its own. */
fun Test.usePackagedApplication() {
    dependsOn(tasks.bootJar)
    val jar = layout.buildDirectory.file("libs/war-krs.jar")
    systemProperty("krs.jar", jar.get().asFile.path)
}

// Example: ./gradlew rushReport -Pruns=100
registerReport("rushReport", "Sends the same rush to every engine many times.", "rush-report", "runs", 100) {
    systemProperty("krs.warmup", providers.gradleProperty("warmup").getOrElse("1"))
}

// Example: ./gradlew poolReport -Pblocks=4, or -Pblocks=1 -Parguments=--server.tomcat.accept-count=1000 for a trial
registerReport("poolReport", "Compares sizes of the connection pool, with the students inside and outside.", "pool-report", "blocks", 4) {
    usePackagedApplication()
    // The application gets the same memory in both places.
    maxHeapSize = "512m"
    systemProperty("krs.arguments", providers.gradleProperty("arguments").getOrElse(""))
    systemProperty("krs.sizes", providers.gradleProperty("sizes").getOrElse("20,40,80"))
}

// Example: ./gradlew crashReport -Pkills=20
registerReport("crashReport", "Kills the application and PostgreSQL during rushes.", "crash-report", "kills", 20) {
    usePackagedApplication()
}

// Example: ./gradlew queueReport -Pkills=20
registerReport("queueReport", "Kills Redis while students go through the queue.", "queue-report", "kills", 20) {
    usePackagedApplication()
}

// Example: ./gradlew loadReport -Pruns=6, or -Pruns=1 -Pstudents=500 for a quick trial
registerReport("loadReport", "Sends 10,000 students through both engines with k6.", "load-report", "runs", 6) {
    systemProperty("krs.students", providers.gradleProperty("students").getOrElse("10000"))
    systemProperty("krs.report", providers.gradleProperty("report").getOrElse("phase-7b-load"))
}

tasks.bootJar {
    archiveFileName = "war-krs.jar"
}
