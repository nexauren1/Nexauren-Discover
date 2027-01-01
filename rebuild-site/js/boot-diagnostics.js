/* Temporary first-party startup diagnostics. No user content or account data is collected. */
(()=>{
  let sent=0;
  const send=(kind,detail={})=>{
    if(sent>=3)return;
    sent++;
    const payload={
      kind,
      message:String(detail.message||"").slice(0,240),
      source:String(detail.source||"").slice(0,180),
      line:Number(detail.line||0)||0
    };
    try{
      fetch("/api/client-diagnostics",{
        method:"POST",
        headers:{"content-type":"application/json"},
        body:JSON.stringify(payload),
        credentials:"same-origin",
        cache:"no-store",
        keepalive:true
      }).catch(()=>{});
    }catch{}
  };
  window.addEventListener("error",event=>{
    send("window-error",{
      message:event.message||event.error?.message||"Script error",
      source:event.filename||"",
      line:event.lineno||0
    });
  },true);
  window.addEventListener("unhandledrejection",event=>{
    send("unhandled-rejection",{message:event.reason?.message||String(event.reason||"Unhandled rejection")});
  });
  window.setTimeout(()=>{
    if(document.querySelector("#app .boot-screen")){
      send("boot-timeout",{message:"App still shows the startup screen after 8 seconds."});
    }
  },8000);
})();
