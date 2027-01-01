package com.nexauren.admin

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class AdminApiException(
    message: String,
    val statusCode: Int? = null,
    val errorCode: String? = null
) : Exception(message)

class DiscoverAdminApi(private val baseUrl: String) {
    fun getRole(session: AdminSession): JSONObject = request("/admin/role", session)

    fun getOverview(session: AdminSession): JSONObject =
        request("/admin/overview", session).optJSONObject("overview") ?: JSONObject()

    fun getReviewQueue(session: AdminSession): JSONArray =
        request("/admin/review-queue?limit=40", session).optJSONArray("items") ?: JSONArray()

    fun getInbox(session: AdminSession): JSONObject =
        request("/admin/inbox?limit=30", session)

    fun markInboxRead(session: AdminSession, id: String) {
        require(id.matches(Regex("^[a-f0-9]{32}$"))) { "Identificador de aviso inválido." }
        request("/admin/inbox/$id/read", session, "POST", JSONObject())
    }

    fun getDiscoveries(session: AdminSession, status: String): JSONArray =
        request("/admin/discoveries?status=$status&limit=40", session).optJSONArray("items") ?: JSONArray()

    fun getCreators(session: AdminSession): JSONArray =
        request("/admin/creators", session).optJSONArray("creators") ?: JSONArray()

    fun getReports(session: AdminSession): JSONArray =
        request("/admin/reports?status=open", session).optJSONArray("reports") ?: JSONArray()

    fun getUsers(session: AdminSession): JSONArray =
        request("/admin/users", session).optJSONArray("users") ?: JSONArray()

    fun decideSubmission(session: AdminSession, id: String, type: String, action: String, message: String = "") {
        val decision = if (type == "edit") {
            when (action) {
                "approve" -> "approve_edit"
                "request_changes" -> "request_edit_changes"
                else -> "reject_edit"
            }
        } else action
        val body = JSONObject()
            .put("decision", decision)
            .put("submission_type", type)
        if (message.isNotBlank()) body.put("creator_message", message)
        request("/admin/discoveries/$id/decision", session, "POST", body)
    }

    fun publishDiscovery(session: AdminSession, id: String) {
        request(
            "/admin/discoveries/$id/decision",
            session,
            "POST",
            JSONObject().put("decision", "publish")
        )
    }

    fun setFeatured(session: AdminSession, id: String, isFeatured: Boolean, rank: Int = 1) {
        require(rank in 1..9999) { "A posição em destaque deve estar entre 1 e 9999." }
        request(
            "/admin/discoveries/$id/featured",
            session,
            "POST",
            JSONObject().put("is_featured", isFeatured).put("featured_rank", rank)
        )
    }

    fun verifyCreator(session: AdminSession, creatorId: String) {
        request(
            "/admin/creators/$creatorId/verification",
            session,
            "POST",
            JSONObject().put("status", "verified")
        )
    }

    fun resolveReport(session: AdminSession, reportId: String, status: String) {
        request(
            "/admin/reports/$reportId/decision",
            session,
            "POST",
            JSONObject()
                .put("status", status)
                .put("resolution_note", if (status == "resolved") "Resolvido no Nexauren Admin." else "Encerrado no Nexauren Admin.")
        )
    }

    fun updateUserStatus(session: AdminSession, userId: String, status: String) {
        request(
            "/admin/users/$userId/status",
            session,
            "POST",
            JSONObject().put("status", status)
        )
    }

    fun getAnalytics(s:AdminSession)=request("/admin/analytics",s).optJSONObject("analytics")?:JSONObject()
    fun getAudit(s:AdminSession)=request("/admin/audit",s).optJSONArray("items")?:JSONArray()
    fun getCategories(s:AdminSession)=request("/admin/categories",s).optJSONArray("categories")?:JSONArray()
    fun getMembers(s:AdminSession)=request("/admin/members",s).optJSONArray("members")?:JSONArray()
    fun getSettings(s:AdminSession)=request("/admin/settings",s).optJSONArray("settings")?:JSONArray()
    fun getPushOverview(s:AdminSession)=request("/admin/notifications",s)
    fun verifyPaypalProvider(s:AdminSession):JSONObject=request("/admin/payments/verify-provider",s,"POST",JSONObject())
    fun getRightsRequests(s:AdminSession):JSONArray {
        val all=request("/admin/rights-requests?status=all",s).optJSONArray("requests")?:JSONArray()
        val open=JSONArray()
        for(i in 0 until all.length()){
            val item=all.getJSONObject(i)
            if(item.optString("status") in listOf("received","reviewing","more_information"))open.put(item)
        }
        return open
    }
    fun createCategory(s:AdminSession,b:JSONObject){request("/admin/categories",s,"POST",b)}
    fun updateCategory(s:AdminSession,id:String,b:JSONObject){request("/admin/categories/$id",s,"PATCH",b)}
    fun setMemberRole(s:AdminSession,id:String,role:String){request("/admin/members/$id",s,"PUT",JSONObject().put("role",role))}
    fun deactivateMember(s:AdminSession,id:String){request("/admin/members/$id",s,"DELETE")}
    fun updateSetting(s:AdminSession,key:String,value:Any){request("/admin/settings/$key",s,"PUT",JSONObject().put("value",value))}
    fun sendNotification(s:AdminSession,title:String,body:String,url:String){request("/admin/notifications",s,"POST",JSONObject().put("title",title).put("body",body).put("target_url",url))}
    fun updateRightsRequest(s:AdminSession,id:String,status:String){request("/admin/rights-requests/$id/decision",s,"POST",JSONObject().put("status",status).put("resolution_note","Atualizado no Nexauren Admin."))}
    fun deleteDiscovery(s:AdminSession,id:String){request("/admin/discoveries/$id/permanent",s,"DELETE")}

    private fun request(
        path: String,
        session: AdminSession,
        method: String = "GET",
        body: JSONObject? = null
    ): JSONObject {
        val connection = URL(baseUrl.trimEnd('/') + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 12000
            connection.readTimeout = 18000
            connection.setRequestProperty("Accept", "application/json")
            connection.setRequestProperty("Authorization", "Bearer ${session.idToken}")
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }

            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText() }?.let(::JSONObject) ?: JSONObject()
            if (status !in 200..299) {
                val code = response.optString("error", "admin_api_error")
                val message = when (code) {
                    "admin_access_required", "owner_access_required" ->
                        "Esta conta não tem autorização de proprietário para abrir o Admin."
                    "authentication_required", "verified_email_required", "invalid_token" ->
                        "A sessão expirou. Inicia sessão novamente."
                    "permission_denied" -> "Esta conta não tem permissão para executar esta operação."
                    "database_unavailable" -> "A base de dados está temporariamente indisponível."
                    else -> code.replace('_', ' ').lowercase().replaceFirstChar { it.uppercase() }
                }
                throw AdminApiException(message, status, code)
            }
            return response
        } finally {
            connection.disconnect()
        }
    }
}
