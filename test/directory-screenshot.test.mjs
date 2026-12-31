import test from "node:test";
import assert from "node:assert/strict";
import { captureAndStoreWebsiteScreenshot } from "../worker/directory/screenshot.js";

test("captures a public website screenshot and stores it in ImageKit",async()=>{
  const originalFetch=globalThis.fetch;
  let uploadRequest;
  globalThis.fetch=async(url,options)=>{
    uploadRequest={url:String(url),options};
    return new Response(JSON.stringify({url:"https://ik.imagekit.io/nexauren/previews/business-studio.png"}),{status:200,headers:{"content-type":"application/json"}});
  };
  try{
    const browser={async quickAction(action,args){
      assert.equal(action,"screenshot");
      assert.equal(args.url,"https://business.example/");
      return new Response(new Uint8Array([137,80,78,71]),{status:200,headers:{"content-type":"image/png"}});
    }};
    const result=await captureAndStoreWebsiteScreenshot(browser,{IMAGEKIT_PRIVATE_KEY:"test-private-key"},"https://business.example/","Business Studio");
    assert.equal(result,"https://ik.imagekit.io/nexauren/previews/business-studio.png");
    assert.equal(uploadRequest.url,"https://upload.imagekit.io/api/v1/files/upload");
    assert.match(uploadRequest.options.headers.authorization,/^Basic /);
    assert.ok(uploadRequest.options.body instanceof FormData);
    assert.equal(uploadRequest.options.body.get("folder"),"/nexauren-discover/previews");
  }finally{globalThis.fetch=originalFetch;}
});

test("does not upload screenshots when Browser Run or ImageKit is unavailable",async()=>{
  assert.equal(await captureAndStoreWebsiteScreenshot(null,{IMAGEKIT_PRIVATE_KEY:"secret"},"https://business.example/"),null);
  assert.equal(await captureAndStoreWebsiteScreenshot({quickAction(){}},{}, "https://business.example/"),null);
});

test("rejects non-image browser output and private or non-HTTPS targets",async()=>{
  const browser={async quickAction(){return new Response("<html></html>",{status:200,headers:{"content-type":"text/html"}});}};
  assert.equal(await captureAndStoreWebsiteScreenshot(browser,{IMAGEKIT_PRIVATE_KEY:"secret"},"https://business.example/"),null);
  assert.equal(await captureAndStoreWebsiteScreenshot(browser,{IMAGEKIT_PRIVATE_KEY:"secret"},"http://business.example/"),null);
});
