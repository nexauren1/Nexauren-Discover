const BOT_HINTS = /bot|crawler|spider|headless|lighthouse|pagespeed/i;
let visitorId = null;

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
