/* v81 — shared chrome: top bar, bottom nav, study log helpers */
(function(){
  var VER='v92';
  var ICONS={
    home:'<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
    cpu:'<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20.5h8M12 16.5v4"/>',
    net:'<circle cx="12" cy="12" r="2.8"/><path d="M12 3v3.2M12 17.8V21M3 12h3.2M17.8 12H21M5.8 5.8l2.3 2.3M15.9 15.9l2.3 2.3M18.2 5.8l-2.3 2.3M8.1 15.9l-2.3 2.3"/>',
    book:'<path d="M4 5.5h6.5V19H4z"/><path d="M13.5 5.5H20V19h-6.5z"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.2V12l3.4 2"/>'
  };
  var PAGES=[
    {href:'index.html',label:'الرئيسية',icon:'home',title:'مكتبة كورساتي'},
    {href:'aplus.html',label:'A+',icon:'cpu',title:'CompTIA A+'},
    {href:'network.html',label:'نتوورك',icon:'net',title:'CompTIA Network+'},
    {href:'english.html',label:'إنجليزي',icon:'book',title:'كورس الإنجليزي'},
    {href:'study.html',label:'وقت المذاكرة',icon:'clock',title:'وقت المذاكرة'}
  ];
  function svg(name){ return '<svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[name]+'</svg>'; }
  function page(){ var p=(location.pathname||'').split('/').pop(); return p||'index.html'; }
  function pad(n){ return n<10?('0'+n):(''+n); }
  function dayKey(d){ d=d||new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }

  /* ---------- study log (shared by home + study page) ---------- */
  var SK='aplus-study-log-v1', GK='aplus-goal-v1';
  function loadLog(){
    try{ var o=JSON.parse(localStorage.getItem(SK)||'null'); if(o&&o.days) return o; }catch(e){}
    return {days:{},sessions:[]};
  }
  function saveLog(o){ try{ localStorage.setItem(SK,JSON.stringify(o)); }catch(e){} }
  function videoToday(){ try{ return (window.Motiv&&Motiv.studyToday)?(Motiv.studyToday()|0):0; }catch(e){ return 0; } }
  var StudyLog={
    dayKey:dayKey,
    videoToday:videoToday,
    manual:function(d){ return (loadLog().days[d||dayKey()]|0); },
    add:function(sec){ var o=loadLog(), d=dayKey(); o.days[d]=(o.days[d]|0)+Math.max(0,Math.round(sec)); saveLog(o); },
    addSession:function(s){ var o=loadLog(); o.sessions=o.sessions||[]; o.sessions.push(s); if(o.sessions.length>400) o.sessions=o.sessions.slice(-400); saveLog(o); },
    total:function(d){
      d=d||dayKey();
      var syn=(window.StudySync&&window.StudySync.serverTotal)?window.StudySync.serverTotal(d):null;
      if(syn!=null) return syn;
      return this.manual(d)+(d===dayKey()?videoToday():0);
    },
    goal:function(){ try{ var g=+localStorage.getItem(GK); if(g>0) return g; }catch(e){} return 120; },
    setGoal:function(m){ try{ localStorage.setItem(GK,String(m)); }catch(e){} },
    raw:loadLog,
    save:saveLog
  };
  window.StudyLog=StudyLog;

  /* ---------- top bar ---------- */
  function buildTop(){
    if(document.querySelector('.topbar')) return;
    var cur=page(), t='';
    for(var i=0;i<PAGES.length;i++){ if(PAGES[i].href===cur) t=PAGES[i].title; }
    if(!t){ var h=document.querySelector('.bar h1,.hero h1'); t=h?h.textContent.trim():'مكتبة كورساتي'; }
    var bar=document.createElement('header');
    bar.className='topbar';
    bar.innerHTML=
      '<a class="tb-brand" href="index.html" aria-label="الرئيسية"><span class="dot"></span><span class="tb-name">كورساتي</span></a>'+
      '<span class="tb-title">'+t.replace(/</g,'&lt;')+'</span>'+
      '<span class="tb-sp"></span>'+
      '<span class="tb-right"><span id="tb-stb-slot"></span><span id="tb-theme-slot"></span><span class="tb-ver">'+VER+'</span></span>';
    document.body.insertBefore(bar,document.body.firstChild);
  }
  /* ---------- bottom nav ---------- */
  function buildTabs(){
    if(document.querySelector('.tabbar')) return;
    var cur=page(), nav=document.createElement('nav');
    nav.className='tabbar'; nav.setAttribute('aria-label','أقسام الموقع');
    nav.innerHTML=PAGES.map(function(p){
      var on=(p.href===cur)?' aria-current="page"':'';
      return '<a class="tab" href="'+p.href+'"'+on+'>'+svg(p.icon)+'<span>'+p.label+'</span></a>';
    }).join('');
    document.body.appendChild(nav);
  }
  /* ---------- park the study pill + theme button in the top bar ---------- */
  function park(){
    var slot=document.getElementById('tb-stb-slot'), stb=document.querySelector('.stb');
    if(slot&&stb&&stb.parentNode!==slot) slot.appendChild(stb);
    var th=document.getElementById('theme-btn'), tslot=document.getElementById('tb-theme-slot');
    if(th&&tslot&&th.parentNode!==tslot) tslot.appendChild(th);
    var v=document.querySelector('.ver');
    if(v&&v.parentNode!==document.body) document.body.appendChild(v);
  }
  /* ---------- home quick stats ---------- */
  function homeStats(){
    var box=document.getElementById('home-stats'); if(!box) return;
    var mins=Math.round(StudyLog.total()/60), goal=StudyLog.goal();
    var pct=goal?Math.min(100,Math.round(mins*100/goal)):0;
    var st=''; try{ st=(window.Motiv&&Motiv.streak)?Motiv.streak():''; }catch(e){}
    box.innerHTML=
      '<div class="hs"><span class="hs-l">مذاكرة النهارده</span><span class="hs-v">'+(mins?mins+' د':'—')+'</span></div>'+
      '<div class="hs"><span class="hs-l">هدف النهارده</span><span class="hs-v">'+pct+'% <em>من '+goal+' د</em></span></div>'+
      '<div class="hs"><span class="hs-l">السلسلة</span><span class="hs-v">'+(st||'—')+'</span></div>';
  }
  function init(){
    buildTop(); buildTabs(); park(); homeStats();
    setTimeout(park,400); setTimeout(park,1200);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
  document.addEventListener('DOMContentLoaded',function(){ setTimeout(homeStats,600); });
  window.addEventListener('study-sync',homeStats);
})();
