export const DISCOVERY_LOCALES = Object.freeze([
  { code: "pt", label: "Português" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "zh-Hans", label: "中文" },
  { code: "hi", label: "हिन्दी" },
  { code: "ar", label: "العربية" },
  { code: "fr", label: "Français" },
  { code: "bn", label: "বাংলা" },
  { code: "id", label: "Bahasa Indonesia" },
  { code: "ur", label: "اردو" }
]);

const localeCodes = new Set(DISCOVERY_LOCALES.map((item) => item.code));

export function availableDiscoveryLocales(sourceLocale, usedLocales = []) {
  const source = normalizeDiscoveryLocale(sourceLocale, "en");
  const used = new Set(Array.isArray(usedLocales) ? usedLocales : Object.keys(usedLocales || {}));
  return DISCOVERY_LOCALES.filter(({ code }) => code !== source && !used.has(code));
}

export function normalizeDiscoveryLocale(value, fallback = "en") {
  const normalized = String(value || "").trim();
  return localeCodes.has(normalized) ? normalized : fallback;
}

export function sourceDiscoveryLocale(item) {
  const value = String(item?.language_code || "en").trim();
  return localeCodes.has(value) ? value : "en";
}

export function isCompleteDiscoveryTranslation(version) {
  return Boolean(
    version &&
    String(version.title || "").trim().length >= 3 &&
    String(version.tagline || "").trim().length >= 5 &&
    String(version.short_description || "").trim().length >= 20 &&
    String(version.description_markdown || "").trim().length >= 80
  );
}

export function resolveDiscoveryVersion(item, requestedLocale) {
  const sourceLocale = sourceDiscoveryLocale(item);
  const locale = normalizeDiscoveryLocale(requestedLocale, sourceLocale);
  if (locale === sourceLocale) {
    return { locale: sourceLocale, sourceLocale, translated: false, available: true, content: item };
  }
  const candidate = item?.details?.translations?.[locale];
  if (isCompleteDiscoveryTranslation(candidate)) {
    return { locale, sourceLocale, translated: true, available: true, content: candidate };
  }
  return { locale: sourceLocale, sourceLocale, translated: false, available: false, content: item };
}

export function localizedDiscoveryPath(slug, locale, sourceLocale) {
  const safeSlug = encodeURIComponent(String(slug || "").trim());
  if (!safeSlug) return "/";
  const target = normalizeDiscoveryLocale(locale, sourceLocale || "en");
  const source = normalizeDiscoveryLocale(sourceLocale, "en");
  return target === source
    ? "/discovery/" + safeSlug
    : "/" + encodeURIComponent(target) + "/discovery/" + safeSlug;
}

export function parseLocalizedDiscoveryPath(pathname) {
  const path = String(pathname || "").replace(/\/+$/, "");
  let match = path.match(/^\/discovery\/([a-z0-9-]+)$/i);
  if (match) return { slug: match[1], locale: null, prefixed: false };
  match = path.match(/^\/([a-z]{2}(?:-[a-z]+)?)\/discovery\/([a-z0-9-]+)$/i);
  if (!match) return null;
  const locale = DISCOVERY_LOCALES.find(item => item.code.toLowerCase() === match[1].toLowerCase())?.code;
  if (!locale) return null;
  return { slug: match[2], locale, prefixed: true };
}

export function discoveryLanguageAlternates(slug, sourceLocale, translations) {
  const entries = [];
  const base = normalizeDiscoveryLocale(sourceLocale, "en");
  entries.push({ locale: base, href: localizedDiscoveryPath(slug, base, base) });
  for (const [locale, version] of Object.entries(translations || {})) {
    if (localeCodes.has(locale) && locale !== base && isCompleteDiscoveryTranslation(version)) {
      entries.push({ locale, href: localizedDiscoveryPath(slug, locale, base) });
    }
  }
  return entries;
}
