# Nexauren Discover — research notes

Research reviewed on 4 December 2026. These notes inform product decisions; they do not imply that every feature is already built.

## Product-discovery patterns worth adapting

Product Hunt's current Help Center describes a community in which makers share what they build, visitors discover new launches, and people interact through upvotes, comments and the makers. It also describes a permanent product page for each launch, draft-first creation, direct links, launch tags and a checklist requiring a clear name, tagline, description and gallery. Its guidance emphasizes plain-language explanations and a product that actually works before launch.

Nexauren should adapt the useful patterns without becoming a clone:
- Keep a permanent page for every approved discovery, not only a one-day launch card.
- Attribute the maker and contributors clearly.
- Let a creator draft and preview a listing before submission.
- Ask for a useful, specific feedback question instead of asking for votes.
- Keep the public project page updated with release notes and availability status.
- Use human/editorial curation for spotlights and explain why an item is featured.
- Do not sell undisclosed ranking or allow paid votes.

Sources:
- Product Hunt Help Center, “How Product Hunt works” (2 November 2026): https://help.producthunt.com/en/articles/17734306-1-how-product-hunt-works
- Product Hunt Help Center, “Build your product page” (1 November 2026): https://help.producthunt.com/en/articles/17834537-4-build-your-product-page
- Product Hunt Help Center, “What kind of products get featured”: https://help.producthunt.com/en/articles/17734341-2-what-kind-of-products-get-featured

## Proposed Nexauren-specific features

1. **Project passports:** standardized facts such as platform, language, country/market, pricing model, release status and last verified update.
2. **Collections:** public or private lists for schools, creators, software stacks, hobbies and workflows.
3. **Launch and update pages:** allow a maker to announce a first release or major update and keep a permanent changelog.
4. **Try-it-first statuses:** clearly separate live, beta, demo, coming-soon and discontinued entries.
5. **Creator Q&A:** one focused question per discovery with a creator answer marked as helpful or resolved.
6. **Alternative links:** let a listing explain its alternatives without making unsupported “best” claims.
7. **Accessibility and low-data information:** disclose offline mode, supported languages, accessibility, approximate APK/download size and connection requirements as factual attributes.
8. **Trust checks:** report broken URLs, impersonation, spam, malware and rights violations; show verification only after an actual check.
9. **Editorial collections:** thematic collections such as tools for students or open-source projects, each with original explanatory copy.
10. **Evergreen update alerts:** notify a follower when a followed creator publishes or meaningfully updates an item.

Initial implementation should prioritize project passports, statuses, collections and changelogs after the existing feed, identity and publishing flows work.

## SEO research and technical decisions

Google Search Central documents that an app-shell page may return HTML without the actual content, leaving Google to queue it for JavaScript rendering. Google recommends server-side rendering or pre-rendering where possible because it helps people and crawlers and supports crawlers that do not execute JavaScript. For Nexauren, public creator and discovery URLs therefore need real route-specific HTML—not only a generic Flutter shell.

Google Search Central also says:
- It ignores the `meta name="keywords"` tag.
- It derives title links from the HTML title, visible main title/headings, prominent content, link text and structured data.
- Page descriptions should be unique and accurately describe the page.
- Internationalized pages should use distinct locale URLs and appropriate `hreflang`; IP-based forced redirects should be avoided.

Sources:
- JavaScript SEO basics: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
- Special meta tags and unsupported tags: https://developers.google.com/search/docs/crawling-indexing/special-tags
- Title links: https://developers.google.com/search/docs/appearance/title-link
- Snippets: https://developers.google.com/search/docs/appearance/snippet
- Multilingual and multi-regional sites: https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites/

## Language strategy

The ten target languages were selected using 2026 total-speaker reach as one input (native plus second-language speakers): English, Mandarin Chinese, Hindi, Spanish, Modern Standard Arabic, French, Bengali, Portuguese, Indonesian and Urdu. This is not a ranking of likely Nexauren customers. Translation quality, creator supply, search demand and operating costs determine rollout order.

Reference: Visual Capitalist's 2026 summary of Ethnologue data: https://www.visualcapitalist.com/ranked-the-worlds-most-spoken-languages-in-2026/

Start with complete Portuguese and English interfaces. Add other languages only when translations are reviewed by fluent speakers. Arabic and Urdu require full right-to-left layout checks. Keep user-created descriptions in their original language unless a reviewed translation exists.
