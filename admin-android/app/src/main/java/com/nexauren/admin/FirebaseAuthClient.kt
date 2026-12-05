package com.nexauren.admin

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

data class AdminSession(
    val idToken: String,
    val refreshToken: String,
    val email: String,
    val expiresAtMillis: Long
)

class FirebaseAuthClient(private val apiKey: String) {
    fun signInWithGoogle(googleIdToken: String): AdminSession {
        require(apiKey.isNotBlank()) { "A chave Web do Firebase não foi configurada no processo de compilação." }
        require(googleIdToken.isNotBlank()) { "O Google não devolveu um token de autenticação." }
        val postBody = "id_token=" + URLEncoder.encode(googleIdToken, Charsets.UTF_8.name()) + "&providerId=google.com"
        val result = postJson("https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=$apiKey",
            JSONObject().put("postBody", postBody).put("requestUri", "https://discover.nexaurenstory.com")
                .put("returnSecureToken", true).put("returnIdpCredential", true))
        val idToken = result.getString("idToken")
        if (!isEmailVerified(idToken)) throw IllegalStateException("A conta Google não está verificada.")
        return AdminSession(idToken, result.getString("refreshToken"), result.optString("email", ""),
            System.currentTimeMillis() + (result.optString("expiresIn", "3600").toLongOrNull() ?: 3600L) * 1000L)
    }

    fun refresh(refreshToken: String, email: String): AdminSession {
        require(apiKey.isNotBlank()) {
            "A chave Web do Firebase não foi configurada no processo de compilação."
        }
        val body = "grant_type=refresh_token&refresh_token=" +
            URLEncoder.encode(refreshToken, Charsets.UTF_8.name())
        val connection = URL("https://securetoken.googleapis.com/v1/token?key=$apiKey")
            .openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 12000
            connection.readTimeout = 15000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
            connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }

            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val json = stream?.bufferedReader()?.use { it.readText() }?.let(::JSONObject) ?: JSONObject()
            if (status !in 200..299) {
                val message = json.optJSONObject("error")?.optString("message")
                throw IllegalStateException(message ?: "A sessão expirou. Inicia sessão novamente.")
            }
            return AdminSession(
                idToken = json.getString("id_token"),
                refreshToken = json.getString("refresh_token"),
                email = email,
                expiresAtMillis = System.currentTimeMillis() +
                    (json.optString("expires_in", "3600").toLongOrNull() ?: 3600L) * 1000L
            )
        } finally {
            connection.disconnect()
        }
    }


    private fun isEmailVerified(idToken: String): Boolean {
        val result = postJson(
            "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=$apiKey",
            JSONObject().put("idToken", idToken)
        )
        val users = result.optJSONArray("users") ?: return false
        return users.optJSONObject(0)?.optBoolean("emailVerified", false) == true
    }

    private fun postJson(endpoint: String, payload: JSONObject): JSONObject {
        val connection = URL(endpoint).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 12000
            connection.readTimeout = 15000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }

            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val result = stream?.bufferedReader()?.use { it.readText() }?.let(::JSONObject) ?: JSONObject()
            if (status !in 200..299) {
                val message = result.optJSONObject("error")?.optString("message")
                throw IllegalStateException(authMessage(message ?: "Não foi possível iniciar sessão."))
            }
            return result
        } finally {
            connection.disconnect()
        }
    }

    private fun authMessage(code: String): String = when (code) {
        "EMAIL_NOT_FOUND", "INVALID_PASSWORD", "INVALID_LOGIN_CREDENTIALS" ->
            "Email ou palavra-passe incorretos."
        "USER_DISABLED" -> "Esta conta está desativada."
        "TOO_MANY_ATTEMPTS_TRY_LATER" -> "Demasiadas tentativas. Tenta novamente mais tarde."
        "OPERATION_NOT_ALLOWED" -> "O início de sessão por email e palavra-passe não está ativado no Firebase."
        else -> code.replace('_', ' ').lowercase().replaceFirstChar { it.uppercase() }
    }
}
