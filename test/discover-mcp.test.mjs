import test from "node:test";
import assert from "node:assert/strict";
import { handleDiscoverMcpRequest } from "../worker/directory/mcp.js";

function makeRequest(message,token="test-discover-key",extraHeaders={}) {
  return new Request("https://discover.nexaurenstory.com/mcp",{
    method:"POST",
    headers:{
      authorization:"Bearer "+token,
      "content-type":"application/json",
      "MCP-Protocol-Version":"2025-03-26",
      ...extraHeaders
    },
    body:JSON.stringify(message)
  });
}
function makeEnv() {
  return {
    DISCOVER_MCP_API_KEY:"test-discover-key",
    DIRECTORY_CANONICAL_ORIGIN:"https://discover.nexaurenstory.com",
    DB:{
      prepare(sql) {
        return {
          bind(...values){this.values=values;return this;},
          async first(){return null;},
          async all(){return {results:[]};},
          async run(){return {success:true};}
        };
      },
      async batch(){return [];}
    }
  };
}

test("MCP endpoint rejects requests without the private API key",async()=>{
  const response=await handleDiscoverMcpRequest(makeRequest({jsonrpc:"2.0",id:1,method:"initialize"},"wrong-key"),makeEnv());
  assert.equal(response.status,401);
  assert.equal(response.headers.get("www-authenticate"),"Bearer");
});

test("MCP initialize returns a compatible protocol and server identity",async()=>{
  const response=await handleDiscoverMcpRequest(makeRequest({
    jsonrpc:"2.0",id:1,method:"initialize",
    params:{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"test-client",version:"1.0"}}
  }),makeEnv());
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.jsonrpc,"2.0");
  assert.equal(body.result.serverInfo.name,"nexauren-discover");
  assert.equal(body.result.protocolVersion,"2025-03-26");
  assert.ok(body.result.capabilities.tools);
});

test("MCP tool list exposes search, preview, editorial editing and publication tools",async()=>{
  const response=await handleDiscoverMcpRequest(makeRequest({jsonrpc:"2.0",id:2,method:"tools/list"}),makeEnv());
  const body=await response.json();
  const names=body.result.tools.map(tool=>tool.name);
  for(const name of ["search_websites","search_catalogue","list_submissions","create_listing_preview","edit_listing_preview","publish_listing","decline_listing"])assert.ok(names.includes(name),name);
});

test("MCP catalogue search reads only public listings and returns an empty result safely",async()=>{
  const response=await handleDiscoverMcpRequest(makeRequest({
    jsonrpc:"2.0",id:3,method:"tools/call",
    params:{name:"search_catalogue",arguments:{query:"audio",limit:10}}
  }),makeEnv());
  const body=await response.json();
  assert.equal(body.result.isError,false);
  assert.deepEqual(body.result.structuredContent.items,[]);
  assert.equal(body.result.structuredContent.total,0);
});

test("MCP notifications are acknowledged without producing a JSON-RPC response",async()=>{
  const response=await handleDiscoverMcpRequest(makeRequest({jsonrpc:"2.0",method:"notifications/initialized"}),makeEnv());
  assert.equal(response.status,202);
});

test("MCP endpoint accepts preflight but requires authentication on POST",async()=>{
  const response=await handleDiscoverMcpRequest(new Request("https://discover.nexaurenstory.com/mcp",{method:"OPTIONS"}),makeEnv());
  assert.equal(response.status,204);
  assert.ok((response.headers.get("access-control-allow-methods")||"").includes("POST"));
});
