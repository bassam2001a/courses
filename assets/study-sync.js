/* v92 — study time on the account.
   The timer keeps counting on the device (so it works with no network), but every finished
   block goes to the account as an append-only row, and the totals come back from the server
   (study_summary). That way the phone and the laptop show the same number.
   No account or no network: everything keeps working on the device alone, exactly as before. */
(function(){
  var S=window.StudyLog; if(!S) return;
  var A=window.AplusSync;
  var MK='aplus-study-sync-v1';
  var M={pushed:{}, pushedVideo:{}, goal:null, goalAt:0, cache:{}, at:0};
  try{
    var o=JSON.parse(localStorage.getItem(MK)||'null');
    if(o&&typeof o==='object'){
      M.pushed=o.pushed||{}; M.pushedVideo=o.pushedVideo||{};
      if(+o.goal>0) M.goal=+o.goal;
      M.goalAt=+o.goalAt||0; M.cache=o.cache||{}; M.at=+o.at||0;
    }
  }catch(e){}
  var busy=false, queued=null;

  function saveM(){ try{ localStorage.setItem(MK,JSON.stringify(M)); }catch(e){} }
  function logged(){ return !!(A&&A.loggedIn&&A.loggedIn()); }
  function today(){ return S.dayKey(); }
  function days(){ var l=S.raw(); return (l&&l.days)||{}; }
  function pendingTimer(d){ return Math.max(0,((days()[d]|0)-(M.pushed[d]|0))); }
  function pendingVideo(d){ if(d!==today()) return 0; return Math.max(0,((S.videoToday()|0)-(M.pushedVideo[d]|0))); }
  function status(msg){ var e=document.getElementById('sync-line'); if(e) e.textContent=msg||''; }
  function fire(){ try{ window.dispatchEvent(new Event('study-sync')); }catch(e){} }

  /* the total the pages show: server rows + whatever this device has not pushed yet */
  function serverTotal(d){
    if(!logged()) return null;
    var c=M.cache[d]||{t:0,v:0};
    return (c.t|0)+pendingTimer(d)+(c.v|0)+pendingVideo(d);
  }

  function api(path,opt){
    opt=opt||{};
    return A.token().then(function(t){
      var h={apikey:A.key,'Content-Type':'application/json'};
      if(t) h.Authorization='Bearer '+t;
      if(opt.headers) for(var k in opt.headers) h[k]=opt.headers[k];
      return fetch(A.url+path,{method:opt.method||'GET',headers:h,body:opt.body,keepalive:!!opt.keepalive}).then(function(r){
        return r.text().then(function(txt){
          if(!r.ok){ var e=new Error('HTTP '+r.status); e.status=r.status; e.body=txt; throw e; }
          if(!txt) return null;
          try{ return JSON.parse(txt); }catch(e){ return null; }
        });
      });
    });
  }

  /* rows to add: one per day for the timer, one for today's video time.
     The id carries the running total, so a retry of the same state cannot double count. */
  function rows(){
    var out=[], d=days(), k, delta, t=today(), v=S.videoToday()|0, dv;
    for(k in d){
      delta=Math.max(0,(d[k]|0)-(M.pushed[k]|0));
      if(delta>0) out.push({id:'t-'+k+'-'+(d[k]|0), day:k, sec:Math.min(delta,86400), src:'timer', ended_at:new Date().toISOString()});
    }
    dv=Math.max(0,v-(M.pushed[t]|0));
    if(dv>0) out.push({id:'v-'+t+'-'+v, day:t, sec:Math.min(dv,86400), src:'video', ended_at:new Date().toISOString()});
    return out;
  }

  function push(keep){
    if(!logged()) return Promise.resolve(false);
    var rs=rows(); if(!rs.length) return Promise.resolve(false);
    return api('/rest/v1/study_sessions',{method:'POST',keepalive:keep,headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(rs)})
      .then(function(){
        var d=days(), i, r;
        for(i=0;i<rs.length;i++){
          r=rs[i];
          if(r.src==='video') M.pushedVideo[r.day]=S.videoToday()|0;
          else M.pushed[r.day]=d[r.day]|0;
        }
        saveM();
        return true;
      });
  }

  function pull(){
    return api('/rest/v1/rpc/study_summary',{method:'POST',body:JSON.stringify({p_days:120})}).then(function(list){
      var c={}, i, r;
      for(i=0;i<(list||[]).length;i++){ r=list[i]; c[r.day]={t:r.timer_sec|0,v:r.video_sec|0}; }
      M.cache=c; M.at=Date.now(); saveM();
      return true;
    });
  }

  function pullGoal(){
    return api('/rest/v1/study_settings?select=goal,updated_at').then(function(list){
      var r=list&&list[0]; if(!r) return null;
      var at=Date.parse(r.updated_at)||0;
      if(at>M.goalAt){ M.goal=r.goal|0; M.goalAt=at; saveM(); if(S.goal()!==M.goal) S.setGoal(M.goal); }
      return M.goal;
    });
  }

  function pushGoal(g){
    if(!logged()) return Promise.resolve(false);
    return api('/rest/v1/study_settings?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({goal:g,updated_at:new Date().toISOString()})})
      .then(function(list){
        var r=list&&list[0];
        if(r){ M.goal=r.goal|0; M.goalAt=Date.parse(r.updated_at)||Date.now(); saveM(); }
        return true;
      });
  }

  function sync(){
    if(!logged()){ status(''); fire(); return Promise.resolve(); }
    if(busy){ return Promise.resolve(); }
    busy=true; status('بيزامن…');
    var pushed=false;
    return push(false)
      .then(function(p){ pushed=p; return pull(); })
      .then(pullGoal)
      .then(function(){ status(pushed?'اتحفظ على حسابك · متزامن':'متزامن'); })
      .catch(function(e){ status(e&&e.status===401?'سجّل دخول تاني عشان يتزامن':'مش قادر يزامن دلوقتي، هيتحفظ لما النت يرجع'); })
      .then(function(){ busy=false; fire(); });
  }

  function queue(){
    if(!logged()) return;
    if(queued) clearTimeout(queued);
    queued=setTimeout(function(){ queued=null; sync(); },2500);
  }

  /* wrap the two writes the pages make, so a finished block reaches the account */
  var add=S.add;
  if(typeof add==='function') S.add=function(sec){ var r=add.apply(S,arguments); queue(); return r; };
  var setGoal=S.setGoal;
  if(typeof setGoal==='function') S.setGoal=function(m){ var r=setGoal.apply(S,arguments); if(logged()) pushGoal(Math.max(10,Math.min(720,parseInt(m,10)||120))).catch(function(){}); return r; };

  window.addEventListener('pagehide',function(){ if(logged()&&rows().length) push(true).catch(function(){}); });
  document.addEventListener('visibilitychange',function(){ if(!document.hidden){ sync(); } });
  window.addEventListener('online',function(){ sync(); });

  window.StudySync={sync:sync,serverTotal:serverTotal,logged:logged,status:status,meta:function(){ return M; }};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(sync,1200); });
  else setTimeout(sync,1200);
})();
