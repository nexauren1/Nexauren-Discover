const PRIMARY_FIELDS = [
  ["title", "nome", 3],
  ["tagline", "frase de apresentação", 5],
  ["short_description", "descrição curta", 20],
  ["description_markdown", "descrição completa", 80]
];

export function getMissingPrimaryDraftFields(fields = {}) {
  return PRIMARY_FIELDS
    .filter(([key, , minimum]) => String(fields[key] ?? "").trim().length < minimum)
    .map(([key, label, minimum]) => ({ key, label, minimum }));
}

export function getIncompleteTranslationVersions(translations = {}) {
  if (!translations || typeof translations !== "object" || Array.isArray(translations)) return [];
  return Object.entries(translations).map(([locale, version]) => ({
    locale,
    missing: getMissingPrimaryDraftFields(version || {}).map(field => field.key)
  })).filter(entry => entry.missing.length > 0);
}

export function isRetryableDraftSaveFailure(error) {
  const status = Number(error?.status ?? 0);
  return status === 0 || status === 408 || status === 425 || status === 429 || status >= 500;
}

export function getDraftAutosaveRetryDelay(attempt) {
  const delays = [1500, 3000, 7000, 15000, 30000];
  const index = Math.max(0, Math.min(delays.length - 1, Math.floor(Number(attempt) || 1) - 1));
  return delays[index];
}

export function isValidClientDraftId(value) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
