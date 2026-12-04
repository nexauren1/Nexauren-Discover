# Nexauren Discover — Product architecture

## Product promise

Nexauren Discover helps people find useful and original creations, and gives creators a clear place to present their work. It is a discovery platform, not only an app store or a general-purpose social network.

The public catalogue should support:
- Apps and software (Android, iOS, desktop and web)
- Websites and online tools
- Games and interactive experiences
- Education, research and school projects
- Art, design, photography and animation
- Music, audio, video, books and writing
- Physical products, digital products, businesses and services

## Account model: one identity, two experiences

Use Firebase Authentication as the identity provider for both personal users and creators. A successful Firebase sign-in maps to one private `discoverUsers/{uid}` document using the Firebase UID as the stable user ID.

A creator is not a second, unrelated Firebase identity. A creator is a user who has an optional `creatorProfiles/{uid}` document linked to the same UID. The Flutter client accesses Firestore directly under Security Rules:
- `discoverUsers/{uid}` stores private account and preference data.
- `creatorProfiles/{uid}` stores an optional public creator profile.
- `discoveries/{id}` stores private drafts and approved public publications.
- `discoverUsers/{uid}/savedDiscoveries/{id}` stores each user's saved items.

The Cloudflare Worker is only a static Flutter Web host. It does not process application records.

### Onboarding choices

Present two clear entry paths:
1. **Personal account** — follow creators, save discoveries, review and comment, and manage interests.
2. **Creator account** — everything in a personal account, plus a public creator profile, publishing tools and creator analytics.

Both paths use Google or email/password sign-in. The Creator path creates the optional creator profile after authentication. A personal account can become a creator later without making a second email login or losing saved items.

This is a separation of roles, permissions and user experience—not duplicate identities. It avoids duplicate accounts and allows a creator to interact with the community as a normal user.

### Separate applications

- **Nexauren Discover**: public discovery experience.
- **Discover Creator**: dedicated creator workspace in a later application. It uses the same Firebase identity and creator profile; it is not a separate identity system.
- **Discover Admin**: private administration app. Access requires an existing server-side admin membership and permission checks. Never grant admin access merely because a client selects an "admin" option or sends a role in a request.

Firestore Security Rules reserve moderation and publishing writes for an administrator custom claim. Only a trusted Firebase Admin SDK environment may grant the `admin: true` claim. The client must never assign its own administrator role.

## Differentiating product ideas

Patterns observed in modern product-discovery communities include maker attribution, direct product links, feedback-led comments, draft-first submission, human curation and a permanent page for each launch. Nexauren should adapt these patterns to a broader catalogue rather than copy a daily voting leaderboard.

Recommended differentiators:
- **Collections:** let visitors save discoveries into named public or private collections such as "Tools for school", "Design inspiration" or "Open-source projects".
- **Creator story:** a short optional "Why I made this" block and a pinned creator response on each launch.
- **Launch calendar:** creators can announce a first release or a substantial update, schedule a future release, and keep a permanent history of versions and launch notes.
- **Community requests:** let users ask a focused question or suggest an improvement on a discovery page; creators can mark a response as answered.
- **Try-it-first labels:** show whether an item is live, beta, demo-only or coming soon. Do not present a prototype as available.
- **Trust markers:** show verification, ownership/rights confirmation and external-link status only when independently checked.
- **Comparison and alternatives:** allow a creator to link a discovery to competing or alternative products, with a neutral explanation. This can improve search utility without claiming one is objectively best.
- **Accessibility and low-data badges:** allow creators to disclose screen-reader support, language availability, offline support and approximate download size. These should be evidence-based fields, not self-awarded marketing badges.
- **Evergreen discovery:** keep category pages, creator profiles and updated project pages useful after a launch day has passed. This helps projects be found over time.
- **Editorial spotlights:** curated selections with a visible reason for selection and a clear label if sponsored. Do not sell ranking position disguised as organic relevance.

A launch checklist should require a working product or clearly marked preview, precise name/tagline, useful screenshots, a direct official link and one question asking for useful feedback. Never request paid votes or artificial engagement.

## Trust and moderation

Publication lifecycle:
1. Creator saves a draft.
2. Creator submits it.
3. Moderation checks the submission and media.
4. An approved publication becomes public and indexable.
5. A creator edit to an existing publication is reviewed before the public version is replaced.

Only approved, public, published discoveries and public creator profiles should be visible to anonymous visitors and search engines.

Add visible labels for:
- In development
- Beta
- Available
- Discontinued
- Updated recently

Do not invent ratings, download counts, installation counts, reviews, creator verification or popularity. Every metric must have a defined source and calculation.

## Discovery quality features

Recommended additions after core publishing works:
- Follow creators and a "From creators you follow" feed.
- Save to collections, not just a single favourites list.
- "Similar discoveries" based on category, tags and item type.
- "New creators" and "Recently updated" sections.
- Accessibility and platform filters (Android, iOS, web, desktop).
- Price filters (free, freemium, one-time, subscription).
- Language and country filters.
- Report a broken link, misleading description, impersonation or rights issue.
- Creator analytics for views, outbound clicks, favourites and comments.
- Transparent featured placement labels for any sponsored item.

## Data boundaries

- Firebase Authentication is the identity provider.
- Cloud Firestore is the application data source for users, creator profiles, discoveries, saved items, categories and community records.
- Firestore Security Rules are mandatory; public reads are restricted to approved public documents and private account records are owner-only.
- Cloud Storage for Firebase is the intended home for images and media, but it requires the Blaze pay-as-you-go plan. Keep uploads disabled until billing is deliberately enabled and budget alerts are configured.
- Android uses Firestore's default persistent offline cache. Web keeps the default memory-only cache to avoid retaining signed-in data on shared computers.
- Public feed reads are one-shot and paginated; do not add permanent listeners to the public catalogue.
- Cloudflare only hosts Flutter Web assets and a lightweight health endpoint. There is no D1 binding in the Worker.
- The detached legacy D1 database is not deleted. Any existing records must be exported and reviewed before a migration or deletion decision.
- Never put Firebase service-account private keys, Cloudflare API tokens or other private credentials in Flutter source, HTML or Git.

## Launch principles

1. Real data before decorative statistics.
2. Useful search and categories before recommendation algorithms.
3. Creator publishing and moderation before public growth campaigns.
4. Search-engine-readable public pages before broad SEO promotion.
5. Privacy, legal pages and abuse reporting before unrestricted public submissions.
