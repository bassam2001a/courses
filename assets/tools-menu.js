/* v97 - phone: lesson tools fold into one "tools" menu inside the player card (A+, Network+, Offline).
   The button (.p-tools) names its target with aria-controls; CSS shows the button only on phones. */
(function(){
  function wire(tb){
    var id=tb.getAttribute('aria-controls'); if(!id) return;
    var tgt=document.getElementById(id);
    function sync(){ var has=!!(tgt&&tgt.children.length); tb.hidden=!has; if(!has&&tgt){ tgt.classList.remove('open'); tb.setAttribute('aria-expanded','false'); tb.textContent='\u0623\u062f\u0648\u0627\u062a \u25be'; } }
    if(tgt&&window.MutationObserver) new MutationObserver(sync).observe(tgt,{childList:true});
    sync();
    tb.addEventListener('click',function(){
      var x=document.getElementById(id); if(!x) return;
      var o=x.classList.toggle('open');
      tb.setAttribute('aria-expanded',o?'true':'false');
      tb.textContent=o?'\u0623\u062f\u0648\u0627\u062a \u25b4':'\u0623\u062f\u0648\u0627\u062a \u25be';
    });
  }
  var a=document.querySelectorAll('.p-tools'); for(var i=0;i<a.length;i++) wire(a[i]);
})();
