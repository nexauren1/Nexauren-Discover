async function renderPublicPage(request,env,url) {
  if(!env.DB || !env.ASSETS) return new Response("Discover is not configured.",{status:503});
  const path=url.pathname;
  if(path==="/categories"||path.startsWith("/category/")) {
    return new Response("Public categories are not available.",{status:410,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex,nofollow","cache-control":"no-store"}});
  }
  let content="",image=null;
  let title="Nexauren Discover — Prepare and share your product page";
  let description="Submit your website. We prepare a polished English draft, send it privately for your approval and publish only after you approve.";
  let canonical=siteOrigin(env,url)+path;
  let robots="index,follow";
  const jsonLd={"@context":"https://schema.org","@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)+"/","description":description,"publisher":{"@type":"Organization","name":"Nexauren","url":"https://www.nexaurenstory.com/"}};
  if(path==="/") {
    title="Nexauren Discover — Your product deserves a polished page";
    description="Submit one website URL. Nexauren Discover prepares a private English draft for the owner to review and approve before publication.";
    content='<section class="hero hero-waitlist"><div class="hero-copy"><p class="eyebrow">A BETTER WAY TO SHARE YOUR PRODUCT</p><h1>Your product deserves a <span>clear, polished page.</span></h1><p class="hero-text">Share your website with Nexauren Discover. We collect the key public information, prepare a well-structured English product page and send it to you privately for approval.</p><div class="hero-actions"><a class="button button-primary" href="/submit">Submit your product <span aria-hidden="true">↗</span></a><a class="button button-quiet" href="/about">How it works</a></div><div class="hero-note"><span class="status-dot"></span>Free to submit · No account required · Nothing public before approval</div></div><div class="hero-visual" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-center"><span>N</span><small>DISCOVER</small></div><div class="orbit-node node-one">SUBMIT</div><div class="orbit-node node-two">APPROVE</div><div class="orbit-node node-three">SHARE</div></div></section><section class="section-block workflow-section"><div class="section-heading"><div><p class="eyebrow">SIMPLE OWNER-APPROVAL FLOW</p><h2>From website URL to a page you can share.</h2></div></div><div class="workflow-steps"><article class="workflow-step"><span>01</span><h3>Submit your website</h3><p>Provide your product website and an email address where we can reach the owner. No account is needed.</p></article><article class="workflow-step"><span>02</span><h3>Review your private draft</h3><p>We gather the available details, organise the description in English and send you a private preview. Nothing is published yet.</p></article><article class="workflow-step"><span>03</span><h3>Approve, publish and share</h3><p>Approve the draft when it is accurate. We publish your page and email you a public share link and a separate private edit link.</p></article></div></section><section class="submit-banner"><div><p class="eyebrow">READY TO INTRODUCE YOUR PROJECT?</p><h2>Start with one website address.</h2><p>You can review and approve the page before anyone else can see it.</p></div><a class="button button-primary" href="/submit">Submit your website <span aria-hidden="true">↗</span></a></section>';
    jsonLd={"@context":"https://schema.org","@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)+"/","description":description};
  } else if(path.startsWith("/website/")) {
    const slug=decodeURIComponent(path.slice("/website/".length));
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,description,tagline,short_description,long_description,tags_json,features_json,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at,updated_at FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(slug).first();
    if(!site)return await htmlResponse(env,url,{title:"Product page unavailable | Nexauren Discover",description:"This product page is no longer available.",content:pageIntro("PAGE UNAVAILABLE","This product page is unavailable","The page may have been removed or its address may have changed.")+'<a class="button button-primary" href="/">Nexauren Discover</a>',robots:"noindex,nofollow"});
    title=site.website_name+" | Nexauren Discover";
    description=site.short_description||site.description||"An independent product page on Nexauren Discover.";
    const host=shortHost(site.website_url);
    const tags=jsonArray(site.tags_json).slice(0,6),features=jsonArray(site.features_json).slice(0,8);
    const platforms=jsonArray(site.platforms_json).slice(0,6),gallery=jsonArray(site.gallery_json).slice(0,5);
    const heroImage=site.image_url||gallery[0]||"";
    const galleryHtml=gallery.length?'<div class="detail-gallery">'+gallery.map(item=>'<img src="'+escapeHtml(item)+'" alt="'+escapeHtml(site.website_name)+' screenshot" loading="lazy" referrerpolicy="no-referrer">').join("")+'</div>':"";
    const links=[["github_url","GitHub"],["documentation_url","Documentation"],["social_url","Social media"]].filter(([key])=>site[key]).map(([key,label])=>'<a class="detail-secondary-link" href="'+escapeHtml(site[key])+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>').join("");
    content='<article class="website-detail">'+
      '<div class="detail-cover-frame"><img class="detail-cover" src="'+escapeHtml(heroImage)+'" alt="'+escapeHtml(site.website_name)+' product preview" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="detail-cover detail-cover-empty" hidden><span class="detail-cover-logo">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer">':"")+'</span><small>Product image unavailable</small></div></div>'+
      '<div class="detail-heading"><div class="site-icon site-icon-large">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':"")+'<span>'+escapeHtml(site.website_name.slice(0,1).toUpperCase())+'</span></div><div><p class="site-host">'+escapeHtml(host)+'</p></div></div>'+
      '<h1>'+escapeHtml(site.website_name)+'</h1>'+(site.tagline?'<p class="detail-tagline">'+escapeHtml(site.tagline)+'</p>':"")+
      '<div class="detail-description detail-description-structured">'+descriptionHtml(site.short_description||site.description)+'</div>'+
      (tags.length?'<div class="detail-tags">'+tags.map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+
      (platforms.length?'<div class="detail-facts">'+platforms.map(value=>'<span>'+escapeHtml(value)+'</span>').join("")+'</div>':"")+
      '<div class="detail-actions"><a class="button button-primary" href="'+escapeHtml(site.website_url)+'" target="_blank" rel="noopener noreferrer">Visit official website <span aria-hidden="true">↗</span></a>'+links+'</div>'+
      (features.length?'<section class="detail-long-description"><h2>Key features</h2><ul>'+features.map(feature=>'<li>'+escapeHtml(feature)+'</li>').join("")+'</ul></section>':"")+
      (site.long_description?'<section class="detail-long-description"><h2>About this product</h2>'+descriptionHtml(site.long_description)+'</section>':"")+galleryHtml+
      '<p class="detail-footnote">This product page was reviewed and approved by its owner.</p></article>';
    jsonLd={"@context":"https://schema.org","@type":"WebPage","name":site.website_name,"url":siteOrigin(env,url)+"/website/"+encodeURIComponent(slug),"description":site.long_description||site.short_description||site.description,"image":site.image_url,"isPartOf":{"@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)}};
    image=site.image_url||site.favicon_url;
  } else if(path==="/submit") {
    title="Submit your website | Nexauren Discover";
    description="Submit your product website and owner contact email. We prepare an English draft and publish only after owner approval.";
    content=pageIntro("INTRODUCE YOUR PRODUCT","Submit your website","Start with your product website and an email address for the owner. We will prepare the listing for you.")+
      '<div class="form-layout"><form id="submission-form" class="submission-form" novalidate>'+
      '<div class="form-section-title"><span>01</span><div><strong>Website details</strong><small>We collect the product information from your public website.</small></div></div>'+
      '<div class="form-row"><label for="website_url">Product website URL</label><input id="website_url" name="website_url" type="url" placeholder="https://yourproduct.com" autocomplete="url" required maxlength="2048"></div>'+
      '<div class="form-section-title"><span>02</span><div><strong>Owner contact</strong><small>Your email stays private and is never shown on the product page.</small></div></div>'+
      '<div class="form-row"><label for="contact_email">Owner contact email</label><input id="contact_email" name="contact_email" type="email" placeholder="you@example.com" autocomplete="email" required maxlength="254"><small>We use this address to send your private draft, approval reminder and page links.</small></div>'+
      '<div class="honeypot" aria-hidden="true"><label for="company_website">Leave this field empty</label><input id="company_website" name="company_website" type="text" tabindex="-1" autocomplete="off"></div>'+
      '<label class="checkbox-row"><input id="confirmation" name="confirmation" type="checkbox" required><span>I own this product or am authorised to represent it, and I agree to receive product-review emails from Nexauren Discover.</span></label>'+
      '<p class="form-message" id="form-message" role="status" aria-live="polite"></p><button class="button button-primary button-submit" type="submit">Submit website <span aria-hidden="true">↗</span></button>'+
      '<p class="form-smallprint">Free to submit. No account is required. Your page is not published until you approve the private draft.</p></form>'+
      '<aside class="form-aside"><div class="aside-mark">N</div><h2>We prepare the draft for you.</h2><p>Our team gathers available public information and organises it into a clear English product page.</p><ul><li>Product name and summary</li><li>Product logo and preview image</li><li>Structured description and key features</li><li>Private owner approval link</li></ul><div class="auto-detect-note">After approval, you receive a public share link and a separate private link to edit your page. No account is required.</div></aside></div>';
  } else if(path==="/about") {
    title="How Nexauren Discover works";
    description="A submission-first workflow for creating useful product pages with owner approval.";
    content=pageIntro("HOW IT WORKS","A product page, prepared with you in mind","Nexauren Discover helps independent products present themselves clearly. We prepare the page; the owner decides whether it becomes public.")+
      '<div class="content-panel"><h2>1. Submit a website</h2><p>Send us your product website and a private owner contact email. You do not need to create an account or write the listing yourself.</p><h2>2. Review a private draft</h2><p>We gather public product information, verify available imagery and prepare an organised English description. We email you a private preview that expires after seven days.</p><h2>3. Approve before publication</h2><p>Nothing is published until you approve the draft. If you have not responded during the final 48 hours, we send one reminder before the link expires.</p><h2>4. Share and edit your page</h2><p>After approval, we email you the public page link and a separate private edit link. You can update the main product copy without creating an account. Keep the private edit link secure.</p><h2>Language</h2><p>Your official website can be in any language. The product page prepared by Nexauren Discover is written in English.</p><a class="button button-primary" href="/submit">Submit your website</a></div>';
  } else if(path==="/privacy") {
    title="Privacy | Nexauren Discover";
    description="How Nexauren Discover uses website details, owner contact emails and private access links.";
    content=pageIntro("POLICIES","Privacy","We use only the information needed to prepare, review, publish and maintain a product page.")+
      '<div class="content-panel"><h2>Website information</h2><p>We retrieve public product information such as the product name, descriptions, logo, images, tags and feature details to prepare the draft.</p><h2>Owner contact</h2><p>The contact email submitted by the owner is private. It is used for the draft, approval reminder, publication confirmation and support. It is never displayed on the public product page.</p><h2>Private approval link</h2><p>The approval link is a private bearer link, expires after seven days and allows the recipient to approve or decline the draft. We send one reminder during the final 48 hours if no decision has been recorded.</p><h2>Private edit link</h2><p>After publication, the owner receives a separate private edit link that remains valid for 180 days. Anyone with that link can edit the public product details, so it should be kept confidential. No account is required.</p><h2>Publication</h2><p>We do not create a public product page until an owner approves the prepared draft.</p><h2>Support</h2><p>Owners can reply to our emails to request assistance, correction or removal.</p></div>';
  } else if(path==="/terms") {
    title="Submission guidelines | Nexauren Discover";
    description="Guidelines for submitting and approving product pages on Nexauren Discover.";
    content=pageIntro("GUIDELINES","Submission guidelines","These guidelines help keep product pages useful, accurate and respectful of their owners.")+
      '<div class="content-panel"><h2>Authorisation</h2><p>Only a founder, employee or authorised representative may approve a product page.</p><h2>Owner approval</h2><p>Submitting a website does not publish it. The owner receives a private draft and must approve it before publication.</p><h2>Accuracy</h2><p>Product names, descriptions, features, logos and images should accurately represent the real product. We may correct formatting and grammar while preserving the meaning of the source.</p><h2>Language</h2><p>The source website may be in any language. Nexauren Discover product pages are published in English.</p><h2>Quality and safety</h2><p>We may decline duplicates, inaccessible websites, spam, phishing, malware, illegal content or products without a clear function.</p><h2>Free service</h2><p>Submissions and product pages are free. We never ask for passwords or payment details to approve a listing.</p></div>';
  } else if(path.startsWith("/review/")) {
    title="Review your private draft | Nexauren Discover";
    description="Check your prepared product page and approve it before publication.";
    robots="noindex,nofollow";canonical=siteOrigin(env,url)+"/review";
    const token=decodeURIComponent(path.slice("/review/".length)),tokenHash=await sha256Hex(token);
    const row=await env.DB.prepare("SELECT id,website_url,website_name,tagline,short_description,long_description,tags_json,features_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,owner_approval_expires_at FROM directory_submissions WHERE (owner_approval_token_hash=? OR owner_reminder_token_hash=?) AND owner_approval_status='awaiting_owner' AND status='pending' AND datetime(owner_approval_expires_at)>datetime('now') LIMIT 1").bind(tokenHash,tokenHash).first();
    if(!row) {
      content=pageIntro("PRIVATE REVIEW","This draft link is unavailable","The private link may have expired or already been used. Reply to the email from Nexauren Discover if you need help.")+'<div class="content-panel"><p>No public product page was created by this link.</p></div>';
    } else {
      const tags=jsonArray(row.tags_json).slice(0,6),features=jsonArray(row.features_json).slice(0,8),platforms=jsonArray(row.platforms_json).slice(0,6);
      content=pageIntro("PRIVATE OWNER REVIEW","Review your product draft","Check the information below. Nothing is public until you approve this page.")+
        '<article class="owner-review-card">'+(row.image_url?'<img class="detail-cover" src="'+escapeHtml(row.image_url)+'" alt="'+escapeHtml(row.website_name)+' product preview" referrerpolicy="no-referrer">':"")+
        '<div class="detail-heading">'+(row.favicon_url?'<div class="site-icon site-icon-large"><img src="'+escapeHtml(row.favicon_url)+'" alt="" referrerpolicy="no-referrer"></div>':"")+'<p class="site-host">'+escapeHtml(shortHost(row.website_url))+'</p></div>'+
        '<h2>'+escapeHtml(row.website_name)+'</h2>'+(row.tagline?'<p class="detail-tagline">'+escapeHtml(row.tagline)+'</p>':"")+
        '<div class="detail-description detail-description-structured">'+descriptionHtml(row.short_description||"")+'</div>'+
        (tags.length?'<div class="detail-tags">'+tags.map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+
        (features.length?'<section class="detail-long-description"><h3>Key features</h3><ul>'+features.map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul></section>':"")+
        (row.long_description?'<section class="detail-long-description"><h3>About this product</h3>'+descriptionHtml(row.long_description)+'</section>':"")+
        (platforms.length?'<p class="detail-facts">'+platforms.map(item=>'<span>'+escapeHtml(item)+'</span>').join("")+'</p>':"")+
        '<p class="owner-review-disclaimer">By approving, you confirm that you own or are authorised to represent this product and that the information is accurate. The listing is free. Approval publishes this page. No account is required.</p>'+
        '<div class="owner-review-actions"><button class="button button-primary" id="owner-approve" type="button">Approve &amp; publish</button><button class="button button-quiet" id="owner-decline" type="button">Decline listing</button></div>'+
        '<p class="form-message" id="owner-review-message" role="status" aria-live="polite"></p><p class="detail-footnote">Private link · Expires in 7 days · One reminder may be sent during the final 48 hours</p></article>';
    }
  } else if(path.startsWith("/manage/")) {
    title="Edit your product page | Nexauren Discover";
    description="Private owner editor for your published Nexauren Discover page.";
    robots="noindex,nofollow";canonical=siteOrigin(env,url)+"/manage";
    const token=decodeURIComponent(path.slice("/manage/".length)),tokenHash=await sha256Hex(token);
    const row=await env.DB.prepare("SELECT website_url,website_name,tagline,short_description,long_description,tags_json,features_json,platforms_json,image_url,owner_edit_expires_at FROM directory_sites WHERE owner_edit_token_hash=? AND status='published' AND datetime(owner_edit_expires_at)>datetime('now') LIMIT 1").bind(tokenHash).first();
    if(!row) {
      content=pageIntro("PRIVATE EDIT","This edit link is unavailable","The private link may have expired. Reply to your Nexauren Discover publication email if you need a new one.")+'<div class="content-panel"><p>Your public page remains unchanged.</p></div>';
    } else {
      const tags=jsonArray(row.tags_json).join(", "),features=jsonArray(row.features_json).join(", "),platforms=jsonArray(row.platforms_json).join(", ");
      content=pageIntro("PRIVATE OWNER EDIT","Update your product page","Make changes to your published information. This link is private and does not require an account.")+
        '<div class="form-layout"><form id="owner-edit-form" class="submission-form owner-edit-form">'+
        '<div class="form-row"><label for="edit_website_name">Product name</label><input id="edit_website_name" name="website_name" value="'+escapeHtml(row.website_name)+'" required maxlength="80"></div>'+
        '<div class="form-row"><label for="edit_tagline">Tagline</label><input id="edit_tagline" name="tagline" value="'+escapeHtml(row.tagline||"")+'" maxlength="100"></div>'+
        '<div class="form-row"><label for="edit_short_description">Short description</label><textarea id="edit_short_description" name="short_description" rows="4" required minlength="40" maxlength="600">'+escapeHtml(row.short_description||"")+'</textarea></div>'+
        '<div class="form-row"><label for="edit_long_description">Full description</label><textarea id="edit_long_description" name="long_description" rows="9" maxlength="4000">'+escapeHtml(row.long_description||"")+'</textarea><small>Use a blank line between paragraphs.</small></div>'+
        '<div class="form-row"><label for="edit_tags">Tags</label><input id="edit_tags" name="tags" value="'+escapeHtml(tags)+'" maxlength="220"><small>Separate tags with commas.</small></div>'+
        '<div class="form-row"><label for="edit_features">Key features</label><textarea id="edit_features" name="features" rows="4">'+escapeHtml(features)+'</textarea><small>Separate features with commas.</small></div>'+
        '<div class="form-row"><label for="edit_platforms">Platforms</label><input id="edit_platforms" name="platforms" value="'+escapeHtml(platforms)+'" maxlength="180"></div>'+
        '<p class="form-message" id="owner-edit-message" role="status" aria-live="polite"></p><button class="button button-primary" type="submit">Save changes</button><p class="form-smallprint">Private edit link · Expires in 180 days · Keep this link secure.</p></form>'+
        '<aside class="form-aside"><div class="aside-mark">N</div><h2>Your public page stays available.</h2><p>Changes are applied to the public page after you save them. This private editor is separate from the public share link.</p><a class="button button-quiet" href="'+escapeHtml(row.website_url)+'" target="_blank" rel="noopener noreferrer">Visit official website ↗</a></aside></div>';
    }
  } else if(path==="/admin") {
    title="Editorial workspace | Nexauren Discover";description="Private editorial workspace for preparing, reviewing and sending owner-approved product drafts.";robots="noindex,nofollow";
    content=pageIntro("EDITORIAL WORKSPACE","Admin dashboard","Prepare product drafts, inspect the editorial queue and send private approval links to owners.")+
      '<section class="admin-panel admin-panel-premium"><div class="admin-auth" id="admin-auth"><div class="admin-auth-mark">N</div><p id="admin-message" role="status" aria-live="polite">Sign in with the authorized Google account to manage Nexauren Discover.</p><p id="admin-account" class="admin-account"></p><button class="button button-primary" id="admin-google-signin" type="button" disabled>Continue with Google <span aria-hidden="true">↗</span></button><button class="button button-quiet" id="admin-signout" type="button" hidden>Sign out</button></div>'+
      '<section class="admin-dashboard" id="admin-dashboard" hidden><div class="admin-dashboard-head"><div><p class="eyebrow">DIRECTORY OPERATIONS</p><h2>Editorial review</h2><p>Review each draft before sending a private approval link. Public pages are created only after owner approval.</p></div><button class="button button-quiet" id="admin-refresh" type="button">Refresh ↻</button></div>'+
      '<form id="admin-candidate-form" class="admin-candidate-form"><div><strong>Prepare a product listing</strong><p>Enter a product website and the owner’s contact email. We prepare the English draft automatically.</p></div><label>Product website URL<input name="website_url" type="url" placeholder="https://product.com" required></label><label>Owner contact email<input name="owner_email" type="email" placeholder="owner@example.com" required></label><button class="button button-primary" type="submit">Prepare draft <span aria-hidden="true">↗</span></button><p id="admin-candidate-message" class="form-message" role="status" aria-live="polite"></p></form>'+
      '<div class="admin-stats" id="admin-stats"></div><div class="admin-tabs" role="tablist" aria-label="Listing status"><button type="button" class="is-active" data-status="pending">Needs review</button><button type="button" data-status="awaiting_owner">Awaiting owner</button><button type="button" data-status="published">Published</button><button type="button" data-status="rejected">Declined</button></div>'+
      '<div class="admin-list-toolbar"><div><h3 id="admin-list-title">Listings to review</h3><p id="admin-list-description">Inspect the full preview before sending it to the owner.</p></div><span id="admin-list-count" class="result-count"></span></div><div id="admin-listings" class="admin-listings"></div></section></section>';
  } else {
    return new Response("Not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex"}});
  }
  return htmlResponse(env,url,{title,description,content,canonical,robots,jsonLd,image});
}
