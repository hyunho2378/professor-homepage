(() => {
  const SCHOOL='https://smartlead.hallym.ac.kr';
  const HOME='https://seojoohee-homepage.onrender.com';
  if(location.origin!==SCHOOL)document.documentElement.setAttribute('data-smartlead-archive-ready','true');
  // 스마트리드의 외부 링크가 이 실행 주소로 이동한 경우에도 별도 단추 없이 시작한다.
  if(location.origin===HOME&&location.pathname==='/admin'&&new URLSearchParams(location.search).get('archive')==='start'){
    chrome.runtime.sendMessage({type:'OPEN',auto:true}).catch(()=>{});
  }
  // 학교의 외부 링크나 홈페이지 관리자 단추를 사람이 직접 누른 경우에만 실행한다.
  document.addEventListener('click',e=>{
    if(!e.isTrusted)return;
    let launch=false;
    if(location.origin===SCHOOL){
      const a=e.target.closest('a[href]');if(!a)return;
      let u;try{u=new URL(a.href);}catch{return;}
      launch=u.origin===HOME&&u.pathname==='/admin'&&u.searchParams.get('archive')==='start';
    }else{
      launch=location.pathname.startsWith('/admin')&&!!e.target.closest('[data-smartlead-archive-start]');
    }
    if(!launch)return;
    e.preventDefault();e.stopPropagation();
    chrome.runtime.sendMessage({type:'OPEN',auto:true}).catch(()=>{
      if(location.origin===SCHOOL)location.href=HOME+'/admin?archive=start';
    });
  },true);
})();
