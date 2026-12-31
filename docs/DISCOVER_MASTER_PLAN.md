# NEXAUREN DISCOVER
## Master Product Plan — Complete Product, UX, Design and Engineering Specification

**Document version:** 2.0  
**Status:** Master specification / planning baseline  
**Product:** Nexauren Discover  
**Canonical domain:** discover.nexaurenstory.com  
**Repository:** nexauren1/Nexauren-Discover  
**Working branch:** master-plan/discover-platform-v2-20261231  
**Design direction:** Premium Editorial + Modern SaaS  
**Frontend:** HTML5 + CSS3 + Vanilla JavaScript ES Modules  
**Backend:** Cloudflare Workers  
**Database:** Cloudflare D1  
**Object storage:** Cloudflare R2  
**Payments:** PayPal Checkout + server-side verification + webhooks

---

# 0. Repository and rebuild rules

This rebuild branch was created from the repository's default branch, **main**, and not from **develop**.

The previous develop branch is not a source for this rebuild. Do not copy, cherry-pick, merge, port, or reuse its HTML, CSS, JavaScript, components, layouts, assets, or implementation decisions.

The new implementation must be authored from this specification. Existing main-branch files are not automatically approved as implementation references; inspect and independently validate any shared asset, configuration or integration before considering it.

Do not merge this branch into main until the product owner has reviewed the design, functionality, security and deployment behavior.

**Important repository note:** this GitHub integration supports branch creation and file commits but does not expose a branch-delete operation. The old develop branch has therefore not been deleted by this operation. Keep it isolated and do not use it. Delete it separately through GitHub's branch management once browser-based GitHub access is connected.

---

# 1. Product vision

Nexauren Discover is a global digital discovery platform where people find useful products, tools, applications, businesses, services, startups, creators and ideas.

The platform has two central audiences:

1. **Discoverers:** visitors and registered users looking for relevant, useful and trustworthy things.
2. **Owners:** founders, creators and businesses that want to publish their products, build visibility and promote approved listings.

The internal platform team operates moderation, categories, editorial collections, campaigns, payments and platform settings.

## 1.1 Product objectives

- Make product discovery fast, useful and enjoyable.
- Give smaller and newer products a fair opportunity to be discovered.
- Let owners submit, manage and improve listings.
- Offer paid promotional campaigns with transparent terms.
- Provide owners with useful, clearly defined performance analytics.
- Build trust through moderation, transparent sponsored labels and accurate information.
- Encourage return visits through saved items, collections, following and relevant updates.
- Build a scalable platform that can evolve without a frontend rewrite.

## 1.2 Product principles

- Useful discovery before monetization.
- Editorial quality instead of a generic directory appearance.
- Real information instead of fabricated ratings, statistics or testimonials.
- Clear distinction between organic discovery and sponsored placement.
- Secure, server-verified payment workflows.
- Excellent mobile experience.
- Accessible interactions.
- Small, understandable and maintainable implementation.
- Never ship a visual placeholder as a finished page.

## 1.3 Product positioning

**Primary promise:** Discover something better.

**Supporting message:** Explore useful products, innovative tools, new businesses and ideas worth discovering.

**Owner promise:** Give your product a place to be discovered, understood and promoted.

---

# 2. Product architecture

The platform consists of four connected experiences.

## 2.1 Public Discover

The public-facing product discovery experience. It must work for anonymous visitors as well as registered users.

Core capabilities:
- Home and editorial discovery.
- Explore catalogue.
- Search and filters.
- Categories.
- Listing detail pages.
- Trending and popular content.
- Curated collections.
- Public creator and owner profiles.
- Shareable listing URLs.

## 2.2 User Account

The personal experience for discoverers.

Core capabilities:
- Registration and login.
- Interest onboarding.
- Saved listings.
- Personal collections.
- Following owners and categories.
- Notifications.
- Profile and privacy controls.
- Personalization preferences.

## 2.3 Owner Studio

A dedicated workspace for owners.

Core capabilities:
- Owner overview.
- Listing creation and management.
- Listing submission and moderation status.
- Campaign creation and management.
- Budget and payment history.
- Performance analytics.
- Business/profile settings.

## 2.4 Platform Administration

A restricted internal workspace.

Core capabilities:
- User and role management.
- Listing moderation.
- Category management.
- Editorial collection management.
- Campaign review and control.
- Payment inspection.
- Reports and abuse handling.
- Audit logs.
- Platform configuration.

## 2.5 Commercial model

Initial revenue model:
- Paid promotional campaigns.
- Optional premium services or packages, only after their value and terms are defined.

Initial payment assumption:
- Campaign payments are made to Nexauren for promotional services.
- The platform is not initially a wallet, escrow service, marketplace payout system or third-party fund distribution platform.
- Do not introduce owner payouts, commissions, split settlement or stored balances without a separately reviewed commercial and payment architecture.

Campaign pricing, currencies, minimum budgets, fees, taxes and refund policies must be configurable and approved before live sales begin.

---

# 3. Visual identity and design system

## 3.1 Art direction

**Premium Editorial + Modern SaaS.**

The design should combine:
- An editorial discovery homepage.
- Refined product photography.
- A clear information hierarchy.
- A polished software interface.
- A professional workspace for owners.
- Restrained color and motion.
- Carefully composed layouts.

The product must not resemble a generic dashboard template or a collection of identical cards.

Avoid:
- Neon effects on every element.
- Gradients used without purpose.
- Excessive glassmorphism.
- Oversized shadows.
- Randomly colored cards.
- Inconsistent spacing.
- Generic stock-dashboard layouts.
- Repeated identical section compositions.
- Decorative controls that do nothing.
- Dense typography and cramped mobile screens.

## 3.2 Color tokens

### Foundation colors

| Token | Hex | Purpose |
|---|---|---|
| Midnight | #0B0E14 | Global page background |
| Deep Navy | #101722 | Navigation and sidebars |
| Surface | #151E2B | Cards and content surfaces |
| Elevated | #1C2736 | Menus, dropdowns and elevated panels |
| Border | #2B394B | Dividers and outlines |
| Text Primary | #F4F7FB | Main text |
| Text Secondary | #A5B1C2 | Supporting text |
| Text Muted | #77869B | Low-emphasis labels |

### Brand and state colors

| Token | Hex | Purpose |
|---|---|---|
| Discover Blue | #7394FF | Primary action and active state |
| Aqua | #42D8C2 | Select positive highlights |
| Violet | #AC88FF | Premium and special features |
| Success | #48C995 | Confirmed success |
| Warning | #F2B963 | Pending and warning states |
| Danger | #F07180 | Errors and destructive actions |
| Information | #79B8FF | Informational states |

### Color rules

1. Discover Blue is the primary interaction color.
2. Aqua is an accent, not a second primary color.
3. Violet identifies selected premium or special functionality.
4. Success, warning and danger colors communicate real states only.
5. Use neutral surfaces for most cards.
6. Maintain accessible text contrast.
7. Do not color entire sections merely for decoration.
8. Define colors centrally as CSS custom properties.

## 3.3 Typography

Primary heading family: **Manrope**.  
Body and interface family: **Inter**.  
Numerical data: Inter with tabular numerals.

Weights:
- 400 Regular.
- 500 Medium.
- 600 Semibold.
- 700 Bold.
- 800 Extra Bold.

Desktop scale:
- Display: 44–60px.
- Page title: 32–40px.
- Section title: 22–28px.
- Card title: 16–20px.
- Body: 14–16px.
- Secondary: 12–14px.
- Micro label: 11–12px.

Use a fluid type scale on smaller screens. Do not make every heading large.

## 3.4 Spacing and layout

Base spacing unit: 4px.

Approved spacing scale:
4, 8, 12, 16, 20, 24, 32, 40, 48, 64 and 80px.

Layout rules:
- Desktop content maximum: 1440px.
- Desktop grid: 12 columns.
- Desktop horizontal padding: 32–48px.
- Tablet padding: 24px.
- Mobile padding: 16px.
- Default card radius: 16px.
- Modal radius: 20px.
- Input and button radius: 10–12px.
- Standard border: 1px solid #2B394B.
- Use shadows sparingly.

## 3.5 Responsive breakpoints

- Small mobile: 320–374px.
- Mobile: 375–767px.
- Tablet: 768–1023px.
- Desktop: 1024–1439px.
- Large desktop: 1440px and above.

Requirements:
- No horizontal page overflow.
- No overlapping controls.
- No clipped headings or cards.
- Touch targets should be approximately 44×44px or larger.
- Tables must transform into usable mobile layouts.
- Desktop sidebars become drawers or compact navigation.
- Forms, dialogs and date selectors must fit mobile screens.
- Preserve readable spacing on narrow devices.

## 3.6 Iconography and illustration

Use one consistent icon family and consistent stroke weight. Icons must have accessible names where they are interactive.

Use product screenshots, genuine logos and editorial imagery when available and authorized. Do not create fake logos, fake interface screenshots or misleading product imagery. Empty and onboarding states may use simple original illustrations or restrained icon compositions.

## 3.7 Motion

Motion should communicate feedback, not decorate every element.

Approved motion range:
- Button hover: 160ms.
- Card hover: 180ms.
- Dropdown: 160ms.
- Modal: 200ms.
- Page transitions: 200–240ms.

Use restrained opacity, small translations and subtle image transitions. Respect prefers-reduced-motion. Avoid continuous animation.

---

# 4. Button and interaction system

Every button must be functional and have a clear purpose.

## 4.1 Primary button

- Background: #7394FF.
- Text: #0B0E14.
- Weight: 600.
- Height: 46–48px.
- Horizontal padding: 20px.
- Radius: 11px.
- Use for the most important action on a page.

Examples: Create Campaign, Publish Listing, Continue, Save Changes, Confirm.

## 4.2 Secondary button

- Transparent or neutral surface.
- Border: #40516A.
- Text: #F4F7FB.
- Height: 44–48px.
- Radius: 11px.

Examples: View Details, Preview, Back.

## 4.3 Soft button

- Background: #1C2736.
- Text: #F4F7FB.
- No prominent border.
- Used for filters and low-priority actions.

## 4.4 Ghost button

- Transparent.
- No permanent border.
- Text: #AFC4FF.
- Used for Cancel, Dismiss and low-priority navigation.

## 4.5 Destructive button

- Background: #542A35.
- Text: #FFB4BD.
- Used for Delete, Remove and irreversible actions.
- Require confirmation for destructive operations.

## 4.6 Icon button

- 40–44px target.
- Centered icon.
- Accessible label.
- Tooltip on desktop.
- Visible hover, focus and pressed states.

## 4.7 Required states

Every interactive component must support:
- Default.
- Hover.
- Pressed.
- Focus-visible.
- Disabled.
- Loading.
- Success or error feedback where relevant.

