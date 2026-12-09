(() => {
  if (globalThis.__smartleadCollector) return;
  globalThis.__smartleadCollector=true;
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id!==chrome.runtime.id || msg?.type!=='READ') return;
    (async()=>{
      const P=globalThis.SmartleadParse;
      if (!P.readable(msg.url)) throw new Error('허용되지 않은 조회 주소입니다.');
      const r=await fetch(msg.url,{credentials:'same-origin',signal:AbortSignal.timeout(90000)});
      const mime=r.headers.get('content-type')||'';
      // resource 모듈이 파일로 바로 이동하면 본문을 메모리에 읽지 않는다.
      if (!mime.includes('text/html')) { await r.body?.cancel(); if (!r.ok) throw new Error(`학교 서버 응답 ${r.status}`); if (!P.downloadable(r.url)) throw new Error('파일의 실제 주소를 확인하지 못했습니다.'); return {binary:true,url:r.url,mime}; }
      const html=await r.text(); const doc=new DOMParser().parseFromString(html,'text/html');
      const gate=P.gate(doc,r.url); if(gate) return {gate,url:r.url};
      if(!r.ok) throw new Error(`학교 서버 응답 ${r.status}`);
      if(msg.kind==='courses') return {courses:P.courses(doc,r.url),pages:P.pages(doc,r.url),url:r.url};
      if(msg.kind==='course') return {...P.course(doc,r.url),url:r.url};
      return {...P.activity(doc,r.url,msg.module),url:r.url};
    })().then(data=>reply({ok:true,data}),err=>reply({ok:false,error:err.message}));
    return true;
  });
})();
