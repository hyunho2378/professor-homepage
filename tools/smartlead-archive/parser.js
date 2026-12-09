(() => {
  const ORIGIN = 'https://smartlead.hallym.ac.kr';
  const unique = (xs, key = x => x.url) => [...new Map(xs.map(x => [key(x), x])).values()];
  const text = el => (el?.textContent || '').replace(/\s+/g, ' ').trim();
  const safe = (s, max = 90) => {
    let v=String(s||'이름 없음').normalize('NFC').replace(/[\x00-\x1f<>:"/\\|?*]/g,'_').replace(/\.{2,}/g,'_').replace(/[. ]+$/g,'').replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i,'_$1$2').slice(0,max)||'이름 없음';
    const encoder=new TextEncoder();while(encoder.encode(v).length>180)v=[...v].slice(0,-1).join('');return v;
  };
  function url(raw, base = ORIGIN) { try { const u = new URL(raw, base); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } }
  function readable(raw) {
    const u = url(raw);
    if (!u || u.origin !== ORIGIN) return false;
    if (/^\/(dashboard\.php|local\/ubion\/user\/index\.php|course\/view\.php)$/.test(u.pathname)) return [...u.searchParams.keys()].every(k => ['id','section','year','semester','page','perpage'].includes(k));
    if(/^\/mod\/ubboard\/(view|article)\.php$/.test(u.pathname))return [...u.searchParams.keys()].every(k=>['id','bwid','page','perpage','listno'].includes(k));
    if (!/^\/mod\/(assign|resource|ubfile|folder|page|url|book)\/(view|index)\.php$/.test(u.pathname)) return false;
    return [...u.searchParams.keys()].every(k => ['id','action','page','perpage','section','chapterid'].includes(k)) && (!u.searchParams.has('action') || u.searchParams.get('action') === 'grading');
  }
  function downloadable(raw) {
    const u = url(raw);
    if (!u || u.origin !== ORIGIN) return false;
    if (/^\/pluginfile\.php\//.test(u.pathname)) return true;
    if (u.pathname === '/mod/assign/view.php') return /^\d+$/.test(u.searchParams.get('id')) && u.searchParams.get('action') === 'downloadall' && [...u.searchParams.keys()].every(k=>['id','action','sesskey'].includes(k));
    return /^\/mod\/(folder\/download_folder|ubfile\/download)\.php$/.test(u.pathname) && [...u.searchParams.keys()].every(k=>['id','fid','file','sesskey','forcedownload'].includes(k));
  }
  function links(doc, base) {
    return [...doc.querySelectorAll('a[href]')].map(a=>({url:url(a.getAttribute('href'), base)?.href, title:text(a), el:a})).filter(x=>x.url);
  }
  function gate(doc, finalUrl) {
    const u = url(finalUrl);
    if (u?.pathname.startsWith('/local/ruauth')) return 'auth';
    if (u?.pathname.startsWith('/login') || doc.querySelector('input[type="password"]')) return 'login';
    if (doc.querySelector('.errorcode, .errorbox, .alert-danger') && /권한|permission|로그인|access denied/i.test(text(doc.body))) return 'denied';
    return null;
  }
  function courses(doc, base) {
    return unique(links(doc,base).filter(x=>new URL(x.url).origin===ORIGIN && new URL(x.url).pathname==='/course/view.php' && /^\d+$/.test(new URL(x.url).searchParams.get('id'))).map(x=>({id:new URL(x.url).searchParams.get('id'),title:x.title,url:x.url})),x=>x.id);
  }
  function course(doc, base) {
    const main = doc.querySelector('[role="main"], main, #region-main') || doc.body;
    const ls=links(doc,base); const title=text(doc.querySelector('h2')) || doc.title;
    const teacher=ls.some(x=>{const u=new URL(x.url);return u.origin===ORIGIN && (u.pathname==='/backup/backup.php' || u.pathname==='/course/modedit.php' || (u.pathname==='/course/view.php'&&u.searchParams.has('edit')));}) || !!doc.querySelector('button[name="edit"],input[name="edit"]');
    const activities=unique(links(main,base).filter(x=>new URL(x.url).origin===ORIGIN && /^\/mod\/[^/]+\/view\.php$/.test(new URL(x.url).pathname)).map(x=>({id:new URL(x.url).searchParams.get('id'),type:new URL(x.url).pathname.split('/')[2],title:x.title,url:x.url})));
    return {title,teacher,activities,text:text(main)};
  }
  function activity(doc, base, type) {
    const main=doc.querySelector('[role="main"], main, #region-main')||doc.body;
    const ls=links(main,base); const all=links(doc,base);
    for(const form of doc.querySelectorAll('form[action]')){if((form.getAttribute('method')||'get').toLowerCase()!=='get')continue;const u=url(form.getAttribute('action'),base);if(!u)continue;for(const el of form.querySelectorAll('input[name]'))u.searchParams.set(el.getAttribute('name'),el.getAttribute('value')||'');if(downloadable(u.href)){const item={url:u.href,title:text(form)};ls.push(item);all.push(item);}}
    const files=unique(ls.filter(x=>downloadable(x.url)).map(x=>({url:x.url,title:x.title||decodeURIComponent(new URL(x.url).pathname.split('/').pop())})));
    // 원본 화면에 실제로 표시된 다운로드 메뉴만 사용한다. 권한을 추측해 주소를 만들지 않는다.
    const options=[...doc.querySelectorAll('select option[value]')].map(o=>({url:url(o.getAttribute('value'),base)?.href,title:text(o)}));
    const bulk=[...all,...options].find(x=>x.url && downloadable(x.url) && new URL(x.url).searchParams.get('action')==='downloadall');
    const grading=all.find(x=>new URL(x.url).pathname==='/mod/assign/view.php'&&new URL(x.url).searchParams.get('action')==='grading');
    const follow=unique(ls.filter(x=>{const u=new URL(x.url);return u.origin===ORIGIN&&((u.pathname===new URL(base).pathname&&u.searchParams.has('chapterid'))||(type==='ubboard'&&/^\/mod\/ubboard\/(view|article)\.php$/.test(u.pathname)&&(u.searchParams.has('bwid')||u.searchParams.has('page'))))&&readable(x.url);}).map(x=>({url:x.url,title:x.title})));
    const embeds=[...main.querySelectorAll('iframe[src],video[src],source[src]')].map(el=>({url:url(el.getAttribute('src'),base)?.href,title:el.getAttribute('title')||'외부 영상 또는 문서'})).filter(x=>x.url);
    const external=unique([...ls,...embeds].filter(x=>new URL(x.url).origin!==ORIGIN).map(x=>({url:x.url,title:x.title})));
    return {text:text(main), files, bulk:bulk?{url:bulk.url,title:bulk.title}:null, grading:grading?.url||null,follow,external,type};
  }
  function pages(doc,base){const current=new URL(base);return unique(links(doc,base).filter(x=>{const u=new URL(x.url);return u.origin===ORIGIN&&u.pathname===current.pathname&&u.searchParams.has('page')&&readable(x.url);}).map(x=>({url:x.url}))).map(x=>x.url);}
  globalThis.SmartleadParse={pages,ORIGIN,safe,url,readable,downloadable,unique,gate,courses,course,activity};
})();