Loading buttons must prevent repeated submission. Never show success until the server confirms the operation.

---

# 5. Global navigation and layout shells

## 5.1 Public navigation

Left:
- Discover mark and wordmark.

Main:
- Home.
- Explore.
- Categories.
- Trending.
- Collections.

Right:
- Search.
- Saved.
- Notifications.
- Profile or Sign In.

Behavior:
- Sticky header.
- Subtle bottom border.
- Controlled background opacity.
- Active route indicator.
- Account dropdown.
- Mobile navigation drawer.
- Keyboard accessible.

## 5.2 Owner Studio shell

Desktop sidebar width: approximately 248px.  
Collapsed width: approximately 76px.

Sections:

**WORKSPACE**
- Overview.
- My Listings.
- Campaigns.
- Analytics.

**FINANCIAL**
- Billing.
- Payment History.

**ACCOUNT**
- Settings.
- Help.

Mobile:
- Drawer or compact menu.
- Clear current-page indication.
- No persistent oversized sidebar.

## 5.3 Admin shell

**OVERVIEW**
- Dashboard.
- Activity.

**PLATFORM**
- Users.
- Listings.
- Categories.
- Collections.

**OPERATIONS**
- Campaigns.
- Payments.
- Reports.
- Moderation.

**CONFIGURATION**
- Platform Settings.
- Admin Access.

Admin navigation must only render for authorized roles, and every API action must independently enforce permissions.

---

# 6. Complete page inventory and page specifications

There are 37 defined pages or route groups. Dynamic routes use IDs or slugs and are not separate hard-coded pages for every record.

## A. Public Discover

### Page 01 — Home
**Route:** /

Purpose: main discovery and editorial entry point.

Sections:
1. Public navbar.
2. Hero headline and description.
3. Main search field.
4. Featured editorial story.
5. Trending Now.
6. Explore by Category.
7. Recommended for You.
8. Recently Launched.
9. Popular Collections.
10. Owner invitation.
11. Footer.

Hero copy:
- Headline: Discover something better.
- Description: Explore useful products, innovative tools, new businesses and ideas worth discovering.
- Primary action: Explore Discover.
- Secondary action: Submit Your Product.
- Search placeholder: Search tools, products, businesses and ideas...

Behavior:
- Anonymous visitors can explore.
- Registered users receive preference-aware discovery.
- Search suggestions appear while typing.
- Sections load independently where appropriate.
- Empty states show helpful alternatives.
- Homepage must feel editorial, not like a generic product grid.

### Page 02 — Explore
**Route:** /explore

Purpose: browse the full catalogue.

Layout:
- Page heading and introduction.
- Category shortcuts.
- Filter bar or desktop filter rail.
- Sort selector.
- Responsive listing grid.
- Pagination or progressive loading.

Filters:
- Category.
- Listing type.
- Date added.
- Popularity.
- Tags.
- Verification status, only if a real verification process exists.

Sort:
- Recommended.
- Trending.
- Newest.
- Most Popular.

Listing card:
- Cover image.
- Name.
- Category.
- Short description.
- Optional verified status.
- Save action.
- View details action.

### Page 03 — Search
**Route:** /search

Purpose: search across Discover.

Functionality:
- Search input.
- Live suggestions with debounce.
- Recent searches.
- Popular searches only when based on real data.
- Category suggestions.
- Grouped results.
- Filters and sorting.
- Empty, loading and error states.

Searchable types:
- Products.
- Tools.
- Businesses.
- Applications.
- Services.
- Collections.
- Creators.

Use safe server-side query handling, pagination and indexed fields.

### Page 04 — Categories
**Route:** /categories

Purpose: category directory.

Initial category candidates:
- Technology.
- AI.
- Business.
- Design.
- Productivity.
- Finance.
- Education.
- Marketing.
- Lifestyle.
- Creative Tools.
- Development.
- Mobile Apps.
- E-commerce.
- Health and Wellness.

Each category:
- Name.
- Description.
- Icon or cover image.
- Listing count when available.
- Link to category detail.

Do not show fabricated listing counts.

### Page 05 — Category Detail
**Route:** /category/:slug

Sections:
- Category hero.
- Description.
- Popular listings.
- Trending listings.
- Recently added.
- Filters.
- Related categories.

### Page 06 — Listing Detail
**Route:** /item/:slug

Purpose: the canonical detail page for a product, tool, app, business or service.

Sections:
1. Breadcrumb.
2. Cover image.
3. Logo.
4. Name and category.
5. Short description.
6. Primary external website action.
7. Save and Share actions.
8. Image gallery.
9. Full description.
10. Key features.
11. Tags.
12. Owner information.
13. Reviews, only when enabled and moderated.
14. Product updates.
15. Similar listings.

Functions:
- Visit website.
- Save or unsave.
- Share.
- Follow owner.
- Report listing.
- View gallery.
- Submit review if eligible.
- Open related listings.

External links must be validated and protected. Do not fabricate ratings, reviews, testimonials or owner verification.

### Page 07 — Trending
**Route:** /trending

Sections:
- Trending today.
- Trending this week.
- Trending this month.
- Fast-growing categories.
- Popular new listings.

Ranking must use actual platform activity, time windows and anti-abuse controls. Repeated automated requests must not inflate rankings. Publish a clear definition of popularity where appropriate.

### Page 08 — Collections
**Route:** /collections

Purpose: curated discovery sets.

Example editorial themes:
- Best Tools for Small Businesses.
- AI Tools Worth Exploring.
- Useful Tools for Entrepreneurs.
- New Products This Week.
- Resources for Independent Creators.

Collection card:
- Cover.
- Title.
- Short description.
- Listing count.
- Curator.
- View action.

### Page 09 — Collection Detail
**Route:** /collection/:slug

Sections:
- Cover.
- Title.
- Description.
- Curator.
- Included listings.
- Related collections.
- Share action.

### Page 10 — Saved
**Route:** /saved

Purpose: personal saved-listing library.

Functions:
- Save and unsave.
- Search saved items.
- Sort and filter.
- Create personal collections.
- Remove saved items.

Requires authentication. Anonymous visitors may be invited to sign in.

### Page 11 — Following
**Route:** /following

Show:
- Followed owners.
- Followed businesses.
- Followed categories.
- Recent updates from followed entities.

### Page 12 — Notifications
**Route:** /notifications

Types:
- Product update.
- Followed owner update.
- Moderation status.
- Campaign event.
- Payment status.
- Account and security alert.
- Platform announcement.

Functions:
- Read/unread.
- Mark all as read.
- Notification preferences.
- Deep links to relevant records.

Avoid spam and unnecessary notifications.

### Page 13 — Public User Profile
**Route:** /u/:username

Show:
- Avatar.
- Display name.
- Username.
- Biography.
- Website.
- Joined date.
- Public collections.
- Public listings where owner.
- Follow action.

Profile privacy settings determine what is public.

### Page 14 — Pricing
**Route:** /pricing

Purpose: explain promotional services and any approved plans.

Show:
- Packages or campaign options.
- Features and limitations.
- Price and currency.
- Billing conditions.
- FAQ.
- Purchase or campaign action.

All prices must come from server-controlled configuration. No hard-coded commercial promise in the frontend.

### Page 15 — About
**Route:** /about

Sections:
- Discover mission.
- Platform overview.
- Who can use it.
- How discovery works.
- Why owners publish.
- Contact and support.

## B. Owner Studio

### Page 16 — Studio Overview
**Route:** /studio

Purpose: primary owner dashboard.

Sections:
- Studio sidebar.
- Account header.
- Welcome area.
- Quick actions.
- Performance metrics.
- Activity graph.
- Top listings.
- Active campaigns.
- Recent events.

Metrics:
- Impressions.
- Listing views.
- External clicks.
- Saves.

Show date range and comparison period. All figures must come from validated analytics data.

### Page 17 — My Listings
**Route:** /studio/listings

Show:
- Cover.
- Listing name.
- Category.
- Status.
- Impressions.
- Clicks.
- Last updated.
- Action menu.

Statuses:
- Draft.
- Pending Review.
- Published.
- Rejected.
- Paused.
- Archived.

Actions:
- Edit.
- Preview.
- Promote.
- Pause.
- Archive.
- Delete.

Every action must verify ownership on the server. Confirm destructive actions.

### Page 18 — Create Listing
**Route:** /studio/listings/new

Use a multi-step wizard.

Step 1 — Basic Information:
- Name.
- Listing type.
- Category.
- Short description.
- Full description.

Step 2 — Media:
- Logo.
- Cover image.
- Gallery images.

Step 3 — Details:
- Website.
- Features.
- Tags.
- Optional social links.
- Additional information.

Step 4 — Preview:
- Render the public listing preview.

Step 5 — Submission:
- Save draft.
- Submit for moderation.

Requirements:
- Autosave.
- Inline validation.
- Upload progress.
- File type and size checks.
- Unsaved-changes warning.
- Recoverable draft state.

### Page 19 — Edit Listing
**Route:** /studio/listings/:id/edit

Functions:
- Load existing listing data.
- Edit permitted fields.
- Replace media.
- Save draft.
- Preview.
- Resubmit for moderation where necessary.

### Page 20 — Campaigns
**Route:** /studio/campaigns

Display:
- Draft.
- Pending Payment.
- Pending Review.
- Scheduled.
- Active.
- Paused.
- Completed.
- Rejected.
- Cancelled.
- Expired.

Each campaign shows:
- Campaign name.
- Promoted listing.
- Budget.
- Confirmed spent amount.
- Start and end dates.
- Status.

### Page 21 — Create Campaign
**Route:** /studio/campaigns/new

Wizard:

Step 1 — Select Listing:
Choose an eligible published listing owned by the current user.

Step 2 — Objective:
- Visibility.
- Website Traffic.
- Discovery.

Step 3 — Audience:
- Eligible categories.
- Supported regions.
- Optional interests.

Step 4 — Placement:
- Featured Discovery.
- Category Promotion.
- Sponsored Discovery Placement.

All paid placement must be visibly labeled Sponsored.

Step 5 — Budget:
- User-selected total budget.
- Currency.
- Minimum and maximum limits.
- Campaign duration.
- Fees and taxes where applicable.
- Delivery estimate only where supported by a validated model.

Step 6 — Schedule:
- Start date.
- End date.
- Schedule validation.

Step 7 — Review:
Show the complete campaign summary and terms.

Step 8 — Payment:
Proceed to secure PayPal checkout.

Never promise guaranteed impressions or clicks without a reliable delivery model and clear terms.

### Page 22 — Campaign Detail
**Route:** /studio/campaigns/:id

