(function(){
  var VER='v83', K='aplus-theme', root=document.documentElement;
  var SVG_MOON='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var SVG_SUN='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var SVG_HOME='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>';
  var SVG_CLOCK='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  var SVG_MARK='<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="9" fill="currentColor"/><path d="M9 11h14M9 16h14M9 21h9" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>';
  function get(){ try{ return localStorage.getItem(K); }catch(e){ return null; } }
  function sys(){ return window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'; }
  function cur(){ return get()||sys(); }
  function apply(t){
    root.setAttribute('data-theme',t);
    var m=document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute('content',t==='dark'?'#0b1623':'#0369a1');
    var b=document.getElementById('theme-btn');
    if(b){
      b.innerHTML=(t==='dark'?SVG_SUN:SVG_MOON);
      var lbl=t==='dark'?'الوضع الفاتح':'الوضع الداكن';
      b.setAttribute('aria-label',lbl); b.setAttribute('title',lbl);
    }
  }
  apply(cur());
  window.addEventListener('DOMContentLoaded',function(){
    var path=location.pathname, here=/study\.html$/.test(path)?'study':(/index\.html$|\/$/.test(path)||!/\.html$/.test(path)?'home':'course');
    // top bar: brand, desktop links, theme toggle, version
    var top=document.createElement('header'); top.className='topbar';
    top.innerHTML='<div class="tb-in">'+
      '<a class="tb-brand" href="index.html">'+SVG_MARK+'<span>كورساتي</span></a>'+
      '<nav class="tb-nav" aria-label="التنقل الرئيسي">'+
        '<a href="index.html"'+(here==='home'?' aria-current="page"':'')+'>الرئيسية</a>'+
        '<a href="study.html"'+(here==='study'?' aria-current="page"':'')+'>وقت المذاكرة</a>'+
      '</nav>'+
      '<span class="tb-end"><button id="theme-btn" type="button" class="theme-btn"></button><span class="ver"></span></span>'+
    '</div>';
    document.body.insertBefore(top,document.body.firstChild);
    var vs=top.querySelector('.ver'); vs.textContent=VER;
    var b=document.getElementById('theme-btn');
    b.onclick=function(){ var n=cur()==='dark'?'light':'dark'; try{ localStorage.setItem(K,n); }catch(e){} apply(n); };
    apply(cur());
    // bottom nav for phones
    var nav=document.createElement('nav'); nav.className='bnav'; nav.setAttribute('aria-label','التنقل السريع');
    nav.innerHTML='<a href="index.html"'+(here==='home'?' aria-current="page"':'')+'>'+SVG_HOME+'<span>الرئيسية</span></a>'+
      '<a href="study.html"'+(here==='study'?' aria-current="page"':'')+'>'+SVG_CLOCK+'<span>وقت المذاكرة</span></a>';
    document.body.appendChild(nav);
    // install (PWA)
    var box=document.getElementById('install-box'); if(!box) return;
    var ev=null, ios=/iphone|ipad|ipod/i.test(navigator.userAgent), standalone=(navigator.standalone===true)||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches);
    if(standalone) return;
    function show(txt,btn){ box.hidden=false; box.innerHTML='<span class="inst-t">'+txt+'</span>'+(btn?'<button type="button" class="btn primary" id="inst-btn">ثبّت الموقع كتطبيق</button>':''); var ib=document.getElementById('inst-btn'); if(ib) ib.onclick=function(){ if(!ev) return; ev.prompt(); ev.userChoice.then(function(){ ev=null; box.hidden=true; }); }; }
    window.addEventListener('beforeinstallprompt',function(e){ e.preventDefault(); ev=e; show('ثبّت الموقع على جهازك زي أي تطبيق.',true); });
    window.addEventListener('appinstalled',function(){ box.hidden=true; });
    if(ios) show('على الآيفون: افتح الموقع في Safari، دوس زر المشاركة، وبعدين «إضافة إلى الشاشة الرئيسية».',false);
  });
})();
