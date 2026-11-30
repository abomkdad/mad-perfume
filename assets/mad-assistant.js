/* MAD — مساعد المخزن الذكي (Gemini)
 * زر عائم بأي صفحة: بيقرأ ملصق كرتونة MAD بالكاميرا، وبيفهم جملة مكتوبة أو محكية
 * مثل «X102 أربعين حبة على A5»، وبيعرض كرت المنتج مع الرفوف وبيحفظ الكمية/الرف بالشيت.
 * مفتاح Gemini محفوظ بسكريبت MAD Orders v2 (نشر منفصل)، مش بالصفحة.
 */
(function () {
  if (window.__madAssistant) return;
  window.__madAssistant = true;

  var API = 'https://script.google.com/macros/s/AKfycbyctz_KmDwfvjk3aGM5gwRbCX-msE8K8TCHHgfMRhlyoW0yQyCn0qVzvN87Bbg8WZ3BcA/exec';
  var GEM = 'https://script.google.com/macros/s/AKfycbzzHc5y7cmhXUqsnEFIJHbNR5u1FU7gaI-r_I62sKn_Vu1co-qMqoAQszWlNQ-gaDlz1w/exec';
  var LV = { A: '#16a34a', B: '#2563eb', C: '#ea580c', F: '#ca8a04', G: '#9333ea' };

  var P = null, PLoading = null, cur = null, warmAt = 0;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); }
  function $(id) { return document.getElementById(id); }

  function postJson(url, body, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 20000);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function api(fn, args) {
    return postJson(API, { __madApi: 'call', fn: fn, args: args || [] }, 30000).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || 'خطأ بالاتصال');
      return j.result;
    });
  }
  function gem(body) {
    return postJson(GEM, body, 20000).then(function (j) {
      if (typeof j === 'string') j = JSON.parse(j);
      if (j && j.ok === false) throw new Error(j.error || 'Gemini');
      return j || {};
    });
  }
  function warm() {
    if (Date.now() - warmAt < 120000) return;
    warmAt = Date.now();
    try { fetch(GEM + '?page=status', { mode: 'no-cors' }); } catch (e) {}
  }

  function normP(p) {
    return { code: String(p.code || ''), name: String(p.name || ''), brand: String(p.brand || ''), image: String(p.image || ''), shelf: String(p.shelf || ''), stock: Math.max(0, parseInt(p.stock, 10) || 0), barcode: String(p.barcode || '') };
  }
  function products() {
    if (typeof window.products !== 'undefined' && window.products && window.products.length) return Promise.resolve(window.products);
    if (P) return Promise.resolve(P);
    if (PLoading) return PLoading;
    PLoading = api('getProducts').then(function (d) { P = (d || []).map(normP); return P; }).catch(function (e) { PLoading = null; throw e; });
    return PLoading;
  }
  function shelves(p) {
    var raw = String(p.shelf || '').trim();
    if (!raw) return [];
    return raw.split(/[,،;\/|]+|\s+(?=[A-Za-z]\s*-?\s*\d)/).map(function (s) {
      s = s.trim(); var m = /^([A-Za-z])\s*-?\s*(\d+)$/.exec(s); return m ? m[1].toUpperCase() + parseInt(m[2], 10) : s;
    }).filter(function (s, i, a) { return s && /[0-9A-Za-z؀-ۿ]/.test(s) && a.indexOf(s) === i; });
  }
  function chip(s, big) {
    var c = LV[(/^([A-Z])\d+$/.exec(s) || [])[1]] || '#475569';
    return '<span class="mada-chip' + (big ? ' big' : '') + '" style="background:' + c + '">' + esc(s) + '</span>';
  }

  function namesOf(list) { return list.map(function (p) { return p.code; }).filter(function (c) { return c && !/^[A-Za-z]{1,2}\s?\d{3}/.test(c); }).slice(0, 600); }
  function byExact(list, name) { var n = norm(name); for (var i = 0; i < list.length; i++) if (norm(list[i].code) === n) return list[i]; return null; }

  // ---- مطابقة المنتج ----
  function candidates(list, info) {
    var codes = info.codes || [];
    for (var i = 0; i < codes.length; i++) {
      var c = norm(codes[i]), base = c.split(' ')[0];
      if (!base) continue;
      var hits = list.filter(function (p) { var n = norm(p.code); return n === c || n === base || n.indexOf(base + ' ') === 0; });
      if (!hits.length) continue;
      var scored = hits.map(function (p) {
        var n = norm(p.code), b = String(p.brand || '').toUpperCase(), s = 0;
        if (n === c && c.indexOf(' ') > 0) s += 30;
        var isW = /\bXF\b/.test(n) || b === 'WOMEN' || b === 'نسائي', isM = /\bXM\b/.test(n) || b === 'MEN' || b === 'رجالي';
        if (info.female) s += isW ? 10 : (isM ? -20 : 0);
        if (info.male) s += isM ? 10 : (isW ? -20 : 0);
        if (/BODY|דאודורנט|\bEXTRA\b/.test(n + ' ' + b) && !/BODY|EXTRA/.test(c)) s -= 15;
        if (/GOLD/.test(n)) s += info.gold ? 6 : -3; else s += info.gold ? -3 : 3;
        return { p: p, s: s };
      }).filter(function (o) { return o.s > -10; });
      scored.sort(function (a, b) { return b.s - a.s; });
      if (scored.length) return scored;
    }
    return [];
  }

  // ---- الواجهة ----
  function css() {
    if ($('madaCss')) return;
    var st = document.createElement('style');
    st.id = 'madaCss';
    st.textContent = [
      '.mada-fab{position:fixed;right:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);z-index:8600;height:54px;padding:0 16px 0 12px;border-radius:27px;border:0;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;font:900 16px Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.45);display:flex;align-items:center;gap:6px}',
      '.mada-fab span{font-size:24px}',
      '.mada-talk{position:fixed;right:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 154px);z-index:8600;height:58px;padding:0 18px 0 14px;border-radius:29px;border:0;background:linear-gradient(135deg,#dc2626,#db2777);color:#fff;font:900 18px Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.45);display:flex;align-items:center;gap:6px;animation:madaPulse 2s infinite}',
      '@keyframes madaPulse{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,.6)}50%{box-shadow:0 0 0 12px rgba(220,38,38,0)}}',
      '.mada-talk span{font-size:26px}',
      '.mada-vf{position:fixed;inset:0;z-index:9800;background:#fff;display:none}.mada-vf.open{display:block}.mada-vf iframe{width:100%;height:100%;border:0}',
      '.mada-ov{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.6);display:none;align-items:flex-end;justify-content:center;font-family:Arial,sans-serif}',
      '.mada-ov.open{display:flex}',
      '.mada-sheet{width:100%;max-width:560px;max-height:92vh;overflow:auto;background:#0f172a;color:#e5e7eb;border-radius:20px 20px 0 0;padding:14px 14px calc(env(safe-area-inset-bottom,0px) + 16px);direction:rtl}',
      '.mada-head{display:flex;align-items:center;gap:10px;margin-bottom:6px}',
      '.mada-head h3{flex:1;margin:0;font-size:20px}',
      '.mada-x{width:42px;height:42px;border-radius:12px;border:1px solid #334155;background:#1f2937;color:#fff;font-size:18px}',
      '.mada-intro{color:#94a3b8;font-size:14px;line-height:1.6;margin:0 0 12px}',
      '.mada-big{display:flex;align-items:center;gap:12px;width:100%;text-align:right;padding:14px;margin-bottom:10px;border-radius:16px;border:1px solid #334155;background:#1e293b;color:#fff}',
      '.mada-big .i{font-size:30px}',
      '.mada-big b{display:block;font-size:17px}',
      '.mada-big small{color:#94a3b8;font-size:13px}',
      '.mada-big.pri{background:linear-gradient(135deg,#f59e0b,#d97706);border-color:#d97706;color:#1c1002}',
      '.mada-big.pri small{color:#3b2503}',
      '.mada-big.pri.rec small{color:#fff}',
      '.mada-big.live{background:linear-gradient(135deg,#16a34a,#15803d);border-color:#16a34a}',
      '.mada-big.live small{color:#dcfce7}',
      '.mada-big.live.rec{background:linear-gradient(135deg,#dc2626,#b91c1c);border-color:#ef4444;animation:madaP 1.2s infinite}',
      '.mada-big.rec{background:#7f1d1d;border-color:#ef4444;animation:madaP 1s infinite}',
      '@keyframes madaP{50%{box-shadow:0 0 0 6px rgba(239,68,68,.35)}}',
      '.mada-row{display:flex;gap:8px;margin:6px 0 10px}',
      '.mada-row input{flex:1;min-width:0;height:50px;box-sizing:border-box;padding:0 12px;border-radius:14px;border:1px solid #475569;background:#111827;color:#fff;font-size:16px}',
      '.mada-row button{height:50px;padding:0 16px;border-radius:14px;border:0;background:#22c55e;color:#052e16;font-weight:900;font-size:16px}',
      '.mada-hint{color:#64748b;font-size:12px;margin:-4px 2px 10px}',
      '.mada-mini{display:flex;gap:8px;margin-bottom:10px}',
      '.mada-mini button{flex:1;min-height:46px;border-radius:12px;border:1px solid #334155;background:#1f2937;color:#fff;font-weight:800;font-size:14px}',
      '.mada-busy{text-align:center;padding:18px;color:#93c5fd;font-weight:900;font-size:16px}',
      '.mada-err{padding:12px;border-radius:12px;background:#450a0a;color:#fecaca;font-weight:800;margin-bottom:10px}',
      '.mada-card{border:1px solid #334155;border-radius:16px;padding:12px;background:#111827;margin-bottom:10px}',
      '.mada-top{display:flex;gap:12px;align-items:center}',
      '.mada-top img{width:74px;height:74px;object-fit:contain;border-radius:12px;background:#fff;flex:0 0 auto}',
      '.mada-top b{font-size:20px;display:block}',
      '.mada-top small{color:#94a3b8;font-size:13px}',
      '.mada-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
      '.mada-chip{display:inline-block;padding:3px 9px;border-radius:8px;color:#fff;font-weight:900;font-size:14px;direction:ltr}',
      '.mada-chip.big{font-size:18px;padding:6px 12px}',
      '.mada-note{margin-top:8px;padding:8px 10px;border-radius:10px;background:#1e293b;color:#fde68a;font-size:14px;font-weight:700}',
      '.mada-qty{display:flex;align-items:center;gap:6px;margin-top:10px}',
      '.mada-qty button{width:48px;height:50px;border-radius:12px;border:1px solid #334155;background:#1f2937;color:#fff;font-size:24px;font-weight:900}',
      '.mada-qty input{flex:1;min-width:0;height:50px;text-align:center;font-size:24px;font-weight:900;border-radius:12px;border:1px solid #475569;background:#0b1220;color:#fff}',
      '.mada-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
      '.mada-acts button{flex:1 1 auto;min-height:48px;padding:8px 12px;border-radius:12px;border:1px solid #334155;background:#1f2937;color:#fff;font-weight:900;font-size:15px}',
      '.mada-acts .save{background:#22c55e;border-color:#22c55e;color:#052e16}',
      '.mada-acts .shelf{background:#2563eb;border-color:#2563eb}',
      '.mada-pick{display:flex;align-items:center;gap:10px;width:100%;text-align:right;padding:8px;margin-bottom:8px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#fff}',
      '.mada-pick img{width:50px;height:50px;object-fit:contain;border-radius:8px;background:#fff}',
      '.mada-chat{display:none;max-height:34vh;overflow:auto;margin:6px 0 10px;padding:6px;border-radius:14px;background:#0b1220;border:1px solid #1f2937}',
      '.mada-b{max-width:85%;margin:6px 0;padding:9px 12px;border-radius:14px;font-size:15px;line-height:1.5;white-space:pre-wrap;word-break:break-word}',
      '.mada-b.me{margin-right:auto;margin-left:0;background:#1d4ed8;color:#fff;border-bottom-left-radius:4px}',
      '.mada-b.ai{margin-left:auto;background:#1e293b;color:#e5e7eb;border-bottom-right-radius:4px}',
      '.mada-ok{padding:10px;border-radius:12px;background:#052e16;color:#86efac;font-weight:900;text-align:center;margin-top:8px}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function build() {
    css();
    if ($('madaFab')) return;
    var onRf = typeof window.scOpen === 'function';
    var w = document.createElement('div');
    w.innerHTML =
      '<button class="mada-talk" id="madaTalk" type="button" aria-label="اضغط وتحدث"><span>🎤</span>اضغط وتحدث</button>' +
      '<div class="mada-vf" id="madaVf"></div>' +
      '<button class="mada-fab" id="madaFab" type="button" aria-label="مساعد المخزن"><span>🤖</span>مساعد المخزن</button>' +
      '<div class="mada-ov" id="madaOv"><div class="mada-sheet">' +
      '<div class="mada-head"><h3>🤖 مساعد المخزن</h3><button class="mada-x" type="button" id="madaSpk" title="صوت المساعد">🔊</button><button class="mada-x" type="button" id="madaX">✕</button></div>' +
      '<a href="#" id="madaFull" style="display:block;text-align:center;background:#6d28d9;color:#fff;border-radius:12px;padding:10px;margin:4px 0 8px;font-weight:800;text-decoration:none">🎤 اضغط وتحدث — محادثة صوتية مباشرة</a>' +
      '<p class="mada-intro">أنا هون عشان أساعدك بالمخزن. <b style="color:#fff">اطلب شو ما بدك</b> بطريقة من هدول:</p>' +
      '<button class="mada-big live" type="button" id="madaLive"><span class="i">📞</span><span><b>محادثة مباشرة مع المساعد</b><small id="madaLiveSub">اكبس واحكي معي مباشرة، زي مكالمة</small></span></button>' +
      '<button class="mada-big" type="button" id="madaMic"><span class="i">🎤</span><span><b>رسالة صوتية</b><small id="madaMicSub">اكبس واحكي، مثلاً: «وين X102؟» أو «X102 أربعين حبة على A5»</small></span></button>' +
      '<button class="mada-big" type="button" id="madaPhoto"><span class="i">📦</span><span><b>صوّر ملصق الكرتونة</b><small>بقلّك شو جوّا الكرتونة، كم حبة، ووين رفّها</small></span></button>' +
      '<div class="mada-row"><input id="madaTxt" type="text" enterkeyhint="send" autocomplete="off" placeholder="أو اكتب طلبك هون..."><button type="button" id="madaSend">إرسال</button></div>' +
      (onRf ? '<div class="mada-mini"><button type="button" id="madaRack">📍 امسح ملصق رف</button><button type="button" id="madaCount">📋 جرد رف</button></div>' : '') +
      '<div id="madaChat" class="mada-chat"></div>' +
      '<div id="madaOut"></div>' +
      '<input type="file" id="madaFile" accept="image/*" capture="environment" style="display:none">' +
      '</div></div>';
    while (w.firstChild) document.body.appendChild(w.firstChild);
    $('madaFab').onclick = openA;
    $('madaTalk').onclick = openVoice;
    $('madaFull').onclick = function (e) { e.preventDefault(); closeA(); openVoice(); };
    window.addEventListener('message', function (e) { if (e.data === 'mada-close') closeVoice(); });
    $('madaX').onclick = closeA;
    $('madaSpk').onclick = function () { setMute(!muted); if (!muted) say('أهلين، أنا مساعد المخزن'); };
    setMute(muted);
    $('madaOv').addEventListener('click', function (e) { if (e.target.id === 'madaOv') closeA(); });
    $('madaPhoto').onclick = function () { $('madaFile').value = ''; $('madaFile').click(); };
    $('madaFile').onchange = function () { var f = this.files && this.files[0]; if (f) readPhoto(f); };
    $('madaSend').onclick = sendText;
    $('madaMic').onclick = toggleMic;
    $('madaLive').onclick = liveToggle;
    $('madaTxt').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); sendText(); } });
    if (onRf) {
      $('madaRack').onclick = function () { closeA(); try { openScanner('rack'); } catch (e) {} };
      $('madaCount').onclick = function () { closeA(); try { scOpen(); } catch (e) {} };
    }
  }
  function openVoice() {
    var v = $('madaVf');
    if (!v.firstChild) v.innerHTML = '<iframe src="/assistant.html?embed=1&v=42" allow="microphone; autoplay"></iframe>';
    v.classList.add('open');
  }
  function closeVoice() { $('madaVf').classList.remove('open'); }
  var greeted = false;
  function openA() { warm(); products().catch(function () {}); $('madaOv').classList.add('open'); if (!greeted) { greeted = true; var g = 'أهلين، أنا مساعد المخزن. احكيلي شو بدك: أدوّرلك على منتج، أعرضلك رف، أزيد كمية، أو أنقل منتج لرف ثاني.'; bubble('ai', g); } }
  function closeA() { $('madaOv').classList.remove('open'); if (LIVE.on) liveStop(); }
  function out(html) { $('madaOut').innerHTML = html; }
  function busy(t) { out('<div class="mada-busy">⏳ ' + esc(t) + '</div>'); }
  function err(t) { out('<div class="mada-err">⚠️ ' + esc(t) + '</div>'); }

  // ---- صورة الملصق ----
  function readPhoto(file) {
    busy('عم بقرأ الملصق...');
    var img = new Image();
    img.onload = function () {
      var k = Math.min(1, 900 / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      var b64 = c.toDataURL('image/jpeg', 0.75).split(',')[1];
      products().catch(function () { return []; }).then(function (list) {
        return gem({ action: 'carton_label', image: b64, mime: 'image/jpeg', names: namesOf(list) }).then(function (j) { return [j, list]; });
      }).then(function (r) {
        var j = r[0], list = r[1], g = String(j.gender || '').toLowerCase();
        var note0 = '📦 قرأت: ' + [j.category, j.name_line].filter(Boolean).join(' · ') + (parseInt(j.amount, 10) ? ' — ' + parseInt(j.amount, 10) + ' حبة بالكرتونة' : '');
        var mp = j.match ? byExact(list, j.match) : null;
        if (mp) { showCard(mp, { note: note0, carton: parseInt(j.amount, 10) || 0, speak: true }); return; }
        var info = { codes: j.code ? [String(j.code)] : [], male: g === 'male', female: g === 'female', gold: j.gold === true || j.gold === 'true', amount: parseInt(j.amount, 10) || 0 };
        if (!info.codes.length) { err('ما لقيت ملصق MAD واضح بالصورة. قرّب الكاميرا على الملصق وجرّب كمان مرة.'); return; }
        var sc = candidates(list, info);
        if (!sc.length) { err('قرأت الكود ' + info.codes[0] + ' بس مش موجود بالمنتجات.'); return; }
        var note = '📦 قرأت: ' + [j.category, j.name_line].filter(Boolean).join(' · ') + (info.amount ? ' — ' + info.amount + ' حبة بالكرتونة' : '');
        if (sc.length === 1 || sc[0].s - sc[1].s >= 6) showCard(sc[0].p, { note: note, carton: info.amount, speak: true });
        else choose(sc.map(function (o) { return o.p; }), { note: note, carton: info.amount });
      }).catch(function (e) { err('ما قدرت أقرأ الملصق: ' + (e && e.message || e)); });
    };
    img.onerror = function () { err('الصورة ما انفتحت'); };
    img.src = URL.createObjectURL(file);
  }


  // ---- المساعد بيحكي (صوت المتصفح) ----
  var muted = false; try { muted = localStorage.getItem('madaMute') === '1'; } catch (e) {}
  function sayText(t) {
    return String(t || '').replace(/[🤖📦🎤💬⚠️✓📍🔴⏳➕💾✏️]/g, '').replace(/«|»/g, '')
      .replace(/\b([A-Z])(\d{1,3})\b/g, function (m, l, n) { return l + ' ' + n; }).trim();
  }
  function say(t, then) {
    if (muted || !window.speechSynthesis || !t) { if (then) then(); return; }
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(sayText(t));
      u.lang = 'ar-SA'; u.rate = 1.05;
      var v = speechSynthesis.getVoices().filter(function (x) { return /^ar/i.test(x.lang); });
      if (v.length) u.voice = v[0];
      if (then) u.onend = then;
      speechSynthesis.speak(u);
    } catch (e) { if (then) then(); }
  }
  function setMute(m) {
    muted = m; try { localStorage.setItem('madaMute', m ? '1' : '0'); } catch (e) {}
    if (m && window.speechSynthesis) speechSynthesis.cancel();
    var b = $('madaSpk'); if (b) b.textContent = m ? '🔇' : '🔊';
  }
  var lastVoice = false, retried = 0;
  function askAgain(t) {
    bubble('ai', t);
    if (!lastVoice) { say(t); return; }
    if (retried >= 1) { say(t); return; }
    retried++;
    say(t + '. احكي كمان مرة', function () { setTimeout(toggleMic, 250); });
  }

  // ---- المايك: تسجيل صوت ← Gemini بيفهمه ----
  var rec = null, recChunks = [], recTimer = null;
  // التعرّف على الكلام من المتصفح نفسه (سريع وبيورجيك الكلام وإنت بتحكي)، وإذا مش متاح بنسجّل وبنبعت لـ Gemini
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, sr = null, srText = '', srFailed = false;
  function micIdle() {
    $('madaMic').classList.remove('rec');
    $('madaMicSub').textContent = 'اكبس واحكي، مثلاً: «وين X102؟» أو «X102 أربعين حبة على A5»';
  }
  function toggleMic() {
    if (sr) { try { sr.stop(); } catch (e) {} return; }
    if (SR && !srFailed) { startSR(); return; }
    toggleRec();
  }
  function startSR() {
    srText = '';
    try { sr = new SR(); } catch (e) { srFailed = true; toggleRec(); return; }
    sr.lang = 'ar';
    sr.interimResults = true;
    sr.continuous = false;
    sr.maxAlternatives = 1;
    sr.onresult = function (e) {
      var t = '';
      for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      srText = t;
      $('madaMicSub').textContent = '🔴 ' + t;
      $('madaTxt').value = t;
    };
    sr.onerror = function (e) {
      var code = e && e.error;
      sr = null; micIdle();
      if (code === 'no-speech') { lastVoice = true; askAgain('ما سمعتك منيح'); return; }
      if (code === 'not-allowed' || code === 'service-not-allowed') { err('ما في إذن للمايك. اسمح للمايك من إعدادات المتصفح (رمز القفل جنب العنوان) وجرّب كمان مرة.'); return; }
      srFailed = true; toggleRec();
    };
    sr.onend = function () {
      if (!sr) return;
      sr = null; micIdle();
      var t = String(srText || '').trim();
      lastVoice = true;
      if (t) { $('madaTxt').value = ''; chatSend(t); } else askAgain('ما سمعتك منيح');
    };
    try { sr.start(); } catch (e) { sr = null; srFailed = true; toggleRec(); return; }
    $('madaMic').classList.add('rec');
    $('madaMicSub').textContent = '🔴 عم بسمع... احكي هلأ';
  }
  function toggleRec() {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { err('المتصفح ما بيدعم التسجيل. اكتب الطلب بدل.'); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].filter(function (m) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m); })[0] || '';
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recChunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      rec.onstop = function () {
        clearTimeout(recTimer);
        stream.getTracks().forEach(function (t) { t.stop(); });
        $('madaMic').classList.remove('rec');
        $('madaMicSub').textContent = 'اكبس واحكي، مثلاً: «وين X102؟» أو «X102 أربعين حبة على A5»';
        var type = (rec.mimeType || mime || 'audio/webm');
        var blob = new Blob(recChunks, { type: type });
        if (blob.size < 1500 || (rec.__peak && rec.__peak() < 3)) { err('المايك ما وصله صوت. تأكد إنه المايك شغّال ومش ماسكه برنامج ثاني (مثل مكالمة)، واحكي أقرب.'); return; }
        var fr = new FileReader();
        fr.onload = function () { lastVoice = true; chatSend('', String(fr.result).split(',')[1], type); };
        fr.readAsDataURL(blob);
      };
      var peak = 0;
      try {
        var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser(), buf = new Uint8Array(256);
        ac.createMediaStreamSource(stream).connect(an);
        (function lv() { if (!rec || rec.state !== 'recording') { try { ac.close(); } catch (e) {} return; } an.getByteTimeDomainData(buf); for (var i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128)); requestAnimationFrame(lv); })();
      } catch (e) { peak = 99; }
      rec.__peak = function () { return peak; };
      rec.start();
      $('madaMic').classList.add('rec');
      $('madaMicSub').textContent = '🔴 عم بسمع... احكي واكبس كمان مرة لما تخلص';
      recTimer = setTimeout(function () { if (rec && rec.state === 'recording') rec.stop(); }, 10000);
    }).catch(function () { err('ما في إذن للمايك. اسمح للمايك من إعدادات المتصفح وجرّب كمان مرة.'); });
  }

  // ================= محادثة مع Gemini (زي ما بتحكي مع إنسان) =================
  var hist = [], pending = null;
  function catalogOf(list) {
    return list.map(function (p) { return p.code + ' | ' + (p.brand || '') + ' | ' + p.stock + ' | ' + (p.shelf || '-'); }).join('\n');
  }
  function bubble(who, text) {
    var box = $('madaChat'); if (!box) return;
    var d = document.createElement('div');
    d.className = 'mada-b ' + (who === 'me' ? 'me' : 'ai');
    d.textContent = text;
    box.appendChild(d);
    box.style.display = 'block';
    d.scrollIntoView({ block: 'nearest' });
    return d;
  }
  function chatSend(text, audio, mime) {
    text = String(text || '').trim();
    if (!text && !audio) return;
    if (text) { bubble('me', text); hist.push({ role: 'user', text: text }); }
    else { bubble('me', '🎤 (رسالة صوتية)'); hist.push({ role: 'user', text: '(رسالة صوتية)' }); }
    var thinking = bubble('ai', '⏳ ...');
    products().catch(function () { return []; }).then(function (list) {
      var body = { action: 'assist_chat', messages: hist.slice(-12), catalog: catalogOf(list) };
      if (audio) { body.audio = audio; body.mime = mime; }
      return gem(body).then(function (j) { return [j, list]; });
    }).then(function (r) {
      var j = r[0], list = r[1];
      var reply = String(j.reply || '').trim() || 'ما فهمت عليك، عيد لو سمحت.';
      if (audio && j.heard) { hist[hist.length - 1].text = j.heard; }
      thinking.textContent = reply;
      hist.push({ role: 'model', text: reply });
      say(reply);
      runAction(j.action || {}, list);
    }).catch(function (e) {
      thinking.textContent = '⚠️ ما زبط الاتصال: ' + (e && e.message || e) + ' — جرّب كمان مرة';
      hist.pop();
    });
  }
  function findP(list, code) { if (!code) return null; return byExact(list, code) || (function () { var sc = candidates(list, { codes: [code] }); return sc.length ? sc[0].p : null; })(); }
  function runAction(a, list) {
    var t = String(a.type || 'none'), sh = String(a.shelf || '').toUpperCase().replace(/\s+/g, ''), from = String(a.from_shelf || '').toUpperCase().replace(/\s+/g, '');
    var qty = a.qty == null || a.qty === '' ? null : parseInt(a.qty, 10);
    if (t === 'cancel') { pending = null; out(''); return; }
    if (t === 'confirm') { doPending(); return; }
    if (t === 'shelf' && sh) { pending = null; showShelf(list, sh, false); return; }
    var p = findP(list, a.code);
    if (!p) { if (t !== 'none') pending = null; return; }
    if (t === 'show' || t === 'none') { pending = null; showCard(p, {}); return; }
    var ctx = { op: t === 'add_qty' ? 'add' : (t === 'set_qty' ? 'set' : (t === 'move' ? 'move' : 'find')), qty: (t === 'set_qty' || t === 'add_qty') ? qty : null, shelf: sh, from: from };
    pending = { type: t, p: p, qty: qty, shelf: sh, from: from };
    showCard(p, ctx);
  }
  function doPending() {
    if (!pending) { bubble('ai', 'ما في إشي أحفظه هلأ.'); return; }
    var pd = pending; pending = null;
    var done = function (t) { bubble('ai', '✓ ' + t); };
    var fail = function (e) { var m = 'ما انحفظ: ' + (e && e.message || e); bubble('ai', '⚠️ ' + m); say('في مشكلة، ما انحفظ'); };
    if (pd.type === 'set_qty' || pd.type === 'add_qty') {
      var v = pd.type === 'add_qty' ? pd.p.stock + (pd.qty || 0) : pd.qty;
      if (v == null || isNaN(v) || v < 0) { fail('كمية مش واضحة'); return; }
      api('updateProductStock', [pd.p.code, v]).then(function (r) {
        pd.p.stock = r && r.stock != null ? r.stock : v; refreshHost();
        done('انحفظ: ' + pd.p.code + ' = ' + pd.p.stock + ' حبة'); showCard(pd.p, { note: '✓ انحفظت الكمية' });
      }).catch(fail);
      return;
    }
    if (pd.type === 'add_shelf' || pd.type === 'move') {
      var l = shelves(pd.p);
      if (pd.type === 'move') { var fr = pd.from && l.indexOf(pd.from) >= 0 ? pd.from : (l.length === 1 ? l[0] : ''); l = l.filter(function (x) { return x !== fr; }); }
      if (pd.shelf && l.indexOf(pd.shelf) < 0) l.push(pd.shelf);
      if (!l.length) { fail('لازم يضل رف واحد'); return; }
      api('updateProductShelf', [pd.p.code, l.join(' ')]).then(function (r) {
        pd.p.shelf = r && r.shelf != null ? String(r.shelf) : l.join(' '); refreshHost();
        done('انحفظ: ' + pd.p.code + ' على ' + shelves(pd.p).join(' ')); showCard(pd.p, { note: '✓ انحفظت الرفوف' });
      }).catch(fail);
    }
  }

  // ================= محادثة صوتية مباشرة (Gemini Live) =================
  var LIVE = { ws: null, ctxIn: null, ctxOut: null, stream: null, proc: null, playAt: 0, sources: [], on: false, aiB: null, meB: null };
  var LIVE_MODEL = 'models/gemini-3.8-live';
  function b64FromBuf(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  function liveTools() {
    return [{ functionDeclarations: [
      { name: 'show_product', description: 'افتح كرت منتج على الشاشة (الكود بالضبط زي بالقائمة)', parameters: { type: 'OBJECT', properties: { code: { type: 'STRING' } }, required: ['code'] } },
      { name: 'show_shelf', description: 'اعرض على الشاشة المنتجات اللي على رف معيّن مثل A5 أو B12', parameters: { type: 'OBJECT', properties: { shelf: { type: 'STRING' } }, required: ['shelf'] } },
      { name: 'prepare_change', description: 'جهّز تغيير على الشاشة بدون حفظ: set_qty (الكمية تصير qty)، add_qty (زيد qty حبة)، add_shelf (زيد رف)، move (انقل من from_shelf لـ shelf). بعدها اسأل الموظف إذا يحفظ.', parameters: { type: 'OBJECT', properties: { type: { type: 'STRING', enum: ['set_qty', 'add_qty', 'add_shelf', 'move'] }, code: { type: 'STRING' }, qty: { type: 'NUMBER' }, shelf: { type: 'STRING' }, from_shelf: { type: 'STRING' } }, required: ['type', 'code'] } },
      { name: 'confirm_save', description: 'احفظ التغيير اللي جهّزته بالشيت. استعملها بس بعد ما الموظف يوافق بوضوح.', parameters: { type: 'OBJECT', properties: {} } },
      { name: 'cancel_change', description: 'الغي التغيير اللي جهّزته', parameters: { type: 'OBJECT', properties: {} } }
    ] }];
  }
  function liveSystem(list) {
    return 'أنت "مساعد المخزن" لشركة عطور MAD بمخزن وادي النسور. بتحكي باللهجة الفلسطينية، بجمل قصيرة وطبيعية وودودة، ولو الموظف حكى عبري رد بالعبري. ' +
      'بتشغّل الشاشة بالأدوات: show_product لما يسأل عن منتج، show_shelf لما يسأل عن رف، prepare_change لما بده يغيّر كمية أو رف (وبعدها اسأله "أحفظ؟")، confirm_save بس لما يوافق، cancel_change لما يلغي. ' +
      'الرف = حرف المستوى (A تحت، B نص، C فوق، F طبلية عالأرض، G المنطقة G) + رقم. الكرتونة 48 حبة لعطور MEN و WOMEN. إذا مش متأكد أي منتج قصده اسأله. إذا ما سمعت منيح قول "ما سمعتك منيح، عيد". ' +
      'جاوب بس من القائمة، وما تخترع أرقام.\nقائمة المنتجات (كود | نوع | كمية | رفوف):\n' + catalogOf(list);
  }
  function liveStatus(t, on) {
    var b = $('madaLive'); if (!b) return;
    b.classList.toggle('rec', !!on);
    $('madaLiveSub').textContent = t;
  }
  function liveStop(msgText) {
    LIVE.on = false;
    try { if (LIVE.ws) LIVE.ws.close(); } catch (e) {}
    try { if (LIVE.proc) LIVE.proc.disconnect(); } catch (e) {}
    try { if (LIVE.stream) LIVE.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { if (LIVE.ctxIn) LIVE.ctxIn.close(); } catch (e) {}
    LIVE.sources.forEach(function (s) { try { s.stop(); } catch (e) {} });
    LIVE.ws = LIVE.proc = LIVE.stream = LIVE.ctxIn = null; LIVE.sources = [];
    liveStatus(msgText || 'اكبس واحكي معي مباشرة، زي مكالمة', false);
  }
  function liveToggle() {
    if (LIVE.on) { liveStop(); return; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    LIVE.on = true;
    liveStatus('⏳ عم بوصل...', true);
    var listP = products().catch(function () { return []; });
    var micP = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    Promise.all([gem({ action: 'live_token' }), listP, micP]).then(function (r) {
      var tok = r[0], list = r[1]; LIVE.stream = r[2];
      if (!LIVE.on) { liveStop(); return; }
      if (!tok || !tok.token) throw new Error((tok && tok.error) || 'ما في توكن');
      var url = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.' + (tok.api || 'v1beta') + '.GenerativeService.BidiGenerateContentConstrained?access_token=' + encodeURIComponent(tok.token);
      var ws = new WebSocket(url); LIVE.ws = ws;
      ws.onopen = function () {
        ws.send(JSON.stringify({ setup: {
          model: LIVE_MODEL,
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } },
          systemInstruction: { parts: [{ text: liveSystem(list) }] },
          tools: liveTools(),
          inputAudioTranscription: {}, outputAudioTranscription: {}
        } }));
      };
      ws.onmessage = function (ev) {
        var p = ev.data;
        (typeof p === 'string' ? Promise.resolve(p) : (p.text ? p.text() : new Response(p).text())).then(function (txt) { liveMsg(JSON.parse(txt), list); });
      };
      ws.onerror = function () { liveStop('⚠️ انقطع الاتصال، اكبس كمان مرة'); };
      ws.onclose = function (e) { if (LIVE.on) liveStop(e && e.reason ? '⚠️ ' + e.reason.slice(0, 80) : '⚠️ انقطع الاتصال، اكبس كمان مرة'); };
    }).catch(function (e) {
      liveStop('⚠️ ' + (/Permission|NotAllowed/i.test(String(e && (e.name || e.message))) ? 'اسمح للمايك وجرّب كمان مرة' : 'ما زبط: ' + (e && e.message || e)));
    });
  }
  function liveMic() {
    var AC = window.AudioContext || window.webkitAudioContext;
    var ctx = new AC(); LIVE.ctxIn = ctx;
    var src = ctx.createMediaStreamSource(LIVE.stream);
    var proc = ctx.createScriptProcessor(4096, 1, 1); LIVE.proc = proc;
    var ratio = ctx.sampleRate / 16000;
    proc.onaudioprocess = function (e) {
      if (!LIVE.on || !LIVE.ws || LIVE.ws.readyState !== 1) return;
      var inp = e.inputBuffer.getChannelData(0), n = Math.floor(inp.length / ratio), out = new Int16Array(n);
      for (var i = 0; i < n; i++) { var s = inp[Math.floor(i * ratio)]; s = Math.max(-1, Math.min(1, s)); out[i] = s < 0 ? s * 0x8000 : s * 0x7FFF; }
      LIVE.ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64FromBuf(out.buffer), mimeType: 'audio/pcm;rate=16000' } } }));
    };
    src.connect(proc); proc.connect(ctx.destination);
  }
  function livePlay(b64) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!LIVE.ctxOut) LIVE.ctxOut = new AC({ sampleRate: 24000 });
    var ctx = LIVE.ctxOut;
    var bin = atob(b64), n = bin.length / 2, buf = ctx.createBuffer(1, n, 24000), ch = buf.getChannelData(0);
    for (var i = 0; i < n; i++) { var v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); if (v >= 0x8000) v -= 0x10000; ch[i] = v / 0x8000; }
    var s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination);
    var t = Math.max(ctx.currentTime + 0.03, LIVE.playAt); s.start(t); LIVE.playAt = t + buf.duration;
    LIVE.sources.push(s); s.onended = function () { LIVE.sources = LIVE.sources.filter(function (x) { return x !== s; }); };
  }
  function liveMsg(m, list) {
    if (m.setupComplete) { liveMic(); liveStatus('🟢 احكي معي هلأ... (اكبس لتسكير المحادثة)', true); return; }
    var sc = m.serverContent;
    if (sc) {
      if (sc.interrupted) { LIVE.sources.forEach(function (s) { try { s.stop(); } catch (e) {} }); LIVE.sources = []; LIVE.playAt = 0; }
      if (sc.inputTranscription && sc.inputTranscription.text) {
        if (!LIVE.meB) LIVE.meB = bubble('me', ''); LIVE.meB.textContent += sc.inputTranscription.text; LIVE.aiB = null;
      }
      if (sc.outputTranscription && sc.outputTranscription.text) {
        if (!LIVE.aiB) LIVE.aiB = bubble('ai', ''); LIVE.aiB.textContent += sc.outputTranscription.text; LIVE.meB = null;
      }
      var parts = sc.modelTurn && sc.modelTurn.parts || [];
      parts.forEach(function (p) { if (p.inlineData && p.inlineData.data) livePlay(p.inlineData.data); });
      if (sc.turnComplete) { LIVE.aiB = null; LIVE.meB = null; }
    }
    if (m.toolCall && m.toolCall.functionCalls) {
      var resp = m.toolCall.functionCalls.map(function (fc) { return { id: fc.id, name: fc.name, response: { result: liveTool(fc.name, fc.args || {}, list) } }; });
      try { LIVE.ws.send(JSON.stringify({ toolResponse: { functionResponses: resp } })); } catch (e) {}
    }
    if (m.goAway) liveStatus('⏳ الجلسة رح تخلص قريب، اكبس كمان مرة بعدها', true);
  }
  function liveTool(name, a, list) {
    if (name === 'show_product') { var p = findP(list, a.code); if (!p) return 'مش لاقي منتج ' + a.code; pending = null; showCard(p, {}); return p.code + ' | ' + p.stock + ' حبة | رفوف: ' + (shelves(p).join(' ') || 'ولا رف'); }
    if (name === 'show_shelf') { var s = String(a.shelf || '').toUpperCase().replace(/\s+/g, ''); var items = list.filter(function (x) { return shelves(x).indexOf(s) >= 0; }); showShelf(list, s, false); return items.length ? items.map(function (x) { return x.code + ' (' + x.stock + ')'; }).join('، ') : 'الرف فاضي'; }
    if (name === 'prepare_change') { runAction({ type: a.type, code: a.code, qty: a.qty, shelf: a.shelf, from_shelf: a.from_shelf }, list); return pending ? 'جاهز على الشاشة، اسأل الموظف إذا يحفظ' : 'ما لقيت المنتج'; }
    if (name === 'confirm_save') { if (!pending) return 'ما في إشي جاهز للحفظ'; doPending(); return 'عم بحفظ هلأ'; }
    if (name === 'cancel_change') { pending = null; out(''); return 'انلغى'; }
    return 'أداة مش معروفة';
  }
  // ---- جملة مكتوبة/محكية ----
  function sendText() {
    var t = String($('madaTxt').value || '').trim();
    if (!t) { $('madaTxt').focus(); return; }
    $('madaTxt').value = '';
    chatSend(t);
  }
  function sendAssist(extra) {
    busy(extra.audio ? 'عم بسمع وبفهم طلبك...' : 'عم بفهم طلبك...');
    var body = { action: 'assist_text' }, voice = !!extra.__voice;
    lastVoice = voice; if (!voice) retried = 0;
    for (var k in extra) if (k !== '__voice') body[k] = extra[k];
    products().catch(function () { return []; }).then(function (list) {
      body.names = namesOf(list);
      return gem(body).then(function (j) { return [j, list]; });
    }).then(function (r) {
      var j = r[0], list = r[1];
      var code = String(j.code || '').trim();
      if (j.op === 'shelf' && j.shelf && !code) { retried = 0; showShelf(list, String(j.shelf).toUpperCase().replace(/\s+/g, ''), true); return; }
      var heard = voice ? (j.heard ? '🎤 سمعت: «' + j.heard + '»' : (j.note ? '💬 ' + j.note : '')) : (j.note ? '💬 ' + j.note : '');
      if (!code) { askAgain((heard ? heard + ' — ' : '') + (j.heard === '' || /ما سمعت/.test(j.note || '') ? 'ما سمعتك منيح' : 'ما فهمت أي منتج بدك')); return; }
      retried = 0;
      var ctx = { op: j.op || 'find', qty: j.qty == null ? null : parseInt(j.qty, 10), cartons: j.cartons == null ? null : parseInt(j.cartons, 10), shelf: String(j.shelf || '').toUpperCase().replace(/\s+/g, ''), from: String(j.from_shelf || '').toUpperCase().replace(/\s+/g, ''), note: heard, speak: true };
      var ex = (j.match && byExact(list, j.match)) || byExact(list, code);
      if (ex) { showCard(ex, ctx); return; }
      var sc = candidates(list, { codes: [code], gold: /GOLD/i.test(code) });
      if (!sc.length) {
        var nm = norm(code), qt = nm.split(' ').filter(function (w) { return w.length >= 3 && !/^(MAD|ML|\d+)$/.test(w); });
        var best = 0, hits = [];
        list.forEach(function (p) {
          var n = norm(p.code); if (n.length < 3) return;
          var pt = n.split(' '), sc2 = 0;
          qt.forEach(function (w) { if (pt.indexOf(w) >= 0) sc2 += 2; else if (pt.some(function (x) { return x.length >= 4 && (x.indexOf(w) === 0 || w.indexOf(x) === 0); })) sc2 += 1; });
          if (n === nm) sc2 += 5;
          if (sc2 > best) { best = sc2; hits = [p]; } else if (sc2 === best && sc2 > 0) hits.push(p);
        });
        if (hits.length === 1) { showCard(hits[0], ctx); return; }
        if (hits.length) { choose(hits, ctx); return; }
        askAgain('ما لقيت منتج اسمه ' + code); return;
      }
      if (sc.length === 1 || sc[0].s - sc[1].s >= 6) showCard(sc[0].p, ctx); else choose(sc.map(function (o) { return o.p; }), ctx);
    }).catch(function (e) { err('ما زبط: ' + (e && e.message || e)); });
  }

  function choose(list, ctx) {
    var h = (ctx.note ? '<div class="mada-note">' + esc(ctx.note) + '</div>' : '') + '<p class="mada-intro" style="margin-top:10px">اختار المنتج الصح:</p>';
    h += list.slice(0, 6).map(function (p, i) {
      return '<button type="button" class="mada-pick" data-i="' + i + '"><img src="' + esc(p.image) + '" onerror="this.style.visibility=\'hidden\'"><span><b>' + esc(p.code) + '</b><br><small>' + esc(p.brand) + ' · ' + p.stock + ' حبة</small></span></button>';
    }).join('');
    out(h);
    say('في أكثر من منتج بهالاسم، اختار الصح من القائمة.');
    Array.prototype.forEach.call($('madaOut').querySelectorAll('.mada-pick'), function (b) {
      b.onclick = function () { showCard(list[+b.getAttribute('data-i')], ctx); };
    });
  }

  function showCard(p, ctx) {
    cur = { p: p, ctx: ctx || {} };
    if (ctx && ctx.carton != null && ctx.note) { hist.push({ role: 'user', text: '(صوّرت ملصق كرتونة) ' + ctx.note }); hist.push({ role: 'model', text: 'هاي كرتونة ' + p.code + '، موجود على ' + (shelves(p).join(' و ') || 'ولا رف') + '، وبالشيت ' + p.stock + ' حبة.' }); }
    var sh = shelves(p), c = cur.ctx, q = p.stock;
    var box = boxSize(p), cartonNote = '';
    if ((c.qty == null || isNaN(c.qty)) && c.cartons) {
      if (box) { c.qty = c.cartons * box; cartonNote = c.cartons + ' كرتونة = ' + c.qty + ' حبة'; }
      else cartonNote = 'ما بعرف كم حبة بكرتونة هالمنتج، اكتب الكمية بالحبة';
    }
    if (c.qty != null && !isNaN(c.qty)) q = c.op === 'add' ? p.stock + c.qty : c.qty;
    var isMove = c.op === 'move' && c.shelf && /^[A-Z]\d{1,2}$/.test(c.shelf);
    var newShelf = !isMove && c.shelf && /^[A-Z]\d{1,2}$/.test(c.shelf) && sh.indexOf(c.shelf) < 0 ? c.shelf : '';
    var moveFrom = isMove ? (c.from && sh.indexOf(c.from) >= 0 ? c.from : (sh.length === 1 ? sh[0] : '')) : '';
    if (isMove && c.from && sh.indexOf(c.from) < 0) cartonNote = (cartonNote ? cartonNote + ' — ' : '') + p.code + ' مش مسجّل على ' + c.from + (sh.length ? '، مسجّل على ' + sh.join(' و ') : '');
    var h = '<div class="mada-card">' +
      '<div class="mada-top"><img src="' + esc(p.image) + '" onerror="this.style.visibility=\'hidden\'"><div><b>' + esc(p.code) + '</b><small>' + esc(p.brand || p.name) + ' · بالشيت: ' + p.stock + ' حبة</small></div></div>' +
      '<div class="mada-chips">' + (sh.length ? sh.map(function (s) { return chip(s, true); }).join('') : '<small style="color:#fca5a5">ما إله رف مسجّل</small>') + '</div>' +
      (c.note ? '<div class="mada-note">' + esc(c.note) + '</div>' : '') +
      (cartonNote ? '<div class="mada-note">📦 ' + esc(cartonNote) + '</div>' : '') +
      (isMove ? '<div class="mada-acts"><button type="button" class="shelf" id="madaMove">↪️ نقل ' + (moveFrom ? 'من ' + esc(moveFrom) + ' ' : '') + 'لـ ' + esc(c.shelf) + '</button></div>' : '') +
      '<div class="mada-qty"><button type="button" id="madaPlus">+</button><input id="madaQ" type="number" inputmode="numeric" min="0" value="' + q + '"><button type="button" id="madaMinus">−</button></div>' +
      (c.carton ? '<div class="mada-acts"><button type="button" id="madaAddCarton">➕ زيد كرتونة (' + c.carton + ' حبة)</button></div>' : '') +
      '<div class="mada-acts"><button type="button" class="save" id="madaSave">💾 حفظ الكمية</button>' +
      (newShelf ? '<button type="button" class="shelf" id="madaShelf">📍 زيد الرف ' + esc(newShelf) + '</button>' : '') +
      (typeof window.openCount === 'function' ? '<button type="button" id="madaFull">✏️ الكرت الكامل</button>' : '') +
      '</div><div id="madaMsg"></div></div>';
    out(h);
    if (c.speak) {
      var where = sh.length ? (sh.length === 1 ? 'موجود على الرف ' + sh[0] : 'موجود على الرفوف ' + sh.join(' و ')) : 'ما إله رف مسجّل';
      var line = p.code + ' ' + where + '، وبالشيت ' + p.stock + ' حبة.';
      if (c.qty != null && !isNaN(c.qty)) line += ' حطّيتلك الكمية ' + q + '، اكبس حفظ عشان أثبّتها.';
      if (newShelf) line += ' والرف ' + newShelf + ' مش مسجّل إله، إذا بدك اكبس زيد الرف.';
      if (isMove) line += ' بدك أنقله ' + (moveFrom ? 'من ' + moveFrom + ' ' : '') + 'للرف ' + c.shelf + '؟ اكبس نقل.';
      if (cartonNote) line += ' ' + cartonNote + '.';
      if (c.carton) line += ' بالكرتونة ' + c.carton + ' حبة.';
      say(line);
    }
    $('madaPlus').onclick = function () { $('madaQ').value = (parseInt($('madaQ').value, 10) || 0) + 1; };
    $('madaMinus').onclick = function () { $('madaQ').value = Math.max(0, (parseInt($('madaQ').value, 10) || 0) - 1); };
    if ($('madaAddCarton')) $('madaAddCarton').onclick = function () { $('madaQ').value = (parseInt($('madaQ').value, 10) || 0) + c.carton; };
    $('madaSave').onclick = function () { saveQty(this); };
    if ($('madaShelf')) $('madaShelf').onclick = function () { addShelf(newShelf, this); };
    if ($('madaMove')) $('madaMove').onclick = function () { moveShelf(moveFrom, c.shelf, this); };
    if ($('madaFull')) $('madaFull').onclick = function () { closeA(); try { openCount(p); } catch (e) {} };
  }
  function boxSize(p) { var b = String(p.brand || '').trim().toUpperCase(); return (b === 'MEN' || b === 'WOMEN' || b === 'رجالي' || b === 'نسائي') ? 48 : 0; }
  function moveShelf(from, to, btn) {
    var list = shelves(cur.p).filter(function (s) { return s !== from; });
    if (list.indexOf(to) < 0) list.push(to);
    btn.disabled = true;
    api('updateProductShelf', [cur.p.code, list.join(' ')]).then(function (r) {
      cur.p.shelf = r && r.shelf != null ? String(r.shelf) : list.join(' ');
      refreshHost();
      var t = '✓ انتقل ' + cur.p.code + (from ? ' من ' + from : '') + ' لـ ' + to;
      showCard(cur.p, { note: t });
      if (lastVoice) say('تمام، نقلته للرف ' + to);
    }).catch(function (e) { btn.disabled = false; msg('ما انحفظ: ' + (e && e.message || e), false); });
  }
  function showShelf(list, shelf, voice) {
    var items = list.filter(function (p) { return shelves(p).indexOf(shelf) >= 0; });
    var h = '<div class="mada-note">📍 الرف ' + chip(shelf, true) + ' — ' + items.length + ' منتج</div>';
    h += items.slice(0, 40).map(function (p, i) {
      return '<button type="button" class="mada-pick" data-i="' + i + '"><img src="' + esc(p.image) + '" onerror="this.style.visibility=\'hidden\'"><span><b>' + esc(p.code) + '</b><br><small>' + esc(p.brand) + ' · ' + p.stock + ' حبة</small></span></button>';
    }).join('') || '<div class="mada-err">ما في منتجات مسجّلة على هالرف</div>';
    out(h);
    Array.prototype.forEach.call($('madaOut').querySelectorAll('.mada-pick'), function (b) {
      b.onclick = function () { showCard(items[+b.getAttribute('data-i')], {}); };
    });
    if (voice) say(items.length ? 'على الرف ' + shelf + ' في ' + items.length + ' منتجات: ' + items.slice(0, 6).map(function (p) { return p.code; }).join('، ') : 'ما في منتجات مسجّلة على الرف ' + shelf);
  }
  function msg(t, ok) { $('madaMsg').innerHTML = '<div class="' + (ok ? 'mada-ok' : 'mada-err') + '">' + esc(t) + '</div>'; }
  function refreshHost() { try { if (typeof window.renderProducts === 'function') window.renderProducts(); } catch (e) {} }
  function saveQty(btn) {
    var v = String($('madaQ').value).trim();
    if (!/^\d+$/.test(v)) { msg('اكتب كمية صحيحة', false); return; }
    btn.disabled = true;
    api('updateProductStock', [cur.p.code, parseInt(v, 10)]).then(function (r) {
      cur.p.stock = r && r.stock != null ? r.stock : parseInt(v, 10);
      btn.disabled = false; refreshHost();
      msg('✓ انحفظت الكمية: ' + cur.p.code + ' = ' + cur.p.stock, true);
      if (cur.ctx && cur.ctx.speak) say('تمام، انحفظت. ' + cur.p.code + ' صار ' + cur.p.stock + ' حبة.');
      if (navigator.vibrate) navigator.vibrate(60);
    }).catch(function (e) { btn.disabled = false; msg('ما انحفظ: ' + (e && e.message || e), false); });
  }
  function addShelf(s, btn) {
    var list = shelves(cur.p); if (list.indexOf(s) < 0) list.push(s);
    btn.disabled = true;
    api('updateProductShelf', [cur.p.code, list.join(' ')]).then(function (r) {
      cur.p.shelf = r && r.shelf != null ? String(r.shelf) : list.join(' ');
      refreshHost();
      showCard(cur.p, { note: '✓ انضاف الرف ' + s });
    }).catch(function (e) { btn.disabled = false; msg('ما انحفظ الرف: ' + (e && e.message || e), false); });
  }

  function boot() { build(); warm(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.madAssistantMount = build;
})();
