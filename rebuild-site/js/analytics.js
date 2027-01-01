const BOT_HINTS = /bot|crawler|spider|headless|lighthouse|pagespeed/i;
let visitorId = null;

const ANALYTICS_CONSENT_KEY = "nexauren_discover_analytics_consent_v1";
const ANALYTICS_PRIVATE_ROUTE = /^\\/(?:admin|studio|login|register|forgot-password|welcome)(?:\\/|$)/i;
let analyticsConsent = null;
let firebaseAnalyticsInstance = null;
let firebaseAnalyticsSdk = null;
let firebaseAnalyticsInitialization = null;

function readAnalyticsConsent() {
  try {
    const value = localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return value === "accepted" || value === "rejected" ? value : null;
  } catch {
    return null;
  }
}

function saveAnalyticsConsent(value) {
  analyticsConsent = value;
  try {
    localStorage.setItem(ANALYTICS_CONSENT_KEY, value);
  } catch {
    // The choice still applies to this page view if storage is unavailable.
  }
}

function disableFirebaseAnalytics() {
  if (firebaseAnalyticsInstance && firebaseAnalyticsSdk) {
    firebaseAnalyticsSdk.setAnalyticsCollectionEnabled(firebaseAnalyticsInstance, false);
  }
}

async function enableFirebaseAnalytics() {
  if (analyticsConsent !== "accepted") return false;
  if (firebaseAnalyticsInstance && firebaseAnalyticsSdk) {
    firebaseAnalyticsSdk.setAnalyticsCollectionEnabled(firebaseAnalyticsInstance, true);
    return true;
  }
  if (firebaseAnalyticsInitialization) return firebaseAnalyticsInitialization;

  firebaseAnalyticsInitialization = (async () => {
    const response = await fetch("/api/firebase-config", {
      headers: { accept: "application/json" },
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Firebase Analytics configuration is unavailable.");
    const config = await response.json();

    if (!config.apiKey || !config.authDomain || !config.projectId ||
        !(config.analyticsAppId || config.appId) || !config.measurementId) {
      throw new Error("Firebase Analytics configuration is incomplete.");
    }

    const [appSdk, loadedAnalyticsSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js")
    ]);

    if (!(await loadedAnalyticsSdk.isSupported()) || analyticsConsent !== "accepted") return false;

    const appName = "nexauren-discover-analytics";
    const firebaseConfig = {
      apiKey: config.apiKey,
      authDomain: config.authDomain,
      projectId: config.projectId,
      appId: config.analyticsAppId || config.appId,
      measurementId: config.measurementId
    };
    const analyticsApp = appSdk.getApps().find(item => item.name === appName) ||
      appSdk.initializeApp(firebaseConfig, appName);

    firebaseAnalyticsSdk = loadedAnalyticsSdk;
    firebaseAnalyticsInstance = firebaseAnalyticsSdk.getAnalytics(analyticsApp);
    firebaseAnalyticsSdk.setAnalyticsCollectionEnabled(firebaseAnalyticsInstance, true);
    return true;
  })().catch(error => {
    console.warn("Nexauren Discover Firebase Analytics could not start:", error?.message || "unknown error");
    return false;
  }).finally(() => {
    firebaseAnalyticsInitialization = null;
  });

  return firebaseAnalyticsInitialization;
}

function initFirebaseAnalyticsConsent() {
  if (window.__ndFirebaseAnalyticsConsentInitialized) return;
  if (location.hostname !== "discover.nexaurenstory.com" || ANALYTICS_PRIVATE_ROUTE.test(location.pathname)) return;
  window.__ndFirebaseAnalyticsConsentInitialized = true;
  analyticsConsent = readAnalyticsConsent();

  let banner = null;
  const createBanner = () => {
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
      "<h2>Help improve Nexauren Discover</h2>" +
      "<p>Allow optional Google Analytics to measure visits and understand how the public directory is used. Analytics stays off unless you accept. Your choice does not affect the website’s core features.</p>" +
      '<div class="nd-analytics-actions">' +
      '<button type="button" data-analytics-action="accept">Accept analytics</button>' +
      '<button type="button" data-analytics-action="reject">Reject analytics</button>' +
      '<a href="/privacy/">Privacy details</a>' +
      "</div>";

    banner.addEventListener("click", event => {
      const button = event.target.closest("[data-analytics-action]");
      if (!button) return;
      if (button.dataset.analyticsAction === "accept") {
        saveAnalyticsConsent("accepted");
        banner.hidden = true;
        void enableFirebaseAnalytics();
      } else if (button.dataset.analyticsAction === "reject") {
        saveAnalyticsConsent("rejected");
        disableFirebaseAnalytics();
        banner.hidden = true;
      }
    });

    document.body.append(banner);
    return banner;
  };

  const showBanner = () => {
    createBanner().hidden = false;
  };
  const footerLinks = document.querySelector(".footer-links");
  if (footerLinks && !footerLinks.querySelector("[data-analytics-preferences]")) {
    const preferences = document.createElement("a");
    preferences.href = "#analytics-preferences";
    preferences.dataset.analyticsPreferences = "true";
    preferences.textContent = "Analytics preferences";
    preferences.addEventListener("click", event => {
      event.preventDefault();
      showBanner();
    });
    footerLinks.append(preferences);
  }

  if (analyticsConsent === "accepted") {
    void enableFirebaseAnalytics();
  } else if (analyticsConsent !== "rejected") {
    showBanner();
  }
}

function getVisitorId() {
  if (visitorId) return visitorId;
  try {
    visitorId = sessionStorage.getItem("nd_session_analytics");
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      sessionStorage.setItem("nd_session_analytics", visitorId);
    }
  } catch {
    visitorId = crypto.randomUUID();
  }
  return visitorId;
}

