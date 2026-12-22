import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'content.md'), 'utf8').replace(/\r\n/g, '\n').trim();
const lines = source.split('\n');

const siteTitle = '大肥鱼的 Wiki';
let pageTitle = 'MAGI-2 Preview 实践笔记';
let intro = '';
const sections = [];
let current = null;

for (const line of lines) {
  const h1 = line.match(/^#\s+(.*)$/);
  const h2 = line.match(/^##\s+(.*)$/);
  const quote = line.match(/^>\s?(.*)$/);
  if (h1) {
    pageTitle = h1[1].trim();
  } else if (h2) {
    current = { heading: h2[1].trim(), lines: [] };
    sections.push(current);
  } else if (quote) {
    intro += `${quote[1].trim()} `;
  } else if (current) {
    current.lines.push(line);
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function inline(s) {
  let t = esc(s);
  const codes = [];
  t = t.replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
  return t;
}

function renderBody(bodyLines) {
  const paragraphs = [];
  let buf = [];
  const flush = () => {
    if (buf.length) {
      paragraphs.push(`<p>${buf.map(inline).join(' ')}</p>`);
      buf = [];
    }
  };
  for (const line of bodyLines) {
    if (!line.trim()) flush();
    else buf.push(line.trim());
  }
  flush();
  return paragraphs.join('\n');
}

const sectionData = sections.map((s, idx) => {
  const numberMatch = s.heading.match(/^(\d+)\s+(.*)$/);
  const num = numberMatch ? numberMatch[1] : '★';
  const label = numberMatch ? numberMatch[2] : s.heading;
  const id = `sec-${idx + 1}`;
  const html = renderBody(s.lines);
  const plain = s.lines.join(' ').replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
  return { id, heading: s.heading, num, label, html, plain, isSummary: idx === 0 };
});

const tocLinks = sectionData
  .map((s) => `<a href="#${s.id}" data-target="${s.id}"><span class="toc-num">${esc(s.num)}</span><span>${esc(s.label)}</span></a>`)
  .join('\n        ');

const articleSections = sectionData
  .map(
    (s) => `<section class="wiki-section ${s.isSummary ? 'is-summary' : ''}" id="${s.id}">
      <div class="section-label">${s.isSummary ? 'TL;DR' : 'SECTION ' + esc(s.num)}</div>
      <h2>${esc(s.isSummary ? s.label : s.num + ' · ' + s.label)}<a class="anchor" href="#${s.id}" aria-label="本节链接">#</a></h2>
      ${s.html}
    </section>`
  )
  .join('\n');

const searchIndex = JSON.stringify(sectionData.map((s) => ({ id: s.id, title: s.label, num: s.num, text: s.plain })));

const css = String.raw`
:root{
  --ink:#17263c; --ink-soft:#3d5068; --muted:#6c7f95; --line:#e1e9f1;
  --bg:#f4f7fb; --card:#ffffff; --blue:#2563eb; --blue-deep:#1d4ed8; --blue-soft:#eaf1ff;
  --teal:#0d9488; --teal-soft:#e8f7f4; --amber:#b45309; --code:#0b5864;
  --shadow:0 18px 48px rgba(32, 58, 92, .09);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:86px}
body{margin:0;background:var(--bg);color:var(--ink);font-family:"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif;font-size:16px;line-height:1.85;-webkit-font-smoothing:antialiased}
a{color:var(--blue);text-decoration:none}
a:hover{text-decoration:underline}
button{font:inherit}
.skip{position:absolute;left:-9999px;top:0;background:#fff;padding:8px 14px;z-index:99}
.skip:focus{left:12px;top:12px}
#readingProgress{position:fixed;top:0;left:0;height:3px;width:0;background:linear-gradient(90deg,#2563eb,#2dd4bf);z-index:60;transition:width .08s linear}
.topbar{position:sticky;top:0;z-index:50;height:64px;background:rgba(255,255,255,.88);backdrop-filter:blur(14px);border-bottom:1px solid rgba(217,228,239,.9);display:flex;align-items:center;justify-content:space-between;padding:0 26px;gap:18px}
.brand{display:flex;align-items:center;gap:11px;color:#12233c;font-weight:800;letter-spacing:.01em;font-size:17px;white-space:nowrap}
.brand:hover{text-decoration:none}
.brand-mark{width:34px;height:34px;border-radius:11px;background:linear-gradient(135deg,#2563eb,#0f766e);display:inline-flex;align-items:center;justify-content:center;box-shadow:0 5px 14px rgba(37,99,235,.28)}
.brand-mark svg{width:20px;height:20px}
.brand .slash{color:#a3b3c5;font-weight:400;margin:0 2px}
.brand .sub{font-weight:500;color:var(--muted);font-size:13.5px}
.top-actions{display:flex;align-items:center;gap:10px}
.tag-public{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#0f6b5f;background:var(--teal-soft);border:1px solid #c3ebe4;border-radius:999px;padding:4px 11px;white-space:nowrap}
.tag-public i{width:7px;height:7px;border-radius:50%;background:#10b981;display:inline-block;box-shadow:0 0 0 3px rgba(16,185,129,.15)}
.search-btn{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line);background:#f8fafd;color:var(--ink-soft);border-radius:10px;padding:7px 12px;font-size:13px;cursor:pointer;transition:.15s}
.search-btn:hover{border-color:#adc4f7;background:#fff;color:var(--blue-deep)}
.search-btn svg{width:16px;height:16px}
.search-btn kbd{font:12px/1.2 Consolas,monospace;background:#fff;border:1px solid #d7e1ec;border-radius:5px;padding:2px 6px;color:var(--muted)}
.wrap{max-width:1220px;margin:0 auto;padding:34px 22px 68px}
.hero{position:relative;overflow:hidden;background:linear-gradient(135deg,#112946 0%,#173a63 55%,#0f5e72 100%);color:#eaf3ff;border-radius:24px;padding:42px 46px 34px;box-shadow:0 22px 50px rgba(18,48,82,.22)}
.hero::before{content:"";position:absolute;right:-110px;top:-130px;width:460px;height:460px;border-radius:50%;background:radial-gradient(circle,rgba(45,212,191,.32),rgba(45,212,191,0) 68%);pointer-events:none}
.hero::after{content:"";position:absolute;right:140px;bottom:-190px;width:350px;height:350px;border-radius:50%;background:radial-gradient(circle,rgba(96,165,250,.28),rgba(96,165,250,0) 68%);pointer-events:none}
.eyebrow{position:relative;z-index:1;display:inline-flex;align-items:center;gap:8px;font-size:12px;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:#7de3d8;margin-bottom:14px}
.eyebrow::before{content:"";width:24px;height:1px;background:#5eead4}
.hero h1{position:relative;z-index:1;margin:0 0 14px;font-family:"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif;font-weight:700;font-size:clamp(30px,4vw,46px);line-height:1.32;letter-spacing:.01em;max-width:860px}
.hero .meta{position:relative;z-index:1;display:flex;flex-wrap:wrap;gap:8px 10px;margin-top:18px}
.hero .meta span{font-size:13px;padding:5px 12px;border:1px solid rgba(255,255,255,.17);background:rgba(255,255,255,.07);border-radius:999px;color:#d7e8fb}
.metrics{position:relative;z-index:1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-top:30px}
.metric{background:rgba(255,255,255,.075);border:1px solid rgba(255,255,255,.14);border-radius:15px;padding:15px 16px 13px}
.metric b{display:block;font-size:25px;line-height:1.25;letter-spacing:.01em;color:#fff;font-family:"Segoe UI","Microsoft YaHei",sans-serif}
.metric b small{font-size:13px;font-weight:600;color:#a8d7ff;margin-left:3px}
.metric span{display:block;color:#b9d0e8;font-size:12.5px;margin-top:4px}
.layout{display:grid;grid-template-columns:236px minmax(0,1fr);gap:26px;align-items:start;margin-top:28px}
.sidebar{position:sticky;top:88px;display:flex;flex-direction:column;gap:14px}
.toc-card,.help-card{background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:0 8px 26px rgba(31,61,92,.05)}
.toc-card{padding:17px 12px 13px}
.toc-title{font-size:11.5px;font-weight:800;letter-spacing:.16em;color:var(--muted);padding:0 10px 9px}
.toc{display:flex;flex-direction:column;gap:2px}
.toc a{display:flex;align-items:flex-start;gap:9px;padding:9px 10px;border-radius:9px;color:#344a62;font-size:13.5px;line-height:1.55;transition:.14s;border-left:2px solid transparent}
.toc a:hover{background:#f0f6fd;text-decoration:none;color:var(--blue-deep)}
.toc a.active{background:var(--blue-soft);color:#1d4ed8;font-weight:700;border-left-color:#3b82f6}
.toc-num{font-family:"Cascadia Code",Consolas,monospace;font-size:11px;color:#7b91aa;min-width:18px;padding-top:1px}
.toc a.active .toc-num{color:#2563eb}
.help-card{padding:15px 17px;font-size:12.5px;color:var(--muted);line-height:1.8}
.help-card b{display:block;color:#344a62;font-size:13px;margin-bottom:3px}
.article{min-width:0;background:var(--card);border:1px solid var(--line);border-radius:22px;box-shadow:var(--shadow);padding:12px 52px 54px}
.wiki-section{padding-top:38px;scroll-margin-top:84px}
.wiki-section + .wiki-section{border-top:1px solid var(--line);margin-top:36px}
.section-label{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.15em;color:#7d90a6;margin-bottom:5px}
.wiki-section h2{font-family:"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif;font-size:26px;line-height:1.5;color:#132944;margin:0 0 17px;padding-left:15px;border-left:4px solid #3b82f6;font-weight:700}
.wiki-section h2 .anchor{display:inline-block;margin-left:8px;font-family:"Segoe UI",sans-serif;font-size:18px;font-weight:400;color:#b3c2d4;opacity:0;transition:.15s}
.wiki-section h2:hover .anchor{opacity:1;text-decoration:none;color:var(--blue)}
.wiki-section p{margin:0 0 18px;font-size:16.5px;line-height:2.02;text-align:justify;color:#22364e;letter-spacing:.01em}
.wiki-section p:last-child{margin-bottom:0}
.wiki-section code{font-family:"Cascadia Code","JetBrains Mono","Consolas","Microsoft YaHei",monospace;font-size:.87em;background:#eef6f8;color:var(--code);border:1px solid #d5e9ed;border-radius:5px;padding:1px 5px;overflow-wrap:anywhere;word-break:break-word}
.wiki-section.is-summary{position:relative;padding:28px 28px 26px;margin-top:32px;background:linear-gradient(180deg,#f0faf8,#f7fcff);border:1px solid #c7ebe5;border-radius:18px}
.wiki-section.is-summary + .wiki-section{margin-top:38px}
.wiki-section.is-summary .section-label{color:#0f8c7f}
.wiki-section.is-summary h2{border-left-color:#14b8a6;font-size:23px;margin-bottom:13px}
.wiki-section.is-summary p{font-size:16.7px;line-height:2.06;color:#1b374a;margin-bottom:0}
.wiki-section.is-summary code{background:#e7f4f2;border-color:#c5e5e1;color:#0c5d61}
.wiki-footer{margin-top:36px;padding-top:24px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;color:#8b9caf;font-size:12.5px}
.wiki-footer a{color:#5f7c9a}
.to-top{position:fixed;right:24px;bottom:26px;width:42px;height:42px;border-radius:50%;border:1px solid #d8e3ef;background:#fff;color:#4c6580;box-shadow:0 6px 20px rgba(32,58,92,.13);cursor:pointer;opacity:0;visibility:hidden;transition:.2s;z-index:40}
.to-top.show{opacity:1;visibility:visible}
.to-top:hover{color:var(--blue);border-color:#a9c4f5}
dialog.search-dialog{width:min(680px,calc(100vw - 28px));max-height:min(70vh,620px);border:1px solid #d9e4ef;border-radius:18px;padding:0;background:#fff;color:var(--ink);box-shadow:0 30px 80px rgba(12,32,58,.3);overflow:hidden}
dialog.search-dialog::backdrop{background:rgba(10,24,44,.48);backdrop-filter:blur(3px)}
.search-head{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid var(--line)}
.search-head svg{width:19px;height:19px;color:#7d90a6;flex:none}
#searchInput{flex:1;border:0;outline:0;font:inherit;font-size:16px;color:var(--ink);background:transparent;padding:2px 0}
#searchInput::placeholder{color:#9aabbf}
.close-search{border:1px solid var(--line);background:#f8fafc;color:var(--muted);border-radius:7px;padding:3px 8px;font-size:12px;cursor:pointer}
.search-hint{padding:10px 18px 0;font-size:12px;color:#92a2b4}
.search-results{padding:9px 10px 12px;overflow:auto;max-height:calc(70vh - 118px)}
.search-result{display:block;width:100%;text-align:left;border:0;background:transparent;border-radius:10px;padding:11px 12px;cursor:pointer;color:inherit}
.search-result:hover,.search-result:focus{background:#f1f7fd;outline:none}
.search-result b{display:block;font-size:14px;color:#19375a;margin-bottom:2px}
.search-result span{display:block;font-size:12.5px;color:var(--muted);line-height:1.65;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.search-empty{padding:22px 14px 26px;text-align:center;color:var(--muted);font-size:14px}
mark{background:#fff1a8;color:inherit;border-radius:2px;padding:0 1px}
@keyframes flash{0%{background:#fff7d6}100%{background:transparent}}
.wiki-section.flash{animation:flash 1.8s ease}
@media(max-width:960px){
  .topbar{padding:0 15px}.brand .sub,.brand .slash{display:none}.tag-public{display:none}.search-btn kbd{display:none}
  .wrap{padding:20px 13px 50px}.hero{padding:30px 24px 24px;border-radius:19px}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
  .layout{grid-template-columns:1fr;margin-top:18px}.sidebar{position:static}.toc-card{padding:13px 9px}.toc{flex-direction:row;flex-wrap:wrap;gap:4px}.toc a{font-size:12.5px;padding:6px 9px;border-left:0;border-bottom:2px solid transparent}.toc a.active{border-left:0;border-bottom-color:#3b82f6}.toc-num{display:none}.help-card{display:none}
  .article{padding:6px 22px 38px;border-radius:18px}.wiki-section{padding-top:30px}.wiki-section h2{font-size:22px}.wiki-section p,.wiki-section.is-summary p{font-size:16px;line-height:1.95;text-align:left}.wiki-section.is-summary{padding:21px 18px 19px;margin-top:22px}
}
@media(max-width:520px){.hero h1{font-size:28px}.metric b{font-size:21px}.top-actions{gap:6px}.search-btn span{display:none}.search-btn{padding:8px 10px}}
@media print{.topbar,.sidebar,.to-top,.search-dialog,#readingProgress{display:none!important}.wrap{max-width:none;padding:0}.hero{border-radius:0;box-shadow:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}.layout{display:block}.article{border:0;box-shadow:none;padding:0;margin-top:20px}.wiki-section{break-inside:avoid}.wiki-section.is-summary{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
`;

const clientJS = String.raw`
(function(){
  var progress=document.getElementById('readingProgress');
  var topBtn=document.getElementById('toTop');
  var links=Array.prototype.slice.call(document.querySelectorAll('.toc a'));
  var sections=Array.prototype.slice.call(document.querySelectorAll('.wiki-section'));
  function onScroll(){
    var h=document.documentElement;
    var max=h.scrollHeight-h.clientHeight;
    var pct=max>0?Math.min(100,Math.max(0,(h.scrollTop||document.body.scrollTop)/max*100)):0;
    progress.style.width=pct+'%';
    if((h.scrollTop||document.body.scrollTop)>500){topBtn.classList.add('show');}else{topBtn.classList.remove('show');}
    var pos=(h.scrollTop||document.body.scrollTop)+120;
    var cur=sections[0];
    for(var i=0;i<sections.length;i++){ if(sections[i].offsetTop<=pos) cur=sections[i]; }
    links.forEach(function(a){ a.classList.toggle('active', a.getAttribute('data-target')===cur.id); });
  }
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll);
  onScroll();
  topBtn.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'});});

  var index=__SEARCH_INDEX__;
  var dialog=document.getElementById('searchDialog');
  var input=document.getElementById('searchInput');
  var results=document.getElementById('searchResults');
  var hint=document.getElementById('searchHint');
  function escHtml(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function openSearch(){
    if(dialog.showModal){ if(!dialog.open) dialog.showModal(); } else { dialog.setAttribute('open',''); }
    setTimeout(function(){input.focus();input.select();},20);
  }
  function closeSearch(){ if(dialog.close) dialog.close(); else dialog.removeAttribute('open'); }
  document.querySelectorAll('[data-search]').forEach(function(b){b.addEventListener('click',openSearch);});
  document.getElementById('closeSearch').addEventListener('click',closeSearch);
  dialog.addEventListener('click',function(e){ if(e.target===dialog) closeSearch(); });
  dialog.addEventListener('close',function(){ input.value=''; input.dispatchEvent(new Event('input')); });
  document.addEventListener('keydown',function(e){
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch();}
    else if(e.key==='Escape'&&dialog.open){closeSearch();}
  });
  function makeSnippet(text,q){
    var i=text.toLowerCase().indexOf(q);
    var start=Math.max(0,i-28), end=Math.min(text.length,Math.max(i+q.length+80,start+130));
    var prefix=start>0?'…':'', suffix=end<text.length?'…':'';
    if(i<0) return escHtml(text.slice(0,120))+suffix;
    var seg=text.slice(start,end);
    var before=seg.slice(0,i-start), match=seg.slice(i-start,i-start+q.length), after=seg.slice(i-start+q.length);
    return prefix+escHtml(before)+'<mark>'+escHtml(match)+'</mark>'+escHtml(after)+suffix;
  }
  input.addEventListener('input',function(){
    var q=input.value.trim().toLowerCase();
    if(!q){ results.innerHTML='<div class="search-empty">输入关键词，搜索本页的章节与段落。</div>'; hint.textContent='搜索本页全部文字'; return; }
    var hits=[];
    index.forEach(function(sec){
      var t=sec.text.toLowerCase();
      var count=0, pos=0;
      while((pos=t.indexOf(q,pos))!==-1){count++;pos+=q.length;if(count>20)break;}
      if(count) hits.push({sec:sec,count:count});
    });
    hint.textContent='找到 '+hits.length+' 个相关章节';
    if(!hits.length){ results.innerHTML='<div class="search-empty">没有找到“'+escHtml(input.value.trim())+'”，换个词试试。</div>'; return; }
    results.innerHTML=hits.map(function(h){
      var title=escHtml(h.sec.num+' · '+h.sec.title);
      return '<button type="button" class="search-result" data-id="'+h.sec.id+'"><b>'+title+' <span style="display:inline;font-weight:400;color:#8ba0b6">· '+h.count+' 处</span></b><span>'+makeSnippet(h.sec.text,q)+'</span></button>';
    }).join('');
    results.querySelectorAll('.search-result').forEach(function(btn){
      btn.addEventListener('click',function(){
        var id=btn.getAttribute('data-id'); closeSearch();
        var el=document.getElementById(id);
        if(el){ el.scrollIntoView({behavior:'smooth',block:'start'}); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); setTimeout(function(){el.classList.remove('flash');},1900); }
      });
    });
  });
})();
`.replace('__SEARCH_INDEX__', searchIndex);

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(pageTitle)} · ${esc(siteTitle)}</title>
<meta name="description" content="MAGI-2 Preview 在蓝区昇腾服务器上的部署、功能验证与性能 Profile 分析笔记。">
<meta name="theme-color" content="#112946">
<meta property="og:title" content="${esc(pageTitle)} · ${esc(siteTitle)}">
<meta property="og:description" content="114B 参数 MAGI-2 Preview 在 8×Ascend 950DT 上的部署验证与性能热点分析。">
<meta property="og:type" content="article">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%232563eb'/%3E%3Cstop offset='1' stop-color='%230f766e'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='17' fill='url(%23g)'/%3E%3Cpath d='M15 32c5-6 11-9 17-9s12 3 17 9c-5 6-11 9-17 9s-12-3-17-9Zm9-11-4-5m20 5 4-5' fill='none' stroke='white' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='27' cy='31' r='2.2' fill='white'/%3E%3C/svg%3E">
<style>${css}</style>
</head>
<body>
<a class="skip" href="#article">跳到正文</a>
<div id="readingProgress"></div>
<header class="topbar">
  <a class="brand" href="#" aria-label="${esc(siteTitle)} 首页">
    <span class="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12c2.2-2.8 5-4.2 7.6-4.2S16.4 9.2 18.6 12c-2.2 2.8-5 4.2-7.6 4.2S5.2 14.8 3 12Z"/><circle cx="9" cy="12" r="1.15" fill="#fff" stroke="none"/><path d="M19.5 5.2 17.8 8"/></svg></span>
    <span>${esc(siteTitle)}</span><span class="slash">/</span><span class="sub">MAGI-2 实践笔记</span>
  </a>
  <div class="top-actions">
    <span class="tag-public"><i></i>公开访问</span>
    <button class="search-btn" type="button" data-search aria-label="搜索页面"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/></svg><span>搜索</span><kbd>Ctrl K</kbd></button>
  </div>
</header>
<div class="wrap">
  <section class="hero">
    <div class="eyebrow">Personal Wiki · Inference Engineering</div>
    <h1>${esc(pageTitle)}</h1>
    <div class="meta">
      <span>${esc(intro.trim().replace(/ · /g, '　·　'))}</span>
    </div>
    <div class="metrics">
      <div class="metric"><b>114B<small>参数</small></b><span>MagiMoE 每 token 激活约 6B</span></div>
      <div class="metric"><b>227.68<small>秒</small></b><span>首次 100 步狐狸基线推理耗时</span></div>
      <div class="metric"><b>212.70<small>秒</small></b><span>带 profiler 单次推理 TIME_TOTAL</span></div>
      <div class="metric"><b>47.64<small>%</small></b><span>四卡合并向量 / 逐元素 / 转换算子占比</span></div>
    </div>
  </section>

  <div class="layout">
    <aside class="sidebar">
      <nav class="toc-card" aria-label="本页目录">
        <div class="toc-title">本页目录</div>
        <div class="toc">
        ${tocLinks}
        </div>
      </nav>
      <div class="help-card">
        <b>阅读提示</b>
        按 <kbd>Ctrl</kbd> + <kbd>K</kbd> 可搜索全页关键词。正文按逻辑分段，完整保留原文信息；顶部为一段话总结。
      </div>
    </aside>

    <main class="article" id="article">
${articleSections}
      <div class="wiki-footer">
        <span>${esc(siteTitle)} · MAGI-2 部署与 Profile 笔记</span>
        <span>公开静态页面 · 更新于 2026-12-22</span>
      </div>
    </main>
  </div>
</div>

<button class="to-top" id="toTop" type="button" aria-label="回到顶部" title="回到顶部">↑</button>
<dialog class="search-dialog" id="searchDialog" aria-label="搜索页面">
  <div class="search-head">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/></svg>
    <input id="searchInput" type="search" placeholder="搜索：Cast、MoE、212.703224、refiner…" autocomplete="off" aria-label="搜索关键词">
    <button type="button" class="close-search" id="closeSearch">Esc 关闭</button>
  </div>
  <div class="search-hint" id="searchHint">搜索本页全部文字</div>
  <div class="search-results" id="searchResults"><div class="search-empty">输入关键词，搜索本页的章节与段落。</div></div>
</dialog>

<script>${clientJS}</script>
</body>
</html>
`;

fs.writeFileSync(path.join(ROOT, 'index.html'), html, 'utf8');
console.log(`Built index.html (${Buffer.byteLength(html)} bytes, ${sectionData.length} sections)`);
