function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

export async function sendDirectoryEmail(env,{to,subject,text,html,idempotencyKey}) {
  if(!env.RESEND_API_KEY)return "not_configured";
  const from=env.DIRECTORY_FROM_EMAIL||"Nexauren Discover <discover@mail.nexaurenstory.com>";
  try {
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{
        "authorization":"Bearer "+env.RESEND_API_KEY,
        "content-type":"application/json",
        ...(idempotencyKey?{"Idempotency-Key":idempotencyKey}:{})
      },
      body:JSON.stringify({from,to:[to],...(env.DIRECTORY_REPLY_TO_EMAIL?{reply_to:[env.DIRECTORY_REPLY_TO_EMAIL]}:{}),subject,text,html})
    });
    const result=await response.json().catch(()=>null);
    if(response.ok&&typeof result?.id==="string")return "accepted";
    const detail=String(result?.message||result?.name||result?.error||("HTTP "+response.status))
      .replace(/[\r\n\t]+/g," ").slice(0,160);
    return "failed:"+response.status+":"+detail;
  } catch(error) {
    return "network_error:"+String(error?.message||"request_failed").replace(/[\r\n\t]+/g," ").slice(0,120);
  }
}
function formatReportRows(rows,formatter) {
  if(!Array.isArray(rows)||!rows.length)return "Sem actividade registada";
  return rows.slice(0,8).map((row,index)=>String(index+1)+". "+formatter(row)).join(" | ");
}
function dailyDigestLines(payload) {
  return [
    ["Período","Últimas 24 horas"],
    ["Visitas às páginas públicas",payload.page_views_24h],
    ["Visitas às páginas de produto",payload.product_page_views_24h],
    ["Pesquisas no catálogo",payload.searches_24h],
    ["Pesquisas sem resultados",payload.zero_result_searches_24h],
    ["Visitas à página inicial",payload.homepage_views_24h],
    ["Visitas às categorias",payload.category_page_views_24h],
    ["Novas submissões",payload.new_submissions],
    ["Em revisão editorial",payload.pending_review],
    ["Publicadas nas últimas 24 horas",payload.published_24h],
    ["Rejeitadas na revisão editorial",payload.rejected_24h],
    ["Recusadas pelos proprietários",payload.declined_24h],
    ["Emails a proprietários com falha",payload.email_failures],
    ["Notificações administrativas com falha",payload.notification_failures],
    ["Emails pendentes na fila",payload.email_queue_pending],
    ["Emails falhados na fila",payload.email_queue_failed],
    ["Resend configurado",payload.resend_configured?"Sim":"Não"],
    ["Último erro de email",payload.latest_email_error||"Sem erros registados"],
    ["Páginas mais visitadas",formatReportRows(payload.top_pages,row=>row.page_path+" — "+row.views+" visualizações")],
    ["Produtos mais vistos",formatReportRows(payload.top_products,row=>row.website_name+" — "+row.views+" visualizações")],
    ["Pesquisas mais frequentes",formatReportRows(payload.top_searches,row=>row.query_text+" — "+row.searches+" pesquisas, "+row.zero_results+" sem resultados")],
    ["Pesquisas sem correspondências",formatReportRows(payload.zero_result_searches,row=>row.query_text+" — "+row.searches+" pesquisas")],
    ["Categorias mais visitadas",formatReportRows(payload.top_categories,row=>row.category_name+" — "+row.views+" visualizações")],
    ["Origens do tráfego",formatReportRows(payload.top_referrers,row=>row.referrer_host+" — "+row.visits+" visitas")],
    ["Países com mais visitas",formatReportRows(payload.top_countries,row=>row.country_code+" — "+row.visits+" visitas")],
    ["Dispositivos utilizados",formatReportRows(payload.top_devices,row=>row.device_type+" — "+row.visits+" visitas")]
  ];
}

