/* Applied in <head> to avoid a light flash while loading the night palette. */
'use strict';
window.ReaderTheme = (() => {
  const root = document.documentElement;
  const os = matchMedia('(prefers-color-scheme: dark)');
  const key = 'tang.study.theme.1';
  const palettes = {
    forest:['青苔', ['#4b6548','#f8f5ee','#302f2a','#41693e'], ['#223c32','#19221e','#e1e6da','#a1cea0']],
    sea:   ['青瓷', ['#366b70','#f3f8f7','#253638','#176e70'], ['#19363d','#162328','#deebe9','#89d4d3']],
    blue:  ['远山', ['#405a80','#f5f7fb','#283344','#355d96'], ['#203554','#181f2e','#e0e6ef','#9bbfed']],
    earth: ['栗茶', ['#84543f','#fbf4ea','#41312a','#964c30'], ['#483125','#2b211c','#f1e1d5','#ecb487']],
    lilac: ['藤萝', ['#6e5c84','#faf6fd','#382f42','#705295'], ['#3d3352','#231d2e','#ede4f5','#ccb3f0']],
    ink:   ['水墨', ['#373c40','#fafafa','#282828','#374d5a'], ['#252628','#18191a','#e9e9e9','#b9d6ed']]
  };
  const fields = {header:'导航栏',paper:'页面背景',ink:'正文',accent:'链接与选中'};
  const sliders = {size:['正文字号',14,24,1,'px'], leading:['行距',1.4,2.4,.05,''], width:['正文宽度',560,1080,20,'px']};
  const defaults=()=>({name:'forest',mode:'light',font:'serif',size:17,leading:1.9,width:780,title:'小唐的学习笔记',art:true,colors:{light:{},dark:{}}});
  const colorRe=/^#[a-f\d]{6}$/i;
  const modes=['light','dark','system'];
  const fonts=['serif','sans','kai'];
  function validate(value) {
    if(!value||!Object.hasOwn(palettes,value.name)||!modes.includes(value.mode)||!fonts.includes(value.font))throw Error('主题格式无效');
    const next=defaults();
    for(const field of ['name','mode','font'])next[field]=value[field];
    for(const [name,[,lo,hi]] of Object.entries(sliders)) {
      if(!Number.isFinite(value[name])||value[name]<lo||value[name]>hi)throw Error('排版数值超出范围');
      next[name]=value[name];
    }
    for(const mode of ['light','dark'])for(const field in fields) {
      const color=value.colors?.[mode]?.[field];
      if(typeof color==='string'&&colorRe.test(color))next.colors[mode][field]=color;
    }
    if(typeof value.title==='string'&&value.title.trim())next.title=value.title.trim().slice(0,26);
    next.art=value.art!==false;
    return next;
  }
  const configured=()=>{try{return validate(window.NOTE_DEFAULT_THEME);}catch{return defaults();}};
  let state=configured();
  try {const saved=localStorage.getItem(key);if(saved)state=validate(JSON.parse(saved));}catch{}
  const current=()=>state.mode==='system'?(os.matches?'dark':'light'):state.mode;
  function values() {
    const mode=current();
    return Object.entries(fields).reduce((v,[field],i)=>{
      v[field]=state.colors[mode][field]||palettes[state.name][mode==='dark'?2:1][i];return v;
    },{});
  }
  const $=s=>document.querySelector(s);
  const lum=h=>{
    const [r,g,b]=h.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(a=>a<=.04045?a/12.92:Math.pow((a+.055)/1.055,2.4));
    return r*.2126+g*.7152+b*.0722;
  };
  const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  const onColor=h=>lum(h)>.179?'#10130f':'#ffffff';
  function apply(save=true) {
    const v=values();
    for(const [name,hex] of Object.entries(v))root.style.setProperty('--'+name,hex);
    for(const [name,[,,,,unit]] of Object.entries(sliders))root.style.setProperty('--'+name,state[name]+unit);
    root.style.setProperty('--on-header',onColor(v.header));
    root.style.setProperty('--on-accent',onColor(v.accent));
    root.style.setProperty('--read-font','var(--'+state.font+')');
    root.dataset.mode=current();
    root.classList.toggle('light-nav',onColor(v.header)!=='#ffffff');
    root.classList.toggle('no-art',!state.art);
    $('meta[name="theme-color"]').content=v.header;
    const brand=$('#site-name');
    if(brand){
      brand.textContent=state.title;
      document.title=(document.body.dataset.page||'课程笔记')+' · '+state.title;
      const dark=current()==='dark', button=$('#mode-switch');
      button.title=dark?'切换日间模式':'切换夜间模式';
      button.setAttribute('aria-label',button.title);
      button.innerHTML=window.noteUI.icon(dark?'sun':'moon');
      if($('#contrast-warning')) {
        const low=[['ink','正文'],['accent','链接']].filter(([k])=>contrast(v[k],v.paper)<4.5).map(([,s])=>s);
        $('#contrast-warning').hidden=!low.length;
        $('#contrast-warning').textContent=low.join('、')+'与页面背景的对比度偏低，建议调整颜色。';
      }
    }
    if(save)try{localStorage.setItem(key,JSON.stringify(state));}catch{window.noteUI?.toast('当前浏览器无法保存设置，本次阅读仍可使用');}
  }
  apply(false);
  function refresh() {
    const mode=current(),v=values();
    for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',String(button.dataset.mode===state.mode));
    $('#themes').innerHTML=Object.entries(palettes).map(([key,[name,light,dark]])=>{
      const [h,b,t,a]=mode==='dark'?dark:light;
      const active=state.name===key&&!Object.keys(state.colors[mode]).length;
      return `<button data-palette="${key}" aria-pressed="${active}"><span class="swatch" style="background:${b};border-top-color:${h};color:${t}"><b>Aa</b><i style="background:${a}"></i></span>${name}${active?window.noteUI.icon('check'):''}</button>`;
    }).join('');
    $('#custom-mode').textContent='当前为'+(mode==='dark'?'夜间':'日间')+'模式';
    for(const name in fields){
      $('#picker-'+name).value=v[name];$('#hex-'+name).value=v[name].toUpperCase();
    }
    for(const name in sliders){
      $('#range-'+name).value=state[name];$('#value-'+name).textContent=state[name]+sliders[name][4];
    }
    $('#font').value=state.font;$('#brand-name').value=state.title;$('#art-switch').checked=state.art;
  }
  function setMode(mode) {state.mode=mode;apply();refresh();}
  function init() {
    $('#colors').innerHTML=Object.entries(fields).map(([k,title])=>`<div class="color-row">
      <label for="picker-${k}">${title}</label><div><input type="color" id="picker-${k}" value="#ffffff"><input type="text" id="hex-${k}" aria-label="${title}十六进制色值" spellcheck="false" maxlength="7"></div>
    </div>`).join('');
    $('#sliders').innerHTML=Object.entries(sliders).map(([k,[title,min,max,step]])=>`<label class="slider-row"><span>${title}</span><input type="range" min="${min}" max="${max}" step="${step}" id="range-${k}"><output id="value-${k}" for="range-${k}"></output></label>`).join('');
    for(const name in fields) {
      const picker=$('#picker-'+name),code=$('#hex-'+name);
      const set=value=>{state.colors[current()][name]=value;apply();
        document.querySelectorAll('[data-palette]').forEach(b=>{b.setAttribute('aria-pressed','false');b.querySelector('svg')?.remove();});};
      picker.oninput=()=>{code.value=picker.value.toUpperCase();set(picker.value);};
      code.oninput=()=>{const value=code.value.replace(/^#?/,'#');if(colorRe.test(value)){picker.value=value;set(value);}};
      code.onblur=()=>{code.value=values()[name].toUpperCase();};
    }
    for(const name in sliders)$('#range-'+name).oninput=e=>{
      state[name]=+e.target.value;
      $('#value-'+name).textContent=state[name]+sliders[name][4];
      apply();
    };
    $('#font').onchange=e=>{state.font=e.target.value;apply();};
    $('#art-switch').onchange=e=>{state.art=e.target.checked;apply();};
    $('#brand-name').oninput=e=>{state.title=e.target.value.trim()||defaults().title;apply();};
    $('#brand-name').onblur=e=>{e.target.value=state.title;};
    $('#settings').addEventListener('click',ev=>{
      const b=ev.target.closest('button');
      if(!b)return;
      if(b.dataset.mode)setMode(b.dataset.mode);
      if(b.dataset.palette) {
        state.name=b.dataset.palette;state.colors[current()]={};apply();refresh();
      }
      if(b.dataset.action==='reset') {
        state=configured();apply();refresh();
        $('.import-status').textContent='已恢复默认主题和排版。';
      }
      if(b.dataset.action==='export') {
        const a=document.createElement('a');
        const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
        a.href=url;a.download='笔记主题.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
      }
      if(b.dataset.action==='import')$('#import-file').click();
    });
    $('#import-file').onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      try{
        if(file.size>16384)throw Error('文件过大');
        state=validate(JSON.parse(await file.text()));apply();refresh();
        $('.import-status').textContent='已应用导入的主题。';
      }catch{$('.import-status').textContent='未能读取主题，请选用本站导出的 JSON 文件。';}
      e.target.value='';
    };
    refresh();apply(false);
    os.addEventListener('change',()=>{if(state.mode==='system'){apply(false);refresh();}});
  }
  return {init,toggle:()=>setMode(current()==='light'?'dark':'light'),title:()=>state.title,
    open:()=>{$('.import-status').textContent='';refresh();$('#settings').showModal();}};
})();
