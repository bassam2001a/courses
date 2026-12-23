/* اختبار تحديد المستوى — نسخة تجربة (v109-dev) */
(function(){
  var P = window.PLACEMENT; if(!P || !P.questions || !P.questions.length) return;
  var KEY = 'aplus-placement-v1';
  var AREAS = ['أساسيات الهاردوير','التخزين وتثبيت ويندوز','الأعطال وأساسيات الشبكات','هاردوير الشبكات والمشاركة','الطابعات والأمان'];
  var LAST_START = 48; // لو جاوب كل حاجة صح

  var css = ''
  + '.pl-card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:16px 18px;margin:14px 0;display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap}'
  + '.pl-card .pl-ic{width:42px;height:42px;border-radius:12px;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;flex:0 0 42px;font-weight:800}'
  + '.pl-card h2{font-size:16px;margin:0 0 2px}'
  + '.pl-card p{margin:0;color:var(--muted);font-size:13px}'
  + '.pl-card .pl-last{font-size:12px;color:var(--accent);font-weight:700;margin-top:4px}'
  + '.pl-ov{position:fixed;inset:0;z-index:9999;background:rgba(6,14,22,.55);display:grid;place-items:center;padding:14px}'
  + '.pl-ov[hidden]{display:none}'
  + '.pl-box{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);width:min(560px,100%);max-height:92vh;overflow:auto;padding:18px}'
  + '.pl-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}'
  + '.pl-top b{font-size:16px}'
  + '.pl-x{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:10px;width:34px;height:34px;font-size:18px;line-height:1;cursor:pointer}'
  + '.pl-step{font-size:13px;color:var(--muted);display:flex;align-items:center;gap:8px;margin-bottom:12px}'
  + '.pl-bar{flex:1;height:8px;background:var(--line);border-radius:999px;overflow:hidden}'
  + '.pl-bar i{display:block;height:100%;background:var(--accent);width:0;transition:width .2s}'
  + '.pl-q{font-size:17px;font-weight:700;margin:0 0 14px;line-height:1.7}'
  + '.pl-opt{display:block;width:100%;text-align:right;background:var(--bg);border:1px solid var(--line);color:var(--ink);border-radius:12px;padding:12px 14px;margin:0 0 10px;font:inherit;font-size:15px;cursor:pointer}'
  + '.pl-opt:hover{border-color:var(--accent)}'
  + '.pl-opt.sel{border-color:var(--accent);background:var(--accent-soft)}'
  + '.pl-res-score{font-size:34px;font-weight:800;color:var(--accent);line-height:1.2}'
  + '.pl-res-msg{margin:6px 0 14px;font-size:15px}'
  + '.pl-start{background:var(--accent-soft);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:14px}'
  + '.pl-start b{display:block;font-size:15px;margin-bottom:2px}'
  + '.pl-start span{color:var(--muted);font-size:13px}'
  + '.pl-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}'
  + '.pl-chip{font-size:12px;border-radius:999px;padding:3px 10px;border:1px solid var(--line)}'
  + '.pl-chip.ok{background:var(--accent-soft);color:var(--accent);border-color:transparent}'
  + '.pl-chip.no{background:#fdeaea;color:#a12222;border-color:transparent}'
  + '.pl-acts{display:flex;gap:8px;flex-wrap:wrap}'
  + '.pl-btn{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:12px;padding:10px 16px;font:inherit;font-size:14px;cursor:pointer}'
  + '.pl-btn.primary{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:700}'
  + '.pl-intro{font-size:14px;color:var(--muted);margin:0 0 16px}';
  var st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);

  function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c];}); }
  function load(){ try{ return JSON.parse(localStorage.getItem(KEY)||'null'); }catch(e){ return null; } }
  function save(o){ try{ localStorage.setItem(KEY,JSON.stringify(o)); }catch(e){} }

  function recommend(answers){
    var firstWrong=-1;
    P.questions.forEach(function(q,i){ if(firstWrong<0 && answers[i]!==q.a) firstWrong=i; });
    if(firstWrong<0) return {start:LAST_START, ready:true, idx:-1};
    var q=P.questions[firstWrong];
    return {start: Math.max(1, q.n), ready:false, idx:firstWrong};
  }
  function areaState(answers){
    return AREAS.map(function(a,bi){
      var ok=true;
      for(var i=bi*2;i<bi*2+2;i++){ if(answers[i]!==P.questions[i].a) ok=false; }
      return ok;
    });
  }

  var ov=null, box=null, answers=[], step=0;

  function openOverlay(){
    answers=[]; step=0;
    if(!ov){
      ov=document.createElement('div'); ov.className='pl-ov'; ov.hidden=true;
      ov.setAttribute('role','dialog'); ov.setAttribute('aria-modal','true');
      ov.innerHTML='<div class="pl-box" id="pl-box"></div>';
      ov.addEventListener('click',function(e){ if(e.target===ov) close(); });
      document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&ov&&!ov.hidden) close(); });
      document.body.appendChild(ov);
    }
    box=ov.querySelector('#pl-box');
    ov.hidden=false;
    paintIntro();
  }
  function close(){ if(ov) ov.hidden=true; }

  function paintIntro(){
    box.innerHTML='<div class="pl-top"><b>'+esc(P.title)+'</b><button class="pl-x" type="button" aria-label="إغلاق">×</button></div>'
      +'<p class="pl-intro">'+esc(P.intro)+'</p>'
      +'<div class="pl-acts"><button class="pl-btn primary" type="button" data-act="go">يلا نبدأ</button><button class="pl-btn" type="button" data-act="close">بعدين</button></div>';
    bind();
  }
  function paintQuestion(){
    var q=P.questions[step];
    var html='<div class="pl-top"><b>'+esc(P.title)+'</b><button class="pl-x" type="button" aria-label="إغلاق">×</button></div>'
      +'<div class="pl-step"><span>سؤال '+(step+1)+' من '+P.questions.length+'</span><span class="pl-bar"><i style="width:'+Math.round(step*100/P.questions.length)+'%"></i></span></div>'
      +'<p class="pl-q">'+esc(q.q)+'</p>';
    q.o.forEach(function(op,i){ html+='<button class="pl-opt" type="button" data-o="'+i+'">'+esc(op)+'</button>'; });
    box.innerHTML=html;
    bind();
  }
  function paintResult(){
    var r=recommend(answers), ok=areaState(answers);
    var score=answers.reduce(function(s,a,i){ return s+(a===P.questions[i].a?1:0); },0);
    var l=window.APLUS?window.APLUS[r.start-1]:null;
    var msg = r.ready
      ? 'جاوبت كل حاجة صح. مش محتاج تبدأ من الأول — راجع من الدرس '+LAST_START+' وتعدّي على الامتحان.'
      : 'أول حاجة فوتتها كانت في الدرس '+P.questions[r.idx].n+' — ابدأ من هناك وهتلاقي اللي بعده أسهل.';
    var html='<div class="pl-top"><b>النتيجة</b><button class="pl-x" type="button" aria-label="إغلاق">×</button></div>'
      +'<div class="pl-res-score"><span dir="ltr">'+score+' / '+P.questions.length+'</span></div>'
      +'<p class="pl-res-msg">'+esc(msg)+'</p>'
      +'<div class="pl-start"><b>ابدأ من الدرس '+r.start+(l?' — '+esc(l.title):'')+'</b><span>'+(r.ready?'مراجعة سريعة قبل الامتحان':'الدرس ده هو أول نقطة محتاجة تركيز')+'</span></div>'
      +'<div class="pl-chips">'+AREAS.map(function(a,i){ return '<span class="pl-chip '+(ok[i]?'ok':'no')+'">'+esc(a)+(ok[i]?' ✓':' ✗')+'</span>'; }).join('')+'</div>'
      +'<div class="pl-acts"><button class="pl-btn primary" type="button" data-act="open" data-n="'+r.start+'">افتح الدرس '+r.start+'</button>'
      +'<button class="pl-btn" type="button" data-act="again">أعد الاختبار</button>'
      +'<button class="pl-btn" type="button" data-act="close">اقفل</button></div>';
    box.innerHTML=html;
    save({score:score, total:P.questions.length, start:r.start, at:Date.now()});
    paintCard();
    bind();
  }

  function bind(){
    var x=box.querySelector('.pl-x'); if(x) x.addEventListener('click',close);
    var go=box.querySelector('[data-act=go]'); if(go) go.addEventListener('click',function(){ step=0; answers=[]; paintQuestion(); });
    var ag=box.querySelector('[data-act=again]'); if(ag) ag.addEventListener('click',function(){ step=0; answers=[]; paintQuestion(); });
    var cl=box.querySelector('[data-act=close]'); if(cl) cl.addEventListener('click',close);
    var op=box.querySelector('[data-act=open]'); if(op) op.addEventListener('click',function(){
      var n=parseInt(op.getAttribute('data-n'),10), l=window.APLUS&&window.APLUS[n-1];
      close();
      if(!l) return;
      var ttl=document.querySelector('#list [data-id="'+l.id+'"] .ttl');
      if(ttl){ ttl.click(); } else { location.href='aplus.html#l'+n; }
    });
    Array.prototype.forEach.call(box.querySelectorAll('.pl-opt'), function(b){
      b.addEventListener('click',function(){
        answers[step]=parseInt(b.getAttribute('data-o'),10);
        b.classList.add('sel');
        setTimeout(function(){ step++; if(step>=P.questions.length) paintResult(); else paintQuestion(); },160);
      });
    });
  }

  var card=null;
  function paintCard(){
    if(!card){
      card=document.createElement('div'); card.className='pl-card';
      var anchor=document.querySelector('.wrap .toolbar');
      if(anchor && anchor.parentNode) anchor.parentNode.insertBefore(card, anchor);
      else document.querySelector('.wrap').appendChild(card);
    }
    var last=load();
    card.innerHTML='<div style="display:flex;gap:12px;align-items:center">'
      +'<span class="pl-ic">؟</span><div><h2>'+esc(P.title)+'</h2><p>١٠ أسئلة في دقيقتين تقولك تبدأ من أنهي درس بدل ما تلف الكورس كله.</p>'
      +(last?'<div class="pl-last">آخر نتيجة: <span dir="ltr">'+last.score+'/'+last.total+'</span> — ابدأ من الدرس '+last.start+'</div>':'')
      +'</div></div>'
      +'<button class="pl-btn primary" type="button" data-act="start">'+(last?'أعد الاختبار':'ابدأ الاختبار')+'</button>';
    card.querySelector('[data-act=start]').addEventListener('click',openOverlay);
  }

  function boot(){ paintCard(); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
})();