Show:
- Status.
- Total budget.
- Confirmed spend.
- Remaining budget if the delivery model supports it.
- Start and end dates.
- Impressions.
- Clicks.
- CTR.
- Performance graph.
- Promoted listing.
- Campaign settings.

Actions:
- Pause.
- Resume.
- Edit eligible settings.
- View payment.
- Contact support.

### Page 23 — Analytics
**Route:** /studio/analytics

Metrics:
- Impressions.
- Unique impressions where measurable.
- Listing views.
- External clicks.
- Click-through rate.
- Saves.
- Campaign performance.

Date ranges:
- Last 7 days.
- Last 30 days.
- Last 90 days.
- Custom range.

Include:
- Performance trends.
- Top listings.
- Campaign comparison.
- Daily activity.
- Export when supported.

Metric definitions must be available. Do not present estimates as actuals.

### Page 24 — Billing
**Route:** /studio/billing

Show:
- Payment overview.
- Campaign funding history.
- Transactions.
- Invoices or receipts where applicable.
- Billing profile.
- Payment information.

Do not store card details unnecessarily.

### Page 25 — Payment History
**Route:** /studio/payments

Columns:
- Transaction ID.
- Campaign.
- Amount.
- Currency.
- Payment provider.
- Status.
- Date.
- Receipt reference.

Statuses:
- Pending.
- Approved.
- Captured.
- Failed.
- Refunded.
- Partially Refunded.
- Cancelled.

### Page 26 — Studio Settings
**Route:** /studio/settings

Sections:
- Profile.
- Business information.
- Website.
- Notification preferences.
- Security.
- Account preferences.
- Connected integrations.

Support account deletion and data export in accordance with platform policy and applicable law.

## C. Authentication, checkout and support

### Page 27 — Sign In
**Route:** /login

Fields:
- Email.
- Password.

Functions:
- Sign in.
- Forgot password.
- Create account.
- Clear validation.
- Safe error feedback.
- Secure session handling.

### Page 28 — Create Account
**Route:** /register

Fields:
- Name.
- Email.
- Password.
- Password confirmation.
- Terms acceptance.

Include email verification and abuse controls. Avoid disclosing whether an email is already registered through unsafe error behavior.

### Page 29 — Forgot Password
**Route:** /forgot-password

Workflow:
1. Enter email.
2. Send recovery link.
3. Validate one-time token.
4. Set new password.
5. Invalidate used token and relevant sessions.

### Page 30 — Onboarding
**Route:** /welcome

Steps:
1. Welcome.
2. Select interests.
3. Select categories.
4. Select preferred content types.
5. Optional profile setup.
6. Enter Discover.

Allow users to skip optional steps.

### Page 31 — Checkout
**Route:** /checkout/:campaign

Show:
- Campaign summary.
- Promoted listing.
- Budget.
- Currency.
- Applicable fees and taxes.
- Final amount.
- Payment provider.
- Terms.
- PayPal action.

Payment flow:
1. Owner confirms campaign.
2. Client sends campaign reference to backend.
3. Backend verifies ownership and campaign eligibility.
4. Backend retrieves authoritative price and currency.
5. Backend creates PayPal order.
6. Client receives safe approval information.
7. Owner approves payment with PayPal.
8. Backend captures or verifies the order.
9. PayPal webhook independently confirms event state.
10. Backend records the payment idempotently.
11. Campaign enters the correct next state.

A browser redirect to a success URL is not proof of payment.

Never trust a price or currency supplied by the browser.

### Page 32 — Payment Success
**Route:** /payment/success

Show:
- Transaction reference.
- Verified payment status.
- Campaign reference.
- Amount and currency.
- Next steps.

Query the backend for authoritative status. If still processing, show Pending rather than success.

### Page 33 — Payment Cancelled
**Route:** /payment/cancelled

Show:
- Payment was cancelled or not completed.
- Current campaign state.
- Retry option where valid.
- Return to Studio.

Cancellation is not successful payment.

### Page 34 — Help Center
**Route:** /help

Include:
- Help search.
- FAQs.
- Account help.
- Publishing help.
- Campaign help.
- Payment help.
- Contact support.

### Page 35 — Privacy Policy
**Route:** /privacy

Explain:
- Data collected.
- Purposes.
- Cookies.
- Analytics.
- Retention.
- Third-party services.
- User rights.
- Contact details.

Obtain legal review before production.

### Page 36 — Terms of Service
**Route:** /terms

Explain:
- Platform use.
- User responsibilities.
- Listing requirements.
- Campaign conditions.
- Payments.
- Refund and cancellation policies.
- Moderation.
- Intellectual property.
- Suspension.
- Limitations.
- Disputes.

Obtain legal review before production.

## D. Administration

### Page 37 — Admin Dashboard and Administration
**Route:** /admin

This route group contains the restricted internal administration experience.

Dashboard:
- Registered users.
- Published listings.
- Pending listings.
- Active campaigns.
- Confirmed payments.
- Recent platform activity.

User management:
- Search and inspect users.
- Assign permitted roles.
- Suspend accounts.
- Review reports.

Listing management:
- Review submissions.
- Approve.
- Reject with reason.
- Request changes.
- Pause.
- Archive.

Category management:
- Create.
- Edit.
- Reorder.
- Disable or archive.

Collection management:
- Create collections.
- Add and remove listings.
- Publish and unpublish.

Campaign management:
- Review.
- Inspect targeting and placement.
- Approve eligible campaigns.
- Pause or reject.
- Investigate delivery issues.

Payment management:
- View transaction records.
- Inspect provider references.
- Track refunds.
- Investigate discrepancies.

Report management:
- Review user reports.
- Record actions.
- Maintain moderation history.

Admin security:
- Role-based access control.
- Restricted admin APIs.
- Audit logs.
- Session protection.
- No public admin access.
- No unverified manual marking of payments as paid.

---

# 7. Discovery and retention features

Build retention through useful functionality, not manipulative patterns.

## 7.1 Personalized discovery

Use:
- Selected interests.
- Followed categories.
- Saved listings.
- Relevant interaction history.

Provide preference controls and a way to reset personalization.

## 7.2 Collections

Allow users to organize listings into personal collections. Public collections may be shared; private collections remain private.

## 7.3 Following

Users may follow owners, businesses and categories.

## 7.4 Product updates

Owners may publish updates to eligible listings. Followers can receive relevant notifications.

## 7.5 Similar discoveries

Recommend related listings using categories, tags and validated relationships.

## 7.6 Editorial collections

The internal team may curate themes and featured selections.

## 7.7 Reporting

Users may report misleading, unsafe, impersonating or inappropriate content. Reports go to moderation.

## 7.8 Sharing

Support:
- Copy link.
- Native Web Share API when available.
- Social share URLs.
- Stable canonical listing URLs.

## 7.9 Notification controls

Notifications must be relevant, rate-limited and configurable. Users must be able to turn off non-essential categories.

---

# 8. Reusable component library

Create reusable components with consistent markup and documented states.

Core components:
1. Public Navbar.
2. Owner Sidebar.
3. Admin Sidebar.
4. Footer.
5. Primary Button.
6. Secondary Button.
7. Soft Button.
8. Ghost Button.
9. Destructive Button.
10. Icon Button.
11. Search Input.
12. Text Input.
13. Textarea.
14. Select.
15. Checkbox.
16. Radio Group.
17. Filter Chip.
18. Tabs.
19. Dropdown.
20. Modal.
21. Drawer.
22. Toast.
23. Tooltip.
24. Pagination.
25. Listing Card.
26. Featured Listing Card.
27. Category Card.
28. Collection Card.
29. Metric Card.
30. Chart Container.
31. Campaign Card.
32. Status Badge.
33. Avatar.
34. Image Gallery.
35. Empty State.
36. Loading Skeleton.
37. Error State.
38. Confirmation Dialog.
39. Breadcrumb.
40. Date Selector.
41. Budget Selector.
42. Form Field and Validation Message.

Component rules:
- Reusable HTML structure.
- Centralized CSS tokens.
- Clear state classes.
- Semantic markup.
- Keyboard accessibility.
- Responsive behavior.
- No decorative, inert controls.
- Components must not assume data they do not receive.

---

# 9. Listing card specification

A standard listing card contains:
- Cover image.
- Optional logo.
- Name.
- Category.
- Short description.
- Optional verified indicator based on a real verification process.
- Save action.
- Detail link.

Design:
- Background: #151E2B.
- Border: #2B394B.
- Radius: 16px.
- Image ratio: usually 16:9.
- Padding: approximately 16px.
- Restrained hover border highlight.
- Minimal image zoom.
- No excessive movement.

Create dedicated featured and editorial compositions instead of making every card identical.

Sponsored cards must be visibly labeled.

---

# 10. Frontend engineering requirements

## 10.1 Approved frontend stack

- HTML5.
- CSS3.
- Vanilla JavaScript.
- JavaScript ES Modules.

Do not introduce React, Vue or another framework unless a specific future requirement justifies the additional complexity and is approved.

## 10.2 HTML

- Semantic structure.
- Correct heading hierarchy.
- Accessible forms.
- Descriptive page titles.
- Metadata.
- SEO-friendly content.
- Progressive enhancement.
- Valid landmarks and labels.

## 10.3 CSS

- Design tokens in CSS custom properties.
- Modular stylesheets.
- Component classes.
- Responsive layouts.
- No uncontrolled global selectors.
- Avoid duplicated declarations.
- Avoid excessive !important.
- Keep page-specific rules separated.
- Use a consistent naming strategy.
- Test overflow at mobile widths.

## 10.4 JavaScript

- ES Modules.
- Clear responsibilities.
- Small, testable functions.
- Input validation.
- Error handling.
- Loading and empty states.
- Secure API communication.
- No secrets in frontend.
- No inline event-handler attributes.
- Avoid unnecessary dependencies.
- Do not load every feature on every route.

## 10.5 Frontend architecture

Each page must use shared layout and component primitives while retaining its own page composition. Avoid one enormous app.js file and avoid duplicating the entire navigation or footer markup across pages.

---

# 11. Proposed repository structure

