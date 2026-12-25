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
    return response.ok&&typeof result?.id==="string"?"accepted":"failed";
  } catch { return "failed"; }
}

function dailyDigestLines(payload) {
  return [
    ["New submissions (24h)",payload.new_submissions],
    ["Waiting for editorial review",payload.pending_review],
    ["Waiting for owner approval",payload.awaiting_owner],
    ["Published (24h)",payload.published_24h],
    ["Owner declined (24h)",payload.declined_24h],
    ["Editorially rejected (24h)",payload.rejected_24h],
    ["Owner email delivery failures",payload.email_failures],
    ["Admin notification delivery failures",payload.notification_failures]
  ];
}

export function buildDirectoryAdminEmail(eventType,payload={},origin="https://discover.nexaurenstory.com") {
  const name=String(payload.website_name||"a product submission").slice(0,160);
  const website=String(payload.website_url||"").slice(0,500);
  const owner=String(payload.owner_email||"").slice(0,254);
  const adminUrl=String(origin||"https://discover.nexaurenstory.com").replace(/\/$/,"")+"/admin";
  let subject="Nexauren Discover update";
  let heading="Discover activity";
  let intro="There is new activity in your Nexauren Discover workspace.";
  const lines=[];
  if(eventType==="new_submission"){
    subject="New Discover submission: "+name;
    heading="New website submission";
    intro="A website has been submitted and is waiting in your private editorial queue. It has not been published.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Received",payload.submitted_at||"Just now"]);
  }else if(eventType==="approval_email_sent"){
    subject="Private draft sent to owner: "+name;
    heading="Draft sent for owner approval";
    intro="The private review email was accepted by Resend. The product remains unpublished until its owner approves it.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Approval window", "7 days"]);
  }else if(eventType==="owner_approved"){
    subject="Owner approved and published: "+name;
    heading="Product approved and published";
    intro="The owner approved the prepared listing. Its public page is now live.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Public page",String(payload.public_url||"")]);
  }else if(eventType==="owner_declined"){
    subject="Owner declined publication: "+name;
    heading="Owner declined the listing";
    intro="The owner chose not to publish this product. No public product page was created.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Owner note",String(payload.note||"No note provided.")]);
  }else if(eventType==="editorial_rejected"){
    subject="Editorial review completed: "+name;
    heading="Submission rejected after review";
    intro="The submission was rejected during editorial review and was not published.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Review note",String(payload.note||"No note provided.")]);
  }else if(eventType==="email_delivery_failed"){
    subject="Action needed: a Discover email could not be sent";
    heading="Email delivery needs attention";
    intro="Nexauren Discover could not send an email to a product owner. The product remains subject to its current approval status.";
    lines.push(["Product",name],["Website",website],["Owner contact",owner],["Email type",String(payload.mail_type||"Owner email")],["Delivery result","Not accepted by Resend"]);
  }else if(eventType==="system_error"){
    subject="Action needed: Nexauren Discover encountered an issue";
    heading="Discover system issue";
    intro="A scheduled Discover operation reported an error.";
    lines.push(["Operation",String(payload.area||"Scheduled operation")],["Error",String(payload.error||"Unknown error")]);
  }else if(eventType==="daily_digest"){
    subject="Your Nexauren Discover daily activity summary";
    heading="Daily activity summary";
    intro="Here is the latest activity and queue status for Nexauren Discover.";
    for(const [label,value] of dailyDigestLines(payload)) lines.push([label,String(Number(value)||0)]);
  }else{
    lines.push(["Event",String(eventType||"unknown")]);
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
  const text=intro+"\n\n"+plainDetails+"\n\nOpen your private editorial workspace: "+adminUrl+"\n\nNexauren Discover notifications";
  const html="<div style='margin:0;padding:32px 12px;background:#0b1220;color:#f1f5f9;font-family:Arial,sans-serif'><div style='max-width:620px;margin:0 auto;padding:28px;border:1px solid #263248;border-radius:18px;background:#111b2d'><p style='margin:0 0 18px;color:#30c5d5;font-size:12px;font-weight:700;letter-spacing:2px'>NEXAUREN DISCOVER</p><h1 style='margin:0 0 12px;font-size:25px;line-height:1.25'>"+escapeHtml(heading)+"</h1><p style='margin:0 0 22px;color:#aab6c8;line-height:1.6'>"+escapeHtml(intro)+"</p><table role='presentation' style='width:100%;border-collapse:collapse'>"+htmlDetails+"</table><p style='margin:26px 0 0'><a href='"+escapeHtml(adminUrl)+"' style='display:inline-block;padding:13px 18px;border-radius:9px;background:#6957e8;color:white;text-decoration:none;font-weight:700'>Open editorial workspace</a></p><p style='margin:24px 0 0;color:#8190a6;font-size:12px'>Automatic operational notification from Nexauren Discover.</p></div></div>";
  return {subject,text,html};
}

export async function queueDirectoryAdminNotification(env,{eventType,submissionId=null,payload={},idempotencyKey}={}) {
  const recipient=String(env.DIRECTORY_ADMIN_EMAIL||"").trim().toLowerCase();
  if(!env.DB||!recipient||!idempotencyKey)return false;
  const id=crypto.randomUUID();
  await env.DB.prepare("INSERT OR IGNORE INTO directory_admin_notifications (id,event_type,submission_id,recipient,payload_json,idempotency_key,status,attempt_count,next_attempt_at) VALUES (?,?,?,?,?,?,'pending',0,CURRENT_TIMESTAMP)")
    .bind(id,String(eventType||"unknown"),submissionId,recipient,JSON.stringify(payload||{}),String(idempotencyKey)).run();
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
  if(!env.DB||!env.DIRECTORY_ADMIN_EMAIL)return {queued:false,skipped:true};
  const queries=[
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE submitted_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE status='pending' AND owner_approval_status IN ('not_sent','changes_requested')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE status='pending' AND owner_approval_status='awaiting_owner'",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE owner_approved_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE owner_declined_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE status='rejected' AND owner_approval_status!='declined' AND reviewed_at>=datetime('now','-24 hours')",
    "SELECT COUNT(*) AS total FROM directory_submissions WHERE receipt_email_status='failed' OR email_status='failed'",
    "SELECT COUNT(*) AS total FROM directory_admin_notifications WHERE status='failed'"
  ];
  const [newSubmissions,pendingReview,awaitingOwner,published,declined,rejected,emailFailures,notificationFailures]=await Promise.all(
    queries.map(query=>env.DB.prepare(query).first())
  );
  const payload={
    new_submissions:Number(newSubmissions?.total||0),
    pending_review:Number(pendingReview?.total||0),
    awaiting_owner:Number(awaitingOwner?.total||0),
    published_24h:Number(published?.total||0),
    declined_24h:Number(declined?.total||0),
    rejected_24h:Number(rejected?.total||0),
    email_failures:Number(emailFailures?.total||0),
    notification_failures:Number(notificationFailures?.total||0)
  };
  if(!Object.values(payload).some(value=>value>0))return {queued:false,no_activity:true};
  const date=await env.DB.prepare("SELECT date('now') AS today").first();
  const idempotencyKey="discover-admin-daily-digest-"+String(date?.today||new Date().toISOString().slice(0,10));
  return notifyDirectoryAdmin(env,{eventType:"daily_digest",payload,idempotencyKey});
}
