FROM gradle:8.14-jdk21 AS build
WORKDIR /app
COPY . .
RUN gradle --no-daemon clean bootJar
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/build/libs/*.jar /app/api.jar
ENV PORT=8080
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/api.jar"]