The implementation should be organized around the product areas and shared system.

    discover/
      index.html

      explore/
        index.html

      search/
        index.html

      categories/
        index.html

      category/
        index.html

      item/
        index.html

      trending/
        index.html

      collections/
        index.html

      collection/
        index.html

      saved/
        index.html

      following/
        index.html

      notifications/
        index.html

      u/
        index.html

      pricing/
        index.html

      about/
        index.html

      studio/
        index.html
        listings/
          index.html
          new.html
          edit.html
        campaigns/
          index.html
          new.html
          detail.html
        analytics/
          index.html
        billing/
          index.html
        payments/
          index.html
        settings/
          index.html

      auth/
        login.html
        register.html
        forgot-password.html
        welcome.html

      checkout/
        index.html
        success.html
        cancelled.html

      help/
        index.html

      privacy/
        index.html

      terms/
        index.html

      admin/
        index.html

      assets/
        images/
        icons/
        fonts/

      css/
        tokens.css
        reset.css
        typography.css
        layout.css
        navigation.css
        buttons.css
        forms.css
        cards.css
        components.css
        pages.css
        studio.css
        admin.css
        responsive.css
        animations.css

      js/
        app.js
        config.js
        api.js
        auth.js
        navigation.js
        search.js
        listings.js
        categories.js
        collections.js
        saved.js
        notifications.js
        owner.js
        campaigns.js
        analytics.js
        billing.js
        payments.js
        validation.js
        components.js

      worker/
        src/
          index.js
          router.js
          routes/
            auth.js
            users.js
            listings.js
            categories.js
            collections.js
            search.js
            campaigns.js
            payments.js
            analytics.js
            notifications.js
            admin.js
          services/
            paypal.js
            moderation.js
            analytics.js
            storage.js
            email.js
          middleware/
            authentication.js
            authorization.js
            rate-limit.js
            validation.js
          utils/
            responses.js
            errors.js
            validation.js
        migrations/

      tests/
        frontend/
        api/
        payments/
        security/

This is a proposed target structure, not a requirement to create empty files for every route immediately. Build only the directories needed for an approved phase.

---

# 12. Backend architecture

## 12.1 Cloudflare Workers

Responsibilities:
- API routing.
- Authentication and sessions.
- Authorization.
- Listing CRUD.
- Moderation workflow.
- Search and filtering.
- Campaign lifecycle.
- PayPal order creation and verification.
- Webhook processing.
- Analytics ingestion and queries.
- Notifications.
- Admin operations.

## 12.2 Cloudflare D1

Store structured product, user, listing, campaign, payment and analytics records.

## 12.3 Cloudflare R2

Store approved listing logos, cover images, galleries and other authorized media.

## 12.4 Worker secrets

Store PayPal secrets, authentication secrets, email provider secrets and other credentials in Cloudflare Worker secrets. Never commit them to Git or expose them to browser code.

## 12.5 API response format

Success response:

    {
      "success": true,
      "data": {},
      "message": "Operation completed"
    }

Error response:

    {
      "success": false,
      "error": {
        "code": "VALIDATION_ERROR",
        "message": "Please review the submitted information"
      }
    }

Use consistent HTTP status codes and safe messages. Never expose stack traces or internal secrets.

---

# 13. Database design

Create versioned D1 migrations. The following is the initial logical model; exact columns and relationships must be implemented and tested through migrations.

## 13.1 users

- id.
- email.
- password_hash.
- display_name.
- username.
- avatar_url.
- role.
- email_verified_at.
- status.
- created_at.
- updated_at.

## 13.2 user_sessions

- id.
- user_id.
- token_hash.
- expires_at.
- created_at.
- revoked_at.

## 13.3 user_preferences

- id.
- user_id.
- interests_json.
- notification_preferences_json.
- personalization_enabled.
- created_at.
- updated_at.

## 13.4 categories

- id.
- name.
- slug.
- description.
- icon.
- cover_url.
- status.
- position.
- created_at.
- updated_at.

## 13.5 listings

- id.
- owner_id.
- category_id.
- name.
- slug.
- type.
- short_description.
- description.
- website_url.
- logo_url.
- cover_url.
- status.
- moderation_status.
- created_at.
- updated_at.
- published_at.

## 13.6 listing_media

- id.
- listing_id.
- file_url.
- media_type.
- position.
- created_at.

## 13.7 listing_tags

- id.
- listing_id.
- tag.

## 13.8 saved_listings

- id.
- user_id.
- listing_id.
- created_at.

Unique constraint on user_id + listing_id.

## 13.9 follows

- id.
- user_id.
- target_type.
- target_id.
- created_at.

Prevent duplicate follows.

## 13.10 collections

- id.
- creator_id.
- title.
- slug.
- description.
- cover_url.
- visibility.
- status.
- created_at.
- updated_at.

## 13.11 collection_items

- id.
- collection_id.
- listing_id.
- position.

## 13.12 reviews

- id.
- user_id.
- listing_id.
- rating.
- content.
- status.
- created_at.
- updated_at.

Reviews require eligibility, moderation and anti-abuse rules before launch.

## 13.13 campaigns

- id.
- owner_id.
- listing_id.
- name.
- objective.
- budget_amount.
- currency.
- targeting_json.
- placement_json.
- starts_at.
- ends_at.
- status.
- created_at.
- updated_at.

## 13.14 campaign_events

- id.
- campaign_id.
- event_type.
- event_reference.
- created_at.

## 13.15 payments

- id.
- user_id.
- campaign_id.
- provider.
- provider_order_id.
- provider_capture_id.
- amount.
- currency.
- status.
- created_at.
- updated_at.

## 13.16 payment_events

- id.
- payment_id.
- provider_event_id.
- event_type.
- verified.
- created_at.

Enforce provider event idempotency.

## 13.17 notifications

- id.
- user_id.
- type.
- title.
- message.
- resource_type.
- resource_id.
- read_at.
- created_at.

## 13.18 reports

- id.
- reporter_id.
- target_type.
- target_id.
- reason.
- details.
- status.
- created_at.
- updated_at.

## 13.19 moderation_logs

- id.
- moderator_id.
- target_type.
- target_id.
- decision.
- reason.
- created_at.

## 13.20 admin_audit_logs

- id.
- admin_id.
- action.
- target_type.
- target_id.
- details_json.
- created_at.

## 13.21 analytics_events

- id.
- event_type.
- listing_id.
- campaign_id.
- user_id, nullable.
- anonymous_session_id, nullable.
- metadata_json.
- created_at.

Additional tables may be introduced only when a clear product requirement exists.

Database requirements:
- Foreign keys where supported and appropriate.
- Indexes on high-use query fields.
- Unique slugs.
- Safe parameterized SQL.
- Transaction handling.
- Ownership constraints.
- Migration versioning.
- Data retention rules.
- Data minimization.
- No unnecessary personal information.

---

# 14. API route specification

## Authentication

- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/logout
- POST /api/auth/forgot-password
- POST /api/auth/reset-password
- GET /api/auth/session
- POST /api/auth/verify-email

## Users

- GET /api/users/me
- PATCH /api/users/me
- GET /api/users/:username
- GET /api/users/:id/listings

## Discovery

- GET /api/discover
- GET /api/search
- GET /api/trending
- GET /api/categories
- GET /api/categories/:slug
- GET /api/collections
- GET /api/collections/:slug

## Listings

- GET /api/listings/:slug
- POST /api/listings
- PATCH /api/listings/:id
- DELETE /api/listings/:id
- POST /api/listings/:id/submit
- POST /api/listings/:id/report

## Saved

- GET /api/saved
- POST /api/saved/:listingId
- DELETE /api/saved/:listingId

## Following

- GET /api/following
- POST /api/following
- DELETE /api/following/:id

## Campaigns

- GET /api/campaigns
- POST /api/campaigns
- GET /api/campaigns/:id
- PATCH /api/campaigns/:id
- POST /api/campaigns/:id/pause
- POST /api/campaigns/:id/resume

## Analytics

- GET /api/analytics/overview
- GET /api/analytics/listings
- GET /api/analytics/campaigns

## Payments

- POST /api/payments/create-order
- POST /api/payments/capture-order
- GET /api/payments/:id
- POST /api/payments/webhook

## Notifications

- GET /api/notifications
- PATCH /api/notifications/:id/read
- POST /api/notifications/read-all

## Admin

- GET /api/admin/dashboard
- GET /api/admin/users
- GET /api/admin/listings
- POST /api/admin/listings/:id/approve
- POST /api/admin/listings/:id/reject
- GET /api/admin/campaigns
- GET /api/admin/payments
- GET /api/admin/reports

All protected routes must independently enforce authentication, authorization, ownership and input validation on the server.

---

# 15. PayPal and campaign payment architecture

## 15.1 Environments

Sandbox:
- Test credentials.
- Test transactions.
- Test webhook delivery.
- Test success, pending, cancellation and failure states.

Live:
- Production credentials.
- Real transactions.
- Verified webhook configuration.
- Production support and monitoring.

Never mix Sandbox and Live credentials.

## 15.2 Payment workflow

1. Owner configures a campaign.
2. Backend validates listing ownership and campaign eligibility.
3. Backend calculates the authoritative amount and currency.
4. Backend creates a PayPal order.
5. Owner approves through PayPal.
6. Backend captures or verifies the order.
7. Backend validates the provider response.
8. Webhook independently confirms provider events.
9. Backend stores payment and provider event records idempotently.
10. Campaign advances to the eligible state.
11. Owner sees the verified result in Studio.

## 15.3 Security requirements

- The browser never determines the authoritative price.
- Secret credentials stay in Worker secrets.
- Verify webhook signatures.
- Enforce idempotency.
- Match amount, currency, order and campaign.
- Check transaction ownership.
- Handle duplicate, delayed and out-of-order events.
- Never mark a payment successful based only on a browser redirect.
- Log payment state transitions.
- Do not expose internal provider credentials.

## 15.4 Campaign lifecycle

A campaign may move through:
- Draft.
- Pending Payment.
- Pending Review.
- Scheduled.
- Active.
- Paused.
- Completed.
- Rejected.
- Cancelled.
- Expired.

Transitions must be validated server-side. A campaign cannot become Active unless its payment and moderation requirements have been met.

## 15.5 Refunds and business rules

Define refund eligibility, partial refunds, cancellations, campaign delivery issues, taxes and dispute handling before live launch. Do not promise automatic refunds until the complete operational flow is implemented and tested.

## 15.6 Business and provider review

Before Live:
- Confirm the PayPal account is eligible for the intended business use.
- Confirm supported receiving and settlement currencies.
- Confirm applicable provider rules.
- Confirm tax and consumer obligations.
- Publish campaign, cancellation and refund terms.
- Review regional availability and account requirements.

---

# 16. Analytics and reporting

## 16.1 Events

Discovery events:
- Listing impression.
- Listing view.
- External link click.
- Save listing.
- Share listing.
- Search performed.
- Category opened.
- Collection opened.

Campaign events:
- Sponsored impression.
- Sponsored click.
- Campaign started.
- Campaign paused.
- Campaign completed.

## 16.2 Metric definitions

- Impressions: valid recorded placements meeting the documented visibility rule.
- Listing views: qualifying detail-page views.
- External clicks: recorded user-initiated outbound clicks.
- Saves: completed save actions.
- CTR: clicks divided by impressions multiplied by 100, only when denominator is valid.

