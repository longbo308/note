'use strict';
(() => {
  const $=s=>document.querySelector(s);
  const $$=s=>Array.from(document.querySelectorAll(s));
  const article=$('#content'), tree=$('#tree'), toc=$('#toc');
  const {courses,notes,version}=window.NOTE_LIBRARY;
  window.NOTE_PAGES=Object.create(null);
  const courseBy=id=>courses.find(c=>c.id===id);
  const byId=id=>notes.find(n=>n.id===id);
  const find=(course,name)=>notes.find(n=>n.course===course&&n.name===name);
  const courseNotes=id=>notes.filter(n=>n.course===id);
  const newest=[...notes].sort((a,b)=>b.date.localeCompare(a.date));
  const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const icon=(name,extra='')=>`<svg class="icon ${extra}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${window.NOTE_ICONS[name]||''}</svg>`;
  function hydrate(el) {
    for(const item of el.querySelectorAll('[data-icon]'))item.outerHTML=icon(item.dataset.icon);
  }
  let toastTimer=0;
  function toast(message) {
    const box=$('#toast');box.textContent=message;box.hidden=false;clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>box.hidden=true,2300);
  }
  const memory={};
  function read(key,def){try{return JSON.parse(localStorage.getItem(key)??'null')??memory[key]??def;}catch{return memory[key]??def;}}
  function write(key,v){
    memory[key]=v;
    try{localStorage.setItem(key,JSON.stringify(v));}catch{toast('浏览器未允许保存，记录只在本页有效');}
  }
  window.noteUI={icon,escape:esc,read,write,toast};
  hydrate(document);ReaderTheme.init();
  const bookKey='tang.study.bookmarks', historyKey='tang.study.history';
  let saved=read(bookKey,[]).filter(byId), recent=read(historyKey,[]).filter(byId);
  const expanded=new Set(),pending=new Map();
  let page='',note=null,anchor='',renderSerial=0,sections=[],pageTitle='',resizeToken;
  const positions=new Map();
  let visitKey=null;
  const reader=()=>page==='note'&&!!note;
  const headingId=id=>'#/'+page+(reader()?'/'+note.id:'')+'/'+id;
  const url=(n,id='')=>'#/note/'+n.id+(id?'/'+id:'');
  const link=(n,text='',id='')=>n?`<a href="${url(n,id)}">${esc(text||n.title)}</a>`:esc(text);
  const bookmarkButton=n=>`<button class="icon-btn pin ${saved.includes(n.id)?'pinned':''}" data-save="${n.id}" aria-pressed="${saved.includes(n.id)}" aria-label="${saved.includes(n.id)?'取消收藏':'收藏笔记'}" title="${saved.includes(n.id)?'取消收藏':'收藏笔记'}">${icon('bookmark')}</button>`;
  function loadScript(src) {
    if(pending.has(src))return pending.get(src);
    const p=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.onload=()=>{s.remove();resolve();};
      s.onerror=()=>{s.remove();pending.delete(src);reject(Error('无法加载 '+src));};
      s.src=src+'?v='+version;document.head.append(s);
    });pending.set(src,p);return p;
  }
  const courseGroups=[
    {key:'computing',title:'计算机与编程',ids:['cs','ds','ai','c'],color:'blue',icon:'book-open'},
    {key:'science',title:'数学与物理',ids:['dm','calc','prob','phy'],color:'green',icon:'sigma'},
    {key:'more',title:'其他课程',ids:courses.map(c=>c.id).filter(id=>!['cs','ds','ai','c','dm','calc','prob','phy'].includes(id)),color:'amber',icon:'notebook-text'}
  ];
  const recommendations=[
    ['cs','流水线冒险','流水线冒险','跟着指令逐拍推演，分清前递、停顿和分支预测。'],
    ['ds','ADS L06 动态规划','动态规划','从背包问题入手，理解状态定义与转移方程。'],
    ['ai','04A-机器学习与模型评估','机器学习与模型评估','用混淆矩阵辨析准确率、查准率与查全率。'],
    ['prob','99-期末速查','概率论与数理统计速查','按章节查找公式、适用条件和经典例题。'],
    ['phy','光的干涉','光的干涉','从光程差推导双缝干涉与薄膜干涉的明暗条件。']
  ];
  function shortName(n) {
    if(n.intro)return '课程总览';
    return n.name.replace(/^(\d\d[A-Z]?)-/,'$1  ').replace(/^OS-Ch(\d)-/,'OS $1  ').replace(/^OS-Part(\d)-/,'OS $1  ');
  }
  function renderTree(){
    const top=$('#left').scrollTop;
    const active=page==='home';
    tree.innerHTML=`<a class="tree-top ${active?'current':''}" href="#/home" ${active?'aria-current="page"':''}>${icon('layout-grid')}笔记总览</a>`+
      courseGroups.map(g=>`<div class="tree-group">${g.ids.map(id=>{
        const c=courseBy(id);if(!c)return '';
        const open=expanded.has(id),selected=note?.course===id;
        return `<div class="branch ${selected?'selected':''}">
          <button class="branch-label" aria-controls="courses-${c.id}" aria-expanded="${open}" data-branch="${c.id}">
          ${icon(c.icon)}<span>${esc(c.name)}</span>${icon('chevron-right','carat')}</button>
          <div class="branch-items" id="courses-${c.id}" ${open?'':'hidden'}>
          ${courseNotes(c.id).map(n=>`<a href="${url(n)}" title="${esc(n.title)}" ${note?.id===n.id?'aria-current="page"':''}>${esc(shortName(n))}</a>`).join('')}</div></div>`;
      }).join('')}</div>`).join('');
    $('#left').scrollTop=top;updateCollapse();
    revealCurrent();
  }
  function revealCurrent(){
    const a=tree.querySelector('.branch-items [aria-current]');
    if(a&&a.offsetParent) {
      const r=a.getBoundingClientRect(),rail=$('#left').getBoundingClientRect();
      if(r.bottom>rail.bottom-24||r.top<rail.top+45)$('#left').scrollTop+=r.top-rail.top-rail.height*.35;
    }
  }
  function updateCollapse(){
    const b=$('[data-action="collapse"]');
    b.title=expanded.size?'收起全部课程':'展开全部课程';b.setAttribute('aria-label',b.title);
    b.innerHTML=icon(expanded.size?'chevrons-down-up':'chevrons-up-down');
  }
  tree.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-branch]');if(!b)return;
    const id=b.dataset.branch,open=!expanded.has(id);
    if(open)expanded.add(id);else expanded.delete(id);
    b.setAttribute('aria-expanded',open);b.nextElementSibling.hidden=!open;updateCollapse();
  });
  function block(id,title,sign,tone,body) {
    return `<details class="callout home-block ${tone}" id="${id}" open>
      <summary class="callout-head">${icon(sign)}<span>${esc(title)}</span>${icon('chevron-down')}</summary>
      <div class="callout-content">${body}</div></details>`;
  }
  function panel(c) {
    const picks=c.picks.map(k=>find(c.id,k)).filter(Boolean);
    return `<p>${esc(c.description)}</p><div class="topic-line">${picks.map(n=>link(n,n.title.replace(/^ADS L\d+[:：]?\s*/,'').replace(/^OS Chapter \d+[:：]\s*/,''))).join('<span>·</span>')}</div>
      <a class="all-link" href="${url(byId(c.home))}">查看课程总览 ${icon('arrow-right')}</a>`;
  }
  function row(n,{date=false,title,subtitle,anchor='',badge=''}={}) {
    const c=courseBy(n.course);
    return `<div class="note-row"><a href="${url(n,anchor)}">${icon(c.icon)}
      <span><strong>${esc(title||n.title)}</strong><small>${esc(subtitle||c.name)}</small></span>
      ${date?`<time>${n.date.replaceAll('-','.')}</time>`:''}${badge?`<span class="badge">${esc(badge)}</span>`:''}
      </a>${bookmarkButton(n)}</div>`;
  }
  function home() {
    const intro=`<div class="intro" id="overview">
      <div class="hero-art"><img src="assets/study.png" alt="" width="1760" height="880"></div>
      <h1>课程笔记</h1>
      <div class="metadata"><span>${icon('book-open')}${courses.length} 门课程</span><i></i><span>${icon('files')}${notes.length} 篇笔记</span><i></i><span>${icon('calendar-days')}更新于 ${newest[0].date.replaceAll('-','.')}</span></div>
      <p>这里整理了我在大学期间的课堂笔记、习题和复习资料。<br>可以按课程浏览，也可以直接查看 <a href="#/review">期末速查</a> 和 <a href="#/practice">自测练习</a>。</p>
      </div>`;
    const picks=block('featured','精选笔记','sparkles','purple',
      '<ul class="recommendations">'+recommendations.map(([course,name,title,desc])=>{
        const n=find(course,name);return n?`<li>${link(n,title)}<span class="dash">—</span>${esc(desc)}</li>`:'';
      }).join('')+'</ul>');
    const brief={ds:'数据结构',ai:'人工智能',prob:'概率统计',linux:'Linux',bio:'生命科学',eng:'大学英语'};
    const groups=courseGroups.map(g=>{
      const list=g.ids.map(courseBy).filter(Boolean);if(!list.length)return '';
      return block(g.key,g.title,g.icon,g.color,`<div class="subtabs" role="tablist" aria-label="${g.title}">
        ${list.map((c,i)=>`<button role="tab" id="tab-${c.id}" aria-label="${esc(c.name)}" aria-selected="${i===0}" aria-controls="panel-${g.key}" data-course-tab="${c.id}" tabindex="${i?'-1':'0'}"><span class="full-label">${esc(c.name)}</span><span class="compact-label">${esc(brief[c.id]||c.name)}</span></button>`).join('')}</div>
        <div class="tabbody" role="tabpanel" id="panel-${g.key}" aria-labelledby="tab-${list[0].id}">${panel(list[0])}</div>`);
    }).join('');
    const latest=`<section class="listing" id="updates"><h2>${icon('history')}最近更新</h2>${newest.filter(n=>!n.intro).slice(0,6).map(n=>row(n,{date:true})).join('')}</section>`;
    return {title:'课程笔记',html:intro+picks+groups+latest,items:[['overview','笔记总览'],['featured','精选笔记'],...courseGroups.map(g=>[g.key,g.title]),['updates','最近更新']]};
  }
  const categories={
    review:['期末速查','按课程整理的公式、结论、常见题型和考前速查。',
      n=>/^99-|速查|公式与|公式大全|易错|复杂度大全|综合知识总纲|答题模板|复习课|核心要点|期末题型/.test(n.name)],
    tools:['工具手册','命令行、开发工具、实验语法和常用代码模板。',
      n=>!n.intro&&(n.course==='linux'||/语法|工具附录|代码模板|易错点与代码|常用命令|RISC-V指令速查|实训/.test(n.name))]
  };
  function indexPage(title,hint,groups){
    const list=groups.filter(g=>g.content);
    return {title,html:`<div id="top" class="page-title"><h1>${esc(title)}</h1><p>${esc(hint)}</p></div>`+
      list.map(g=>`<section class="listing" id="${g.id}"><h2>${icon(g.icon)}${esc(g.title)}</h2>${g.content}</section>`).join(''),
      items:[['top',title],...list.map(g=>[g.id,g.title])]};
  }
  function catalog(which) {
    if(which==='saved'){
      const none=`<div class="empty">${icon('bookmark')}<p>还没有收藏笔记。阅读时点标题旁的书签，就能在这里找到它。</p><a href="#/home">浏览课程笔记 ${icon('arrow-right')}</a></div>`;
      return indexPage('我的收藏','书签和最近阅读仅保存在当前浏览器。',[
        {id:'pinned',title:'已收藏 · '+saved.length,icon:'bookmark',content:saved.map(id=>row(byId(id))).join('')||none},
        {id:'history',title:'最近阅读',icon:'history',content:recent.map(id=>row(byId(id))).join('')}
      ]);
    }
    if(which==='practice'){
      const groups=notes.reduce((s,n)=>s+n.labels.length,0), questions=notes.reduce((s,n)=>s+n.count,0);
      return indexPage('自测练习',`共 ${groups} 组练习，${questions} 道题。选择题组直接作答，提交后查看得分与解析。`,
        courses.map(c=>({id:c.id,title:c.name,icon:c.icon,content:courseNotes(c.id).filter(n=>n.count).map(n=>
          n.labels.map(([id,title,count])=>{
            const p=NotebookQuiz.status(id);
            const badge=p.done?`${p.earned} / ${p.max} 分`:p.filled?`已答 ${p.filled} / ${count}`:`${count} 题`;
            return row(n,{title,subtitle:n.title,anchor:'q-'+id,badge});
          }).join('')).join('')})));
    }
    const [title,desc,test]=categories[which];
    return indexPage(title,desc,courses.map(c=>({id:c.id,title:c.name,icon:c.icon,
      content:courseNotes(c.id).filter(test).sort((a,b)=>+b.name.startsWith('99-')-(+a.name.startsWith('99-'))).map(n=>row(n,{date:true})).join('')})));
  }
  function reading(n,data) {
    const c=courseBy(n.course), seq=courseNotes(n.course), i=seq.findIndex(v=>v.id===n.id);
    const pager=`<nav class="pager" aria-label="文章翻页">${i>0?`<a href="${url(seq[i-1])}">${icon('arrow-left')}<span><small>上一篇</small>${esc(seq[i-1].title)}</span></a>`:'<span></span>'}
      ${i<seq.length-1?`<a href="${url(seq[i+1])}"><span><small>下一篇</small>${esc(seq[i+1].title)}</span>${icon('arrow-right')}</a>`:''}</nav>`;
    const header=`<div class="note-header" id="top"><nav class="crumb"><a href="#/home">课程笔记</a>${icon('chevron-right')}${link(byId(c.home),c.name)}</nav>
      <div class="title-line"><h1>${esc(n.title)}</h1>${bookmarkButton(n)}</div>
      <div class="metadata"><span>${icon('pen-line')}约 ${n.words.toLocaleString('zh-CN')} 字</span><i></i><span>${icon('clock')}阅读约 ${Math.max(1,Math.ceil(n.words/360))} 分钟</span><i></i><span>${icon('calendar-days')}${n.date.replaceAll('-','.')}</span></div></div>`;
    const items=data.toc.filter(h=>h.level<=3||data.toc.length<14).map(h=>[h.id,h.text,h.level]);
    return {title:n.title,html:header+'<div class="prose">'+data.html+'</div>'+pager,
      items:items.length?items:[['top',n.title],...n.labels.map(([id,t])=>['q-'+id,t])]};
  }
  function renderToc(items){
    const entries=items.filter(([id])=>document.getElementById(id));
    const base=Math.min(...entries.map(a=>a[2]||2));
    toc.innerHTML=entries.map(([id,name,level=2])=>`<a href="${esc(headingId(id))}" data-section="${esc(id)}" class="${level>base?'nested':''}">${esc(name)}</a>`).join('');
    sections=entries.map(([id])=>document.getElementById(id));
  }
  function renderView(view){
    pageTitle=view.title;document.body.dataset.page=pageTitle;
    document.title=pageTitle+' · '+ReaderTheme.title();
    article.className=reader()?'article-page':page==='home'?'home-page':'index-page';
    article.innerHTML=view.html+`<footer><a href="#/home">${icon('book-open')}课程笔记</a><button data-action="top">回到顶部 ${icon('arrow-up')}</button></footer>`;
    hydrate(article);renderToc(view.items);
    for(const tab of $$('.tabs a')){
      const current=tab.dataset.tab===(reader()?'home':page);
      if(current)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
    }
    renderTree();document.body.classList.toggle('reading',reader());
    if(reader()) {
      const data=window.NOTE_PAGES[note.id];
      for(const el of $$('.quiz'))NotebookQuiz.mount(el,data.quizzes[+el.dataset.quiz]);
      drawDiagrams(renderSerial);
    }
  }
  const charts=new Map();
  async function drawDiagrams(serial) {
    const targets=$$('.mermaid-src');if(!targets.length)return;
    try{
      if(!window.mermaid){
        await loadScript('assets/mermaid.min.js');
        window.mermaid.initialize({startOnLoad:false,securityLevel:'strict',suppressErrorRendering:true,
          theme:'base',themeVariables:{fontFamily:'Microsoft YaHei, sans-serif',fontSize:'15px',primaryColor:'#f1f6ec',primaryBorderColor:'#66875a',primaryTextColor:'#203523',lineColor:'#66805e',edgeLabelBackground:'#fffef9',tertiaryColor:'#eaf0f7'},
          flowchart:{htmlLabels:false,useMaxWidth:true,padding:10,curve:'basis'}});
      }
      for(const [j,el] of targets.entries()){
        if(serial!==renderSerial)return;
        try{
          // Reuse already sized diagrams before restoring a back/forward position.
          const key=note.id+'-'+j;
          if(!charts.has(key)) {
            const {svg}=await window.mermaid.render('chart'+serial+'n'+j,el.textContent);
            charts.set(key,svg);
          }
          if(!el.isConnected)continue;
          const fig=el.parentElement;
          fig.innerHTML=charts.get(key);fig.tabIndex=0;fig.setAttribute('role','button');fig.setAttribute('aria-label','放大流程图');
          fig.dataset.zoom='diagram';fig.querySelector('svg').removeAttribute('style');
        }catch{el.parentElement.classList.add('diagram-error');}
      }
    }catch{targets.forEach(el=>el.parentElement.classList.add('diagram-error'));}
  }
  async function navigate(force=false) {
    if(visitKey)positions.set(visitKey,window.scrollY);
    visitKey=history.state?.notebookVisit||crypto.randomUUID?.()||(Date.now()+'-'+Math.random());
    if(!history.state?.notebookVisit)history.replaceState({notebookVisit:visitKey},'');
    const returnY=positions.get(visitKey);
    const [,raw='',id='',target='']=location.hash.split('/');
    const dest=raw==='note'?byId(id):null;
    const next=dest?'note':['home','practice','tools','review','saved'].includes(raw)?raw:'home';
    const same=page===next&&note===dest;
    page=next;note=dest;anchor=reader()?target:id;
    closeRails();
    if(!same||force) {
      const serial=++renderSerial;
      if(reader()){
        if(!expanded.has(note.course)){expanded.clear();expanded.add(note.course);}
        if(!window.NOTE_PAGES[note.id]){
          try{await loadScript('pages/'+note.id+'.js');}catch{
            if(serial===renderSerial)renderView({title:'笔记暂时无法读取',html:'<p>无法读取本地页面，请检查网站目录是否完整。</p><a href="#/home">返回总览</a>',items:[]});
            return;
          }
        }
        if(serial!==renderSerial)return;
        recent=[note.id,...recent.filter(id=>id!==note.id)].slice(0,12);write(historyKey,recent);
        renderView(reading(note,window.NOTE_PAGES[note.id]));
      }else{
        if(page==='home')expanded.clear();
        renderView(page==='home'?home():catalog(page));
      }
    }
    if(returnY!==undefined){scrollTo(0,returnY);updatePosition();}
    else goSection(anchor);
  }
  function goSection(id) {
    const el=id&&document.getElementById(id);
    if(el&&article.contains(el)) {
      if(el.tagName==='DETAILS')el.open=true;
      for(let p=el.parentElement;p&&p!==article;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
      el.scrollIntoView({block:'start'});
    }else scrollTo(0,0);
    updatePosition();
  }
  function updatePosition(){
    const bottom=document.documentElement.scrollHeight-innerHeight;
    const y=window.scrollY,limit=$('.site-header').offsetHeight+36;
    let active=sections[0];
    for(const s of sections)if(s.getBoundingClientRect().top<=limit)active=s;
    if(y>0&&y>=bottom-2)active=sections.at(-1);
    const prev=toc.querySelector('[aria-current]');
    if(active&&prev?.dataset.section!==active.id){
      prev?.removeAttribute('aria-current');
      const a=toc.querySelector('[data-section="'+CSS.escape(active.id)+'"]');
      if(a) {
        a.setAttribute('aria-current','location');
        const pos=a.getBoundingClientRect(),rail=$('#right'),r=rail.getBoundingClientRect();
        if(pos.bottom>r.bottom-5||pos.top<r.top+40)rail.scrollTop+=pos.top-r.top-r.height*.35;
      }
    }
    $('.reading-line').style.transform='scaleX('+(bottom>0?Math.min(1,Math.max(0,y/bottom)):0)+')';
    $('#to-top').hidden=y<420;
  }
  function closeRails(){
    document.body.classList.remove('show-left','show-right');
    $('#shade').hidden=true;
    $$('.show-menu,#toc-toggle').forEach(el=>el.setAttribute('aria-expanded','false'));
  }
  function showRail(side) {
    const visible=document.body.classList.contains('show-'+side);
    closeRails();if(visible)return;
    document.body.classList.add('show-'+side);$('#shade').hidden=false;
    if(side==='left')revealCurrent();
    $(side==='left'?'.show-menu':'#toc-toggle').setAttribute('aria-expanded','true');
    $('#'+side+' .drawer-close').focus();
  }
  function focusMode(on){
    document.body.classList.toggle('focused',on);closeRails();updatePosition();
  }
  function switchTab(b) {
    const list=b.parentElement;
    for(const tab of list.children) {
      tab.setAttribute('aria-selected',String(tab===b));tab.tabIndex=tab===b?0:-1;
    }
    const p=list.nextElementSibling;
    p.innerHTML=panel(courseBy(b.dataset.courseTab));p.setAttribute('aria-labelledby',b.id);
  }
  function save(id){
    const add=!saved.includes(id);
    saved=add?[id,...saved]:saved.filter(x=>x!==id);
    write(bookKey,saved);
    if(page==='saved')renderView(catalog('saved'));
    else for(const b of $$('[data-save="'+id+'"]'))b.outerHTML=bookmarkButton(byId(id));
    toast(add?'已添加到我的收藏':'已取消收藏');
  }
  async function copyText(code) {
    try{await navigator.clipboard.writeText(code);}
    catch{
      const el=document.createElement('textarea');el.value=code;el.style.cssText='position:fixed;top:0;left:0;opacity:0';
      document.body.append(el);el.select();const success=document.execCommand('copy');el.remove();
      if(!success){toast('复制失败，请选中文字手动复制');return false;}
    }
    return true;
  }
  async function copy(b) {
    if(!await copyText(b.closest('.code-box').querySelector('code').textContent))return;
    b.innerHTML=icon('check')+'已复制';setTimeout(()=>b.innerHTML=icon('copy')+'复制',1800);
  }
  article.addEventListener('dblclick',async e=>{
    const formula=e.target.closest('[role=math]');
    if(formula&&await copyText(formula.getAttribute('aria-label')))toast('已复制 LaTeX 公式');
  });
  let zoom=1;
  function openImage(target) {
    const area=$('#image-wrap');
    area.replaceChildren();zoom=1;
    if(target.dataset.zoom==='diagram'){
      const svg=target.querySelector('svg').cloneNode(true);
      const uri=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      const img=new Image();img.src=uri;img.alt='流程图';area.append(img);area.dataset.blob=uri;
    }else{
      const img=new Image();img.src=target.dataset.zoom;img.alt=target.alt||target.textContent;area.append(img);
    }
    $('#viewer').showModal();
  }
  $('#viewer').addEventListener('close',()=>{
    const area=$('#image-wrap');if(area.dataset.blob){URL.revokeObjectURL(area.dataset.blob);delete area.dataset.blob;}
    area.replaceChildren();
  });
  function scaleImage(factor){
    const img=$('#image-wrap img');if(!img)return;
    const area=$('#image-wrap'),old=zoom;
    if(!img.dataset.initial)img.dataset.initial=img.clientWidth;
    zoom=Math.max(.5,Math.min(6,old*factor));
    img.style.maxWidth='none';img.style.maxHeight='none';img.style.width=(Number(img.dataset.initial)*zoom)+'px';
    area.scrollLeft=(area.scrollLeft+area.clientWidth/2)*zoom/old-area.clientWidth/2;
    area.scrollTop=(area.scrollTop+area.clientHeight/2)*zoom/old-area.clientHeight/2;
  }
  // Search is a deferred local script, so it works over file:// and on a static host.
  const dialog=$('#search'),input=$('#query'),filter=$('#filter-course'),results=$('#results');
  let selected=0,queryTimer,searchMap=null,lastQuery='';
  filter.innerHTML='<option value="">全部课程</option>'+courses.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');
  function openSearch(value='') {
    closeRails();input.value=value;filter.value='';dialog.showModal();input.focus();
    search();
    if(!searchMap)loadScript('search.js').then(()=>{
      searchMap=new Map(window.NOTE_SEARCH);if(dialog.open)search();
    }).catch(()=>$('#search-info').textContent='暂时只能按标题搜索');
  }
  function marked(text,terms) {
    if(!terms.length)return esc(text);
    const regex=new RegExp('('+terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi');
    return text.split(regex).map((s,i)=>i%2?'<mark>'+esc(s)+'</mark>':esc(s)).join('');
  }
  function search(){
    lastQuery=input.value;
    const raw=input.value.trim().toLowerCase().slice(0,100);
    const words=[...new Set(raw.split(/\s+/).filter(Boolean))].slice(0,8);
    let list=[];
    for(const n of notes) {
      if(filter.value&&filter.value!==n.course)continue;
      const course=courseBy(n.course).name;
      const title=n.title.toLowerCase(),names=[title,n.name,course,...n.aliases,...n.tags].join(' ').toLowerCase();
      if(!words.length){
        const i=recent.indexOf(n.id);
        if(i>=0||filter.value||recommendations.some(([c,k])=>c===n.course&&k===n.name))list.push({n,rank:i>=0?100-i:1});
        continue;
      }
      const boost=words.reduce((s,w)=>s+(title===w?100:title.includes(w)?34:names.includes(w)?16:0),0);
      let best=words.every(w=>names.includes(w))?{n,rank:boost}:null;
      for(const [id,h,body] of (searchMap?.get(n.id)||[])) {
        const heading=h.toLowerCase(),text=body.toLowerCase();
        if(!words.every(w=>names.includes(w)||heading.includes(w)||text.includes(w)))continue;
        const rank=boost+words.reduce((s,w)=>s+(heading.includes(w)?10:text.includes(w)?2:0),0);
        if(best&&best.rank>=rank)continue;
        const first=Math.min(...words.map(w=>text.indexOf(w)).filter(i=>i>=0));
        const start=Number.isFinite(first)?Math.max(0,first-30):0;
        best={n,id:boost>=34*words.length?'':id,rank,h,snippet:(start?'…':'')+body.slice(start,start+98)+(body.length>start+98?'…':'')};
      }
      if(best)list.push(best);
    }
    list.sort((a,b)=>b.rank-a.rank||b.n.date.localeCompare(a.n.date));
    $('#search-info').textContent=words.length?(searchMap?`找到 ${list.length} 篇笔记`:'正在加载全文索引…'):filter.value?'课程笔记':recent.length?'最近阅读与精选':'精选笔记';
    results.innerHTML=list.map(({n,id,h,snippet},i)=>`<a href="${url(n,id)}" class="result" ${!i?'aria-current="true"':''}>
      ${icon(courseBy(n.course).icon)}<span><small>${esc(courseBy(n.course).name)}${id&&h?' / '+marked(h,words):''}</small>
      <strong>${marked(n.title,words)}</strong>${snippet?'<span>'+marked(snippet,words)+'</span>':''}</span>${icon('arrow-right')}</a>`).join('')||
      '<div class="empty">'+icon('search')+'<p>没有找到匹配的笔记，试试更短的关键词或切换课程。</p></div>';
    selected=0;results.scrollTop=0;
  }
  input.addEventListener('input',()=>{clearTimeout(queryTimer);queryTimer=setTimeout(search,80);});
  filter.onchange=search;
  dialog.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'&&e.target!==filter){e.preventDefault();e.stopPropagation();dialog.close();return;}
    if(e.target===filter)return;
    if(e.key==='Enter'&&lastQuery!==input.value){clearTimeout(queryTimer);search();}
    const rows=[...results.querySelectorAll('.result')];if(!rows.length)return;
    if(e.key==='Enter'&&e.target===input){e.preventDefault();rows[selected].click();return;}
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
    e.preventDefault();rows[selected].removeAttribute('aria-current');
    selected=(selected+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;
    rows[selected].setAttribute('aria-current','true');rows[selected].scrollIntoView({block:'nearest'});
  });
  const commands={
    search:()=>openSearch(),theme:()=>{closeRails();ReaderTheme.open();},mode:ReaderTheme.toggle,
    menu:()=>showRail('left'),toc:()=>showRail('right'),'close-rails':closeRails,
    collapse:()=>{if(expanded.size)expanded.clear();else courses.forEach(c=>expanded.add(c.id));renderTree();},
    focus:()=>focusMode(!document.body.classList.contains('focused')),
    top:()=>scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}),
    smaller:()=>scaleImage(.8),larger:()=>scaleImage(1.25)
  };
  document.addEventListener('click',e=>{
    const el=e.target,action=el.closest('[data-action]')?.dataset.action;
    if(el.id==='shade')closeRails();
    if(action&&Object.hasOwn(commands,action))commands[action]();
    if(el.closest('[data-close]'))el.closest('dialog').close();
    if(el.tagName==='DIALOG'){
      const r=el.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.close();
    }
    const concept=el.closest('[data-concept]');if(concept)openSearch(concept.dataset.concept);
    const tab=el.closest('[data-course-tab]');if(tab)switchTab(tab);
    const mark=el.closest('[data-save]');if(mark)save(mark.dataset.save);
    const btn=el.closest('[data-copy]');if(btn)copy(btn);
    const img=el.closest('[data-zoom]');if(img){e.preventDefault();openImage(img);return;}
    if(el.id==='image-wrap')$('#viewer').close();
    const a=el.closest('a');
    if(a?.classList.contains('skip-nav')){e.preventDefault();article.focus();return;}
    if(a?.hash.startsWith('#/')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
      closeRails();if(dialog.open)dialog.close();
      if(a.hash===location.hash){e.preventDefault();goSection(anchor);}
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    const ctrlK=(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k';
    if(ctrlK)e.preventDefault();
    if($('dialog[open]'))return;
    if(e.key==='Escape'){
      if(!$('#shade').hidden)closeRails();
      else if(document.body.classList.contains('focused'))focusMode(false);
      return;
    }
    if(ctrlK){openSearch();return;}
    if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.key==='/'){e.preventDefault();openSearch();}
    if(e.key.toLowerCase()==='f')commands.focus();
    if(['Enter',' '].includes(e.key)&&e.target.matches('[data-zoom]:not(a)')){e.preventDefault();e.target.click();}
    if(e.target.hasAttribute('data-course-tab')&&['ArrowLeft','ArrowRight'].includes(e.key)){
      const a=[...e.target.parentElement.children],i=a.indexOf(e.target);
      const b=a[(i+(e.key==='ArrowRight'?1:-1)+a.length)%a.length];
      e.preventDefault();switchTab(b);b.focus();
    }
  });
  let scrollPending=false;
  function track() {
    if(scrollPending)return;scrollPending=true;
    requestAnimationFrame(()=>{scrollPending=false;updatePosition();});
  }
  addEventListener('scroll',track,{passive:true});
  addEventListener('resize',()=>{track();clearTimeout(resizeToken);resizeToken=setTimeout(()=>{
    if(innerWidth>860)revealCurrent();
    if((innerWidth>1080&&document.body.classList.contains('show-right'))||(innerWidth>860&&document.body.classList.contains('show-left')))closeRails();
  },120);});
  new ResizeObserver(track).observe(article);
  addEventListener('hashchange',()=>navigate());
  history.scrollRestoration='manual';
  navigate(true);
  const updates=$('#update-dialog'), status=$('#update-status'), reload=$('#reload-version');
  const local=location.origin==='http://127.0.0.1:4179';
  const offline=location.protocol==='file:';
  $('#update-version').textContent=notes.length+' 篇笔记 · 版本 '+version;
  $('#check-version').hidden=offline;
  reload.onclick=()=>{
    const target=new URL(location.href);
    target.search='v='+Date.now();
    location.replace(target);
  };
  $('#check-version').onclick=async()=>{
    $('#check-version').disabled=true;
    status.textContent='正在检查笔记版本…';
    try{
      const res=await fetch('library.js?check='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!res.ok)throw Error();
      const data=JSON.parse((await res.text()).trim().slice('window.NOTE_LIBRARY='.length,-1));
      if(!data.version)throw Error();
      reload.hidden=data.version===version;
      status.textContent=reload.hidden?'已是最新版本。':'发现新版，共 '+data.notes.length+' 篇笔记。';
    }catch{status.textContent='检查失败，请确认网络或本地服务正常后重试。'}
    finally{$('#check-version').disabled=false}
  };
  let poll,requesting=false;
  async function job(action='status'){
    if(requesting)return;
    clearTimeout(poll);
    requesting=true;
    const buttons=updates.querySelectorAll('button:not([data-close])');
    buttons.forEach(b=>b.disabled=true);
    let running=false;
    try{
      const res=await fetch('/manage/'+action,{method:action==='status'?'GET':'POST',headers:{'X-Notebook':'manage'},signal:AbortSignal.timeout(10000)});
      if(!res.ok&&res.status!==409)throw Error();
      const state=await res.json();
      $('#local-controls').hidden=false;
      $('#manage-help').hidden=true;
      running=state.phase==='running';
      const live=state.mode==='publish', done=state.phase==='done';
      $('#visit-site').hidden=!(live&&done);
      status.textContent=({idle:'本机服务已连接。',running:live?'正在发布，请保持服务窗口开启…':'正在生成本地预览…',failed:'更新未完成，请查看更新记录。',done:live?'已发布并通过线上验证。':'预览已生成，请查看变更记录。'})[state.phase];
      const log=$('#job-log'),details=$('#job-details');
      details.hidden=!state.log;
      if(log.textContent!==state.log){
        log.textContent=state.log;details.open=true;log.scrollTop=log.scrollHeight;
      }
      if(done)reload.hidden=false;
      if(running&&updates.open)poll=setTimeout(()=>job(),1000);
    }catch{
      status.textContent='无法连接本机管理服务，请重新启动「本地预览.cmd」。';
      $('#local-controls').hidden=true;$('#manage-help').hidden=false;
    }finally{requesting=false;buttons.forEach(b=>b.disabled=running)}
  }
  $('#generate-local').onclick=()=>job('preview');
  $('#publish-site').onclick=()=>{
    if(confirm('确认将当前收录的笔记、配图和搜索索引发布到公开网站？已移出的笔记也会从新版中移除。'))job('publish');
  };
  $('#update-button').onclick=()=>{
    closeRails();updates.showModal();
    if(local)job();
    else if(offline)status.textContent='离线文件可通过本机管理页更新。';
    else $('#check-version').click();
  };
  if(local&&new URLSearchParams(location.search).has('manage'))$('#update-button').click();
})();
