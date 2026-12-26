const CONSENT_KEY = "nexauren_discover_analytics_consent_v1";
const PRODUCTION_HOST = "discover.nexaurenstory.com";
const PRIVATE_ROUTE = /^\/(?:admin|review(?:\/|$)|manage(?:\/|$))/i;

if (location.hostname === PRODUCTION_HOST && !PRIVATE_ROUTE.test(location.pathname)) {
  let consent = readConsent();
  let banner = null;
  let analyticsInstance = null;
  let analyticsSdk = null;
  let initialization = null;

  const preferenceButton = document.getElementById("analytics-preferences");
  preferenceButton?.addEventListener("click", showBanner);

  if (consent === "accepted") {
    void enableAnalytics();
  } else if (consent !== "rejected") {
    showBanner();
  }

  function readConsent() {
    try {
      const value = localStorage.getItem(CONSENT_KEY);
      return value === "accepted" || value === "rejected" ? value : null;
    } catch {
      return null;
    }
  }

  function saveConsent(value) {
    consent = value;
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // Keep the choice for this page view if browser storage is unavailable.
    }
  }

  function createBanner() {
    if (banner) return banner;

    const style = document.createElement("style");
    style.textContent = [
      ".nd-analytics-banner{position:fixed;z-index:9999;left:16px;right:16px;bottom:16px;max-width:760px;margin:0 auto;padding:19px 20px;border:1px solid rgba(155,174,210,.24);border-radius:18px;background:#101a2b;color:#f4f7fb;box-shadow:0 18px 60px rgba(0,0,0,.42);font:14px/1.6 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}",
      ".nd-analytics-banner[hidden]{display:none}",
      ".nd-analytics-banner h2{margin:0 0 6px;color:#fff;font-size:16px;line-height:1.35}",
      ".nd-analytics-banner p{margin:0;color:#b8c5db;font-size:13px}",
      ".nd-analytics-actions{display:flex;flex-wrap:wrap;align-items:center;gap:9px;margin-top:14px}",
      ".nd-analytics-actions button{min-height:40px;padding:0 15px;border:1px solid rgba(177,196,231,.24);border-radius:10px;background:#17253b;color:#f4f7fb;font:700 12px system-ui;cursor:pointer}",
      ".nd-analytics-actions button[data-analytics-action='accept']{border-color:transparent;background:linear-gradient(110deg,#7898ff,#53cbd5);color:#071225}",
      ".nd-analytics-actions a{padding:8px 4px;color:#a9c4ff;font-size:12px;font-weight:700;text-decoration:none}",
      "@media(max-width:520px){.nd-analytics-banner{left:10px;right:10px;bottom:10px;padding:16px;border-radius:15px}.nd-analytics-actions button{flex:1 1 calc(50% - 9px)}.nd-analytics-actions a{width:100%;padding:4px 0}}"
    ].join("");
    document.head.append(style);

    banner = document.createElement("section");
    banner.className = "nd-analytics-banner";
    banner.hidden = true;
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Analytics privacy preferences");
    banner.innerHTML =
      '<h2>Help improve Nexauren Discover</h2>' +
      '<p>Allow optional Google Analytics to measure visits and understand how the public directory is used. Analytics stays off unless you accept. Your choice does not affect the website’s core features.</p>' +
      '<div class="nd-analytics-actions">' +
      '<button type="button" data-analytics-action="accept">Accept analytics</button>' +
      '<button type="button" data-analytics-action="reject">Reject analytics</button>' +
      '<a href="/privacy">Privacy details</a>' +
      '</div>';

    banner.addEventListener("click", event => {
      const button = event.target.closest("[data-analytics-action]");
      if (!button) return;
      if (button.dataset.analyticsAction === "accept") {
        saveConsent("accepted");
        hideBanner();
        void enableAnalytics();
      } else if (button.dataset.analyticsAction === "reject") {
        saveConsent("rejected");
        disableAnalytics();
        hideBanner();
      }
    });

    document.body.append(banner);
    return banner;
  }

  function showBanner() {
    createBanner().hidden = false;
  }

  function hideBanner() {
    if (banner) banner.hidden = true;
  }

  async function enableAnalytics() {
    if (consent !== "accepted") return false;
    if (analyticsInstance && analyticsSdk) {
      analyticsSdk.setAnalyticsCollectionEnabled(analyticsInstance, true);
      return true;
    }
    if (initialization) return initialization;

    initialization = (async () => {
      const response = await fetch("/api/v2/directory/client-config", {
        headers: { accept: "application/json" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("Firebase analytics configuration is unavailable.");
      const config = await response.json();

      if (!config.apiKey || !config.authDomain || !config.projectId ||
          !config.analyticsAppId || !config.measurementId) {
        throw new Error("Firebase analytics configuration is incomplete.");
      }

      const [appSdk, loadedAnalyticsSdk] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js")
      ]);

      if (!(await loadedAnalyticsSdk.isSupported())) return false;
      if (consent !== "accepted") return false;

      const appName = "nexauren-discover-analytics";
      const firebaseConfig = {
        apiKey: config.apiKey,
        authDomain: config.authDomain,
        projectId: config.projectId,
        appId: config.analyticsAppId,
        measurementId: config.measurementId
      };
      const analyticsApp = appSdk.getApps().find(item => item.name === appName) ||
        appSdk.initializeApp(firebaseConfig, appName);

      analyticsSdk = loadedAnalyticsSdk;
      analyticsInstance = analyticsSdk.getAnalytics(analyticsApp);
      analyticsSdk.setAnalyticsCollectionEnabled(analyticsInstance, true);
      return true;
    })().catch(error => {
      console.warn("Nexauren Discover Analytics could not start:", error?.message || "unknown error");
      return false;
    }).finally(() => {
      initialization = null;
    });

    return initialization;
  }

  function disableAnalytics() {
    if (analyticsInstance && analyticsSdk) {
      analyticsSdk.setAnalyticsCollectionEnabled(analyticsInstance, false);
    }
  }
}
