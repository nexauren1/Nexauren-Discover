import {esc} from "../utils.js";
import {brand,emptyState} from "../components.js";
const navGroups=[
 ["WORKSPACE",[
  ["/studio/","▦","Overview"],
  ["/studio/listings/","◇","My Listings"],
  ["/studio/competitors/","⌁","Competitors"],
  ["/studio/campaigns/","↗","Campaigns"],
  ["/studio/analytics/","◷","Performance"]
 ]],
 ["ACCOUNT",[
  ["/studio/billing/","◈","Billing & Payments"]
 ]]
];
function shell(path,content,title){
 const side=navGroups.map(g=>'<div class="sidebar-label '+(g[0]==="WORKSPACE"?"":"spaced")+'">'+g[0]+'</div><nav class="studio-nav">'+g[1].map(n=>{const active=path===n[0]||(n[0]!=="/studio/"&&path.startsWith(n[0]));return '<a href="'+n[0]+'" class="'+(active?'active':'')+'"'+(active?' aria-current="page"':'')+'><span class="nav-ico">'+n[1]+'</span>'+n[2]+'</a>';}).join("")+'</nav>').join("");
 return '<div class="preview-banner"><i class="preview-dot"></i><span>Owner Studio</span><span data-studio-session-banner>Connecting account…</span></div><div class="studio-shell"><aside class="studio-sidebar" data-studio-sidebar>'+brand('studio-brand')+'<a class="studio-back" href="/">← Back to Discover</a>'+side+'<div class="studio-side-bottom"><strong>Need a hand?</strong><p>Find guidance about listings and campaigns.</p><a class="text-link" href="/help/">Open Help Center ↗</a></div></aside><main class="studio-main"><header class="studio-topbar"><div class="breadcrumb"><span>Owner Studio</span><b>/</b><strong>'+esc(title)+'</strong></div><div class="studio-top-actions"><span class="status-badge"><i></i><span data-studio-account-state>Connecting account…</span></span><button class="mobile-menu studio-nav-toggle" data-studio-menu type="button" aria-label="Open workspace menu">☰</button><a class="button button-small button-secondary" data-studio-signin href="/login/">Sign in</a><button class="button button-small button-secondary" data-studio-signout type="button" hidden>Sign out</button></div></header><div class="studio-content">'+content+'</div><footer class="studio-footer"><span>© 2026 Nexauren Discover</span><span>OWNER STUDIO</span></footer></main></div><div class="toast-region" aria-live="polite"></div>';
}
function heading(kicker,title,desc,action){return '<div class="studio-heading"><div><div class="eyebrow">'+esc(kicker)+'</div><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div>'+(action||'')+'</div>'}
function notice(title,text){return '<div class="workspace-callout"><span class="callout-ico">i</span><div><strong>'+esc(title)+'</strong><p>'+esc(text)+'</p></div></div>'}
function overview(){
 return heading("OWNER WORKSPACE","Your Discover workspace","Manage your products, review submissions and plan promotion from one place.")+
 '<div class="workspace-callout" data-overview-session role="status"><span class="callout-ico">✓</span><div><strong>Checking your account</strong><p>Confirming access to your private workspace…</p></div></div>'+
 '<div class="studio-grid">'+
  '<article class="studio-card"><div class="kicker">01 · START HERE</div><h2>Submit a product</h2><p>Add your website and explain what it offers. Every new listing goes through editorial review.</p><a class="card-action" href="/studio/listings/new/">Submit a listing ↗</a></article>'+
  '<article class="studio-card"><div class="kicker">02 · YOUR PRODUCTS</div><h2>My Listings</h2><p>See products linked to your account, check review status or claim an eligible published listing.</p><a class="card-action" href="/studio/listings/">Open my listings ↗</a></article>'+
  '<article class="studio-card"><div class="kicker">03 · GROWTH</div><h2>Campaigns</h2><p>Plan a sponsored campaign after at least one published product is linked to your account.</p><a class="card-action" href="/studio/campaigns/">Manage campaigns ↗</a></article>'+
 '</div>'+
 '<section class="studio-card" style="margin-top:16px"><div class="kicker">HOW DISCOVER WORKS</div><h2>Four clear steps</h2><div class="setup-list">'+
  '<div class="setup-step"><span>1</span><div><strong>Submit your product</strong><small>Provide its public website, description and category.</small></div></div>'+
  '<div class="setup-step"><span>2</span><div><strong>Editorial review</strong><small>Your listing stays private while the Discover team checks it.</small></div></div>'+
  '<div class="setup-step"><span>3</span><div><strong>Connect the approved listing</strong><small>Approved submissions can be linked to your verified account.</small></div></div>'+
  '<div class="setup-step"><span>4</span><div><strong>Use your owner tools</strong><small>Compare competitors, review measured activity and plan campaigns.</small></div></div>'+
 '</div><div style="margin-top:18px"><a class="button button-primary" href="/studio/listings/new/">Submit your first listing</a></div></section>';
}
function listingsPage(){
 return heading("YOUR PRODUCTS","My Listings","One place for published products, submissions waiting for review and existing listings you can claim.",'<a class="button button-primary" href="/studio/listings/new/">＋ Submit listing</a>')+
 '<section class="studio-card owner-listings-panel" data-owner-listings>'+
  '<div class="kicker">PUBLISHED PRODUCTS</div><h2>Connected to your account</h2>'+
  '<div class="owner-data-message" data-owned-list-message role="status">Loading your products…</div>'+
  '<div class="owner-listings-grid" data-owned-list></div>'+
 '</section>'+
 '<section class="studio-card" data-owner-submissions>'+
  '<div class="kicker">EDITORIAL REVIEW</div><h2>Submitted for review</h2>'+
  '<p>New products stay private until the editorial team approves them.</p>'+
  '<div class="owner-submission-list" data-owner-submission-list><div class="panel-loading">Loading submissions…</div></div>'+
 '</section>'+
 '<section class="studio-card claim-listings-panel" data-claimable-listings>'+
  '<div class="kicker">EXISTING DISCOVER PRODUCTS</div><h2>Claim a published product</h2>'+
  '<p>Products submitted with your verified email can be connected to your account after approval.</p>'+
  '<div class="owner-data-message" data-claim-list-message role="status">Checking eligible products…</div>'+
  '<div class="claimable-listings-grid" data-claimable-list></div>'+
 '</section>';
}
function newListing(){
 return heading("YOUR PRODUCTS / NEW LISTING","Submit a listing","Share accurate information about your product. Your submission is private until the editorial team reviews it.")+
 '<form class="studio-card listing-submit-form" data-listing-form>'+
  '<div class="kicker">01 · PRODUCT INFORMATION</div><h2>What are you submitting?</h2>'+
  '<div class="form-grid">'+
   '<div class="field"><label for="listingName">Product name</label><input id="listingName" name="website_name" required minlength="2" maxlength="80" placeholder="Your product name"></div>'+
   '<div class="field"><label for="listingType">Product type</label><select id="listingType" name="product_type" required><option value="">Choose a type</option><option value="tool">Tool</option><option value="software">Software</option><option value="application">Application</option><option value="platform">Platform</option><option value="business">Business</option><option value="service">Service</option><option value="resource">Resource</option><option value="other">Other</option></select></div>'+
   '<div class="field full"><label for="listingCategory">Category</label><select id="listingCategory" name="category_slug" data-owner-category-select required><option value="">Choose a category</option><option value="tools-software">Tools &amp; Software</option><option value="ai-technology">AI &amp; Technology</option><option value="websites-platforms">Websites &amp; Platforms</option><option value="apps-games">Apps &amp; Games</option><option value="business-services">Business &amp; Services</option><option value="education-resources">Education &amp; Learning</option><option value="design-creativity">Design &amp; Creativity</option><option value="other">Other Projects</option></select></div>'+
   '<div class="field full"><label for="listingWebsite">Official website</label><input id="listingWebsite" name="website_url" type="url" required pattern="https://.*" placeholder="https://example.com"><small>Use the public HTTPS address for your product.</small></div>'+
   '<div class="field full"><label for="listingShort">Short description</label><input id="listingShort" name="short_description" required minlength="40" maxlength="180" placeholder="Explain what makes this product useful in one sentence"><small>40–180 characters.</small></div>'+
   '<div class="field full"><label for="listingDescription">Full description</label><textarea id="listingDescription" name="long_description" required minlength="80" maxlength="4000" rows="5" placeholder="What does it do? Who is it for? What can people use it to accomplish?"></textarea><small>At least 80 characters. Keep it factual and specific.</small></div>'+
  '</div>'+
  '<div class="kicker" style="margin-top:24px">02 · VISUALS AND DETAILS</div><h2>Help people recognize it</h2>'+
  '<div class="form-grid">'+
   '<div class="field"><label for="listingLogoUrl">Logo image URL <span>(optional)</span></label><input id="listingLogoUrl" type="url" pattern="https://.*" placeholder="https://example.com/logo.png"></div>'+
   '<div class="field"><label for="listingCoverUrl">Cover image URL <span>(optional)</span></label><input id="listingCoverUrl" type="url" pattern="https://.*" placeholder="https://example.com/cover.jpg"></div>'+
   '<div class="field full"><label for="listingFeatures">Key features <span>(optional)</span></label><textarea id="listingFeatures" rows="3" placeholder="One feature per line"></textarea></div>'+
   '<div class="field full"><label for="listingTags">Tags <span>(optional)</span></label><input id="listingTags" placeholder="e.g. productivity, automation, design"></div>'+
  '</div>'+
  '<div class="workspace-callout" style="margin-top:18px"><span class="callout-ico">i</span><div><strong>Before you submit</strong><p>Only submit a product you own or are authorized to represent. Image fields accept public HTTPS links; direct file uploads are not available yet. Submission does not publish the listing or start a paid campaign.</p></div></div>'+
  '<label class="field consent-field" style="margin-top:18px"><span><input id="listingConsent" type="checkbox" required> I confirm that these details are accurate and that I am authorized to submit this product.</span></label>'+
  '<div class="form-actions"><a class="button button-secondary" href="/studio/listings/">Cancel</a><button class="button button-primary" type="submit">Submit for editorial review ↗</button></div>'+
  '<div class="inline-message" data-listing-message role="status" aria-live="polite"></div>'+
 '</form>';
}

