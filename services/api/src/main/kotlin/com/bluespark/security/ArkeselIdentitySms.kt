package com.bluespark.security

import com.fasterxml.jackson.databind.ObjectMapper
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

/** Server-only Arkesel v2 sender. The identity provider creates and verifies codes.
 * Never persist or log a code, message body, recipient, API key or provider response.
 */
class ArkeselIdentitySms(private val apiKey:String,private val sender:String,private val json:ObjectMapper){
 private val http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build()
 init{require(apiKey.length>=12 && apiKey.none{it.isISOControl()} && sender.matches(Regex("[A-Za-z0-9 ]{1,11}"))){"Approved Arkesel sender and API key required"}}
 fun payload(phone:String,code:String,purpose:String):String{
  require(phone.matches(Regex("^\\+233[235][0-9]{8}$")) && code.matches(Regex("[0-9]{6}")) && purpose in setOf("activation","recovery")){"Invalid verification SMS"}
  val action=if(purpose=="activation")"activation" else "password reset"
  return json.writeValueAsString(mapOf("sender" to sender,"recipients" to listOf(phone),"message" to "Blue Spark $action code: $code. Do not share this code."))
 }
 fun send(phone:String,code:String,purpose:String):Boolean{
  val request=HttpRequest.newBuilder(URI.create("https://sms.arkesel.com/api/v2/sms/send"))
   .timeout(Duration.ofSeconds(10)).header("api-key",apiKey).header("Content-Type","application/json")
   .POST(HttpRequest.BodyPublishers.ofString(payload(phone,code,purpose))).build()
  return try{
   val response=http.send(request,HttpResponse.BodyHandlers.ofInputStream())
   response.body().use{body->
    val bytes=body.readNBytes(4097)
    response.statusCode() in 200..299&&bytes.size<=4096&&json.readTree(bytes).path("status").asText()=="success"
   }
  }catch(e:InterruptedException){Thread.currentThread().interrupt();false}catch(e:Exception){false}
 }
}
