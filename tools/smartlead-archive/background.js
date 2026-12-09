import './parser.js';
const P=globalThis.SmartleadParse;
const RUNNER=chrome.runtime.getURL('runner.html');
let busy=false,starting=false;
const openDB=()=>new Promise((ok,no)=>{const r=indexedDB.open('smartlead-archive',1);r.onupgradeneeded=()=>r.result.createObjectStore('jobs');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
async function db(mode,fn){const d=await openDB();try{return await new Promise((ok,no)=>{const t=d.transaction('jobs',mode);const r=fn(t.objectStore('jobs'));t.oncomplete=()=>ok(r?.result);t.onerror=()=>no(t.error);});}finally{d.close();}}
const get=()=>db('readonly',s=>s.get('current'));
const put=j=>db('readwrite',s=>s.put(j,'current'));
const iso=()=>new Date().toISOString();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function cleanURL(s){try{const u=new URL(s);for(const k of ['sesskey','token','wstoken','key','password'])u.searchParams.delete(k);return u.href;}catch{return '';}}
function root(j){return `스마트리드_${j.id}`;}
function summary(j){if(!j)return {phase:'idle'};const t=j.tasks;return {id:j.id,phase:j.phase,startedAt:j.startedAt,folder:root(j),current:j.current||'',gateUrl:j.gateUrl||'',counts:{courses:j.courses.filter(c=>c.teacher).length,downloaded:t.filter(t=>t.status==='done'&&t.kind==='download').length,failed:t.filter(t=>t.status==='failed').length,waiting:t.filter(t=>['queued','downloading','starting'].includes(t.status)).length,skipped:j.notices.length},errors:t.filter(t=>t.status==='failed').map(t=>({title:t.title,error:t.error})),notices:j.notices};}
function add(j,t){const key=`${t.kind}:${t.url||t.path}`;if(!j.tasks.some(x=>x.key===key))j.tasks.push({...t,key,status:'queued',attempts:0});}
function note(j,title,reason,url=''){if(!j.notices.some(n=>n.url===url&&n.reason===reason&&n.title===title))j.notices.push({title,reason,url:cleanURL(url)});}
function addText(j,path,content){add(j,{kind:'download',path,title:path.split('/').pop(),text:content,mime:'text/plain;charset=utf-8'});}
function coursePath(c){return `강좌/${P.safe(c.title)}_${c.id}`;}
async function collectorTab(j){
  let tab=j.tabId?await chrome.tabs.get(j.tabId).catch(()=>null):null;
  if(!tab?.url?.startsWith(P.ORIGIN)){const tabs=await chrome.tabs.query({url:`${P.ORIGIN}/*`});tab=tabs.find(t=>!t.url.includes('/login'))||tabs[0];}
  if(!tab){tab=await chrome.tabs.create({url:`${P.ORIGIN}/dashboard.php`,active:false});await delay(1500);}
  j.tabId=tab.id;
  await chrome.scripting.executeScript({target:{tabId:tab.id},files:['parser.js','collector.js']});
  return tab.id;
}
async function read(j,t){
  if(!P.readable(t.url))throw new Error('허용되지 않은 조회 주소입니다.');
  const tabId=await collectorTab(j);const r=await chrome.tabs.sendMessage(tabId,{type:'READ',url:t.url,kind:t.kind,module:t.module});
  if(!r?.ok)throw new Error(r?.error||'학교 화면을 읽지 못했습니다.');
  if(r.data.gate){
    if(r.data.gate==='denied')throw new Error('이 자료를 열 권한이 없습니다.');
    j.phase='auth';j.gateUrl=r.data.url;j.current=r.data.gate==='login'?'스마트리드 로그인':'학교 본인인증';await put(j);
    await chrome.tabs.update(tabId,{url:r.data.url,active:true});return null;
  }
  return r.data;
}
async function scan(j,t){
  await delay(250);const d=await read(j,t);if(!d)return false;
  if(d.binary){add(j,{kind:'download',url:d.url,path:`${t.base}/파일_${t.moduleId}/${P.safe(decodeURIComponent(new URL(d.url).pathname.split('/').pop()))}`,title:t.title,courseId:t.courseId});return true;}
  if(t.kind==='courses'){
    for(const c of d.courses)add(j,{kind:'course',url:c.url,title:c.title,courseId:c.id});
    // 페이지에 실제 있는 페이지 넘김 링크를 따라가므로 목록이 잘려도 완료로 오인하지 않는다.
    for(const u of d.pages||[])add(j,{kind:'courses',url:u,title:'강좌 목록'});
    return true;
  }
  if(t.kind==='course'){
    const c={id:t.courseId,title:d.title,teacher:d.teacher,url:cleanURL(t.url)};j.courses=j.courses.filter(x=>x.id!==c.id);j.courses.push(c);
    if(!d.teacher){note(j,c.title,'담당 교수 권한 없음',t.url);return true;}
    const base=coursePath(c);addText(j,`${base}/강좌안내.txt`,d.text);
    for(const a of d.activities){
      if(['assign','ubfile','resource','folder','page','url','book','ubboard'].includes(a.type))add(j,{kind:'activity',url:a.url,title:a.title||`${a.type}_${a.id}`,module:a.type,moduleId:a.id,courseId:c.id,base});
      else note(j,a.title||a.type,'원본 링크 보관',a.url);
    }
    return true;
  }
  const dir=`${t.base}/${t.module==='assign'?'과제':t.module==='ubboard'?'게시판':'강의자료'}/${P.safe(t.title)}_${t.moduleId}`;
  const sourceId=[...t.url].reduce((h,c)=>(Math.imul(31,h)+c.charCodeAt(0))>>>0,0).toString(16);
  addText(j,`${dir}/본문_${sourceId}.txt`,d.text);
  if(t.module==='assign'){
    if(d.bulk)add(j,{kind:'download',url:d.bulk.url,path:`${dir}/전체제출물.zip`,title:t.title,courseId:t.courseId,expectZip:true});
    else if(d.grading&&!t.grading)add(j,{...t,kind:'activity',url:d.grading,grading:true});
    else note(j,t.title,'전체 제출물 다운로드 메뉴 없음',t.url);
  }
  let fi=0;for(const f of d.files){if(new URL(f.url).searchParams.get('action')==='downloadall')continue;
    const u=new URL(f.url);const raw=decodeURIComponent(u.pathname.split('/').pop());const name=/\.[a-z0-9]{1,8}$/i.test(raw)&&!raw.endsWith('.php')?raw:(f.title||'파일');
    add(j,{kind:'download',url:f.url,path:`${dir}/첨부_${sourceId}_${++fi}/${P.safe(name,140)}`,title:f.title||t.title,courseId:t.courseId});
  }
  for(const f of d.follow)add(j,{...t,url:f.url,chapter:true});
  for(const l of d.external)note(j,l.title||t.title,'외부 링크 보관',l.url);
  if(['ubfile','resource','folder'].includes(t.module)&&!d.files.length&&!d.binary)note(j,t.title,'첨부파일 주소 없음',t.url);
  return true;
}
async function waitDownload(id,j){
  for(;;){
    const [d]=await chrome.downloads.search({id});if(!d)throw new Error('다운로드 기록을 찾지 못했습니다.');
    if(d.state==='complete'){
      if((d.mime||'').includes('text/html')){await chrome.downloads.removeFile(id).catch(()=>{});throw new Error('파일 대신 학교 안내 화면이 내려와 중단했습니다. 로그인과 권한을 확인해 주세요.');}
      return {filename:d.filename,bytes:d.fileSize,mime:d.mime};
    }
    if(d.state==='interrupted')throw new Error(`다운로드 중단: ${d.error||'브라우저에서 취소됨'}`);
    const current=await get();if(current?.phase!=='running'){await chrome.downloads.cancel(id).catch(()=>{});throw new Error('사용자가 중지했습니다.');}
    await delay(1000);
  }
}
async function download(j,t){
  if(t.url&&!P.downloadable(t.url))throw new Error('허용되지 않은 파일 주소입니다.');
  if(t.status==='starting'&&!t.downloadId){
    const ds=await chrome.downloads.search({startedAfter:j.startedAt,limit:1000});
    const existing=ds.find(d=>d.byExtensionId===chrome.runtime.id&&d.url===t.url&&d.filename.endsWith(t.path));if(existing)t.downloadId=existing.id;
  }
  if(!t.downloadId){
    t.status='starting';await put(j);
    const url=t.url||`data:${t.mime||'text/plain;charset=utf-8'},${encodeURIComponent(t.text||'')}`;
    t.downloadId=await chrome.downloads.download({url,filename:`${root(j)}/${t.path}`,conflictAction:t.report?'overwrite':'uniquify',saveAs:false});
    t.status='downloading';await put(j);
  }
  const result=await waitDownload(t.downloadId,j);
  if(t.expectZip&&!/zip|octet-stream|force-download/i.test(result.mime||''))throw new Error('과제 압축파일의 형식을 확인해 주세요.');
  Object.assign(t,result);const stored=result.filename.replace(/\\/g,'/').split(root(j)+'/')[1];if(stored)t.path=stored;t.status='done';delete t.text;return true;
}
function report(j){return {version:1,createdAt:iso(),phase:j.phase,folder:root(j),courses:j.courses,files:j.tasks.filter(t=>t.kind==='download'&&!t.report).map(t=>({courseId:t.courseId,path:t.path,source:cleanURL(t.url),status:t.status,bytes:t.bytes,mime:t.mime,error:t.error})),notices:j.notices,errors:j.tasks.filter(t=>t.status==='failed').map(t=>({title:t.title,source:cleanURL(t.url),error:t.error})),privacy:{public:false,portfolioConsent:false}};}
function reportText(r){
  const lines=['스마트리드 자료 수집 결과','',r.phase==='done'?'결과: 다운로드 완료':'결과: 실패 항목과 원본 링크 확인',`수집 시각: ${r.createdAt}`, '', '담당 강좌'];
  for(const c of r.courses.filter(c=>c.teacher))lines.push(`${c.title} (강좌 번호 ${c.id})`);
  lines.push('', '파일');for(const f of r.files){lines.push(`${f.status==='done'?'저장 완료':'저장 실패'}: ${f.path}`);if(f.source)lines.push(`원본: ${f.source}`);if(f.error)lines.push(f.error);}
  lines.push('', '별도 확인');for(const n of r.notices){lines.push(`${n.title}: ${n.reason}`);if(n.url)lines.push(n.url);}
  lines.push('', '학교 원본과 성적은 변경하지 않았습니다.', '홈페이지에는 업로드하거나 공개하지 않았습니다.');return lines.join('\n');
}
async function run(){
  if(busy)return;busy=true;const heartbeat=setInterval(()=>chrome.runtime.getPlatformInfo().catch(()=>{}),20000);
  try{
    for(;;){let j=await get();if(!j||j.phase!=='running')return;
      let t=j.tasks.find(t=>t.kind!=='download'&&t.status==='queued')||j.tasks.find(t=>t.kind==='download'&&['queued','downloading','starting'].includes(t.status));
      if(!t){
        const finalPhase=j.tasks.some(t=>t.status==='failed')||j.notices.some(n=>n.reason!=='담당 교수 권한 없음')?'partial':'done';
        if(!j.tasks.some(t=>t.report)){const r={...report(j),phase:finalPhase};const content=JSON.stringify(r,null,2);add(j,{kind:'download',path:'수집결과.json',title:'수집 결과 저장',report:true,text:content,mime:'application/json;charset=utf-8'});add(j,{kind:'download',path:'받은 자료 목록.txt',title:'받은 자료 목록 저장',report:true,text:reportText(r),mime:'text/plain;charset=utf-8'});await put(j);continue;}
        j.phase=finalPhase;j.current='';j.finishedAt=iso();await put(j);return;
      }
      j.current=t.title;await put(j);
      try{
        const ok=t.kind==='download'?await download(j,t):await scan(j,t);
        if(!ok)return;
        t.status='done';t.error='';
      }catch(e){
        const current=await get();if(current.phase!=='running'){t.status='queued';delete t.downloadId;j.phase=current.phase;await put(j);return;}
        t.attempts++;t.error=e.message;delete t.downloadId;
        if(t.attempts>=3||/권한|허용되지|파일 대신|형식/.test(e.message)){t.status='failed';}
        else {t.status='queued';await delay(t.attempts*1500);}
      }
      const latest=await get();if(latest.phase!=='running')j.phase=latest.phase;await put(j);
    }
  }finally{clearInterval(heartbeat);busy=false;}
}
async function start(courseUrl){
  if(starting||busy)throw new Error('진행 중인 작업을 마친 뒤 다시 눌러 주세요.');starting=true;try{
  const old=await get();if(old?.phase==='running')return summary(old);
  const startedAt=iso();const j={id:startedAt.replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z'),startedAt,phase:'running',tasks:[],courses:[],notices:[]};
  if(courseUrl){if(!P.readable(courseUrl)||new URL(courseUrl).pathname!=='/course/view.php')throw new Error('강좌 주소를 확인해 주세요.');add(j,{kind:'course',url:courseUrl,courseId:new URL(courseUrl).searchParams.get('id'),title:'현재 강좌'});}
  else{add(j,{kind:'courses',url:`${P.ORIGIN}/dashboard.php`,title:'이번 학기 강좌'});add(j,{kind:'courses',url:`${P.ORIGIN}/local/ubion/user/index.php?year=all&semester=all`,title:'과거 강좌'});}
  await put(j);void run();return summary(j);
  }finally{starting=false;}
}
async function open(auto=false){const tabs=await chrome.tabs.query({});const t=tabs.filter(t=>t.url?.startsWith(RUNNER));if(t[0]){await chrome.tabs.update(t[0].id,{active:true});if(auto)await start();}else await chrome.tabs.create({url:RUNNER+(auto?'?start=1':'')});}
chrome.action.onClicked.addListener(()=>void open());
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(sender.url&&!sender.url.startsWith(chrome.runtime.getURL(''))){const u=new URL(sender.url);const homepage=['https://seojoohee-homepage.onrender.com','http://localhost:5320'].includes(u.origin)&&/^\/admin(?:\/|$)/.test(u.pathname);const school=u.origin===P.ORIGIN;if(m.type==='OPEN'&&(homepage||school)){open(!!m.auto).then(()=>reply({ok:true}));return true;}return;}
  (async()=>{
    if(m.type==='STATUS')return summary(await get());
    if(m.type==='START')return start(m.courseUrl);
    if(m.type==='STOP'){const j=await get();if(j){j.phase='paused';await put(j);}return summary(j);}
    if(m.type==='RESUME'){if(busy)throw new Error('중지 처리 중입니다. 잠시 뒤 다시 눌러 주세요.');const j=await get();if(!j)throw new Error('이어받을 기록이 없습니다.');j.phase='running';j.gateUrl='';j.tasks=j.tasks.filter(t=>!t.report);for(const t of j.tasks)if(t.status==='failed'){t.status='queued';t.attempts=0;delete t.downloadId;}await put(j);void run();return summary(j);}
    if(m.type==='FOLDER'){const j=await get();const t=j?.tasks.find(t=>t.downloadId&&t.status==='done');if(t)await chrome.downloads.show(t.downloadId);return {};}
    if(m.type==='LOGIN'){const j=await get();await chrome.tabs.create({url:j?.gateUrl||`${P.ORIGIN}/login.php`});return {};}
    if(m.type==='OPEN'){await open(!!m.auto);return {};}
    throw new Error('지원하지 않는 요청입니다.');
  })().then(data=>reply({ok:true,data}),e=>reply({ok:false,error:e.message}));return true;
});
// 서버가 제공한 원본 파일명을 폴더 안에 유지한다.
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  if(item.byExtensionId!==chrome.runtime.id){suggest();return;}
  (async()=>{const j=await get();const t=j?.tasks.find(t=>t.url===item.url&&['starting','downloading'].includes(t.status));if(!t||t.expectZip)return suggest();const name=P.safe(item.filename.replace(/\\/g,'/').split('/').pop(),140);const prefix=t.path.slice(0,t.path.lastIndexOf('/')+1);suggest({filename:root(j)+'/'+prefix+name,conflictAction:'uniquify'});})().catch(()=>suggest());return true;
});
chrome.alarms.create('resume',{periodInMinutes:0.5});
chrome.alarms.onAlarm.addListener(()=>void run());