export function buildDirectoryAdminEmail(eventType,payload={},origin="https://discover.nexaurenstory.com") {
  const name=String(payload.website_name||"uma submissão de produto").slice(0,160);
  const website=String(payload.website_url||"").slice(0,500);
  const owner=String(payload.owner_email||"").slice(0,254);
  const adminUrl=String(origin||"https://discover.nexaurenstory.com").replace(/\/$/,"")+"/admin";
  let subject="Atualização do Nexauren Discover";
  let heading="Atividade do Discover";
  let intro="Há nova atividade no painel do Nexauren Discover.";
  const lines=[];
  if(eventType==="new_submission"){
    subject="Nova submissão no Discover: "+name;
    heading="Nova submissão de website";
    intro="Um website foi submetido e aguarda revisão na fila editorial privada. Ainda não foi publicado.";
    lines.push(["Produto",name],["Website",website],["Contacto do proprietário",owner],["Recebida em",payload.submitted_at||"Agora"]);
  }else if(eventType==="approval_email_sent"){
    subject="Rascunho enviado ao proprietário: "+name;
    heading="Rascunho enviado para aprovação";
    intro="O Resend aceitou o email de revisão privada. O produto continuará sem publicação até o proprietário aprovar.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Prazo de aprovação", "7 dias"]);
  }else if(eventType==="owner_approved"){
    subject="Proprietário aprovou e publicou: "+name;
    heading="Produto aprovado e publicado";
    intro="O proprietário aprovou a ficha preparada. A página pública já está disponível.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Página pública",String(payload.public_url||"")]);
  }else if(eventType==="owner_declined"){
    subject="Proprietário recusou a publicação: "+name;
    heading="Proprietário recusou a publicação";
    intro="O proprietário decidiu não publicar este produto. Não foi criada nenhuma página pública.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Nota do proprietário",String(payload.note||"Sem observações.")]);
  }else if(eventType==="editorial_rejected"){
    subject="Revisão editorial concluída: "+name;
    heading="Submissão rejeitada após revisão";
    intro="A submissão foi rejeitada durante a revisão editorial e não foi publicada.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Nota da revisão",String(payload.note||"Sem observações.")]);
  }else if(eventType==="email_delivery_failed"){
    subject="Atenção: não foi possível enviar um email do Discover";
    heading="Falha no envio de email";
    intro="O Nexauren Discover não conseguiu enviar um email ao proprietário de um produto. O estado de aprovação não foi alterado.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Tipo de email",String(payload.mail_type||"Email do proprietário")],["Resultado do envio","Não aceite pelo Resend"]);
  }else if(eventType==="system_error"){
    subject="Atenção: ocorreu um erro operacional no Nexauren Discover";
    heading="Erro do sistema Discover";
    intro="Uma operação automática agendada do Discover reportou um erro.";
    lines.push(["Operação",String(payload.area||"Operação agendada")],["Erro",String(payload.error||"Erro desconhecido")]);
  }else if(eventType==="daily_digest"){
    subject="Relatório diário — Nexauren Discover";
    heading="Relatório diário de tráfego e catálogo";
    intro="Resumo das visitas, pesquisas, produtos, categorias, fila editorial e estado dos emails nas últimas 24 horas.";
    for(const [label,value] of dailyDigestLines(payload)) lines.push([label,String(value??0)]);
  }else{
    lines.push(["Evento",String(eventType||"desconhecido")]);
  }
  const plainDetails=lines.map(([label,value])=>label+": "+String(value)).join("\n");
  const htmlDetails=lines.map(([label,value])=>{
    const safeValue=escapeHtml(value);
    const isWebsite=label==="Website"||label==="Public page";
    const rendered=isWebsite&&/^https:\/\//i.test(String(value))
      ?'<a href="'+safeValue+'" style="color:#17bfd0">'+safeValue+"</a>"
      :safeValue;
    return "<tr><td style='padding:10px 12px;color:#94a3b8;border-bottom:1px solid #263248'>"+escapeHtml(label)+"</td><td style='padding:10px 12px;color:#f1f5f9;border-bottom:1px solid #263248;word-break:break-word'>"+rendered+"</td></tr>";
  }).join("");
  const text=intro+"\n\n"+plainDetails+"\n\nAbre o teu painel editorial privado: "+adminUrl+"\n\nNexauren Discover notifications";
  const html="<div style='margin:0;padding:32px 12px;background:#0b1220;color:#f1f5f9;font-family:Arial,sans-serif'><div style='max-width:620px;margin:0 auto;padding:28px;border:1px solid #263248;border-radius:18px;background:#111b2d'><p style='margin:0 0 18px;color:#30c5d5;font-size:12px;font-weight:700;letter-spacing:2px'>NEXAUREN DISCOVER</p><h1 style='margin:0 0 12px;font-size:25px;line-height:1.25'>"+escapeHtml(heading)+"</h1><p style='margin:0 0 22px;color:#aab6c8;line-height:1.6'>"+escapeHtml(intro)+"</p><table role='presentation' style='width:100%;border-collapse:collapse'>"+htmlDetails+"</table><p style='margin:26px 0 0'><a href='"+escapeHtml(adminUrl)+"' style='display:inline-block;padding:13px 18px;border-radius:9px;background:#6957e8;color:white;text-decoration:none;font-weight:700'>Abrir painel editorial</a></p><p style='margin:24px 0 0;color:#8190a6;font-size:12px'>Aviso operacional automático do Nexauren Discover.</p></div></div>";
  return {subject,text,html};
}

