/* Network+ offline layer.
   Separate from the A+ layer on purpose: own cache name (net-vid-v1), own keys (/offline/net/<n>),
   own source list (data/media-net.js). Nothing here reads or writes the A+ cache, the A+ keys or
   the Supabase signing path, and only network.html loads this file. */
(function () {
  if (window.AplusMedia) return; /* never fight another media layer for the same page */
  var V = window.NET_VIDEOS || {}, BASE = window.NET_BASE || '';
  var CACHE = 'net-vid-v1';
  var busy = false, allRun = false, allStop = false, lastSt = '', cur = null, blobUrl = null,
    act = false, lastSave = 0, hooks = null, savingN = null, wl = null;

  function $(id) { return document.getElementById(id); }
  function mv() { return $('mv'); }
  function ytEl() { return $('yt'); }
  function hasCache() { return !!(window.caches); }
  function urlOf(l) { var p = V[l.n]; if (!p) return null; return /^https?:/i.test(p) ? p : BASE + p; }
  function key(l) { return '/offline/net/' + l.n; }
  function say(msg) { var f = $('flash'); if (f) { f.textContent = msg; f.hidden = !msg; } }
  function st(t) {
    lastSt = t || '';
    if (savingN != null) { try { window.dispatchEvent(new CustomEvent('aplus-save-st', { detail: { n: savingN, t: lastSt } })); } catch (e) {} }
    var e = $('p-st'); if (e) e.textContent = lastSt;
  }
  function chg() { try { window.dispatchEvent(new Event('aplus-offline')); } catch (e) {} }

  function getSaved(l) {
    if (!hasCache() || !V[l.n]) return Promise.resolve(null);
    return caches.open(CACHE).then(function (c) { return c.match(key(l)); })
      .then(function (r) { return r ? r.blob() : null; }).catch(function () { return null; });
  }
  function isSaved(l) {
    if (!hasCache() || !V[l.n]) return Promise.resolve(false);
    return caches.open(CACHE).then(function (c) { return c.match(key(l)); })
      .then(function (r) { return !!r; }).catch(function () { return false; });
  }
  function savedStatus() {
    var out = { v: {}, p: {}, hv: {}, hp: {} };
    Object.keys(V).forEach(function (n) { out.hv[n] = 1; });
    if (!hasCache()) return Promise.resolve(out);
    return caches.open(CACHE).then(function (c) {
      var jobs = [];
      Object.keys(V).forEach(function (n) {
        jobs.push(c.match(key({ n: +n })).then(function (r) { if (r) out.v[n] = 1; }));
      });
      return Promise.all(jobs);
    }).then(function () { return out; }).catch(function () { return out; });
  }

  function canPlay(l) { return !!urlOf(l); }
  function hasPdf() { return false; }
  function openPdf() {}

  function fetchBlob(l, onp) {
    return fetch(urlOf(l), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      var tot = +r.headers.get('content-length') || 0, got = 0, parts = [],
        rd = r.body && r.body.getReader ? r.body.getReader() : null;
      if (!rd) return r.blob();
      return (function pump() {
        return rd.read().then(function (x) {
          if (x.done) return new Blob(parts, { type: 'video/mp4' });
          parts.push(x.value); got += x.value.length;
          if (tot && onp) onp(Math.round(got * 100 / tot));
          return pump();
        });
      })();
    });
  }

  function save(l) {
    if (busy) return;
    if (!hasCache()) { st('المتصفح ده مش بيدعم الحفظ.'); return; }
    if (!urlOf(l)) { st('الدرس ده لسه مفيش له فيديو أوفلاين.'); return; }
    busy = true; savingN = l.n; st('بحمّل…');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    fetchBlob(l, function (pc) { st('بحمّل ' + pc + '%'); })
      .then(function (b) {
        return caches.open(CACHE).then(function (c) {
          return c.put(key(l), new Response(b, { headers: { 'Content-Type': 'video/mp4' } }));
        });
      })
      .then(function () { busy = false; savingN = null; chg(); paintExtra(l, 'اتحفظ على الجهاز'); })
      .catch(function (e) {
        busy = false;
        if (e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''))) st('المساحة على الجهاز خلصت.');
        else if (e && e.status) st('فشل التحميل (HTTP ' + e.status + ').');
        else st('فشل الحفظ. جرّب تاني.');
        setTimeout(function () { savingN = null; chg(); }, 2500);
      });
  }

  function removeSaved(l) {
    caches.open(CACHE).then(function (c) { return c.delete(key(l)); })
      .then(function () { chg(); paintExtra(l, 'اتمسحت النسخة المحفوظة.'); });
  }

  function toggleSave(l) {
    isSaved(l).then(function (s) { if (s) removeSaved(l); else { savingN = l.n; save(l); } });
  }

  function saveAll() {
    if (busy) return;
    if (!hasCache()) { st('المتصفح ده مش بيدعم الحفظ.'); return; }
    var ks = Object.keys(V).map(Number).sort(function (a, b) { return a - b; });
    if (!ks.length) { st('لسه مفيش فيديوهات مربوطة بالدروس.'); return; }
    busy = true; allRun = true; allStop = false;
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (x) { wl = x; }).catch(function () {}); } catch (e) {}
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    var done = 0, fail = 0, skipped = 0, full = false, total = ks.length;
    function one(n) {
      if (allStop || full) return Promise.resolve();
      var l = { n: n };
      return isSaved(l).then(function (have) {
        if (have) { done++; skipped++; return; }
        savingN = n;
        st('بحمّل الدرس ' + n + ' (' + (done + fail + 1) + ' من ' + total + ')…');
        return fetchBlob(l, function (pc) { st('بحمّل الدرس ' + n + ' ' + pc + '% (' + (done + fail + 1) + ' من ' + total + ')'); })
          .then(function (b) {
            return caches.open(CACHE).then(function (c) {
              return c.put(key(l), new Response(b, { headers: { 'Content-Type': 'video/mp4' } }));
            });
          })
          .then(function () { done++; })
          .catch(function (e) {
            if (e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''))) { full = true; return; }
            fail++;
          });
      });
    }
    var seq = ks.reduce(function (p, n) { return p.then(function () { return one(n); }); }, Promise.resolve());
    seq.then(function () {
      busy = false; allRun = false; savingN = null;
      if (wl) { try { wl.release(); } catch (e) {} wl = null; }
      var msg = full ? 'المساحة على الجهاز خلصت. اتحفظ ' + done + ' من ' + total + '.'
        : allStop ? 'وقفت. اتحفظ ' + done + ' من ' + total + '. اضغط تاني عشان تكمّل.'
          : 'اتحفظ ' + done + ' من ' + total + (fail ? ' (فشل ' + fail + '، اضغط تاني يكمّل الباقي)' : '') + (skipped ? ' · منهم ' + skipped + ' كانوا محفوظين' : '');
      st(msg); chg(); if (!cur) say(msg);
    });
  }

  function paintExtra(l, msg) {
    var x = $('p-extra'); if (!x) return;
    isSaved(l).then(function (saved) {
      if (!cur || cur !== l) return;
      var has = !!urlOf(l);
      x.innerHTML = (has ? '<button class="btn" type="button" id="p-off">' + (saved ? 'محفوظ أوفلاين (مسح)' : 'حفظ للأوفلاين') + '</button>' : '<span class="off-st">الفيديو ده لسه مش مرفوع.</span>') +
        (allRun ? '<button class="btn" type="button" id="p-stop">إيقاف الحفظ</button>'
          : '<button class="btn primary" type="button" id="p-allvid">حفظ كل فيديوهات الكورس أوفلاين</button>') +
        '<span class="off-st" id="p-st">' + (msg || (allRun ? lastSt : '')) + '</span>';
      var off = $('p-off'); if (off) off.onclick = function () { if (saved) removeSaved(l); else { savingN = l.n; save(l); } };
      var aa = $('p-allvid'); if (aa) aa.onclick = saveAll;
      var sp = $('p-stop'); if (sp) sp.onclick = function () { allStop = true; st('بوقّف بعد الملف الحالي…'); };
    });
  }

  function hide() {
    var v = mv();
    if (v) { try { v.pause(); } catch (e) {} v.hidden = true; v.removeAttribute('src'); if (v.load) v.load(); }
    var y = ytEl(); if (y) y.style.display = '';
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
    act = false; cur = null;
    var x = $('p-extra'); if (x) x.innerHTML = '';
  }
  function active() { return act; }
  function flushPos() { var v = mv(); if (act && v && hooks && cur) hooks.save(v.currentTime || 0); }

  function play(l, startAt, h) {
    var v = mv(); if (!v || !urlOf(l)) return;
    cur = l; hooks = h; act = true; lastSave = 0;
    var y = ytEl(); if (y) y.style.display = 'none';
    v.hidden = false;
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
    function go(src) {
      v.src = src;
      var s0 = startAt || 0, d = l.dur || 0;
      if (s0 > 0 && d && s0 > d - 15) s0 = 0;
      var once = function () {
        v.removeEventListener('loadedmetadata', once);
        if (s0 > 0) { try { v.currentTime = s0; } catch (e) {} }
        var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
      };
      v.addEventListener('loadedmetadata', once);
      v.load();
    }
    v.ontimeupdate = function () { var n = Date.now(); if (n - lastSave > 4000) { lastSave = n; flushPos(); } };
    v.onpause = function () { flushPos(); };
    v.onended = function () { if (hooks) hooks.end(); };
    v.onerror = function () {
      if (!act) return;
      say(navigator.onLine === false ? 'مفيش نت، والدرس ده مش محفوظ على الجهاز.' : 'الفيديو مش بيشتغل. جرّب تاني أو نزّله أوفلاين.');
    };
    paintExtra(l);
    getSaved(l).then(function (b) {
      if (b) { blobUrl = URL.createObjectURL(b); go(blobUrl); return; }
      go(urlOf(l));
    });
  }

  window.addEventListener('pagehide', flushPos);
  window.addEventListener('offline', function () { say('انت أوفلاين. الدروس المحفوظة بس هي اللي هتفتح.'); });
  window.addEventListener('online', function () { say(''); });

  window.AplusMedia = {
    __net: true,
    savedStatus: savedStatus,
    canPlay: canPlay,
    play: play,
    hide: hide,
    active: active,
    hasPdf: hasPdf,
    openPdf: openPdf,
    toggleSave: toggleSave
  };
})();
