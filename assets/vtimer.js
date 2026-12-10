/* v84 — study session tied to lesson playback (course pages).
   The timer starts by itself when a lesson video plays, pauses when the video stops,
   and keeps counting when it plays again. When the study phase ends it rings, pauses the
   video and starts the break; when the break ends it rings again.
   State lives in aplus-pomo-v1 (the same key study.html uses), so a session follows him
   between the study page and the course pages. */
(function(){
  var path=(location.pathname||'').split('/').pop()||'';
  if(!/(aplus|network|english|offline)\.html$/.test(path)) return;
  var S=window.StudyLog;
  var PK='aplus-pomo-v1';
  var $=function(id){ return document.getElementById(id); };

  /* ---------- state (shared with study.html) ---------- */
  var P={phase:'study',mode:'idle',endsAt:0,left:50*60,study:50,brk:17,sound:true,auto:false,src:'video',hide:false};
  var hold=false, playing=false, tick=null;

  function clampM(v,a,b,def){ v=parseInt(v,10); if(!v||v<a) v=def; if(v>b) v=b; return v; }
  function load(){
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
        if(o.src==='manual'||o.src==='video') P.src=o.src;
        if(typeof o.hide==='boolean') P.hide=o.hide;
      }
    }catch(e){}
    P.study=clampM(P.study,5,240,50);
    P.brk=clampM(P.brk,1,60,17);
    if(P.phase!=='break') P.phase='study';
    if(P.mode!=='run'&&P.mode!=='pause') P.mode='idle';
  }
  function save(){ try{ localStorage.setItem(PK,JSON.stringify(P)); }catch(e){} }

  function clock(sec){
    sec=Math.max(0,Math.ceil(sec));
    var h=Math.floor(sec/3600), m=Math.floor(sec%3600/60), s=sec%60;
    return (h? h+':' : '')+(h? ('0'+m).slice(-2) : m)+':'+('0'+s).slice(-2);
  }
  function durText(n){
    n=Math.max(1,Math.round(n));
    if(n===1) return 'دقيقة';
    if(n===2) return 'دقيقتين';
    if(n<=10) return n+' دقايق';
    return n+' دقيقة';
  }
  function lenSec(){ return (P.phase==='break'? P.brk : P.study)*60; }
  function leftSec(){
    if(P.mode==='run') return Math.max(0,(P.endsAt-Date.now())/1000);
    return Math.max(0,P.left);
  }

  /* ---------- sound (generated, no files) ---------- */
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
  function ringSound(kind){
    if(!P.sound) return;
    try{ if(navigator.vibrate) navigator.vibrate(kind==='study'?[320,160,320,160,520]:[200,110,200,110,200,110,420]); }catch(e){}
    var c=ac(); if(!c) return;
    /* نغمتين مختلفتين في الاتجاه والطول: نهاية المذاكرة نازلة، نهاية البريك طالعة */
    var notes, ndur, rep, gap;
    if(kind==='study'){ notes=[987.8,784,659.3]; ndur=1.35; rep=3; gap=1.5; }
    else { notes=[523.3,659.3,784,1046.5]; ndur=1.15; rep=3; gap=1.5; }
    var t0=c.currentTime+0.06;
    for(var r=0;r<rep;r++){
      for(var i=0;i<notes.length;i++){ tone(c,t0+r*gap+i*0.26,notes[i],ndur,0.3); }
    }
  }

  /* ---------- toast ---------- */
  var fl=null, flT=0;
  function flash(msg,ms){
    if(!fl){ fl=document.createElement('div'); fl.className='vt-fl'; document.body.appendChild(fl); }
    fl.textContent=msg; fl.classList.add('on');
    clearTimeout(flT); flT=setTimeout(function(){ fl.classList.remove('on'); }, ms||8000);
  }

  /* ---------- the pill ---------- */
  var bar=null, panel=null, chip=null, phEl=null, tEl=null, fillEl=null, actEl=null, moreEl=null,
      studyIn=null, brkIn=null, sndEl=null, endEl=null;

  function build(){
    if(bar||!document.body) return;
    bar=document.createElement('div');
    bar.className='vt'; bar.id='vt'; bar.setAttribute('role','region'); bar.setAttribute('aria-label','مؤقت المذاكرة');
    bar.innerHTML='<button class="vt-tog" id="vt-tog" type="button" aria-label="فتح إعدادات المؤقت">'+
        '<span class="vt-ph" id="vt-ph">مذاكرة</span>'+
        '<span class="vt-t" id="vt-t">50:00</span>'+
        '<span class="vt-bar"><i id="vt-fill"></i></span>'+
      '</button>'+
      '<button class="vt-b primary" id="vt-act" type="button">ابدأ</button>'+
      '<button class="vt-b vt-more" id="vt-more" type="button" aria-label="إعدادات المؤقت" aria-expanded="false">⋯</button>'+
      '<button class="vt-b vt-x" id="vt-x" type="button" aria-label="إخفاء المؤقت" title="إخفاء المؤقت">×</button>';
    panel=document.createElement('div');
    panel.className='vt-p'; panel.id='vt-p'; panel.hidden=true;
    panel.innerHTML='<div class="vt-set">'+
        '<span class="pm-field"><label for="vt-study">مذاكرة</label><input id="vt-study" type="number" min="5" max="240" step="5" inputmode="numeric"><span>دقيقة</span></span>'+
        '<span class="pm-field"><label for="vt-brk">بريك</label><input id="vt-brk" type="number" min="1" max="60" step="1" inputmode="numeric"><span>دقيقة</span></span>'+
      '</div>'+
      '<div class="vt-row"><button class="chip" id="vt-snd" type="button" aria-pressed="true">الصوت شغال</button><button class="btn" id="vt-end" type="button">إنهاء الجلسة</button></div>'+
      '<p class="vt-note">المؤقت بيمشي مع الفيديو: يبدأ لوحده لما تشغّل الدرس، ويقف لما توقفه، ويرجع يكمّل لما تشغّله تاني. لما وقت المذاكرة يخلص بيدّي صوت ويقف الفيديو عشان البريك.</p>';
    /* small countdown chip in the top bar: where the pill goes when he hides it */
    chip=document.createElement('button');
    chip.type='button'; chip.className='vt-chip'; chip.id='vt-chip'; chip.hidden=true;
    chip.setAttribute('aria-label','مؤقت المذاكرة');
    chip.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.2V12l3.4 2"/></svg><span id="vt-chip-t">50:00</span>';

    document.body.appendChild(bar); document.body.appendChild(panel);
    chip.className='vt-chip vt-chip-fl';
    document.body.appendChild(chip);
    placeChip(); setTimeout(placeChip,400); setTimeout(placeChip,1500);
    document.body.classList.add('has-vt');

    phEl=$('vt-ph'); tEl=$('vt-t'); fillEl=$('vt-fill'); actEl=$('vt-act'); moreEl=$('vt-more');
    studyIn=$('vt-study'); brkIn=$('vt-brk'); sndEl=$('vt-snd'); endEl=$('vt-end');

    actEl.addEventListener('click',function(){ if(P.mode==='run'){ pauseSession(); } else { manualStart(); } });
    $('vt-tog').addEventListener('click',function(){ togglePanel(); });
    moreEl.addEventListener('click',function(){ togglePanel(); });
    studyIn.addEventListener('change',function(){
      P.study=clampM(studyIn.value,5,240,50);
      if(P.mode==='idle'){ P.brk=clampM(Math.round(P.study/3),1,60,17); P.left=P.study*60; }
      save(); paint();
    });
    brkIn.addEventListener('change',function(){ P.brk=clampM(brkIn.value,1,60,17); save(); paint(); });
    sndEl.addEventListener('click',function(){ P.sound=!P.sound; if(P.sound) unlock(); save(); paint(); });
    endEl.addEventListener('click',function(){ endEarly(); });
    $('vt-x').addEventListener('click',function(){ P.hide=true; save(); paint(); });
    chip.addEventListener('click',function(){ P.hide=false; save(); paint(); });
    paint();
  }
  /* the top bar is built by ui.js, which can load after this file: keep the chip docked there */
  function placeChip(){
    if(!chip) return;
    var slot=document.querySelector('.topbar .tb-right');
    if(slot){
      if(chip.parentNode!==slot) slot.insertBefore(chip, slot.firstChild);
      chip.classList.remove('vt-chip-fl');
    }else{
      if(chip.parentNode!==document.body) document.body.appendChild(chip);
      chip.classList.add('vt-chip-fl');
    }
  }
  function togglePanel(){ if(!panel) return; panel.hidden=!panel.hidden; moreEl.setAttribute('aria-expanded',panel.hidden?'false':'true'); if(!panel.hidden) paint(); }

  /* ---------- session control ---------- */
  function isPlaying(){ try{ return !!(window.AplusIsPlaying && window.AplusIsPlaying()); }catch(e){ return false; } }

  function startRun(){
    if(P.mode==='pause' && P.phase==='study'){ P.endsAt=Date.now()+P.left*1000; P.mode='run'; }
    else { P.phase='study'; P.left=P.study*60; P.endsAt=Date.now()+P.left*1000; P.mode='run'; }
    save(); paint(); ensureTick();
  }
  function manualStart(){
    unlock(); hold=false;
    P.src = isPlaying()? 'video' : 'manual';
    if(P.mode==='run') return;
    startRun();
  }
  function pauseSession(){
    if(P.mode!=='run') return;
    P.left=leftSec(); P.mode='pause'; save(); paint();
  }
  function pauseVideo(){
    try{ window.dispatchEvent(new CustomEvent('aplus-timer-pause')); }catch(e){}
    var m=document.getElementById('mv');
    if(m && !m.paused){ try{ m.pause(); }catch(e){} }
  }
  function finish(){
    if(P.phase==='study'){
      var sec=lenSec();
      if(P.src==='manual' && S){ S.add(sec); S.addSession({end:Date.now(), sec:Math.round(sec)}); }
      P.phase='break'; P.left=P.brk*60; P.endsAt=Date.now()+P.left*1000; P.mode='run';
      save(); ringSound('study'); pauseVideo();
      flash('خلصت '+durText(P.study)+' مذاكرة. خد بريك '+durText(P.brk)+'.',60000);
    }else{
      P.phase='study'; P.left=P.study*60; P.mode='idle';
      save(); ringSound('break');
      if(isPlaying()){ P.src='video'; startRun(); flash('البريك خلص — جلسة جديدة بدأت مع الفيديو.',20000); }
      else flash('البريك خلص. شغّل الدرس عشان تبدأ جلسة جديدة.',60000);
    }
    paint();
  }
  function endEarly(){
    if(P.mode==='idle') return;
    var sec=Math.round(lenSec()-leftSec());
    if(P.phase==='study' && P.src==='manual' && sec>=60 && S){ S.add(sec); S.addSession({end:Date.now(), sec:sec}); }
    P.phase='study'; P.left=P.study*60; P.mode='idle'; hold=true;
    save(); paint();
  }

  /* ---------- video transitions ---------- */
  function onPlay(){
    unlock();
    if(P.mode==='run'){ if(P.phase==='study' && P.src!=='video'){ P.src='video'; save(); } return; }
    if(P.phase==='break'){
      /* v102: a break left paused is resumed by playing the lesson instead of freezing forever */
      if(P.mode==='pause'){ P.left=Math.max(1,P.left); P.endsAt=Date.now()+P.left*1000; P.mode='run'; save(); paint(); ensureTick(); }
      return;
    }
    P.src='video'; startRun();
  }
  function onStop(){
    if(P.mode!=='run' || P.phase!=='study') return;
    P.left=leftSec(); P.mode='pause'; save(); paint();
  }

  /* another tab (study.html) may have moved the session on — follow it instead of acting twice */
  function adopt(){
    try{
      var o=JSON.parse(localStorage.getItem(PK)||'null');
      if(o && (o.phase!==P.phase || o.mode!==P.mode || (+o.endsAt|0)!==(+P.endsAt|0))){ load(); return true; }
    }catch(e){}
    return false;
  }

  function loop(){
    var p=isPlaying();
    if(!p) hold=false;
    if(p && !playing && !hold) onPlay();
    if(!p && playing) onStop();
    playing=p;
    if(P.mode==='run' && Date.now()>=P.endsAt){
      if(!adopt()){ finish(); return; }
    }
    paint();
  }
  function ensureTick(){ if(!tick) tick=setInterval(loop,1000); }

  /* ---------- paint ---------- */
  function paint(){
    if(!bar) return;
    var left=leftSec(), total=lenSec(), pct=total? Math.min(100,Math.round((total-left)*100/total)) : 0;
    var isBrk=(P.phase==='break');
    if(phEl){ phEl.textContent=isBrk?'بريك':'مذاكرة'; phEl.className='vt-ph'+(isBrk?' brk':''); }
    if(tEl) tEl.textContent=clock(left);
    if(fillEl) fillEl.style.width=pct+'%';
    var hid=!!P.hide;
    bar.hidden=hid;
    if(hid && panel && !panel.hidden) panel.hidden=true;
    if(chip){ chip.hidden=!hid; if(isBrk) chip.classList.add('brk'); else chip.classList.remove('brk'); }
    var ct=document.getElementById('vt-chip-t'); if(ct) ct.textContent=clock(left);
    if(document.body.classList.contains('has-vt')===hid) document.body.classList.toggle('has-vt',!hid);
    bar.className='vt'+(P.mode==='run'?' on':'')+(isBrk?' brk':'');
    if(actEl){
      actEl.textContent = P.mode==='run'? 'إيقاف' : (P.mode==='pause'?'كمّل':'ابدأ');
      actEl.className='vt-b'+(P.mode==='run'?'':' primary');
    }
    var idle=(P.mode==='idle');
    if(studyIn){ studyIn.disabled=!idle; if(document.activeElement!==studyIn) studyIn.value=P.study; }
    if(brkIn){ brkIn.disabled=!idle; if(document.activeElement!==brkIn) brkIn.value=P.brk; }
    if(sndEl){ sndEl.setAttribute('aria-pressed',P.sound?'true':'false'); sndEl.textContent=P.sound?'الصوت شغال':'الصوت مقفول'; }
    if(endEl) endEl.disabled=idle;
  }

  /* ---------- boot ---------- */
  function boot(){
    load(); build();
    /* v102: a session that ran out while the page was closed ends quietly — no ring, no toast, no break.
       Only a session that expires while the video is actually playing starts the break. */
    var stale=(P.endsAt>0 && Date.now()>=P.endsAt) || (P.mode==='pause' && P.left<=0);
    if(stale){
      P.phase='study'; P.left=P.study*60; P.endsAt=0; P.mode='idle'; save();
    } else if(P.mode==='run' && P.src==='video' && !isPlaying()){
      /* a video-linked session must not keep running after the page was left with the video off */
      P.left=leftSec(); P.mode='pause'; save();
    }
    paint(); ensureTick();
    document.addEventListener('visibilitychange',function(){ if(!document.hidden){ loop(); } });
    window.addEventListener('pagehide',function(){ if(P.mode==='run') P.left=leftSec(); save(); });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();

  /* test hook */
  window.VTimer={loop:loop, state:function(){ return P; }, save:save};
})();
