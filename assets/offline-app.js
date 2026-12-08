/* Generic offline video player.
   Plays any local video files picked from a folder (File System Access API) or a
   multi-file picker. No uploads, no network. Keeps the site's own progress storage
   (aplus-resume-v1 positions, aplus-progress-v1 done flags) plus its own list/order key. */
(function () {
  var K_LIST = 'offline-list-v1', K_RESUME = 'aplus-resume-v1', K_DONE = 'aplus-progress-v1';
  var DB = 'offline-dir-v1', STORE = 'handles', HKEY = 'dir';
  var VEXT = /\.(mp4|mkv|webm|mov|m4v|avi)$/i;
  var COLL = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;

  var items = [], resume = { pos: {}, last: null, ts: 0 }, done = {}, cur = -1, blobUrl = null, swapIdx = -1;
  var el = {};

  function $(id) { return document.getElementById(id); }
  function say(m) { if (el.flash) { el.flash.textContent = m || ''; el.flash.hidden = !m; } }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clock(s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(x); }
  function idOf(f) { return f.name + '|' + f.size; }

  function loadState() {
    try { var r = JSON.parse(localStorage.getItem(K_RESUME) || 'null'); if (r && r.pos) resume = r; } catch (e) {}
    try { done = JSON.parse(localStorage.getItem(K_DONE) || '{}') || {}; } catch (e) { done = {}; }
    try {
      var l = JSON.parse(localStorage.getItem(K_LIST) || '[]');
      if (Array.isArray(l)) items = l.filter(function (x) { return x && x.id; }).map(function (x) { return { id: x.id, name: x.name || '', size: x.size || 0, file: null }; });
    } catch (e) { items = []; }
  }
  function saveList() {
    try {
      localStorage.setItem(K_LIST, JSON.stringify(items.map(function (x) { return { id: x.id, name: x.name, size: x.size }; })));
    } catch (e) {}
  }
  function saveResume() { try { localStorage.setItem(K_RESUME, JSON.stringify(resume)); } catch (e) {} }
  function saveDone() { try { localStorage.setItem(K_DONE, JSON.stringify(done)); } catch (e) {} }

  /* ---------- files ---------- */
  function addFiles(list) {
    var found = [];
    Array.prototype.forEach.call(list || [], function (f) { if (f && VEXT.test(f.name)) found.push(f); });
    found.sort(function (a, b) { return COLL ? COLL.compare(a.name, b.name) : (a.name < b.name ? -1 : a.name > b.name ? 1 : 0); });
    if (!found.length) { say('مفيش فيديوهات في اللي اخترته (mp4, mkv, webm, mov, m4v, avi).'); return 0; }
    // keep the stored order for files we already know; append new ones in name order
    var byId = {}, keep = [];
    found.forEach(function (f) { byId[idOf(f)] = f; });
    items.forEach(function (it) { if (byId[it.id]) { it.file = byId[it.id]; it.name = byId[it.id].name; it.size = byId[it.id].size; keep.push(it); delete byId[it.id]; } });
    found.forEach(function (f) { var id = idOf(f); if (byId[id]) keep.push({ id: id, name: f.name, size: f.size, file: f }); });
    items = keep;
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

  /* ---------- storage of the picked directory ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function idbPut(v) {
    return idb().then(function (db) { return new Promise(function (res, rej) {
      var t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, HKEY);
      t.oncomplete = function () { res(true); }; t.onerror = function () { rej(t.error); };
    }); }).catch(function () { return false; });
  }
  function idbGet() {
    return idb().then(function (db) { return new Promise(function (res) {
      var t = db.transaction(STORE, 'readonly'), q = t.objectStore(STORE).get(HKEY);
      q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); };
    }); }).catch(function () { return null; });
  }

  function restore() {
    if (!window.showDirectoryPicker) return;
    idbGet().then(function (h) {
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
        return idbGet().then(function (h) {
          if (!h || !h.requestPermission) return pickNew();
          return h.requestPermission({ mode: 'read' }).then(function (p) {
            if (p !== 'granted') { say('محتاج إذن الفولدر عشان نقرا الملفات.'); return; }
            delete el.pick.dataset.reperm; el.pick.textContent = 'غيّر الفولدر';
            return readDir(h).then(function (files) { addFiles(files); idbPut(h); });
          });
        }).catch(function () { return pickNew(); });
      }
      return pickNew();
    }
    if (el.pickfiles) el.pickfiles.click();
  }
  function pickNew() {
    return window.showDirectoryPicker({ mode: 'read', id: 'offline-videos' }).then(function (h) {
      return readDir(h).then(function (files) { addFiles(files); idbPut(h); if (el.pick) el.pick.textContent = 'غيّر الفولدر'; });
    }).catch(function (e) { if (!e || e.name !== 'AbortError') say('مش قادر أفتح الفولدر: ' + (e && e.name ? e.name : 'خطأ')); });
  }

  /* ---------- list ---------- */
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
        '<span class="onum">' + (i + 1) + '</span>' +
        '<div class="oinfo"><div class="oname">' + esc(it.name) + '</div><div class="ometa">' +
          (it.file ? '' : '<span class="t">الملف مش متاح — اختار الفولدر</span>') +
          (pos > 0 ? '<span class="t on">وقفت عند ' + clock(pos) + '</span>' : '') +
          (done[it.id] ? '<span class="t on">خلص</span>' : '') +
        '</div></div>' +
        '<div class="oacts">' +
          '<button class="obtn primary" data-act="play" type="button">شغّل' + (pos > 0 ? ' من ' + clock(pos) : '') + '</button>' +
          '<button class="obtn" data-act="up" type="button"' + (i === 0 ? ' disabled' : '') + ' aria-label="فوق">↑</button>' +
          '<button class="obtn" data-act="down" type="button"' + (i === items.length - 1 ? ' disabled' : '') + ' aria-label="تحت">↓</button>' +
          '<button class="obtn" data-act="swap" type="button">بدّل</button>' +
          '<button class="obtn" data-act="done" type="button">' + (done[it.id] ? 'شيل علامة الخلاص' : 'خلص') + '</button>' +
        '</div>';
      el.list.appendChild(li);
    });
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* ---------- player ---------- */
  function flush() {
    var v = el.mv; if (cur < 0 || !v || !items[cur]) return;
    var t = v.currentTime || 0;
    if (t > 0) { resume.pos[items[cur].id] = Math.floor(t); resume.ts = Date.now(); saveResume(); paintRow(cur); }
  }
  function paintRow(i) {
    var li = el.list && el.list.children[i]; var it = items[i];
    if (!li || !it) return;
    var pos = resume.pos[it.id] || 0;
    var b = li.querySelector('button[data-act=play]');
    if (b) b.textContent = 'شغّل' + (pos > 0 ? ' من ' + clock(pos) : '');
    var meta = li.querySelector('.ometa');
    if (meta && pos > 0) {
      var chip = meta.querySelector('.t.on');
      if (!chip) { chip = document.createElement('span'); chip.className = 't on'; meta.appendChild(chip); }
      chip.textContent = 'وقفت عند ' + clock(pos);
    }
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
    saveDone(); render();
    if (el.pdone) el.pdone.textContent = done[it.id] ? 'شيل علامة الخلاص' : 'علّمه خلص';
  }

  function boot() {
    el = { pick: $('pick'), pickv: $('pickv'), pickfiles: $('pickfiles'), pickvids: $('pickvids'), replfile: $('replfile'),
      locst: $('locst'), list: $('list'), empty: $('empty'), flash: $('flash'), player: $('player'), mv: $('mv'),
      ptitle: $('p-title'), pst: $('p-st'), pdone: $('p-done'), prev: $('p-prev'), next: $('p-next'), pclose: $('p-close') };
    loadState();
    render();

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
      it.file = f; it.name = f.name; it.size = f.size; it.id = idOf(f);
      saveList(); render();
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
      el.mv.addEventListener('ended', function () { flush(); if (cur >= 0 && items[cur]) { done[items[cur].id] = true; saveDone(); render(); } });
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
