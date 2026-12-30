import { detectTextLanguage } from "./validation.js";

const TEXT_LIMITS = Object.freeze({
  website_name: { min: 2, max: 80, column: "website_name" },
  tagline: { min: 0, max: 100, column: "tagline" },
  short_description: { min: 40, max: 600, column: "short_description" },
  long_description: { min: 0, max: 4000, column: "long_description" }
});
const PRICING_MODELS = new Set(["unknown","free","freemium","paid","open-source"]);
const URL_FIELDS = Object.freeze({
  github_url: "github_url",
  documentation_url: "documentation_url",
  social_url: "social_url"
});
const LIST_FIELDS = Object.freeze({
  tags: { column: "tags_json", maxItems: 5, maxLength: 28 },
  platforms: { column: "platforms_json", maxItems: 6, maxLength: 32 },
  features: { column: "features_json", maxItems: 8, maxLength: 100 }
});

function cleanText(value) {
  return String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g," ")
    .replace(/\r\n?/g,"\n").trim();
}
function cleanList(value, maxItems, maxLength) {
  const source=Array.isArray(value)?value:(typeof value==="string"?value.split(/[\n,]/):null);
  if(!source)return null;
  return [...new Set(source.map(item=>cleanText(item).replace(/\s+/g," ")).filter(Boolean))]
    .slice(0,maxItems).map(item=>item.slice(0,maxLength));
}
function safeHttpsUrl(value) {
  if(value===null||value==="")return null;
  if(typeof value!=="string"||value.length>2048)return undefined;
  try{
    const url=new URL(value.trim());
    const host=url.hostname.toLowerCase();
    if(url.protocol!=="https:"||!host||url.username||url.password||host==="localhost"||
       host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||
       host.includes(":")||/^(\d{1,3}\.){3}\d{1,3}$/.test(host))return undefined;
    return url.toString();
  }catch{return undefined;}
}

export function normalizeOwnerListingChanges(input) {
  if(!input||typeof input!=="object"||Array.isArray(input)) {
    return {ok:false,field:"listing",message:"Invalid listing changes."};
  }
  const allowedFields=new Set([...Object.keys(TEXT_LIMITS),"category_slug","pricing_model",...Object.keys(LIST_FIELDS),...Object.keys(URL_FIELDS)]);
  for(const field of Object.keys(input)) {
    if(!allowedFields.has(field))return {ok:false,field,message:"This field cannot be changed through the owner editor."};
  }
  const changes={};
  for(const [field,config] of Object.entries(TEXT_LIMITS)) {
    if(!Object.prototype.hasOwnProperty.call(input,field))continue;
    if(typeof input[field]!=="string")return {ok:false,field,message:"This field must be text."};
    const value=cleanText(input[field]).replace(/\s+/g," ");
    if(value.length<config.min||value.length>config.max) {
      return {ok:false,field,message:config.min?field.replace(/_/g," ")+" must contain between "+config.min+" and "+config.max+" characters.":field.replace(/_/g," ")+" must not exceed "+config.max+" characters."};
    }
    changes[field]=value;
  }
  if(Object.prototype.hasOwnProperty.call(input,"category_slug")) {
    const value=String(input.category_slug||"").trim();
    if(!/^[a-z0-9][a-z0-9-]{1,63}$/.test(value))return {ok:false,field:"category_slug",message:"Choose a valid category."};
    changes.category_slug=value;
  }
  if(Object.prototype.hasOwnProperty.call(input,"pricing_model")) {
    const value=String(input.pricing_model||"");
    if(!PRICING_MODELS.has(value))return {ok:false,field:"pricing_model",message:"Choose a valid pricing model."};
    changes.pricing_model=value;
  }
  for(const [field,config] of Object.entries(LIST_FIELDS)) {
    if(!Object.prototype.hasOwnProperty.call(input,field))continue;
    const value=cleanList(input[field],config.maxItems,config.maxLength);
    if(!value)return {ok:false,field,message:"Enter a valid list of values."};
    changes[field]=value;
  }
  for(const field of Object.keys(URL_FIELDS)) {
    if(!Object.prototype.hasOwnProperty.call(input,field))continue;
    const value=safeHttpsUrl(input[field]);
    if(value===undefined)return {ok:false,field,message:"Enter a valid HTTPS link or leave it empty."};
    changes[field]=value;
  }
  if(!Object.keys(changes).length)return {ok:false,field:"listing",message:"Make at least one change before submitting."};
  const description=changes.short_description||changes.long_description;
  if(description) {
    const copy=[changes.website_name,changes.tagline,changes.short_description,changes.long_description,
      ...(changes.tags||[]),...(changes.features||[])].filter(Boolean).join(" ");
    const language=detectTextLanguage(copy);
    if(language!=="en"&&language!=="unknown")return {ok:false,field:"short_description",message:"Listing changes must remain in English."};
  }
  return {ok:true,changes};
}

