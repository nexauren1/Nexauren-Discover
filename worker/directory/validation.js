const CATEGORY_SLUGS = new Set([
  "tools-software","ai-technology","websites-platforms","apps-games",
  "business-services","education-resources","design-creativity","other"
]);

export function normalizeWebsiteUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return null;
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":")) return null;
    url.hostname = url.hostname.toLowerCase();
    url.hash = "";
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    const canonical = url.toString();
    const keyUrl = new URL(canonical);
    keyUrl.hostname = host;
    keyUrl.search = "";
    keyUrl.hash = "";
    return { url: canonical, key: keyUrl.toString().replace(/\/$/, "") };
  } catch {
    return null;
  }
}

export function validateDirectorySubmission(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok:false, error:"Please check the submitted information." };
  }
  if (typeof input.website_url !== "string" || !input.website_url.trim()) {
    return { ok:false, field:"website_url", error:"Enter your website URL." };
  }
  const normalized = normalizeWebsiteUrl(input.website_url);
  if (!normalized) {
    return { ok:false, field:"website_url", error:"Enter a valid HTTPS website address." };
  }
  const websiteName = typeof input.website_name === "string" ? input.website_name.trim().replace(/\s+/g," ") : "";
  if (websiteName.length < 2 || websiteName.length > 80) {
    return { ok:false, field:"website_name", error:"Website name must be between 2 and 80 characters." };
  }
  const category = typeof input.category === "string" ? input.category.trim() : "";
  if (!CATEGORY_SLUGS.has(category)) {
    return { ok:false, field:"category", error:"Choose one of the available categories." };
  }
  const description = typeof input.description === "string" ? input.description.trim().replace(/\r\n/g,"\n") : "";
  if (description.length < 40 || description.length > 600) {
    return { ok:false, field:"description", error:"Description must be between 40 and 600 characters." };
  }
  const contactEmail = typeof input.contact_email === "string" ? input.contact_email.trim().toLowerCase() : "";
  if (contactEmail.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contactEmail)) {
    return { ok:false, field:"contact_email", error:"Enter a valid contact email address." };
  }
  if (String(input.company_website || "").trim()) {
    return { ok:false, error:"Submission could not be accepted." };
  }
  if (input.confirmation !== true) {
    return { ok:false, field:"confirmation", error:"Please confirm that the information is accurate and that you are allowed to submit this website." };
  }
  return {
    ok:true,
    value:{
      website_url:normalized.url,
      url_key:normalized.key,
      website_name:websiteName,
      category_slug:category,
      description,
      contact_email:contactEmail
    }
  };
}
