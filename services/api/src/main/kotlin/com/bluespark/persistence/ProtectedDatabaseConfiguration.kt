package com.bluespark.persistence

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.env.Environment
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import javax.sql.DataSource

/**
 * Explicit opt-in. Database credentials MUST come from Railway secret variables.
 * No production connection will be created in the default development preview.
 * Use a non-owner NO-BYPASSRLS DB account with SELECT-only grants.
 */
@Configuration
@ConditionalOnProperty(prefix="blue-spark.operations",name=["enabled"],havingValue="true")
class ProtectedDatabaseConfiguration(private val env:Environment){
 @Bean(destroyMethod="close")
 fun protectedDataSource():HikariDataSource{
  val url=env.getProperty("BLUE_SPARK_JDBC_URL")?.trim().orEmpty()
  val user=env.getProperty("BLUE_SPARK_JDBC_USER")?.trim().orEmpty()
  val password=env.getProperty("BLUE_SPARK_JDBC_PASSWORD")?.trim().orEmpty()
  require(url.startsWith("jdbc:postgresql://") && !url.contains("localhost") &&
   !url.contains("127.0.0.1") && user.isNotBlank() && password.length>=12){
    "A dedicated non-owner PostgreSQL runtime connection is required"
  }
  val config=HikariConfig()
  config.jdbcUrl=url
  config.username=user
  config.password=password
  // Database login must be granted membership in this restricted, non-owner role.
  config.connectionInitSql="SET ROLE blue_spark_app"
  config.maximumPoolSize=5
  config.minimumIdle=0
  config.connectionTimeout=10000
  config.leakDetectionThreshold=20000
  return HikariDataSource(config)
 }
 @Bean fun protectedJdbcTemplate(source:DataSource)=JdbcTemplate(source)
 @Bean fun protectedTransactions(source:DataSource)=TransactionTemplate(DataSourceTransactionManager(source))
}
