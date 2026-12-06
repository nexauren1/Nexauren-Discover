import { requireDiscoverUser } from "./auth.js";

class UploadError extends Error {
  constructor(status, code, details = undefined) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function json(data,status=200) {
  return new Response(JSON.stringify(data),{
    status,
    headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}
  });
}
function fail(status,code){throw new UploadError(status,code);}
async function bodyJson(request) {
  const length=Number(request.headers.get("content-length")||0);
  if(length>12000)fail(413,"request_body_too_large");
  try {
    const body=await request.json();
    if(!body||typeof body!=="object"||Array.isArray(body))fail(400,"invalid_json");
    return body;
  } catch(error) {
    if(error instanceof UploadError)throw error;
    fail(400,"invalid_json");
  }
}
function toHex(bytes){return Array.from(new Uint8Array(bytes),value=>value.toString(16).padStart(2,"0")).join("");}
function safeFileName(value) {
  const file=String(value||"image").normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"_").slice(0,100);
  return file || "image";
}

async function getMediaPolicy(db) {
  const row=await db.prepare("SELECT value_json FROM discover_settings WHERE setting_key='media.policy' LIMIT 1").first();
  let settings={};
  try {settings=JSON.parse(row?.value_json||"{}");} catch {}
  const safeLimit=(value,fallback,maximum)=>{
    const number=Number(value);
    return Number.isSafeInteger(number)&&number>0?Math.min(number,maximum):fallback;
  };
  return {
    avatarMaxBytes:safeLimit(settings.avatar_max_bytes,2*1024*1024,2*1024*1024),
    listingImageMaxBytes:safeLimit(settings.image_max_bytes,480*1024,480*1024),
    maxGalleryImages:safeLimit(settings.max_gallery_images,3,3)
  };
}

async function authorizeUpload(request,env) {
  const user=await requireDiscoverUser(request,env);
  const db=env.DB;
  const profile=await db.prepare("SELECT id FROM creator_profiles WHERE user_id=? LIMIT 1").bind(user.id).first();
  const mediaPolicy=await getMediaPolicy(db);
  if(!profile)fail(409,"creator_profile_required");
  const body=await bodyJson(request);
  const purpose=body.purpose;
  const role=body.role || (purpose==="avatar"?"avatar":"gallery");
  const mime=String(body.mime_type||"").toLowerCase();
  const size=Number(body.size);
  const allowedMime=["image/jpeg","image/png","image/webp","image/avif"];
  if(!allowedMime.includes(mime))fail(415,"unsupported_image_type");
  if(!Number.isSafeInteger(size)||size<1)fail(422,"invalid_image_size");
  if(!["avatar","discovery_media"].includes(purpose))fail(422,"invalid_upload_purpose");
  const limit=purpose==="avatar"?mediaPolicy.avatarMaxBytes:mediaPolicy.listingImageMaxBytes;
  if(size>limit)fail(413,"image_too_large",{maxBytes:limit});
  let ownerId=profile.id;
  if(purpose==="avatar") {
    if(role!=="avatar")fail(422,"invalid_media_role");
  } else {
    if(!["cover","logo","gallery"].includes(role))fail(422,"invalid_media_role");
    ownerId=String(body.discovery_id||"");
    const item=await db.prepare(`SELECT d.id,d.status FROM discoveries d WHERE d.id=? AND d.creator_id=?
      AND (d.status IN ('draft','changes_requested') OR (d.status='published' AND NOT EXISTS
        (SELECT 1 FROM discovery_edit_submissions e WHERE e.discovery_id=d.id AND e.status='pending_review'))) LIMIT 1`)
      .bind(ownerId,profile.id).first();
    if(!item)fail(404,"editable_discovery_not_found");
    if(role==="gallery"){
      const gallery=await db.prepare(`SELECT COUNT(*) AS total FROM discovery_media
        WHERE owner_type='discovery' AND owner_id=? AND media_role='gallery'`)
        .bind(ownerId).first();
      if(Number(gallery?.total||0)>=mediaPolicy.maxGalleryImages)fail(422,"too_many_gallery_images",{maxItems:mediaPolicy.maxGalleryImages});
    }
  }

  const privateKey=env.IMAGEKIT_PRIVATE_KEY;
  const publicKey=env.IMAGEKIT_PUBLIC_KEY;
  const urlEndpoint=env.IMAGEKIT_URL_ENDPOINT;
  if(!privateKey||!publicKey||!urlEndpoint)fail(503,"image_upload_not_configured");
  let endpoint;
  try {endpoint=new URL(urlEndpoint);} catch {fail(503,"imagekit_endpoint_invalid");}
  if(endpoint.protocol!=="https:")fail(503,"imagekit_endpoint_invalid");

  const token=crypto.randomUUID();
  const expire=Math.floor(Date.now()/1000)+600;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(privateKey),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
  const signature=toHex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(token+expire)));
  const folder="/nexauren-discover/"+profile.id+(purpose==="avatar"?"/profile":"/discoveries/"+ownerId);
  return json({
    token,expire,signature,publicKey,folder,fileName:safeFileName(body.file_name),
    uploadContext:{purpose,role,ownerId,creatorId:profile.id,maxBytes:limit,allowedMime}
  });
}

