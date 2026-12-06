# Nexauren Discover — Product Hunt benchmark and product direction

**Research date:** 6 December 2026  
**Reference:** Product Hunt public platform and official maker guidance.  
**Purpose:** learn from proven discovery and launch patterns, then design a distinct experience for Nexauren Discover.

## What Product Hunt demonstrates

Product Hunt combines a public catalogue of products with a community launch ritual. A maker can present a product, invite people to try it, receive comments and feedback, and continue interacting after launch. Product pages remain useful after a launch rather than expiring with a daily leaderboard.

The most useful patterns observed are:

1. **A permanent product page.** A stable URL gives every project a home for its description, media, links, maker identity and community response.
2. **A launch moment.** A launch page and time-based discovery views make new projects easier to notice without making the permanent product page disposable.
3. **Maker presence.** Makers are visible and expected to answer questions, explain decisions and learn from feedback.
4. **Community response.** Reactions and comments create signals, but the discussion is also useful in its own right.
5. **Editorial discovery.** Categories, curated collections and featured products help people explore beyond whichever item has the most reactions.
6. **After-launch activity.** Feedback, follow-up posts and product updates make discovery a continuing relationship, not a one-day event.

Product Hunt's official guidance also discourages manipulation: paid or incentivised votes, fake accounts, vote exchanges, spam and asking people only to upvote are not healthy growth tactics.

## What Nexauren Discover should adopt

### 1. Keep the permanent Discovery page as the source of truth

Every approved discovery should have a durable, readable URL. The page should show:

- Name, concise value statement and category.
- One cover image and up to three genuine screenshots.
- A clear description of what it does, who it is for, and what makes it useful.
- One primary action and any relevant secondary links.
- The maker's name, profile and other published work.
- Ratings, useful reviews, comments and a way to report broken or misleading information.
- A visible history of meaningful updates when that feature is introduced.

A creator editing a published discovery should submit changes for review; the current approved version should remain public until the new version is approved.

### 2. Add a launch layer without turning Discover into a vote race

Recommended sections:

- **New discoveries:** recently approved projects.
- **Featured:** selected by editorial review, not merely raw reactions.
- **Popular this week:** a time-bounded view of genuine interest.
- **Recently updated:** products whose makers have shipped a meaningful update.
- **Collections:** themed groups such as Android productivity, student tools, design resources or Mozambican projects.

A launch can have a time window, while its permanent page remains the long-term reference. Re-launches should update the same discovery where appropriate rather than create duplicate pages.

### 3. Make feedback useful to makers

A review should help a maker improve. Provide structured prompts such as:

- What worked well?
- What was confusing?
- What should be improved next?

Keep a simple rating, but do not treat a high star average as proof of product quality. Show the number of reviews and their distribution beside the average.

### 4. Give makers a real workspace

Creator Studio should eventually contain:

- Drafts, submissions, published discoveries and requested changes.
- One-click copying of the public URL after approval.
- Image and link management.
- Private performance analytics and GA4 connection at creator-profile level.
- Comments and review notifications.
- Product update posts and a public changelog.
- A lightweight launch checklist and launch guide.
- Data export and account controls.

The analytics dashboard must distinguish measured events from estimates. Do not invent installs: count an install only when a reliable install/download link event is measured, and label outbound clicks separately.

### 5. Rank for usefulness, not just likes

Do not copy a vote-only leaderboard. A defensible first model can consider:

- Recency and approved publication status.
- Distinct visitors, not just repeated page refreshes.
- Outbound link interest.
- Saves and follows.
- Quality and recency of community feedback.
- Editorial featuring and category relevance.

Apply decay over time so older discoveries do not remain permanently dominant. Cap or discount bursts from the same account/device, investigate suspicious patterns, and retain a manual moderation route. The exact formula should remain adjustable and should be tested against abuse before being treated as a public ranking.

## What Nexauren should do differently

Nexauren Discover should serve more than software launches. Its categories can represent apps, websites, games, education, science, creative work, books, music, services and independent projects. That broader scope can become a strength if each discovery type asks for the right information.

Differentiators worth building:

- **Project evolution:** a public sequence of meaningful updates, not only a launch-day snapshot.
- **Learning through making:** creators can explain a problem, experiment, result and next step.
- **Local-to-global discovery:** a project from Mozambique can be found locally and internationally through clear language, category and country metadata.
- **Useful collections:** curated pathways such as “Tools for students” or “Projects built in Mozambique”.
- **Creator transparency:** clear maker identity, external links, publication status and honest limitations.
- **Accessible mobile-first publishing:** small images, a simple editor, clear progress and a low-data public feed.

The design should retain Nexauren's own visual identity: midnight surfaces, cyan highlights, violet gradients, rounded cards and a responsive mobile experience. Product Hunt is a product reference, not a visual template to copy.

## Recommended delivery order

### Phase 1 — trust and working foundations

Fix publication, edit, deletion, image upload and cleanup, creator ownership, analytics privacy, stable public URLs, unique page metadata, sitemap generation, and mobile layout. Verify the full journey with a real creator account before expanding features.

### Phase 2 — maker feedback loop

Improve reviews and comments, add notifications, allow creators to respond, and add a small “What's new” update stream to each discovery. Add report and moderation handling before scaling the community.

### Phase 3 — better discovery

Add curated collections, recently updated projects, category-specific browsing, and a weekly popular view with abuse-resistant ranking. Keep editorial featuring separate from popularity.

### Phase 4 — maker growth

Add launch checklists, optional launch dates, public maker guides, performance comparisons over time and data exports. Only introduce comparisons when enough real activity exists to make them meaningful.

## Success measures

Measure real outcomes rather than vanity totals:

- Published discoveries that have a complete, working public page.
- Creator return rate and meaningful update frequency.
- Discovery views, unique visitors, outbound clicks and saves.
- The share of visits that reach a useful destination.
- Helpful reviews and maker replies.
- Broken links, removal requests, spam and suspicious engagement.
- Search impressions and clicks by discovery, category and creator page.

## Research references

- Product Hunt public platform: https://www.producthunt.com/
- Product Hunt maker guidance and help resources: https://help.producthunt.com/
- Nexauren Discover technical SEO plan: `docs/SEO_AND_LOCALIZATION.md`

This benchmark is a product-design synthesis, not a claim that Product Hunt's private ranking algorithm or internal analytics are known.
