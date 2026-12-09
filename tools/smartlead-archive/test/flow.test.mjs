import os from 'node:os';import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs/promises';import path from 'node:path';import http from 'node:http';import {DOMParser} from 'linkedom';import {IDBFactory} from 'fake-indexeddb';import {createHash} from 'node:crypto';
const DIR=new URL('../',import.meta.url);const TMP=process.env.SMARTLEAD_TEST_TMP||path.join(os.tmpdir(),'smartlead-archive-tests');
const SOURCE=Object.fromEntries(await Promise.all(['parser.js','collector.js','background.js'].map(async f=>[f,await fs.readFile(new URL(f,DIR),'utf8')])));
const ORIGIN='https://smartlead.hallym.ac.kr';const html=(s)=>`<!doctype html><html><body>${s}</body></html>`;
const pdf=Buffer.from('%PDF-1.4\nsmartlead-fixture-original-file\n%%EOF');
function zip(name,content){const n=Buffer.from(name),b=Buffer.from(content);let crc=0xffffffff;for(const v of b){crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt32LE(crc,14);local.writeUInt32LE(b.length,18);local.writeUInt32LE(b.length,22);local.writeUInt16LE(n.length,26);const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt32LE(crc,16);central.writeUInt32LE(b.length,20);central.writeUInt32LE(b.length,24);central.writeUInt16LE(n.length,28);const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+n.length,12);end.writeUInt32LE(local.length+n.length+b.length,16);return Buffer.concat([local,n,b,central,n,end]);}
const zipBytes=zip('student-01/work.txt','fixture-submission-content');
async function environment({auth=false,brokenFile=false,external=false,networkFail=false}={}){
  await fs.mkdir(TMP,{recursive:true});const out=await fs.mkdtemp(path.join(TMP,'run-'));const calls=[];let logged=!auth,failures=0;
  const server=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost');calls.push(req.url);
    const send=(s,mime='text/html; charset=utf-8',status=200)=>{res.writeHead(status,{'content-type':mime});res.end(s);};
    if(!logged&&u.pathname!=='/login.php')return send(html('<input type="password">'));
    if(u.pathname==='/dashboard.php')return send(html('<a href="/course/view.php?id=12">수업 A</a><a href="/course/view.php?id=20">학생 강좌</a>'));
    if(u.pathname==='/local/ubion/user/index.php')return send(html('<a href="/course/view.php?id=12">수업 A</a>'));
    if(u.pathname==='/course/view.php'&&u.searchParams.get('id')==='20')return send(html('<h2>학생 강좌</h2><main>수강 중</main>'));
    if(u.pathname==='/course/view.php')return send(html('<h2>수업 A</h2><a href="/backup/backup.php?id=12">백업</a><main><a href="/mod/ubfile/view.php?id=30">강의안</a><a href="/mod/assign/view.php?id=31">기획 과제</a><a href="/mod/page/view.php?id=33">수업 소개</a></main>'));
    if(u.pathname==='/mod/ubfile/view.php')return send(html('<main><a href="/pluginfile.php/1/mod_ubfile/a.pdf">강의안.pdf</a><a href="/pluginfile.php/1/mod_ubfile/a.pdf">중복 링크</a></main>'));
    if(u.pathname.startsWith('/pluginfile.php')){if(brokenFile)return send(html('<input type="password">'));if(networkFail&&failures++===0)return send('temporary','text/plain',503);return send(pdf,'application/pdf');}
    if(u.pathname==='/mod/assign/view.php'){
      if(u.searchParams.get('action')==='downloadall')return send(zipBytes,'application/zip');
      if(u.searchParams.get('action')==='grading')return send(html('<main><select><option value="'+ORIGIN+'/mod/assign/view.php?id=31&amp;action=downloadall">모든 제출물 다운로드</option></select></main>'));
      return send(html('<main>과제 설명<a href="/mod/assign/view.php?id=31&amp;action=grading">모든 제출물 보기</a></main>'));
    }
    if(u.pathname==='/mod/page/view.php')return send(html('<main>수업 소개 본문'+(external?'<a href="https://drive.google.com/file/d/test/view">드라이브 작품</a>':'')+'</main>'));
    return send('unknown','text/plain',404);
  });await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const port=server.address().port;
  async function fakeFetch(raw,init){const u=new URL(raw);if(u.origin!==ORIGIN)throw new Error('unexpected host '+raw);const r=await fetch(`http://127.0.0.1:${port}${u.pathname}${u.search}`,init);Object.defineProperty(r,'url',{value:u.href});return r;}
  const messages=[];const downloads=[];const db=new IDBFactory();let listeners=[];let tab={id:1,url:ORIGIN+'/dashboard.php'};let contentListener;let injectCount=0;
  const common={URL,URLSearchParams,AbortSignal,console,TextEncoder,TextDecoder,DOMParser,setTimeout,clearTimeout,setInterval,clearInterval};
  const chrome={runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,getPlatformInfo:async()=>({os:'test'}),onMessage:{addListener:f=>listeners.push(f)}},alarms:{create:async()=>{},onAlarm:{addListener:()=>{}}},action:{onClicked:{addListener:()=>{}}},tabs:{get:async()=>tab,query:async()=>[tab],create:async o=>(tab={...tab,...o}),update:async(id,o)=>(tab={...tab,...o}),sendMessage:async(id,msg)=>new Promise(ok=>contentListener(msg,{id:'fixture'},ok))},scripting:{executeScript:async()=>{injectCount++;if(contentListener)return;const cc=vm.createContext({...common,fetch:fakeFetch,chrome:{runtime:{id:'fixture',onMessage:{addListener:f=>contentListener=f}}}});vm.runInContext(SOURCE['parser.js'],cc);vm.runInContext(SOURCE['collector.js'],cc);}},downloads:{
    onDeterminingFilename:{addListener:()=>{}},download:async o=>{
      const id=downloads.length+1;const r=o.url.startsWith('data:')?await fetch(o.url):await fakeFetch(o.url);const bytes=Buffer.from(await r.arrayBuffer());const filename=path.join(out,o.filename);await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,bytes);downloads.push({id,url:o.url,filename,mime:r.headers.get('content-type'),fileSize:bytes.length,state:r.ok?'complete':'interrupted',error:r.ok?undefined:'SERVER_FAILED',byExtensionId:'fixture',options:o});return id;
    },search:async q=>q.id?downloads.filter(d=>d.id===q.id):downloads,
    removeFile:async id=>{const d=downloads.find(d=>d.id===id);await fs.rm(d.filename);},cancel:async()=>{},show:async()=>{}
  }};
  function boot(){listeners=[];const c=vm.createContext({...common,indexedDB:db,chrome});vm.runInContext(SOURCE['parser.js'],c);vm.runInContext(SOURCE['background.js'].replace("import './parser.js';",''),c);}
  boot();
  async function send(type,extra={},sender={id:'fixture',url:'chrome-extension://fixture/runner.html'}){const l=listeners[0];return new Promise((ok,no)=>{const timer=setTimeout(()=>no(new Error('no response '+type)),5000);const result=l({type,...extra},sender,r=>{clearTimeout(timer);messages.push({type,response:r});ok(r);});if(result!==true){clearTimeout(timer);ok(undefined);}});}
  async function state(){const r=await send('STATUS');assert.equal(r.ok,true);return r.data;}
  async function finished(){for(let n=0;n<300;n++){const s=await state();if(['done','partial','auth','paused'].includes(s.phase))return s;await new Promise(r=>setTimeout(r,50));}throw new Error('job timeout');}
  return {send,state,finished,downloads,calls,out,boot,login:()=>logged=true,close:()=>new Promise(ok=>server.close(ok)),injects:()=>injectCount};
}
test('전체 강좌에서 담당 강좌만 수집하고 파일 원본과 과제 ZIP, 결과 파일 저장',{timeout:30000},async()=>{
  const e=await environment({networkFail:true});try{
    assert.equal((await e.send('START')).ok,true);const result=await e.finished();assert.equal(result.phase,'done');assert.equal(result.counts.courses,1);assert.equal(result.counts.failed,0);
    const p=e.downloads.find(x=>x.filename.endsWith('a.pdf'));const z=e.downloads.find(x=>x.filename.endsWith('전체제출물.zip'));assert.ok(p);assert.ok(z);
    assert.equal(createHash('sha256').update(await fs.readFile(p.filename)).digest('hex'),createHash('sha256').update(pdf).digest('hex'));assert.deepEqual(await fs.readFile(z.filename),zipBytes);
    assert.equal(e.downloads.filter(x=>x.filename.endsWith('a.pdf')&&x.state==='complete').length,1);
    const report=JSON.parse(await fs.readFile(e.downloads.find(x=>x.filename.endsWith('수집결과.json')).filename,'utf8'));assert.equal(report.privacy.public,false);assert.equal(report.phase,'done');assert.equal(report.errors.length,0);
    assert.ok(e.calls.every(p=>!p.includes('edit=')&&!p.includes('action=submit')));assert.equal(e.calls.filter(p=>p.includes('downloadall')).length,1);
  }finally{await e.close();}
});
test('로그인 화면이면 완료로 세지 않고 로그인 후 이어받음',{timeout:30000},async()=>{
  const e=await environment({auth:true});try{await e.send('START');assert.equal((await e.finished()).phase,'auth');assert.equal(e.downloads.length,0);e.login();await new Promise(r=>setTimeout(r,30));assert.equal((await e.send('RESUME')).ok,true);assert.equal((await e.finished()).phase,'done');}finally{await e.close();}
});
test('파일 대신 HTML이면 파일 삭제 후 실패로 보고하고 다른 과제는 계속 받음',{timeout:30000},async()=>{
  const e=await environment({brokenFile:true});try{await e.send('START');const r=await e.finished();assert.equal(r.phase,'partial');assert.equal(r.counts.failed,1);assert.match(r.errors[0].error,/파일 대신/);const bad=e.downloads.find(x=>x.filename.endsWith('a.pdf'));await assert.rejects(()=>fs.stat(bad.filename));assert.ok(e.downloads.some(x=>x.filename.endsWith('전체제출물.zip')));}finally{await e.close();}
});
test('외부 드라이브는 접근하지 않고 링크만 결과에 보관',{timeout:30000},async()=>{
  const e=await environment({external:true});try{await e.send('START');const r=await e.finished();assert.equal(r.phase,'partial');assert.equal(r.notices.find(n=>n.reason==='외부 링크 보관').url,'https://drive.google.com/file/d/test/view');}finally{await e.close();}
});
test('허용되지 않은 강좌 주소와 홈페이지 외부 실행 거절',{timeout:10000},async()=>{
  const e=await environment();try{const r=await e.send('START',{courseUrl:'https://evil.example/course/view.php?id=12'});assert.equal(r.ok,false);assert.equal(await e.send('OPEN',{auto:true},{id:'fixture',url:'https://evil.example/admin'}),undefined);assert.equal(e.downloads.length,0);}finally{await e.close();}
});

test('중지 후 재실행하면 완료 파일을 다시 받지 않음',{timeout:30000},async()=>{
  const e=await environment();try{await e.send('START');await e.send('STOP');await new Promise(r=>setTimeout(r,400));assert.equal((await e.state()).phase,'paused');assert.equal((await e.send('RESUME')).ok,true);assert.equal((await e.finished()).phase,'done');const count=e.downloads.length;e.boot();assert.equal((await e.state()).phase,'done');assert.equal(e.downloads.length,count);}finally{await e.close();}
});
