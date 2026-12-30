const SEO_FIELDS = Object.freeze({
  seo_title: { label: "SEO title", maxLength: 70 },
  seo_description: { label: "Meta description", maxLength: 160 },
  og_title: { label: "Open Graph title", maxLength: 70 },
  og_description: { label: "Open Graph description", maxLength: 200 }
});

export function normalizeOwnerSeoInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, field: "seo", message: "Invalid SEO settings." };
  }

  const values = {};
  for (const [field, config] of Object.entries(SEO_FIELDS)) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    if (typeof input[field] !== "string") {
      return { ok: false, field, message: config.label + " must be text." };
    }

    const value = input[field].replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    if (value.length > config.maxLength) {
      return {
        ok: false,
        field,
        message: config.label + " must be " + config.maxLength + " characters or fewer."
      };
    }
    values[field] = value;
  }

  return { ok: true, values };
}

export function ownerSeoLimits() {
  return Object.fromEntries(Object.entries(SEO_FIELDS).map(([field, config]) => [field, config.maxLength]));
}
