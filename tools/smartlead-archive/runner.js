import { applyTokens } from './tokens.js';
applyTokens();
const $=id=>document.getElementById(id);
const phase={idle:'대기',running:'자료 받는 중',paused:'중지됨',auth:'스마트리드 로그인 또는 본인인증 필요',done:'다운로드 완료',partial:'수집 종료: 실패 항목과 보관된 링크 확인'};
async function send(type,extra={}){const r=await chrome.runtime.sendMessage({type,...extra});if(!r?.ok)throw new Error(r?.error||'프로그램을 다시 열어 주세요.');return r.data;}
function render(j){
  $('status').textContent=phase[j.phase]||j.phase;$('current').textContent=j.current||'';
  $('start').disabled=j.phase==='running';$('start').hidden=['paused','auth'].includes(j.phase);
  $('stop').hidden=j.phase!=='running';$('resume').hidden=!['paused','auth','partial'].includes(j.phase);
  $('login').hidden=j.phase!=='auth';$('folder').hidden=!j.counts?.downloaded;
  $('counts').hidden=!j.counts;for(const k of ['courses','downloaded','waiting','failed'])$(k).textContent=j.counts?.[k]||0;
  $('results').replaceChildren();for(const x of [...(j.errors||[]),...(j.notices||[])]){const li=document.createElement('li');li.textContent=`${x.title}: ${x.error||x.reason}`;$('results').append(li);}
  $('issues').hidden=!$('results').children.length;
}
for(const [id,type] of [['start','START'],['resume','RESUME'],['stop','STOP'],['login','LOGIN'],['folder','FOLDER']])$(id).addEventListener('click',async()=>{try{$('error').textContent='';$(id).disabled=true;const j=await send(type);if(j?.phase)render(j);}catch(e){$('error').textContent=e.message;}finally{$(id).disabled=false;}});
async function refresh(){try{render(await send('STATUS'));}catch(e){$('error').textContent=e.message;}}
if(new URLSearchParams(location.search).get('start')==='1'){history.replaceState(null,'',location.pathname);try{render(await send('START'));}catch(e){$('error').textContent=e.message;}}
await refresh();setInterval(refresh,1500);
