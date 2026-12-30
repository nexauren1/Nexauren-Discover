function cleanText(value,maxLength) {
  return String(value??"").replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,maxLength);
}
export function countArticleWords(value) {
  return String(value||"").trim().split(/\s+/).filter(Boolean).length;
}
export function validateArticleInput(input,{requirePublished=false}={}) {
  if(!input||typeof input!=="object"||Array.isArray(input))return {ok:false,message:"Invalid article data."};
  const title=cleanText(input.title,120);
  const excerpt=cleanText(input.excerpt,320);
  const body=String(input.body_markdown??"").replace(/\r\n?/g,"\n").trim();
  const seoTitle=cleanText(input.seo_title,70);
  const seoDescription=cleanText(input.seo_description,160);
  if(title.length<5)return {ok:false,field:"title",message:"Article titles must contain at least 5 characters."};
  if(excerpt.length<30)return {ok:false,field:"excerpt",message:"Article excerpts must contain at least 30 characters."};
  if(body.length<300||body.length>30000)return {ok:false,field:"body_markdown",message:"Article content must contain between 300 and 30,000 characters."};
  const status=String(input.status||"draft");
  if(!["draft","pending_review","published","rejected","archived"].includes(status))return {ok:false,field:"status",message:"Choose a valid editorial status."};
  const words=countArticleWords(body);
  if((requirePublished||status==="published")&&words<150)return {ok:false,field:"body_markdown",message:"Publishable articles must contain at least 150 original words."};
  return {ok:true,value:{title,excerpt,body_markdown:body,seo_title:seoTitle,seo_description:seoDescription,status}};
}
export async function createEditorialArticle(db,input,editorUserId) {
  const validated=validateArticleInput(input);
  if(!validated.ok)return validated;
  const id=crypto.randomUUID();
  const data=validated.value;
  const siteId=String(input.site_id||"").trim()||null;
  const slotId=String(input.promotion_slot_id||"").trim()||null;
  let slot=null;
  if(siteId){
    const site=await db.prepare("SELECT id FROM directory_sites WHERE id=? AND status='published' LIMIT 1").bind(siteId).first();
    if(!site)return {ok:false,status:404,message:"The selected listing is not published."};
  }
  if(slotId){
    slot=await db.prepare("SELECT id,promotion_id,site_id,user_id,status FROM directory_promotion_article_slots WHERE id=? LIMIT 1").bind(slotId).first();
    if(!slot)return {ok:false,status:404,message:"The selected promotional article slot does not exist."};
    if(slot.status!=="available"||slot.site_id!==siteId)return {ok:false,status:409,message:"This article slot is already in use or does not belong to the selected listing."};
  }
  const slugBase=String(data.title).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60).replace(/-+$/g,"")||"article";
  const slug=slugBase+"-"+id.replace(/-/g,"").slice(0,6);
  const status=data.status==="published"?"draft":data.status;
  const isSponsored=slot?1:0;
  const statements=[];
  if(slot){
    statements.push(db.prepare(
      "INSERT INTO directory_articles(id,site_id,promotion_id,promotion_slot_id,author_user_id,editor_user_id,title,slug,excerpt,body_markdown,status,is_sponsored,seo_title,seo_description) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM directory_promotion_article_slots WHERE id=? AND site_id=? AND status='available')"
    ).bind(id,siteId,slot.promotion_id,slotId,slot.user_id,editorUserId,data.title,slug,data.excerpt,data.body_markdown,status,isSponsored,data.seo_title,data.seo_description,slotId,siteId));
    statements.push(db.prepare("UPDATE directory_promotion_article_slots SET status=?,article_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='available' AND EXISTS (SELECT 1 FROM directory_articles WHERE id=? AND promotion_slot_id=?)")
      .bind(status==="pending_review"?"pending_review":"draft",id,slotId,id,slotId));
  }else{
    statements.push(db.prepare(
      "INSERT INTO directory_articles(id,site_id,author_user_id,editor_user_id,title,slug,excerpt,body_markdown,status,is_sponsored,seo_title,seo_description) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(id,siteId,editorUserId,editorUserId,data.title,slug,data.excerpt,data.body_markdown,status,0,data.seo_title,data.seo_description));
  }
  try{
    const result=await db.batch(statements);
    if(slot&&(Number(result?.[0]?.meta?.changes||0)!==1||Number(result?.[1]?.meta?.changes||0)!==1))return {ok:false,status:409,message:"The promotional article slot changed while the draft was being created."};
  }catch(error){
    if(String(error?.message||"").toLowerCase().includes("unique"))return {ok:false,status:409,message:"An article with this slug or campaign slot already exists."};
    throw error;
  }
  return {ok:true,article:{id,slug,status,is_sponsored:Boolean(isSponsored),promotion_slot_id:slotId},message:"Editorial draft created. It is not public until it passes review and is published."};
}
export async function listEditorialArticles(db,status="draft") {
  const result=await db.prepare(
    "SELECT a.id,a.site_id,a.promotion_id,a.promotion_slot_id,a.title,a.slug,a.excerpt,a.body_markdown,a.status,a.is_sponsored,a.seo_title,a.seo_description,a.published_at,a.created_at,a.updated_at,s.website_name,s.slug AS listing_slug,slot.slot_number FROM directory_articles a LEFT JOIN directory_sites s ON s.id=a.site_id LEFT JOIN directory_promotion_article_slots slot ON slot.id=a.promotion_slot_id WHERE a.status=? ORDER BY a.updated_at DESC LIMIT 100"
  ).bind(status).all();
  return Array.isArray(result.results)?result.results:[];
}
export async function updateEditorialArticle(db,articleId,editorUserId,input) {
  const article=await db.prepare("SELECT * FROM directory_articles WHERE id=? LIMIT 1").bind(articleId).first();
  if(!article)return {ok:false,status:404,message:"Editorial article not found."};
  const current={
    title:Object.prototype.hasOwnProperty.call(input,"title")?input.title:article.title,
    excerpt:Object.prototype.hasOwnProperty.call(input,"excerpt")?input.excerpt:article.excerpt,
    body_markdown:Object.prototype.hasOwnProperty.call(input,"body_markdown")?input.body_markdown:article.body_markdown,
    seo_title:Object.prototype.hasOwnProperty.call(input,"seo_title")?input.seo_title:article.seo_title,
    seo_description:Object.prototype.hasOwnProperty.call(input,"seo_description")?input.seo_description:article.seo_description,
    status:Object.prototype.hasOwnProperty.call(input,"status")?input.status:article.status
  };
  const validated=validateArticleInput(current);
  if(!validated.ok)return validated;
  const data=validated.value;
  const publishing=data.status==="published";
  const wasEverPublished=Boolean(article.published_at)||article.status==="published";
  let slot=null;
  if(article.promotion_slot_id){
    slot=await db.prepare("SELECT id,promotion_id,status FROM directory_promotion_article_slots WHERE id=? AND article_id=? LIMIT 1").bind(article.promotion_slot_id,article.id).first();
    if(!slot)return {ok:false,status:409,message:"The sponsored article no longer matches its campaign slot."};
    if(publishing&&!wasEverPublished){
      if(!["draft","pending_review"].includes(slot.status))return {ok:false,status:409,message:"The sponsored article slot is no longer available for publication."};
      const promo=await db.prepare("SELECT included_articles,articles_used FROM directory_promotions WHERE id=? LIMIT 1").bind(slot.promotion_id).first();
      if(!promo||Number(promo.articles_used)>=Number(promo.included_articles))return {ok:false,status:409,message:"The campaign's editorial article allowance has already been used."};
    }
  }
  let articleWhere=" WHERE id=?";
  const articleParams=[data.title,data.excerpt,data.body_markdown,data.seo_title,data.seo_description,data.status,editorUserId,data.status,articleId];
  if(slot){
    if(publishing&&!wasEverPublished){
      articleWhere=" WHERE id=? AND status=? AND EXISTS (SELECT 1 FROM directory_promotion_article_slots s JOIN directory_promotions p ON p.id=s.promotion_id WHERE s.id=? AND s.article_id=directory_articles.id AND s.status IN ('draft','pending_review') AND p.articles_used<p.included_articles)";
      articleParams.push(article.status,article.promotion_slot_id);
    }else{
      articleWhere=" WHERE id=? AND EXISTS (SELECT 1 FROM directory_promotion_article_slots s WHERE s.id=? AND s.article_id=directory_articles.id)";
      articleParams.push(article.promotion_slot_id);
    }
  }
  const statements=[
    db.prepare("UPDATE directory_articles SET title=?,excerpt=?,body_markdown=?,seo_title=?,seo_description=?,status=?,editor_user_id=?,published_at=CASE WHEN ?='published' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE published_at END,updated_at=CURRENT_TIMESTAMP"+articleWhere)
      .bind(...articleParams)
  ];
  if(slot){
    const slotStatus=wasEverPublished?"published":data.status==="published"?"published":data.status==="pending_review"?"pending_review":data.status==="rejected"?"rejected":"draft";
    const slotWhere=slotStatus==="published"
      ? " AND EXISTS (SELECT 1 FROM directory_articles WHERE id=? AND status=? )"
      : " AND EXISTS (SELECT 1 FROM directory_articles WHERE id=? AND status=?)";
    statements.push(db.prepare("UPDATE directory_promotion_article_slots SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND article_id=?"+slotWhere)
      .bind(slotStatus,article.promotion_slot_id,articleId,articleId,data.status));
    if(publishing&&!wasEverPublished){
      statements.push(db.prepare("UPDATE directory_promotions SET articles_used=articles_used+1 WHERE id=(SELECT promotion_id FROM directory_promotion_article_slots WHERE id=? AND article_id=? AND status='published') AND articles_used<included_articles")
        .bind(article.promotion_slot_id,articleId));
    }
  }
  const results=await db.batch(statements);
  if(Number(results?.[0]?.meta?.changes||0)!==1)return {ok:false,status:409,message:"The article changed before this editorial update could be saved."};
  if(slot&&Number(results?.[1]?.meta?.changes||0)!==1)return {ok:false,status:409,message:"The sponsored article slot changed before this article could be saved."};
  if(publishing&&!wasEverPublished&&slot&&Number(results?.[2]?.meta?.changes||0)!==1)return {ok:false,status:409,message:"The promotion article allowance could not be updated."};
  return {ok:true,article:{id:articleId,slug:article.slug,status:data.status,is_sponsored:Boolean(article.is_sponsored)},message:publishing?"Article published.":"Editorial article saved."};
}
