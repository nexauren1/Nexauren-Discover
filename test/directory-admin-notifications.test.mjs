import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildDirectoryAdminEmail,
  queueDirectoryAdminNotification,
  runDirectoryAdminNotifications
} from "../worker/directory/notifications.js";

const directoryApi=await readFile(new URL("../worker/directory/api.js",import.meta.url),"utf8");
const workerSource=await readFile(new URL("../worker/index.js",import.meta.url),"utf8");
const productionConfig=await readFile(new URL("../wrangler.production.jsonc",import.meta.url),"utf8");

test("new submission notification includes the owner and private editorial queue", () => {
  const email=buildDirectoryAdminEmail("new_submission",{
    website_name:"Example Product",
    website_url:"https://example.com/",
    owner_email:"owner@example.com"
  });
  assert.match(email.subject,/Nova submissão/);
  assert.match(email.text,/Example Product/);
  assert.match(email.text,/owner@example.com/);
  assert.match(email.text,/\/admin/);
  assert.match(email.html,/Abrir painel editorial/);
});

test("owner approval and decline notifications clearly distinguish publication states", () => {
  const approved=buildDirectoryAdminEmail("owner_approved",{
    website_name:"Product One",
    public_url:"https://discover.nexaurenstory.com/website/product-one"
  });
  const declined=buildDirectoryAdminEmail("owner_declined",{
    website_name:"Product Two",
    note:"Owner asked not to publish."
  });
  assert.match(approved.subject,/publicou/);
  assert.match(approved.text,/Página pública/);
  assert.match(declined.subject,/recusou/);
  assert.match(declined.text,/Não foi criada nenhuma página pública/);
});

test("notification HTML escapes untrusted website and contact details", () => {
  const email=buildDirectoryAdminEmail("new_submission",{
    website_name:"<img src=x onerror=alert(1)>",
    website_url:"https://example.com/?q=<script>",
    owner_email:"owner@example.com"
  });
  assert.doesNotMatch(email.html,/<img src=x onerror=/);
  assert.match(email.html,/&lt;img/);
  assert.match(email.html,/&lt;script&gt;/);
});

test("daily digest includes traffic, no-result searches, audience breakdown and email delivery status", () => {
  const email=buildDirectoryAdminEmail("daily_digest",{
    page_views_24h:126,product_page_views_24h:44,searches_24h:19,zero_result_searches_24h:5,
    homepage_views_24h:31,category_page_views_24h:22,new_submissions:2,pending_review:1,
    published_24h:1,declined_24h:0,rejected_24h:0,email_failures:1,notification_failures:1,
    email_queue_pending:2,email_queue_failed:1,resend_configured:true,
    top_pages:[{page_path:"/",views:31}],
    top_products:[{website_name:"Photopea",views:18}],
    top_searches:[{query_text:"pdf editor",searches:7,zero_results:1}],
    zero_result_searches:[{query_text:"free audio editor",searches:3}],
    top_categories:[{category_name:"Tools & Software",views:11}],
    top_referrers:[{referrer_host:"google.com",visits:20}],
    top_countries:[{country_code:"DE",visits:50}],
    top_devices:[{device_type:"mobile",visits:70}]
  });
  assert.match(email.subject,/Relatório diário/);
  assert.match(email.text,/Visitas às páginas públicas: 126/);
  assert.match(email.text,/Pesquisas sem resultados: 5/);
  assert.match(email.text,/Photopea — 18 visualizações/);
  assert.match(email.text,/free audio editor — 3 pesquisas/);
  assert.match(email.text,/google.com — 20 visitas/);
  assert.match(email.text,/DE — 50 visitas/);
  assert.match(email.text,/mobile — 70 visitas/);
  assert.match(email.text,/Resend configurado: Sim/);
});

test("admin notification events are persisted in the D1 outbox with an idempotency key", async () => {
  const statements=[];
  const env={
    DIRECTORY_ADMIN_EMAIL:"NEXAURENSTORE@GMAIL.COM",
    DB:{
      prepare(sql) {
        return {
          bind(...values) {
            return {
              run: async () => {
                statements.push({sql,values});
                return {meta:{changes:1}};
              }
            };
          }
        };
      }
    }
  };
  const queued=await queueDirectoryAdminNotification(env,{
    eventType:"new_submission",
    submissionId:"submission-123",
    payload:{website_name:"Example Product"},
    idempotencyKey:"discover-admin-new-submission-submission-123"
  });
  assert.equal(queued,true);
  assert.equal(statements.length,1);
  assert.match(statements[0].sql,/INSERT OR IGNORE INTO directory_admin_notifications/);
  assert.equal(statements[0].values[3],"nexaurenstore@gmail.com");
  assert.equal(statements[0].values[4],JSON.stringify({website_name:"Example Product"}));
  assert.equal(statements[0].values[5],"discover-admin-new-submission-submission-123");
});

