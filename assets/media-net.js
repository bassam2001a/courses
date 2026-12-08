/* Network+ offline layer.
   Own cache (net-vid-v1), own keys (/offline/net/<n>), own source list (data/media-net.js).
   Nothing here reads or writes the A+ cache, the A+ keys or the Supabase signing path.

   v2 (fix): a saved copy is verified before it is called "saved" — download length vs
   content-length, the blob must decode (metadata), and the entry is read back from the
   cache with a size header. A copy that fails at play time is deleted, the row repaints,
   and playback falls back to the network when there is one. Saved state is re-checked on
   load, when the page becomes visible and on online/offline. Deleting asks first. */
(function () {
  if (window.AplusMedia) return; /* never fight another media layer for the same page */
  var V = window.NET_VIDEOS || {}, BASE = window.NET_BASE || '';
  var CACHE = 'net-vid-v1', K_MAN = 'net-off-manifest-v1';
  var busy = false, allRun = false, allStop = false, lastSt = '', cur = null, blobUrl = null,
    act = false, lastSave = 0, hooks = null, savingN = null, wl = null, srcIsBlob = false,
    persNote = '', revalT = null;

  function $(id) { return document.getElementById(id); }
  function mv() { return $('mv'); }
  function ytEl() { return $('yt'); }
  function hasCache() { return !!(window.caches); }
  function S() { return window.AplusSync; }
  /* same key as A+: one offline code unlocks the device for both courses */
  var KOK = 'aplus-off-ok-v1';
  function unlocked() { var s = S(); try { var v = localStorage.getItem(KOK); return !!v && (!s || !s.uid() || v === s.uid() || !s.loggedIn()); } catch (e) { return false; } }
  function gate() {
    return new Promise(function (res, rej) {
      if (unlocked()) { res(); return; }
      var s = S(); if (!s || !s.loggedIn()) { rej(new Error('login')); return; }
      var m = document.createElement('div'); m.className = 'mdl';
      m.innerHTML = '<div class="box"><h3>كود الحفظ الأوفلاين</h3><p>اكتب الكود عشان تفتح وضع الحفظ على الجهاز.</p><input id="off-code" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="الكود"><div class="msg" id="off-msg"></div><div class="acts"><button class="btn primary" id="off-ok" type="button">تأكيد</button><button class="btn" id="off-x" type="button">إلغاء</button></div></div>';
      document.body.appendChild(m);
      var inp = m.querySelector('#off-code'), msg = m.querySelector('#off-msg');
      function close() { m.remove(); }
      m.querySelector('#off-x').onclick = function () { close(); rej(new Error('cancel')); };
      function submit() {
        var code = inp.value.replace(/\D/g, ''); if (!code) { msg.textContent = 'اكتب الكود.'; return; }
        msg.textContent = '…';
        s.token().then(function (t) { return fetch(s.url + '/rest/v1/rpc/check_offline_code', { method: 'POST', headers: { apikey: s.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) }); })
          .then(function (r) { return r.json().then(function (j) { if (r.ok && j === true) { try { localStorage.setItem(KOK, s.uid()); } catch (e) {} close(); res(); } else { msg.textContent = (r.ok ? 'الكود غلط.' : 'مش متفعّل على الحساب ده.'); } }); })
          .catch(function () { msg.textContent = 'مشكلة في الاتصال.'; });
      }
      m.querySelector('#off-ok').onclick = submit; inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); inp.focus();
    });
  }
  function ghSize(l) { var b = (window.NET_SIZE || {})[l.n]; if (!b) return ''; var mb = b / 1000000; return (mb >= 10 ? Math.round(mb) : mb.toFixed(1)) + ' ميجا'; }
  function urlOf(l) { var p = V[l.n]; if (!p) return null; return /^https?:/i.test(p) ? p : BASE + p; }
  function key(l) { return '/offline/net/' + l.n; }
  function say(msg) { var f = $('flash'); if (f) { f.textContent = msg; f.hidden = !msg; } }
  function st(t) {
    lastSt = t || '';
    if (savingN != null) { try { window.dispatchEvent(new CustomEvent('aplus-save-st', { detail: { n: savingN, t: lastSt } })); } catch (e) {} }
    var e = $('p-st'); if (e) e.textContent = lastSt;
  }
  function chg() { try { window.dispatchEvent(new Event('aplus-offline')); } catch (e) {} }
  function mb(n) { return (n / 1048576).toFixed(1) + ' ميجا'; }

  /* ---------- what we verified ourselves ---------- */
  function manGet() { try { var m = JSON.parse(localStorage.getItem(K_MAN) || '{}'); return (m && typeof m === 'object') ? m : {}; } catch (e) { return {}; } }
  function manPut(m) { try { localStorage.setItem(K_MAN, JSON.stringify(m)); } catch (e) {} }
  function manSet(n, v) { var m = manGet(); if (v) m[n] = v; else delete m[n]; manPut(m); }

  function entryInfo(l) {
    if (!hasCache() || !V[l.n]) return Promise.resolve(null);
    return caches.open(CACHE).then(function (c) { return c.match(key(l)); }).then(function (r) {
      if (!r) return null;
      return { size: +(r.headers.get('x-off-size') || 0), type: r.headers.get('content-type') || '' };
    }).catch(function () { return null; });
  }
  function isSaved(l) { return entryInfo(l).then(function (i) { return !!i; }); }
  function savedStatus() {
    var out = { v: {}, p: {}, hv: {}, hp: {} };
    Object.keys(V).forEach(function (n) { out.hv[n] = 1; });
    if (!hasCache()) return Promise.resolve(out);
    var man = manGet();
    return caches.open(CACHE).then(function (c) {
      var jobs = [];
      Object.keys(V).forEach(function (n) {
        jobs.push(c.match(key({ n: +n })).then(function (r) {
          if (!r) return;
          var sz = +(r.headers.get('x-off-size') || 0), m = man[n];
          if (m && m.size && sz && m.size !== sz) return; /* stored copy is not the one we verified */
          out.v[n] = 1;
        }).catch(function () {}));
      });
      return Promise.all(jobs);
    }).then(function () { return out; }).catch(function () { return out; });
  }
  function removeEntry(l) {
    manSet(l.n, null);
    if (!hasCache()) return Promise.resolve();
    return caches.open(CACHE).then(function (c) { return c.delete(key(l)); }).catch(function () {});
  }
  function revalidate() {
    if (!hasCache()) return;
    var man = manGet(), changed = false;
    caches.open(CACHE).then(function (c) {
      var jobs = Object.keys(man).map(function (n) {
        return c.match('/offline/net/' + n).then(function (r) {
          if (!r) { delete man[n]; changed = true; return; }
          var sz = +(r.headers.get('x-off-size') || 0);
          if (man[n] && man[n].size && sz && man[n].size !== sz) {
            return c.delete('/offline/net/' + n).then(function () { delete man[n]; changed = true; });
          }
        }).catch(function () {});
      });
      return Promise.all(jobs);
    }).then(function () { if (changed) { manPut(man); chg(); } }).catch(function () {});
  }

  function canPlay(l) { return !!urlOf(l); }
  function hasPdf() { return false; }
  function openPdf() {}

  /* ---------- download + verify ---------- */
  function fetchBlob(l, onp) {
    return fetch(urlOf(l), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      var tot = +r.headers.get('content-length') || 0, got = 0, parts = [],
        rd = r.body && r.body.getReader ? r.body.getReader() : null;
      if (!rd) return r.blob().then(function (b) { return { blob: b, tot: tot }; });
      return (function pump() {
        return rd.read().then(function (x) {
          if (x.done) return { blob: new Blob(parts, { type: 'video/mp4' }), tot: tot };
          parts.push(x.value); got += x.value.length;
          if (tot && onp) onp(Math.round(got * 100 / tot));
          return pump();
        });
      })();
    });
  }
  function probe(blob) {
    return new Promise(function (res) {
      var u = null, v = document.createElement('video'), done = false;
      var to = setTimeout(function () { fin({ ok: false, why: 'timeout' }); }, 15000);
      function fin(r) {
        if (done) return; done = true; clearTimeout(to);
        try { v.removeAttribute('src'); v.load(); } catch (e) {}
        if (u) { try { URL.revokeObjectURL(u); } catch (e) {} }
        res(r);
      }
      v.muted = true; v.preload = 'metadata'; v.playsInline = true;
      v.onloadedmetadata = function () { fin({ ok: true, dur: v.duration || 0 }); };
      v.onerror = function () { fin({ ok: false, why: 'decode', code: v.error ? v.error.code : 0 }); };
      try { u = URL.createObjectURL(blob); v.src = u; v.load(); } catch (e) { fin({ ok: false, why: 'blob' }); }
    });
  }
  function store(l, blob) {
    return caches.open(CACHE).then(function (c) {
      return c.put(key(l), new Response(blob, {
        headers: { 'Content-Type': 'video/mp4', 'X-Off-Size': String(blob.size) }
      })).then(function () { return c.match(key(l)); }).then(function (r) {
        if (!r) throw new Error('readback-missing');
        var sz = +(r.headers.get('x-off-size') || 0);
        if (sz !== blob.size) throw new Error('readback-size');
        return true;
      });
    });
  }
  function askPersist() {
    try {
      if (!navigator.storage || !navigator.storage.persist) return;
      navigator.storage.persisted().then(function (p) {
        if (p) return;
        return navigator.storage.persist().then(function (ok) {
          if (!ok) persNote = ' (المتصفح مش مثبّت التخزين — ممكن يمسح النسخ لو المساحة على الجهاز قلّت)';
        });
      }).catch(function () {});
    } catch (e) {}
  }

  function verifyAndStore(l, onst) {
    var tot = 0;
    return fetchBlob(l, function (pc) { if (onst) onst('بحمّل ' + pc + '%'); })
      .then(function (x) {
        var b = x.blob; tot = x.tot || 0;
        if (tot && b.size !== tot) {
          var e = new Error('short'); e.short = { got: b.size, tot: tot }; throw e;
        }
        if (!b.size) { var e2 = new Error('empty'); throw e2; }
        if (onst) onst('بتأكد الملف…');
        return probe(b).then(function (pr) {
          if (!pr.ok) { var e3 = new Error('unplayable'); e3.probe = pr; throw e3; }
          return store(l, b).then(function () { manSet(l.n, { size: b.size, ts: Date.now() }); return b.size; });
        });
      });
  }

  function save(l) {
    if (busy) return;
    if (!hasCache()) { st('المتصفح ده مش بيدعم الحفظ.'); return; }
    if (!urlOf(l)) { st('الدرس ده لسه مفيش له فيديو أوفلاين.'); return; }
    /* one lesson needs the same login + offline code as saving everything */
    savingN = l.n;
    gate().then(function () { doSave(l); })
      .catch(function (e) {
        savingN = null;
        if (e && e.message === 'login') { st('سجّل دخول الأول.'); if (S() && S().login) S().login(); }
        else if (e && e.message === 'cancel') { st(''); }
      });
  }

  function doSave(l) {
    if (busy) return;
    busy = true; savingN = l.n; st('بحمّل…');
    askPersist();
    verifyAndStore(l, st)
      .then(function () { busy = false; savingN = null; chg(); paintExtra(l, 'اتحفظ واتأكد' + persNote); })
      .catch(function (e) {
        busy = false;
        removeEntry(l);
        if (e && e.short) st('التحميل وقف قبل الآخر (وصل ' + mb(e.short.got) + ' من ' + mb(e.short.tot) + '). جرّب تاني.');
        else if (e && e.message === 'unplayable') st('الملف اللي نزل مش بيتشغّل، فمتحفظش. جرّب تاني.');
        else if (e && e.name === 'QuotaExceededError' || (e && /quota/i.test(e.message || ''))) st('المساحة على الجهاز خلصت.');
        else if (e && e.status) st('فشل التحميل (HTTP ' + e.status + ').');
        else st('فشل الحفظ. جرّب تاني.');
        setTimeout(function () { savingN = null; chg(); }, 2500);
      });
  }

  function removeSaved(l) {
    removeEntry(l).then(function () { chg(); paintExtra(l, 'اتمسحت النسخة المحفوظة.'); });
  }
  function askRemove(l) {
    var ok = true;
    try { ok = window.confirm('تمسح النسخة المحفوظة من الجهاز؟'); } catch (e) { ok = true; }
    if (ok) removeSaved(l);
  }
  function toggleSave(l) {
    isSaved(l).then(function (s) { if (s) askRemove(l); else { savingN = l.n; save(l); } });
  }

  function saveAll() {
    if (busy) return;
    if (!hasCache()) { st('المتصفح ده مش بيدعم الحفظ.'); return; }
    var ks = Object.keys(V).map(Number).sort(function (a, b) { return a - b; });
    if (!ks.length) { st('لسه مفيش فيديوهات مربوطة بالدروس.'); return; }
    /* same as A+: saving everything needs the login and the offline code */
    gate().then(function () { runSaveAll(ks); })
      .catch(function (e) {
        if (e && e.message === 'login') { st('سجّل دخول الأول.'); if (S() && S().login) S().login(); }
        else if (e && e.message === 'cancel') { st(''); }
      });
  }

  function runSaveAll(ks) {
    busy = true; allRun = true; allStop = false;
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (x) { wl = x; }).catch(function () {}); } catch (e) {}
    askPersist();
    var done = 0, fail = 0, skipped = 0, full = false, total = ks.length;
    function one(n) {
      if (allStop || full) return Promise.resolve();
      var l = { n: n };
      return isSaved(l).then(function (have) {
        if (have) { done++; skipped++; return; }
        savingN = n;
        return verifyAndStore(l, function (t) { st('الدرس ' + n + ': ' + t + ' (' + (done + fail + 1) + ' من ' + total + ')'); })
          .then(function () { done++; })
          .catch(function (e) {
            if (e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''))) { full = true; return; }
            removeEntry(l); fail++;
          });
      });
    }
    var seq = ks.reduce(function (p, n) { return p.then(function () { return one(n); }); }, Promise.resolve());
    seq.then(function () {
      busy = false; allRun = false; savingN = null;
      if (wl) { try { wl.release(); } catch (e) {} wl = null; }
      var msg = full ? 'المساحة على الجهاز خلصت. اتحفظ ' + done + ' من ' + total + '.'
        : allStop ? 'وقفت. اتحفظ ' + done + ' من ' + total + '. اضغط تاني عشان تكمّل.'
          : 'اتحفظ واتأكد ' + done + ' من ' + total + (fail ? ' (فشل ' + fail + '، اضغط تاني يكمّل الباقي)' : '') + (skipped ? ' · منهم ' + skipped + ' كانوا محفوظين' : '') + persNote;
      st(msg); chg(); if (!cur) say(msg);
    });
  }

  function paintExtra(l, msg) {
    var x = $('p-extra'); if (!x) return;
    isSaved(l).then(function (saved) {
      if (!cur || cur !== l) return;
      var has = !!urlOf(l);
      var chip = saved ? '<span class="off-st" id="p-saved">محفوظ أوفلاين ✓</span>' : '';
      var acts = !has ? '<span class="off-st">الفيديو ده لسه مش مرفوع.</span>'
        : saved ? '<button class="btn" type="button" id="p-del">امسح النسخة المحفوظة</button>'
          : '<button class="btn" type="button" id="p-off">حفظ للأوفلاين</button>';
      var dlb = has ? '<a class="btn primary" id="p-dl" href="' + urlOf(l) + '" download="' + l.n + '.mp4" target="_blank" rel="noopener">تنزيل الفيديو (MP4)' + (ghSize(l) ? ' · ' + ghSize(l) : '') + '</a>' : '';
      x.innerHTML = chip + acts + dlb +
        (allRun ? '<button class="btn" type="button" id="p-stop">إيقاف الحفظ</button>'
          : '<button class="btn primary" type="button" id="p-allvid">حفظ كل الفيديوهات أوفلاين</button>') +
        '<span class="off-st" id="p-st">' + (msg || (allRun ? lastSt : '')) + '</span>';
      var off = $('p-off'); if (off) off.onclick = function () { savingN = l.n; save(l); };
      var del = $('p-del'); if (del) del.onclick = function () { askRemove(l); };
      var aa = $('p-allvid'); if (aa) aa.onclick = saveAll;
      var sp = $('p-stop'); if (sp) sp.onclick = function () { allStop = true; st('بوقّف بعد الملف الحالي…'); };
    });
  }

  function hide() {
    var v = mv();
    if (v) { try { v.pause(); } catch (e) {} v.hidden = true; v.removeAttribute('src'); if (v.load) v.load(); }
    var y = ytEl(); if (y) y.style.display = '';
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
    act = false; cur = null; srcIsBlob = false;
    var x = $('p-extra'); if (x) x.innerHTML = '';
  }
  function active() { return act; }
  function flushPos() { var v = mv(); if (act && v && hooks && cur) hooks.save(v.currentTime || 0); }

  function go(src) {
    var v = mv(); if (!v) return;
    v.src = src;
    var s0 = playStart || 0, d = (cur && cur.dur) || 0;
    if (s0 > 0 && d && s0 > d - 15) s0 = 0;
    var once = function () {
      v.removeEventListener('loadedmetadata', once);
      if (s0 > 0) { try { v.currentTime = s0; } catch (e) {} }
      var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
    };
    v.addEventListener('loadedmetadata', once);
    v.load();
  }
  var playStart = 0;

  function badCopy(l, why) {
    return removeEntry(l).then(function () {
      chg();
      var online = navigator.onLine !== false;
      if (online) {
        paintExtra(l, 'النسخة المحفوظة كانت مش شغالة واتمسحت — شغّلناه من النت.');
        say('النسخة المحفوظة كانت مش شغالة، اتمسحت، وشغّلنا الفيديو من النت.');
        srcIsBlob = false; go(urlOf(l));
      } else {
        paintExtra(l, 'النسخة المحفوظة مش شغالة واتمسحت.');
        say('النسخة المحفوظة على الجهاز مش شغالة واتمسحت. وصّل النت ونزّلها تاني.');
      }
    });
  }

  function play(l, startAt, h) {
    var v = mv(); if (!v || !urlOf(l)) return;
    cur = l; hooks = h; act = true; lastSave = 0; srcIsBlob = false; playStart = startAt || 0;
    var y = ytEl(); if (y) y.style.display = 'none';
    v.hidden = false;
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
    v.ontimeupdate = function () { var n = Date.now(); if (n - lastSave > 4000) { lastSave = n; flushPos(); } };
    v.onpause = function () { flushPos(); };
    v.onended = function () { if (hooks) hooks.end(); };
    v.onerror = function () {
      if (!act) return;
      if (srcIsBlob) { badCopy(l, 'error'); return; }
      say(navigator.onLine === false ? 'مفيش نت، والدرس ده مش محفوظ على الجهاز.' : 'الفيديو مش بيشتغل. جرّب تاني أو نزّله أوفلاين.');
    };
    paintExtra(l);
    entryInfo(l).then(function (info) {
      if (!info) {
        if (navigator.onLine === false) { say('الدرس ده مش محفوظ على الجهاز، والنت مقطوع. وصّل النت ونزّله الأول.'); return; }
        go(urlOf(l)); return;
      }
      return caches.open(CACHE).then(function (c) { return c.match(key(l)); }).then(function (r) {
        return r ? r.blob() : null;
      }).then(function (b) {
        if (!b) throw new Error('missing');
        var man = manGet()[l.n];
        if (man && man.size && b.size !== man.size) throw new Error('size');
        blobUrl = URL.createObjectURL(b); srcIsBlob = true; go(blobUrl);
      }).catch(function (e) { return badCopy(l, e && e.message); });
    }).catch(function () { go(urlOf(l)); });
  }

  window.addEventListener('pagehide', flushPos);
  window.addEventListener('offline', function () { say('انت أوفلاين. الدروس المحفوظة بس هي اللي هتفتح.'); clearTimeout(revalT); revalT = setTimeout(revalidate, 500); });
  window.addEventListener('online', function () { say(''); clearTimeout(revalT); revalT = setTimeout(revalidate, 500); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) revalidate(); });
  setTimeout(revalidate, 1200);

  window.AplusMedia = {
    __net: true,
    savedStatus: savedStatus,
    canPlay: canPlay,
    play: play,
    hide: hide,
    active: active,
    hasPdf: hasPdf,
    ghSize: ghSize,
    openPdf: openPdf,
    toggleSave: toggleSave
  };
})();
