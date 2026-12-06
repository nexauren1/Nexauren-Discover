// Keep these values aligned with the production D1 discovery_links.link_type CHECK constraint.
export const DISCOVERY_LINK_TYPES = Object.freeze([
  "website",
  "demo",
  "download",
  "purchase",
  "stream",
  "watch",
  "read",
  "documentation",
  "source_code",
  "support",
  "contact",
  "social",
  "other"
]);

// The primary call-to-action is stored in discoveries.details_json and has a
// separate vocabulary from discovery_links.link_type.
export const PRIMARY_ACTION_TYPES = new Set([
  ...DISCOVERY_LINK_TYPES,
  "install"
]);

const storedLinkTypes = new Set(DISCOVERY_LINK_TYPES);

export function normalizeDiscoveryLinkType(value) {
  const type = String(value || "other").trim().toLowerCase();
  // "Install" is a presentation/CTA action, not a valid D1 link_type.
  // Persist it as a downloadable destination while preserving
  // details.primary_action_type="install" for the visitor-facing button.
  if (type === "install") return "download";
  return storedLinkTypes.has(type) ? type : null;
}