export async function queueDirectoryAdminNotification(env,{eventType,submissionId=null,payload={},idempotencyKey}={}) {
  const recipient=String(env.DIRECTORY_ADMIN_EMAIL||"").trim().toLowerCase();
  if(!env.DB||!recipient||!idempotencyKey)return false;
  const id=crypto.randomUUID();
  await env.DB.prepare("INSERT OR IGNORE INTO directory_admin_notifications (id,event_type,submission_id,recipient,payload_json,idempotency_key,status,attempt_count,next_attempt_at) VALUES (?,?,?,?,?,?,'pending',0,CURRENT_TIMESTAMP)")
    .bind(id,String(eventType||"desconhecido"),submissionId,recipient,JSON.stringify(payload||{}),String(idempotencyKey)).run();
  return true;
}

export async function runDirectoryAdminNotifications(env,{limit=10}={}) {
  if(!env.DB||!env.RESEND_API_KEY||!env.DIRECTORY_ADMIN_EMAIL)return {sent:0,skipped:true};
  const batch=await env.DB.prepare("SELECT * FROM directory_admin_notifications WHERE (status='pending' AND datetime(next_attempt_at)<=datetime('now')) OR (status='sending' AND (locked_at IS NULL OR datetime(locked_at)<=datetime('now','-10 minutes'))) ORDER BY created_at LIMIT ?")
    .bind(Math.max(1,Math.min(25,Number(limit)||10))).all();
  let sent=0,failed=0,checked=0;
  const origin=String(env.DIRECTORY_CANONICAL_ORIGIN||"https://discover.nexaurenstory.com").replace(/\/$/,"");
  for(const row of batch.results||[]){
    const claim=await env.DB.prepare("UPDATE directory_admin_notifications SET status='sending',locked_at=CURRENT_TIMESTAMP,attempt_count=attempt_count+1 WHERE id=? AND ((status='pending' AND datetime(next_attempt_at)<=datetime('now')) OR (status='sending' AND (locked_at IS NULL OR datetime(locked_at)<=datetime('now','-10 minutes'))))")
      .bind(row.id).run();
    if(Number(claim?.meta?.changes||0)!==1)continue;
    checked++;
    let payload={};
    try{payload=JSON.parse(row.payload_json||"{}");}catch{}
    const message=buildDirectoryAdminEmail(row.event_type,payload,origin);
    const status=await sendDirectoryEmail(env,{
      to:row.recipient,subject:message.subject,text:message.text,html:message.html,
      idempotencyKey:row.idempotency_key
    });
    if(status==="accepted"){
      await env.DB.prepare("UPDATE directory_admin_notifications SET status='sent',locked_at=NULL,last_error=NULL,sent_at=CURRENT_TIMESTAMP WHERE id=? AND status='sending'").bind(row.id).run();
      sent++;
    }else{
      const attempts=Number(row.attempt_count||0)+1;
      const terminal=attempts>=8;
      const retryMinutes=Math.min(360,Math.pow(2,Math.max(0,attempts-1)));
      await env.DB.prepare("UPDATE directory_admin_notifications SET status=?,locked_at=NULL,last_error=?,next_attempt_at=datetime('now',?) WHERE id=? AND status='sending'")
        .bind(terminal?"failed":"pending","resend_"+status,"+"+retryMinutes+" minutes",row.id).run();
      failed++;
    }
  }
  return {sent,failed,checked};
}