function campaignsPage(){
 return heading("WORKSPACE / CAMPAIGNS","Campaigns","Manage real campaign drafts, verified payment states and editorial rewards.",'<a class="button button-primary" href="/studio/campaigns/new/">＋ Create campaign</a>')+
 '<section class="studio-card owner-data-panel" data-owner-campaigns><div class="panel-loading"><span class="loading-dot"></span> Loading your campaigns…</div><div class="owner-data-message" data-campaign-list-message role="status"></div><div class="owner-campaign-list" data-campaign-list></div></section>';
}
function newCampaign(){
 const packageCards='<div class="campaign-package-grid">'+
  '<article class="package-mini" data-package-card="quick"><span class="package-tag">ENTRY</span><strong>Quick Highlight</strong><b>US$1–4.99</b><small>3 days · Basic highlighted card · No articles</small></article>'+
  '<article class="package-mini" data-package-card="blue"><span class="package-tag">BLUE GLOW</span><strong>Blue Spotlight</strong><b>US$5–9.99</b><small>7 days · Blue badge · 2 original articles</small></article>'+
  '<article class="package-mini" data-package-card="gold"><span class="package-tag">GOLD PRESTIGE</span><strong>Gold Spotlight</strong><b>US$10–19.99</b><small>14 days · Gold badge · 2 articles · Launch Kit</small></article>'+
  '<article class="package-mini" data-package-card="diamond"><span class="package-tag">DIAMOND ELITE</span><strong>Diamond Spotlight</strong><b>US$20–50</b><small>30 days · Diamond badge · 10 articles · Full Launch Kit</small></article>'+
 '</div>';
 const preview='<section class="tier-preview tier-blue" data-tier-preview data-tier="blue" aria-live="polite">'+
  '<div class="tier-preview-top"><div><div class="kicker">PACKAGE INCLUDED IN YOUR BUDGET</div><h3 data-tier-name>Blue Spotlight</h3><p data-tier-description>A luminous blue identity plus two original blog articles.</p></div><span class="tier-badge blue" data-tier-badge>BLUE GLOW</span></div>'+
  '<div class="tier-reward-grid"><div><strong data-tier-duration>7 days</strong><small>Promotion period</small></div><div><strong data-tier-articles>2 articles</strong><small>Editorial rewards</small></div><div><strong data-tier-kit>Not included</strong><small>Launch Kit</small></div></div>'+
  '<ul class="tier-benefits" data-tier-benefits><li>Blue luminous product border</li><li>Priority in paid Featured placements</li><li>Expanded verified performance report</li></ul>'+
 '</section>';
 return heading("WORKSPACE / CAMPAIGNS","Create a campaign","Follow the steps below. Your full budget is a one-time payment, not a daily or monthly subscription.")+
 '<form class="studio-card campaign-builder" data-campaign-form>'+
  '<section class="campaign-step">'+
   '<div class="campaign-step-heading"><span class="campaign-step-number">01</span><div><div class="kicker">CAMPAIGN SETUP</div><h2>Choose what to promote</h2><p>Start with the product and the goal. You can review everything before payment.</p></div></div>'+
   '<div class="campaign-fields">'+
    '<div class="field full"><label for="campaignName">Campaign name</label><input id="campaignName" required minlength="3" maxlength="80" placeholder="e.g. Product launch"></div>'+
    '<div class="field full"><label for="campaignListing">Product to promote</label><select id="campaignListing" required><option value="">Select a product from your account</option></select><small>Only published products verified as belonging to your account can be promoted.</small></div>'+
    '<div class="field"><label for="campaignObjective">Main objective</label><select id="campaignObjective"><option value="discovery">Help people discover my product</option><option value="visibility">Increase product visibility</option><option value="traffic">Send visitors to my website</option></select></div>'+
    '<div class="field"><label for="campaignRegion">Audience region</label><select id="campaignRegion"><option value="global">Global</option><option value="africa">Africa</option><option value="europe">Europe</option><option value="north_america">North America</option><option value="asia_pacific">Asia-Pacific</option><option value="latin_america">Latin America</option></select></div>'+
   '</div>'+
  '</section>'+
  '<section class="campaign-step">'+
   '<div class="campaign-step-heading"><span class="campaign-step-number">02</span><div><div class="kicker">TOTAL CAMPAIGN BUDGET</div><h2>Set the amount you want to spend</h2><p>Your budget automatically selects the matching package and promotion period.</p></div></div>'+
   '<div class="campaign-budget-panel">'+
    '<div class="budget-selection-row">'+
     '<label class="budget-input-control" for="campaignBudgetInput"><span>Enter total budget</span><span class="budget-number-wrap"><span>US$</span><input id="campaignBudgetInput" type="number" min="1" max="50" step="0.5" value="5.00" inputmode="decimal" aria-label="Exact campaign budget in US dollars"></span></label>'+
     '<div class="budget-total-display"><span>ONE-TIME TOTAL</span><strong data-budget-value>US$5.00</strong><small>No recurring charge</small></div>'+
    '</div>'+
    '<label class="budget-slider-label" for="campaignBudget">Or drag to adjust your budget</label>'+
    '<input class="range" type="range" min="1" max="50" step="0.5" value="5" id="campaignBudget" aria-label="Campaign budget from 1 to 50 US dollars">'+
    '<div class="budget-meta"><span>US$1 minimum</span><span>US$50 maximum</span></div>'+
    '<div class="budget-presets" aria-label="Quick budget choices"><span>Quick choices</span><button type="button" data-budget-preset="3">US$3</button><button type="button" data-budget-preset="7">US$7</button><button type="button" data-budget-preset="15">US$15</button><button type="button" data-budget-preset="35">US$35</button></div>'+
    '<div class="budget-summary-grid">'+
     '<div><span>Selected package</span><strong data-tier-summary>Blue Spotlight</strong></div>'+
     '<div><span>Promotion period</span><strong data-duration-summary>7 days</strong></div>'+
     '<div><span>Editorial articles</span><strong data-articles-summary>2</strong></div>'+
     '<div><span>Launch Kit</span><strong data-kit-summary>Not included</strong></div>'+
     '<div><span>Average per day</span><strong data-budget-average>US$0.71</strong><small>For comparison only. Not charged separately.</small></div>'+
    '</div>'+
    '<div class="campaign-budget-note"><strong>The amount above is the full campaign price.</strong><span>It is paid once at checkout. There is no daily billing or automatic renewal.</span></div>'+
   '</div>'+
   '<div class="package-bands-heading"><strong>Package levels</strong><span>The highlighted package is selected by your budget.</span></div>'+
   packageCards+
  '</section>'+
  '<section class="campaign-step">'+
   '<div class="campaign-step-heading"><span class="campaign-step-number">03</span><div><div class="kicker">FINAL REVIEW</div><h2>Check your benefits before paying</h2><p>Review the package, duration and included deliverables.</p></div></div>'+
   preview+
   '<label class="campaign-confirm"><input id="campaignConfirm" type="checkbox" required><span>I have reviewed the one-time total and the benefits included in this package.</span></label>'+
   '<div class="campaign-trust-note"><strong>Transparent promotion.</strong><p>Paid campaigns are labelled Sponsored. Payment does not buy organic ranking, Google ranking, guaranteed traffic, clicks or sales. Editorial articles are original work and are subject to factual review.</p></div>'+
  '</section>'+
  '<div class="form-actions"><a class="button button-secondary" href="/studio/campaigns/">Cancel</a><button class="button button-primary" type="submit">Confirm budget & continue to payment ↗</button></div>'+
  '<div class="inline-message" data-campaign-message role="status" aria-live="polite"></div>'+
 '</form>';
}
function analyticsPage(){
 return heading("WORKSPACE / ANALYTICS","Performance report","See what real visitors do on Nexauren Discover. External search and social metrics stay separate until connected.")+
 '<section class="studio-card owner-report" data-owner-analytics>'+
  '<div class="report-toolbar"><div><div class="kicker">MEASURED ACTIVITY · FIRST-PARTY DATA</div><p class="report-period" data-report-period>Last 30 days</p></div><label class="report-period-select">Period <select data-report-days><option value="7">7 days</option><option value="30" selected>30 days</option><option value="90">90 days</option></select></label></div>'+
  '<div class="report-metrics">'+
   '<div class="report-metric"><span>Valid impressions</span><strong data-metric="impressions">—</strong><small>Cards rendered in visible placements</small></div>'+
   '<div class="report-metric"><span>Listing views</span><strong data-metric="views">—</strong><small>Approved listing detail visits</small></div>'+
   '<div class="report-metric"><span>Outbound clicks</span><strong data-metric="outbound_clicks">—</strong><small>Visits sent to your website</small></div>'+
   '<div class="report-metric"><span>Search result clicks</span><strong data-metric="search_result_clicks">—</strong><small>Clicks from Discover search</small></div>'+
   '<div class="report-metric"><span>Share actions / visits</span><strong data-metric="shares">—</strong><small>Share button and tracked link activity</small></div>'+
   '<div class="report-metric"><span>Saved by visitors</span><strong data-metric="saves">—</strong><small>Save actions recorded on Discover</small></div>'+
   '<div class="report-metric"><span>Outbound click rate</span><strong data-metric="ctr">—</strong><small>Outbound clicks / visible impressions</small></div>'+
  '</div>'+
  '<div class="report-chart-wrap"><div class="report-chart-heading"><div><div class="kicker">ACTIVITY OVER TIME</div><h3>Daily performance</h3></div><span data-report-last-refresh>Not refreshed yet</span></div><div class="report-chart" data-report-chart><div class="chart-placeholder">No measured events yet.</div></div><div class="report-chart-labels" data-report-chart-labels></div></div>'+
  '<div class="report-channel-wrap"><div class="kicker">ORGANIC VS SPONSORED</div><div class="report-channel-grid">'+
   '<div class="channel-card organic-channel"><strong>Organic</strong><div class="channel-metrics"><div><span data-channel="organic" data-channel-metric="impressions">—</span><small>Impressions</small></div><div><span data-channel="organic" data-channel-metric="views">—</span><small>Views</small></div><div><span data-channel="organic" data-channel-metric="outbound_clicks">—</span><small>Outbound clicks</small></div></div><small>Unpaid discovery activity</small></div>'+
   '<div class="channel-card sponsored-channel"><strong>Sponsored</strong><div class="channel-metrics"><div><span data-channel="sponsored" data-channel-metric="impressions">—</span><small>Impressions</small></div><div><span data-channel="sponsored" data-channel-metric="views">—</span><small>Views</small></div><div><span data-channel="sponsored" data-channel-metric="campaign_clicks">—</span><small>Campaign clicks</small></div></div><small>Activity from paid campaigns</small></div>'+
  '</div></div>'+
  '<div class="report-sources"><div class="kicker">CONNECTED DATA SOURCES</div><div class="source-status-list" data-report-sources><p>Checking source connections…</p></div></div>'+
  '<div class="report-disclaimer" data-report-message role="status">Reports only include verified activity collected by Discover. No traffic, sales or external search performance is estimated.</div>'+
  '<div class="report-footnote">CTR is calculated only when valid impressions and clicks are available. Google Search Console, Google Analytics and social data require separate owner authorization.</div>'+
 '</section>';
}
function competitorsPage(){
 return heading("WORKSPACE / MARKET RESEARCH","Competitor research","Compare your product's public positioning with competitors. Save pricing observations, strengths and market opportunities — never estimated private traffic or sales.")+
 '<section class="studio-card competitor-workspace">'+
  '<div class="competitor-form-head"><div><div class="kicker">PRIVATE OWNER RESEARCH</div><h2>Add a competitor</h2><p>Competitor details are private to your account and linked to one of your approved listings.</p></div><span class="competitor-mark">↔</span></div>'+
  '<form class="competitor-form" data-competitor-form>'+
   '<div class="form-grid">'+
    '<div class="field full"><label for="competitorOwnListing">Your product</label><select id="competitorOwnListing" required><option value="">Load your verified listings…</option></select><small>Only published listings owned by your account can be benchmarked.</small></div>'+
    '<div class="field"><label for="competitorName">Competitor name</label><input id="competitorName" required minlength="2" maxlength="100" placeholder="Company or product name"></div>'+
    '<div class="field"><label for="competitorUrl">Public website</label><input id="competitorUrl" type="url" required placeholder="https://example.com"></div>'+
    '<div class="field full"><label for="competitorPricing">Pricing observation</label><textarea id="competitorPricing" maxlength="800" rows="2" placeholder="Publicly listed plan or price. Include the page and date checked."></textarea></div>'+
    '<div class="field"><label for="competitorStrengths">Visible strengths</label><textarea id="competitorStrengths" maxlength="1200" rows="3" placeholder="What is clearly visible on their public website?"></textarea></div>'+
    '<div class="field"><label for="competitorOpportunity">Opportunity for your product</label><textarea id="competitorOpportunity" maxlength="1200" rows="3" placeholder="What gap could your product address?"></textarea></div>'+
    '<div class="field full"><label for="competitorPositioning">Positioning notes</label><textarea id="competitorPositioning" maxlength="1200" rows="2" placeholder="Audience, positioning, features or public messaging."></textarea></div>'+
   '</div>'+
   '<div class="form-actions"><span class="kicker">HTTPS WEBSITES ONLY</span><button class="button button-primary" type="submit">Save competitor ↗</button></div>'+
   '<div class="inline-message" data-competitor-message role="status" aria-live="polite"></div>'+
  '</form>'+
 '</section>'+
 '<section class="studio-card competitor-list-panel" data-owner-competitors>'+
  '<div class="competitor-list-heading"><div><div class="kicker">YOUR COMPARISON SET</div><h2>Saved competitors</h2></div><label>Filter by your listing <select data-competitor-filter><option value="">All listings</option></select></label></div>'+
  '<div class="owner-data-message" data-competitor-list-message role="status">Loading competitor records…</div>'+
  '<div class="competitor-list" data-competitor-list></div>'+
 '</section>'+
 notice("Data integrity","Discover cannot see a competitor's private traffic, revenue or customer analytics. This workspace stores public website references and research notes you enter, with the date last reviewed.");
}
function billingPage(){
 return heading("FINANCIAL / BILLING","Billing & payments","Check your payment connection and review confirmed campaign payments.")+
 '<section class="studio-card paypal-readiness"><div class="kicker">PAYMENT CONNECTION</div><h2>Secure payment setup</h2><p>Check that your payment provider is ready. Never enter private payment credentials into a message or public form.</p><div class="detail-actions"><button class="button button-primary" type="button" data-paypal-verify>Check payment connection</button><span class="payment-mode-note">SECURE CHECKOUT</span></div><div class="owner-data-message" data-payment-list-message role="status" aria-live="polite">Sign in with a verified account to check the Sandbox connection.</div></section>'+
 '<section class="studio-card owner-data-panel" data-owner-payments><div class="kicker">VERIFIED TRANSACTIONS</div><h2>Payment history</h2><p>Only captures confirmed by PayPal and reconciled by the Discover Worker appear here.</p><div class="owner-payment-list" data-payment-list><div class="panel-loading">Loading payment records…</div></div></section>';
}
function settingsPage(){
 return heading("ACCOUNT / SETTINGS","Studio settings","Manage your owner profile, business details, notifications and security.")+notice("Connect your account","Sign in with your verified account to manage your workspace preferences.")+'<a class="button button-primary" href="/login/">Sign in</a>';
}
export function renderStudio(path){
 let content,title;
 if(path==="/studio/"||path==="/studio") {content=overview();title="Overview"}
 else if(path==="/studio/listings/"){content=listingsPage();title="My Listings"}
 else if(path==="/studio/listings/new/"){content=newListing();title="Create Listing"}
 else if(path.startsWith("/studio/listings/")&&path.endsWith("/edit/")){content=notice("Editing is not available yet","This version lets you submit and track listings. Contact the Discover team to request a change to an approved listing.")+'<a class="button button-primary" href="/studio/listings/">Back to My Listings</a>';title="My Listings"}
 else if(path==="/studio/campaigns/"){content=campaignsPage();title="Campaigns"}
 else if(path==="/studio/campaigns/new/"){content=newCampaign();title="Create Campaign"}
 else if(path==="/studio/competitors/"){content=competitorsPage();title="Competitors"}
 else if(path.startsWith("/studio/campaigns/")){content=notice("Campaign not found","No campaign record is available for this staging workspace.")+emptyState("↗","No campaign details","Create a campaign after connecting an owner account.",'<a class="button button-primary" href="/studio/campaigns/new/">Create campaign</a>');title="Campaign detail"}
 else if(path==="/studio/analytics/"){content=analyticsPage();title="Analytics"}
 else if(path==="/studio/billing/"){content=billingPage();title="Billing"}

 else {content=notice("Page not found","This Owner Studio route does not exist. Use the navigation to open a supported workspace page.")+emptyState("⌕","Studio page not found","Return to the Owner Studio overview and choose a valid page.",'<a class="button button-primary" href="/studio/">Back to overview</a>');title="Not found"}
 return shell(path,content,title);
}