## 16.3 Data integrity

- Prevent obvious duplicate inflation.
- Filter internal test traffic.
- Avoid logging sensitive information.
- Define unique visitor methodology.
- Separate organic and sponsored activity.
- Use reliable attribution.
- Explain metric definitions to owners.
- Do not show estimated or unavailable information as confirmed metrics.

---

# 17. Authentication, authorization and security

## 17.1 Authentication

- Secure password hashing.
- HttpOnly session cookies.
- Secure cookie flag in production.
- Correct SameSite configuration.
- Session expiration and revocation.
- One-time recovery tokens.
- Email verification.
- Protection against brute force.
- Safe error messages.

## 17.2 Authorization

- Server-side role checks.
- Listing ownership checks.
- Campaign ownership checks.
- Admin permission checks.
- Restricted payment operations.
- No trust in client-provided role values.

## 17.3 API security

- Rate limiting.
- Input validation.
- Output encoding.
- SQL parameterization.
- Request size limits.
- CSRF protection where applicable.
- Origin validation where applicable.
- Secure error handling.
- Abuse controls.

## 17.4 File security

- Validate file type and content.
- Limit file size and dimensions.
- Generate storage names.
- Prevent path traversal.
- Restrict unauthorized uploads.
- Store only authorized content.
- Never trust user-provided file names.
- Apply safe image processing.

## 17.5 Administrative security

- Restricted admin role.
- Strong authorization.
- Audit logs.
- Explicit confirmation for sensitive actions.
- No public admin endpoints.
- No unlogged moderation changes.

---

# 18. SEO and public discoverability

Public pages must have:
- Unique title.
- Unique meta description.
- Canonical URL.
- Open Graph metadata.
- Social share image.
- Semantic headings.
- Descriptive image alt text.

Technical SEO:
- XML sitemap.
- Robots.txt.
- Clean routes.
- Correct redirects.
- Canonical handling.
- Structured data only where accurate.
- Fast image delivery.
- Core Web Vitals monitoring.

Indexing:
- Published public listings may be indexed.
- Drafts must not be indexed.
- Private account pages must not be indexed.
- Owner and admin dashboards must not be indexed.
- Checkout and personal payment pages must not be indexed.
- Avoid duplicate listing URLs.

---

# 19. Performance and media

Performance goals:
- Fast first content rendering.
- Optimized responsive images.
- Lazy loading below the fold.
- Minimal JavaScript.
- Minimal unnecessary network requests.
- Compressed assets.
- Appropriate cache headers.
- Efficient database queries.
- No unnecessary full-page reloads for small interactions.

Image rules:
- Use responsive sizes.
- Prefer WebP or AVIF where supported.
- Compress uploads.
- Lazy-load non-critical images.
- Provide stable placeholders.
- Do not reuse one image for unrelated products.
- Preserve image aspect ratios.

---

# 20. Accessibility

Requirements:
- Semantic HTML.
- Keyboard navigation.
- Visible focus states.
- Accessible forms.
- Clear validation messages.
- Sufficient contrast.
- Alternative image text.
- Screen-reader friendly labels.
- Correct dialog focus behavior.
- Reduced-motion support.

ARIA must supplement semantic HTML, not replace it. All important interactions must work without a mouse.

---

# 21. Loading, empty, error and system states

Design and implement:
- 404 Not Found.
- 403 Forbidden.
- 500 Internal Error.
- Network Failure.
- No Search Results.
- No Saved Items.
- No Listings.
- No Campaigns.
- Payment Pending.
- Payment Failed.
- Upload Failed.
- Session Expired.
- Access Denied.
- Moderation Changes Requested.

Each state must explain:
1. What happened.
2. Whether user data is safe.
3. What the user can do next.

Do not show technical stack traces to visitors.

---

# 22. Content quality and moderation policy

Listing requirements:
- Accurate product information.
- Valid website.
- Relevant category.
- Ownership declaration.
- Acceptable images.
- Useful description.
- No misleading claims.
- No impersonation.
- No malicious links.
- No unauthorized copyrighted assets.

Moderation workflow:
- Draft.
- Submitted.
- Pending Review.
- Changes Requested.
- Approved.
- Published.
- Rejected.
- Paused or Archived where appropriate.

Sponsored content must be labeled clearly and must follow platform advertising rules.

Keep moderation decisions and reasons in audit history.

---

# 23. Development phases and delivery gates

## Phase 1 — Design System

Deliver:
- Design tokens.
- Typography.
- Spacing.
- Buttons.
- Inputs.
- Cards.
- Navigation.
- Sidebars.
- Modals.
- Toasts.
- Responsive foundations.

Gate:
- Review visual quality on desktop and mobile.
- Approve the component system before expanding.

## Phase 2 — Public Discover

Build:
- Home.
- Explore.
- Search.
- Categories.
- Category detail.
- Listing detail.
- Trending.
- Collections.
- Collection detail.
- About.
- Pricing.

Gate:
- Use realistic sample data.
- Confirm navigation and responsive layouts.
- No inert controls.

## Phase 3 — User Accounts

Build:
- Registration.
- Login.
- Password recovery.
- Email verification.
- Onboarding.
- Profile.
- Saved.
- Following.
- Notifications.

Gate:
- Authentication and permissions work end to end.

## Phase 4 — Owner Studio

Build:
- Overview.
- Listings.
- Create listing.
- Edit listing.
- Campaigns.
- Create campaign.
- Campaign detail.
- Analytics.
- Billing.
- Payment history.
- Settings.

Gate:
- Owner workflows work with server-backed records.

## Phase 5 — PayPal

Build:
- Sandbox.
- Order creation.
- Approval.
- Capture verification.
- Webhooks.
- Transaction history.
- Failure handling.
- Refund workflow where applicable.

Gate:
- All payment states pass tests before Live.

## Phase 6 — Admin

Build:
- Admin dashboard.
- Users.
- Listings.
- Moderation.
- Categories.
- Collections.
- Campaigns.
- Payments.
- Reports.
- Audit logs.

Gate:
- Only authorized administrators can perform protected actions.

## Phase 7 — Quality Assurance

Test:
- Desktop.
- Tablet.
- Mobile.
- Navigation.
- Forms.
- Authentication.
- Permissions.
- Uploads.
- Search.
- Filters.
- Saved items.
- Following.
- Campaigns.
- PayPal Sandbox.
- Webhooks.
- Analytics.
- SEO.
- Accessibility.
- Security.

Gate:
- No critical or high-severity issue remains open.

## Phase 8 — Production

- Review production configuration.
- Verify secrets.
- Run migrations.
- Confirm backup and recovery procedure.
- Configure domain and routing.
- Configure caching.
- Configure monitoring.
- Deploy.
- Verify production workflows.
- Monitor errors and payment events.

Do not publish or change production routing without explicit owner approval.

---

# 24. Quality assurance and acceptance criteria

## Visual acceptance

Every page must pass:
1. Clear visual hierarchy.
2. Correct alignment.
3. Consistent typography.
4. Intentional color use.
5. High-quality imagery.
6. Balanced composition.
7. Recognizable interactive elements.
8. Correct button states.
9. Responsive layout.
10. Designed loading and error states.
11. No visual clipping.
12. Clear relationship to the Discover design system.

Visual review must include desktop and mobile screenshots.

## Functional acceptance

- Every link reaches the correct destination.
- Every button performs its declared action.
- Forms validate and report outcomes.
- Loading states appear during requests.
- Errors are recoverable where possible.
- User data persists correctly.
- Protected actions enforce ownership.
- Payment state is server verified.
- Analytics match recorded events.

## Technical acceptance

- No secrets in the repository.
- Database migrations are reproducible.
- API authorization is tested.
- No serious accessibility regression.
- No critical security finding.
- No broken production routes.
- Monitoring is enabled.
- Rollback procedure exists.

---

# 25. Future opportunities

Potential later additions:
1. Advanced recommendations.
2. Creator analytics.
3. Editorial submission workflow.
4. Collaborative collections.
5. Product update feeds.
6. Verified business profiles.
7. Multilingual interface.
8. Multi-currency presentation.
9. Advanced campaign targeting.
10. Sponsored placement inventory management.
11. Partner API.
12. Developer documentation.
13. Advanced moderation tooling.
14. Campaign export reports.
15. Native mobile applications.

Do not build future features before validating core discovery, publishing, campaigns and payments.

---

# 26. Non-negotiable engineering rules

1. Do not use any implementation code from the old develop branch.
2. Do not cherry-pick or merge old develop commits into this rebuild.
3. Build the interface from this approved specification.
4. Do not sacrifice visual quality for speed.
5. Do not publish pages with broken navigation.
6. Do not leave decorative buttons without behavior.
7. Do not fabricate analytics, ratings or reviews.
8. Never expose secret credentials.
9. Never trust browser-submitted payment amounts.
10. Never activate a campaign without verified payment when payment is required.
11. Never allow an owner to edit another owner's listing.
12. Never expose private account information.
13. Do not use generic templates as a substitute for the approved identity.
14. Every page must support mobile and desktop.
15. Shared components must be reusable.
16. Important operations must have error handling.
17. Database changes must be versioned migrations.
18. Keep organic and sponsored content distinguishable.
19. Preserve an audit trail for sensitive actions.
20. Do not deploy production changes without explicit approval.

---

# 27. Final completion checklist

## Public Discover
- [ ] Home.
- [ ] Explore.
- [ ] Search.
- [ ] Categories.
- [ ] Category detail.
- [ ] Listing detail.
- [ ] Trending.
- [ ] Collections.
- [ ] Collection detail.
- [ ] Saved.
- [ ] Following.
- [ ] Notifications.
- [ ] User profiles.
- [ ] Pricing.
- [ ] About.

## User accounts
- [ ] Registration.
- [ ] Login.
- [ ] Password recovery.
- [ ] Email verification.
- [ ] Onboarding.
- [ ] User preferences.
- [ ] Account security.

## Owner Studio
- [ ] Overview.
- [ ] Listings.
- [ ] Create listing.
- [ ] Edit listing.
- [ ] Campaign management.
- [ ] Create campaign.
- [ ] Campaign details.
- [ ] Analytics.
- [ ] Billing.
- [ ] Payment history.
- [ ] Settings.

## Payments
- [ ] Sandbox configuration.
- [ ] Order creation.
- [ ] Server verification.
- [ ] Payment capture.
- [ ] Webhook verification.
- [ ] Idempotency.
- [ ] Failure handling.
- [ ] Refund workflow.
- [ ] Production review.

## Administration
- [ ] Admin dashboard.
- [ ] User management.
- [ ] Listing moderation.
- [ ] Category management.
- [ ] Collections.
- [ ] Campaign management.
- [ ] Payment inspection.
- [ ] Reports.
- [ ] Audit logs.

