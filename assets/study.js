/* v84 — study page: session timer (set study duration -> break), sounds at the end of
   each phase, goal ring, week bars, export / restore.
   The same session can be driven from a course page by assets/vtimer.js (starts with the
   lesson video); a session started that way is already counted by the lesson player, so
   this page must not add its minutes to the study log a second time. */
(function(){
  var S=window.StudyLog; if(!S) return;
  var LK='aplus-timer-v1';   /* old count-up timer, migrated once */
  var PK='aplus-pomo-v1';    /* new session state */
  var C=2*Math.PI*52;
  var DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  var $=function(id){ return document.getElementById(id); };
  var ring=$('ring'), rcv=$('rc-v'), rcl=$('rc-l'), todayLine=$('today-line'),
      goalIn=$('goal'), tEl=$('timer'), tState=$('timer-state'), stEl=$('st'), wk=$('wk'),
      modeEl=$('pm-mode'), barEl=$('pm-bar'), fillEl=$('pm-fill'),
      dStudy=$('d-study'), dBreak=$('d-break');

  /* ---------- state ---------- */
  var P={phase:'study', mode:'idle', endsAt:0, left:50*60, study:50, brk:17, sound:true, auto:false, src:'manual'};
  var tick=null, note='', noteUntil=0, lastTitle='';

  function clampM(v,a,b,def){ v=parseInt(v,10); if(!v||v<a) v=def; if(v>b) v=b; return v; }
  function saveP(){ try{ localStorage.setItem(PK,JSON.stringify(P)); }catch(e){} }
  function loadP(){
    try{
      var o=JSON.parse(localStorage.getItem(PK)||'null');
      if(o){
        if(o.phase==='break'||o.phase==='study') P.phase=o.phase;
        if(o.mode==='run'||o.mode==='pause'||o.mode==='idle') P.mode=o.mode;
        if(+o.study>0) P.study=+o.study;
        if(+o.brk>0) P.brk=+o.brk;
        if(+o.endsAt>0) P.endsAt=+o.endsAt;
        if(+o.left>=0) P.left=+o.left;
        if(typeof o.sound==='boolean') P.sound=o.sound;
        if(typeof o.auto==='boolean') P.auto=o.auto;
        if(o.src==='video'||o.src==='manual') P.src=o.src;
      }
    }catch(e){}
    P.study=clampM(P.study,5,240,50);
    P.brk=clampM(P.brk,1,60,10);
    if(P.phase!=='break') P.phase='study';
    if(P.mode!=='run'&&P.mode!=='pause') P.mode='idle';
  }

  function clock(sec){
    sec=Math.max(0,Math.ceil(sec));
    var h=Math.floor(sec/3600), m=Math.floor(sec%3600/60), s=sec%60;
    return (h? h+':' : '')+(h? ('0'+m).slice(-2) : m)+':'+('0'+s).slice(-2);
  }
  function mins(sec){ return Math.round(sec/60); }
  function durText(n){
    n=Math.max(1,Math.round(n));
    if(n===1) return 'دقيقة';
    if(n===2) return 'دقيقتين';
    if(n<=10) return n+' دقايق';
    return n+' دقيقة';
  }
  function st(msg){ if(stEl) stEl.textContent=msg||''; }
  function flash(msg,ms){ note=msg; noteUntil=Date.now()+(ms||8000); }

  function lenSec(){ return (P.phase==='break'? P.brk : P.study)*60; }
  function leftSec(){
    if(P.mode==='run') return Math.max(0,(P.endsAt-Date.now())/1000);
    return Math.max(0,P.left);
  }
  function elapsedSec(){ return Math.max(0,lenSec()-leftSec()); }

  /* ---------- sound (no files: works offline) ---------- */
  var AC=null;
  function ac(){
    var A=window.AudioContext||window.webkitAudioContext; if(!A) return null;
    if(!AC){ try{ AC=new A(); }catch(e){ return null; } }
    if(AC.state==='suspended'){ try{ AC.resume(); }catch(e){} }
    return AC;
  }
  function unlock(){ if(!P.sound) return; var c=ac(); if(!c) return; try{ var b=c.createBuffer(1,1,22050), s=c.createBufferSource(); s.buffer=b; s.connect(c.destination); s.start(0); }catch(e){} }
  function tone(c,t,freq,dur,vol){
    var o=c.createOscillator(), g=c.createGain();
    o.type='sine'; o.frequency.setValueAtTime(freq,t);
    g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(vol,t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0008,t+dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t+dur+0.06);
  }
  function ringSound(kind,force){
    if(!P.sound&&!force) return;
    try{ if(navigator.vibrate) navigator.vibrate(kind==='study'?[320,160,320,160,520]:[200,110,200,110,200,110,420]); }catch(e){}
    var c=ac(); if(!c) return;
    var notes = kind==='study' ? [659.3,880,1046.5] : [523.3,784,1046.5];
    var t0=c.currentTime+0.06;
    for(var r=0;r<3;r++){
      for(var i=0;i<notes.length;i++){ tone(c,t0+r*1.15+i*0.22,notes[i],0.9,0.3); }
    }
  }

  /* ---------- ring + today line + week ---------- */
  function render(){
    var goal=Math.max(10,S.goal()|0), total=S.total(), m=mins(total);
    var pct=goal? Math.min(100, Math.round(m*100/goal)) : 0;
    if(ring){ ring.setAttribute('stroke-dasharray',C.toFixed(1)); ring.setAttribute('stroke-dashoffset',(C*(1-pct/100)).toFixed(1)); }
    if(rcv) rcv.textContent=pct+'%';
    if(rcl) rcl.textContent='من '+goal+' دقيقة';
    if(todayLine){
      todayLine.textContent = m>=goal ? ('خلصت هدف النهارده: '+m+' دقيقة')
        : ('ذاكرت النهارده '+m+' دقيقة · باقي '+(goal-m)+' دقيقة للهدف');
    }
    if(goalIn&&document.activeElement!==goalIn) goalIn.value=goal;
    if(wk){
      var out='', now=new Date(), max=goal||60;
      for(var i=6;i>=0;i--){
        var d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i);
        var k=S.dayKey(d), v=mins(S.total(k));
        if(v>max) max=v;
        out+='<div class="wkc"><span class="wkv">'+(v||'')+'</span><div class="wkb'+(v?' on':'')+'" style="height:'+Math.max(4,Math.round(v*100/max))+'%"></div><span class="wkd">'+DAYS[d.getDay()].slice(0,5)+'</span></div>';
      }
      wk.innerHTML=out;
    }
  }

  /* ---------- paint ---------- */
  function paint(){
    var left=leftSec(), total=lenSec(), pct=total? Math.min(100,Math.round((total-left)*100/total)) : 0;
    var isBreak=(P.phase==='break');
    if(tEl) tEl.textContent=clock(left);
    if(fillEl) fillEl.style.width=pct+'%';
    if(barEl){ barEl.className='pm-bar'+(isBreak?' brk':''); barEl.setAttribute('aria-valuenow',String(pct)); }
    if(modeEl){ modeEl.textContent=isBreak?'بريك':'مذاكرة'; modeEl.className='pm-mode'+(isBreak?' brk':''); }
    if(tState){
      if(note&&Date.now()<noteUntil) tState.textContent=note;
      else if(P.mode==='run') tState.textContent = isBreak?'البريك شغال':(P.src==='video'?'مذاكرة شغالة · مربوطة بالفيديو':'مذاكرة شغالة');
      else if(P.mode==='pause') tState.textContent='واقف مؤقت · فاضل '+clock(left);
      else tState.textContent='جاهز: '+durText(P.study)+' مذاكرة وبعدها بريك '+durText(P.brk);
    }
    var bStart=$('t-start'); if(bStart){ bStart.disabled=(P.mode==='run'); bStart.textContent=(P.mode==='pause'?'كمّل':'ابدأ'); }
    var bPause=$('t-pause'); if(bPause) bPause.disabled=(P.mode!=='run');
    var bEnd=$('t-end'); if(bEnd){ bEnd.disabled=(P.mode==='idle'); bEnd.textContent=isBreak?'تخطي البريك':'إنهاء وحفظ'; }
    var idle=(P.mode==='idle');
    if(dStudy){ dStudy.disabled=!idle; if(document.activeElement!==dStudy) dStudy.value=P.study; }
    if(dBreak){ dBreak.disabled=!idle; if(document.activeElement!==dBreak) dBreak.value=P.brk; }
    var chips=document.querySelectorAll('#pm-presets .chip');
    for(var i=0;i<chips.length;i++){
      var on=(+chips[i].getAttribute('data-min')===P.study);
      chips[i].setAttribute('aria-pressed',on?'true':'false');
      chips[i].disabled=!idle;
    }
    var sBtn=$('pm-sound'); if(sBtn){ sBtn.setAttribute('aria-pressed',P.sound?'true':'false'); sBtn.textContent=P.sound?'الصوت شغال':'الصوت مقفول'; }
    var aBtn=$('pm-auto'); if(aBtn) aBtn.setAttribute('aria-pressed',P.auto?'true':'false');
    var title=(P.mode==='run') ? (clock(left)+' · '+(isBreak?'بريك':'مذاكرة')+' — وقت المذاكرة') : 'وقت المذاكرة — مكتبة كورساتي';
    if(title!==lastTitle){ lastTitle=title; try{ document.title=title; }catch(e){} }
  }

  /* ---------- ticking ---------- */
  function ensureTick(){ if(!tick) tick=setInterval(loop,500); }
  function stopTick(){ if(tick){ clearInterval(tick); tick=null; } }
  function loop(){
    if(P.mode!=='run'){ stopTick(); return; }
    if(Date.now()>=P.endsAt){ finish(); return; }
    paint();
  }
  function startPhase(phase){
    P.phase=phase; P.left=lenSec(); P.endsAt=Date.now()+P.left*1000; P.mode='run';
    saveP(); paint(); ensureTick();
  }
  function start(){
    unlock(); P.src='manual';
    if(P.mode==='pause'){ P.endsAt=Date.now()+P.left*1000; P.mode='run'; saveP(); paint(); ensureTick(); return; }
    if(P.mode==='run') return;
    note=''; startPhase(P.phase==='break'?'break':'study');
  }
  function pause(){
    if(P.mode!=='run') return;
    P.left=leftSec(); P.mode='pause'; saveP(); paint(); stopTick();
  }
  function finish(){
    if(P.phase==='study'){
      var sec=lenSec();
      if(P.src!=='video'){ S.add(sec); S.addSession({end:Date.now(), sec:Math.round(sec)}); render(); }
      P.phase='break'; P.left=P.brk*60; P.endsAt=Date.now()+P.left*1000; P.mode='run';
      saveP(); ringSound('study');
      flash('خلصت '+durText(mins(sec))+' مذاكرة. خد بريك '+durText(P.brk)+'.',60000);
      paint(); ensureTick();
    }else{
      P.phase='study'; P.left=P.study*60; P.mode='idle';
      saveP(); stopTick(); ringSound('break');
      if(P.auto){ flash('البريك خلص — بدأت جلسة جديدة.',20000); paint(); startPhase('study'); }
      else { flash('البريك خلص. اضغط ابدأ لجلسة مذاكرة جديدة.',60000); paint(); }
    }
  }
  function endEarly(){
    if(P.mode==='idle') return;
    var ph=P.phase, sec=Math.round(elapsedSec());
    if(ph==='study'&&sec>=60){
      if(P.src!=='video'){ S.add(sec); S.addSession({end:Date.now(), sec:sec}); render(); }
      flash('اتحفظت '+durText(mins(sec))+' مذاكرة.',20000);
    }else if(ph==='study'){
      flash('مفيش وقت كفاية يتحفظ.',8000);
    }else{
      flash('اتخطّى البريك.',8000);
    }
    P.phase='study'; P.left=P.study*60; P.mode='idle';
    saveP(); stopTick(); paint();
  }
  function reset(){
    if(P.mode!=='idle'&&elapsedSec()>60&&!confirm('تصفّر الجلسة من غير ما تتحفظ؟')) return;
    P.phase='study'; P.left=P.study*60; P.mode='idle';
    saveP(); stopTick(); flash('',1); paint();
  }

  /* break = one third of study (editable afterwards) */
  function autoBrk(){ if(P.mode==='idle') P.brk=clampM(Math.round(P.study/3),1,60,10); }

  /* ---------- wiring ---------- */
  if($('t-start')) $('t-start').onclick=start;
  if($('t-pause')) $('t-pause').onclick=pause;
  if($('t-end')) $('t-end').onclick=endEarly;
  if($('t-reset')) $('t-reset').onclick=reset;
  if($('pm-test')) $('pm-test').onclick=function(){ ringSound(P.phase==='break'?'break':'study',true); flash('ده صوت نهاية المذاكرة/البريك.',6000); paint(); };
  if($('pm-sound')) $('pm-sound').onclick=function(){ P.sound=!P.sound; if(P.sound) unlock(); saveP(); paint(); };
  if($('pm-auto')) $('pm-auto').onclick=function(){ P.auto=!P.auto; saveP(); paint(); };
  if(dStudy) dStudy.onchange=function(){ P.study=clampM(dStudy.value,5,240,50); autoBrk(); if(P.mode==='idle') P.left=P.study*60; saveP(); paint(); };
  if(dBreak) dBreak.onchange=function(){ P.brk=clampM(dBreak.value,1,60,10); saveP(); paint(); };
  var chips=document.querySelectorAll('#pm-presets .chip');
  for(var ci=0;ci<chips.length;ci++){
    chips[ci].onclick=function(){ P.study=clampM(this.getAttribute('data-min'),5,240,50); autoBrk(); if(P.mode==='idle') P.left=P.study*60; saveP(); paint(); };
  }
  if(goalIn) goalIn.onchange=function(){ var v=Math.max(10,Math.min(720,parseInt(goalIn.value,10)||120)); S.setGoal(v); goalIn.value=v; render(); st('الهدف اليومي بقى '+v+' دقيقة.'); };
  document.addEventListener('visibilitychange',function(){ if(!document.hidden){ loop(); paint(); } });
  window.addEventListener('study-sync',function(){ render(); paint(); });
  window.addEventListener('pagehide',function(){ if(P.mode==='run') P.left=leftSec(); saveP(); });

  /* ---------- catch up after the tab was closed / asleep ---------- */
  function catchUp(){
    if(P.mode!=='run') return;
    if(Date.now()<P.endsAt){ ensureTick(); return; }
    if(P.phase==='study'){
      var sec=lenSec();
      if(P.src!=='video'){ S.add(sec); S.addSession({end:P.endsAt, sec:Math.round(sec)}); }
      var bEnd=P.endsAt+P.brk*60000;
      if(Date.now()>=bEnd){
        P.phase='study'; P.left=P.study*60; P.mode='idle';
        flash('خلصت الجلسة والبريك وانت مش فاتح الصفحة.',30000);
      }else{
        P.phase='break'; P.endsAt=bEnd; P.left=(bEnd-Date.now())/1000; P.mode='run'; ensureTick();
        flash('خلصت الجلسة واتحسبت. البريك شغال.',30000);
      }
      render();
    }else{
      P.phase='study'; P.left=P.study*60; P.mode='idle';
      flash('البريك خلص.',20000);
    }
    saveP();
  }

  /* ---------- export / restore ---------- */
  var SITE_KEYS=['aplus-progress-v1','aplus-notes-v1','aplus-quiz-v1','aplus-resume-v1','aplus-streak-v1','aplus-study-day','aplus-theme','aplus-pomo-v1'];
  function exportAll(){
    var log=S.raw(), site={};
    SITE_KEYS.forEach(function(k){ try{ var v=localStorage.getItem(k); if(v!=null) site[k]=v; }catch(e){} });
    var data={app:'courses', version:'v90', exportedAt:new Date().toISOString(),
      study:{goal:S.goal(), days:log.days||{}, sessions:log.sessions||[]}, site:site};
    var name='study-backup-'+S.dayKey()+'.json';
    var blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    var url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ try{ URL.revokeObjectURL(url); }catch(e){} },4000);
    st('اتنزّلت النسخة: '+name);
  }
  function restoreFile(file){
    var r=new FileReader();
    r.onload=function(){
      var d=null; try{ d=JSON.parse(String(r.result)); }catch(e){ st('الملف مش JSON صالح.'); return; }
      if(!d||d.app!=='courses'){ st('الملف ده مش نسخة من الموقع.'); return; }
      var sd=d.study||{}, days=Object.keys(sd.days||{}).length, sess=(sd.sessions||[]).length, keys=Object.keys(d.site||{}).length;
      var msg='هيتم استرجاع:\n• '+days+' يوم مذاكرة\n• '+sess+' جلسة\n• '+keys+' مفتاح تقدم وملاحظات\n\nده هيستبدل البيانات الحالية على الجهاز ده. نكمل؟';
      if(!confirm(msg)){ st('اتلغى الاسترجاع.'); return; }
      if(days||sess) S.save({days:sd.days||{}, sessions:sd.sessions||[]});
      if(sd.goal) S.setGoal(sd.goal);
      Object.keys(d.site||{}).forEach(function(k){ try{ localStorage.setItem(k,d.site[k]); }catch(e){} });
      loadP(); render(); paint(); st('اتسترجع. افتح أي صفحة كورس عشان تشوف التقدم والملاحظات.');
    };
    r.onerror=function(){ st('مقدرتش أقرأ الملف.'); };
    r.readAsText(file);
  }
  if($('exp')) $('exp').onclick=exportAll;
  if($('imp-btn')) $('imp-btn').onclick=function(){ var i=$('imp'); if(i) i.click(); };
  if($('imp')) $('imp').onchange=function(){ var f=this.files&&this.files[0]; if(f) restoreFile(f); this.value=''; };

  /* ---------- boot ---------- */
  (function migrate(){
    var acc=0;
    try{
      var t=JSON.parse(localStorage.getItem(LK)||'null');
      if(t){ acc=(+t.acc||0)+(t.start?Math.min((Date.now()-t.start)/1000,12*3600):0); }
    }catch(e){}
    if(acc>=60){ S.add(acc); S.addSession({end:Date.now(), sec:Math.round(acc)}); flash('اتحفظت جلسة قديمة ('+clock(acc)+') من العدّاد القديم.',15000); }
    try{ localStorage.removeItem(LK); }catch(e){}
  })();
  loadP(); catchUp(); render(); paint();
  if(P.mode==='run') ensureTick();
})();
