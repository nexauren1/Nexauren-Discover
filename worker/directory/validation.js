const CATEGORY_SLUGS = new Set([
  "tools-software","ai-technology","websites-platforms","apps-games",
  "business-services","education-resources","design-creativity","marketing-seo",
  "security-privacy","lifestyle","music-audio","other"
]);
const PRICING_MODELS = new Set(["unknown","free","freemium","paid","open-source"]);

function cleanText(value) {
  return typeof value==="string"?value.trim().replace(/\r\n/g,"\n"):"";
}
function cleanList(value,maxItems,maxLength) {
  const values=Array.isArray(value)?value:(typeof value==="string"?value.split(","):[]);
  return [...new Set(values.map(item=>String(item||"").trim().replace(/\s+/g," ")).filter(Boolean))]
    .slice(0,maxItems).map(item=>item.slice(0,maxLength));
}
function safeOptionalUrl(value) {
  if(!value)return null;
  if(typeof value!=="string"||value.length>2048)return null;
  try{
    const url=new URL(value.trim());
    if(url.protocol!=="https:"||!url.hostname||url.username||url.password)return null;
    const host=url.hostname.toLowerCase();
    if(host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||host.includes(":")||/^(\d{1,3}\.){3}\d{1,3}$/.test(host))return null;
    return url.toString();
  }catch{return null;}
}
export function detectTextLanguage(value) {
  const text=" "+String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g," ").replace(/[^a-z0-9]+/g," ")+" ";
  const markers={
    pt:[" para "," com "," uma "," que "," este "," esta "," sobre "," site "," ferramentas "," aplicacoes "," servicos "," gratuito "," ajuda "," permite "," atraves "," voce "," seus "," sua "," mais "," como "," conhecer "," aprender "," trabalho "," melhor "," noticias "," artigos "," e um "," e uma "," tambem "],
    es:[" para "," con "," una "," que "," este "," esta "," sobre "," herramientas "," aplicaciones "," servicios "," gratis "," ayuda "," permite "," mediante "," usted "," sus "," como "," aprender "," proyecto "," gratuito "],
    fr:[" avec "," une "," des "," pour "," votre "," outil "," outils "," logiciel "," gratuite "," gratuit "," permet "," apprendre "," comment "," vous "," nous "," site web "],
    de:[" und "," mit "," eine "," der "," die "," das "," fur "," ihre "," kostenlos "," werkzeug "," software "," konnen "," hilft "," website "]
  };
  const english=[" the "," and "," with "," for "," your "," you "," this "," that "," from "," helps "," allows "," makes "," create "," manage "," build "," online "," platform "," website "," tool "," tools "," app "," software "," designed "," users "," teams "," work "," use "," used "," provides "," lets "," simple "," easy "," free "," product "," solution "," business "," service "," productivity "," features "," data "," files "," image "," improve "," helps you "," designed to "," built for "," helps teams "," a way to "," an online "];
  const scores=Object.fromEntries(Object.entries(markers).map(([language,words])=>[
    language,words.reduce((score,word)=>score+(text.includes(word)?1:0),0)
  ]));
  const englishScore=english.reduce((score,word)=>score+(text.includes(word)?1:0),0);
  const sorted=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
  const foreign=sorted[0];
  if(foreign[1]>=2&&foreign[1]>=englishScore)return foreign[0];
  if(englishScore>=2&&foreign[1]===0)return "en";
  if(englishScore>=3&&englishScore>foreign[1])return "en";
  return "unknown";
}
export function normalizeWebsiteUrl(value) {
  if(typeof value!=="string"||value.length>2048)return null;
  try{
    const url=new URL(value.trim());
    if(url.protocol!=="https:"||!url.hostname||url.username||url.password)return null;
    const host=url.hostname.toLowerCase().replace(/^www\./,"");
    if(host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal"))return null;
    if(/^(\d{1,3}\.){3}\d{1,3}$/.test(host)||host.includes(":"))return null;
    url.hostname=url.hostname.toLowerCase();url.hash="";
    if(url.pathname.length>1)url.pathname=url.pathname.replace(/\/+$/,"");
    const canonical=url.toString(),keyUrl=new URL(canonical);
    keyUrl.hostname=host;keyUrl.search="";keyUrl.hash="";
    return {url:canonical,key:keyUrl.toString().replace(/\/$/,"")};
  }catch{return null;}
}
export function validateDirectorySubmission(input) {
  if(!input||typeof input!=="object"||Array.isArray(input))return {ok:false,error:"Please check the submitted information."};
  if(typeof input.website_url!=="string"||!input.website_url.trim())return {ok:false,field:"website_url",error:"Enter your website URL."};
  const normalized=normalizeWebsiteUrl(input.website_url);
  if(!normalized)return {ok:false,field:"website_url",error:"Enter a valid HTTPS website address."};
  const websiteName=cleanText(input.website_name).replace(/\s+/g," ");
  if(websiteName.length<2||websiteName.length>80)return {ok:false,field:"website_name",error:"The product name must contain between 2 and 80 characters."};
  const category=cleanText(input.category);
  if(!CATEGORY_SLUGS.has(category))return {ok:false,field:"category",error:"Choose one of the available categories."};
  const shortDescription=cleanText(input.short_description||input.description);
  if(shortDescription.length<40||shortDescription.length>600)return {ok:false,field:"short_description",error:"The short description must contain between 40 and 600 characters."};
  const tagline=cleanText(input.tagline);
  if(tagline.length>100)return {ok:false,field:"tagline",error:"The tagline must not exceed 100 characters."};
  const longDescription=cleanText(input.long_description);
  if(longDescription.length>4000)return {ok:false,field:"long_description",error:"The full description must not exceed 4,000 characters."};
  const tags=cleanList(input.tags,5,28);
  const platforms=cleanList(input.platforms,6,32);
  const pricingModel=PRICING_MODELS.has(input.pricing_model)?input.pricing_model:"unknown";
  const contactEmail=cleanText(input.contact_email).toLowerCase();
  if(contactEmail.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contactEmail))return {ok:false,field:"contact_email",error:"Enter a valid contact email address."};
  for(const field of ["github_url","documentation_url","social_url"]){
    if(input[field]&&!safeOptionalUrl(input[field]))return {ok:false,field,error:"Enter a valid HTTPS link."};
  }
  const declaredLanguage=String(input.language_code||"").trim().toLowerCase();
  if(declaredLanguage.length>12||declaredLanguage&&!/^en(?:-|$)/.test(declaredLanguage))return {ok:false,field:"language_code",error:"Nexauren Discover currently accepts English-language projects only."};
  const copy=[websiteName,tagline,shortDescription,longDescription,tags.join(" ")].filter(Boolean).join(" ");
  if(detectTextLanguage(copy)!=="en")return {ok:false,field:"short_description",error:"Please submit all product information in English. Other languages are not accepted at this time."};
  if(String(input.company_website||"").trim())return {ok:false,error:"Submission could not be accepted."};
  if(input.confirmation!==true)return {ok:false,field:"confirmation",error:"Confirm that you are authorized to represent this product and that all submitted information is in English."};
  return {ok:true,value:{
    website_url:normalized.url,url_key:normalized.key,website_name:websiteName,category_slug:category,
    description:shortDescription,short_description:shortDescription,tagline,long_description:longDescription,
    tags_json:JSON.stringify(tags),pricing_model:pricingModel,platforms_json:JSON.stringify(platforms),
    github_url:safeOptionalUrl(input.github_url),documentation_url:safeOptionalUrl(input.documentation_url),
    social_url:safeOptionalUrl(input.social_url),contact_email:contactEmail,language_code:"en"
  }};
}