## Quality
- [ ] Desktop responsive.
- [ ] Tablet responsive.
- [ ] Mobile responsive.
- [ ] Accessibility.
- [ ] SEO.
- [ ] Performance.
- [ ] Security.
- [ ] Loading states.
- [ ] Error states.
- [ ] No broken links.
- [ ] No non-functional buttons.
- [ ] Production monitoring.
- [ ] Rollback procedure.

---

# 28. Final product definition

**Name:** Nexauren Discover.  
**Category:** Digital Product Discovery Platform.  
**Primary experience:** Discover products, tools, applications, businesses and ideas.  
**Secondary experience:** Owner Studio for publishing, management and promotion.  
**Commercial model:** Paid promotional campaigns and optional premium services, subject to validation.  
**Frontend:** HTML5, CSS3 and Vanilla JavaScript ES Modules.  
**Backend:** Cloudflare Workers.  
**Database:** Cloudflare D1.  
**Storage:** Cloudflare R2.  
**Payments:** PayPal Checkout and server-side webhooks.  
**Design:** Premium Editorial + Modern SaaS.  
**Core brand color:** Discover Blue #7394FF.  
**Development order:** Design system → public discovery → accounts → Owner Studio → payments → administration → QA → production.

**Final vision:** Nexauren Discover should become a trusted destination where useful products get discovered, ambitious creators gain visibility and people find things genuinely worth exploring.

**DISCOVER SOMETHING BETTER.**

---

# 29. Product strategy update — Discover as an automated discovery engine

**Version:** 2.0  
**Date:** 2026-12-31  
**Status:** Controlling product baseline for the next implementation cycle.  
**Supersedes:** Previous provisional campaign pricing and any submission-first positioning in this document.

Where this section is more specific than earlier sections, this section controls.

## 29.1 Product identity

Nexauren Discover is not primarily a website-submission directory. It is an automated discovery, verification, performance and promotion platform.

The platform must:
- Discover and monitor eligible public products, tools, applications, businesses, services and creator projects.
- Verify that public pages are accessible, relevant and safe before featuring them.
- Rank organic discoveries using measured performance and quality.
- Offer clearly disclosed paid promotion with maximum priority inside dedicated Featured surfaces.
- Give owners performance reports based on attributable facts.
- Help visitors find useful and trustworthy products instead of maximizing empty page views.

A submission or suggestion form may remain as one discovery source. It must not define the product or be the only way listings enter the platform.

### Discovery sources
1. Owner-claimed or owner-submitted listings, subject to verification and moderation.
2. Editorially researched discoveries selected by Nexauren.
3. Public sources and permitted crawling, respecting robots.txt, site terms, rate limits and applicable law.
4. Verified partner feeds or integrations.
5. User suggestions, treated as unverified leads until reviewed.

Never bypass authentication, paywalls, anti-bot systems or access restrictions. Public accessibility alone does not imply an owner's consent to claim or manage a listing.

### Trust states
- candidate — discovered, not yet checked.
- checking — automated checks in progress.
- needs_review — requires human review.
- approved — verified and eligible for public discovery.
- rejected — failed quality, safety, ownership or relevance checks.
- suspended — previously approved but temporarily hidden due to a new issue.
- claimed — a verified owner can manage the listing; this is an ownership relationship, not a moderation decision.

No page becomes an approved public listing solely because an external crawler found it.

## 29.2 Campaign pricing and rewards

All initial campaign budgets are in USD. The maximum campaign budget is **US$50.00**. The Worker is authoritative for prices, eligibility, benefits, dates, taxes/fees when configured and supported currencies.

| Package | Budget range | Initial duration proposal | Core benefits |
|---|---:|---:|---|
| Quick Highlight | US$1.00–4.99 | 3 days | Basic highlight and Sponsored label |
| Blue Spotlight | US$5.00–9.99 | 7 days | Blue luminous badge and 2 blog articles |
| Gold Spotlight | US$10.00–19.99 | 14 days | Gold premium badge, 2 blog articles, priority category/collection exposure and Launch Kit |
| Diamond Spotlight | US$20.00–50.00 | 30 days | Diamond badge, 10 blog articles, full Launch Kit and premium editorial consideration |

Durations are initial configurable defaults, not guarantees of traffic or impressions. Before live sales, the owner must approve exact delivery capacity, package terms and editorial capacity. The server rejects budgets below US$1.00, above US$50.00, invalid precision or unsupported currencies.

The user chooses a total budget inside the permitted package range. The campaign summary must display package, badge, dates, placements, article entitlement, fees/taxes if configured, cancellation/refund terms, editorial conditions and the fact that views, clicks, sales, search ranking and publication dates are not guaranteed.

### Quick Highlight — US$1.00–4.99
- Initial three-day promotional window.
- Sponsored label on every paid placement.
- Basic highlighted presentation.
- Basic report with valid impressions, listing views and outbound clicks when available.
- No blog article entitlement.

### Blue Spotlight — US$5.00–9.99
- Initial seven-day promotional window.
- Blue Spotlight badge.
- Premium blue border and restrained luminous blue effect around the listing card.
- Two original blog articles or editorial features, published progressively after factual and editorial review.
- Expanded performance report.
- Sponsored placement in relevant discovery surfaces.

### Gold Spotlight — US$10.00–19.99
- Initial fourteen-day promotional window.
- Gold badge with premium gold treatment.
- Two original blog articles, retaining the Blue editorial benefit.
- Premium category or relevant collection exposure.
- Priority within paid Featured inventory.
- Discover Launch Kit.
- Advanced report with time-series comparisons and campaign attribution.
- Editorial presentation consideration, without guaranteed external search placement.

### Diamond Spotlight — US$20.00–50.00
- Initial thirty-day promotional window.
- Diamond badge with distinctive crystal/ice-blue border and luminous treatment.
- Highest paid-package priority in eligible Featured surfaces.
- Ten original short-form blog articles, planned and published gradually rather than as duplicate low-quality posts.
- Full Discover Launch Kit.
- Premium editorial consideration and relevant category/collection exposure.
- Complete campaign report and exportable summary.
- Dedicated campaign presentation page or equivalent reusable promotional page, subject to delivery capacity.

### Editorial entitlement safeguards
The two-article and ten-article rewards are editorial deliverables, not a promise to publish false claims or low-quality promotional copy.
- Content must be original, useful to readers, relevant to the product and fact-checked.
- Owners must provide accurate product information and evidence for material claims.
- Nexauren retains editorial review, revision and rejection rights.
- Benefits are fulfilled on a disclosed schedule after campaign eligibility is confirmed.
- No keyword stuffing, spun text, copied pages, undisclosed advertorials or fabricated reviews.
- Sponsored/editorial relationships must be disclosed clearly.
- Search indexing, ranking, traffic and sales are never guaranteed.
- Publication pauses when required information is incomplete or misleading.

A content-delivery ledger must record each entitled item, brief, review status, approved version, publication URL, publication date and fulfillment state.

## 29.3 Discover Launch Kit

Gold and Diamond campaigns include a Launch Kit. The Diamond version is the full package.

Components:
- Campaign-specific public landing or presentation page.
- Shareable product/campaign card with the correct package badge.
- Unique tracked campaign URL.
- QR code resolving to the tracked URL.
- Downloadable social sharing image.
- Concise, factual product description and call to action.
- Performance report showing trackable activity from the campaign link.

Tracked URLs must not expose private identifiers or personal data. Redirects must validate campaign state and destination domain. The QR code must not become an open redirect.

## 29.4 Featured inventory and organic ranking

The platform uses two distinct ranking systems and must not blend them into a misleading single score.

### A. Paid Featured inventory

Active, approved and fully paid campaigns receive the **highest placement priority** in eligible Featured surfaces. Every paid placement must display a visible Sponsored label.

Package priority:
1. Diamond
2. Gold
3. Blue
4. Quick Highlight

Within the same package, order is determined by category/visitor relevance, valid engagement quality and fair exposure rotation. Where active campaigns exceed available slots, the platform rotates eligible campaigns and records actual served impressions. Payment cannot bypass quality, safety, listing approval or campaign eligibility checks.

Paid campaigns appear in clearly designated Featured modules above ordinary organic results where the surface supports it. Sponsored inventory must be visually distinct from organic results and must never be described as organic recommendation.

### B. Organic discovery ranking

Non-sponsored listings are ordered by measured relevance, quality and real performance. Initial configurable weights are a hypothesis for testing, not a claim that the model is already validated:

| Signal | Initial weight |
|---|---:|
| Valid listing views/visits | 25% |
| Growth in valid interest | 20% |
| Internal search discovery and result engagement | 15% |
| Valid shares and referral activity | 15% |
| Meaningful visitor interactions, such as saves | 15% |
| Listing quality, freshness and verification | 10% |

The ranking model must:
- use documented time windows and recency decay;
- distinguish new listings from listings with mature data;
- normalize by category and available exposure where appropriate;
- use confidence thresholds and avoid overreacting to tiny samples;
- rotate exposure to prevent permanent incumbency;
- penalize invalid traffic, spam, duplicate events and manipulation;
- retain an explainable score breakdown for internal review;
- never use payment spend as an organic-ranking signal.

Paid impressions and clicks must not inflate the organic score. Owners see organic and sponsored performance separately.

## 29.5 Performance signals and source boundaries

Discover can directly measure activity occurring on Nexauren Discover. It cannot truthfully know all external traffic, social shares, search impressions or sales without the relevant integration.

Source rules:
- Discover impressions, detail views, internal searches, saves, outbound clicks and tracked share-link visits come from Discover instrumentation.
- Google Search impressions, clicks, CTR and average position require an authorized Google Search Console integration.
- Google Analytics metrics require owner authorization to the relevant property and successful retrieval.
- Social platform reach/engagement requires supported platform APIs or verified integrations.
- External sales/conversions require verified conversion events or a source integration.
- Disconnected or insufficient data is labelled Not connected, No data yet or Insufficient data. It must not be represented as zero or fabricated.

Every report shows period, last refresh, source, definition and limitations.

## 29.6 Analytics event catalogue

First-party event types:
- listing_impression
- listing_view
- outbound_click
- search_performed
- search_result_click
- category_view
- collection_view
- save_added
- save_removed
- share_clicked
- tracked_share_visit
- campaign_impression
- campaign_click
- campaign_started
- campaign_paused
- campaign_resumed
- campaign_completed
- article_entitlement_created
- article_submitted
- article_approved
- article_published

