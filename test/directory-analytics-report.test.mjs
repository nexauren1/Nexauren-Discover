import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyPage,
  recordDirectoryPageView,
  recordDirectorySearch,
  safeSearchQuery
} from "../worker/directory/analytics.js";
import { buildDirectoryAdminEmail, queueDirectoryDailyDigest } from "../worker/directory/notifications.js";

function makeDb() {
  const events=[];
  return {
    events,
    prepare(sql) {
      let values=[];
      return {
        bind(...args){values=args;return this;},
        async run(){events.push({sql,values});return {meta:{changes:1}};}
      };
    }
  };
}

test("search telemetry redacts personal-looking text and keeps only concise demand terms",()=>{
  const clean=safeSearchQuery("  pdf editor owner@example.com https://example.com +49 123 456 789  ");
  assert.match(clean,/pdf editor/);
  assert.match(clean,/\[email\]/);
  assert.match(clean,/\[link\]/);
  assert.match(clean,/\[number\]/);
  assert.doesNotMatch(clean,/owner@example\.com|https:\/\//);
  assert.deepEqual(classifyPage("/"),{pageType:"home",productSlug:null});
  assert.equal(classifyPage("/category/marketplace").pageType,"category");
  assert.equal(classifyPage("/website/photopea-001").productSlug,"photopea-001");
});

test("public product page views are recorded without a visitor or IP identifier",async()=>{
  const DB=makeDb();
  const request=new Request("https://discover.nexaurenstory.com/website/photopea-001?utm_source=newsletter",{
    headers:{
      "user-agent":"Mozilla/5.0 (Android 13; Mobile)",
      "referer":"https://www.google.com/search?q=photopea",
      "cf-ipcountry":"DE"
    }
  });
  const result=await recordDirectoryPageView({DB},request,new Response("<html></html>",{
    headers:{"content-type":"text/html; charset=utf-8"}
  }));
  assert.equal(result,true);
  assert.equal(DB.events.length,1);
  const event=DB.events[0];
  assert.match(event.sql,/directory_analytics_events/);
  assert.equal(event.values[1],"page_view");
  assert.equal(event.values[2],"/website/photopea-001");
  assert.equal(event.values[3],"product");
  assert.equal(event.values[4],"photopea-001");
  assert.equal(event.values[8],"google.com");
  assert.equal(event.values[9],"DE");
  assert.equal(event.values[10],"mobile");
  assert.ok(!event.sql.includes("ip_address"));
  assert.ok(!event.sql.includes("visitor_id"));
});

test("private, API, non-HTML and crawler page views are excluded",async()=>{
  const DB=makeDb();
  const privateRequest=new Request("https://discover.nexaurenstory.com/admin");
  const apiRequest=new Request("https://discover.nexaurenstory.com/api/v2/directory/sites");
  const crawlerRequest=new Request("https://discover.nexaurenstory.com/website/photopea-001",{
    headers:{"user-agent":"Googlebot/2.1 (+http://www.google.com/bot.html)"}
  });
  const html=new Response("<html></html>",{headers:{"content-type":"text/html"}});
  const json=new Response("{}",{headers:{"content-type":"application/json"}});
  assert.equal(await recordDirectoryPageView({DB},privateRequest,html),false);
  assert.equal(await recordDirectoryPageView({DB},apiRequest,json),false);
  assert.equal(await recordDirectoryPageView({DB},crawlerRequest,html),false);
  assert.equal(DB.events.length,0);
});

test("zero-result catalogue searches are recorded with a zero result count",async()=>{
  const DB=makeDb();
  const request=new Request("https://discover.nexaurenstory.com/api/v2/directory/sites?q=free%20audio%20editor",{
    headers:{
      "user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      "referer":"https://discover.nexaurenstory.com/"
    }
  });
  const result=await recordDirectorySearch({DB},request,"free audio editor",0,"tools-software");
  assert.equal(result,true);
  const event=DB.events[0];
  assert.equal(event.values[1],"search");
  assert.equal(event.values[5],"free audio editor");
  assert.equal(event.values[6],"tools-software");
  assert.equal(event.values[7],0);
  assert.equal(event.values[10],"desktop");
});

test("daily report includes aggregate pages, products, zero-result searches and delivery status",()=>{
  const email=buildDirectoryAdminEmail("daily_digest",{
    page_views_24h:100,product_page_views_24h:35,searches_24h:14,zero_result_searches_24h:4,
    top_pages:[{page_path:"/category/tools-software",views:20}],
    top_products:[{website_name:"PDF24 Tools",views:15}],
    top_searches:[{query_text:"audio editor",searches:4,zero_results:3}],
    zero_result_searches:[{query_text:"offline pdf editor",searches:2}],
    top_categories:[{category_name:"Tools & Software",views:20}],
    top_referrers:[{referrer_host:"google.com",visits:22}],
    top_countries:[{country_code:"MZ",visits:18}],
    top_devices:[{device_type:"mobile",visits:60}],
    resend_configured:true,email_queue_failed:1,latest_email_error:"resend_failed:403:domain_not_verified"
  });
  assert.match(email.subject,/Relatório diário/);
  assert.match(email.text,/Visitas às páginas públicas: 100/);
  assert.ok(email.text.includes("Páginas mais visitadas: 1. /category/tools-software — 20 visualizações"));
  assert.ok(email.text.includes("Produtos mais vistos: 1. PDF24 Tools — 15 visualizações"));
  assert.match(email.text,/Pesquisas sem resultados: 4/);
  assert.match(email.text,/offline pdf editor — 2 pesquisas/);
  assert.match(email.text,/google.com — 22 visitas/);
  assert.match(email.text,/MZ — 18 visitas/);
  assert.match(email.text,/mobile — 60 visitas/);
  assert.match(email.text,/domain_not_verified/);
});

test("daily digest is queued even when the previous 24 hours have no traffic or submissions",async()=>{
  const statements=[];
  const DB={
    prepare(sql){
      let values=[];
      return {
        bind(...args){values=args;return this;},
        async first(){
          if(sql.includes("date('now')"))return {today:"2026-12-29"};
          return {total:0};
        },
        async all(){
          if(sql.includes("SELECT * FROM directory_admin_notifications"))return {results:[]};
          return {results:[]};
        },
        async run(){statements.push({sql,values});return {meta:{changes:1}};}
      };
    }
  };
  const result=await queueDirectoryDailyDigest({
    DB,
    DIRECTORY_ADMIN_EMAIL:"nexaurenstore@gmail.com",
    RESEND_API_KEY:"test-key"
  });
  assert.equal(result.queued,true);
  assert.ok(statements.some(item=>item.sql.includes("INSERT OR IGNORE INTO directory_admin_notifications")));
});
