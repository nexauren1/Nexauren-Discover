const CATEGORY_SLUGS = new Set([
  "tools-software","ai-technology","websites-platforms","apps-games",
  "business-services","education-resources","design-creativity","other"
]);
const PRICING_MODELS = new Set(["unknown","free","freemium","paid","open-source"]);
function cleanText(value,max=600) {
  return typeof value==="string"?value.trim().replace(/\r\n/g,"\n").slice(0,max):"";
}
function cleanList(value,maxItems,maxLength) {
  const values=Array.isArray(value)?value:(typeof value==="string"?value.split(","):[]);
  return [...new Set(values.map(item=>String(item||"").trim().replace(/\s+/g," ")).filter(Boolean))].slice(0,maxItems).map(item=>item.slice(0,maxLength));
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
  if(!input||typeof input!=="object"||Array.isArray(input))return {ok:false,error:"Verifica os dados enviados."};
  if(typeof input.website_url!=="string"||!input.website_url.trim())return {ok:false,field:"website_url",error:"Introduz o endereço do site."};
  const normalized=normalizeWebsiteUrl(input.website_url);
  if(!normalized)return {ok:false,field:"website_url",error:"Introduz um endereço HTTPS válido."};
  const rawName=typeof input.website_name==="string"?input.website_name.trim().replace(/\s+/g," "):"";
  if(rawName.length<2||rawName.length>80)return {ok:false,field:"website_name",error:"O nome deve ter entre 2 e 80 caracteres."};
  const category=cleanText(input.category,40);
  if(!CATEGORY_SLUGS.has(category))return {ok:false,field:"category",error:"Escolhe uma categoria disponível."};
  const rawDescription=typeof (input.short_description||input.description)==="string"?(input.short_description||input.description).trim().replace(/\r\n/g,"\n"):"";
  if(rawDescription.length<40||rawDescription.length>600)return {ok:false,field:"short_description",error:"A descrição curta deve ter entre 40 e 600 caracteres."};
  const tagline=cleanText(input.tagline,100),longDescription=cleanText(input.long_description,4000);
  const tags=cleanList(input.tags,5,28),platforms=cleanList(input.platforms,6,32);
  const pricingModel=PRICING_MODELS.has(input.pricing_model)?input.pricing_model:"unknown";
  const contactEmail=cleanText(input.contact_email,254).toLowerCase();
  if(contactEmail.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contactEmail))return {ok:false,field:"contact_email",error:"Introduz um email de contacto válido."};
  for(const field of ["github_url","documentation_url","social_url"])if(input[field]&&!safeOptionalUrl(input[field]))return {ok:false,field,error:"Introduz um link HTTPS válido."};
  if(String(input.company_website||"").trim())return {ok:false,error:"O envio não pôde ser aceite."};
  if(input.confirmation!==true)return {ok:false,field:"confirmation",error:"Confirma que os dados são corretos e que tens autorização para enviar este site."};
  return {ok:true,value:{
    website_url:normalized.url,url_key:normalized.key,website_name:rawName,category_slug:category,
    description:rawDescription,short_description:rawDescription,tagline,long_description:longDescription,
    tags_json:JSON.stringify(tags),pricing_model:pricingModel,platforms_json:JSON.stringify(platforms),
    github_url:safeOptionalUrl(input.github_url),documentation_url:safeOptionalUrl(input.documentation_url),
    social_url:safeOptionalUrl(input.social_url),contact_email:contactEmail
  }};
}