Minimize event fields: event ID, type, listing ID, campaign ID when applicable, timestamp, route/surface, coarse source/referrer category, country or broad region only where permitted, device class, consent state where applicable and short-lived pseudonymous session identifier. Avoid raw IP addresses, passwords, tokens, full user-agent strings or unnecessary personal data in analytics records.

Define and consistently apply deduplication, bot/internal traffic filtering, rate limits, event validation, retention and deletion rules. Do not treat one request as one person. Unique visitors use a documented privacy-preserving method and are labelled as estimates when appropriate.

### Metric definitions
- Impression: eligible card rendered in a visible placement under a documented visibility threshold.
- Listing view: qualifying detail-page view after bot and duplicate filtering.
- Outbound click: visitor intentionally selects the external destination.
- Share: share action was recorded; this does not prove the recipient opened the link.
- Tracked share visit: tracked URL opened by a valid visitor after filtering.
- CTR: valid clicks divided by valid impressions, multiplied by 100, only when the denominator is non-zero.
- Growth: period-over-period change using comparable windows and disclosed denominators.
- Organic activity: activity from non-paid surfaces.
- Sponsored activity: activity delivered through paid campaigns.
- Unique visitors: distinct privacy-preserving visitor identifiers within the disclosed period, with methodology and limitations shown.

## 29.7 Owner reporting experience

Owner Studio reports must be based on actual recorded data:
- valid impressions;
- listing detail views;
- outbound clicks;
- internal search interactions;
- saves;
- share actions and tracked share visits;
- traffic source breakdown;
- organic versus sponsored performance;
- category and placement breakdown;
- daily, weekly and monthly trends;
- campaign start/end and actual delivery period;
- comparisons against earlier comparable periods where sufficient data exists;
- article entitlement fulfillment and publication URLs;
- data-source connection state and last refresh.

Never display placeholder numbers as measured results. When data is absent, use an explicit unavailable state. Separate counts from derived rates and provide metric definitions. Do not call a metric Google ranking unless Search Console confirms it.

## 29.8 Firebase authentication contract

Reuse the existing Firebase project and Firebase Authentication. Do not create a second identity system.

Supported methods:
- Continue with Google.
- Email and password.
- Email verification where required.
- Password reset through Firebase.
- Persistent authenticated session and sign-out.

The browser uses Firebase Web SDK configuration only. Public Firebase client configuration is not a secret, but service-account credentials, private keys and server tokens must never appear in frontend assets or source control.

The Worker verifies Firebase ID tokens server-side before protected operations:
- validate signature and key rotation;
- validate issuer and audience against the configured Firebase project;
- validate subject and expiration;
- resolve D1 user record from verified Firebase UID;
- enforce ownership for listings, campaigns, reports and billing records;
- require trusted server-managed admin claims/roles;
- never accept owner IDs or admin roles from an untrusted request body.

If Firebase config or authorized domains are missing, fail visibly and safely. Do not show a successful login state without a real Firebase session. Test and production authorized domains must be configured independently.

## 29.9 Campaign and payment safety

The Worker is authoritative for package range, selected tier, US$50 maximum, currency allowlist, duration, benefits, article entitlement, listing ownership/approval, campaign capacity, amount and any configured tax/fee.

The frontend sends the requested package and budget; it never chooses the payable amount. The backend recalculates and persists a campaign snapshot before order creation.

PayPal Sandbox requirements:
- test-only credentials;
- server-side order creation;
- validation of amount, currency, order ID and campaign ownership;
- server-side capture/verification;
- PayPal-supported webhook verification;
- webhook and capture idempotency;
- persistence of payment events and audit transitions;
- no campaign activation solely because the browser returned to a success URL;
- tests for cancellation, pending, duplicate webhook, declined and capture failure states.

Live payment enablement is a separate approval gate. Do not deploy live credentials or launch real charges as part of staging implementation.

## 29.10 SEO and favicon

The canonical public homepage must declare stable favicon links. Required deliverables:
- /favicon.ico
- /favicon.svg
- /favicon-96x96.png
- /favicon-192x192.png or another suitable square high-resolution app icon
- optional Apple touch icon.

Favicon rules:
- square design recognizable at small sizes;
- stable same-origin URLs;
- successful HTTP response and correct MIME type;
- not blocked by robots.txt;
- declared from the homepage;
- no authentication requirement;
- no redirect chain;
- consistent branding across root and relevant public routes.

The staging host remains noindex and must not be submitted for production indexing. The production canonical host must expose its favicon to Googlebot and other crawlers. Search engines control crawling, refresh and display; the platform cannot guarantee when a favicon appears in search results.

Implement unique metadata, canonical links, Open Graph tags, sitemap, robots rules, factual structured data and crawlable public listing pages. Private Owner Studio, drafts, account pages, checkout and payment pages remain non-indexable.

## 29.11 Quality, safety and editorial operations

- Human review is required for ambiguous ownership, suspicious domains, sensitive categories, risky redirects and editorial claims.
- No guaranteed traffic, sales, Google ranking or search-engine indexing.
- All paid surfaces display clear Sponsored disclosures.
- No fake reviews, fabricated testimonials, false badges or manufactured statistics.
- No ranking manipulation, bot purchases or engagement farms.
- No automatic publication of unverified owner claims where material.
- Provide abuse reporting, suspension and correction workflows.
- Keep an auditable history of campaign status, payment status, moderation actions and article fulfillment.

## 29.12 Revised implementation order and gates

### Gate 0 — Plan and repository safety
- [ ] Preserve existing discover-rebuild test baseline.
- [ ] Create a dedicated Plan Master branch.
- [ ] Record full product decisions in this document.
- [ ] Create a separate implementation branch from the Plan Master branch.
- [ ] Keep main and production untouched.

### Gate 1 — Identity and secure application foundation
- [ ] Inspect current Firebase configuration and existing auth module.
- [ ] Integrate Google sign-in.
- [ ] Integrate email/password sign-in, registration and password reset.
- [ ] Verify Firebase ID tokens in the Worker.
- [ ] Add D1-backed account mapping and ownership checks.
- [ ] Test unauthorized and expired-token responses.

### Gate 2 — Trust and discovery data
- [ ] Define candidate, approval and claim states.
- [ ] Connect public discovery UI to real D1-backed data.
- [ ] Add safe candidate verification and manual review.
- [ ] Remove fictional sample products from any area presented as real.
- [ ] Keep editorial and sponsored labels explicit.

### Gate 3 — First-party analytics
- [ ] Add the analytics schema through an additive staging migration.
- [ ] Instrument approved public events.
- [ ] Apply bot, duplicate, internal and invalid-traffic filters.
- [ ] Build aggregation queries and source labels.
- [ ] Connect Owner Studio reports to actual D1 metrics.
- [ ] Mark external metrics unavailable until authorized integration supplies them.

### Gate 4 — Ranking engine
- [ ] Implement paid Featured inventory separately.
- [ ] Implement configurable organic ranking.
- [ ] Add time decay, confidence thresholds and fair exposure rotation.
- [ ] Exclude paid activity from organic score.
- [ ] Add ranking diagnostics and abuse controls.
- [ ] Verify placement labels and ranking explanations.

### Gate 5 — Packages, rewards and editorial ledger
- [ ] Add the four campaign tiers and strict US$50 maximum.
- [ ] Render Blue, Gold and Diamond badges.
- [ ] Persist campaign package snapshots and benefits.
- [ ] Track article entitlements and publication fulfillment.
- [ ] Generate Gold/Diamond Launch Kits and tracked QR links.
- [ ] Validate campaign flow without real charges.

### Gate 6 — PayPal Sandbox
- [ ] Confirm test-only credentials are configured in the test Worker.
- [ ] Implement server-side order creation.
- [ ] Implement capture verification and webhooks.
- [ ] Add idempotency and payment reconciliation.
- [ ] Pass negative-path payment tests.
- [ ] Keep Live payments disabled.

### Gate 7 — SEO, favicon and launch readiness
- [ ] Create and publish all required favicon formats.
- [ ] Verify public homepage metadata and crawler access.
- [ ] Verify sitemap and robots directives.
- [ ] Add canonical and social metadata to public detail pages.
- [ ] Keep test host noindex.
- [ ] Validate production SEO configuration without changing production.

### Gate 8 — Quality and release
- [ ] Desktop, tablet and mobile testing.
- [ ] Accessibility and keyboard testing.
- [ ] Security review and abuse tests.
- [ ] Verify analytics against actual database events.
- [ ] Verify package entitlements and delivery records.
- [ ] Verify PayPal Sandbox success and failure paths.
- [ ] Confirm test-only deployment and rollback.
- [ ] Request explicit owner review before any production change.

## 29.13 Definition of done

Nexauren Discover is not complete merely because pages render. It is ready for product-owner review when:
- Google and email/password Firebase authentication work end to end.
- Protected APIs verify tokens and ownership.
- Public discoveries come from approved records rather than fictional hard-coded samples.
- Organic ranking uses validated activity.
- Paid Featured placements have maximum priority in designated surfaces and are visibly sponsored.
- Campaign packages enforce the US$50 ceiling and disclose deliverables.
- Article rewards have a trackable editorial fulfillment workflow.
- Analytics reports are backed by actual events and disclose unavailable sources.
- PayPal Sandbox order, capture and webhook flows pass success and failure tests.
- Favicon files and HTML declarations are live on the intended public host.
- No critical security or data-integrity defects remain.
- Production remains unchanged until separately approved.

**Product promise:** Discover what is genuinely worth finding. Give good products a fair organic chance. Give paid campaigns clear priority, visible disclosure and measurable delivery. Report only what the data can prove.


---

# 30. Page architecture, navigation and discovery presentation

**Version:** 2.1  
**Date:** 2026-12-31  
**Detailed route inventory:** `docs/DISCOVER_PAGE_MAP.md`

## 30.1 Navigation model

Primary public navigation is deliberately reduced to four destinations:
1. Discover — homepage and entry point.
2. Explore — the unified catalogue, search and filters.
3. Collections — editorially curated starting points.
4. Campaigns — public promotion package comparison.

Owner Studio is the single owner entry point. About, Help, Privacy and Terms remain footer destinations. Account authentication is separate and does not create duplicate public navigation items.

The mobile menu is a compact, right-aligned overlay with a backdrop, clear close control, keyboard Escape handling and a focused list of links. It must not cover the site with a second competing navigation bar.

## 30.2 Duplicate-page consolidation

- Search is a function inside Explore; /search/ redirects to /explore/.
- Categories are browsed through homepage category cards and Explore filters; /categories/ redirects into Explore.
- Trending is a ranking mode within Explore; /trending/ redirects to /explore/?sort=trending.
- Payment History is part of Billing & Payments; /studio/payments/ redirects to /studio/billing/.
- Following, Notifications, public creator profiles and onboarding preferences remain hidden/unrouted until real data and workflows exist.
- Unknown Studio paths must render Not Found rather than silently displaying Settings.

