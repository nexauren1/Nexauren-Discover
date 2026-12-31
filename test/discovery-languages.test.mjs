import test from "node:test";
import assert from "node:assert/strict";
import {
  DISCOVERY_LOCALES,
  normalizeDiscoveryLocale,
  sourceDiscoveryLocale,
  isCompleteDiscoveryTranslation,
  resolveDiscoveryVersion,
  localizedDiscoveryPath,
  parseLocalizedDiscoveryPath,
  discoveryLanguageAlternates,
  availableDiscoveryLocales
} from "../site/js/discovery-languages.js";

const completeSpanish = {
  title: "Herramienta de ejemplo",
  tagline: "Una frase clara sobre la herramienta",
  short_description: "Una descripción corta, independiente y adaptada al público hispanohablante.",
  description_markdown: "Esta descripción completa ha sido escrita para el público hispanohablante. Explica qué hace la herramienta, para quién es útil y cómo empezar a utilizarla."
};

test("supports the configured content language set and safe fallbacks", () => {
  assert.equal(DISCOVERY_LOCALES.length, 10);
  assert.equal(normalizeDiscoveryLocale("es"), "es");
  assert.equal(normalizeDiscoveryLocale("unknown", "pt"), "pt");
  assert.equal(sourceDiscoveryLocale({ language_code: "pt" }), "pt");
  assert.equal(sourceDiscoveryLocale({ language_code: "zh-Hans" }), "zh-Hans");
  assert.equal(sourceDiscoveryLocale({ language_code: "ar" }), "ar");
  assert.equal(sourceDiscoveryLocale({ language_code: "multi" }), "en");
});

test("never offers the primary or an already-added locale as a duplicate version", () => {
  const availableFromPortuguese = availableDiscoveryLocales("pt", ["es"]);
  assert.equal(availableFromPortuguese.some(locale => locale.code === "pt"), false);
  assert.equal(availableFromPortuguese.some(locale => locale.code === "es"), false);
  assert.equal(availableFromPortuguese.some(locale => locale.code === "en"), true);

  const availableFromEnglish = availableDiscoveryLocales("en", ["pt"]);
  assert.equal(availableFromEnglish.some(locale => locale.code === "en"), false);
  assert.equal(availableFromEnglish.some(locale => locale.code === "pt"), false);
  assert.equal(availableFromEnglish.some(locale => locale.code === "es"), true);
});

test("does not expose incomplete language variants as translated content", () => {
  const item = {
    language_code: "en",
    title: "Example tool",
    tagline: "A clear tool summary",
    short_description: "A useful short description for the original language.",
    description_markdown: "This is a complete original-language description with enough detail for people to understand the product.",
    details: { translations: { es: { title: "Herramienta" } } }
  };
  assert.equal(isCompleteDiscoveryTranslation(completeSpanish), true);
  assert.equal(resolveDiscoveryVersion(item, "es").available, false);
  assert.equal(resolveDiscoveryVersion(item, "es").locale, "en");
  item.details.translations.es = completeSpanish;
  const resolved = resolveDiscoveryVersion(item, "es");
  assert.equal(resolved.available, true);
  assert.equal(resolved.translated, true);
  assert.equal(resolved.content.title, completeSpanish.title);
});

test("preserves the original URL and gives additional languages stable routes", () => {
  assert.equal(localizedDiscoveryPath("example-tool-12345678", "en", "en"), "/discovery/example-tool-12345678");
  assert.equal(localizedDiscoveryPath("example-tool-12345678", "es", "en"), "/es/discovery/example-tool-12345678");
  assert.deepEqual(parseLocalizedDiscoveryPath("/discovery/example-tool-12345678"), {
    slug: "example-tool-12345678", locale: null, prefixed: false
  });
  assert.deepEqual(parseLocalizedDiscoveryPath("/zh-hans/discovery/example-tool-12345678"), {
    slug: "example-tool-12345678", locale: "zh-Hans", prefixed: true
  });
  assert.equal(parseLocalizedDiscoveryPath("/xx/discovery/example-tool-12345678"), null);
});

test("advertises only complete locale versions in hreflang alternatives", () => {
  const alternates = discoveryLanguageAlternates("example-12345678", "en", {
    es: completeSpanish,
    fr: { title: "Outil" }
  });
  assert.deepEqual(alternates, [
    { locale: "en", href: "/discovery/example-12345678" },
    { locale: "es", href: "/es/discovery/example-12345678" }
  ]);
});
