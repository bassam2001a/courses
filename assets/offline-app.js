/* Generic offline video player.
   Plays any local video files picked from a folder (File System Access API) or a
   multi-file picker. No uploads, no network. Keeps the site's own progress storage
   (aplus-resume-v1 positions, aplus-progress-v1 done flags) plus its own list/order key.
   Thumbnails are generated locally from the first second of each file, lazily and cached. */
(function () {
  var K_LIST = 'offline-list-v1', K_RESUME = 'aplus-resume-v1', K_DONE = 'aplus-progress-v1';
  var DB = 'offline-dir-v1', STORE = 'handles', TSTORE = 'thumbs', HKEY = 'dir';
  var VEXT = /\.(mp4|mkv|webm|mov|m4v|avi)$/i;
  var COLL = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;

  var items = [], resume = { pos: {}, last: null, ts: 0 }, done = {}, cur = -1, blobUrl = null, swapIdx = -1;
  var thumbs = {}, seen = {}, queue = [], busy = 0, io = null;
  var el = {};

  function $(id) { return document.getElementById(id); }
  function say(m) { if (el.flash) { el.flash.textContent = m || ''; el.flash.hidden = !m; } }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clock(s) { s = Math.max(0, Math.round(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(x); }
  function fmtSize(b) {
    if (!b) return '';
    if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }
  function idOf(f) { return f.name + '|' + f.size; }
  // keep Arabic file names readable: an LRM before a digit group that follows Arabic
  // stops the digits from being pulled to the other side of the Arabic text.
  function bidiSafe(s) {
    s = String(s);
    if (!/[\u0600-\u06FF]/.test(s)) return s;
    return s.replace(/([\u0600-\u06FF])([ ]*)(\d)/g, '$1$2\u200E$3');
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function loadState() {
    try { var r = JSON.parse(localStorage.getItem(K_RESUME) || 'null'); if (r && r.pos) resume = r; } catch (e) {}
    try { done = JSON.parse(localStorage.getItem(K_DONE) || '{}') || {}; } catch (e) { done = {}; }
    try {
      var l = JSON.parse(localStorage.getItem(K_LIST) || '[]');
      if (Array.isArray(l)) items = l.filter(function (x) { return x && x.id; }).map(function (x) { return { id: x.id, name: x.name || '', size: x.size || 0, dur: x.dur || 0, file: null }; });
    } catch (e) { items = []; }
  }
  function saveList() {
    try {
      localStorage.setItem(K_LIST, JSON.stringify(items.map(function (x) { return { id: x.id, name: x.name, size: x.size, dur: Math.round(x.dur || 0) }; })));
    } catch (e) {}
  }
  function saveResume() { try { localStorage.setItem(K_RESUME, JSON.stringify(resume)); } catch (e) {} }
  function saveDone() { try { localStorage.setItem(K_DONE, JSON.stringify(done)); } catch (e) {} }

  /* ---------- indexeddb (folder handle + thumbnail cache) ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 2);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        if (!db.objectStoreNames.contains(TSTORE)) db.createObjectStore(TSTORE);
      };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function idbPut(v, store, key) {
    return idb().then(function (db) { return new Promise(function (res, rej) {
      var t = db.transaction(store, 'readwrite'); t.objectStore(store).put(v, key);
      t.oncomplete = function () { res(true); }; t.onerror = function () { rej(t.error); };
    }); }).catch(function () { return false; });
  }
  function idbGet(store, key) {
    return idb().then(function (db) { return new Promise(function (res) {
      var t = db.transaction(store, 'readonly'), q = t.objectStore(store).get(key);
      q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); };
    }); }).catch(function () { return null; });
  }
  function thumbPut(id, url) { return idbPut(url, TSTORE, id); }
  function thumbGet(id) { return idbGet(TSTORE, id); }

  /* ---------- files ---------- */
  function addFiles(list) {
    var found = [];
    Array.prototype.forEach.call(list || [], function (f) { if (f && VEXT.test(f.name)) found.push(f); });
    found.sort(function (a, b) { return COLL ? COLL.compare(a.name, b.name) : (a.name < b.name ? -1 : a.name > b.name ? 1 : 0); });
    if (!found.length) { say('مفيش فيديوهات في اللي اخترته (mp4, mkv, webm, mov, m4v, avi).'); return 0; }
    var byId = {}, keep = [];
    found.forEach(function (f) { byId[idOf(f)] = f; });
    items.forEach(function (it) { if (byId[it.id]) { it.file = byId[it.id]; it.name = byId[it.id].name; it.size = byId[it.id].size; keep.push(it); delete byId[it.id]; } });
    found.forEach(function (f) { var id = idOf(f); if (byId[id]) keep.push({ id: id, name: f.name, size: f.size, dur: 0, file: f }); });
    items = keep;
    seen = {}; queue = [];
    saveList(); render();
    var have = items.filter(function (x) { return x.file; }).length;
    if (el.locst) el.locst.textContent = 'جاهز — ' + have + ' فيديو';
    return have;
  }

  function readDir(handle) {
    var out = [];
    if (!handle || !handle.entries) return Promise.resolve(out);
    var it = handle.entries();
    function step() {
      return it.next().then(function (r) {
        if (r.done) return out;
        var h = r.value[1];
        if (h && h.kind === 'file') return h.getFile().then(function (f) { out.push(f); return step(); }, function () { return step(); });
        return step();
      });
    }
    return step().catch(function () { return out; });
  }

  /* ---------- folder handle persistence ---------- */
  function restore() {
    if (!window.showDirectoryPicker) return;
    idbGet(STORE, HKEY).then(function (h) {
      if (!h || !h.queryPermission) return;
      return h.queryPermission({ mode: 'read' }).then(function (p) {
        if (p === 'granted') return readDir(h).then(function (files) { addFiles(files); });
        if (el.locst) el.locst.textContent = 'الفولدر محفوظ من قبل — دوس «استئذان الفولدر»';
        if (el.pick) { el.pick.textContent = 'استئذان الفولدر'; el.pick.dataset.reperm = '1'; }
      });
    }).catch(function () {});
  }

  function pick() {
    if (window.showDirectoryPicker) {
      if (el.pick && el.pick.dataset.reperm === '1') {
        return idbGet(STORE, HKEY).then(function (h) {
          if (!h || !h.requestPermission) return pickNew();
          return h.requestPermission({ mode: 'read' }).then(function (p) {
            if (p !== 'granted') { say('محتاج إذن الفولدر عشان نقرا الملفات.'); return; }
            delete el.pick.dataset.reperm; el.pick.textContent = 'غيّر الفولدر';
            return readDir(h).then(function (files) { addFiles(files); idbPut(h, STORE, HKEY); });
          });
        }).catch(function () { return pickNew(); });
      }
      return pickNew();
    }
    if (el.pickfiles) el.pickfiles.click();
  }
  function pickNew() {
    return window.showDirectoryPicker({ mode: 'read', id: 'offline-videos' }).then(function (h) {
      return readDir(h).then(function (files) { addFiles(files); idbPut(h, STORE, HKEY); if (el.pick) el.pick.textContent = 'غيّر الفولدر'; });
    }).catch(function (e) { if (!e || e.name !== 'AbortError') say('مش قادر أفتح الفولدر: ' + (e && e.name ? e.name : 'خطأ')); });
  }

  /* ---------- list ---------- */
  function chips(it) {
    var out = '', pos = resume.pos[it.id] || 0;
    if (!it.file) out += '<span class="t">الملف مش متاح</span>';
    if (it.size) out += '<span class="t" dir="ltr">' + fmtSize(it.size) + '</span>';
    if (it.dur) out += '<span class="t" dir="ltr">' + clock(it.dur) + '</span>';
    if (pos > 0) out += '<span class="t on">وقفت عند ' + clock(pos) + '</span>';
    if (done[it.id]) out += '<span class="t on">خلص</span>';
    return out;
  }
  function thumbHtml(it) {
    var u = thumbs[it.id];
    if (u) return '<img src="' + u + '" alt="" loading="lazy">';
    return '<span class="tph">' + (it.file ? '...' : '—') + '</span>';
  }
  /* v99: a fresh load never opens a file by itself; this bar is the only way back */
  function paintResumeBar() {
    var old = document.getElementById('off-resume'); if (old && old.parentNode) old.parentNode.removeChild(old);
    if (!resume.ts || Date.now() - resume.ts > 6 * 3600 * 1000) return;
    var idx = -1, best = 0;
    for (var i = 0; i < items.length; i++) { var p = resume.pos[items[i].id] || 0; if (p > best) { best = p; idx = i; } }
    if (idx < 0 || best <= 0) return;
    var it = items[idx];
    var bar = document.createElement('div'); bar.id = 'off-resume'; bar.className = 'oresume';
    bar.innerHTML = '<div><b>كمّل من فين وقفت</b><br><span dir="ltr">' + esc(it.name) + '</span> — ' + clock(best) + '</div><button class="btn primary" type="button">كمّل من ' + clock(best) + '</button>';
    bar.querySelector('button').onclick = function () { play(idx); };
    var host = (el.list && el.list.parentNode) ? el.list.parentNode : document.body;
    host.insertBefore(bar, el.list || null);
  }

  function render() {
    if (!el.list) return;
    el.list.innerHTML = '';
    if (el.empty) el.empty.hidden = items.length > 0;
    items.forEach(function (it, i) {
      var li = document.createElement('li');
      li.className = 'orow' + (i === cur ? ' now' : '') + (done[it.id] ? ' done' : '');
      li.setAttribute('data-i', String(i));
      var pos = resume.pos[it.id] || 0;
      li.innerHTML =
        '<div class="othumb">' + thumbHtml(it) + '</div>' +
        '<span class="onum" dir="ltr">' + (i + 1) + '</span>' +
        '<div class="oinfo">' +
          '<div class="oname"><bdi dir="ltr">' + esc(bidiSafe(it.name)) + '</bdi></div>' +
          '<div class="ometa">' + chips(it) + '</div>' +
        '</div>' +
        '<div class="oacts">' +
          '<button class="obtn primary" data-act="play" type="button">شغّل' + (pos > 0 ? ' من ' + clock(pos) : '') + '</button>' +
          '<button class="obtn" data-act="up" type="button"' + (i === 0 ? ' disabled' : '') + ' aria-label="فوق">↑</button>' +
          '<button class="obtn" data-act="down" type="button"' + (i === items.length - 1 ? ' disabled' : '') + ' aria-label="تحت">↓</button>' +
          '<button class="obtn" data-act="swap" type="button">بدّل</button>' +
          '<button class="obtn" data-act="done" type="button">' + (done[it.id] ? 'شيل علامة الخلاص' : 'خلص') + '</button>' +
        '</div>';
      el.list.appendChild(li);
    });
    observeRows();
    paintResumeBar();
  }

  function paintRow(i) {
    var li = el.list && el.list.children[i], it = items[i];
    if (!li || !it) return;
    var pos = resume.pos[it.id] || 0;
    var b = li.querySelector('button[data-act=play]');
    if (b) b.textContent = 'شغّل' + (pos > 0 ? ' من ' + clock(pos) : '');
    var meta = li.querySelector('.ometa');
    if (meta) meta.innerHTML = chips(it);
    var th = li.querySelector('.othumb');
    if (th && thumbs[it.id]) th.innerHTML = '<img src="' + thumbs[it.id] + '" alt="" loading="lazy">';
    li.classList.toggle('done', !!done[it.id]);
    var db = li.querySelector('button[data-act=done]');
    if (db) db.textContent = done[it.id] ? 'شيل علامة الخلاص' : 'خلص';
  }

  /* ---------- lazy thumbnails + duration, cached ---------- */
  function observeRows() {
    if (!('IntersectionObserver' in window) || !el.list) { items.forEach(function (x, i) { ensure(i); }); return; }
    if (io) io.disconnect();
    io = new IntersectionObserver(function (ents) {
      ents.forEach(function (e) { if (e.isIntersecting) ensure(+e.target.getAttribute('data-i')); });
    }, { rootMargin: '300px 0px' });
    Array.prototype.forEach.call(el.list.children, function (li) { io.observe(li); });
  }
  function ensure(i) {
    var it = items[i];
    if (!it || !it.file || seen[it.id] || thumbs[it.id]) return;
    if (thumbs[it.id]) { paintRow(i); return; }
    if (queue.indexOf(i) >= 0) return;
    queue.push(i); pump();
  }
  function pump() {
    while (busy < 2 && queue.length) { var i = queue.shift(); gen(i); }
  }
  function gen(i) {
    var it = items[i];
    if (!it || !it.file || seen[it.id]) { pump(); return; }
    seen[it.id] = 1; busy++;
    var v = document.createElement('video');
    var url = URL.createObjectURL(it.file);
    var finished = false;
    function fin() {
      if (finished) return; finished = true;
      try { v.removeAttribute('src'); v.load(); } catch (e) {}
      try { URL.revokeObjectURL(url); } catch (e) {}
      busy--; pump();
    }
    v.muted = true; v.playsInline = true; v.preload = 'metadata';
    v.onloadedmetadata = function () {
      it.dur = v.duration || 0; saveList(); paintRow(i);
      var t = Math.min(1, Math.max(0.2, (it.dur || 2) * 0.08));
      try { v.currentTime = t; } catch (e) { fin(); }
    };
    v.onseeked = function () {
      try {
        var W = 192, H = 108, c = document.createElement('canvas'); c.width = W; c.height = H;
        var g = c.getContext('2d');
        var vw = v.videoWidth || 16, vh = v.videoHeight || 9, s = Math.max(W / vw, H / vh);
        g.drawImage(v, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
        var data = c.toDataURL('image/jpeg', 0.72);
        thumbs[it.id] = data; thumbPut(it.id, data); paintRow(i);
      } catch (e) {}
      fin();
    };
    v.onerror = fin;
    setTimeout(fin, 12000);
    v.src = url;
    v.load();
  }
  function hydrateThumbs() {
    items.forEach(function (it, i) {
      thumbGet(it.id).then(function (u) { if (u) { thumbs[it.id] = u; paintRow(i); } });
    });
  }

  /* ---------- player ---------- */
  function flush() {
    var v = el.mv; if (cur < 0 || !v || !items[cur]) return;
    var t = v.currentTime || 0;
    if (t > 0) { resume.pos[items[cur].id] = Math.floor(t); resume.ts = Date.now(); saveResume(); paintRow(cur); }
  }
  function play(i) {
    var it = items[i];
    if (!it) return;
    if (!it.file) { say('الملف مش متاح — دوس «اختار فولدر» أو «اختار ملفات» تاني عشان نوصّل الملفات بالترتيب المحفوظ.'); if (el.pick) el.pick.focus(); return; }
    if (cur >= 0 && cur !== i) flush();
    cur = i;
    var v = el.mv;
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }
    blobUrl = URL.createObjectURL(it.file);
    var start = resume.pos[it.id] || 0;
    v.src = blobUrl;
    v.onloadedmetadata = function () {
      v.onloadedmetadata = null;
      if (start > 0 && v.duration && start < v.duration - 5) { try { v.currentTime = start; } catch (e) {} }
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    };
    v.load();
    if (el.player) el.player.hidden = false;
    if (el.ptitle) el.ptitle.textContent = (i + 1) + ' · ' + it.name;
    if (el.pst) el.pst.textContent = start > 0 ? ('هيكمّل من ' + clock(start)) : 'من الأول';
    if (el.pdone) el.pdone.textContent = done[it.id] ? 'شيل علامة الخلاص' : 'علّمه خلص';
    render();
    try { el.player.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }
  function closePlayer() {
    flush();
    var v = el.mv; if (v) { try { v.pause(); } catch (e) {} v.removeAttribute('src'); v.load(); }
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
    cur = -1; if (el.player) el.player.hidden = true; render();
  }

  /* ---------- actions ---------- */
  function move(i, d) {
    var j = i + d;
    if (j < 0 || j >= items.length) return;
    var tmp = items[i]; items[i] = items[j]; items[j] = tmp;
    if (cur === i) cur = j; else if (cur === j) cur = i;
    saveList(); render();
    say('اتظبط الترتيب واتحفظ.');
  }
  function toggleDone(i) {
    var it = items[i]; if (!it) return;
    if (done[it.id]) delete done[it.id]; else done[it.id] = true;
    saveDone(); paintRow(i);
    if (el.pdone) el.pdone.textContent = done[it.id] ? 'شيل علامة الخلاص' : 'علّمه خلص';
  }

  function boot() {
    el = { pick: $('pick'), pickv: $('pickv'), pickfiles: $('pickfiles'), pickvids: $('pickvids'), replfile: $('replfile'),
      locst: $('locst'), list: $('list'), empty: $('empty'), flash: $('flash'), player: $('player'), mv: $('mv'),
      ptitle: $('p-title'), pst: $('p-st'), pdone: $('p-done'), prev: $('p-prev'), next: $('p-next'), pclose: $('p-close') };
    loadState();
    render();
    hydrateThumbs();

    if (el.pick) el.pick.addEventListener('click', pick);
    if (el.pickv) el.pickv.addEventListener('click', function () { el.pickvids && el.pickvids.click(); });
    if (el.pickfiles) el.pickfiles.addEventListener('change', function () { addFiles(el.pickfiles.files); });
    if (el.pickvids) el.pickvids.addEventListener('change', function () { addFiles(el.pickvids.files); });

    if (el.list) el.list.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('button[data-act]');
      if (!b) return;
      var li = b.closest('.orow'), i = li ? +li.getAttribute('data-i') : -1;
      if (i < 0) return;
      var a = b.getAttribute('data-act');
      if (a === 'play') play(i);
      else if (a === 'up') move(i, -1);
      else if (a === 'down') move(i, 1);
      else if (a === 'done') toggleDone(i);
      else if (a === 'swap') { swapIdx = i; el.replfile.value = ''; el.replfile.click(); }
    });

    if (el.replfile) el.replfile.addEventListener('change', function () {
      var f = el.replfile.files && el.replfile.files[0];
      if (!f || swapIdx < 0 || !items[swapIdx]) return;
      if (!VEXT.test(f.name)) { say('الملف ده مش فيديو مدعوم.'); return; }
      var it = items[swapIdx];
      delete resume.pos[it.id]; saveResume();
      it.file = f; it.name = f.name; it.size = f.size; it.dur = 0; it.id = idOf(f);
      seen[it.id] = 0; delete seen[it.id];
      saveList(); render(); hydrateThumbs();
      say('الفيديو اتبدّل في نفس المكان.');
      swapIdx = -1;
    });

    if (el.mv) {
      var last = 0;
      el.mv.addEventListener('timeupdate', function () {
        var n = Date.now();
        if (n - last > 4000) { last = n; flush(); }
      });
      el.mv.addEventListener('pause', flush);
      el.mv.addEventListener('ended', function () { flush(); if (cur >= 0 && items[cur]) { done[items[cur].id] = true; saveDone(); paintRow(cur); } });
      el.mv.addEventListener('error', function () { say('الملف مش بيتشغل — يمكن الصيغة مش مدعومة في المتصفح.'); });
    }
    if (el.prev) el.prev.addEventListener('click', function () { if (cur > 0) play(cur - 1); });
    if (el.next) el.next.addEventListener('click', function () { if (cur >= 0 && cur < items.length - 1) play(cur + 1); });
    if (el.pdone) el.pdone.addEventListener('click', function () { if (cur >= 0) toggleDone(cur); });
    if (el.pclose) el.pclose.addEventListener('click', closePlayer);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

    if (!window.showDirectoryPicker) {
      if (el.pick) el.pick.textContent = 'اختار ملفات';
      if (el.pickv) el.pickv.hidden = true;
      if (el.locst) el.locst.textContent = 'المتصفح ده مش بيدعم اختيار فولدر — استخدم «اختار ملفات»';
    }
    restore();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
