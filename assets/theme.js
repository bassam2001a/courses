(function(){
  var VER='v100', K='aplus-theme', root=document.documentElement;
  var SUN='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.9 1.9M16.9 16.9l1.9 1.9M18.8 5.2l-1.9 1.9M7.1 16.9l-1.9 1.9"/></svg>';
  var MOON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
  function get(){ try{ return localStorage.getItem(K); }catch(e){ return null; } }
  function sys(){ return window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'; }
  function cur(){ return get()||sys(); }
  function apply(t){
    root.setAttribute('data-theme',t);
    var m=document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute('content',t==='dark'?'#0a1522':'#0b6bb5');
    var b=document.getElementById('theme-btn');
    if(b){
      b.innerHTML=t==='dark'?SUN:MOON;
      b.setAttribute('aria-label',t==='dark'?'الوضع الفاتح':'الوضع الداكن');
      b.setAttribute('title',t==='dark'?'الوضع الفاتح':'الوضع الداكن');
    }
  }
  apply(cur());
  window.addEventListener('DOMContentLoaded',function(){
    var b=document.createElement('button'); b.id='theme-btn'; b.type='button'; b.className='theme-btn';
    b.onclick=function(){ var n=cur()==='dark'?'light':'dark'; try{ localStorage.setItem(K,n); }catch(e){} apply(n); };
    var slot=document.getElementById('tb-theme-slot');
    (slot||document.body).appendChild(b); apply(cur());
    var vv=document.createElement('div'); vv.className='ver'; vv.textContent=VER; document.body.appendChild(vv);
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
