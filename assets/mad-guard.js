/* MAD staff guard (client side).
 * Adds the warehouse staff token to every call to the warehouse script and, when the script
 * answers GUARD_AUTH_REQUIRED, shows the staff login once and repeats the call.
 * Safe before the server guard is switched on: the extra "token" field is simply ignored. */
(function (w) {
  if (w.MadGuard) return;
  var K = 'madStaffToken', waiting = null;
  function tok() { try { return localStorage.getItem(K) || w.__madTok || ''; } catch (e) { return w.__madTok || ''; } }
  function setTok(t) { w.__madTok = t; try { if (t) localStorage.setItem(K, t); else localStorage.removeItem(K); } catch (e) {} }
  function raw(url, body, ms) {
    var ctl = w.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 30000);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function denied(j) { return !!j && j.ok === false && /GUARD_AUTH_REQUIRED/.test(String(j.error || j.message || '')); }
  function login(url) {
    if (waiting) return waiting;
    waiting = new Promise(function (done) {
      var d = document.createElement('div');
      d.id = 'madGuard'; d.dir = 'rtl';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0b0b0b;color:#fff;display:flex;align-items:center;justify-content:center;font-family:system-ui,Arial';
      d.innerHTML = '<form style="width:min(340px,86vw);display:grid;gap:12px;text-align:center">' +
        '<div style="font-size:26px;letter-spacing:.3em;font-weight:700">MAD</div>' +
        '<div style="opacity:.7;font-size:14px">دخول موظفي المخزن</div>' +
        '<input name="n" placeholder="اسم المستخدم" autocomplete="username" autocapitalize="none" style="padding:13px;border-radius:10px;border:1px solid #333;background:#161616;color:#fff;font-size:16px">' +
        '<input name="p" type="password" placeholder="كلمة المرور" autocomplete="current-password" style="padding:13px;border-radius:10px;border:1px solid #333;background:#161616;color:#fff;font-size:16px">' +
        '<button style="padding:13px;border-radius:10px;border:0;background:#fff;color:#000;font-weight:700;font-size:16px">دخول</button>' +
        '<div data-msg style="min-height:20px;color:#ff8a8a;font-size:13px"></div></form>';
      (document.body || document.documentElement).appendChild(d);
      var f = d.querySelector('form'), m = d.querySelector('[data-msg]'), busy = false;
      f.onsubmit = function (ev) {
        ev.preventDefault();
        if (busy) return;
        busy = true; m.textContent = '...';
        raw(url, { __madApi: 'call', fn: 'guardLogin', args: [f.n.value, f.p.value] }, 30000).then(function (j) {
          busy = false;
          if (j && j.ok && j.result && j.result.token) { setTok(j.result.token); d.remove(); waiting = null; done(); return; }
          m.textContent = /LOCKED/.test(String(j && j.error)) ? 'محاولات كثيرة، جرّب بعد ربع ساعة' : 'اسم المستخدم أو كلمة المرور غلط';
        }).catch(function () { busy = false; m.textContent = 'ما في اتصال، جرّب مرة ثانية'; });
      };
    });
    return waiting;
  }
  /* Same contract as a plain POST: resolves with the parsed JSON answer of the script. */
  function post(url, body, ms) {
    function send() { var b = {}; for (var k in body) b[k] = body[k]; b.token = tok(); return raw(url, b, ms); }
    return send().then(function (j) { return denied(j) ? login(url).then(send) : j; });
  }
  w.MadGuard = { post: post, login: login, token: tok, logout: function () { setTok(''); } };
})(window);
