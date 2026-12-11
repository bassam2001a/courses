(function(){
  var KEY_R='aplus-resume-v1', KEY_P='aplus-progress-v1', KEY_N='aplus-notes-v1', KEY_Q='aplus-quiz-v1';
  var COURSE = window.COURSE || {key:'aplus',title:'CompTIA A+',file:'A+'};
  var data = window.COURSE_DATA || window.APLUS || [], QUIZ = window.QUIZ || {}, PASS = 60;
  var progress = {}, notes = {}, quiz = {}, resume = {last:null,pos:{}};
  try{ var rr=JSON.parse(localStorage.getItem(KEY_R)||'null'); if(rr&&rr.pos) resume=rr; }catch(e){}
  var saveR=function(){ try{localStorage.setItem(KEY_R,JSON.stringify(resume));}catch(e){} if(window.AplusSync)AplusSync.dirty(); };
  var KEY_LO='aplus-lastopen-v1';
  function markOpen(l){
    try{
      localStorage.setItem(KEY_LO, JSON.stringify({
        key:COURSE.key, title:COURSE.title,
        page:(location.pathname.split('/').pop()||'index.html'),
        id:l.id, lt:cleanTitle(l), ts:Date.now()
      }));
    }catch(e){}
  }
  var YT_RE=/(?:^|\|\s*)(\d{1,2})\s*-\s*/;
  function ytNum(l){ var m=YT_RE.exec(l.title); return m?m[1]:null; }
  function numLabel(l){ if(l.num) return l.num; var y=ytNum(l); return y?pad(+y):'مقدمة '+l.n; }
  function cleanTitle(l){ if(l.num) return l.title; return ytNum(l)?l.title.replace(YT_RE,'').trim():l.title; }
  function getLast(){ return COURSE.key==='aplus'?resume.last:(resume.lastBy&&resume.lastBy[COURSE.key])||null; }
  function setLast(id){ if(COURSE.key==='aplus') resume.last=id; else { resume.lastBy=resume.lastBy||{}; resume.lastBy[COURSE.key]=id; } }
  var clock=function(s){ s=Math.max(0,Math.floor(s)); var h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=s%60; return (h?h+':'+pad(m):m)+':'+pad(x); };
  try{ progress = JSON.parse(localStorage.getItem(KEY_P)||'{}')||{}; }catch(e){ progress={}; }
  try{ notes = JSON.parse(localStorage.getItem(KEY_N)||'{}')||{}; }catch(e){ notes={}; }
  try{ quiz = JSON.parse(localStorage.getItem(KEY_Q)||'{}')||{}; }catch(e){ quiz={}; }
  var saveP=function(){ try{localStorage.setItem(KEY_P,JSON.stringify(progress));}catch(e){} if(window.AplusSync)AplusSync.dirty(); };
  var saveN=function(){ try{localStorage.setItem(KEY_N,JSON.stringify(notes));}catch(e){} if(window.AplusSync)AplusSync.dirty(); };
  var saveQ=function(){ try{localStorage.setItem(KEY_Q,JSON.stringify(quiz));}catch(e){} if(window.AplusSync)AplusSync.dirty(); };
  var fmt=function(s){ var m=Math.round(s/60); if(m<60) return m+' د'; var h=Math.floor(m/60), r=m%60; return h+' س'+(r?' '+r+' د':''); };
  var pad=function(n){ return n<10?('0'+n):(''+n); };
  var iso=function(s){ return String(s).replace(/[A-Za-z][A-Za-z0-9+.#\-\/]*(?: [A-Za-z0-9][A-Za-z0-9+.#\-\/]*)*/g, function(m){ return '\u2066'+m+'\u2069'; }); };
  var esc=function(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };

  var list=document.getElementById('list'), q=document.getElementById('q');
  var fill=document.getElementById('fill'), cnt=document.getElementById('cnt'), pct=document.getElementById('pct');
  var flashEl=document.getElementById('flash');
  var winStart=0, filter='all', flash='', lastResult={id:null,html:''};

  function passed(id){ return !!(quiz[id] && quiz[id].passed); }
  function lockedAt(i){ if(i<=0) return false; var prev=data[i-1]; return !!(QUIZ[prev.id] && !passed(prev.id)); }
  function counts(){ var d=0; data.forEach(function(l){ if(progress[l.id]) d++; }); return {d:d,t:data.length}; }
  function paintProgress(){
    var c=counts(), p=c.t? Math.round(c.d*100/c.t):0, left=document.getElementById('left');
    fill.style.width=p+'%'; cnt.textContent='خلصت '+c.d+' من '+c.t; pct.textContent=p+'%';
    if(left) left.textContent='باقي '+(c.t-c.d)+' درس';
    var mv=document.getElementById('mv-chips');
    if(mv&&window.Motiv){ var a=[]; var st=Motiv.streak(), ms=Motiv.milestone(p); if(st) a.push('<span class="mchip">'+esc(st)+'</span>'); if(ms) a.push('<span class="mnote">'+esc(ms)+'</span>'); mv.innerHTML=a.join(''); mv.hidden=!a.length; }
  }
  function setFlash(msg){ flash=msg; if(flashEl){ flashEl.textContent=msg; flashEl.hidden=!msg; } }

  var ytp=null, ytReady=false, curLesson=null, pending=null, tick=null, apiLoading=false;
  /* ---- v81: video speed (0.75x .. 2x), remembered per device ---- */
  var RATE_K='aplus-rate-v1', RATES=[0.75,1,1.25,1.5,1.75,2], rate=1;
  try{ var rv=+localStorage.getItem(RATE_K); if(rv>=0.5&&rv<=2) rate=rv; }catch(e){}
  function paintSpeed(){
    var row=document.getElementById('speed'); if(!row) return;
    Array.prototype.forEach.call(row.querySelectorAll('.sp'),function(b){ b.setAttribute('aria-pressed', String(+b.getAttribute('data-r')===rate)); });
  }
  function applyRate(r,persist){
    rate=r;
    var v=document.getElementById('mv'); if(v&&!v.hidden){ try{ v.playbackRate=r; }catch(e){} }
    try{ if(ytp&&ytReady&&ytp.setPlaybackRate) ytp.setPlaybackRate(r); }catch(e){}
    if(persist!==false){ try{ localStorage.setItem(RATE_K,String(r)); }catch(e){} }
    paintSpeed();
  }
  function buildSpeed(){
    var pl=document.getElementById('player'); if(!pl||document.getElementById('speed')) return;
    var row=document.createElement('div'); row.className='speed'; row.id='speed';
    row.setAttribute('role','group'); row.setAttribute('aria-label','سرعة الفيديو');
    var l=document.createElement('span'); l.className='speed-l'; l.textContent='السرعة'; row.appendChild(l);
    RATES.forEach(function(r){
      var b=document.createElement('button'); b.type='button'; b.className='sp'; b.setAttribute('data-r',String(r));
      b.textContent=r+'×'; b.setAttribute('aria-label','سرعة '+r);
      b.addEventListener('click',function(){ applyRate(r); });
      row.appendChild(b);
    });
    var bar=pl.querySelector('.player-bar');
    if(bar&&bar.parentNode===pl) bar.insertAdjacentElement('afterend',row); else pl.appendChild(row);
    var mv0=document.getElementById('mv');
    if(mv0){ mv0.addEventListener('loadedmetadata',function(){ try{ mv0.playbackRate=rate; }catch(e){} }); mv0.addEventListener('play',function(){ try{ mv0.playbackRate=rate; }catch(e){} }); }
    paintSpeed();
  }
  window.AplusRate=applyRate;
  window.AplusIsPlaying=function(){ try{ if(ytp&&ytReady&&ytp.getPlayerState&&ytp.getPlayerState()===1) return true; }catch(e){} var m=document.getElementById('mv'); return !!(m&&!m.hidden&&!m.paused&&!m.ended); };
  /* v84: the study session (assets/vtimer.js) stops the lesson when a study phase ends */
  window.addEventListener('aplus-timer-pause',function(){ try{ if(ytp&&ytReady&&ytp.pauseVideo) ytp.pauseVideo(); }catch(e){} });
  function byId(id){ for(var i=0;i<data.length;i++) if(data[i].id===id) return data[i]; return null; }
  function savePos(){
    if(window.AplusMedia&&AplusMedia.active()) return;
    if(!ytp||!ytReady||!curLesson||!ytp.getCurrentTime) return;
    var t=0; try{ t=ytp.getCurrentTime()||0; }catch(e){ return; }
    if(t<3) return;
    resume.pos[curLesson.id]=Math.floor(t); setLast(curLesson.id); resume.ts=Date.now(); saveR();
  }
  function onState(ev){
    if(ev.data===1){ if(!tick) tick=setInterval(function(){ savePos(); paintResume(); },4000); applyRate(rate,false); }
    else { if(tick){ clearInterval(tick); tick=null; } if(ev.data===2) { savePos(); paintResume(); } }
    if(ev.data===0 && curLesson){
      resume.pos[curLesson.id]=0; var i=data.indexOf(curLesson); setLast((data[i+1]||curLesson).id); saveR(); paintResume(); render();
    }
  }
  function ensureApi(cb){
    if(window.YT && YT.Player){ cb(); return; }
    var prev=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=function(){ if(prev) prev(); cb(); };
    if(!apiLoading){ apiLoading=true; var sc=document.createElement('script'); sc.src='https://www.youtube.com/iframe_api'; document.head.appendChild(sc); }
  }
  var QUIZ_GATE_ON=(window.QUIZ_GATE_ENFORCE===true); /* OFF by default: all videos open. Set window.QUIZ_GATE_ENFORCE=true (e.g. in data/media.js) to require passing the previous lesson's quiz again */
  function gatedBy(l){ if(!QUIZ_GATE_ON) return null; var i=data.indexOf(l); if(i<=0) return null; var p=data[i-1]; return (window.QUIZ_GATE&&QUIZ_GATE[p.id]&&QUIZ[p.id]&&!passed(p.id))?p:null; }
  function paintPlayerQuiz(l){
    var pq=document.getElementById('p-quiz'); if(!pq) return;
    pq.innerHTML=''; if(!QUIZ[l.id]) return;
    var b=document.createElement('button'); b.type='button'; b.className='btn primary'; b.textContent='حل الاختبار';
    var box=buildQuiz(pq,l,true);
    b.addEventListener('click',function(){ box.hidden=!box.hidden; if(!box.hidden) box.scrollIntoView({behavior:'smooth',block:'center'}); });
    pq.insertBefore(b,pq.firstChild);
  }
  function closePlayer(){
    var pl=document.getElementById('player'); if(!pl||pl.hidden) return false;
    try{ if(ytp&&ytReady&&ytp.pauseVideo) ytp.pauseVideo(); }catch(e){}
    try{ if(window.AplusMedia) AplusMedia.hide(curLesson); }catch(e){}
    pl.hidden=true; paintResume();
    return true;
  }
  function play(l, startAt){
    var gp=gatedBy(l);
    if(gp){
      setFlash('الأول اتفرج على «'+gp.title+'» وحل اختباره عشان الدرس ده يتفتح.');
      var gb=list.querySelector('[data-id="'+gp.id+'"] .quiz');
      if(gb){ gb.hidden=false; gb.scrollIntoView({behavior:'smooth',block:'center'}); }
      return;
    }
    var pl=document.getElementById('player'); if(!pl) return;
    if(curLesson && curLesson!==l) savePos();
    pl.hidden=false;
    try{ if(history&&history.pushState&&!(history.state&&history.state.player)) history.pushState({player:1},''); }catch(e){}
    if(startAt==null) startAt=resume.pos[l.id]||0;
    if(startAt>0 && l.dur && startAt>l.dur-15) startAt=0;
    curLesson=l; setLast(l.id); saveR(); markOpen(l);
    winStart=data.indexOf(l); render(); paintPlayerQuiz(l);
    document.getElementById('p-title').textContent=numLabel(l)+' · '+cleanTitle(l);
    document.getElementById('p-open').href='https://www.youtube.com/watch?v='+l.id+(startAt?'&t='+startAt+'s':'');
    if(window.matchMedia&&matchMedia('(max-width:1023px)').matches){ window.scrollTo(0,0); setTimeout(function(){ window.scrollTo(0,0); },60); }
    else pl.scrollIntoView({behavior:'smooth',block:'start'});
    if(window.AplusMedia){
      if(AplusMedia.canPlay(l)){
        try{ if(ytp&&ytReady&&ytp.pauseVideo) ytp.pauseVideo(); }catch(e){}
        AplusMedia.play(l,startAt,{
          save:function(t){ if(t<3) return; resume.pos[l.id]=Math.floor(t); setLast(l.id); resume.ts=Date.now(); saveR(); markOpen(l); paintResume(); var o=document.getElementById('p-open'); if(o) o.href='https://www.youtube.com/watch?v='+l.id+'&t='+Math.floor(t)+'s'; },
          end:function(){ resume.pos[l.id]=0; var i=data.indexOf(l); setLast((data[i+1]||l).id); saveR(); paintResume(); render(); }
        });
        paintResume(); return;
      }
      AplusMedia.hide(l);
    }
    ensureApi(function(){
      if(ytp && ytReady){ ytp.loadVideoById({videoId:l.id,startSeconds:startAt}); return; }
      if(ytp){ pending={id:l.id,t:startAt}; return; }
      ytp=new YT.Player('yt',{host:'https://www.youtube-nocookie.com',videoId:l.id,
        playerVars:{rel:0,autoplay:1,start:startAt,playsinline:1,enablejsapi:1,origin:location.origin},
        events:{onReady:function(){ ytReady=true; if(pending){ ytp.loadVideoById({videoId:pending.id,startSeconds:pending.t}); pending=null; } },onStateChange:onState}});
    });
    paintResume();
  }
  window.addEventListener('pagehide', savePos);
  document.addEventListener('visibilitychange', function(){ if(document.hidden) savePos(); });

  function paintResume(){
    var box=document.getElementById('resume'); if(!box) return;
    var l=getLast()&&byId(getLast());
    if(!l){ box.hidden=true; return; }
    var t=resume.pos[l.id]||0;
    box.hidden=false;
    box.innerHTML='<div><b>آخر درس وقفت عنده</b><br><span class="rs-line"><span class="num">'+numLabel(l)+'</span><span class="rs-t" dir="'+(/^[A-Za-z0-9]/.test(cleanTitle(l))?'ltr':'rtl')+'">'+esc(cleanTitle(l))+'</span></span><br><span class="at">'+(t>0?'وقفت عند '+clock(t)+' من '+clock(l.dur):'ابدأ من أول الدرس')+'</span></div><button class="btn primary" type="button">'+(t>0?'كمّل من '+clock(t):'ابدأ الدرس')+'</button>';
    box.querySelector('button').onclick=function(){ play(l); };
  }

  function buildQuiz(li, l, inPlayer){
    var box=document.createElement('div'); box.className='quiz'; box.hidden=true;
    var qs=QUIZ[l.id].q, gate=QUIZ_GATE_ON&&!!(window.QUIZ_GATE&&QUIZ_GATE[l.id]), nxt=data[data.indexOf(l)+1];
    var step=0, answers=[];
    function note(){ var qn=qs.length+(qs.length>10?' سؤال':' أسئلة'); return '<p class="quiz-note">'+qn+(COURSE.topicQuiz?' على موضوع الدرس (مش من كلام المدرّس بالحرف). ':' من ملخص الدرس. ')+'اضغط على الإجابة وهتنقل للسؤال اللي بعده. لازم '+PASS+'% ('+Math.ceil(qs.length*PASS/100)+' من '+qs.length+')'+(gate&&nxt?' عشان يتفتح الدرس اللي بعده وتقدر تعلّم الدرس ده «خلصت».':' عشان تقدر تعلّم الدرس ده «خلصت».')+'</p>'; }
    function showResult(){
      var correct=0, detail='';
      qs.forEach(function(item, i){
        if(answers[i]===item.a) correct++;
        else detail+='<div class="why"><b>س'+(i+1)+':</b> الصح «'+esc(iso(item.o[item.a]))+'» — '+esc(iso(item.w))+'</div>';
      });
      var score=Math.round(correct*100/qs.length), pass=score>=PASS;
      var prevBest=(quiz[l.id]&&quiz[l.id].score)||0;
      quiz[l.id]={score:Math.max(score,prevBest), passed:passed(l.id)||pass};
      saveQ();
      if(pass && !progress[l.id]){ progress[l.id]=true; saveP(); paintProgress(); }
      var html='<div class="res"><b class="'+(pass?'ok':'no')+'">'+score+'% ('+correct+' من '+qs.length+') — '+(pass?'نجحت':'لسه')+'</b>'+detail+'</div>'+
        '<div class="quiz-actions"><button class="btn" type="button" data-act="retry">'+(pass?'أعد الاختبار':'جرّب تاني')+'</button>'+(nxt?'<button class="btn primary" type="button" data-act="next"'+((pass||!gate)?'':' disabled')+'>الدرس التالي ←</button>':'')+'</div>';
      lastResult={id:l.id, html:html};
      box.innerHTML=html;
      bindRes();
      if(pass){
        setFlash(window.Motiv?Motiv.quiz(score):'نجحت بـ'+score+'%');
        render();
        if(!inPlayer){ var again=list.querySelector('[data-id="'+l.id+'"] .quiz'); if(again){ again.hidden=false; } }
      }
    }
    function bindRes(){
      var rb=box.querySelector('[data-act=retry]'); if(rb) rb.addEventListener('click', function(){ step=0; answers=[]; lastResult={id:null,html:''}; paint(); });
      var nb=box.querySelector('[data-act=next]'); if(nb) nb.addEventListener('click', function(){ if(nb.disabled) return; play(nxt); });
    }
    function paint(){
      var item=qs[step];
      var html=note()+'<div class="q"><div class="qstep">سؤال '+(step+1)+' من '+qs.length+'<span class="qbar"><i style="width:'+Math.round(step*100/qs.length)+'%"></i></span></div><p>'+esc(iso(item.q))+'</p>';
      item.o.forEach(function(op, oi){ html+='<button type="button" class="qopt" data-o="'+oi+'">'+esc(iso(op))+'</button>'; });
      html+='</div>';
      box.innerHTML=html;
      Array.prototype.forEach.call(box.querySelectorAll('.qopt'), function(b){
        b.addEventListener('click', function(){
          answers[step]=parseInt(b.getAttribute('data-o'),10);
          b.classList.add('sel');
          setTimeout(function(){ step++; if(step>=qs.length) showResult(); else paint(); },180);
        });
      });
    }
    if(lastResult.id===l.id){ box.innerHTML=lastResult.html; bindRes(); }
    else paint();
    li.appendChild(box);
    return box;
  }

  function render(){
    var term=(q.value||'').trim().toLowerCase();
    list.innerHTML=''; var shown=0;
    setFlash(flash);
    var vf=(winStart>0&&!term&&filter==='all')?winStart:0, prevDone=false;
    data.forEach(function(l, i){
      if(i<vf) return;
      if(vf>0&&!prevDone){ prevDone=true; var pr=document.createElement('li'); pr.className='prevrow'; pr.innerHTML='<button type="button" class="btn">الدروس السابقة ('+Math.min(5,vf)+')</button>'; pr.querySelector('button').addEventListener('click',function(){ winStart=Math.max(0,winStart-5); render(); }); list.appendChild(pr); }
      if(filter==='done' && !progress[l.id]) return;
      if(filter==='todo' && progress[l.id]) return;
      if(term && l.title.toLowerCase().indexOf(term)===-1) return;
      shown++;
      var qz=QUIZ[l.id], qp=passed(l.id);
      var needPass = !!qz && !qp;
      var li=document.createElement('li');
      li.className='lesson'+(progress[l.id]?' done':'')+((curLesson&&curLesson===l&&vf>0)?' now':'');
      li.setAttribute('data-id', l.id);
      var hasNote=!!(notes[l.id]&&notes[l.id].trim());
      var thumb='<img class="thumb" loading="lazy" decoding="async" alt="" width="84" height="47" src="https://i.ytimg.com/vi/'+l.id+'/mqdefault.jpg" onerror="this.style.visibility=\'hidden\'">';
      li.innerHTML =
        '<div class="row">'+
          '<input type="checkbox" aria-label="خلصت الدرس" '+(progress[l.id]?'checked':'')+(needPass?' disabled':'')+'>'+
          thumb+
          '<div class="mid">'+
            '<div class="ttl-line"><span class="num">'+numLabel(l)+'</span>'+
            '<a class="ttl" dir="'+(/^[A-Za-z0-9]/.test(cleanTitle(l))?'ltr':'rtl')+'" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v='+l.id+'">'+esc(cleanTitle(l))+'</a>'+
            '</div>'+
            '<div class="meta">'+
              '<span class="dur">'+fmt(l.dur)+'</span>'+(function(){var z=(window.AplusMedia&&AplusMedia.ghSize)?AplusMedia.ghSize(l):'';return z?'<span class="sz">'+z+'</span>':'';})()+((resume.pos[l.id]>0)?'<button class="resume-btn" type="button">كمّل من '+clock(resume.pos[l.id])+'</button>':'')+
              '<button class="note-btn'+(hasNote?' has':'')+'" type="button">ملاحظة</button>'+
              ((window.AplusMedia&&AplusMedia.hasPdf(l))?'<button class="pdf-btn" type="button">PDF</button>':'')+
              '<button type="button" class="ob ob-v" data-k="v"></button>'+((window.AplusMedia&&AplusMedia.hasPdf(l))?'<span class="ob ob-p" data-k="p"></span>':'')+
              (qz?'<button class="quiz-btn'+(qp?' pass':'')+'" type="button">'+(qp?'اختبار · ناجح':'اختبار')+'</button>':'')+
            '</div>'+
            (gatedBy(l)?'<div class="lock">اتفرج على الدرس اللي قبله وحل اختباره الأول.</div>':'')+''+
          '</div>'+
        '</div>'+
        '<div class="note-box" hidden><textarea placeholder="اكتب ملاحظاتك على الدرس ده…">'+esc(notes[l.id]||'')+'</textarea></div>';
      var rb=li.querySelector('.resume-btn'); if(rb) rb.addEventListener('click',function(){ play(l); });
      li.querySelector('.ttl').addEventListener('click', function(ev){ ev.preventDefault(); play(l); });
      var pb=li.querySelector('.pdf-btn'); if(pb) pb.addEventListener('click',function(){ AplusMedia.openPdf(l,setFlash); });
      var chk=li.querySelector('input[type=checkbox]');
      chk.addEventListener('change', function(){
        if(chk.checked){ progress[l.id]=true; } else delete progress[l.id];
        saveP(); li.classList.toggle('done', !!progress[l.id]); paintProgress();
      });
      var nb=li.querySelector('.note-btn'), box=li.querySelector('.note-box'), ta=box.querySelector('textarea');
      nb.addEventListener('click', function(){ box.hidden=!box.hidden; if(!box.hidden) ta.focus(); });
      var t=null;
      ta.addEventListener('input', function(){
        clearTimeout(t);
        t=setTimeout(function(){
          var v=ta.value;
          if(v.trim()) notes[l.id]=v; else delete notes[l.id];
          saveN(); nb.classList.toggle('has', !!(notes[l.id]&&notes[l.id].trim()));
        },400);
      });
      if(qz){
        var qb=li.querySelector('.quiz-btn'), qbox=buildQuiz(li, l);
        qb.addEventListener('click', function(){ qbox.hidden=!qbox.hidden; if(!qbox.hidden) qbox.scrollIntoView({behavior:'smooth',block:'center'}); });
      }
      list.appendChild(li);
    });
    if(!shown){ var e=document.createElement('li'); e.className='empty'; e.textContent='مفيش دروس مطابقة.'; list.appendChild(e); }    paintOff();
  }


  function paintOff(){
    if(!(window.AplusMedia&&AplusMedia.savedStatus)) return;
    AplusMedia.savedStatus().then(function(m){
      Array.prototype.forEach.call(list.querySelectorAll('.lesson'),function(li){
        var l=byId(li.getAttribute('data-id')); if(!l) return;
        var n=String(l.n), v=li.querySelector('.ob-v'), p=li.querySelector('.ob-p');
        if(v){
          if(!m.hv[n]){ v.className='ob ob-v yt'; v.textContent='يوتيوب فقط (مفيش أوفلاين)'; v.disabled=true; }
          else if(m.v[n]){ v.className='ob ob-v on act'; v.textContent='محفوظ أوفلاين (مسح)'; }
          else { v.className='ob ob-v off act'; v.textContent='حفظ أوفلاين'; }
        }
        if(p){
          if(m.p[n]){ p.className='ob ob-p on'; p.textContent='الملخص: محفوظ'; }
          else { p.className='ob ob-p off'; p.textContent='الملخص: مش محفوظ'; }
        }
      });
    });
  }
  list.addEventListener('click',function(ev){
    var b=ev.target.closest&&ev.target.closest('.ob-v.act'); if(!b||!window.AplusMedia||!AplusMedia.toggleSave) return;
    var li=b.closest('.lesson'), l=li&&byId(li.getAttribute('data-id')); if(l) AplusMedia.toggleSave(l);
  });
  window.addEventListener('aplus-save-st',function(e){
    var d=e.detail||{}; var li=list.querySelector('.lesson[data-id="'+(byId2(d.n)||'')+'"]'); var b=li&&li.querySelector('.ob-v'); if(b&&d.t) b.textContent=d.t;
  });
  function byId2(n){ for(var i=0;i<data.length;i++){ if(String(data[i].n)===String(n)) return data[i].id; } return null; }
  var offT=null;
  window.addEventListener('aplus-offline',function(){ clearTimeout(offT); offT=setTimeout(paintOff,250); });
  q.addEventListener('input', render);
  Array.prototype.forEach.call(document.querySelectorAll('.chip'), function(c){
    c.addEventListener('click', function(){
      filter=c.getAttribute('data-f');
      Array.prototype.forEach.call(document.querySelectorAll('.chip'), function(x){ x.setAttribute('aria-pressed', x===c?'true':'false'); });
      render();
    });
  });
  var cont=document.getElementById('cont');
  if(cont) cont.addEventListener('click', function(){
    var l=getLast()&&byId(getLast());
    if(!l){ for(var i=0;i<data.length;i++){ if(!progress[data[i].id]){ l=data[i]; break; } } }
    if(!l){ alert('خلصت كل الدروس المتاحة'); return; }
    play(l);
  });
  var exp=document.getElementById('export');
  if(exp) exp.addEventListener('click', function(){
    var lines=['ملاحظات كورس '+COURSE.title+' — '+new Date().toLocaleDateString('ar-EG'),''];
    data.forEach(function(l){ if(notes[l.id]&&notes[l.id].trim()){ lines.push(numLabel(l)+'. '+cleanTitle(l)); lines.push(notes[l.id].trim()); lines.push(''); } });
    if(lines.length<=2){ alert('مفيش ملاحظات لسه.'); return; }
    var blob=new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'});
    var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='ملاحظات-كورس-'+COURSE.file+'.txt'; a.click();
  });
  /* v100: fullscreen — the picture fills the screen, and on a phone the page asks for landscape */
  function fsTarget(){
    var v=document.getElementById('mv');
    if(v && !v.hidden) return document.getElementById('player')||v;
    var y=document.getElementById('yt'); var ifr=y&&y.querySelector('iframe');
    return ifr||document.getElementById('player')||v;
  }
  /* v102: a phone gets landscape with one press — the laptop is left exactly as it is.
     The test is the same 1024px breakpoint the stylesheet uses, so a 1280px laptop never enters this path. */
  function isPhone(){ return window.innerWidth<1024; }
  /* v104: the player fills the screen even when the browser refuses real fullscreen (iOS Safari, cross-origin frames) */
  function fakeFull(){
    try{
      var pl=document.getElementById('player'); if(!pl) return;
      setFake(true);
      document.documentElement.classList.add('fs-on');
      if(!isLandscape()) document.documentElement.classList.add('fs-rot');
    }catch(e){}
  }
  function autoRotate(){
    if(!isPhone()) return;
    setTimeout(function(){
      try{
        if(!document.fullscreenElement){ fakeFull(); return; }  /* fullscreen never started: take the screen anyway */
        if(isLandscape()) return;                 /* the phone already turned by itself */
        if(document.exitFullscreen){ try{ document.exitFullscreen(); }catch(e){} }
        setFake(true); document.documentElement.classList.add('fs-rot');
      }catch(e){}
    },700);
  }
  function buildFs(){
    var bar=document.querySelector('.player-bar .pb-r'); if(!bar||document.getElementById('p-fs')) return;
    var b=document.createElement('button');
    b.type='button'; b.className='btn p-fs'; b.id='p-fs'; b.setAttribute('aria-label','تكبير الفيديو');
    b.innerHTML='<span aria-hidden="true">\u26F6</span><span class="p-fs-t">تكبير</span>';
    b.addEventListener('click',function(){
      try{
        var pl=document.getElementById('player');
        if(pl&&pl.classList.contains('fs-fake')){ setFake(false); return; }
        if(document.fullscreenElement){ if(document.exitFullscreen) document.exitFullscreen(); return; }
        var el=fsTarget(); if(!el) return;
        /* v108: iPhone Safari has no element fullscreen and no screen.orientation.lock, and the system player only turns
           when the phone itself is turned. So on iOS the site's own player takes the screen, where the rotate control works. */
        if(!el.requestFullscreen && !el.webkitRequestFullscreen){
          if(isIOS()){ fakeFull(); return; }
          var vv=document.getElementById('mv');
          if(vv && vv.webkitEnterFullscreen){ vv.webkitEnterFullscreen(); return; }
        }
        var pr=el.requestFullscreen? el.requestFullscreen({navigationUI:'hide'}) : null;
        if(pr&&pr.catch) pr.catch(function(){ if(isPhone()) fakeFull(); });
        if(!pr && el.webkitRequestFullscreen){ el.webkitRequestFullscreen(); }
        if(pr&&isPhone()){ setTimeout(function(){ if(!document.fullscreenElement) fakeFull(); },600); }
        autoRotate();
      }catch(e){}
    });
    bar.insertBefore(b, bar.firstChild);
  }
  function lockLandscape(on){
    try{
      if(!screen.orientation) return;
      if(on){ if(screen.orientation.lock) screen.orientation.lock('landscape').catch(function(){}); }
      else if(screen.orientation.unlock){ screen.orientation.unlock(); }
    }catch(e){}
  }
  /* v101: a rotate control inside fullscreen - ask the phone for landscape, and turn the player itself when the browser says no */
  function isLandscape(){ return window.innerWidth>window.innerHeight; }
  function isIOS(){ return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1); }
  /* v108: when the phone itself turns to landscape, drop our own rotation so the player is not rotated twice */
  function syncFakeRot(){
    var root=document.documentElement;
    if(!root.classList.contains('fs-fake')) return;
    if(isLandscape()) root.classList.remove('fs-rot');
  }
  function setFake(on){
    var pl=document.getElementById('player'), root=document.documentElement;
    if(!pl) return;
    pl.classList.toggle('fs-fake',on); root.classList.toggle('fs-fake',on);
    if(!on){ root.classList.remove('fs-rot'); root.classList.remove('fs-on'); }
  }
  function applyRot(on){
    var root=document.documentElement, pl=document.getElementById('player');
    if(!on){
      root.classList.remove('fs-rot');
      try{ if(screen.orientation&&screen.orientation.unlock) screen.orientation.unlock(); }catch(e){}
      return;
    }
    var asked=false;
    try{ if(screen.orientation&&screen.orientation.lock){ asked=true; screen.orientation.lock('landscape').catch(function(){}); } }catch(e){}
    /* if the screen really turned, nothing else to do; if it did not, the player becomes the landscape screen itself */
    setTimeout(function(){
      if(isLandscape()) return;
      if(document.fullscreenElement){ try{ document.exitFullscreen(); }catch(e){} }
      setFake(true); root.classList.add('fs-rot');
    }, asked?450:0);
  }
  function toggleRot(){
    var root=document.documentElement;
    if(root.classList.contains('fs-rot')||isLandscape()){ applyRot(false); return; }
    applyRot(true);
  }
  function buildRot(){
    var bar=document.querySelector('.player-bar .pb-r'); if(!bar||document.getElementById('p-rot')) return;
    var b=document.createElement('button');
    b.type='button'; b.className='btn p-rot'; b.id='p-rot'; b.setAttribute('aria-label','تدوير الفيديو');
    b.innerHTML='<span aria-hidden="true">\u21BB</span><span class="p-rot-t">تدوير</span>';
    if(isPhone()) b.classList.add('rot-phone');
    b.addEventListener('click',function(){ try{ toggleRot(); }catch(e){} });
    bar.insertBefore(b, bar.firstChild);
  }
  window.addEventListener('resize',syncFakeRot);
  window.addEventListener('orientationchange',syncFakeRot);
  document.addEventListener('fullscreenchange',function(){
    var el=document.fullscreenElement, on=!!el;
    document.documentElement.classList.toggle('fs-on',on);
    if(!on && !document.documentElement.classList.contains('fs-fake')) document.documentElement.classList.remove('fs-rot');
    lockLandscape(on);
    if(on){ var v=document.getElementById('mv'); if(v&&el&&(el===v||(el.contains&&el.contains(v)))){ try{ v.play(); }catch(e){} } }
  });
  buildFs();
  buildRot();
  buildSpeed(); paintProgress(); paintResume(); render();
  try{ if(history&&history.replaceState) history.replaceState({course:1},''); }catch(e){}
  window.addEventListener('popstate',function(){
    if(closePlayer()) return;               /* first back closes the video, stays in the course */
    try{ history.back(); }catch(e){}        /* otherwise keep the normal navigation */
  });
  /* v99: a fresh load never opens a lesson by itself; the resume box above the list is the only way back */
})();
