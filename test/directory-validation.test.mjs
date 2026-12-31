import test from "node:test";
import assert from "node:assert/strict";
import { detectTextLanguage, normalizeWebsiteUrl, validateDirectorySubmission } from "../worker/directory/validation.js";

const validInput = () => ({
  website_url: "https://www.example.com/",
  website_name: "Example Studio",
  category: "tools-software",
  description: "A useful online workspace that helps independent teams organize their everyday projects.",
  contact_email: " OWNER@EXAMPLE.COM ",
  confirmation: true,
  company_website: ""
});

test("normalizes HTTPS website URLs and produces a stable duplicate key", () => {
  const result = normalizeWebsiteUrl("https://www.Example.com/blog/?utm_source=directory#section");
  assert.ok(result);
  assert.equal(result.url, "https://www.example.com/blog?utm_source=directory");
  assert.equal(result.key, "https://example.com/blog");
});

test("rejects insecure, credentialed and local website URLs", () => {
  for (const value of [
    "http://example.com",
    "javascript:alert(1)",
    "https://user:password@example.com",
    "https://localhost",
    "https://preview.localhost",
    "https://127.0.0.1",
    "https://192.168.1.1"
  ]) {
    assert.equal(normalizeWebsiteUrl(value), null, value);
  }
});

test("accepts a complete directory submission and normalizes its private contact email", () => {
  const result = validateDirectorySubmission(validInput());
  assert.equal(result.ok, true);
  assert.equal(result.value.website_name, "Example Studio");
  assert.equal(result.value.category_slug, "tools-software");
  assert.equal(result.value.contact_email, "owner@example.com");
  assert.equal(result.value.url_key, "https://example.com");
  assert.match(result.value.description, /independent teams/);
});

test("accepts all active seeded directory categories", () => {
  const categories = ["tools-software","ai-technology","websites-platforms","apps-games","business-services","education-resources","design-creativity","marketing-seo","security-privacy","lifestyle","music-audio","other"];
  for (const category of categories) {
    const input = validInput();
    input.category = category;
    const result = validateDirectorySubmission(input);
    assert.equal(result.ok, true, category);
  }
});

test("requires every one of the five agreed fields and the submitter confirmation", () => {
  const cases = [
    ["website_url", value => { value.website_url = ""; }],
    ["website_name", value => { value.website_name = " "; }],
    ["category", value => { value.category = "unlisted-category"; }],
    ["description", value => { value.description = "Too short."; }],
    ["contact_email", value => { value.contact_email = "not-an-email"; }],
    ["confirmation", value => { value.confirmation = false; }]
  ];
  for (const [field, mutate] of cases) {
    const input = validInput();
    mutate(input);
    const result = validateDirectorySubmission(input);
    assert.equal(result.ok, false, field);
    assert.ok(result.field === field || result.error, field);
  }
});

test("rejects the hidden anti-spam field when it is filled", () => {
  const input = validInput();
  input.company_website = "https://spam.example";
  const result = validateDirectorySubmission(input);
  assert.equal(result.ok, false);
});

test("enforces input length boundaries", () => {
  const shortName = validInput();
  shortName.website_name = "A";
  assert.equal(validateDirectorySubmission(shortName).ok, false);
  const longDescription = validInput();
  longDescription.description = "x".repeat(601);
  assert.equal(validateDirectorySubmission(longDescription).ok, false);
});

test("accepts rich editorial fields, normalizes tags and preserves optional resource links",()=>{
  const input=validInput();
  input.tagline="A practical workspace for small teams";
  input.short_description=input.description;
  input.long_description="A longer explanation of the product, its features, audience and main benefits.";
  input.tags=["productivity","team work","productivity"];
  input.pricing_model="freemium";
  input.platforms=["Web","Android"];
  input.github_url="https://github.com/example/project";
  input.documentation_url="https://docs.example.com/";
  input.social_url="https://www.linkedin.com/company/example/";
  const result=validateDirectorySubmission(input);
  assert.equal(result.ok,true);
  assert.equal(result.value.tagline,input.tagline);
  assert.deepEqual(JSON.parse(result.value.tags_json),["productivity","team work"]);
  assert.equal(result.value.pricing_model,"freemium");
  assert.deepEqual(JSON.parse(result.value.platforms_json),["Web","Android"]);
  assert.equal(result.value.github_url,input.github_url);
  assert.equal(result.value.documentation_url,input.documentation_url);
  assert.equal(result.value.social_url,input.social_url);
});
test("rejects invalid optional links and enforces the full description length",()=>{
  const invalidLink=validInput();invalidLink.github_url="javascript:alert(1)";
  assert.equal(validateDirectorySubmission(invalidLink).field,"github_url");
  const tooLong=validInput();tooLong.description="x".repeat(601);
  assert.equal(validateDirectorySubmission(tooLong).ok,false);
  const tooLongName=validInput();tooLongName.website_name="x".repeat(81);
  assert.equal(validateDirectorySubmission(tooLongName).ok,false);
});


test("detects the language of product copy instead of trusting the HTML lang attribute",()=>{
  assert.equal(detectTextLanguage("A useful online workspace that helps independent teams organize their projects."),"en");
  assert.equal(detectTextLanguage("Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor."),"pt");
  assert.equal(detectTextLanguage("Una plataforma gratuita para crear y gestionar proyectos y herramientas online."),"es");
  assert.equal(detectTextLanguage("Une plateforme simple pour créer et gérer vos projets en ligne."),"fr");
  assert.equal(detectTextLanguage("Eine einfache Plattform zum Erstellen und Verwalten von Projekten."),"de");
});

test("rejects Portuguese and other non-English product submissions even when language_code claims English",()=>{
  for(const description of [
    "Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor.",
    "Una plataforma gratuita para crear y gestionar proyectos y herramientas online.",
    "Une plateforme simple pour créer et gérer vos projets en ligne."
  ]){
    const input=validInput();
    input.language_code="en";
    input.description=description;
    input.short_description=description;
    assert.equal(validateDirectorySubmission(input).ok,false,description);
  }
});

test("rejects submissions that explicitly declare a non-English language",()=>{
  const input=validInput();
  input.language_code="pt";
  assert.equal(validateDirectorySubmission(input).ok,false);
  assert.equal(validateDirectorySubmission(input).field,"language_code");
});

test("accepts English copy and marks the listing language as English",()=>{
  const input=validInput();
  input.language_code="en";
  const result=validateDirectorySubmission(input);
  assert.equal(result.ok,true);
  assert.equal(result.value.language_code,"en");
});
