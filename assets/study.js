/* v81 — study timer page: goal ring, timer, week bars, export / restore */
(function(){
  var TK='aplus-timer-v1', S=window.StudyLog;
  if(!S) return;
  var C=2*Math.PI*52;
  var DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  var $=function(id){ return document.getElementById(id); };
  var ring=$('ring'), rcv=$('rc-v'), rcl=$('rc-l'), todayLine=$('today-line'),
      goalIn=$('goal'), tEl=$('timer'), tState=$('timer-state'), stEl=$('st'), wk=$('wk');
  var timer={acc:0,start:0}, tick=null;

  try{ var t=JSON.parse(localStorage.getItem(TK)||'null'); if(t&&(t.start||t.acc)) timer={acc:+t.acc||0,start:+t.start||0}; }catch(e){}
  if(timer.start && Date.now()-timer.start>12*3600*1000){ timer.acc=Math.min(timer.acc,12*3600); timer.start=0; }
  function saveT(){ try{ localStorage.setItem(TK,JSON.stringify(timer)); }catch(e){} }
  function elapsed(){ return timer.acc + (timer.start? (Date.now()-timer.start)/1000 : 0); }
  function clock(sec){
    sec=Math.max(0,Math.floor(sec));
    var h=Math.floor(sec/3600), m=Math.floor(sec%3600/60), s=sec%60;
    return (h? h+':' : '')+(h? ('0'+m).slice(-2) : m)+':'+('0'+s).slice(-2);
  }
  function mins(sec){ return Math.round(sec/60); }
  function st(msg){ if(stEl) stEl.textContent=msg||''; }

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
  /* ---------- timer ---------- */
  function paintTimer(){
    if(tEl) tEl.textContent=clock(elapsed());
    if(tState){
      if(timer.start) tState.textContent='العدّاد شغال';
      else if(timer.acc>0) tState.textContent='واقف على '+clock(timer.acc)+' (لسه ما اتحفظتش)';
      else tState.textContent='العدّاد واقف';
    }
    var b=$('t-pause'); if(b) b.disabled=!timer.start;
    var s=$('t-save'); if(s) s.disabled=elapsed()<1;
  }
  function loop(){ paintTimer(); }
  function start(){
    if(timer.start) return;
    timer.start=Date.now(); saveT(); paintTimer();
    if(!tick) tick=setInterval(loop,1000);
  }
  function pause(){
    if(!timer.start) return;
    timer.acc+=(Date.now()-timer.start)/1000; timer.start=0; saveT(); paintTimer();
  }
  function commit(){
    var sec=elapsed(); if(sec<1) return;
    pause();
    S.add(sec); S.addSession({end:Date.now(), sec:Math.round(sec)});
    timer={acc:0,start:0}; saveT(); paintTimer(); render();
    st('اتحفظت جلسة '+clock(sec)+'.');
  }
  function reset(){
    if(elapsed()>60 && !confirm('تصفّر العدّاد من غير ما تحفظ الجلسة؟')) return;
    timer={acc:0,start:0}; saveT(); paintTimer();
  }
  if($('t-start')) $('t-start').onclick=start;
  if($('t-pause')) $('t-pause').onclick=pause;
  if($('t-save')) $('t-save').onclick=commit;
  if($('t-reset')) $('t-reset').onclick=reset;
  if(goalIn) goalIn.onchange=function(){ var v=Math.max(10,Math.min(720,parseInt(goalIn.value,10)||120)); S.setGoal(v); goalIn.value=v; render(); st('الهدف اليومي بقى '+v+' دقيقة.'); };
  if(timer.start && !tick) tick=setInterval(loop,1000);
  window.addEventListener('pagehide',function(){ if(timer.start){ pause(); } });

  /* ---------- export / restore ---------- */
  var SITE_KEYS=['aplus-progress-v1','aplus-notes-v1','aplus-quiz-v1','aplus-resume-v1','aplus-streak-v1','aplus-study-day','aplus-theme'];
  function exportAll(){
    var log=S.raw(), site={};
    SITE_KEYS.forEach(function(k){ try{ var v=localStorage.getItem(k); if(v!=null) site[k]=v; }catch(e){} });
    var data={app:'courses', version:'v81', exportedAt:new Date().toISOString(),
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
      render(); st('اتسترجع. افتح أي صفحة كورس عشان تشوف التقدم والملاحظات.');
    };
    r.onerror=function(){ st('مقدرتش أقرأ الملف.'); };
    r.readAsText(file);
  }
  if($('exp')) $('exp').onclick=exportAll;
  if($('imp-btn')) $('imp-btn').onclick=function(){ var i=$('imp'); if(i) i.click(); };
  if($('imp')) $('imp').onchange=function(){ var f=this.files&&this.files[0]; if(f) restoreFile(f); this.value=''; };

  render(); paintTimer();
})();
