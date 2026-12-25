function isSafePublicHttpsUrl(value){
  try{
    const url=new URL(value),host=url.hostname.toLowerCase();
    return url.protocol==="https:"&&!url.username&&!url.password&&host!=="localhost"&&!host.endsWith(".localhost")&&!host.endsWith(".local")&&!host.endsWith(".internal")&&!host.includes(":")&&!/^\\d{1,3}(?:\\.\\d{1,3}){3}$/.test(host);
  }catch{return false;}
}

export async function captureAndStoreWebsiteScreenshot(browser,env,websiteUrl,fileBase="website"){
  if(!browser||typeof browser.quickAction!=="function"||!env?.IMAGEKIT_PRIVATE_KEY)return null;
  try{
    const pageUrl=new URL(websiteUrl);
    if(!isSafePublicHttpsUrl(pageUrl.toString()))return null;
    const screenshot=await browser.quickAction("screenshot",{url:pageUrl.toString()});
    if(!screenshot?.ok)return null;
    const contentType=(screenshot.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    if(!["image/png","image/jpeg","image/webp"].includes(contentType))return null;
    const bytes=await screenshot.arrayBuffer();
    if(!bytes.byteLength||bytes.byteLength>8*1024*1024)return null;
    const extension=contentType==="image/jpeg"?"jpg":contentType==="image/webp"?"webp":"png";
    const safeName=String(fileBase||"website").toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,70)||"website";
    const form=new FormData();
    form.append("file",new Blob([bytes],{type:contentType}),safeName+"-"+Date.now()+"."+extension);
    form.append("fileName",safeName+"-"+Date.now()+"."+extension);
    form.append("folder","/nexauren-discover/previews");
    form.append("useUniqueFileName","true");
    const authorization="Basic "+btoa(env.IMAGEKIT_PRIVATE_KEY+":");
    const response=await fetch("https://upload.imagekit.io/api/v1/files/upload",{
      method:"POST",
      headers:{authorization},
      body:form
    });
    if(!response.ok)return null;
    const uploaded=await response.json().catch(()=>null);
    const imageUrl=typeof uploaded?.url==="string"?uploaded.url:"";
    if(!imageUrl.startsWith("https://")||!imageUrl.includes("ik.imagekit.io/"))return null;
    return imageUrl;
  }catch{return null;}
}
