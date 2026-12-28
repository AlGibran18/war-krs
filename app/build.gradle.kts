plugins {
    kotlin("jvm") version "2.4.21"
    kotlin("plugin.spring") version "2.4.21"
    id("org.springframework.boot") version "4.2.1"
    id("com.diffplug.spotless") version "8.12.0"
}

group = "io.github.algibran18"
version = "0.1.0-SNAPSHOT"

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
    implementation("tools.jackson.module:jackson-module-kotlin")
    runtimeOnly("org.flywaydb:flyway-database-postgresql")
    runtimeOnly("org.postgresql:postgresql")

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
    systemProperty("krs.compose-file", composeFile.asFile.path)
}

tasks.test {
    useJUnitPlatform { excludeTags("rush-report", "crash-report") }
}

// Measures many runs and writes docs/results. Example: ./gradlew rushReport -Pruns=100
tasks.register<Test>("rushReport") {
    group = "verification"
    description = "Sends the same rush to both engines many times and saves the report."
    testClassesDirs =
        sourceSets.test
            .get()
            .output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform { includeTags("rush-report") }
    systemProperty("krs.runs", providers.gradleProperty("runs").getOrElse("100"))
    systemProperty("krs.repository", rootProject.projectDir.path)
    outputs.upToDateWhen { false }
    outputs.cacheIf { false }
    testLogging.showStandardStreams = true
}

// Kills the application and PostgreSQL during a rush. Example: ./gradlew crashReport -Pkills=20
tasks.register<Test>("crashReport") {
    group = "verification"
    description = "Kills the application and PostgreSQL during rushes and saves the report."
    testClassesDirs =
        sourceSets.test
            .get()
            .output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform { includeTags("crash-report") }
    dependsOn(tasks.bootJar)
    systemProperty(
        "krs.jar",
        layout.buildDirectory
            .file("libs/war-krs.jar")
            .get()
            .asFile.path,
    )
    systemProperty("krs.kills", providers.gradleProperty("kills").getOrElse("20"))
    systemProperty("krs.repository", rootProject.projectDir.path)
    outputs.upToDateWhen { false }
    outputs.cacheIf { false }
    testLogging.showStandardStreams = true
}

tasks.bootJar {
    archiveFileName = "war-krs.jar"
}