test("queued admin notifications are sent and marked as sent after Resend accepts them", async () => {
  const updates=[];
  const row={
    id:"notice-123",event_type:"new_submission",submission_id:"submission-123",
    recipient:"nexaurenstore@gmail.com",
    payload_json:JSON.stringify({website_name:"Example Product",website_url:"https://example.com/",owner_email:"owner@example.com"}),
    idempotency_key:"discover-admin-new-submission-submission-123",
    attempt_count:0,status:"pending"
  };
  const env={
    RESEND_API_KEY:"test-resend-key",
    DIRECTORY_ADMIN_EMAIL:"nexaurenstore@gmail.com",
    DIRECTORY_FROM_EMAIL:"Nexauren Discover <discover@mail.nexaurenstory.com>",
    DIRECTORY_CANONICAL_ORIGIN:"https://discover.nexaurenstory.com",
    DB:{
      prepare(sql) {
        return {
          bind(...values) {
            if(sql.startsWith("SELECT * FROM directory_admin_notifications")) {
              return {all:async()=>({results:[row]})};
            }
            return {
              run:async()=>{
                updates.push({sql,values});
                return {meta:{changes:1}};
              }
            };
          }
        };
      }
    }
  };
  const originalFetch=globalThis.fetch;
  let requestBody=null,requestHeaders=null;
  globalThis.fetch=async(_url,options)=>{
    requestHeaders=options.headers;
    requestBody=JSON.parse(options.body);
    return new Response(JSON.stringify({id:"re_test_123"}),{status:200,headers:{"content-type":"application/json"}});
  };
  try {
    const result=await runDirectoryAdminNotifications(env);
    assert.equal(result.sent,1);
    assert.equal(result.failed,0);
    assert.equal(result.checked,1);
    assert.equal(requestHeaders["Idempotency-Key"],row.idempotency_key);
    assert.equal(requestBody.to[0],"nexaurenstore@gmail.com");
    assert.match(requestBody.subject,/Nova submissão/);
    assert.ok(updates.some(item=>item.sql.includes("SET status='sent'")));
  } finally {
    globalThis.fetch=originalFetch;
  }
});

test("failed admin email delivery remains queued for an automatic retry", async () => {
  const updates=[];
  const row={
    id:"notice-retry",event_type:"new_submission",submission_id:"submission-retry",
    recipient:"nexaurenstore@gmail.com",payload_json:"{}",
    idempotency_key:"discover-admin-new-submission-submission-retry",
    attempt_count:0,status:"pending"
  };
  const env={
    RESEND_API_KEY:"test-resend-key",
    DIRECTORY_ADMIN_EMAIL:"nexaurenstore@gmail.com",
    DB:{
      prepare(sql) {
        return {
          bind(...values) {
            if(sql.startsWith("SELECT * FROM directory_admin_notifications")) {
              return {all:async()=>({results:[row]})};
            }
            return {
              run:async()=>{
                updates.push({sql,values});
                return {meta:{changes:1}};
              }
            };
          }
        };
      }
    }
  };
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({message:"temporary failure"}),{status:503});
  try {
    const result=await runDirectoryAdminNotifications(env);
    assert.equal(result.sent,0);
    assert.equal(result.failed,1);
    const retry=updates.find(item=>item.sql.includes("SET status=?,locked_at=NULL,last_error=?"));
    assert.ok(retry);
    assert.equal(retry.values[0],"pending");
    assert.match(retry.values[1],/^resend_failed:503:/);
    assert.equal(retry.values[2],"+1 minutes");
  } finally {
    globalThis.fetch=originalFetch;
  }
});

test("submission and delivery failures are wired to admin alerts while the daily digest remains", () => {
  for (const event of ["new_submission","email_delivery_failed"]) {
    assert.ok(directoryApi.includes('eventType:"'+event+'"'),"missing admin alert for "+event);
  }
  assert.ok(directoryApi.includes("admin_email_configured:Boolean(env.DIRECTORY_ADMIN_EMAIL)"));
  assert.ok(workerSource.includes("runDirectoryAdminNotifications(env,{limit:15})"));
  assert.ok(workerSource.includes("queueDirectoryDailyDigest(env)"));
  assert.ok(!workerSource.includes("runDirectoryOwnerReminders(env)"));
  assert.ok(productionConfig.includes('"DIRECTORY_ADMIN_EMAIL": "nexaurenstore@gmail.com"'));
  assert.ok(productionConfig.includes('"*/5 * * * *"'));
  assert.ok(productionConfig.includes('"3 7 * * *"'));
});
