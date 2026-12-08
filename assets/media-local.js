/* Local-file media layer for offline.html.
   Same interface as assets/media-net.js (window.AplusMedia) so assets/app.js keeps
   owning progress, resume, notes, timer and notifications. Videos come from a folder
   on the device (File System Access API) or from a multi-file picker, never from the net. */
(function () {
  if (window.AplusMedia) return;
  var DB = 'offline-dir-v1', STORE = 'handles', HANDLE_KEY = 'dir';
  var files = {}, dirLabel = '', cur = null, act = false, hooks = null, blobUrl = null, lastSave = 0, savingN = null;
  var pickBtn = null, stEl = null, noteEl = null, input = null, input2 = null, pickVBtn = null;

  function $(id) { return document.getElementById(id); }
  function mv() { return $('mv'); }
  function ytEl() { return $('yt'); }
  function say(m) { var f = $('flash'); if (f) { f.textContent = m; f.hidden = !m; } }
  function st(t) {
    if (stEl) stEl.textContent = t;
    if (savingN != null) { try { window.dispatchEvent(new CustomEvent('aplus-save-st', { detail: { n: savingN, t: t } })); } catch (e) {} }
    var e = $('p-st'); if (e) e.textContent = t;
  }
  function lessons() { return window.COURSE_DATA || window.APLUS || []; }
  function byNum(n) { var L = lessons(); for (var i = 0; i < L.length; i++) if (String(L[i].n) === String(n)) return L[i]; return null; }
  function fileOf(l) { return l ? files[String(l.n)] : null; }

  /* ---------- file matching ---------- */
  function numOf(name) {
    var base = String(name).replace(/\.[^.]+$/, '');
    var m = /^(\d{1,3})(?:\D|$)/.exec(base);
    if (!m) return null;
    var n = parseInt(m[1], 10);
    return n > 0 ? n : null;
  }
  var VIDEO = /\.(mp4|m4v|webm|mkv|mov|ogv)$/i;
  function addFile(f, map) {
    if (!f || !VIDEO.test(f.name)) return;
    var n = numOf(f.name);
    if (!n || map[String(n)]) return;
    map[String(n)] = f;
  }
  function applyMap(map, label) {
    files = map; dirLabel = label || '';
    var have = Object.keys(files).length;
    var total = lessons().length;
    if (pickBtn) pickBtn.textContent = have ? 'غيّر الفولدر' : 'اختار فولدر الفيديوهات';
    if (noteEl) noteEl.hidden = have > 0;
    st(have ? ('جاهز: ' + dirLabel + ' — ' + have + ' من ' + total + ' درس') : 'مفيش فولدر مختار');
    paintChips();
    try { window.dispatchEvent(new Event('aplus-offline')); } catch (e) {}
  }

  /* ---------- chips on the lesson cards ---------- */
  function paintChips() {
    var list = $('list'); if (!list || paintChips.busy) return;
    paintChips.busy = true;
    Array.prototype.forEach.call(list.querySelectorAll('.lesson'), function (li) {
      var id = li.getAttribute('data-id'), l = null, L = lessons();
      for (var i = 0; i < L.length; i++) if (L[i].id === id) { l = L[i]; break; }
      var chip = li.querySelector('.ob-v'); if (!chip) return;
      var has = !!(l && fileOf(l));
      var wantText = has ? 'من الفولدر (جاهز)' : 'مش موجود في الفولدر';
      var wantCls = has ? 'ob ob-v on act' : 'ob ob-v yt';
      if (chip.textContent !== wantText) chip.textContent = wantText;
      if (chip.className !== wantCls) chip.className = wantCls;
      if (chip.disabled === has) chip.disabled = !has;
    });
    paintChips.busy = false;
  }
  function byNumId(id) { var L = lessons(); for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i].n; return null; }

  /* ---------- storage of the picked directory handle ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idbPut(v) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, 'readwrite');
        t.objectStore(STORE).put(v, HANDLE_KEY);
        t.oncomplete = function () { res(true); }; t.onerror = function () { rej(t.error); };
      });
    }).catch(function () { return false; });
  }
  function idbGet() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction(STORE, 'readonly'), q = t.objectStore(STORE).get(HANDLE_KEY);
        q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }

  function readDir(handle) {
    var map = {};
    if (!handle || !handle.entries) return Promise.resolve(map);
    var it = handle.entries();
    function step() {
      return it.next().then(function (r) {
        if (r.done) return map;
        var name = r.value[0], h = r.value[1];
        if (h && h.kind === 'file') {
          return h.getFile().then(function (f) { addFile(f, map); return step(); }, function () { return step(); });
        }
        return step();
      });
    }
    return step().catch(function () { return map; });
  }

  function restore() {
    if (!window.showDirectoryPicker) return Promise.resolve(false);
    return idbGet().then(function (h) {
      if (!h || !h.queryPermission) return false;
      return h.queryPermission({ mode: 'read' }).then(function (p) {
        if (p !== 'granted') {
          st('الفولدر محفوظ من قبل. دوس «استئذان الفولدر» عشان نفتحه تاني.');
          if (pickBtn) { pickBtn.textContent = 'استئذان الفولدر'; }
          pickBtn && (pickBtn.dataset.reperm = '1');
          return false;
        }
        return readDir(h).then(function (map) { applyMap(map, h.name); return true; });
      });
    }).catch(function () { return false; });
  }

  /* ---------- picking ---------- */
  function pick() {
    if (window.showDirectoryPicker) {
      if (pickBtn && pickBtn.dataset.reperm === '1') {
        return idbGet().then(function (h) {
          if (!h || !h.requestPermission) return pickNew();
          return h.requestPermission({ mode: 'read' }).then(function (p) {
            if (p !== 'granted') { st('محتاج إذن الفولدر عشان نقرا الملفات.'); return; }
            delete pickBtn.dataset.reperm;
            return readDir(h).then(function (map) { applyMap(map, h.name); idbPut(h); });
          });
        }).catch(function () { return pickNew(); });
      }
      return pickNew();
    }
    if (input) { input.click(); return; }
    say('المتصفح ده مش بيدعم اختيار فولدر. جرّب كروم أو إيدج من اللاب.');
  }
  function pickNew() {
    return window.showDirectoryPicker({ mode: 'read', id: 'course-videos' }).then(function (h) {
      return readDir(h).then(function (map) { applyMap(map, h.name); idbPut(h); });
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      say('مش قادر أفتح الفولدر: ' + (e && e.name ? e.name : 'خطأ'));
    });
  }
  function fromInput(list) {
    var map = {};
    Array.prototype.forEach.call(list || [], function (f) { addFile(f, map); });
    var label = (list && list.length) ? 'الملفات اللي اخترتها' : '';
    if (list && list.length && list[0].webkitRelativePath) {
      label = String(list[0].webkitRelativePath).split('/')[0];
    }
    applyMap(map, label);
  }

  /* ---------- playback ---------- */
  function canPlay(l) { return !!fileOf(l); }
  function hasPdf() { return false; }
  function openPdf() {}
  function active() { return act; }
  function hide() {
    var v = mv();
    if (v) { try { v.pause(); } catch (e) {} v.hidden = true; v.removeAttribute('src'); if (v.load) v.load(); }
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
    act = false; cur = null;
    var x = $('p-extra'); if (x) x.innerHTML = '';
  }
  function flushPos() { var v = mv(); if (act && v && hooks && cur) hooks.save(v.currentTime || 0); }

  function paintExtra(l) {
    var x = $('p-extra'); if (!x) return;
    var f = fileOf(l);
    x.innerHTML = '<span class="off-st" id="p-st">' + (f ? ('بيتشغّل من جهازك: ' + f.name) : 'الملف مش موجود في الفولدر') + '</span>' +
      '<button class="btn" type="button" id="p-repick">غيّر الفولدر</button>';
    var b = $('p-repick'); if (b) b.onclick = pick;
  }

  function play(l, startAt, h) {
    var f = fileOf(l);
    if (!f) { say('الملف ' + (l && l.n) + ' مش موجود في الفولدر اللي اخترته.'); return; }
    var v = mv(); if (!v) return;
    cur = l; hooks = h; act = true; lastSave = 0;
    var y = ytEl(); if (y) y.style.display = 'none';
    v.hidden = false;
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }
    blobUrl = URL.createObjectURL(f);
    var s0 = startAt || 0, d = l.dur || 0;
    if (s0 > 0 && d && s0 > d - 15) s0 = 0;
    function once() {
      v.removeEventListener('loadedmetadata', once);
      if (s0 > 0) { try { v.currentTime = s0; } catch (e) {} }
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    }
    v.addEventListener('loadedmetadata', once);
    v.src = blobUrl; v.load();
    v.ontimeupdate = function () { var n = Date.now(); if (n - lastSave > 4000) { lastSave = n; flushPos(); } };
    v.onpause = flushPos;
    v.onended = function () { if (hooks) hooks.end(); };
    v.onerror = function () { if (act) say('الملف مش بيتشغل. اتأكد إنه فيديو سليم بصيغة mp4.'); };
    paintExtra(l);
  }

  function savedStatus() {
    var out = { v: {}, p: {}, hv: {}, hp: {} };
    Object.keys(files).forEach(function (n) { out.v[n] = 1; out.hv[n] = 1; });
    return Promise.resolve(out);
  }

  /* ---------- boot ---------- */
  function boot() {
    pickBtn = $('pick'); stEl = $('locst'); noteEl = $('localnote'); input = $('pickfiles'); input2 = $('pickvids'); pickVBtn = $('pickv');
    if (pickBtn) pickBtn.addEventListener('click', pick);
    if (input) input.addEventListener('change', function () { fromInput(input.files); });
    if (input2) input2.addEventListener('change', function () { fromInput(input2.files); });
    if (pickVBtn) { pickVBtn.hidden = false; pickVBtn.addEventListener('click', function () { input2 && input2.click(); }); }
    var sel = $('coursesel');
    if (sel) {
      sel.value = window.OFFLINE_KEY || 'net';
      sel.addEventListener('change', function () {
        location.href = 'offline.html?course=' + encodeURIComponent(sel.value);
      });
    }
    if (!window.showDirectoryPicker) {
      if (pickBtn) pickBtn.textContent = 'اختار ملفات الفيديوهات';
      if (noteEl) noteEl.textContent = 'المتصفح ده مش بيدعم اختيار فولدر مباشرة (زي فايرفوكس أو سفاري). دوس «اختار ملفات الفيديوهات» واختار ملفات الدرس (أو الفولدر لو المتصفح بيسمح)، والتشغيل والتقديم هيشتغلوا عادي.';
    }
    var list = $('list');
    if (list && window.MutationObserver) {
      new MutationObserver(function () { paintChips(); }).observe(list, { childList: true, subtree: true });
    }
    setTimeout(paintChips, 300); setTimeout(paintChips, 1200); setTimeout(paintChips, 2500);
    restore();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.AplusMedia = {
    canPlay: canPlay, play: play, hide: hide, active: active,
    hasPdf: hasPdf, openPdf: openPdf, savedStatus: savedStatus,
    toggleSave: function () { say('الفيديو ده من جهازك، مفيش حاجة محتاجة تتحفظ.'); },
    pick: pick, files: function () { return files; }
  };
})();