function buildListingUpdate(siteId, userId, editId, changes) {
  const sets=[],values=[];
  const scalarColumns={
    website_name:"website_name",tagline:"tagline",short_description:"short_description",
    long_description:"long_description",category_slug:"category_slug",pricing_model:"pricing_model",
    github_url:"github_url",documentation_url:"documentation_url",social_url:"social_url"
  };
  for(const [field,column] of Object.entries(scalarColumns)) {
    if(Object.prototype.hasOwnProperty.call(changes,field)) {
      sets.push(column+"=?");values.push(changes[field]);
      if(field==="short_description"){sets.push("description=?");values.push(changes[field]);}
    }
  }
  for(const [field,config] of Object.entries(LIST_FIELDS)) {
    if(Object.prototype.hasOwnProperty.call(changes,field)){sets.push(config.column+"=?");values.push(JSON.stringify(changes[field]));}
  }
  sets.push("updated_at=CURRENT_TIMESTAMP");
  return {
    sql:"UPDATE directory_sites SET "+sets.join(",")+" WHERE id=? AND status='published' AND EXISTS (SELECT 1 FROM directory_site_owners WHERE site_id=directory_sites.id AND user_id=?) AND EXISTS (SELECT 1 FROM directory_listing_edits WHERE id=? AND status='pending')",
    params:[...values,siteId,userId,editId]
  };
}

export async function createOwnerListingEdit(db,userId,siteId,changes) {
  const id=crypto.randomUUID();
  try{
    await db.prepare("INSERT INTO directory_listing_edits(id,site_id,user_id,changes_json) VALUES(?,?,?,?)")
      .bind(id,siteId,userId,JSON.stringify(changes)).run();
    return {ok:true,id,status:"pending"};
  }catch(error){
    if(String(error?.message||"").toLowerCase().includes("unique"))return {ok:false,conflict:true};
    throw error;
  }
}

export async function listOwnerListingEdits(db,userId,siteId) {
  const result=await db.prepare(
    "SELECT id,site_id,status,review_note,submitted_at,reviewed_at FROM directory_listing_edits WHERE user_id=? AND site_id=? ORDER BY submitted_at DESC LIMIT 10"
  ).bind(userId,siteId).all();
  return Array.isArray(result.results)?result.results:[];
}

export async function listAdminListingEdits(db,status="pending") {
  const result=await db.prepare(
    "SELECT e.id,e.site_id,e.user_id,e.changes_json,e.status,e.review_note,e.submitted_at,e.reviewed_at,s.website_name,s.slug,s.website_url,u.email AS owner_email FROM directory_listing_edits e JOIN directory_sites s ON s.id=e.site_id JOIN discover_users u ON u.id=e.user_id WHERE e.status=? ORDER BY e.submitted_at ASC LIMIT 100"
  ).bind(status).all();
  return Array.isArray(result.results)?result.results:[];
}

export async function reviewDirectoryListingEdit(db,editId,adminUserId,decision,note="") {
  if(!["approved","rejected"].includes(decision))return {ok:false,status:422,message:"Choose approve or reject."};
  const edit=await db.prepare("SELECT id,site_id,user_id,changes_json,status FROM directory_listing_edits WHERE id=? LIMIT 1").bind(editId).first();
  if(!edit)return {ok:false,status:404,message:"Listing edit not found."};
  if(edit.status!=="pending")return {ok:false,status:409,message:"This listing edit has already been reviewed."};
  if(decision==="rejected") {
    const result=await db.prepare("UPDATE directory_listing_edits SET status='rejected',review_note=?,reviewed_at=CURRENT_TIMESTAMP,reviewed_by=? WHERE id=? AND status='pending'")
      .bind(String(note||"").trim().slice(0,500),adminUserId,editId).run();
    if(Number(result.meta?.changes||0)!==1)return {ok:false,status:409,message:"This listing edit was already reviewed."};
    return {ok:true,status:"rejected"};
  }
  let raw;
  try{raw=JSON.parse(edit.changes_json||"{}");}catch{return {ok:false,status:422,message:"The saved listing changes are invalid."};}
  const normalized=normalizeOwnerListingChanges(raw);
  if(!normalized.ok)return {ok:false,status:422,message:normalized.message};
  if(normalized.changes.category_slug) {
    const category=await db.prepare("SELECT slug FROM directory_categories WHERE slug=? AND is_active=1 LIMIT 1").bind(normalized.changes.category_slug).first();
    if(!category)return {ok:false,status:422,message:"The selected category is no longer available."};
  }
  const update=buildListingUpdate(edit.site_id,edit.user_id,editId,normalized.changes);
  const batch=await db.batch([
    db.prepare(update.sql).bind(...update.params),
    db.prepare("UPDATE directory_listing_edits SET status='approved',review_note=?,reviewed_at=CURRENT_TIMESTAMP,reviewed_by=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM directory_sites s WHERE s.id=directory_listing_edits.site_id AND s.status='published' AND EXISTS (SELECT 1 FROM directory_site_owners o WHERE o.site_id=s.id AND o.user_id=directory_listing_edits.user_id))")
      .bind(String(note||"").trim().slice(0,500),adminUserId,editId)
  ]);
  if(Number(batch?.[0]?.meta?.changes||0)!==1||Number(batch?.[1]?.meta?.changes||0)!==1) {
    return {ok:false,status:409,message:"The listing or ownership changed before this edit could be approved."};
  }
  return {ok:true,status:"approved"};
}