export async function notifyDirectoryAdmin(env,details) {
  try{
    const queued=await queueDirectoryAdminNotification(env,details);
    if(!queued)return {queued:false,skipped:true};
    const delivery=await runDirectoryAdminNotifications(env,{limit:5});
    return {queued:true,...delivery};
  }catch(error){
    console.warn("Discover admin notification could not be queued or delivered",error?.message||"unknown_error");
    return {queued:false,error:"notification_queue_failed"};
  }
}

export async function queueDirectoryDailyDigest(env) {
  if(!env.DB||!env.DIRECTORY_ADMIN_EMAIL)return {queued:false,skipped:true,reason:"admin_email_not_configured"};
  const analyticsQueries=[
    "SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='page_view' AND created_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='page_view' AND page_type='product' AND created_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='search' AND created_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='search' AND result_count=0 AND created_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='page_view' AND page_type='home' AND created_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='page_view' AND page_type='category' AND created_at>=datetime('now','-24 hours')"
  ];
  const editorialQueries=[
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE submitted_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE status='pending' AND owner_approval_status IN ('not_sent','changes_requested')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE owner_approved_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE owner_declined_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE status='rejected' AND owner_approval_status!='declined' AND reviewed_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE receipt_email_status='failed' OR email_status='failed'",
    "SELECT COUNT(*) AS total FROM directory_admin_notifications WHERE status='failed'",
    "SELECT COUNT(*) AS total FROM directory_admin_notifications WHERE status IN ('pending','sending')"
  ];
  const [
    pageViews,productViews,searches,zeroSearches,homeViews,categoryViews,
    newSubmissions,pendingReview,published,declined,rejected,emailFailures,notificationFailures,emailQueuePending
  ]=await Promise.all([...analyticsQueries,...editorialQueries].map(query=>env.DB.prepare(query).first()));

  const [topPages,topProducts,topSearches,zeroResultSearches,topCategories,topReferrers,topCountries,topDevices,lastEmailError]=await Promise.all([
    env.DB.prepare("SELECT page_path,COUNT(*) AS views FROM directory_analytics_events WHERE event_type='page_view' AND created_at>=datetime('now','-24 hours') GROUP BY page_path ORDER BY views DESC,page_path ASC LIMIT 8").all(),
    env.DB.prepare("SELECT COALESCE(s.website_name,a.product_slug) AS website_name,COUNT(*) AS views FROM directory_analytics_events a LEFT JOIN directory_sites s ON s.slug=a.product_slug WHERE a.event_type='page_view' AND a.page_type='product' AND a.created_at>=datetime('now','-24 hours') GROUP BY a.product_slug, s.website_name ORDER BY views DESC,website_name ASC LIMIT 8").all(),
    env.DB.prepare("SELECT MIN(search_query) AS query_text,COUNT(*) AS searches,SUM(CASE WHEN result_count=0 THEN 1 ELSE 0 END) AS zero_results FROM directory_analytics_events WHERE event_type='search' AND created_at>=datetime('now','-24 hours') GROUP BY lower(search_query) ORDER BY searches DESC,zero_results DESC LIMIT 8").all(),
    env.DB.prepare("SELECT MIN(search_query) AS query_text,COUNT(*) AS searches FROM directory_analytics_events WHERE event_type='search' AND result_count=0 AND created_at>=datetime('now','-24 hours') GROUP BY lower(search_query) ORDER BY searches DESC LIMIT 8").all(),
    env.DB.prepare("SELECT c.name AS category_name,COUNT(*) AS views FROM directory_analytics_events a JOIN directory_categories c ON c.slug=a.category_slug WHERE a.event_type='page_view' AND a.page_type='category' AND a.created_at>=datetime('now','-24 hours') GROUP BY c.slug,c.name ORDER BY views DESC,category_name ASC LIMIT 8").all(),
    env.DB.prepare("SELECT referrer_host,COUNT(*) AS visits FROM directory_analytics_events WHERE event_type='page_view' AND referrer_host IS NOT NULL AND referrer_host!='' AND created_at>=datetime('now','-24 hours') GROUP BY referrer_host ORDER BY visits DESC,referrer_host ASC LIMIT 5").all(),
    env.DB.prepare("SELECT country_code,COUNT(*) AS visits FROM directory_analytics_events WHERE event_type='page_view' AND country_code IS NOT NULL AND created_at>=datetime('now','-24 hours') GROUP BY country_code ORDER BY visits DESC,country_code ASC LIMIT 5").all(),
    env.DB.prepare("SELECT device_type,COUNT(*) AS visits FROM directory_analytics_events WHERE event_type='page_view' AND device_type IS NOT NULL AND created_at>=datetime('now','-24 hours') GROUP BY device_type ORDER BY visits DESC,device_type ASC LIMIT 5").all(),
    env.DB.prepare("SELECT last_error FROM directory_admin_notifications WHERE status IN ('pending','failed') AND last_error IS NOT NULL ORDER BY created_at DESC LIMIT 1").first()
  ]);
  const payload={
    page_views_24h:Number(pageViews?.total||0),
    product_page_views_24h:Number(productViews?.total||0),
    searches_24h:Number(searches?.total||0),
    zero_result_searches_24h:Number(zeroSearches?.total||0),
    homepage_views_24h:Number(homeViews?.total||0),
    category_page_views_24h:Number(categoryViews?.total||0),
    new_submissions:Number(newSubmissions?.total||0),
    pending_review:Number(pendingReview?.total||0),
    published_24h:Number(published?.total||0),
    declined_24h:Number(declined?.total||0),
    rejected_24h:Number(rejected?.total||0),
    email_failures:Number(emailFailures?.total||0),
    notification_failures:Number(notificationFailures?.total||0),
    email_queue_pending:Number(emailQueuePending?.total||0),
    email_queue_failed:Number(notificationFailures?.total||0),
    resend_configured:Boolean(env.RESEND_API_KEY),
    latest_email_error:String(lastEmailError?.last_error||"").slice(0,200),
    top_pages:topPages.results||[],
    top_products:topProducts.results||[],
    top_searches:topSearches.results||[],
    zero_result_searches:zeroResultSearches.results||[],
    top_categories:topCategories.results||[],
    top_referrers:topReferrers.results||[],
    top_countries:topCountries.results||[],
    top_devices:topDevices.results||[]
  };
  const date=await env.DB.prepare("SELECT date('now') AS today").first();
  const idempotencyKey="discover-admin-daily-digest-"+String(date?.today||new Date().toISOString().slice(0,10));
  return notifyDirectoryAdmin(env,{eventType:"daily_digest",payload,idempotencyKey});
}
