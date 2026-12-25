import test from "node:test";
import assert from "node:assert/strict";
import { detectTextLanguage } from "../worker/directory/validation.js";
import { prepareEnglishListingMetadata, resolveListingSourceLanguage } from "../worker/directory/translation.js";

test("a Portuguese source website is allowed and detected separately from the English directory listing",()=>{
  const metadata={
    title:"Business Studio",
    declared_language:"pt-PT",
    tagline:"Your all-in-one Android studio for editing and optimizing images.",
    short_description:"Conheça a plataforma que permite editar e otimizar imagens com ferramentas simples.",
    description:"Conheça a plataforma que permite editar e otimizar imagens com ferramentas simples.",
    long_description:"O Business Studio reúne ferramentas digitais para ajudar os utilizadores a editar imagens e organizar o seu trabalho."
  };
  assert.equal(resolveListingSourceLanguage(metadata),"pt");
  assert.equal(detectTextLanguage(metadata.tagline),"en");
});

test("translates non-English website metadata while preserving English copy and product name",async()=>{
  const calls=[];
  const ai={
    async run(model,input){
      calls.push({model,...input});
      return {translated_text:"This online workspace helps people manage projects and use practical digital tools."};
    }
  };
  const metadata={
    title:"Business Studio",
    declared_language:"pt-PT",
    tagline:"Your all-in-one Android studio for editing and optimizing images.",
    short_description:"Conheça a plataforma que permite editar e otimizar imagens com ferramentas simples.",
    description:"Conheça a plataforma que permite editar e otimizar imagens com ferramentas simples.",
    long_description:"O Business Studio reúne ferramentas digitais para ajudar os utilizadores a editar imagens e organizar o seu trabalho.",
    tags:["ferramentas digitais","produtividade"],
    features:["Gestão de projetos","Ferramentas online"]
  };
  const result=await prepareEnglishListingMetadata(ai,metadata);
  assert.equal(result.title,"Business Studio");
  assert.equal(result.tagline,metadata.tagline);
  assert.equal(result.language_code,"en");
  assert.equal(result.source_language_code,"pt");
  assert.equal(result.translation_model,"@cf/meta/m2m100-1.2b");
  assert.equal(detectTextLanguage(result.short_description),"en");
  assert.ok(calls.length>=4);
  assert.ok(calls.every(call=>call.model==="@cf/meta/m2m100-1.2b"&&call.source_lang==="pt"&&call.target_lang==="en"));
});

test("English websites do not invoke translation or require an AI binding",async()=>{
  const metadata={
    title:"Useful Workspace",
    declared_language:"en",
    tagline:"A simple workspace for independent teams.",
    short_description:"A useful online workspace that helps independent teams organize their work and projects.",
    description:"A useful online workspace that helps independent teams organize their work and projects.",
    long_description:"This platform helps teams manage tasks, files and simple workflows."
  };
  const result=await prepareEnglishListingMetadata(null,metadata);
  assert.equal(result.language_code,"en");
  assert.equal(result.source_language_code,"en");
  assert.equal(result.translation_model,null);
});

test("non-English source copy fails safely when Workers AI is unavailable",async()=>{
  await assert.rejects(
    prepareEnglishListingMetadata(null,{
      title:"Ferramenta",
      declared_language:"pt",
      short_description:"Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor.",
      description:"Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor."
    }),
    error=>error.message==="english_translation_unavailable"
  );
});

test("translates descriptive non-English titles but preserves brand names that cannot be classified",async()=>{
  const ai={
    async run(model,input){
      if(input.text==="Ferramentas para negócios")return {translated_text:"Business tools"};
      return {translated_text:"This online workspace helps people manage projects and use practical digital tools."};
    }
  };
  const result=await prepareEnglishListingMetadata(ai,{
    title:"Ferramentas para negócios",
    declared_language:"pt",
    short_description:"Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor.",
    description:"Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor."
  });
  assert.equal(result.title,"Business tools");
  assert.equal(result.language_code,"en");
});
