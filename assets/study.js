(function(){
  var M=window.Motiv; if(!M||!/study\.html$|\/study$/.test(location.pathname)) return;
  var TK='aplus-study-timer-v1', GAP=120, LIMIT_DAYS=30, GOAL=60;
  var st={run:false,last:0,sess:0};
  try{ var o=JSON.parse(localStorage.getItem(TK)||'null'); if(o&&typeof o==='object'){ st.run=!!o.run; st.sess=+o.sess||0; } }catch(e){}
  var $=function(id){ return document.getElementById(id); };
  var range=7;
  function save(){ try{ localStorage.setItem(TK,JSON.stringify({run:st.run,sess:st.sess})); }catch(e){} }
  function pad(n){ return (n<10?'0':'')+n; }
  function clock(s){ s=Math.max(0,Math.floor(s)); var h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=s%60; return (h?pad(h)+':':'')+pad(m)+':'+pad(x); }
  function dayKey(d){ return M.day(d); }
  function daysBack(n){ var out=[], now=new Date(); for(var i=n-1;i>=0;i--){ var d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i); out.push({k:dayKey(d),d:d}); } return out; }
  function streak(h){
    var d=new Date(), n=0, i=0;
    if((h[dayKey(d)]|0)<GOAL){ i=1; }
    for(;;i++){ var x=new Date(d.getFullYear(),d.getMonth(),d.getDate()-i); if((h[dayKey(x)]|0)>=GOAL) n++; else break; if(i>3650) break; }
    return n;
  }
  function sumDays(h,n){ return daysBack(n).reduce(function(a,x){ return a+(h[x.k]|0); },0); }
  function minsTxt(s){ s=s|0; if(s<60) return s>0?'أقل من دقيقة':'0 دقيقة'; return M.fmt(s); }
  /* manual timer: adds time only when no lesson video is playing (the lesson pages already count that) */
  var last=Date.now();
  st.run=false; save();
  function tick(){
    var now=Date.now(), d=Math.floor((now-last)/1000);
    last=now;
    if(!st.run||d<=0||document.hidden) return;
    if(d>GAP){ return; }
    var playing=!!(window.AplusIsPlaying&&window.AplusIsPlaying());
    st.sess+=d; if(!playing) M.addSeconds(d);
    save(); paint();
  }
  function toggle(){
    if(st.run){ st.run=false; } else { st.run=true; last=Date.now(); }
    save(); paint();
  }
  function resetSession(){ st.run=false; st.sess=0; save(); paint(); }
  function paintTimer(){
    $('t-clock').textContent=clock(st.sess);
    var b=$('t-toggle'); b.textContent=st.run?'وقّف':(st.sess?'كمّل':'ابدأ'); b.setAttribute('aria-pressed',st.run?'true':'false');
    $('t-state').textContent=st.run?'الوقت بيعدّ دلوقتي':(st.sess?'واقف. الوقت اتحفظ.':'جاهز تبدأ');
    $('t-reset').hidden=st.run||!st.sess;
  }
  function paintStats(){
    var h=M.history(), t=h[dayKey(new Date())]|0;
    $('s-today').textContent=t?minsTxt(t):'لسه ما ذاكرتش النهارده';
    $('s-goal').textContent=t>=GOAL?'وصلت لهدف النهارده':'الهدف دقيقة على الأقل';
    var ring=$('s-today').parentNode; if(ring) ring.style.setProperty('--p',Math.min(100,Math.round(t*100/GOAL))+'%');
    $('s-week').textContent=minsTxt(sumDays(h,7))||'0';
    $('s-month').textContent=minsTxt(sumDays(h,30))||'0';
    var s=streak(h); $('s-streak').textContent=s?s+(s===1?' يوم':' أيام')+' ورا بعض':'ابدأ سلسلتك النهارده';
  }
  function paintChart(){
    var h=M.history(), days=daysBack(range), max=60;
    days.forEach(function(x){ max=Math.max(max,h[x.k]|0); });
    var wrap=$('chart'); wrap.innerHTML='';
    wrap.className='chart chart-'+range;
    var list=[];
    days.forEach(function(x){
      var v=h[x.k]|0;
      var col=document.createElement('div'); col.className='bar-col';
      var b=document.createElement('div'); b.className='cbar'+(v>=GOAL?' hit':''); b.style.height=(v?Math.max(4,Math.round(v*150/max)):0)+'px';
      var label=(range===7?x.d.toLocaleDateString('ar-EG',{weekday:'short'}):x.d.getDate()+'');
      b.setAttribute('title',label+': '+(v?minsTxt(v):'ما ذاكرتش'));
      var lb=document.createElement('span'); lb.className='bar-l'; lb.textContent=label;
      col.appendChild(b); col.appendChild(lb); wrap.appendChild(col);
      list.push(label+': '+(v?minsTxt(v):'ما ذاكرتش'));
    });
    $('chart-list').textContent=list.join(' · ');
    Array.prototype.forEach.call(document.querySelectorAll('[data-range]'),function(bt){ bt.setAttribute('aria-pressed',+bt.getAttribute('data-range')===range?'true':'false'); });
  }
  function paint(){ paintTimer(); paintStats(); paintChart(); }
  function exportBackup(){
    var data={app:'aplus-study',v:1,exported:new Date().toISOString(),days:M.history()};
    var blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='study-backup-'+dayKey(new Date())+'.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); },4000);
    $('b-msg').textContent='اتحمّل ملف النسخة الاحتياطية.';
  }
  function importBackup(file){
    if(!file) return;
    if(file.size>2000000){ $('b-msg').textContent='الملف كبير أوي. اختار ملف النسخة الاحتياطية.'; return; }
    var rd=new FileReader();
    rd.onload=function(){
      try{
        var o=JSON.parse(String(rd.result));
        if(!o||o.app!=='aplus-study'||!o.days||typeof o.days!=='object') throw new Error('bad');
        var n=M.mergeHistory(o.days);
        $('b-msg').textContent=n?'اتدمج '+n+' يوم من النسخة. الأيام الأكبر هي اللي فضلت.':'مفيش حاجة جديدة في الملف.';
        paint();
      }catch(e){ $('b-msg').textContent='الملف ده مش نسخة احتياطية صح.'; }
    };
    rd.onerror=function(){ $('b-msg').textContent='مقدرتش أقرا الملف.'; };
    rd.readAsText(file);
  }
  function init(){
    $('t-toggle').addEventListener('click',toggle);
    $('t-reset').addEventListener('click',resetSession);
    Array.prototype.forEach.call(document.querySelectorAll('[data-range]'),function(bt){ bt.addEventListener('click',function(){ range=+bt.getAttribute('data-range'); paintChart(); }); });
    $('b-export').addEventListener('click',exportBackup);
    $('b-file').addEventListener('change',function(e){ importBackup(e.target.files&&e.target.files[0]); e.target.value=''; });
    setInterval(tick,1000);
    document.addEventListener('visibilitychange',function(){ last=Date.now(); });
    window.addEventListener('pagehide',function(){ tick(); st.run=false; save(); paint(); });
    paint();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