## 30.3 Homepage presentation order

The public home page has a fixed content order:
1. Search hero.
2. Quick category chips and filters directly below the search.
3. Featured discoveries — a horizontally scrollable sponsored rail, first in the catalogue hierarchy.
4. Organic discoveries — normal approved listings below Featured.
5. Category browsing.
6. Editorial collections.
7. Owner Studio call to action.

Featured rail uses only active, approved campaigns whose payment status is server-verified as captured. Package priority is Diamond > Gold > Blue > Quick, with fair exposure rotation inside a package. Every paid card is visibly labelled SPONSORED and shows the appropriate badge. Paid engagement is not an organic score input.

## 30.4 Product card and responsive requirements

- Mobile organic listing cards render in a strict two-column grid (the first four cards are a 2×2 arrangement).
- Featured cards remain a single horizontal scrolling rail on mobile.
- Cards must use real approved listing images where available, otherwise a branded fallback.
- Blue, Gold and Diamond seals have tier-specific border and glow treatment.
- An active captured paid promotion also appears as a sponsored badge on its listing detail page.
- Campaign attribution survives the click from Featured card to listing details and subsequent save/share/outbound actions; the Worker verifies captured payment and active campaign before accepting paid attribution.
- Diamond is visually strongest, Gold second, Blue third. Sponsored labelling must remain clear.
- At wider viewport sizes, organic columns expand responsively without reducing mobile readability.

## 30.5 Competitor research workspace

Competitor research is located at /studio/competitors/. Records are private to an authenticated owner and tied to a listing they own. The workspace stores public HTTPS competitor references and owner-entered notes about public pricing, visible strengths, positioning and opportunities. The platform does not fabricate competitor analytics or infer private traffic, revenue, conversion rates or customer counts.

## 30.6 Page-level readiness gates

The complete public/account/Studio route inventory and status are recorded in `docs/DISCOVER_PAGE_MAP.md`. A page being present in source code does not mean its upstream capability is complete. Staging Firebase configuration, verified ownership, listing create/edit and moderation, campaign fulfilment, PayPal Sandbox, data reconciliation and favicon verification remain separate release gates.



---

# 31. Staging release status — 2026-12-31

## 31.1 Isolated test deployment

Discover v2 has been deployed to the dedicated staging Worker through `wrangler.discover-v2-test.jsonc`. The configuration is guarded to permit only:
- Worker: `nexauren-discover`
- Host: `test.nexaurenstory.com`
- Asset source: `rebuild-site`
- Database: `discover-test-db` (test D1)

The deployed Worker release reports `discover-rebuild-v2-2026-12-31`. The production Worker, domain and database were not targeted or modified. Staging remains noindex and has a crawler-wide `Disallow: /` rule.

## 31.2 Firebase and PayPal readiness

Firebase public client configuration is now present in the staging Worker and the live health endpoint reports `client_configured`. The full sign-in and verified-owner journey still requires a real owner session test.

PayPal payment code is implemented against the PayPal Sandbox API only. Client ID and secret bindings exist as Cloudflare Worker secrets; their values are never retrieved or exposed. The health endpoint confirms both bindings are non-empty, but cannot prove that they are valid Sandbox credentials. An authenticated owner must use **Verify Sandbox credentials** in Billing & Payments. That action validates OAuth and registers the test webhook. A Sandbox buyer checkout and completed capture still need to be exercised end to end before payment readiness can be marked complete. There is no Live endpoint or production payment configuration in this staging implementation.

## 31.3 Implemented Sandbox payment routes

- `POST /api/payments/verify-sandbox`: verifies Sandbox credentials and registers the test webhook.
- `POST /api/payments/create-order`: creates an order using the authenticated owner's saved campaign and server-side amount.
- `POST /api/payments/capture-order`: reconciles the approved order and confirms completed capture before activating the campaign.
- `POST /api/payments/webhook`: validates PayPal webhook signatures, handles approval/capture/refund/reversal events and deduplicates event IDs.
- `GET /api/owner/payments`: lists server-confirmed payment records for the owner.

The additive test migration `0003_paypal_sandbox.sql` creates webhook configuration and event-deduplication tables in test D1 only.

## 31.4 Verification evidence and remaining gates

The latest contract workflow reports 34 passing tests. The live staging health, Firebase configuration, catalog/category APIs, unauthenticated protection of owner/payment endpoints and key route responses have been checked. The Playwright mobile/route suite has now passed at a 390px viewport. It confirms no horizontal overflow, a two-column organic grid, Featured before organic, a working open/close mobile menu, 23 responding routes, staging noindex and valid favicon SVG MIME. Screenshot artifact `discover-v2-test-mobile-verification` (artifact 18322611154) was retained.

Before any production review, complete: signed-in Firebase owner flow, authenticated PayPal Sandbox OAuth/webhook registration, a test-buyer capture and negative payment paths, listing persistence/moderation, campaign fulfilment and the remaining accessibility/security/reconciliation checks. Separate desktop/tablet review and rollback verification also remain open.


## 31.5 Final mobile QA and test-worker cleanup

The latest staging contract and deployment workflows completed successfully:
- Contract suite: run `52946359738`, 34 passing tests, 0 failures.
- Isolated staging deployment and Playwright suite: run `52946359689`, successful.
- Mobile browser: 390px viewport, no horizontal document/body overflow; Featured and organic ordering correct; organic listing grid exactly two columns; mobile navigation drawer opens and closes.
- Route coverage: 23 public, account, payment and Owner Studio routes.
- Staging SEO behavior: robots.txt returns `Disallow: /`; HTML declares `noindex,nofollow`.
- Favicon: `/favicon.svg` responds successfully with `image/svg+xml`.
- Screenshot artifact: `discover-v2-test-mobile-verification`, GitHub artifact ID `18322611154`.

Cloudflare's live schedule endpoint showed a legacy `0 3 * * *` cron on the test Worker. It was removed from `nexauren-discover`; a subsequent GET returned an empty schedule list. The production Worker was not touched.

The remaining payment gate is operational rather than code scaffolding: a signed-in Firebase owner must run **Verify Sandbox credentials** in Billing & Payments. This validates the configured Sandbox client ID/secret and registers the test webhook. Then a Sandbox buyer must approve an order and confirm a completed capture. The secret fields are present but their values have not been exposed or proven valid by presence checks alone.


---

# 32. Account reliability, privacy and campaign budget organization

**Priority:** Critical account access, critical disclosure/privacy cleanup, and critical budget/wayfinding clarity.

## 32.1 Google account flow and session restoration

The account flow now supports desktop popup sign-in and a mobile/in-app-browser redirect path, with a redirect fallback when the popup is blocked. Firebase's redirect result is read during initialization, and the client waits for its initial auth-state restoration before private pages query the server session.

Owner Studio now invokes its session resolver after render. Its header moves from a brief connecting state to either **Account connected** or **Sign-in required**, rather than leaving the user with a permanent “checking account” message. Provider errors are mapped to short customer-facing explanations; raw SDK or Worker messages are not placed into public UI.

The latest staging browser suite confirms that the login status and Owner Studio session banner leave the loading state. It does not authenticate as the owner or complete Google consent on the owner's behalf. A real verified Google sign-in remains a required owner-side validation, including confirmation that the Firebase authorized domain and redirect return work on the actual browser/device.

## 32.2 Public information and error disclosure

Public health routes now return only a minimal success signal. They no longer disclose environment, database/schema status, Firebase project details, PayPal credential presence, webhook state or release identifiers. The public release response header was removed. Payment and authentication errors are mapped to non-technical messages; secret variable names and Cloudflare implementation details are not shown to visitors.

The browser still receives Firebase Web SDK client configuration through the configuration endpoint because that configuration is required by Firebase's browser SDK. The Web API key is public project/client configuration, not a password or server secret. PayPal client secrets and all server-only credentials remain in Cloudflare secret bindings and are never sent to public pages.

## 32.3 Three-step campaign budget journey

The campaign builder now follows a single, predictable sequence:

1. **Campaign setup:** name, owned product, goal and audience region.
2. **Total campaign budget:** exact amount input, synchronized slider, quick choices, automatic tier selection, one-time total and benefit summary.
3. **Final review:** package badge, promotion duration, article/Launch Kit entitlements, clear disclosure and required confirmation before checkout.

The builder distinguishes the full one-time campaign price from the informational average-per-day calculation. It explicitly states that there is no daily or monthly subscription. Quick choices are US$3, US$7, US$15 and US$35, and the amount is constrained to US$1–50 in half-dollar steps.

Automated browser checks confirm:
- US$15 selects Gold Spotlight for 14 days.
- US$35 selects Diamond Spotlight with 10 editorial articles.
- US$7.50 selects Blue Spotlight.
- The budget total, package, duration, article count and final review stay synchronized.

## 32.4 Latest staging evidence and remaining validation

- Contract suite: workflow run `52952906964`, 42 tests passed, 0 failed.
- Staging deployment and live browser verification: workflow run `52952907079`, completed successfully.
- 23 routes responded; mobile menu, two-column grid and no-overflow behavior passed at 390px.
- Login and Owner Studio account-state UI checks passed without a permanent loading state.
- Campaign budget tests passed for the package thresholds and one-time total.
- UI verification artifact `18324414304` contains both the mobile homepage and budget review captures.
- Production Worker, production database and production domain remain untouched.

Remaining account gate: a real verified owner must complete Google sign-in on the intended browser/device. Remaining payment gate: a signed-in owner must validate the payment provider connection and complete a Sandbox buyer order/capture before the payment flow can be called end-to-end validated.


## 32.5 Same-origin Firebase Auth helper for Cloudflare staging

Because Discover is hosted on Cloudflare rather than Firebase Hosting, the staging configuration now uses test.nexaurenstory.com as its Firebase authDomain and the test Worker transparently proxies Firebase helper requests under /__/auth/* and /__/firebase/* to the existing project's .firebaseapp.com host. This addresses the cross-site storage constraint documented by Firebase for redirect sign-in in browsers that block third-party storage.

The proxy and browser test pass. Before the first real owner sign-in, the Firebase project still requires the test domain in Authentication's Authorized domains, and the Google OAuth Web client requires the redirect URI:

https://test.nexaurenstory.com/__/auth/handler

Those Firebase/Google Console entries are external account settings and were not changed by the repository deployment. The production domain/authDomain are not being modified.

The latest contract workflow passed 43 tests (run 52953541863). The latest isolated staging deployment/Playwright suite passed (run 52953541968), including a live request to /__/auth/iframe.js, 23 routes, mobile 390px, session loading-state resolution, budget thresholds and noindex/favicon checks.
