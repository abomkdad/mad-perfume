/* MAD — أدوات مشتركة لتطبيق المندوب ولوحة الإدارة */
(function () {
  'use strict';
  var API_URL = 'https://script.google.com/macros/s/AKfycbzy-fmEXBzIzAslvyvJdbSpdfxVeM2f_ZEI2YoV-I1pEs1XE6GJTwPmgW4uH4XinDMl7Q/exec';
  var M = {};
  /* وضع التجربة: الرابط فيه ?sandbox=… ← كل إشي بيروح لنسخة تجربة من الجدول (مش الطلبيات الحقيقية) */
  var SB = (function () {
    try {
      var q = new URLSearchParams(location.search).get('sandbox');
      if (q) sessionStorage.setItem('mad_sb', q);
      return q || sessionStorage.getItem('mad_sb') || '';
    } catch (e) { return ''; }
  })();
  M.sandbox = SB;
  var K = function (k) { return SB ? 'sb_' + k : k; };
  if (SB) document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('div');
    b.textContent = '🧪 وضع تجربة — طلبيات تجريبية مش حقيقية';
    b.style.cssText = 'position:sticky;top:0;z-index:999;background:#f59e0b;color:#111;text-align:center;font:700 13px Tajawal,sans-serif;padding:6px';
    document.body.insertBefore(b, document.body.firstChild);
  });

  M.$ = function (id) { return document.getElementById(id); };
  M.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  M.num = function (v) { var n = Number(v); return isFinite(n) ? n : 0; };
  M.money = function (v) { var n = Math.round(M.num(v) * 100) / 100; return n.toLocaleString('en-US') + ' ₪'; };
  M.when = function (v) {
    if (!v) return '';
    var d = new Date(v); if (isNaN(d)) return '';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };
  M.today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  M.waPhone = function (p) { var d = String(p || '').replace(/\D/g, ''); if (d.indexOf('972') === 0) return d; if (d.charAt(0) === '0') return '972' + d.slice(1); return d; };
  M.photoUrl = function (id) { return id ? 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view' : ''; };
  M.thumbUrl = function (id) { return id ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w400' : ''; };
  M.mapUrl = function (gps) { return gps ? 'https://www.google.com/maps?q=' + encodeURIComponent(gps) : ''; };

  M.toast = function (msg, kind) {
    var t = M.$('toast');
    t.textContent = msg;
    t.className = 'toast ' + (kind || 'ok');
    clearTimeout(M.toast._t);
    M.toast._t = setTimeout(function () { t.className = 'toast hide'; }, kind === 'err' ? 5500 : 3200);
  };

  /*
   * الاتصال بالسيرفر — بنفرّق بين 3 حالات:
   *  1) الجهاز بدون إنترنت (أو موقعنا نفسه ما بيفتح) ← «ما في اتصال بالإنترنت».
   *  2) الإنترنت شغّال بس سيرفر جوجل ما ردّ / قطع الرد (بيصير أحياناً مع الطلبات الطويلة أو لما التطبيق يروح للخلفية)
   *     ← بنعيد المحاولة لحالنا مرتين، وإذا ضل يفشل: «النت عندك شغّال — السيرفر ما ردّ».
   *  3) السيرفر ردّ بخطأ (رمز غلط، طلبية مش إلك...) ← رسالة الخطأ نفسها.
   * كل فشل اتصال بينحفظ عالجهاز وبينبعت للسيرفر للتشخيص أول ما يرجع الاتصال.
   */
  var NETLOG = 'mad_netfail';
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function whenVisible() {
    if (!document.hidden) return Promise.resolve();
    return new Promise(function (r) { var f = function () { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
  }
  function probe() {
    // هل الإنترنت شغّال؟ ملف صغير من موقعنا (مش من جوجل) بدون كاش
    var ctl = window.AbortController ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, 6000) : null;
    return fetch('/assets/mad-logo.svg?ping=' + Date.now(), { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? 'ok' : 'http' + r.status; }).catch(function () { return 'fail'; })
      .finally(function () { if (t) clearTimeout(t); });
  }
  function logFail(op, kind, msg, online, pr, ms, retried) {
    try {
      var a = JSON.parse(localStorage.getItem(K(NETLOG)) || '[]');
      a.push({ at: Date.now(), op: op || '', kind: kind, msg: String(msg || '').slice(0, 120), online: online, hidden: !!document.hidden, probe: pr, ms: ms, retried: retried, ua: navigator.userAgent.slice(0, 120) });
      localStorage.setItem(K(NETLOG), JSON.stringify(a.slice(-20)));
    } catch (e) {}
  }
  function flushLog() {
    try {
      var a = JSON.parse(localStorage.getItem(K(NETLOG)) || '[]');
      if (!a.length || flushLog.busy) return;
      flushLog.busy = true;
      once({ op: 'client_diag', page: location.pathname, items: a }, 20000)
        .then(function () { localStorage.removeItem(K(NETLOG)); }).catch(function () {}).then(function () { flushLog.busy = false; });
    } catch (e) {}
  }
  /** محاولة وحدة. أخطاء الاتصال بتطلع مع e.transport (timeout / fetch / badresp)؛ أخطاء السيرفر بدونها. */
  async function once(body, timeoutMs) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, timeoutMs || 60000) : null;
    var r, txt, j;
    try {
      r = await fetch(API_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({}, SB ? { sandbox: SB } : {}, body, { action: 'courier' })), signal: ctl ? ctl.signal : undefined });
      txt = await r.text();
    } catch (e) {
      var t = new Error(e && e.message || 'fetch'); t.transport = true; t.kind = e && e.name === 'AbortError' ? 'timeout' : 'fetch'; throw t;
    } finally { if (timer) clearTimeout(timer); }
    try { j = JSON.parse(txt); } catch (e) { var b = new Error('HTTP ' + (r && r.status) + ' ' + String(txt || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 80)); b.transport = true; b.kind = 'badresp'; throw b; }
    if (!j || !j.ok) {
      var er = new Error(String((j && j.error) || 'خطأ من النظام').replace(/^AUTH:\s*/, ''));
      er.code = j && j.code; er.auth = /^AUTH:/.test(String(j && j.error || ''));
      if (er.code === 'BUSY') er.net = true;
      throw er;
    }
    return j.data;
  }
  M.api = async function (body, timeoutMs) {
    var t0 = Date.now(), tries = 0, waitedHidden = false;
    for (;;) {
      var hiddenAtStart = document.hidden;
      try {
        var d = await once(body, timeoutMs);
        if (body.op !== 'client_diag') setTimeout(flushLog, 1500);
        return d;
      } catch (e) {
        if (!e.transport) throw e;
        // التطبيق راح للخلفية (قفلت الشاشة / فتحت الكاميرا أو تطبيق ثاني) ← الطلب انقطع؛ منعيده لما ترجع
        if ((hiddenAtStart || document.hidden) && !waitedHidden && e.kind !== 'timeout') { waitedHidden = true; logFail(body.op, e.kind, e.message, navigator.onLine, 'hidden', Date.now() - t0, tries); await whenVisible(); continue; }
        var online = navigator.onLine !== false;
        var pr = online ? await probe() : 'offline';
        logFail(body.op, e.kind, e.message, online, pr, Date.now() - t0, tries);
        if (pr !== 'ok') { var n = new Error('ما في اتصال بالإنترنت — تأكد من النت وجرّب'); n.net = true; n.offline = true; throw n; }
        if (e.kind !== 'timeout' && tries < 2) { tries++; await sleep(tries === 1 ? 1200 : 3500); continue; }
        var s = new Error(e.kind === 'timeout' ? 'السيرفر بطيء هلأ (النت عندك شغّال) — جرّب كمان شوي' : 'النت عندك شغّال بس السيرفر ما ردّ — جرّب كمان شوي');
        s.net = true; s.server = true; throw s;
      }
    }
  };

  /* تخزين صغير للـ Service Worker (الجلسة عشان يجيب نص الإشعار) */
  M.idbSet = function (key, val) {
    key = K(key);
    return new Promise(function (resolve) {
      try {
        var req = indexedDB.open('mad-courier', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
        req.onsuccess = function () {
          try {
            var tx = req.result.transaction('kv', 'readwrite');
            if (val === null) tx.objectStore('kv').delete(key); else tx.objectStore('kv').put(val, key);
            tx.oncomplete = function () { resolve(true); };
            tx.onerror = function () { resolve(false); };
          } catch (e) { resolve(false); }
        };
        req.onerror = function () { resolve(false); };
      } catch (e) { resolve(false); }
    });
  };

  M.idbGet = function (key) {
    key = K(key);
    return new Promise(function (resolve) {
      try {
        var req = indexedDB.open('mad-courier', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
        req.onsuccess = function () {
          try {
            var g = req.result.transaction('kv', 'readonly').objectStore('kv').get(key);
            g.onsuccess = function () { resolve(g.result === undefined ? null : g.result); };
            g.onerror = function () { resolve(null); };
          } catch (e) { resolve(null); }
        };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  };
  M.uid = function () {
    var a = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return 'op' + Date.now().toString(36) + Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  };
  M.loadScript = function (src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = function () { reject(new Error('ما قدرنا نحمّل أداة التصدير — تأكد من النت')); };
      document.head.appendChild(s);
    });
  };

  M.store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(K(k)) || 'null'); } catch (e) { return null; } },
    set: function (k, v) { try { if (v === null) localStorage.removeItem(K(k)); else localStorage.setItem(K(k), JSON.stringify(v)); } catch (e) {} }
  };

  /* الموقع الجغرافي: بعد إذن المستخدم، وما بيوقّف العملية إذا ما في */
  M.gps = function () {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) return resolve(null);
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 7000);
      navigator.geolocation.getCurrentPosition(function (p) {
        if (done) return; done = true; clearTimeout(t);
        resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
      }, function () { if (!done) { done = true; clearTimeout(t); resolve(null); } }, { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 });
    });
  };

  /* تصغير الصورة قبل الرفع */
  M.readPhoto = function (file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1400, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var cv = document.createElement('canvas');
        cv.width = Math.round(w * k); cv.height = Math.round(h * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        resolve(cv.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('ما قدرنا نقرأ الصورة — صوّر مرة ثانية')); };
      img.src = url;
    });
  };

  M.isIOS = function () { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); };
  M.isStandalone = function () { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; };
  M.pushSupported = function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; };

  function b64ToBytes(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var raw = atob(s), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  /* تفعيل الإشعارات: role = courier | admin. sendSub(sub) بيبعت الاشتراك للنظام. */
  M.enablePush = async function (scope, sendSub, askPermission) {
    if (!M.pushSupported()) return { ok: false, reason: M.isIOS() && !M.isStandalone() ? 'ios-install' : 'unsupported' };
    var reg = await navigator.serviceWorker.register('/courier-sw.js', { scope: scope });
    await navigator.serviceWorker.ready;
    if (Notification.permission === 'denied') return { ok: false, reason: 'denied' };
    if (Notification.permission !== 'granted') {
      if (!askPermission) return { ok: false, reason: 'ask' };
      var perm = await Notification.requestPermission();
      if (perm !== 'granted') return { ok: false, reason: perm === 'denied' ? 'denied' : 'ask' };
    }
    var key = (await M.api({ op: 'vapid' })).key;
    var sub = await reg.pushManager.getSubscription();
    if (sub) {
      var cur = sub.options && sub.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
      var want = b64ToBytes(key);
      if (cur && (cur.length !== want.length || cur.some(function (v, i) { return v !== want[i]; }))) { await sub.unsubscribe(); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    await sendSub(JSON.parse(JSON.stringify(sub)));
    return { ok: true };
  };

  window.MAD = M;
})();
