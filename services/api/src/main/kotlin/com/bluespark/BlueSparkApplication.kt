package com.bluespark

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
import org.springframework.boot.runApplication

@SpringBootApplication(exclude=[DataSourceAutoConfiguration::class])
class BlueSparkApplication

fun main(args: Array<String>) { runApplication<BlueSparkApplication>(*args) }