async function completeUpload(request,env) {
  const user=await requireDiscoverUser(request,env);
  const db=env.DB;
  const profile=await db.prepare("SELECT id,avatar_url FROM creator_profiles WHERE user_id=? LIMIT 1").bind(user.id).first();
  const mediaPolicy=await getMediaPolicy(db);
  if(!profile)fail(409,"creator_profile_required");
  const body=await bodyJson(request);
  const fileId=String(body.file_id||"");
  const purpose=body.purpose;
  const role=body.role || (purpose==="avatar"?"avatar":"gallery");
  if(!/^[a-zA-Z0-9_-]{8,160}$/.test(fileId))fail(422,"invalid_imagekit_file_id");
  if(!["avatar","discovery_media"].includes(purpose))fail(422,"invalid_upload_purpose");

  const privateKey=env.IMAGEKIT_PRIVATE_KEY;
  const urlEndpoint=env.IMAGEKIT_URL_ENDPOINT;
  if(!privateKey||!urlEndpoint)fail(503,"image_upload_not_configured");
  const basic=btoa(privateKey+":");
  const fileResponse=await fetch("https://api.imagekit.io/v1/files/"+encodeURIComponent(fileId)+"/details",{
    headers:{authorization:"Basic "+basic,accept:"application/json"}
  });
  if(fileResponse.status===404)fail(404,"uploaded_image_not_found");
  if(!fileResponse.ok)fail(502,"imagekit_verification_failed");
  const file=await fileResponse.json();
  const expectedHost=new URL(urlEndpoint).hostname;
  let actualUrl;
  try {actualUrl=new URL(file.url);} catch {fail(422,"invalid_uploaded_image_url");}
  if(actualUrl.protocol!=="https:"||actualUrl.hostname!==expectedHost)fail(422,"imagekit_asset_host_mismatch");
  if(String(file.fileType||"").toLowerCase()!=="image")fail(415,"uploaded_file_is_not_an_image");
  const expectedFolder=purpose==="avatar"
    ? "/nexauren-discover/"+profile.id+"/profile"
    : "/nexauren-discover/"+profile.id+"/discoveries/"+String(body.discovery_id||"");
  const actualFolder=String(file.filePath||"").replace(/\/[^/]*$/,"")||"/";
  if(actualFolder!==expectedFolder)fail(403,"imagekit_asset_folder_mismatch");
  const mime=String(file.mime||file.mimeType||"").toLowerCase();
  const size=Number(file.size);
  const limit=purpose==="avatar"?mediaPolicy.avatarMaxBytes:mediaPolicy.listingImageMaxBytes;
  if(!Number.isSafeInteger(size)||size<1||size>limit)fail(413,"uploaded_image_exceeds_limit",{maxBytes:limit});
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(mime))fail(415,"unsupported_uploaded_image_type");

  if(purpose==="avatar") {
    if(role!=="avatar")fail(422,"invalid_media_role");
    await db.prepare("UPDATE creator_profiles SET avatar_url=?,avatar_asset_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(file.url,fileId,profile.id).run();
    return json({media:{url:file.url,file_id:fileId,mime_type:mime,byte_size:size,role:"avatar"}},201);
  }

  if(!["cover","logo","gallery"].includes(role))fail(422,"invalid_media_role");
  const discoveryId=String(body.discovery_id||"");
  const item=await db.prepare(`SELECT d.id,d.status FROM discoveries d WHERE d.id=? AND d.creator_id=?
    AND (d.status IN ('draft','changes_requested') OR (d.status='published' AND NOT EXISTS
      (SELECT 1 FROM discovery_edit_submissions e WHERE e.discovery_id=d.id AND e.status='pending_review'))) LIMIT 1`)
    .bind(discoveryId,profile.id).first();
  if(!item)fail(404,"editable_discovery_not_found");
  if(role==="gallery"){
    const gallery=await db.prepare(`SELECT COUNT(*) AS total FROM discovery_media
      WHERE owner_type='discovery' AND owner_id=? AND media_role='gallery'`)
      .bind(discoveryId).first();
    if(Number(gallery?.total||0)>=mediaPolicy.maxGalleryImages)fail(422,"too_many_gallery_images",{maxItems:mediaPolicy.maxGalleryImages});
  }
  if(role==="cover"||role==="logo") {
    const cleanupFilter=item.status==="published"
      ? " AND moderation_status='pending'"
      : "";
    const oldAssets=await db.prepare("SELECT storage_file_id FROM discovery_media WHERE owner_type='discovery' AND owner_id=? AND media_role IN ('cover','logo') AND source_type='imagekit' AND storage_file_id IS NOT NULL"+cleanupFilter)
      .bind(discoveryId).all();
    for(const old of (oldAssets.results||[])){
      const cleanup=await fetch("https://api.imagekit.io/v1/files/"+encodeURIComponent(old.storage_file_id),{
        method:"DELETE",
        headers:{authorization:"Basic "+basic,accept:"application/json"}
      });
      if(!cleanup.ok&&cleanup.status!==404)fail(502,"imagekit_replaced_cover_cleanup_failed");
    }
    if(item.status==="published") {
      await db.prepare("DELETE FROM discovery_media WHERE owner_type='discovery' AND owner_id=? AND media_role IN ('cover','logo') AND moderation_status='pending'").bind(discoveryId).run();
    } else {
      await db.prepare("DELETE FROM discovery_media WHERE owner_type='discovery' AND owner_id=? AND media_role IN ('cover','logo')").bind(discoveryId).run();
    }
  }
  const count=await db.prepare("SELECT COUNT(*) AS total FROM discovery_media WHERE owner_type='discovery' AND owner_id=?").bind(discoveryId).first();
  const mediaId=crypto.randomUUID();
  await db.prepare(`INSERT INTO discovery_media
    (id,owner_type,owner_id,media_role,source_type,asset_url,storage_file_id,mime_type,byte_size,alt_text,position,moderation_status)
    VALUES (?,'discovery',? ,?,'imagekit',?,?,?,?,?,?,'pending')`)
    .bind(mediaId,discoveryId,role,file.url,fileId,mime,size,String(body.alt_text||"").slice(0,240),Number(count?.total||0)).run();
  return json({media:{id:mediaId,url:file.url,file_id:fileId,mime_type:mime,byte_size:size,role}},201);
}

