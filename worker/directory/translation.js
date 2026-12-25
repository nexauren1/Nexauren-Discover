import { detectTextLanguage } from "./validation.js";

const MODEL = "@cf/meta/m2m100-1.2b";

function preserveParagraphs(value) {
  const text=String(value||"").replace(/\\r/g,"").replace(/[ \\t]+\\n/g,"\\n").trim();
  if(!text)return "";
  let paragraphs=text.split(/\\n{2,}/).map(part=>part.replace(/\\s+/g," ").trim()).filter(Boolean);
  if(paragraphs.length===1 && paragraphs[0].length>420) {
    const sentences=paragraphs[0].match(/[^.!?]+[.!?]+(?:\\s+|$)|[^.!?]+$/g)||[paragraphs[0]];
    paragraphs=[];
    let group="";
    for(const sentence of sentences) {
      const next=(group+" "+sentence.trim()).trim();
      if(group && next.length>420) { paragraphs.push(group); group=sentence.trim(); }
      else group=next;
    }
    if(group)paragraphs.push(group);
  }
  return paragraphs.join("\\n\\n").slice(0,4000);
}

const SUPPORTED_LANGUAGES = new Set([
  "af","am","ar","ast","az","ba","be","bg","bn","br","bs","ca","ceb","cs","cy","da","de","el","en","es","et",
  "fa","ff","fi","fr","fy","ga","gd","gl","gu","ha","he","hi","hr","ht","hu","hy","id","ig","ilo","is","it","ja",
  "jv","ka","kk","km","kn","ko","lb","lg","ln","lo","lt","lv","mg","mk","ml","mn","mr","ms","my","ne","nl","no",
  "ns","oc","or","pa","ps","pl","pt","ro","ru","sd","si","sk","sl","so","sq","sr","ss","su","sv","sw","ta","th",
  "tl","tn","tr","uk","ur","uz","vi","wo","xh","yi","yo","zh","zu"
]);

export function normalizeTranslationLanguage(value) {
  const code=String(value||"").trim().toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LANGUAGES.has(code)?code:null;
}

export function resolveListingSourceLanguage(metadata={}) {
  const fields=[
    metadata.tagline,metadata.short_description,metadata.description,metadata.long_description,
    ...(Array.isArray(metadata.tags)?metadata.tags:[]),
    ...(Array.isArray(metadata.features)?metadata.features:[])
  ].filter(Boolean).join(" ");
  const detected=detectTextLanguage(fields);
  if(detected!=="unknown"&&detected!=="en")return detected;
  const declared=normalizeTranslationLanguage(metadata.declared_language||metadata.source_language_code||metadata.language_code);
  if(declared&&declared!=="en")return declared;
  return detected!=="unknown"?detected:declared;
}

async function translateField(ai,value,defaultLanguage) {
  const source=String(value||"").trim();
  if(!source)return "";
  const detected=detectTextLanguage(source);
  if(detected==="en")return source;
  const sourceLanguage=detected!=="unknown"?detected:defaultLanguage;
  if(!sourceLanguage)throw new Error("source_language_unknown");
  if(sourceLanguage==="en")return source;
  if(!ai||typeof ai.run!=="function")throw new Error("english_translation_unavailable");
  try{
    const result=await ai.run(MODEL,{
      text:source.slice(0,4800),
      source_lang:sourceLanguage,
      target_lang:"en"
    });
    const translated=String(result?.translated_text||"").trim();
    if(!translated)throw new Error("empty_translation");
    const outputLanguage=detectTextLanguage(translated);
    if(outputLanguage!=="en")throw new Error("translation_language_check_failed");
    return translated;
  }catch(error){
    if(["english_translation_unavailable","source_language_unknown","english_translation_failed"].includes(error?.message))throw error;
    throw new Error("english_translation_failed");
  }
}

export async function prepareEnglishListingMetadata(ai,metadata={}) {
  const sourceLanguage=resolveListingSourceLanguage(metadata);
  const fields={
    tagline:String(metadata.tagline||""),
    short_description:String(metadata.short_description||metadata.description||metadata.tagline||""),
    description:String(metadata.description||metadata.short_description||metadata.tagline||""),
    long_description:String(metadata.long_description||"")
  };
  const titleText=String(metadata.title||"").trim();
  const titleLanguage=detectTextLanguage(titleText);
  const translatedTitle=titleText&&titleLanguage!=="unknown"&&titleLanguage!=="en"
    ?await translateField(ai,titleText,sourceLanguage)
    :titleText;
  const [tagline,shortDescription,description,longDescription]=await Promise.all([
    translateField(ai,fields.tagline,sourceLanguage),
    translateField(ai,fields.short_description,sourceLanguage),
    translateField(ai,fields.description,sourceLanguage),
    translateField(ai,fields.long_description,sourceLanguage)
  ]);
  const tags=await Promise.all((Array.isArray(metadata.tags)?metadata.tags:[]).slice(0,5).map(value=>translateField(ai,value,sourceLanguage)));
  const features=await Promise.all((Array.isArray(metadata.features)?metadata.features:[]).slice(0,5).map(value=>translateField(ai,value,sourceLanguage)));
  const shortLanguage=detectTextLanguage(shortDescription||description);
  if(!shortDescription||shortDescription.length<40||shortLanguage!=="en")throw new Error("english_translation_failed");
  return {
    ...metadata,
    title:translatedTitle,
    tagline,
    short_description:shortDescription,
    description:description||shortDescription,
    long_description:preserveParagraphs(longDescription),
    tags,
    features,
    source_language_code:sourceLanguage||"en",
    language_code:"en",
    translation_model:translatedTitle!==titleText||tagline!==fields.tagline||shortDescription!==fields.short_description||description!==fields.description||longDescription!==fields.long_description||tags.some((value,index)=>value!==(metadata.tags||[])[index])||features.some((value,index)=>value!==(metadata.features||[])[index])?MODEL:null
  };
}
