FROM eclipse-temurin:25.0.5.1_2-jdk-noble@sha256:4b8048a40721206a8880e8cd3a6a699fb3d94be4afb5c8ff587bbd8b303149a1 AS build
WORKDIR /src
COPY gradlew settings.gradle.kts gradle.properties ./
COPY gradle ./gradle
COPY app/build.gradle.kts ./app/
RUN ./gradlew --no-daemon :app:dependencies --configuration runtimeClasspath > /dev/null
COPY app/src/main ./app/src/main
RUN ./gradlew --no-daemon :app:bootJar

FROM eclipse-temurin:25.0.5.1_2-jre-noble@sha256:e1f573688f5faf6da5726c0edc3a52bfd8b160f512532ba3aa5a37a79d5c9ffb
RUN useradd --system --no-create-home krs
COPY --from=build /src/app/build/libs/war-krs.jar /app.jar
USER krs
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app.jar"]
