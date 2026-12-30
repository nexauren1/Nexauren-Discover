import test from "node:test";
import assert from "node:assert/strict";
import { countArticleWords, validateArticleInput } from "../worker/directory/editorial.js";
import { readFileSync } from "node:fs";

const validArticle = () => ({
  title: "A practical guide to independent productivity tools",
  excerpt: "Learn how to compare useful productivity products and choose a tool that fits your workflow.",
  body_markdown: Array.from({length:160},(_,i)=>"This is original editorial guidance with a concrete example, a limitation and a practical way to evaluate the product.").join(" "),
  seo_title: "A guide to independent productivity tools",
  seo_description: "Compare independent tools with practical criteria and clear limitations.",
  status: "draft"
});

test("counts words and validates editorial draft fields", () => {
  const input=validArticle();
  const result=validateArticleInput(input);
  assert.equal(result.ok,true);
  assert.ok(countArticleWords(input.body_markdown)>=150);
  assert.equal(result.value.status,"draft");
});

test("prevents short or incomplete content from being published", () => {
  const input=validArticle();
  input.body_markdown="A short draft with only a few words.";
  const result=validateArticleInput({...input,status:"published"});
  assert.equal(result.ok,false);
  assert.equal(result.field,"body_markdown");
  assert.match(result.message,/150 original words/);
});

test("enforces title, excerpt, body and editorial state limits", () => {
  const input=validArticle();
  assert.equal(validateArticleInput({...input,title:"Tiny"}).ok,false);
  assert.equal(validateArticleInput({...input,excerpt:"Too short"}).ok,false);
  assert.equal(validateArticleInput({...input,body_markdown:"x".repeat(30100)}).ok,false);
  assert.equal(validateArticleInput({...input,status:"live"}).ok,false);
  assert.equal(validateArticleInput({...input,seo_title:"x".repeat(100)}).value.seo_title.length,70);
  assert.equal(validateArticleInput({...input,seo_description:"x".repeat(200)}).value.seo_description.length,160);
});

test("editorial article creation and publishing are protected by admin routes", () => {
  const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
  const editor=readFileSync(new URL("../worker/directory/editorial.js",import.meta.url),"utf8");
  assert.ok(api.includes("/api/v2/directory/admin/articles"));
  assert.ok(api.includes("createEditorialArticle"));
  assert.ok(api.includes("updateEditorialArticle"));
  assert.ok(api.includes("await adminUser(request,env)"));
  assert.ok(api.includes('path.startsWith("/api/v2/directory/admin/articles/")'));
  assert.ok(editor.includes("directory_promotion_article_slots"));
  assert.ok(editor.includes("articles_used=articles_used+1"));
  assert.ok(editor.includes("countArticleWords"));
});

test("public News routes include only published articles and the sitemap excludes drafts", () => {
  const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
  assert.ok(api.includes('path==="/news"'));
  assert.ok(api.includes('path.startsWith("/news/")'));
  assert.ok(api.includes("FROM directory_articles WHERE status='published' ORDER BY published_at DESC"));
  assert.ok(api.includes('"/news/"+encodeURIComponent(article.slug)'));
  assert.ok(api.includes("renderEditorialBody(article.body_markdown)"));
  assert.ok(api.includes("articleRows.results||[]"));
});

test("admin CMS, Owner Studio and public News routes are connected through their loaded modules", () => {
  const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
  const owner=readFileSync(new URL("../directory-site/js/owner-studio.js",import.meta.url),"utf8");
  const admin=readFileSync(new URL("../directory-site/js/admin-extensions.js",import.meta.url),"utf8");
  const budget=readFileSync(new URL("../directory-site/js/budget-geometry.js",import.meta.url),"utf8");
  const html=readFileSync(new URL("../directory-site/index.html",import.meta.url),"utf8");
  assert.ok(api.includes('id="admin-editorial-form"'));
  assert.ok(api.includes('id="admin-editorial-slot"'));
  assert.ok(api.includes('id="admin-editorial-site"'));
  assert.ok(api.includes('id="admin-editorial-list"'));
  assert.ok(api.includes('id="owner-listing-edit-form"'));
  assert.ok(api.includes('id="owner-seo-form"'));
  assert.ok(owner.includes('ownerApi("/listing-edits"'));
  assert.ok(owner.includes('ownerApi("/settings"'));
  assert.ok(owner.includes('ownerApi("/promotions?site_id="'));
  assert.ok(admin.includes('request("/admin/articles?status="'));
  assert.ok(admin.includes('request("/admin/listing-edits?status=pending"'));
  assert.ok(admin.includes('request("/admin/article-slots?status=available"'));
  assert.ok(admin.includes('data-edit-decision="approved"'));
  assert.ok(budget.includes("--budget-progress"));
  assert.ok(html.includes('/js/owner-studio.js'));
  assert.ok(html.includes('/js/admin-extensions.js'));
  assert.ok(html.includes('/js/budget-geometry.js'));
});
