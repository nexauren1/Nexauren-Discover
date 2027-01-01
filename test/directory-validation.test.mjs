import test from "node:test";
import assert from "node:assert/strict";
import { detectTextLanguage, normalizeWebsiteUrl, validateDirectorySubmission } from "../worker/directory/validation.js";

const validInput=()=>({
  website_url:"https://www.example.com/",
  contact_email:" OWNER@EXAMPLE.COM ",
  confirmation:true,
  company_website:""
});

test("normalizes HTTPS website URLs and produces a stable duplicate key",()=>{
  const result=normalizeWebsiteUrl("https://www.Example.com/blog/?utm_source=directory#section");
  assert.ok(result);
  assert.equal(result.url,"https://www.example.com/blog?utm_source=directory");
  assert.equal(result.key,"https://example.com/blog");
});

test("rejects insecure, credentialed, local and private-address website URLs",()=>{
  for(const value of [
    "http://example.com","javascript:alert(1)","https://user:password@example.com",
    "https://localhost","https://preview.localhost","https://127.0.0.1","https://192.168.1.1"
  ])assert.equal(normalizeWebsiteUrl(value),null,value);
});

test("accepts only website URL, private owner email and authorization confirmation",()=>{
  const result=validateDirectorySubmission(validInput());
  assert.equal(result.ok,true);
  assert.deepEqual(result.value,{
    website_url:"https://www.example.com/",
    url_key:"https://example.com",
    contact_email:"owner@example.com",
    marketing_opt_in:false
  });
});

test("rejects an invalid website URL",()=>{
  const input=validInput();input.website_url="http://example.com";
  const result=validateDirectorySubmission(input);
  assert.equal(result.ok,false);
  assert.equal(result.field,"website_url");
});

test("rejects missing or invalid private owner email",()=>{
  for(const email of ["","not-an-email","owner@","owner@example","bad email@example.com","x".repeat(255)+"@example.com"]){
    const input=validInput();input.contact_email=email;
    const result=validateDirectorySubmission(input);
    assert.equal(result.ok,false,email);
    assert.equal(result.field,"contact_email",email);
  }
});

test("normalizes email whitespace and casing",()=>{
  const input=validInput();input.contact_email="  Owner.Name+discover@Example.COM  ";
  const result=validateDirectorySubmission(input);
  assert.equal(result.ok,true);
  assert.equal(result.value.contact_email,"owner.name+discover@example.com");
});

test("requires an explicit owner authorization confirmation",()=>{
  const input=validInput();input.confirmation=false;
  const result=validateDirectorySubmission(input);
  assert.equal(result.ok,false);
  assert.equal(result.field,"confirmation");
});

test("rejects malformed payloads and hidden anti-spam field submissions",()=>{
  assert.equal(validateDirectorySubmission(null).ok,false);
  const input=validInput();input.company_website="https://spam.example";
  assert.equal(validateDirectorySubmission(input).ok,false);
});

test("ignores editorial fields because Nexauren prepares them from the website",()=>{
  const input=validInput();
  Object.assign(input,{
    website_name:"Owner supplied title should not be trusted",
    category:"invalid-category",
    short_description:"Owner supplied description",
    long_description:"More owner copy",
    tags:["fake","tags"],
    pricing_model:"paid"
  });
  const result=validateDirectorySubmission(input);
  assert.equal(result.ok,true);
  assert.deepEqual(Object.keys(result.value).sort(),["contact_email","marketing_opt_in","url_key","website_url"]);
});

test("detects source copy language independently from the form payload",()=>{
  assert.equal(detectTextLanguage("A useful online workspace that helps independent teams organize their projects."),"en");
  assert.equal(detectTextLanguage("Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor."),"pt");
  assert.equal(detectTextLanguage("Una plataforma gratuita para crear y gestionar proyectos y herramientas online."),"es");
  assert.equal(detectTextLanguage("Une plateforme simple pour créer et gérer vos projets en ligne."),"fr");
  assert.equal(detectTextLanguage("Eine einfache Plattform zum Erstellen und Verwalten von Projekten."),"de");
});
