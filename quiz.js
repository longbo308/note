'use strict';
(function (host) {
  const kind={'multiple-choice':'单选','multiple-select':'多选','true-false':'判断',numeric:'数值',reorder:'排序'};
  const key=id=>'tang.study.quiz.'+id;
  function score(q,answer) {
    if(answer==null)return false;
    if(q.type==='numeric') {
      const s=String(answer).trim();
      return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s)&&Number.isFinite(+s)&&Math.abs(+s-Number(q.answer))<=q.tolerance;
    }
    if(q.type==='multiple-select')return Array.isArray(answer)&&q.answer.length===answer.length&&q.answer.every(id=>answer.includes(id));
    if(q.type==='reorder')return Array.isArray(answer)&&q.answer.length===answer.length&&q.answer.every((id,i)=>answer[i]===id);
    return String(q.answer)===String(answer);
  }
  function totals(quiz,answers){
    const max=quiz.questions.reduce((n,q)=>n+q.points,0);
    const earned=quiz.questions.reduce((n,q)=>n+(score(q,answers[q.id])?q.points:0),0);
    return {earned,max,percent:Math.round(earned*100/max),passed:earned*100>=quiz.pass*max};
  }
  function status(id){return host.noteUI.read(key(id),{});}
  function mount(container,quiz) {
    const {icon,escape:esc,write}=host.noteUI;
    const saved=quiz.save?status(quiz.id):{};
    let answers=saved.answers||{}, done=!!saved.done;
    let pos=Math.min(saved.pos||0,quiz.questions.length-1);
    const answerList=q=>q.options.map(([id])=>id);
    const order=q=>Array.isArray(answers[q.id])?answers[q.id].filter(id=>answerList(q).includes(id)):answerList(q);
    const answered=q=>Array.isArray(answers[q.id])?answers[q.id].length>0:String(answers[q.id]??'').trim().length>0;
    const count=()=>quiz.questions.filter(answered).length;
    function persist() {
      const record={done,answers,pos,filled:count(),...(done?totals(quiz,answers):{})};
      if(quiz.save)write(key(quiz.id),record);
      const progress=container.querySelector('.q-progress');
      if(progress&&!done)progress.textContent='已答 '+count()+' / '+quiz.questions.length;
    }
    function choices(q,i) {
      const a=answers[q.id],off=done?' disabled':'';
      if(q.type==='numeric')
        return `<input type="text" inputmode="decimal" class="numeric" aria-label="第 ${i+1} 题数值答案" placeholder="输入数值" value="${esc(a??'')}"${off}>`;
      if(q.type==='reorder')return order(q).map((id,k,items)=>`<div class="order-option"><span>${k+1}. ${q.options.find(o=>o[0]===id)[1]}</span>
        <button data-move="-1" data-at="${k}" aria-label="第 ${k+1} 项上移" ${!k||done?'disabled':''}>${icon('arrow-up')}</button>
        <button data-move="1" data-at="${k}" aria-label="第 ${k+1} 项下移" ${k===items.length-1||done?'disabled':''}>${icon('arrow-up')}</button></div>`).join('');
      const multi=q.type==='multiple-select';
      return q.options.map(([id,text],j)=>{
        const selected=multi?Array.isArray(a)&&a.includes(id):a===id;
        const correct=multi?q.answer.includes(id):q.answer===id;
        return `<label class="choice ${done?(correct?'right-answer':selected?'bad-answer':''):''}">
          <input type="${multi?'checkbox':'radio'}" name="${esc(quiz.id+'-'+q.id)}" value="${esc(id)}"${selected?' checked':''}${off}>
          <span>${q.type==='true-false'?'':String.fromCharCode(65+j)+'. '}${text}</span></label>`;
      }).join('');
    }
    function solution(q) {
      if(!done)return '';
      const good=score(q,answers[q.id]);
      const expected=q.type==='numeric'?esc(q.answer):[].concat(q.answer).map(id=> {
        const i=answerList(q).indexOf(id);
        return q.type==='true-false'||q.type==='reorder'?q.options[i][1]:String.fromCharCode(65+i);
      }).join(q.type==='reorder'?' → ':'、');
      return `<div class="solution ${good?'good':'bad'}"><strong>${icon(good?'circle-check':'circle-x')}${good?'回答正确':answered(q)?'回答有误':'未作答'}</strong>　参考答案为 ${expected}${q.explanation?'<p>'+q.explanation+'</p>':''}</div>`;
    }
    function render() {
      const list=quiz.questions, step=quiz.step&&!done;
      const {earned,max,percent,passed}=totals(quiz,answers);
      container.innerHTML=`<div class="quiz-head">${icon('list-checks')}<strong>${esc(quiz.title)}</strong>
        <small class="q-progress">${done?earned+' / '+max+' 分':'已答 '+count()+' / '+list.length}</small></div>
        ${done?`<div class="quiz-total" role="status">${passed?'已通过':'建议再练'} · 得分 ${percent}%　<span>通过线 ${quiz.pass}%</span></div>`:''}
        ${list.map((q,i)=>step&&pos!==i?'':`<div class="question" data-index="${i}">
        <div class="q-prompt"><span class="q-kind">${i+1} · ${kind[q.type]}</span>${q.prompt}</div>
        <div class="choices">${choices(q,i)}</div>${solution(q)}</div>`).join('')}
        <div class="quiz-actions">
          ${step?`<span>第 ${pos+1} / ${list.length} 题</span><button class="plain-btn" data-test="prev" ${pos?'':'disabled'}>上一题</button>`:`<span>${list.length} 题 · ${quiz.pass}% 通过</span>`}
          ${done?'<button class="primary" data-test="again">重新作答</button>':step&&pos<list.length-1?'<button class="primary" data-test="next">下一题</button>':'<button class="primary" data-test="submit">提交答案</button>'}
        </div>`;
    }
    container.addEventListener('input',e=>{
      const field=e.target, wrap=field.closest('.question');if(!wrap||done)return;
      const q=quiz.questions[+wrap.dataset.index];
      answers[q.id]=q.type==='multiple-select'?[...wrap.querySelectorAll('input:checked')].map(el=>el.value):field.value;
      persist();
    });
    container.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      if(b.hasAttribute('data-move')) {
        const q=quiz.questions[+b.closest('.question').dataset.index];
        const ids=order(q),at=+b.dataset.at,other=at+(+b.dataset.move);
        [ids[at],ids[other]]=[ids[other],ids[at]];answers[q.id]=ids;persist();render();return;
      }
      switch(b.dataset.test) {
        case 'prev':pos--;break;
        case 'next':pos++;break;
        case 'submit':done=true;break;
        case 'again':answers={};pos=0;done=false;break;
        default:return;
      }
      persist();render();container.scrollIntoView({block:'start'});
    });
    render();
  }
  host.NotebookQuiz={mount,score,totals,status};
})(typeof window==='undefined'?globalThis:window);
