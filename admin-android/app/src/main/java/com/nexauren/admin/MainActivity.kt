package com.nexauren.admin

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.*
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private lateinit var auth: FirebaseAuthClient
    private lateinit var api: DiscoverAdminApi
    private lateinit var tokenStore: SecureTokenStore
    private var session: AdminSession? = null
    private var selectedTab = "overview"
    private var adminRole = "owner"
    private lateinit var root: LinearLayout
    private lateinit var contentHost: LinearLayout
    private val seenAdminInboxIds = linkedSetOf<String>()
    private var inboxBaselineLoaded = false
    private var inboxPollFailureShown = false

    private val inboxRefreshRunnable = object : Runnable {
        override fun run() {
            if (session != null) {
                io.execute {
                    try {
                        val fresh = freshSession()
                        val inbox = api.getInbox(fresh)
                        val items = inbox.optJSONArray("items") ?: JSONArray()
                        val ids = (0 until items.length()).mapNotNull { index ->
                            items.optJSONObject(index)?.optString("id")?.takeIf { it.isNotBlank() }
                        }
                        main.post {
                            inboxPollFailureShown = false
                            session = fresh
                            tokenStore.save(fresh.refreshToken, fresh.email)
                            val newCount = if (inboxBaselineLoaded) ids.count { it !in seenAdminInboxIds } else 0
                            seenAdminInboxIds.clear()
                            seenAdminInboxIds.addAll(ids)
                            inboxBaselineLoaded = true
                            if (newCount > 0) {
                                toast(if (newCount == 1) "Nova submissão recebida para revisão." else "$newCount novas submissões recebidas para revisão.")
                                when (selectedTab) {
                                    "inbox" -> renderTabData("inbox", inbox)
                                    "overview", "review" -> loadCurrentTab()
                                }
                            }
                        }
                    } catch (_: Exception) {
                        main.post {
                            if (!inboxPollFailureShown && session != null) {
                                inboxPollFailureShown = true
                                toast("Não foi possível atualizar a caixa de entrada. Verifica a ligação ou tenta atualizar manualmente.")
                            }
                        }
                    }
                }
            }
            if (!isFinishing) main.postDelayed(this, ADMIN_INBOX_REFRESH_MS)
        }
    }

    private val tabs = listOf(
        "overview" to "Visão geral",
        "inbox" to "Caixa de entrada",
        "review" to "Revisão",
        "publications" to "Publicações",
        "creators" to "Criadores",
        "reports" to "Denúncias",
        "users" to "Utilizadores",
        "analytics" to "Indicadores", "audit" to "Auditoria", "catalog" to "Catálogo",
        "categories" to "Categorias", "rights" to "Direitos", "roles" to "Equipa",
        "settings" to "Definições", "push" to "Notificações", "payments" to "Pagamentos"
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = BG
        window.navigationBarColor = BG
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        auth = FirebaseAuthClient(BuildConfig.FIREBASE_API_KEY)
        api = DiscoverAdminApi(BuildConfig.ADMIN_API_BASE_URL)
        tokenStore = SecureTokenStore(this)
        showSplash()
        restoreSession()
    }

    override fun onStart() {
        super.onStart()
        main.removeCallbacks(inboxRefreshRunnable)
        main.postDelayed(inboxRefreshRunnable, ADMIN_INBOX_REFRESH_MS)
    }

    override fun onStop() {
        main.removeCallbacks(inboxRefreshRunnable)
        super.onStop()
    }

    private fun restoreSession() {
        val refresh = tokenStore.readRefreshToken()
        if (refresh.isNullOrBlank()) {
            showLogin()
            return
        }
        io.execute {
            try {
                val restored = auth.refresh(refresh, tokenStore.readEmail())
                verifyAdmin(restored)
                tokenStore.save(restored.refreshToken, restored.email)
                main.post { session = restored; showDashboard(); loadCurrentTab() }
            } catch (error: Exception) {
                tokenStore.clear()
                main.post { showLogin(error.message) }
            }
        }
    }

    private fun verifyAdmin(value: AdminSession) {
        val role = api.getRole(value).optString("role")
        if (role !in setOf("owner","administrator","editor","moderator","analyst"))
            throw SecurityException("Esta conta Google não tem uma função administrativa ativa.")
        adminRole = role
    }

    private fun showSplash() {
        root = column(BG).apply { gravity = Gravity.CENTER; setPadding(dp(26), dp(28), dp(26), dp(28)) }
        root.addView(brand(72), centered(72))
        root.addView(txt("NEXAUREN", 11, CYAN, true).apply { gravity = Gravity.CENTER; letterSpacing = .2f }, match())
        root.addView(txt("ADMIN", 27, WHITE, true).apply { gravity = Gravity.CENTER; setPadding(0, dp(5), 0, dp(18)) }, match())
        root.addView(ProgressBar(this).apply { indeterminateTintList = android.content.res.ColorStateList.valueOf(CYAN) }, centered(30))
        root.addView(txt("A validar a sessão segura…", 12, MUTED, false).apply { gravity = Gravity.CENTER; setPadding(0, dp(14), 0, 0) }, match())
        setContentView(root)
    }

    private fun showLogin(message: String? = null) {
        session = null
        root = column(BG)
        val scroll = ScrollView(this).apply { isFillViewport = true }
        val page = column(BG).apply { setPadding(dp(24), dp(42), dp(24), dp(32)) }
        page.addView(brand(62), centered(62))
        page.addView(txt("NEXAUREN  /  OPERATIONS", 10, CYAN, true).apply {
            gravity = Gravity.CENTER; letterSpacing = .13f; setPadding(0, dp(18), 0, dp(9))
        }, match())
        page.addView(txt("Admin Console", 29, WHITE, true).apply {
            gravity = Gravity.CENTER; setPadding(0, 0, 0, dp(7))
        }, match())
        page.addView(txt("Gestão central da plataforma Nexauren Discover.", 13, MUTED, false).apply {
            gravity = Gravity.CENTER; setPadding(dp(8), 0, dp(8), dp(27))
        }, match())

        val panel = column(SURFACE).apply {
            background = rounded(SURFACE, 22); setPadding(dp(19), dp(20), dp(19), dp(19))
        }
        panel.addView(txt("Acesso administrativo", 17, WHITE, true), match())
        panel.addView(txt(
            "Inicia sessão com a conta autorizada. Este aplicativo não permite criar contas nem atribuir privilégios.",
            11, MUTED, false
        ).apply { setPadding(0, dp(6), 0, dp(18)) }, match())

        val errorText = txt(message.orEmpty(), 11, RED, false).apply {
            visibility = if (message.isNullOrBlank()) View.GONE else View.VISIBLE
            setPadding(0, dp(12), 0, dp(2))
        }
        panel.addView(errorText, match())
        val google = button("Continuar com Google", true)
        panel.addView(google, full().apply { topMargin = dp(18) })
        google.setOnClickListener {
            if (BuildConfig.GOOGLE_WEB_CLIENT_ID.isBlank()) {
                errorText.text = "Falta configurar GOOGLE_WEB_CLIENT_ID no GitHub Actions."
                errorText.visibility = View.VISIBLE
            } else {
                google.isEnabled = false; google.text = "A abrir o Google…"
                try {
                    val options = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                        .requestIdToken(BuildConfig.GOOGLE_WEB_CLIENT_ID).requestEmail().build()
                    startActivityForResult(GoogleSignIn.getClient(this, options).signInIntent, GOOGLE_SIGN_IN_REQUEST)
                } catch (error: Exception) {
                    google.isEnabled = true; google.text = "Continuar com Google"
                    errorText.text = error.message ?: "Não foi possível abrir o Google."
                    errorText.visibility = View.VISIBLE
                }
            }
        }

        page.addView(panel, full())
        page.addView(txt("PROTEÇÃO", 9, CYAN, true).apply {
            gravity = Gravity.CENTER; letterSpacing = .18f; setPadding(0, dp(23), 0, dp(5))
        }, match())
        page.addView(txt(
            "As permissões são verificadas no Cloudflare Worker e no D1. A interface Android não concede acesso administrativo.",
            10, MUTED, false
        ).apply { gravity = Gravity.CENTER; setPadding(dp(12), 0, dp(12), 0) }, match())
        scroll.addView(page)
        root.addView(scroll, LinearLayout.LayoutParams(MATCH, 0, 1f))
        setContentView(root)
    }

    @Deprecated("Google Sign-In activity result API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: android.content.Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != GOOGLE_SIGN_IN_REQUEST) return
        try {
            val account = GoogleSignIn.getSignedInAccountFromIntent(data).getResult(ApiException::class.java)
            val googleToken = account.idToken ?: throw IllegalStateException("O Google não devolveu um token.")
            io.execute {
                try {
                    val signedIn = auth.signInWithGoogle(googleToken)
                    verifyAdmin(signedIn)
                    tokenStore.save(signedIn.refreshToken, signedIn.email)
                    main.post { session = signedIn; showDashboard(); loadCurrentTab() }
                } catch (error: Exception) { main.post { showLogin(error.message ?: "Esta conta Google não tem acesso ao Admin.") } }
            }
        } catch (error: Exception) {
            showLogin(if (error is ApiException) "O início de sessão Google falhou (" + error.statusCode + ")." else error.message ?: "Não foi possível iniciar sessão.")
        }
    }

    private fun showDashboard() {
        root = column(BG)
        val header = column(SURFACE).apply {
            background = rounded(SURFACE, 0, 0, 20, 20)
            setPadding(dp(17), dp(15), dp(17), dp(14))
        }
        val top = row().apply { gravity = Gravity.CENTER_VERTICAL }
        top.addView(brand(42), LinearLayout.LayoutParams(dp(42), dp(42)))
        val brandText = column(Color.TRANSPARENT).apply {
            setPadding(dp(10), 0, 0, 0)
            addView(txt("NEXAUREN", 9, CYAN, true), match())
            addView(txt("ADMIN", 19, WHITE, true), match())
        }
        top.addView(brandText, LinearLayout.LayoutParams(0, WRAP, 1f))
        top.addView(button("Sair", false).apply {
            minHeight = dp(36); setOnClickListener { signOut() }
        }, wrap())
        header.addView(top, full())
        header.addView(txt("Painel seguro  •  "+adminRole.uppercase(), 10, MUTED, false).apply {
            setPadding(dp(52), dp(3), 0, 0)
        }, match())
        root.addView(header, full())

        val navScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            setPadding(dp(12), dp(10), dp(12), dp(8))
        }
        val nav = row().apply { gravity = Gravity.CENTER_VERTICAL }
        val visibleTabs = when(adminRole) {
            "owner" -> tabs
            "administrator" -> tabs.filter { it.first != "roles" }
            "editor" -> tabs.filter { it.first in setOf("overview","inbox","review","publications","catalog","categories","analytics","audit") }
            "moderator" -> tabs.filter { it.first in setOf("overview","inbox","review","publications","reports","rights","analytics","audit") }
            "analyst" -> tabs.filter { it.first in setOf("overview","analytics","audit") }
            else -> listOf("overview" to "Visão geral")
        }
        visibleTabs.forEach { (key, title) ->
            val chip = txt(title, 11, if (key == selectedTab) WHITE else MUTED, true).apply {
                gravity = Gravity.CENTER
                setPadding(dp(13), dp(10), dp(13), dp(10))
                background = rounded(if (key == selectedTab) VIOLET else SURFACE, 18)
                setOnClickListener {
                    if (selectedTab != key) {
                        selectedTab = key
                        showDashboard()
                        loadCurrentTab()
                    }
                }
            }
            nav.addView(chip, wrap().apply { rightMargin = dp(7) })
        }
        navScroll.addView(nav)
        root.addView(navScroll, full())

        val scroll = ScrollView(this).apply {
            clipToPadding = false
            setPadding(dp(15), dp(3), dp(15), dp(22))
        }
        contentHost = column(Color.TRANSPARENT)
        scroll.addView(contentHost, full())
        root.addView(scroll, LinearLayout.LayoutParams(MATCH, 0, 1f))
        root.addView(txt("NEXAUREN ADMIN  •  ACESSO VALIDADO NO SERVIDOR", 8, MUTED, true).apply {
            gravity = Gravity.CENTER; letterSpacing = .08f; setPadding(dp(8), dp(8), dp(8), dp(9))
        }, full())
        setContentView(root)
    }

    private fun freshSession(): AdminSession {
        val current = session ?: throw SecurityException("Sessão não disponível.")
        if (current.expiresAtMillis > System.currentTimeMillis() + 90000L) return current
        val updated = auth.refresh(current.refreshToken, current.email)
        verifyAdmin(updated)
        return updated
    }

    private fun loadCurrentTab() {
        val tab = selectedTab
        renderLoading()
        io.execute {
            try {
                val fresh = freshSession()
                val data: Any = when (tab) {
                    "overview" -> OverviewData(api.getOverview(fresh), api.getReviewQueue(fresh), api.getInbox(fresh))
                    "inbox" -> api.getInbox(fresh)
                    "review" -> api.getReviewQueue(fresh)
                    "publications" -> PublicationData(api.getDiscoveries(fresh, "approved"), api.getDiscoveries(fresh, "published"))
                    "creators" -> api.getCreators(fresh)
                    "reports" -> api.getReports(fresh)
                    "users" -> api.getUsers(fresh)
                    "analytics" -> api.getAnalytics(fresh)
                    "audit" -> api.getAudit(fresh)
                    "catalog" -> api.getDiscoveries(fresh, "all")
                    "categories" -> api.getCategories(fresh)
                    "rights" -> api.getRightsRequests(fresh)
                    "roles" -> api.getMembers(fresh)
                    "settings" -> api.getSettings(fresh)
                    "push" -> api.getPushOverview(fresh)
                    "payments" -> JSONObject()
                    else -> JSONObject()
                }
                main.post {
                    session = fresh
                    tokenStore.save(fresh.refreshToken, fresh.email)
                    renderTabData(tab, data)
                }
            } catch (e: Exception) {
                main.post { renderError(e) }
            }
        }
    }

    private fun renderLoading() {
        contentHost.removeAllViews()
        val box = column(SURFACE).apply {
            gravity = Gravity.CENTER; background = rounded(SURFACE, 18)
            setPadding(dp(22), dp(32), dp(22), dp(32))
        }
        box.addView(ProgressBar(this).apply {
            indeterminateTintList = android.content.res.ColorStateList.valueOf(CYAN)
        }, centered(32))
        box.addView(txt("A carregar dados protegidos…", 12, MUTED, false).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(13), 0, 0)
        }, match())
        contentHost.addView(box, full())
    }

    private fun renderError(error: Exception) {
        contentHost.removeAllViews()
        val box = column(SURFACE).apply {
            background = rounded(SURFACE, 18); setPadding(dp(18), dp(20), dp(18), dp(18))
        }
        box.addView(txt("Não foi possível abrir esta área", 16, WHITE, true), match())
        box.addView(txt(error.message ?: "Erro inesperado.", 11, MUTED, false).apply {
            setPadding(0, dp(8), 0, dp(16))
        }, match())
        box.addView(button("Tentar novamente", true).apply { setOnClickListener { loadCurrentTab() } }, full())
        contentHost.addView(box, full())
        if (error is AdminApiException &&
            (error.errorCode == "authentication_required" || error.errorCode == "invalid_token" ||
             error.errorCode == "verified_email_required")) {
            tokenStore.clear()
            session = null
            showLogin(error.message)
        }
    }

    private fun renderTabData(tab: String, data: Any) {
        contentHost.removeAllViews()
        when (tab) {
            "overview" -> {
                val overviewData = data as OverviewData
                rememberInbox(overviewData.inbox)
                renderOverview(overviewData)
            }
            "inbox" -> {
                val inbox = data as JSONObject
                rememberInbox(inbox)
                renderInbox(inbox)
            }
            "review" -> renderReviewQueue(data as JSONArray)
            "publications" -> renderPublications(data as PublicationData)
            "creators" -> renderCreators(data as JSONArray)
            "reports" -> renderReports(data as JSONArray)
            "users" -> renderUsers(data as JSONArray)
            "analytics" -> renderAnalytics(data as JSONObject)
            "audit" -> renderSimpleList("Auditoria", data as JSONArray, "action", "actor_email", "created_at")
            "catalog" -> renderCatalog(data as JSONArray)
            "categories" -> renderCategories(data as JSONArray)
            "rights" -> renderRights(data as JSONArray)
            "roles" -> renderRoles(data as JSONArray)
            "settings" -> renderSettings(data as JSONArray)
            "push" -> renderPush(data as JSONObject)
            "payments" -> renderPayments()
        }
    }

    private fun renderOverview(data: OverviewData) {
        contentHost.addView(section("Resumo da plataforma", "Indicadores atuais do Discover."), full())
        val grid = column(Color.TRANSPARENT)
        val first = row()
        first.addView(metric("Por rever", data.overview.optLong("pendingReview"), CYAN), LinearLayout.LayoutParams(0, WRAP, 1f).apply { rightMargin = dp(6) })
        first.addView(metric("Publicados", data.overview.optLong("publishedDiscoveries"), GREEN), LinearLayout.LayoutParams(0, WRAP, 1f).apply { leftMargin = dp(6) })
        val second = row().apply { setPadding(0, dp(10), 0, 0) }
        second.addView(metric("Criadores", data.overview.optLong("creators"), VIOLET), LinearLayout.LayoutParams(0, WRAP, 1f).apply { rightMargin = dp(6) })
        second.addView(metric("Denúncias", data.overview.optLong("openReports"), RED), LinearLayout.LayoutParams(0, WRAP, 1f).apply { leftMargin = dp(6) })
        grid.addView(first, full()); grid.addView(second, full())
        contentHost.addView(grid, full())
        renderInboxPreview(data.inbox)
        contentHost.addView(section("Submissões recentes", "Projetos à espera de revisão."), full())
        if (data.queue.length() == 0) {
            contentHost.addView(empty("Tudo em dia", "Não existem submissões pendentes."), full())
        } else {
            for (i in 0 until minOf(data.queue.length(), 5)) {
                contentHost.addView(reviewCard(data.queue.getJSONObject(i), true), full())
            }
            contentHost.addView(button("Abrir fila de revisão", false).apply {
                setOnClickListener { selectedTab = "review"; showDashboard(); loadCurrentTab() }
            }, full().apply { topMargin = dp(8) })
        }
    }

    private fun rememberInbox(data: JSONObject) {
        val items = data.optJSONArray("items") ?: JSONArray()
        seenAdminInboxIds.clear()
        for (index in 0 until items.length()) {
            val id = items.optJSONObject(index)?.optString("id").orEmpty()
            if (id.isNotBlank()) seenAdminInboxIds.add(id)
        }
        inboxBaselineLoaded = true
    }

    private fun renderInboxPreview(data: JSONObject) {
        val items = data.optJSONArray("items") ?: JSONArray()
        val unread = data.optInt("unread_count")
        contentHost.addView(section("Caixa de entrada", "$unread avisos por ler · novas submissões e alterações."), full())
        if (items.length() == 0) {
            contentHost.addView(empty("Sem avisos novos", "Quando um criador enviar uma descoberta, o aviso aparecerá aqui."), full())
        } else {
            for (index in 0 until minOf(items.length(), 3)) {
                val item = items.optJSONObject(index) ?: continue
                val card = itemCard(item.optString("title"), item.optString("body"))
                contentHost.addView(card, full())
            }
        }
        contentHost.addView(button("Abrir caixa de entrada", false).apply {
            setOnClickListener { selectedTab = "inbox"; showDashboard(); loadCurrentTab() }
        }, full().apply { topMargin = dp(8) })
    }

    private fun renderInbox(data: JSONObject) {
        val items = data.optJSONArray("items") ?: JSONArray()
        val unread = data.optInt("unread_count")
        val pending = data.optInt("pending_review_count")
        contentHost.addView(
            section(
                "Caixa de entrada",
                "$unread avisos por ler · $pending submissões à espera de avaliação. Atualização automática a cada 15 segundos."
            ),
            full()
        )
        contentHost.addView(
            button("Atualizar agora", false).apply {
                setOnClickListener { loadCurrentTab() }
            },
            full()
        )
        if (pending > 0) {
            contentHost.addView(
                empty(
                    "$pending submissões por avaliar",
                    "A fila de revisão mostra as novas descobertas e alterações pendentes, mesmo quando um aviso não chegou à caixa de entrada."
                ),
                full().apply { topMargin = dp(8) }
            )
            contentHost.addView(
                button("Abrir fila de revisão", true).apply {
                    setOnClickListener {
                        selectedTab = "review"
                        showDashboard()
                        loadCurrentTab()
                    }
                },
                full().apply { topMargin = dp(8) }
            )
        }
        if (items.length() == 0) {
            if (pending == 0) {
                contentHost.addView(
                    empty("Caixa de entrada vazia", "As submissões e alterações para revisão aparecerão aqui."),
                    full().apply { topMargin = dp(8) }
                )
            }
            return
        }
        for (index in 0 until items.length()) {
            val item = items.optJSONObject(index) ?: continue
            val panel = column(SURFACE).apply {
                background = rounded(SURFACE, 16)
                setPadding(dp(14), dp(13), dp(14), dp(13))
            }
            val isRead = !item.isNull("read_at") && item.optString("read_at").isNotBlank()
            panel.addView(txt(if (isRead) "AVISO LIDO" else "NOVO AVISO", 8, if (isRead) MUTED else CYAN, true), full())
            panel.addView(txt(item.optString("title", "Nova atividade"), 14, WHITE, true).apply {
                setPadding(0, dp(5), 0, dp(4))
            }, full())
            panel.addView(txt(item.optString("body"), 11, BODY, false), full())
            panel.addView(txt(item.optString("created_at"), 9, MUTED, false).apply {
                setPadding(0, dp(7), 0, dp(7))
            }, full())
            val actions = row().apply { gravity = Gravity.CENTER_VERTICAL }
            actions.addView(button("Abrir revisão", true).apply {
                textSize = 10f
                setOnClickListener { selectedTab = "review"; showDashboard(); loadCurrentTab() }
            }, LinearLayout.LayoutParams(0, dp(39), 1f).apply { rightMargin = dp(5) })
            if (!isRead) {
                actions.addView(button("Marcar lido", false).apply {
                    textSize = 10f
                    setOnClickListener {
                        perform("A atualizar a caixa de entrada…") { fresh ->
                            api.markInboxRead(fresh, item.optString("id"))
                        }
                    }
                }, LinearLayout.LayoutParams(0, dp(39), 1f).apply { leftMargin = dp(5) })
            }
            panel.addView(actions, full().apply { topMargin = dp(8) })
            contentHost.addView(panel, full())
            contentHost.addView(View(this), LinearLayout.LayoutParams(1, dp(9)))
        }
    }

    private fun renderReviewQueue(items: JSONArray) {
        contentHost.addView(section("Fila de revisão", "${items.length()} submissões pendentes."), full())
        if (items.length() == 0) {
            contentHost.addView(empty("Fila vazia", "Novos projetos submetidos pelos criadores aparecerão aqui."), full())
            return
        }
        for (i in 0 until items.length()) {
            contentHost.addView(reviewCard(items.getJSONObject(i), false), full())
            contentHost.addView(View(this), LinearLayout.LayoutParams(1, dp(9)))
        }
    }

    private fun reviewCard(item: JSONObject, compact: Boolean): View {
        val panel = column(SURFACE).apply {
            background = rounded(SURFACE, 16)
            setPadding(dp(14), dp(13), dp(14), dp(13))
        }
        val type = if (item.optString("submission_type") == "edit") "ALTERAÇÃO" else "NOVO PROJETO"
        panel.addView(txt(type, 8, CYAN, true).apply { letterSpacing = .12f }, match())
        panel.addView(txt(item.optString("title", "Projeto sem título"), 14, WHITE, true).apply {
            setPadding(0, dp(5), 0, dp(4))
        }, match())
        val creator = item.optString("creator_name", "Criador")
        val handle = item.optString("creator_handle")
        panel.addView(txt("$creator  •  @$handle", 10, MUTED, false), match())
        val description = item.optString("short_description").ifBlank { item.optString("tagline") }
        if (description.isNotBlank()) panel.addView(txt(description, 10, BODY, false).apply {
            maxLines = if (compact) 2 else 3; setPadding(0, dp(7), 0, dp(7))
        }, match())
        if (!compact) {
            val actions = row().apply { gravity = Gravity.CENTER_VERTICAL }
            val approve = button("Aprovar", true).apply { textSize = 10f }
            approve.setOnClickListener { decide(item, "approve") }
            if (adminRole == "editor") {
                actions.addView(approve, LinearLayout.LayoutParams(0, dp(40), 1f))
            } else {
                val changes = button("Pedir ajuste", false).apply { textSize = 10f }
                val reject = txt("Rejeitar", 9, RED, true).apply {
                    gravity = Gravity.CENTER; background = rounded(SURFACE_2, 11)
                    setPadding(dp(5), 0, dp(5), 0)
                }
                changes.setOnClickListener { messageDialog(item, "request_changes") }
                reject.setOnClickListener { messageDialog(item, "reject") }
                actions.addView(approve, LinearLayout.LayoutParams(0, dp(40), 1f).apply { rightMargin = dp(4) })
                actions.addView(changes, LinearLayout.LayoutParams(0, dp(40), 1f).apply { leftMargin = dp(4); rightMargin = dp(4) })
                actions.addView(reject, LinearLayout.LayoutParams(0, dp(40), 1f).apply { leftMargin = dp(4) })
            }
            panel.addView(actions, full().apply { topMargin = dp(8) })
        }
        return panel
    }

    private fun messageDialog(item: JSONObject, action: String) {
        val editor = EditText(this).apply {
            hint = "Mensagem obrigatória para o criador"
            setTextColor(WHITE); setHintTextColor(MUTED)
            textSize = 14f; minLines = 3; gravity = Gravity.TOP
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = rounded(SURFACE_2, 12)
        }
        AlertDialog.Builder(this)
            .setTitle(if (action == "reject") "Rejeitar submissão" else "Pedir alterações")
            .setMessage("A mensagem será enviada ao criador.")
            .setView(editor)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Continuar") { _, _ ->
                val message = editor.text.toString().trim()
                if (message.length < 8) toast("Escreve uma mensagem com pelo menos 8 caracteres.")
                else decide(item, action, message)
            }
            .show()
    }

    private fun decide(item: JSONObject, action: String, message: String = "") {
        perform("A guardar decisão…") { fresh ->
            api.decideSubmission(fresh, item.optString("id"), item.optString("submission_type", "new"), action, message)
        }
    }

    private fun renderPublications(data: PublicationData) {
        contentHost.addView(section("Aprovados para publicar", "Aprovações que ainda não estão visíveis no Discover."), full())
        if (data.approved.length() == 0) contentHost.addView(empty("Nada para publicar", "Os projetos aprovados aparecerão aqui."), full())
        for (i in 0 until data.approved.length()) {
            val item = data.approved.getJSONObject(i)
            val panel = itemCard(item.optString("title"), "@${item.optString("creator_handle")}  •  Aprovado")
            panel.addView(button("Publicar no Discover", true).apply {
                setOnClickListener { perform("A publicar…") { fresh -> api.publishDiscovery(fresh, item.optString("id")) } }
            }, full().apply { topMargin = dp(10) })
            contentHost.addView(panel, full())
            contentHost.addView(View(this), LinearLayout.LayoutParams(1, dp(8)))
        }
        contentHost.addView(section("Já publicados", "Projetos que estão visíveis no Discover."), full())
        if (data.published.length() == 0) contentHost.addView(empty("Ainda sem publicações", "Os projetos publicados serão apresentados aqui."), full())
        for (i in 0 until minOf(data.published.length(), 20)) {
            val item = data.published.getJSONObject(i)
            val isFeatured = item.optInt("is_featured") == 1
            val storedRank = item.optInt("featured_rank", 100).let { if (it in 1..9999) it else 1 }
            val subtitle = "@" + item.optString("creator_handle") + "  •  Publicado" +
                (if (isFeatured) "  •  ★ Destaque #" + storedRank else "")
            val panel = itemCard(item.optString("title"), subtitle)
            if (adminRole in setOf("owner", "administrator", "editor")) {
                panel.addView(button(if (isFeatured) "Editar posição" else "Colocar em destaque", true).apply {
                    setOnClickListener { featuredDialog(item) }
                }, full().apply { topMargin = dp(10) })
                if (isFeatured) {
                    panel.addView(button("Remover destaque", false).apply {
                        setOnClickListener {
                            perform("A remover destaque…") { fresh ->
                                api.setFeatured(fresh, item.optString("id"), false, 1)
                            }
                        }
                    }, full().apply { topMargin = dp(7) })
                }
            }
            contentHost.addView(panel, full())
            contentHost.addView(View(this), LinearLayout.LayoutParams(1, dp(8)))
        }
    }

    private fun featuredDialog(item: JSONObject) {
        val isFeatured = item.optInt("is_featured") == 1
        val currentRank = item.optInt("featured_rank", 1).let { if (it in 1..9999) it else 1 }
        val rankInput = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_NUMBER
            setSingleLine(true)
            setText(currentRank.toString())
            hint = "Posição: 1 = primeiro lugar"
            setTextColor(WHITE)
            setHintTextColor(MUTED)
        }
        val dialog = AlertDialog.Builder(this@MainActivity)
            .setTitle(if (isFeatured) "Posição do destaque" else "Colocar em destaque")
            .setView(rankInput)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton(if (isFeatured) "Guardar posição" else "Destacar") { _, _ ->
                val rank = rankInput.text.toString().toIntOrNull()
                if (rank == null || rank !in 1..9999) {
                    Toast.makeText(this@MainActivity, "Usa uma posição entre 1 e 9999.", Toast.LENGTH_SHORT).show()
                } else {
                    perform("A actualizar destaque…") { fresh ->
                        api.setFeatured(fresh, item.optString("id"), true, rank)
                    }
                }
            }
        if (isFeatured) {
            dialog.setNeutralButton("Remover destaque") { _, _ ->
                perform("A remover destaque…") { fresh ->
                    api.setFeatured(fresh, item.optString("id"), false, 1)
                }
            }
        }
        dialog.show()
    }

    private fun renderCreators(items: JSONArray) {
        contentHost.addView(section("Criadores", "${items.length()} perfis na listagem."), full())
        if (items.length() == 0) contentHost.addView(empty("Sem criadores", "Ainda não existem perfis para apresentar."), full())
        for (i in 0 until items.length()) {
            val item = items.getJSONObject(i)
            val panel = itemCard(item.optString("public_name", "Criador"),
                "@${item.optString("handle")}  •  ${item.optString("verification_status", "unverified")}")
            if (item.optString("verification_status") != "verified") {
                panel.addView(button("Verificar criador", false).apply {
                    setOnClickListener { perform("A atualizar verificação…") { fresh -> api.verifyCreator(fresh, item.optString("id")) } }
                }, full().apply { topMargin = dp(10) })
            }
            contentHost.addView(panel, full())
            contentHost.addView(View(this), LinearLayout.LayoutParams(1, dp(8)))
        }
    }

    private fun renderReports(items: JSONArray) {
        contentHost.addView(section("Denúncias abertas", "${items.length()} casos por analisar."), full())
        if (items.length() == 0) contentHost.addView(empty("Sem denúncias abertas", "Não existem casos por tratar."), full())
        for (i in 0 until items.length()) {
            val item = items.getJSONObject(i)
            val panel = itemCard(item.optString("reason", item.optString("report_type", "Denúncia")),
                item.optString("description", "Sem descrição adicional."))
            val actions = row()
            actions.addView(button("Resolver", true).apply {
                setOnClickListener { perform("A resolver denúncia…") { fresh -> api.resolveReport(fresh, item.optString("id"), "resolved") } }
            }, LinearLayout.LayoutParams(0, dp(39), 1f).apply { rightMargin = dp(5) })
            actions.addView(button("Arquivar", false).apply {
                setOnClickListener { perform("A arquivar denúncia…") { fresh -> api.resolveReport(fresh, item.optString("id"), "dismissed") } }
            }, LinearLayout.LayoutParams(0, dp(39), 1f).apply { leftMargin = dp(5) })
            panel.addView(actions, full().apply { topMargin = dp(10) })
            contentHost.addView(panel, full())
            contentHost.addView(View(this), LinearLayout.LayoutParams(1, dp(8)))
        }
    }

    private fun renderUsers(items: JSONArray) {
        contentHost.addView(section("Utilizadores e estado das contas", "${items.length()} contas nesta listagem. Podes suspender ou reativar contas."), full())
        if (items.length() == 0) contentHost.addView(empty("Sem utilizadores", "Ainda não existem contas para apresentar."), full())
        for (i in 0 until items.length()) {
            val item = items.getJSONObject(i)
            val id = item.optString("id")
            val status = item.optString("account_status", "active")
            val statusLabel = when(status) {
                "suspended" -> "Suspensa"
                "deleted" -> "Eliminada"
                else -> "Ativa"
            }
            val panel = itemCard(
                item.optString("display_name").ifBlank { item.optString("email") },
                item.optString("email") + "  •  " + statusLabel
            )
            if (status == "active") {
                panel.addView(button("Suspender conta", false).apply {
                    setOnClickListener {
                        AlertDialog.Builder(this@MainActivity)
                            .setTitle("Suspender utilizador?")
                            .setMessage("A conta deixa de poder utilizar as funcionalidades protegidas.")
                            .setNegativeButton("Cancelar", null)
                            .setPositiveButton("Suspender") { _, _ ->
                                perform("A suspender conta…") { fresh -> api.updateUserStatus(fresh, id, "suspended") }
                            }
                            .show()
                    }
                }, full().apply { topMargin = dp(10) })
            } else if (status == "suspended") {
                panel.addView(button("Reativar conta", true).apply {
                    setOnClickListener {
                        AlertDialog.Builder(this@MainActivity)
                            .setTitle("Reativar utilizador?")
                            .setMessage("A conta volta a poder iniciar sessão e utilizar as funcionalidades protegidas.")
                            .setNegativeButton("Cancelar", null)
                            .setPositiveButton("Reativar") { _, _ ->
                                perform("A reativar conta…") { fresh -> api.updateUserStatus(fresh, id, "active") }
                            }
                            .show()
                    }
                }, full().apply { topMargin = dp(10) })
            }
            contentHost.addView(panel, full())
            contentHost.addView(View(this), LinearLayout.LayoutParams(1, dp(8)))
        }
    }

    private fun renderSimpleList(title:String,items:JSONArray,key:String,sub:String,date:String) {
        contentHost.addView(section(title,"${items.length()} registos encontrados."),full())
        if(items.length()==0)contentHost.addView(empty("Sem registos","Não há itens para apresentar."),full())
        for(i in 0 until items.length()){
            val item=items.getJSONObject(i)
            contentHost.addView(itemCard(item.optString(key),item.optString(sub)+"  •  "+item.optString(date)),full())
        }
    }

    private fun renderAnalytics(data:JSONObject) {
        val totals=data.optJSONObject("totals")?:JSONObject()
        contentHost.addView(section("Indicadores da comunidade","Contas, publicações e interações registadas no Nexauren Discover. O tráfego de cada descoberta é medido no Google Analytics do respetivo criador."),full())
        val keys=listOf("users","creators","discoveries","published","pending","favorites","likes","comments","open_reports","open_rights")
        val labels=listOf("Utilizadores","Criadores","Descobertas","Publicadas","Pendentes","Favoritos","Gostos","Comentários","Denúncias abertas","Pedidos de direitos")
        keys.indices.chunked(2).forEach { chunk ->
            val line=row()
            chunk.forEach { i -> line.addView(metric(labels[i],totals.optLong(keys[i]),CYAN),LinearLayout.LayoutParams(0,WRAP,1f).apply { rightMargin=dp(5);leftMargin=dp(5) }) }
            contentHost.addView(line,full().apply { bottomMargin=dp(8) })
        }
        val top=data.optJSONArray("top_discoveries")?:JSONArray()
        contentHost.addView(section("Mais interações","Descobertas com mais favoritos e comentários."),full())
        if(top.length()==0)contentHost.addView(empty("Sem interações","Ainda não existem dados de favoritos ou comentários para apresentar."),full())
        for(i in 0 until top.length()){
            val item=top.getJSONObject(i)
            contentHost.addView(itemCard(item.optString("title"),"Favoritos: "+item.optLong("favorites")+"  •  Comentários: "+item.optLong("comments")),full())
        }
    }

    private fun renderCatalog(items:JSONArray) {
        contentHost.addView(section("Catálogo completo","Todos os estados de publicação."),full())
        for(i in 0 until items.length()){
            val item=items.getJSONObject(i)
            val panel=itemCard(item.optString("title"),item.optString("status")+"  •  @"+item.optString("creator_handle"))
            if(adminRole=="owner")panel.addView(button("Eliminar definitivamente",false).apply { setTextColor(RED);setOnClickListener {
                AlertDialog.Builder(this@MainActivity).setTitle("Eliminar descoberta?")
                    .setMessage("Esta ação remove a descoberta, os dados associados e os ficheiros do ImageKit.")
                    .setNegativeButton("Cancelar",null).setPositiveButton("Eliminar") { _,_ ->
                        perform("A eliminar…") { fresh -> api.deleteDiscovery(fresh,item.optString("id")) }
                    }.show()
            } },full().apply { topMargin=dp(8) })
            contentHost.addView(panel,full())
        }
    }

    private fun renderCategories(items:JSONArray) {
        contentHost.addView(section("Categorias","Ativa, desativa ou cria categorias públicas."),full())
        if(adminRole in setOf("owner","administrator","editor"))contentHost.addView(button("＋ Nova categoria",true).apply { setOnClickListener { categoryDialog() } },full())
        for(i in 0 until items.length()){
            val item=items.getJSONObject(i)
            val active=item.optInt("is_active")==1
            val panel=itemCard(item.optString("name_pt"),item.optString("slug")+"  •  "+item.optInt("discovery_count")+" descobertas")
            if(adminRole in setOf("owner","administrator","editor"))panel.addView(button(if(active)"Desativar" else "Ativar",false).apply {
                setOnClickListener { perform("A atualizar categoria…") { fresh -> api.updateCategory(fresh,item.optString("id"),JSONObject().put("is_active",!active)) } }
            },full().apply { topMargin=dp(8) })
            contentHost.addView(panel,full())
        }
    }

    private fun categoryDialog() {
        val pt=EditText(this).apply { hint="Nome em português";setTextColor(WHITE);setHintTextColor(MUTED) }
        val en=EditText(this).apply { hint="Name in English";setTextColor(WHITE);setHintTextColor(MUTED) }
        val slug=EditText(this).apply { hint="slug-da-categoria";setTextColor(WHITE);setHintTextColor(MUTED) }
        val box=column(SURFACE_2).apply { setPadding(dp(12),dp(10),dp(12),dp(10));addView(pt,full());addView(en,full());addView(slug,full()) }
        AlertDialog.Builder(this).setTitle("Nova categoria").setView(box).setNegativeButton("Cancelar",null)
            .setPositiveButton("Criar") { _,_ -> perform("A criar categoria…") { fresh ->
                api.createCategory(fresh,JSONObject().put("name_pt",pt.text.toString()).put("name_en",en.text.toString()).put("slug",slug.text.toString()))
            } }.show()
    }

    private fun renderRights(items:JSONArray) {
        contentHost.addView(section("Direitos e privacidade","Pedidos de copyright, marca, privacidade e remoção."),full())
        for(i in 0 until items.length()){
            val item=items.getJSONObject(i)
            val panel=itemCard(item.optString("claim_type"),item.optString("claimant_name")+"  •  "+item.optString("claimant_email")+"\n"+item.optString("target_url")+"\n"+item.optString("description"))
            panel.addView(button("Marcar em análise",false).apply { setOnClickListener { perform("A atualizar pedido…") { fresh -> api.updateRightsRequest(fresh,item.optString("id"),"reviewing") } } },full())
            panel.addView(button("Concluir",true).apply { setOnClickListener { perform("A concluir pedido…") { fresh -> api.updateRightsRequest(fresh,item.optString("id"),"action_taken") } } },full().apply { topMargin=dp(6) })
            contentHost.addView(panel,full())
        }
    }

    private fun renderRoles(items:JSONArray) {
        contentHost.addView(section("Equipa administrativa","Apenas o proprietário pode gerir os acessos."),full())
        if(adminRole=="owner")contentHost.addView(button("＋ Adicionar membro por UID",true).apply { setOnClickListener { memberDialog() } },full())
        for(i in 0 until items.length()){
            val item=items.getJSONObject(i)
            val panel=itemCard(item.optString("email"),item.optString("role")+"  •  "+if(item.optInt("is_active")==1)"Ativo" else "Desativado")
            if(adminRole=="owner"&&item.optString("role")!="owner")panel.addView(button("Alterar função / retirar acesso",false).apply {
                setOnClickListener {
                    val roles=arrayOf("administrator","moderator","editor","analyst","Retirar acesso")
                    AlertDialog.Builder(this@MainActivity).setTitle("Permissões de "+item.optString("email")).setItems(roles) { _,which ->
                        if(which==4)perform("A retirar acesso…") { fresh -> api.deactivateMember(fresh,item.optString("user_id")) }
                        else perform("A atualizar função…") { fresh -> api.setMemberRole(fresh,item.optString("user_id"),roles[which]) }
                    }.show()
                }
            },full().apply { topMargin=dp(8) })
            contentHost.addView(panel,full())
        }
    }

    private fun memberDialog() {
        val uid=EditText(this).apply { hint="UID do utilizador";setTextColor(WHITE);setHintTextColor(MUTED) }
        val role=Spinner(this).apply { adapter=ArrayAdapter(this@MainActivity,android.R.layout.simple_spinner_dropdown_item,arrayOf("administrator","moderator","editor","analyst")) }
        val box=column(SURFACE_2).apply { setPadding(dp(12),dp(10),dp(12),dp(10));addView(uid,full());addView(role,full()) }
        AlertDialog.Builder(this).setTitle("Adicionar membro").setView(box).setNegativeButton("Cancelar",null)
            .setPositiveButton("Adicionar") { _,_ -> perform("A atribuir função…") { fresh -> api.setMemberRole(fresh,uid.text.toString().trim(),role.selectedItem.toString()) } }.show()
    }

    private fun renderSettings(items:JSONArray) {
        contentHost.addView(section("Definições globais","Valores persistidos no D1."),full())
        for(i in 0 until items.length()){
            val item=items.getJSONObject(i)
            val value=item.optJSONObject("value")?.toString(2)?:item.optJSONArray("value")?.toString(2)?:item.optString("value")
            val panel=itemCard(item.optString("key"),value)
            if(adminRole in setOf("owner","administrator"))panel.addView(button("Editar JSON",false).apply { setOnClickListener {
                val editor=EditText(this@MainActivity).apply { setText(value);setTextColor(WHITE);setHintTextColor(MUTED);minLines=4;gravity=Gravity.TOP }
                AlertDialog.Builder(this@MainActivity).setTitle(item.optString("key")).setView(editor).setNegativeButton("Cancelar",null)
                    .setPositiveButton("Guardar") { _,_ ->
                        val raw=editor.text.toString()
                        val parsed:Any=try{JSONObject(raw)}catch(_:Exception){try{JSONArray(raw)}catch(_:Exception){raw}}
                        perform("A guardar definição…") { fresh -> api.updateSetting(fresh,item.optString("key"),parsed) }
                    }.show()
            } },full().apply { topMargin=dp(8) })
            contentHost.addView(panel,full())
        }
    }

    private fun renderPayments() {
        contentHost.addView(
            section(
                "Ligação de pagamentos",
                "Verificação administrativa da integração PayPal. Esta ação valida as credenciais configuradas e regista o webhook seguro. Não efetua qualquer cobrança."
            ),
            full()
        )
        val state = txt("A ligação ainda não foi verificada nesta sessão.", 11, MUTED, false).apply {
            setPadding(dp(2), dp(12), dp(2), dp(14))
        }
        contentHost.addView(state, full())
        val verify = button("Verificar ligação PayPal", true)
        contentHost.addView(verify, full())
        verify.setOnClickListener {
            if (adminRole !in setOf("owner", "administrator")) {
                toast("Apenas o proprietário ou um administrador pode verificar esta integração.")
                return@setOnClickListener
            }
            verify.isEnabled = false
            verify.text = "A verificar ligação…"
            state.text = "A validar credenciais e notificações seguras com o PayPal…"
            state.setTextColor(MUTED)
            io.execute {
                try {
                    val fresh = freshSession()
                    val result = api.verifyPaypalProvider(fresh)
                    main.post {
                        session = fresh
                        tokenStore.save(fresh.refreshToken, fresh.email)
                        val mode = result.optString("mode", "unknown").uppercase()
                        val ready = result.optBoolean("checkout_ready") &&
                            result.optBoolean("credentials_verified") &&
                            result.optBoolean("webhook_configured")
                        state.text = if (ready) {
                            "Ligação verificada · PayPal $mode · webhook seguro configurado. O checkout está pronto."
                        } else {
                            "A verificação terminou, mas a configuração ainda não está completa."
                        }
                        state.setTextColor(if (ready) GREEN else RED)
                        verify.isEnabled = true
                        verify.text = "Verificar novamente"
                    }
                } catch (error: Exception) {
                    main.post {
                        state.text = "Não foi possível validar a ligação. " +
                            (error.message ?: "Verifica a configuração e tenta novamente.")
                        state.setTextColor(RED)
                        verify.isEnabled = true
                        verify.text = "Tentar novamente"
                    }
                }
            }
        }
        contentHost.addView(
            txt("A verificação não cria uma encomenda nem cobra dinheiro. Usa-a apenas para confirmar a ligação do fornecedor e o webhook.", 10, MUTED, false).apply {
                setPadding(0, dp(12), 0, 0)
            },
            full()
        )
    }

    private fun renderPush(data:JSONObject) {
        contentHost.addView(section("Notificações push","Só os utilizadores que deram autorização recebem mensagens."),full())
        contentHost.addView(metric("Navegadores inscritos",data.optLong("subscriber_count"),CYAN),full())
        contentHost.addView(txt(if(data.optBoolean("sender_configured"))"FCM configurado" else "Falta configurar FCM_SERVICE_ACCOUNT_JSON",10,if(data.optBoolean("sender_configured"))GREEN else RED,true),full())
        if(adminRole in setOf("owner","administrator"))contentHost.addView(button("＋ Enviar notificação",true).apply { setOnClickListener { pushDialog() } },full())
        val history=data.optJSONArray("history")?:JSONArray()
        for(i in 0 until history.length()){
            val item=history.getJSONObject(i)
            contentHost.addView(itemCard(item.optString("title"),item.optString("created_at")+"  •  "+item.optInt("sent_count")+" enviados  •  "+item.optInt("failed_count")+" falhas"),full())
        }
    }

    private fun pushDialog() {
        val title=EditText(this).apply { hint="Título";setTextColor(WHITE);setHintTextColor(MUTED) }
        val body=EditText(this).apply { hint="Mensagem";setTextColor(WHITE);setHintTextColor(MUTED);minLines=3;gravity=Gravity.TOP }
        val link=EditText(this).apply { hint="URL interna";setText("/");setTextColor(WHITE);setHintTextColor(MUTED) }
        val box=column(SURFACE_2).apply { setPadding(dp(12),dp(10),dp(12),dp(10));addView(title,full());addView(body,full());addView(link,full()) }
        AlertDialog.Builder(this).setTitle("Nova notificação").setView(box).setNegativeButton("Cancelar",null)
            .setPositiveButton("Enviar") { _,_ ->
                if(title.text.isBlank()||body.text.isBlank()){toast("Preenche o título e a mensagem.");return@setPositiveButton}
                perform("A enviar notificação…") { fresh -> api.sendNotification(fresh,title.text.toString(),body.text.toString(),link.text.toString()) }
            }.show()
    }

    private fun perform(message: String, action: (AdminSession) -> Unit) {
        contentHost.removeAllViews()
        val loading = column(SURFACE).apply {
            gravity = Gravity.CENTER; background = rounded(SURFACE, 18)
            setPadding(dp(24), dp(28), dp(24), dp(28))
        }
        loading.addView(ProgressBar(this).apply {
            indeterminateTintList = android.content.res.ColorStateList.valueOf(CYAN)
        }, centered(30))
        loading.addView(txt(message, 12, MUTED, false).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(12), 0, 0)
        }, match())
        contentHost.addView(loading, full())
        io.execute {
            try {
                val fresh = freshSession()
                action(fresh)
                main.post {
                    session = fresh
                    tokenStore.save(fresh.refreshToken, fresh.email)
                    toast("Operação concluída.")
                    loadCurrentTab()
                }
            } catch (e: Exception) {
                main.post {
                    toast(e.message ?: "Não foi possível concluir a operação.")
                    loadCurrentTab()
                }
            }
        }
    }

    private fun itemCard(title: String, subtitle: String): LinearLayout {
        val panel = column(SURFACE).apply {
            background = rounded(SURFACE, 16); setPadding(dp(13), dp(13), dp(13), dp(13))
        }
        panel.addView(txt(title, 13, WHITE, true), match())
        panel.addView(txt(subtitle, 10, MUTED, false).apply { setPadding(0, dp(5), 0, 0) }, match())
        return panel
    }

    private fun section(title: String, subtitle: String): LinearLayout {
        val panel = column(Color.TRANSPARENT).apply { setPadding(0, dp(11), 0, dp(10)) }
        panel.addView(txt(title, 18, WHITE, true), match())
        panel.addView(txt(subtitle, 10, MUTED, false).apply { setPadding(0, dp(4), 0, 0) }, match())
        return panel
    }

    private fun metric(title: String, value: Long, color: Int): View {
        val panel = column(SURFACE).apply {
            background = rounded(SURFACE, 15); setPadding(dp(12), dp(13), dp(12), dp(13))
        }
        panel.addView(txt(title.uppercase(), 8, MUTED, true), match())
        panel.addView(txt(value.toString(), 25, WHITE, true).apply { setPadding(0, dp(5), 0, 0) }, match())
        panel.addView(View(this).apply { background = rounded(color, 3) },
            LinearLayout.LayoutParams(dp(28), dp(3)).apply { topMargin = dp(9) })
        return panel
    }

    private fun empty(title: String, subtitle: String): View {
        val panel = column(SURFACE).apply {
            gravity = Gravity.CENTER; background = rounded(SURFACE, 16)
            setPadding(dp(18), dp(24), dp(18), dp(24))
        }
        panel.addView(txt(title, 14, WHITE, true).apply { gravity = Gravity.CENTER }, match())
        panel.addView(txt(subtitle, 10, MUTED, false).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(6), 0, 0)
        }, match())
        return panel
    }

    private fun signOut() {
        tokenStore.clear()
        session = null
        selectedTab = "overview"
        showLogin()
    }

    private fun fieldLabel(value: String) = txt(value, 9, MUTED, true).apply {
        letterSpacing = .10f; setPadding(0, dp(5), 0, dp(6))
    }

    private fun input(hintText: String, type: Int) = EditText(this).apply {
        hint = hintText; inputType = type; textSize = 14f
        setSingleLine(type != (InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD))
        setTextColor(WHITE); setHintTextColor(MUTED)
        setPadding(dp(13), dp(9), dp(13), dp(9))
        background = rounded(SURFACE_2, 12)
    }

    private fun button(title: String, primary: Boolean) = Button(this).apply {
        text = title; textSize = 11f; isAllCaps = false
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(if (primary) WHITE else CYAN)
        background = rounded(if (primary) VIOLET else SURFACE_2, 12)
        minHeight = dp(42); minimumHeight = dp(42)
        stateListAnimator = null; setPadding(dp(12), 0, dp(12), 0)
    }

    private fun brand(size: Int) = TextView(this).apply {
        text = "N"; textSize = size * .52f
        typeface = Typeface.create("sans-serif-black", Typeface.BOLD)
        setTextColor(WHITE); gravity = Gravity.CENTER
        background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            intArrayOf(CYAN, VIOLET, 0xFFB43CE8.toInt())
        ).apply { cornerRadius = dp((size * .29f).toInt()).toFloat() }
        elevation = dp(7).toFloat()
    }

    private fun txt(value: String, size: Int, color: Int, bold: Boolean) = TextView(this).apply {
        text = value; textSize = size.toFloat(); setTextColor(color)
        if (bold) typeface = Typeface.DEFAULT_BOLD
        setLineSpacing(dp(2).toFloat(), 1f)
    }

    private fun rounded(color: Int, radius: Int, tl: Int = radius, tr: Int = radius, bl: Int = radius, br: Int = radius) =
        GradientDrawable().apply {
            setColor(color)
            cornerRadii = floatArrayOf(dp(tl).toFloat(), dp(tl).toFloat(), dp(tr).toFloat(), dp(tr).toFloat(),
                dp(br).toFloat(), dp(br).toFloat(), dp(bl).toFloat(), dp(bl).toFloat())
        }

    private fun column(color: Int) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; setBackgroundColor(color)
    }
    private fun row() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private fun full() = LinearLayout.LayoutParams(MATCH, WRAP)
    private fun match() = LinearLayout.LayoutParams(MATCH, WRAP)
    private fun wrap() = LinearLayout.LayoutParams(WRAP, WRAP)
    private fun centered(size: Int) = LinearLayout.LayoutParams(dp(size), dp(size)).apply { gravity = Gravity.CENTER }
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()

    override fun onDestroy() {
        io.shutdownNow()
        super.onDestroy()
    }

    private data class OverviewData(val overview: JSONObject, val queue: JSONArray, val inbox: JSONObject)
    private data class PublicationData(val approved: JSONArray, val published: JSONArray)

    private companion object {
        const val GOOGLE_SIGN_IN_REQUEST = 4102
        const val ADMIN_INBOX_REFRESH_MS = 15_000L
        const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT
        const val BG = 0xFF080A1B.toInt()
        const val SURFACE = 0xFF111832.toInt()
        const val SURFACE_2 = 0xFF1A2444.toInt()
        const val WHITE = 0xFFF4F6FF.toInt()
        const val BODY = 0xFFD6DDF2.toInt()
        const val MUTED = 0xFF95A1C1.toInt()
        const val CYAN = 0xFF28D4F5.toInt()
        const val VIOLET = 0xFF7148E8.toInt()
        const val GREEN = 0xFF35D7A0.toInt()
        const val RED = 0xFFFF728E.toInt()
    }
}