async function updateDiscoveryMedia(request,env,mediaId) {
  const user=await requireDiscoverUser(request,env),db=env.DB;
  const profile=await db.prepare("SELECT id FROM creator_profiles WHERE user_id=? LIMIT 1").bind(user.id).first();
  if(!profile)fail(409,"creator_profile_required");
  const body=await bodyJson(request);
  const selected=await db.prepare(`SELECT m.id,m.owner_id,m.media_role,m.position,m.moderation_status,d.status AS discovery_status
    FROM discovery_media m JOIN discoveries d ON d.id=m.owner_id
    WHERE m.id=? AND m.owner_type='discovery' AND d.creator_id=? LIMIT 1`)
    .bind(mediaId,profile.id).first();
  if(!selected)fail(404,"discovery_media_not_found");
  const editable=["draft","changes_requested"].includes(selected.discovery_status);
  const publishedApproved=selected.discovery_status==="published"&&selected.moderation_status!=="pending";
  if(!editable&&!publishedApproved)fail(409,"published_media_changes_require_review");
  const rows=resultRows(await db.prepare(`SELECT id,media_role,position,created_at,moderation_status
    FROM discovery_media WHERE owner_type='discovery' AND owner_id=?
    ORDER BY position,created_at`).bind(selected.owner_id).all());
  let cover=rows.find(row=>["cover","logo"].includes(row.media_role));
  if(!cover)fail(409,"discovery_cover_missing");
  let gallery=rows.filter(row=>row.media_role==="gallery");
  const pendingGallery=selected.discovery_status==="published"
    ?gallery.filter(row=>row.moderation_status==="pending")
    :[];
  if(selected.discovery_status==="published")
    gallery=gallery.filter(row=>row.moderation_status!=="pending");
  const action=String(body.action||"");
  if(action==="move"){
    if(selected.media_role!=="gallery")fail(422,"only_gallery_media_can_move");
    const direction=body.direction==="up"?-1:body.direction==="down"?1:0;
    if(!direction)fail(422,"invalid_media_direction");
    const index=gallery.findIndex(row=>row.id===mediaId);
    if(index<0)fail(404,"discovery_media_not_found");
    const next=index+direction;
    if(next<0||next>=gallery.length)return json({updated:true,unchanged:true});
    [gallery[index],gallery[next]]=[gallery[next],gallery[index]];
  }else if(action==="promote"){
    if(selected.media_role!=="gallery")fail(422,"only_gallery_media_can_be_promoted");
    gallery=gallery.filter(row=>row.id!==mediaId);
    gallery.push({...cover,media_role:"gallery"});
    cover={...selected,media_role:"cover"};
  }else{
    fail(422,"invalid_media_action");
  }
  const ordered=[{...cover,media_role:"cover"},...gallery.map(row=>({...row,media_role:"gallery"})),...pendingGallery.map(row=>({...row,media_role:"gallery"}))];
  await db.batch(ordered.map((row,index)=>db.prepare(
    "UPDATE discovery_media SET media_role=?,position=? WHERE id=? AND owner_id=?"
  ).bind(row.media_role,index,row.id,selected.owner_id)));
  return json({updated:true,media:ordered.map((row,index)=>({id:row.id,role:row.media_role,position:index}))});
}