function makeEventId() {
  return crypto.randomUUID().replaceAll("-", "");
}

export function recordDiscoverEvent(eventType, details = {}) {
  if (BOT_HINTS.test(navigator.userAgent || "")) return;
  const allowed = new Set([
    "listing_impression","listing_view","outbound_click","search_performed",
    "search_result_click","category_view","collection_view","save_added",
    "save_removed","share_clicked","tracked_share_visit",
    "campaign_impression","campaign_click"
  ]);
  if (!allowed.has(eventType)) return;

  const payload = {
    event_id: makeEventId(),
    event_type: eventType,
    site_id: details.site_id || null,
    campaign_id: details.campaign_id || new URLSearchParams(location.search).get("campaign") || null,
    visitor_id: getVisitorId(),
    page_path: location.pathname,
    surface: details.surface || (
      location.pathname.startsWith("/explore") ? "explore" :
      location.pathname.startsWith("/category/") ? "category" :
      location.pathname.startsWith("/collection/") ? "collection" : "other"
    ),
    source: details.source || (
      new URLSearchParams(location.search).get("src") === "share" ? "share" :
      document.referrer ? "referral" : "direct"
    )
  };

  fetch("/api/analytics/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
    credentials: "same-origin"
  }).catch(() => {});
}

export function initDiscoverAnalytics(root = document) {
  initFirebaseAnalyticsConsent();
  if (!window.__ndAnalyticsInitialized) {
    window.__ndAnalyticsInitialized = true;
    if (location.pathname.startsWith("/category/")) {
      recordDiscoverEvent("category_view", { surface: "category", source: "discover" });
    }
    if (location.pathname.startsWith("/collection/")) {
      recordDiscoverEvent("collection_view", { surface: "collection", source: "discover" });
    }
    if (new URLSearchParams(location.search).has("q")) {
      recordDiscoverEvent("search_performed", { surface: "search", source: "discover" });
    }
    root.querySelectorAll("form[role='search'], form.filter-panel").forEach(form => {
      form.addEventListener("submit", () => {
        recordDiscoverEvent("search_performed", {
          surface: "search",
          source: "discover"
        });
      }, { passive: true });
    });

    root.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const save = target.closest("[data-save-id]");
    if (save) {
      const id = save.dataset.saveId;
      const willSave = save.getAttribute("aria-pressed") !== "true";
      const card = save.closest("[data-result-site-id]");
      recordDiscoverEvent(willSave ? "save_added" : "save_removed", {
        site_id: id,
        campaign_id: card?.dataset.campaignId || null,
        surface: "detail"
      });
    }

    const share = target.closest("[data-share]");
    if (share) recordDiscoverEvent("share_clicked", {
      site_id: share.dataset.shareSiteId || null,
      campaign_id: share.dataset.campaignId || null,
      surface: "detail"
    });

    const outbound = target.closest("[data-outbound-site-id]");
    if (outbound) {
      recordDiscoverEvent("outbound_click", {
        site_id: outbound.dataset.outboundSiteId,
        campaign_id: outbound.dataset.campaignId || null,
        surface: "detail"
      });
      if (outbound.dataset.campaignId) {
        recordDiscoverEvent("campaign_click", {
          site_id: outbound.dataset.outboundSiteId,
          campaign_id: outbound.dataset.campaignId,
          surface: "featured"
        });
      }
    }

    const result = target.closest("[data-result-site-id]");
    if (result && (location.pathname === "/" || location.pathname.startsWith("/explore/") || location.pathname.startsWith("/search/"))) {
      const isOutbound = Boolean(target.closest("[data-outbound-site-id]"));
      if (!isOutbound) {
        const campaignId = result.dataset.campaignId || null;
        const surface = location.pathname.startsWith("/category/") ? "category" :
          location.pathname.startsWith("/collection/") ? "collection" :
          location.pathname === "/" ? "home" : "search";
        recordDiscoverEvent("search_result_click", {
          site_id: result.dataset.resultSiteId,
          campaign_id: campaignId,
          surface
        });
        if (campaignId) {
          recordDiscoverEvent("campaign_click", {
            site_id: result.dataset.resultSiteId,
            campaign_id: campaignId,
            source: "campaign",
            surface: "featured"
          });
        }
      }
    }
  }, { capture: true });

  }
  const cards = [...root.querySelectorAll("[data-site-id]")];
  if ("IntersectionObserver" in window) {
    const seen = window.__ndImpressionSeen || (window.__ndImpressionSeen = new WeakSet());
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5 || seen.has(entry.target)) continue;
        seen.add(entry.target);
        const card = entry.target;
        const siteId = card.dataset.siteId;
        if (!siteId) continue;
        const campaignId = card.dataset.campaignId || null;
        const surface = location.pathname.startsWith("/category/") ? "category" :
          location.pathname.startsWith("/collection/") ? "collection" :
          location.pathname === "/" ? (campaignId ? "featured" : "home") :
          location.pathname.startsWith("/saved/") ? "other" : "explore";
        if (campaignId) {
          recordDiscoverEvent("campaign_impression", {
            site_id: siteId, campaign_id: campaignId, surface
          });
        } else {
          recordDiscoverEvent("listing_impression", { site_id: siteId, surface });
        }
        observer.unobserve(card);
      }
    }, { threshold: [0.5] });
    cards.forEach(card => observer.observe(card));
  } else {
    cards.forEach(card => {
      if (window.__ndImpressionSeen?.has(card)) return;
      const seen = window.__ndImpressionSeen || (window.__ndImpressionSeen = new WeakSet());
      seen.add(card);
      const siteId = card.dataset.siteId;
      if (siteId) {
        const campaignId = card.dataset.campaignId || null;
        const surface = location.pathname.startsWith("/category/") ? "category" :
          location.pathname.startsWith("/collection/") ? "collection" :
          location.pathname === "/" ? (campaignId ? "featured" : "home") :
          location.pathname.startsWith("/saved/") ? "other" : "explore";
        recordDiscoverEvent(campaignId ? "campaign_impression" : "listing_impression", {
          site_id: siteId, campaign_id: campaignId, surface
        });
      }
    });
  }
}
