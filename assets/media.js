(function(){
  var V=window.APLUS_VIDEOS||{}, P=window.APLUS_PDFS||{};
  var GH=window.APLUS_GH||{}, GHB=window.APLUS_GH_BASE||'', GP=window.APLUS_GH_PARTS||{};
  function parts(l){ return (l&&GP[l.n])||null; }
  function ghTotal(l){ var p=parts(l); if(p){ var t=0; for(var i=0;i<p.length;i++) t+=p[i][1]||0; return t; } return (window.APLUS_GH_SIZE||{})[l.n]||0; }
  function ghPartUrl(l,i){ var p=parts(l); return (p&&p[i])?GHB+p[i][0]:null; }
  function gh(l){ var p=parts(l); if(p) return GHB+p[0][0]; return GH[l.n]?GHB+GH[l.n]:null; }
  function ghSize(l){ var b=ghTotal(l); if(!b) return ''; var mb=b/1000000; return (mb>=10?Math.round(mb):mb.toFixed(1))+' ميجا'; }
  function mb2(b){ var mb=(b||0)/1000000; return (mb>=10?Math.round(mb):mb.toFixed(1))+' ميجا'; }
  var CACHE='aplus-vid-v1', KOK='aplus-off-ok-v1';
  var allRun=false, allStop=false, lastSt='', cur=null, blobUrl=null, act=false, lastSave=0, hooks=null, busy=false, pst=null;
  function S(){ return window.AplusSync; }
  function $(id){ return document.getElementById(id); }
  function mv(){ return $('mv'); }
  function ytEl(){ return document.getElementById('yt'); }
  function key(l){ var p=parts(l); if(p) return '/offline/gh/'+p[0][0]; return '/offline/'+(GH[l.n]?('gh/'+GH[l.n]):V[l.n]); }
  function keyAt(l,i){ var p=parts(l); return p?('/offline/gh/'+p[i][0]):key(l); }
  function allKeys(l){ var p=parts(l); if(p){ var a=[]; for(var i=0;i<p.length;i++) a.push(keyAt(l,i)); return a; } return (V[l.n]||GH[l.n])?[key(l)]:[]; }
  function unlocked(){ var s=S(); try{ var v=localStorage.getItem(KOK); return !!v && (!s||!s.uid()||v===s.uid()||!s.loggedIn()); }catch(e){ return false; } }
  function hasCache(){ return !!(window.caches); }
  function getSaved(l){
    if(!hasCache()||!(V[l.n]||GH[l.n])) return Promise.resolve(null);
    return caches.open(CACHE).then(function(c){ return c.match(key(l)); }).then(function(r){ return r?r.blob():null; }).catch(function(){ return null; });
  }
  function isSaved(l){
    if(!hasCache()) return Promise.resolve(false);
    var ks=allKeys(l); if(!ks.length) return Promise.resolve(false);
    return caches.open(CACHE).then(function(c){ return Promise.all(ks.map(function(k){ return c.match(k).then(function(r){ return !!r; }); })); })
      .then(function(a){ return a.every(Boolean); }).catch(function(){ return false; });
  }
  function sign(path){
    var s=S(); if(!s||!s.loggedIn()) return Promise.reject(new Error('login'));
    if(path.indexOf('2:')===0){
      return s.token().then(function(t){
        return fetch(s.url+'/functions/v1/sign2',{method:'POST',headers:{apikey:s.key,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({path:path.slice(2)})});
      }).then(function(r){ return r.json().then(function(j){ if(!r.ok||!j.url){ var e=new Error((j&&j.error)||('HTTP '+r.status)); e.status=r.status; throw e; } return j.url; }); });
    }
    return s.token().then(function(t){
      return fetch(s.url+'/storage/v1/object/sign/videos/'+path,{method:'POST',headers:{apikey:s.key,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:21600})});
    }).then(function(r){ return r.json().then(function(j){ if(!r.ok||!j.signedURL){ var e=new Error((j&&(j.message||j.error))||('HTTP '+r.status)); e.status=r.status; throw e; } return s.url+'/storage/v1'+j.signedURL; }); });
  }
  function canPlay(l){ if(GH[l.n]||parts(l)) return true; if(!V[l.n]) return false; var s=S(); return !!(s&&s.loggedIn()) || (unlocked()&&hasCache()); }
  function hasPdf(l){ return !!P[l.n]; }
  function say(msg){ var f=$('flash'); if(f){ f.textContent=msg; f.hidden=!msg; } }
  function pkey(l){ return '/offline/pdf/'+P[l.n]; }
  function getPdfSaved(l){
    if(!hasCache()||!P[l.n]) return Promise.resolve(null);
    return caches.open(CACHE).then(function(c){ return c.match(pkey(l)); }).then(function(r){ return r?r.blob():null; }).catch(function(){ return null; });
  }
  function fetchPdf(l){
    return sign(P[l.n]).then(function(u){ return fetch(u); }).then(function(r){ if(!r.ok){ var e=new Error('HTTP '+r.status); e.status=r.status; throw e; } return r.blob(); })
      .then(function(b){ var pb=new Blob([b],{type:'application/pdf'}); if(hasCache()) caches.open(CACHE).then(function(c){ return c.put(pkey(l),new Response(pb,{headers:{'Content-Type':'application/pdf'}})); }).then(chg).catch(function(){}); return pb; });
  }
  function canPreview(){ return !!navigator.pdfViewerEnabled && !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); }
  function openBlob(w,b,title){
    if(w||!canPreview()){ var u0=URL.createObjectURL(b); if(w){ try{ w.location.href=u0; return; }catch(e){} } var a=document.createElement('a'); a.href=u0; a.target='_blank'; a.rel='noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ if(!document.hidden) location.href=u0; },1200); return; }
    var u=URL.createObjectURL(b), o=document.createElement('div'); o.className='pdfov';
    o.innerHTML='<div class="pdfov-bar"><b>'+(title||'ملخص الدرس')+'</b><span><a class="btn primary" target="_blank" rel="noopener" href="'+u+'">فتح كامل ↗</a><button type="button" class="btn">إغلاق</button></span></div><iframe title="PDF" src="'+u+'#view=FitH"></iframe>';
    o.querySelector('button').onclick=function(){ o.remove(); setTimeout(function(){ try{ URL.revokeObjectURL(u); }catch(e){} },60000); };
    document.body.appendChild(o);
  }
  function openPdf(l,flash){
    var s=S(), say2=flash||say;
    var w=canPreview()?null:window.open('about:blank','_blank');
    getPdfSaved(l).then(function(b){
      if(b && unlocked() && (navigator.onLine===false || !s || !s.loggedIn())){ openBlob(w,b,'PDF · '+l.n); return; }
      if(!s||!s.loggedIn()){ if(w) w.close(); if(b) say2('ادخل كود الأوفلاين مرة وإنت أونلاين عشان الملخصات المحفوظة تفتح.'); else { say2('سجّل دخول الأول عشان تفتح ملخص الـPDF.'); if(s&&s.login) s.login(); } return; }
      if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(function(){});
      return fetchPdf(l).then(function(pb){ openBlob(w,pb,'PDF · '+l.n); }).catch(function(e){
        if(b && unlocked()){ openBlob(w,b,'PDF · '+l.n); return; }
        if(w) w.close();
        say2(e.status===400||e.status===403||e.status===404?'الحساب ده مش متفعّل لملفات الـPDF.':(navigator.onLine===false?'مفيش نت، والـPDF ده مش محفوظ. افتحه مرة وإنت أونلاين.':'مقدرتش أفتح الـPDF، جرّب تاني.'));
      });
    });
  }
  function savePdfs(){
    if(busy) return; var s=S();
    gate().then(function(){
      busy=true; var ks=Object.keys(P), done=0, fail=0;
      if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(function(){});
      return ks.reduce(function(p,k){ return p.then(function(){
        var l={n:+k}; st('بحمّل الملخصات '+done+' من '+ks.length);
        return getPdfSaved(l).then(function(b){ if(b){ done++; return; } return fetchPdf(l).then(function(){ done++; }).catch(function(){ fail++; }); });
      }); }, Promise.resolve()).then(function(){ busy=false; st('اتحفظ '+done+' ملخص'+(fail?' (فشل '+fail+')':'')); });
    }).catch(function(e){ busy=false; if(e&&e.message==='login'){ st('سجّل دخول الأول.'); if(S()&&S().login) S().login(); } });
  }

  /* v102: the file goes straight from the network into offline storage instead of being held in memory first,
     so an 80 MB lesson is written in one pass and a phone does not need room for two copies of it. */
  function grabInto(url,k,onp){
    return fetch(url).then(function(r){
      if(!r.ok){ var e=new Error('HTTP '+r.status); e.status=r.status; throw e; }
      var tot=+r.headers.get('content-length')||0, got=0, t0=Date.now();
      function prog(n){ got=n; if(onp) onp(got,tot,Date.now()-t0); }
      var body=r.body;
      if(body && window.TransformStream && body.pipeThrough){
        var ts=new TransformStream({transform:function(chunk,ctl){ prog(got+chunk.byteLength); ctl.enqueue(chunk); }});
        var out=new Response(body.pipeThrough(ts),{headers:{'Content-Type':'video/mp4'}});
        return caches.open(CACHE).then(function(c){ return c.put(new Request(k),out); });
      }
      return r.blob().then(function(b){ prog(b.size); return caches.open(CACHE).then(function(c){ return c.put(new Request(k),new Response(b,{headers:{'Content-Type':'video/mp4'}})); }); });
    });
  }
  function cacheVideo(l,onp){
    var p=parts(l);
    if(!p){
      return (gh(l)?Promise.resolve(gh(l)):sign(V[l.n])).then(function(u){
        return grabInto(u,key(l),function(g,t,ms){ if(onp) onp(Math.round(g*100/t),g,t,ms); });
      });
    }
    var totalB=0; for(var k=0;k<p.length;k++) totalB+=p[k][1]||0;
    var doneB=0, i=0;
    function next(){
      if(i>=p.length) return Promise.resolve();
      var idx=i;
      return grabInto(GHB+p[idx][0],keyAt(l,idx),function(g,t,ms){ if(onp&&totalB) onp(Math.round((doneB+g)*100/totalB),doneB+g,totalB,ms); })
        .then(function(){ doneB+=p[idx][1]||0; i++; return next(); });
    }
    return next();
  }
  function saveAll(mode){
    if(busy) return;
    if(!hasCache()){ st('المتصفح ده مش بيدعم الحفظ.'); return; }
    gate().then(function(){
      busy=true; allRun=true; allStop=false;
      var wl=null; try{ if(navigator.wakeLock) navigator.wakeLock.request('screen').then(function(x){ wl=x; }).catch(function(){}); }catch(e){}
      if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(function(){});
      var pk=Object.keys(P).map(Number).sort(function(a,b){return a-b;}), vk=Object.keys(V).map(Number).sort(function(a,b){return a-b;});
      if(mode==='v') pk=[]; if(mode==='p') vk=[];
      var total=pk.length+vk.length, done=0, fail=0, skipped=0, full=false;
      function ref(){ var l=cur; if(l) paintExtra(l,lastSt); }
      st('بجهّز الحفظ…'); ref();
      function one(kind,n){
        if(allStop||full) return Promise.resolve();
        var l={n:n}, isV=kind==='v', label=(isV?'فيديو ':'ملخص ')+n;
        var chk=isV?isSaved(l):getPdfSaved(l).then(function(b){ return !!b; });
        return chk.then(function(have){
          if(have){ done++; skipped++; return; }
          st('بحمّل '+label+' ('+(done+fail+1)+' من '+total+')…');
          var job=isV?cacheVideo(l,function(pc,got,tot,ms){ st('بحمّل '+label+' '+pc+'% ('+(done+fail+1)+' من '+total+')'+(speedTxt(got,tot,ms)?' · '+speedTxt(got,tot,ms):'')); }):fetchPdf(l);
          return job.then(function(){ done++; }).catch(function(e){
            if(e&&(e.name==='QuotaExceededError'||/quota/i.test(e.message||''))){ full=true; return; }
            fail++;
          });
        });
      }
      var seq=pk.map(function(n){ return ['p',n]; }).concat(vk.map(function(n){ return ['v',n]; }));
      return seq.reduce(function(p,it){ return p.then(function(){ return one(it[0],it[1]); }); }, Promise.resolve()).then(function(){
        busy=false; allRun=false; if(wl){ try{ wl.release(); }catch(e){} }
        var msg=full?'المساحة على الجهاز خلصت. اتحفظ '+done+' من '+total+'. امسح حاجة وكمّل (الضغط تاني بيكمّل من حيث وقف).'
          :allStop?'وقفت. اتحفظ '+done+' من '+total+'. اضغط تاني عشان تكمّل.'
          :'اتحفظ '+done+' من '+total+(fail?' (فشل '+fail+'، اضغط تاني يكمّل الباقي)':'')+(skipped?' · منهم '+skipped+' كانوا محفوظين':'');
        st(msg); ref(); if(!cur) say(msg);
      });
    }).catch(function(e){ busy=false; allRun=false; if(e&&e.message==='login'){ st('سجّل دخول الأول.'); if(S()&&S().login) S().login(); } });
  }

  function savedStatus(){
    var out={v:{},p:{},hv:{},hp:{}};
    Object.keys(V).forEach(function(n){ out.hv[n]=1; }); Object.keys(GH).forEach(function(n){ out.hv[n]=1; }); Object.keys(P).forEach(function(n){ out.hp[n]=1; });
    if(!hasCache()) return Promise.resolve(out);
    return caches.open(CACHE).then(function(c){
      var jobs=[]; Object.keys(V).forEach(function(n){ jobs.push(isSaved({n:+n}).then(function(ok){ if(ok) out.v[n]=1; })); });
      Object.keys(P).forEach(function(n){ jobs.push(c.match(pkey({n:+n})).then(function(r){ if(r) out.p[n]=1; })); });
      return Promise.all(jobs);
    }).then(function(){ return out; }).catch(function(){ return out; });
  }
  function hide(){
    var v=mv(); if(v){ try{ v.pause(); }catch(e){} v.hidden=true; v.removeAttribute('src'); v.load&&v.load(); }
    var y=ytEl(); if(y) y.style.display='';
    if(blobUrl){ try{ URL.revokeObjectURL(blobUrl); }catch(e){} blobUrl=null; }
    if(pst){ pst.urls.forEach(function(u){ try{ URL.revokeObjectURL(u); }catch(e){} }); pst=null; }
    dropBar();
    act=false; cur=null; var x=$('p-extra'); if(x) x.innerHTML='';
  }
  function active(){ return act; }
  function absolute(){ var v=mv(); if(!v) return 0; var t=v.currentTime||0; return pst?((pst.off[pst.i]||0)+t):t; }
  function flushPos(){ var v=mv(); if(act&&v&&hooks&&cur){ hooks.save(absolute()); } }
  function clock2(s){ s=Math.max(0,Math.floor(s||0)); var m=Math.floor(s/60), h=Math.floor(m/60); m=m%60; var ss=s%60; function p(x){ return (x<10?'0':'')+x; } return h?(h+':'+p(m)+':'+p(ss)):(m+':'+p(ss)); }
  function frameEl(){ return document.querySelector('.frame')||(mv()&&mv().parentNode)||null; }
  function dropBar(){ var b=$('p-pbar'); if(b) b.remove(); }
  function paintParts(){
    var e=$('p-parts'); if(!e) return;
    e.textContent = (pst&&pst.p&&pst.p.length>1)? ('الجزء '+(pst.i+1)+' من '+pst.p.length) : '';
  }
  function buildBar(){
    dropBar(); var f=frameEl(); if(!f||!pst) return;
    var d=document.createElement('div'); d.id='p-pbar'; d.className='p-pbar';
    d.setAttribute('role','group'); d.setAttribute('aria-label','تقدم الدرس كله');
    d.innerHTML='<span class="p-parts" id="p-parts"></span><input type="range" id="p-seek" min="0" max="1000" step="1" value="0" aria-label="موضع الدرس كله"><span class="p-time" id="p-time">0:00 / 0:00</span>';
    if(f.parentNode&&f.parentNode.classList.contains('player')){ f.insertAdjacentElement('afterend',d); }
    else if(f.parentNode){ f.parentNode.insertBefore(d,f.nextSibling); }
    else { f.appendChild(d); }
    paintParts();
    var r=d.querySelector('#p-seek');    r.addEventListener('input',function(){ d.setAttribute('data-drag','1'); });
    r.addEventListener('change',function(){ d.removeAttribute('data-drag'); var total=pst?pst.off[pst.off.length-1]:0; jumpTo((+r.value/1000)*total); });
    paintBar();
  }
  function paintBar(){
    if(!pst) return; var bar=$('p-pbar'); if(!bar) return; paintParts();
    var r=$('p-seek'), tEl=$('p-time'); if(!r||!tEl) return;
    var total=pst.off[pst.off.length-1], a=absolute();
    if(!bar.getAttribute('data-drag')) r.value=String(Math.round(total?(a/total)*1000:0));
    tEl.textContent=clock2(a)+' / '+clock2(total);
  }
  function jumpTo(t){
    if(!pst) return; var v=mv(); if(!v) return;
    var off=pst.off, i=0;
    for(var k=off.length-2;k>=0;k--){ if(t>=off[k]-0.05){ i=k; break; } }
    var local=Math.max(0,t-off[i]);
    if(i===pst.i){ try{ v.currentTime=local; }catch(e){} }
    else { loadPart(i,local); }
    paintBar();
  }
  function loadPart(i,local){
    var v=mv(); if(!v||!pst) return;
    pst.i=i; paintParts();
    v.src=pst.urls[i]||ghPartUrl(pst.l,i);
    var once=function(){ v.removeEventListener('loadedmetadata',once); if(local>0){ try{ v.currentTime=local; }catch(e){} } var pr=v.play(); if(pr&&pr.catch) pr.catch(function(){}); paintBar(); };
    v.addEventListener('loadedmetadata',once);
    v.load();
  }
  function playParts(l,p,startAt){
    var v=mv(); if(!v) return;
    var off=[0], s=0, i;
    for(i=0;i<p.length;i++){ s+=(p[i][2]||0); off.push(s); }
    pst={l:l, p:p, off:off, i:0, urls:[]};
    v.ontimeupdate=function(){ var n=Date.now(); if(n-lastSave>4000){ lastSave=n; flushPos(); } paintBar(); };
    v.onpause=function(){ flushPos(); };
    v.onended=function(){
      if(!act||!pst) return;
      if(pst.i<pst.p.length-1){ loadPart(pst.i+1,0); return; }
      if(hooks) hooks.end();
    };
    v.onerror=function(){ if(!act) return; say('الفيديو مش بيشتغل. تأكد من النت أو افتحه على يوتيوب.'); };
    var t=startAt||0; if(l.dur&&t>l.dur-15) t=0;
    var go=function(){
      var j=0; for(var k=off.length-2;k>=0;k--){ if(t>=off[k]-0.05){ j=k; break; } }
      loadPart(j,Math.max(0,t-off[j]));
      buildBar();
    };
    if(!hasCache()){ go(); return; }
    caches.open(CACHE).then(function(c){ return Promise.all(p.map(function(x,idx){ return c.match(keyAt(l,idx)).then(function(r){ return r?r.blob():null; }); })); })
      .then(function(bs){ if(bs.every(Boolean)&&pst&&pst.l===l){ pst.urls=bs.map(function(b){ return URL.createObjectURL(b); }); } })
      .then(go).catch(go);
  }
  function play(l,startAt,h){
    var v=mv(); if(!v) return;
    cur=l; hooks=h; act=true; lastSave=0;
    var y=ytEl(); if(y) y.style.display='none';
    v.hidden=false;
    if(blobUrl){ try{ URL.revokeObjectURL(blobUrl); }catch(e){} blobUrl=null; }
    if(pst){ pst.urls.forEach(function(u){ try{ URL.revokeObjectURL(u); }catch(e){} }); pst=null; }
    dropBar();
    var pp=parts(l);
    if(pp){ paintExtra(l); playParts(l,pp,startAt); return; }
    var go=function(src){
      v.src=src;
      var st=startAt||0, d=l.dur||0; if(st>0&&d&&st>d-15) st=0;
      var once=function(){ v.removeEventListener('loadedmetadata',once); if(st>0){ try{ v.currentTime=st; }catch(e){} } var pr=v.play(); if(pr&&pr.catch) pr.catch(function(){}); };
      v.addEventListener('loadedmetadata',once);
      v.load();
    };
    v.ontimeupdate=function(){ var n=Date.now(); if(n-lastSave>4000){ lastSave=n; flushPos(); } };
    v.onpause=function(){ flushPos(); };
    v.onended=function(){ if(hooks) hooks.end(); };
    v.onerror=function(){ if(!act) return; say('الفيديو مش بيشتغل. تأكد من النت أو افتحه على يوتيوب.'); };
    paintExtra(l);
    getSaved(l).then(function(b){
      if(b){ if(GH[l.n]||unlocked()){ blobUrl=URL.createObjectURL(b); go(blobUrl); return; } }
      var ghu=gh(l); if(ghu){ go(ghu); return; }
      return sign(V[l.n]).then(go).catch(function(e){
        say(e.status===400||e.status===403||e.status===404?'الحساب ده مش متفعّل للفيديوهات الخاصة. افتح الدرس على يوتيوب.':'مقدرتش أحمّل الفيديو. افتحه على يوتيوب أو جرّب تاني.');
      });
    });
  }
  /* v100: the download button asks for a code first. This is a speed bump, not protection:
     the file itself lives at a public URL, so anyone who reads the page source can still fetch it. */
  var DLK='aplus-dl-ok-v1', DLH='2085917571';
  function dlHash(v){ var h=5381, i; v=String(v||'').replace(/\s/g,''); for(i=0;i<v.length;i++){ h=((h*33)^v.charCodeAt(i))>>>0; } return String(h>>>0); }
  function dlOk(){ try{ return localStorage.getItem(DLK)==='1'; }catch(e){ return false; } }
  function dlUnlock(){ try{ localStorage.setItem(DLK,'1'); }catch(e){} }
  function askDl(cb){
    var m=document.createElement('div'); m.className='mdl';
    m.innerHTML='<div class="box" role="dialog" aria-modal="true"><h3>تحميل الفيديو</h3>'+
      '<p>اكتب رمز التحميل عشان التنزيل يبدأ. بعد أول مرة هيفتح على الجهاز ده لوحده.</p>'+
      '<input id="dl-code" type="text" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="الرمز" dir="ltr">'+
      '<div class="msg" id="dl-msg"></div>'+
      '<div class="acts"><button class="btn primary" id="dl-ok" type="button">تحميل</button><button class="btn" id="dl-x" type="button">إلغاء</button></div></div>';
    document.body.appendChild(m);
    var inp=m.querySelector('#dl-code'), msg=m.querySelector('#dl-msg'), okb=m.querySelector('#dl-ok');
    function close(){ m.remove(); }
    m.querySelector('#dl-x').onclick=close;
    m.addEventListener('click',function(e){ if(e.target===m) close(); });
    function submit(){
      var v=inp.value; if(!v){ msg.textContent='اكتب الرمز.'; inp.focus(); return; }
      if(dlHash(v)!==DLH){ msg.textContent='الرمز غلط. جرّب تاني.'; inp.value=''; inp.focus(); return; }
      dlUnlock(); close(); cb();
    }
    okb.onclick=submit;
    inp.addEventListener('keydown',function(e){ if(e.key==='Enter') submit(); });
    inp.focus();
  }
  function wireDl(root){
    var as=root.querySelectorAll('a[id^="p-dl"]');
    Array.prototype.forEach.call(as,function(a){
      a.addEventListener('click',function(ev){
        if(dlOk()) return;
        ev.preventDefault();
        askDl(function(){ a.click(); });
      });
    });
  }
  function paintExtra(l,msg){
    var x=$('p-extra'); if(!x) return;
    isSaved(l).then(function(saved){
      if(!cur||cur!==l) return;
      var pp=parts(l), dl='';
      if(pp){ dl=pp.map(function(q,i){ return '<a class="btn primary" id="p-dl'+(i+1)+'" href="'+GHB+q[0]+'" download="'+l.n+'-'+(i+1)+'.mp4" target="_blank" rel="noopener">تنزيل الجزء '+(i+1)+' · '+mb2(q[1])+'</a>'; }).join('')+'<span class="p-size" id="p-size">الحجم الكلي '+ghSize(l)+'</span>'; }
      else if(gh(l)){ dl='<a class="btn primary" id="p-dl" href="'+gh(l)+'" download="'+l.n+'.mp4" target="_blank" rel="noopener">تنزيل الفيديو (MP4)'+(ghSize(l)?' · '+ghSize(l):'')+'</a>'; }
      x.innerHTML='<button class="btn" type="button" id="p-off">'+(saved?'محفوظ أوفلاين (مسح)':'حفظ للأوفلاين')+'</button>'+dl+(P[l.n]?'<button class="btn" type="button" id="p-pdf">ملخص PDF</button>':'')+(allRun?'<button class="btn" type="button" id="p-stop">إيقاف الحفظ</button>':'<button class="btn primary" type="button" id="p-allvid">حفظ كل الفيديوهات أوفلاين</button><button class="btn primary" type="button" id="p-allpdf">حفظ كل الملخصات (PDF) أوفلاين</button>')+'<span class="off-st" id="p-st">'+(msg||(allRun?lastSt:''))+'</span>';
      $('p-off').onclick=function(){ saved?removeSaved(l):saveOffline(l); };
      wireDl(x);
      var pb=$('p-pdf'); if(pb) pb.onclick=function(){ openPdf(l); };
      var ap=$('p-allpdf'); if(ap) ap.onclick=function(){ saveAll('p'); };
      var aa=$('p-allvid'); if(aa) aa.onclick=function(){ saveAll('v'); };
      var sp=$('p-stop'); if(sp) sp.onclick=function(){ allStop=true; st('بوقّف بعد الملف الحالي…'); };
    });
  }
  /* v102: the save line shows how fast it is going and how much is left */
  function speedTxt(got,tot,ms){
    if(!got||!ms) return '';
    var v=(got/1048576)/(ms/1000); if(!isFinite(v)||v<=0) return '';
    var out=v>=1? (v.toFixed(1)+' ميجا/ث') : (Math.round(v*1024)+' ك.ب/ث');
    if(tot&&tot>got){ var left=((tot-got)/1048576)/v; out+=' · باقي '+(left>=60? Math.round(left/60)+' دقيقة' : Math.max(1,Math.round(left))+' ثانية'); }
    return out;
  }
  function saveTxt(pc,got,tot,ms){ var sp=speedTxt(got,tot,ms); return 'بحمّل '+pc+'%'+(sp?' · '+sp:''); }
  function chg(){ try{ window.dispatchEvent(new Event('aplus-offline')); }catch(e){} }
  function st(t){ lastSt=t||''; if(savingN!=null){ try{ window.dispatchEvent(new CustomEvent('aplus-save-st',{detail:{n:savingN,t:lastSt}})); }catch(e){} } var e=$('p-st'); if(e) e.textContent=lastSt; }
  function removeSaved(l){ caches.open(CACHE).then(function(c){ return Promise.all(allKeys(l).map(function(k){ return c.delete(k); })); }).then(function(){ chg(); paintExtra(l,'اتمسحت النسخة المحفوظة.'); }); }
  function gate(){
    return new Promise(function(res,rej){
      if(unlocked()){ res(); return; }
      var s=S(); if(!s||!s.loggedIn()){ rej(new Error('login')); return; }
      var m=document.createElement('div'); m.className='mdl';
      m.innerHTML='<div class="box"><h3>كود الحفظ الأوفلاين</h3><p>اكتب الكود عشان تفتح وضع الحفظ على الجهاز.</p><input id="off-code" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="الكود"><div class="msg" id="off-msg"></div><div class="acts"><button class="btn primary" id="off-ok" type="button">تأكيد</button><button class="btn" id="off-x" type="button">إلغاء</button></div></div>';
      document.body.appendChild(m);
      var inp=m.querySelector('#off-code'), msg=m.querySelector('#off-msg');
      function close(){ m.remove(); }
      m.querySelector('#off-x').onclick=function(){ close(); rej(new Error('cancel')); };
      function submit(){
        var code=inp.value.replace(/\D/g,''); if(!code){ msg.textContent='اكتب الكود.'; return; }
        msg.textContent='…';
        s.token().then(function(t){ return fetch(s.url+'/rest/v1/rpc/check_offline_code',{method:'POST',headers:{apikey:s.key,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({code:code})}); })
          .then(function(r){ return r.json().then(function(j){ if(r.ok&&j===true){ try{ localStorage.setItem(KOK,s.uid()); }catch(e){} close(); res(); } else { msg.textContent=(r.ok?'الكود غلط.':'مش متفعّل على الحساب ده.'); } }); })
          .catch(function(){ msg.textContent='مشكلة في الاتصال.'; });
      }
      m.querySelector('#off-ok').onclick=submit; inp.addEventListener('keydown',function(e){ if(e.key==='Enter') submit(); }); inp.focus();
    });
  }
  var savingN=null;
  function toggleSave(l){ isSaved(l).then(function(s){ if(s){ removeSaved(l); } else { savingN=l.n; saveOffline(l); } }); }
  function saveOffline(l){
    if(busy) return; savingN=l.n;
    if(!hasCache()){ st('المتصفح ده مش بيدعم الحفظ.'); return; }
    var open=gate(); /* every lesson, GitHub-hosted or not, needs the offline code */
    open.then(function(){
      busy=true; st('بحمّل…');
      if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(function(){});
      return cacheVideo(l,function(pc,got,tot,ms){ st(saveTxt(pc,got,tot,ms)); })
      .then(function(){ busy=false; savingN=null; chg(); paintExtra(l,'اتحفظ على الجهاز'); })
      .catch(function(e){ busy=false; st('فشل الحفظ. جرّب تاني.'); setTimeout(function(){ savingN=null; chg(); },2500); });
    }).catch(function(e){ if(e&&e.message==='login'){ st('سجّل دخول الأول.'); if(S()&&S().login) S().login(); } else if(e&&e.message==='cancel'){ savingN=null; st(''); } });
  }
  window.addEventListener('pagehide',flushPos);
  window.addEventListener('offline',function(){ say('انت أوفلاين. الموقع والاختبارات والتقدم شغالين، والفيديوهات والملخصات المحفوظة بس هي اللي تفتح.'); });
  window.addEventListener('online',function(){ say(''); });
  window.AplusMedia={savedStatus:savedStatus,canPlay:canPlay,play:play,hide:hide,active:active,hasPdf:hasPdf,openPdf:openPdf,toggleSave:toggleSave,ghSize:ghSize};
})();