async function deleteDiscoveryMedia(request,env,mediaId) {
  const user=await requireDiscoverUser(request,env),db=env.DB;
  const profile=await db.prepare("SELECT id FROM creator_profiles WHERE user_id=? LIMIT 1").bind(user.id).first();
  if(!profile)fail(409,"creator_profile_required");
  const media=await db.prepare(`SELECT m.id,m.storage_file_id,m.source_type,m.media_role,m.moderation_status,d.status AS discovery_status
    FROM discovery_media m JOIN discoveries d ON d.id=m.owner_id
    WHERE m.id=? AND m.owner_type='discovery' AND d.creator_id=? LIMIT 1`)
    .bind(mediaId,profile.id).first();
  if(!media)fail(404,"discovery_media_not_found");
  if(media.media_role!=="gallery")fail(403,"only_gallery_media_can_be_removed");
  const editable=["draft","changes_requested"].includes(media.discovery_status);
  const published=media.discovery_status==="published";
  if(!editable&&!published)fail(409,"published_media_cannot_be_removed");
  if(media.source_type==="imagekit"&&media.storage_file_id){
    const privateKey=env.IMAGEKIT_PRIVATE_KEY;
    if(!privateKey)fail(503,"image_upload_not_configured");
    const cleanup=await fetch("https://api.imagekit.io/v1/files/"+encodeURIComponent(media.storage_file_id),{
      method:"DELETE",headers:{authorization:"Basic "+btoa(privateKey+":"),accept:"application/json"}
    });
    if(!cleanup.ok&&cleanup.status!==404)fail(502,"imagekit_media_delete_failed");
  }
  await db.prepare("DELETE FROM discovery_media WHERE id=? AND owner_type='discovery' AND owner_id IN (SELECT id FROM discoveries WHERE creator_id=?)")
    .bind(mediaId,profile.id).run();
  return json({removed:true,id:mediaId});
}

export async function handleDiscoverUploadRoutes(request,env,path) {
  try {
    if(request.method==="POST"&&path==="/me/uploads/auth")return await authorizeUpload(request,env);
    if(request.method==="POST"&&path==="/me/uploads/complete")return await completeUpload(request,env);
    const mediaMatch=new RegExp("^/me/uploads/media/([a-f0-9-]{36})$","i").exec(path);
    if(request.method==="DELETE"&&mediaMatch)return await deleteDiscoveryMedia(request,env,mediaMatch[1]);
    if(request.method==="PATCH"&&mediaMatch)return await updateDiscoveryMedia(request,env,mediaMatch[1]);
    return null;
  } catch(error) {
    if(error instanceof UploadError)return json({error:error.code,details:error.details},error.status);
    if(error?.name==="DiscoverAuthError")return json({error:error.code},error.status);
    return json({error:"upload_service_unavailable"},503);
  }
}
