/* MAD — لوحة الإدارة: حسابات موظفي الأونلاين + بونص استرجاع الرواجع (بيشتغل جوّا courier-admin.html) */
(function () {
  'use strict';
  var M = window.MAD, $ = M.$, esc = M.esc;
  var LS = 'mad_courier_admin_v1';
  function tok() { var s = M.store.get(LS); return (s && s.token) || ''; }
  function api(op, data, t) { return M.api(Object.assign({ op: op, token: tok() }, data || {}), t || 60000); }
  function err(e) { M.toast((e && e.message) || String(e), 'err'); }
  function n2(v) { v = Number(v) || 0; return (Math.round(v * 100) / 100).toLocaleString('en-US'); }
  function sh(v) { return n2(v) + ' ₪'; }
  function when(v) { var d = new Date(v); return (!v || isNaN(d)) ? '' : d.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); }
  var ST_CLS = { EXPECTED: 'warn', PENDING: 'warn', DUE: 'ok', PAID: '', REVIEW: 'bad', INELIGIBLE: '', CANCELED: '' };
  var ST_AR = { EXPECTED: 'متوقع', PENDING: 'معلّق', DUE: 'مستحق', PAID: 'مدفوع', INELIGIBLE: 'غير مؤهل', CANCELED: 'ملغى', REVIEW: 'بحاجة لمراجعة' };
  var CLS_AR = { SELECTIVE: 'Selective', NICHE: 'Niche', NONE: 'مش مشمول', FREE: 'هدية/مجاني', UNKNOWN: 'تصنيف مش واضح' };
  var PERMS = { RETURNS: 'الرواجع (تواصل + إعادة إرسال)', HANDOFF: 'تسليم للمندوبين', PREP: 'التجهيز', ENTRY: 'إدخال الطلبيات' };
  var B = { period: 'month', user: '', status: '', carrier: '', cls: '', data: null };

  var css = document.createElement('style');
  css.textContent = '.bx-st{display:inline-block;border-radius:8px;padding:3px 9px;font-size:12px;font-weight:900;background:#eee;color:#555}' +
    '.bx-st.ok{background:#e7f6ee;color:#1f9d55}.bx-st.warn{background:#fdf3e1;color:#b7791f}.bx-st.bad{background:#fde8e8;color:#c53030}' +
    '.bx-money{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}' +
    '.bx-m{border-radius:14px;padding:10px;text-align:center;border:1.5px solid var(--line);background:#fff;cursor:pointer;font:inherit}' +
    '.bx-m span{display:block;font-size:12px;font-weight:800;color:var(--muted)}.bx-m b{font-family:Inter,sans-serif;font-size:21px}' +
    '.bx-m.ok b{color:#1f9d55}.bx-m.warn b{color:#b7791f}.bx-m.grey b{color:#6b6b6b}.bx-m.bad b{color:#c53030}' +
    '.bx-f{display:flex;flex-wrap:wrap;gap:6px;align-items:end;margin:8px 0}.bx-f select,.bx-f input{height:38px;font-size:14px}' +
    '.bx-it{font-size:12px;color:var(--muted);font-weight:700;line-height:1.6}.bx-row td{font-size:13px}' +
    '.bx-chk{display:flex;gap:6px;flex-wrap:wrap}.bx-chk label{display:flex;gap:6px;align-items:center;margin:0;border:1.5px solid var(--line);border-radius:10px;padding:6px 10px;color:var(--ink);font-size:13px;cursor:pointer}' +
    '.bx-chk input{height:auto}';
  document.head.appendChild(css);

  var modal = document.createElement('div'); modal.className = 'modal hide'; modal.innerHTML = '<div class="box" id="bxBox"></div>';
  document.body.appendChild(modal);
  function open(h) { $('bxBox').innerHTML = h; modal.classList.remove('hide'); window.scrollTo(0, 0); }
  function close() { modal.classList.add('hide'); $('bxBox').innerHTML = ''; }
  modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
  function head(t, s) { return '<div class="ctitle"><div><h2>' + t + '</h2>' + (s ? '<div class="sub">' + s + '</div>' : '') + '</div><button class="btn ghost sm" data-bx="close" type="button" style="width:auto">✕</button></div>'; }

  /* ---------- الأزرار بالهيدر ---------- */
  function addButtons() {
    var hb = $('hb'); if (!hb || $('bxUsersBtn')) return;
    var b1 = document.createElement('button'); b1.className = 'btn ghost'; b1.id = 'bxUsersBtn'; b1.type = 'button'; b1.textContent = '👥 حسابات الموظفين';
    var b2 = document.createElement('button'); b2.className = 'btn lav'; b2.id = 'bxBonusBtn'; b2.type = 'button'; b2.textContent = '🎯 بونص الرواجع';
    hb.insertBefore(b2, hb.firstChild); hb.insertBefore(b1, b2.nextSibling);
    b1.onclick = users; b2.onclick = bonus;
  }

  /* ---------- الحسابات ---------- */
  async function users() {
    open(head('👥 حسابات موظفي الأونلاين', 'كل موظف بحساب لحاله — كلمة السر ما بتنحفظ، والإيقاف ما بيمسح ولا سجل ولا مستحقات') + '<div class="sub">جاري التحميل…</div>');
    try {
      var r = await api('admin_users');
      var rows = r.users.map(function (u) {
        return '<tr><td><b>' + esc(u.user_id) + '</b></td><td>' + esc(u.name) + '<div class="bx-it">' + esc(u.username) + '</div></td>' +
          '<td>' + u.perms.map(function (p) { return '<span class="pill">' + esc(PERMS[p] || p) + '</span>'; }).join(' ') + '</td>' +
          '<td>' + (u.status === 'ACTIVE' ? '<span class="bx-st ok">فعّال</span>' : '<span class="bx-st bad">موقوف</span>') + (u.must_change ? '<div class="bx-it">لازم يغيّر كلمة السر</div>' : '') + '</td>' +
          '<td class="bx-it">' + esc(when(u.last_login_at) || '—') + '</td>' +
          '<td><button class="btn ghost sm" data-bx="uedit" data-id="' + esc(u.user_id) + '" type="button">تعديل</button> ' +
          '<button class="btn ghost sm" data-bx="ureset" data-id="' + esc(u.user_id) + '" type="button">كلمة سر جديدة</button> ' +
          '<button class="btn ghost sm" data-bx="uout" data-id="' + esc(u.user_id) + '" type="button">طلّع من كل الأجهزة</button> ' +
          '<button class="btn ghost sm" data-bx="ulog" data-id="' + esc(u.user_id) + '" type="button">السجل</button></td></tr>';
      }).join('');
      S_USERS = r.users;
      $('bxBox').innerHTML = head('👥 حسابات موظفي الأونلاين', 'كل موظف بحساب لحاله — كلمة السر ما بتنحفظ، والإيقاف ما بيمسح ولا سجل ولا مستحقات') +
        '<div class="acts" style="margin:0 0 10px"><button class="btn lav" data-bx="unew" type="button">➕ حساب جديد</button></div>' +
        '<div id="bxForm"></div><div id="bxOut"></div>' +
        (rows ? '<div class="scroll"><table><thead><tr><th>#</th><th>الموظف</th><th>الصلاحيات</th><th>الحالة</th><th>آخر دخول</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="sub" style="padding:14px">لسا ما في حسابات. لما تعمل أول حساب إله صلاحية الرواجع، تسجيل الرواجع بـorders.html بيصير بالحساب الشخصي بس (الاسم المكتوب ما بيكفي).</div>');
    } catch (e) { err(e); }
  }
  var S_USERS = [];
  function userForm(u) {
    u = u || { user_id: '', name: '', username: '', perms: ['RETURNS', 'HANDOFF'], status: 'ACTIVE', note: '' };
    $('bxForm').innerHTML = '<div class="card" style="margin-bottom:10px"><div class="frm">' +
      '<div><label>الاسم (بيظهر بالسجل)</label><input id="uName" value="' + esc(u.name) + '"></div>' +
      '<div><label>اسم المستخدم (إنجليزي صغير، ثابت)</label><input id="uUser" value="' + esc(u.username) + '"' + (u.user_id ? ' disabled' : '') + ' dir="ltr"></div>' +
      (u.user_id ? '<div><label>الحالة</label><select id="uStatus"><option value="ACTIVE"' + (u.status === 'ACTIVE' ? ' selected' : '') + '>فعّال</option><option value="SUSPENDED"' + (u.status !== 'ACTIVE' ? ' selected' : '') + '>موقوف</option></select></div>' : '') +
      '<div><label>ملاحظة</label><input id="uNote" value="' + esc(u.note || '') + '"></div></div>' +
      '<label>الصلاحيات</label><div class="bx-chk">' + Object.keys(PERMS).map(function (p) { return '<label><input type="checkbox" class="uPerm" value="' + p + '"' + (u.perms.indexOf(p) !== -1 ? ' checked' : '') + '>' + esc(PERMS[p]) + '</label>'; }).join('') + '</div>' +
      '<div class="acts"><button class="btn ok" data-bx="usave" data-id="' + esc(u.user_id) + '" type="button">حفظ</button><button class="btn ghost" data-bx="ucancel" type="button">إلغاء</button></div></div>';
  }
  function showPw(name, pw) {
    $('bxOut').innerHTML = '<div class="card" style="margin-bottom:10px;border-color:var(--lav)"><b>كلمة السر المؤقتة لـ' + esc(name) + ':</b><div class="pinshow" dir="ltr">' + esc(pw) + '</div>' +
      '<div class="sub">ابعتها للموظف — ما رح تظهر مرة ثانية. أول ما يدخل بيطلب منه يغيّرها.</div></div>';
  }
  async function userLog(id) {
    try {
      var r = await api('admin_user_log', { user_id: id });
      var A = { LOGIN: 'دخول', LOGIN_FAIL: 'محاولة فاشلة', LOGIN_BLOCKED: 'دخول وهو موقوف', LOGOUT: 'خروج', PW_CHANGED: 'غيّر كلمة السر', PW_RESET: 'الإدارة صفّرت كلمة السر', LOGOUT_ALL: 'طلّع من كل الأجهزة', CREATED: 'انعمل الحساب', UPDATED: 'تعديل', SUSPENDED: 'إيقاف', REACTIVATED: 'إعادة تفعيل' };
      $('bxOut').innerHTML = '<div class="card" style="margin-bottom:10px"><div class="ctitle"><h2 style="font-size:16px">سجل الدخول والأجهزة</h2></div><div class="scroll" style="max-height:40vh"><table><thead><tr><th>الوقت</th><th>العملية</th><th>الجهاز</th><th>مين</th><th>تفاصيل</th></tr></thead><tbody>' +
        r.log.map(function (l) { return '<tr><td>' + esc(when(l.at)) + '</td><td>' + esc(A[l.action] || l.action) + '</td><td class="bx-it">' + esc(String(l.ua || '').slice(0, 60)) + '</td><td>' + esc(l.by || '') + '</td><td class="bx-it">' + esc(l.detail || '') + '</td></tr>'; }).join('') +
        '</tbody></table></div></div>';
    } catch (e) { err(e); }
  }

  /* ---------- البونص ---------- */
  async function bonus() {
    open(head('🎯 بونص استرجاع الرواجع', 'بيصير مستحق بس بعد ما الطلبية تنسلّم وينحصّل ثمنها — كل شيكل إله سجل') + '<div class="sub">جاري التحميل…</div>');
    await loadBonus();
  }
  async function loadBonus() {
    try {
      var p = { period: B.period, user_id: B.user, status: B.status, carrier: B.carrier, cls: B.cls };
      if (B.period === 'custom') { p.from = $('bxFrom') && $('bxFrom').value; p.to = $('bxTo') && $('bxTo').value ? new Date(new Date($('bxTo').value).getTime() + 86399000).toISOString() : ''; }
      B.data = await api('admin_bonus', p, 90000);
      renderBonus();
    } catch (e) { err(e); }
  }
  function renderBonus() {
    var d = B.data, t = d.totals;
    var per = ['day', 'week', 'month', 'all', 'custom'].map(function (k) { return '<button class="tab' + (B.period === k ? ' on' : '') + '" data-bx="per" data-v="' + k + '" type="button">' + { day: 'اليوم', week: 'الأسبوع', month: 'الشهر', all: 'كل الوقت', custom: 'فترة…' }[k] + '</button>'; }).join('');
    var opt = function (v, l, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(l) + '</option>'; };
    var filters = '<div class="bx-f">' +
      (B.period === 'custom' ? '<div><label>من</label><input type="date" id="bxFrom"></div><div><label>لحد</label><input type="date" id="bxTo"></div>' : '') +
      '<div><label>الموظف</label><select id="bxU">' + opt('', 'الكل', B.user) + d.users.map(function (u) { return opt(u.user_id, u.name, B.user); }).join('') + '</select></div>' +
      '<div><label>الحالة</label><select id="bxS">' + opt('', 'الكل', B.status) + Object.keys(ST_AR).map(function (k) { return opt(k, ST_AR[k], B.status); }).join('') + '</select></div>' +
      '<div><label>التوصيل</label><select id="bxC">' + opt('', 'الكل', B.carrier) + opt('Lama', 'أبو عزات', B.carrier) + opt('Aiat', 'آيات', B.carrier) + opt('Milan', 'ميلانو', B.carrier) + '</select></div>' +
      '<div><label>نوع العطر</label><select id="bxK">' + opt('', 'الكل', B.cls) + opt('SELECTIVE', 'Selective', B.cls) + opt('NICHE', 'Niche', B.cls) + opt('UNKNOWN', 'تصنيف مش واضح', B.cls) + '</select></div>' +
      '<button class="btn sm" data-bx="filter" type="button">عرض</button></div>';
    var money = '<div class="bx-money">' +
      mTile('warn', 'متوقع (لسا ما انسلّم)', sh(t.expected), 'EXPECTED') + mTile('ok', 'مستحق مش مدفوع', sh(t.due), 'DUE') + mTile('grey', 'مدفوع', sh(t.paid), 'PAID') +
      mTile('bad', 'بحاجة لمراجعة', t.review + ' (' + sh(t.review_amount) + ')', 'REVIEW') + '</div>' +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">' +
      kpi('مبيعات مسترجعة', sh(t.recovered_sales), 'dark') + kpi('انسلّمت', t.delivered) + kpi('رجعت ثاني', t.returned_again) + kpi('نسبة النجاح', t.success_rate === null ? '—' : t.success_rate + '%', 'lav') +
      kpi('تواصلات', t.contacts) + kpi('كلفة الحوافز', t.cost_pct === null ? '—' : t.cost_pct + '%') + kpi('بدون موظف', t.unassigned) + '</div>';
    var rank = '<div class="card" style="margin:10px 0"><div class="ctitle"><h2 style="font-size:17px">🏆 الموظفين</h2><div class="acts" style="margin:0"><button class="btn ok sm" data-bx="paysel" type="button">💵 تأكيد دفع للمحددين</button></div></div>' +
      '<div class="scroll" style="max-height:45vh"><table><thead><tr><th></th><th>الموظف</th><th>تواصل</th><th>أقنع</th><th>بالتجهيز/مع المندوب</th><th>انسلّمت</th><th>رجعت ثاني</th><th>Selective</th><th>Niche</th><th>النجاح</th><th>مبيعات مسترجعة</th><th>متوقع</th><th>مستحق مش مدفوع</th><th>مدفوع</th><th>الكلفة</th></tr></thead><tbody>' +
      d.per.map(function (x, i) {
        var s = x.stats;
        return '<tr><td><input type="checkbox" class="bxPay" value="' + esc(x.user_id) + '"' + (s.due_unpaid > 0 ? '' : ' disabled') + ' style="height:auto"></td><td><b>' + (i + 1) + '.</b> ' + esc(x.name) + (x.status !== 'ACTIVE' ? ' <span class="bx-st bad">موقوف</span>' : '') + '</td>' +
          '<td>' + s.contacted + '</td><td>' + s.convinced + '</td><td>' + s.in_prep + ' / ' + s.with_courier + '</td><td>' + s.delivered + '</td><td>' + s.returned_again + '</td><td>' + s.selective + '</td><td>' + s.niche + '</td>' +
          '<td>' + (s.success_rate === null ? '—' : s.success_rate + '%') + '</td><td><b>' + sh(x.recovered_sales) + '</b></td><td class="warntxt">' + sh(s.expected) + '</td><td style="color:#1f9d55"><b>' + sh(s.due_unpaid) + '</b></td><td>' + sh(s.paid) + '</td><td>' + (x.cost_pct === null ? '—' : x.cost_pct + '%') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    var anom = d.anomalies.length ? '<div class="card" style="margin:10px 0;border-color:#f1c4c4"><div class="ctitle"><h2 style="font-size:16px">🔎 إشارات للمتابعة (مش اتهام)</h2></div>' +
      d.anomalies.map(function (a) { return '<div class="line"><span>' + esc(a.name || a.username || '') + '</span><span class="bx-it">' + esc(a.text) + '</span></div>'; }).join('') + '</div>' : '';
    var claims = '<div class="card" style="margin:10px 0"><div class="ctitle"><h2 style="font-size:17px">🧾 كل استحقاق بتفاصيله (' + d.claims.length + ')</h2></div><div class="scroll" style="max-height:60vh"><table><thead><tr><th>الطلبية</th><th>الموظف</th><th>إعادة الإرسال</th><th>التوصيل</th><th>المنتجات المؤهلة</th><th>المبلغ</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      d.claims.map(function (c) {
        var it = c.items.filter(function (i) { return i.cls === 'SELECTIVE' || i.cls === 'NICHE' || i.cls === 'UNKNOWN'; }).map(function (i) { return esc(i.name) + ' ×' + i.qty + ' (' + esc(CLS_AR[i.cls]) + (i.rate ? ' ' + i.rate + '₪' : '') + ')'; }).join('، ');
        var amt = c.status === 'DUE' || c.status === 'PAID' ? sh(c.due_amount) : sh(c.expected);
        return '<tr class="bx-row"><td><b>#' + esc(c.order_id) + '</b><div class="bx-it">محاولة ' + esc(c.attempt) + '</div></td><td>' + esc(c.user_name || '— بدون موظف') + '</td><td class="bx-it">' + esc(when(c.resend_at)) + '<br>' + esc(c.stage_ar || '') + '</td>' +
          '<td>' + esc(c.carrier_label || c.carrier) + '</td><td class="bx-it">' + (it || '—') + (c.flags.length ? '<div>' + c.flags.map(function (f) { return '<span class="pill warn">' + esc(f.ar) + '</span>'; }).join(' ') + '</div>' : '') + '</td>' +
          '<td><b>' + amt + '</b></td><td><span class="bx-st ' + (ST_CLS[c.status] || '') + '">' + esc(c.status_ar) + '</span><div class="bx-it">' + esc(c.reason || '') + '</div>' + (c.evidence ? '<div class="bx-it">📦 ' + esc(c.evidence) + '</div>' : '') + (c.pay_id ? '<div class="bx-it">' + esc(c.pay_id) + '</div>' : '') + '</td>' +
          '<td>' + (['REVIEW', 'PENDING', 'EXPECTED'].indexOf(c.status) !== -1 || c.admin_note.indexOf('PAID_PROBLEM') !== -1 ? '<button class="btn ghost sm" data-bx="decide" data-id="' + esc(c.claim_id) + '" type="button">قرار</button>' : '') +
          ' <button class="btn ghost sm" data-bx="ledger" data-id="' + esc(c.claim_id) + '" type="button">الحركات</button></td></tr>';
      }).join('') + '</tbody></table></div></div>';
    var rules = d.rules;
    var rulesCard = '<div class="card" style="margin:10px 0"><div class="ctitle"><h2 style="font-size:17px">⚙️ قواعد البونص — نسخة ' + rules.ver + '</h2><button class="btn ghost sm" data-bx="classify" type="button">تصنيف المنتجات</button></div>' +
      '<div class="frm"><div><label>Selective (₪ لكل عطر)</label><input id="rSel" type="number" min="0" step="0.5" value="' + esc(rules.rates.SELECTIVE) + '"></div>' +
      '<div><label>Niche (₪ لكل عطر)</label><input id="rNic" type="number" min="0" step="0.5" value="' + esc(rules.rates.NICHE) + '"></div>' +
      '<div><label>العطور جوّا الباقات</label><select id="rBun">' + opt('COUNT', 'بتنحسب حسب فئتها', rules.bundles) + opt('NONE', 'ما بتنحسب', rules.bundles) + '</select></div>' +
      '<div><label>ملاحظة التغيير</label><input id="rNote"></div></div>' +
      '<div class="sub" style="margin-top:6px">التغيير بينطبق على المحاولات الجديدة بس — المحاولات المفتوحة محفوظ سعرها. بلّش البونص من ' + esc(when(rules.start_at)) + ' (ولا شي بأثر رجعي).</div>' +
      '<div class="acts"><button class="btn lav" data-bx="rsave" type="button">حفظ نسخة جديدة</button></div>' +
      '<div class="bx-it" style="margin-top:8px">' + d.rules_history.map(function (h) { return 'نسخة ' + esc(h.ver) + ' · ' + esc(when(h.at)) + ' · ' + esc(h.by) + (h.note ? ' — ' + esc(h.note) : ''); }).join('<br>') + '</div></div>';
    var report = '<div class="card" style="margin:10px 0"><div class="ctitle"><h2 style="font-size:17px">📄 تقرير شهري (Excel + PDF)</h2></div><div class="bx-f"><div><label>الشهر</label><input type="month" id="bxMonth" value="' + new Date().toISOString().slice(0, 7) + '"></div><button class="btn sm" data-bx="report" type="button">اعمل التقرير</button></div><div id="bxRep"></div></div>';
    $('bxBox').innerHTML = head('🎯 بونص استرجاع الرواجع', 'بيصير مستحق بس بعد ما الطلبية تنسلّم وينحصّل ثمنها (من تطبيق المندوب أو سجل ميلانو) — كل شيكل إله سجل') +
      '<div class="tabs">' + per + '</div>' + filters + money + anom + rank + '<div id="bxPayBox"></div>' + claims + rulesCard + report + '<div id="bxSub"></div>';
  }
  function mTile(c, l, v, st) { return '<button class="bx-m ' + c + '" data-bx="st" data-v="' + st + '" type="button"><span>' + esc(l) + '</span><b>' + v + '</b></button>'; }
  function kpi(l, v, c) { return '<div class="kpi ' + (c || '') + '"><span>' + esc(l) + '</span><b>' + v + '</b></div>'; }

  async function payPreview() {
    var ids = Array.prototype.map.call(document.querySelectorAll('.bxPay:checked'), function (x) { return x.value; });
    if (!ids.length) { M.toast('حدد الموظفين اللي بدك تدفعلهم', 'warn'); return; }
    try {
      var r = await api('admin_bonus_pay', { user_ids: ids });
      if (!r.count) { $('bxPayBox').innerHTML = '<div class="card">ما في مبالغ مستحقة للمحددين.</div>'; return; }
      B.pay = { ids: ids, claims: r.users.reduce(function (a, u) { return a.concat(u.claims); }, []), total: r.total };
      $('bxPayBox').innerHTML = '<div class="card" style="margin:10px 0;border:2px solid #1f9d55"><div class="ctitle"><h2 style="font-size:17px">💵 مراجعة قبل تأكيد الدفع</h2></div>' +
        r.users.map(function (u) { return '<div class="line"><span>' + esc(u.name) + ' · ' + u.claims.length + ' طلبيات</span><b>' + sh(u.amount) + '</b></div>'; }).join('') +
        '<div class="line"><span>المجموع</span><b>' + sh(r.total) + '</b></div><label>ملاحظة (مثلاً: راتب كانون أول)</label><input id="bxPayNote" style="width:100%">' +
        '<div class="sub" style="margin-top:6px">كل استحقاق بيندفع مرة وحدة بس — لو انكبس مرتين ما بينحسب مرتين.</div>' +
        '<div class="acts"><button class="btn ok" data-bx="payok" type="button">أكّد إنو انصرف ' + sh(r.total) + '</button><button class="btn ghost" data-bx="paycancel" type="button">إلغاء</button></div></div>';
      $('bxPayBox').scrollIntoView({ behavior: 'smooth' });
    } catch (e) { err(e); }
  }
  function decideForm(id) {
    var c = B.data.claims.find(function (x) { return x.claim_id === id; }); if (!c) return;
    var paidProb = c.admin_note.indexOf('PAID_PROBLEM') !== -1;
    $('bxSub').innerHTML = '';
    var html = '<div class="card" style="margin:10px 0;border:2px solid var(--lav)"><div class="ctitle"><h2 style="font-size:17px">قرار على #' + esc(c.order_id) + ' (محاولة ' + esc(c.attempt) + ')</h2></div>' +
      '<div class="sub">' + esc(c.status_ar) + ' — ' + esc(c.reason || '') + '</div>' + (c.admin_note ? '<div class="bx-it">سجل القرارات: ' + esc(c.admin_note) + '</div>' : '') +
      '<div class="frm"><div><label>القرار</label><select id="dAct">' +
      (paidProb ? '<option value="PAID_FIX">تصحيح مالي بعد الدفع (بدون خصم تلقائي)</option>' :
        '<option value="APPROVE">موافقة ← مستحق</option><option value="ASSIGN">تحديد/نقل الموظف</option><option value="REJECT">رفض ← غير مؤهل</option>') + '</select></div>' +
      '<div><label>الموظف (للتحديد/النقل)</label><select id="dUser"><option value="">—</option>' + B.data.users.map(function (u) { return '<option value="' + esc(u.user_id) + '">' + esc(u.name) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>' + (paidProb ? 'مبلغ التصحيح (سالب أو 0)' : 'مبلغ (فاضي = حسب المنتجات)') + '</label><input id="dAmt" type="number" step="0.5"></div>' +
      '<div class="full"><label>السبب (إجباري — بينحفظ)</label><input id="dWhy" style="width:100%"></div></div>' +
      '<div class="acts"><button class="btn lav" data-bx="dgo" data-id="' + esc(c.claim_id) + '" type="button">نفّذ القرار</button></div></div>';
    $('bxSub').innerHTML = html; $('bxSub').scrollIntoView({ behavior: 'smooth' });
  }
  async function ledger(id) {
    try {
      var r = await api('admin_bonus_ledger', { claim_id: id });
      var T = { ACCRUE: 'استحقاق', REVERSAL: 'عكس', PAYMENT: 'دفع', TRANSFER: 'نقل', ADJUST: 'تصحيح' };
      $('bxSub').innerHTML = '<div class="card" style="margin:10px 0"><div class="ctitle"><h2 style="font-size:17px">حركات ' + esc(id) + ' — الرصيد ' + sh(r.balance) + '</h2></div><table><thead><tr><th>الوقت</th><th>النوع</th><th>الموظف</th><th>المبلغ</th><th>مين</th><th>السبب / الدليل</th></tr></thead><tbody>' +
        r.rows.map(function (e) { return '<tr><td>' + esc(when(e.at)) + '</td><td>' + esc(T[e.type] || e.type) + '</td><td>' + esc(e.user_name || '') + '</td><td><b>' + sh(e.amount) + '</b></td><td>' + esc(e.by || '') + '</td><td class="bx-it">' + esc(e.reason || '') + (e.evidence ? '<br>' + esc(e.evidence) : '') + (e.pay_id ? '<br>' + esc(e.pay_id) : '') + '</td></tr>'; }).join('') +
        '</tbody></table><div class="sub">الدفتر ما بينمسح منه إشي — أي تصحيح بيكون حركة جديدة.</div></div>';
      $('bxSub').scrollIntoView({ behavior: 'smooth' });
    } catch (e) { err(e); }
  }
  async function classify() {
    $('bxSub').innerHTML = '<div class="card">جاري فحص آخر 1500 طلبية…</div>';
    try {
      var r = await api('admin_bonus_classify', { limit: 1500 }, 120000);
      var sel = function (name, cur) { return '<select data-k="' + esc(name) + '" class="cSel">' + Object.keys(CLS_AR).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(CLS_AR[k]) + '</option>'; }).join('') + '</select>'; };
      var tags = Object.keys(r.rules.tag).map(function (k) { return '<tr><td><b>' + esc(k) + '</b></td><td>' + '<select data-t="' + esc(k) + '" class="tSel">' + Object.keys(CLS_AR).map(function (c) { return '<option value="' + c + '"' + (c === r.rules.tag[k] ? ' selected' : '') + '>' + esc(CLS_AR[c]) + '</option>'; }).join('') + '</select></td></tr>'; }).join('');
      $('bxSub').innerHTML = '<div class="card" style="margin:10px 0"><div class="ctitle"><h2 style="font-size:17px">🏷️ تصنيف المنتجات للبونص</h2></div>' +
        '<div class="sub">التصنيف من كتالوج المنتجات (sku + الفئة) — مش من اختيار الموظف. اللي «تصنيف مش واضح» ما بينحسب لحد ما تحدد.</div>' +
        '<h3 style="font-size:15px">فئات الكتالوج</h3><div class="scroll" style="max-height:30vh"><table><thead><tr><th>الفئة</th><th>بتنقرأ كـ</th><th>منتجات</th><th>البونص</th></tr></thead><tbody>' + r.categories.map(function (c) { return '<tr><td>' + esc(c.category) + '</td><td>' + esc(c.label || '') + '</td><td>' + c.count + '</td><td>' + (c.label && c.label.indexOf(' / ') === -1 ? '<select class="kSel" data-c="' + esc(c.label) + '">' + Object.keys(CLS_AR).map(function (k) { return '<option value="' + k + '"' + (k === c.cls ? ' selected' : '') + '>' + esc(CLS_AR[k]) + '</option>'; }).join('') + '</select>' : '<span class="bx-st bad">' + esc(CLS_AR[c.cls] || c.cls) + '</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<h3 style="font-size:15px">الخطوط (GOLD / أسود / أخضر / EXTRA / XM)</h3><table><tbody>' + tags + '</tbody></table>' +
        '<h3 style="font-size:15px">منتجات بآخر ' + r.scanned + ' طلبية بحاجة لقرار (مش واضحة / خطوط / باقات)</h3><div class="scroll" style="max-height:45vh"><table><thead><tr><th>المنتج</th><th>طلبيات</th><th>كمية</th><th>ليش</th><th>التصنيف</th><th>عدد العطور (للباقة بالاسم)</th></tr></thead><tbody>' +
        r.lines.map(function (l) { return '<tr><td><b>' + esc(l.name) + '</b>' + (l.bundle ? ' <span class="pill">داخل باقة</span>' : '') + '<div class="bx-it">مثال #' + esc(l.sample) + '</div></td><td>' + l.orders + '</td><td>' + l.qty + '</td><td class="bx-it">' + esc(l.why) + '</td><td>' + sel(l.key, l.cls) + '</td><td><input type="number" min="0" max="20" class="cQty" data-k="' + esc(l.key) + '" style="width:70px" placeholder="—"></td></tr>'; }).join('') +
        '</tbody></table></div><label>ملاحظة التغيير</label><input id="cNote" style="width:100%"><div class="acts"><button class="btn lav" data-bx="csave" type="button">حفظ التصنيفات (نسخة قواعد جديدة)</button></div></div>';
      B.classInit = {}; document.querySelectorAll('.cSel').forEach(function (s) { B.classInit[s.getAttribute('data-k')] = s.value; });
    } catch (e) { err(e); }
  }

  document.addEventListener('click', async function (e) {
    var t = e.target.closest('[data-bx]'); if (!t) return;
    var a = t.getAttribute('data-bx'), id = t.getAttribute('data-id');
    if (a === 'close') return close();
    if (a === 'unew') return userForm();
    if (a === 'ucancel') { $('bxForm').innerHTML = ''; return; }
    if (a === 'uedit') return userForm(S_USERS.find(function (u) { return u.user_id === id; }));
    if (a === 'ulog') return userLog(id);
    if (a === 'usave') {
      var u = { user_id: id || '', name: $('uName').value.trim(), username: ($('uUser').value || '').trim().toLowerCase(), note: $('uNote').value,
        perms: Array.prototype.filter.call(document.querySelectorAll('.uPerm'), function (x) { return x.checked; }).map(function (x) { return x.value; }) };
      if ($('uStatus')) u.status = $('uStatus').value;
      if (u.status === 'SUSPENDED' && !confirm('توقف الحساب؟ الدخول بيتسكّر فوراً، والسجل والمستحقات بيضلوا.')) return;
      t.disabled = true;
      try { var r = await api('admin_user_save', { user: u }); M.toast('انحفظ', 'ok'); await users(); if (r.temp_password) showPw(r.user.name, r.temp_password); }
      catch (er) { err(er); t.disabled = false; }
      return;
    }
    if (a === 'ureset') {
      if (!confirm('كلمة سر جديدة؟ القديمة بتوقف وكل أجهزته بتطلع.')) return;
      try { var rr = await api('admin_user_reset_pw', { user_id: id }); showPw(rr.user.name, rr.temp_password); } catch (er) { err(er); }
      return;
    }
    if (a === 'uout') { if (!confirm('تطلّعه من كل الأجهزة؟')) return; try { await api('admin_user_logout_all', { user_id: id }); M.toast('طلع من كل الأجهزة', 'ok'); } catch (er) { err(er); } return; }
    if (a === 'per') { B.period = t.getAttribute('data-v'); if (B.period === 'custom') { renderBonus(); return; } return loadBonus(); }
    if (a === 'filter') { B.user = $('bxU').value; B.status = $('bxS').value; B.carrier = $('bxC').value; B.cls = $('bxK').value; return loadBonus(); }
    if (a === 'st') { B.status = B.status === t.getAttribute('data-v') ? '' : t.getAttribute('data-v'); return loadBonus(); }
    if (a === 'paysel') return payPreview();
    if (a === 'paycancel') { $('bxPayBox').innerHTML = ''; return; }
    if (a === 'payok') {
      if (!confirm('تأكيد إنو انصرف ' + sh(B.pay.total) + '؟')) return;
      t.disabled = true;
      try { var p = await api('admin_bonus_pay', { user_ids: B.pay.ids, confirm: true, claim_ids: B.pay.claims, note: $('bxPayNote').value }); M.toast('✓ انسجّل الدفع ' + sh(p.paid) + ' (' + p.count + ' استحقاق) — ' + p.pay_id, 'ok'); $('bxPayBox').innerHTML = ''; await loadBonus(); }
      catch (er) { err(er); t.disabled = false; }
      return;
    }
    if (a === 'decide') return decideForm(id);
    if (a === 'dgo') {
      var why = $('dWhy').value.trim(); if (!why) { M.toast('اكتب السبب', 'warn'); return; }
      t.disabled = true;
      try { await api('admin_bonus_decide', { claim_id: id, decision: $('dAct').value, user_id: $('dUser').value, amount: $('dAmt').value, reason: why }); M.toast('انحفظ القرار', 'ok'); $('bxSub').innerHTML = ''; await loadBonus(); }
      catch (er) { err(er); t.disabled = false; }
      return;
    }
    if (a === 'ledger') return ledger(id);
    if (a === 'classify') return classify();
    if (a === 'csave') {
      var sku = {}, tag = {};
      document.querySelectorAll('.cSel').forEach(function (s) { var k = s.getAttribute('data-k'); var q = document.querySelector('.cQty[data-k="' + CSS.escape(k) + '"]'); var qv = q && Number(q.value); if (s.value !== B.classInit[k] || qv) sku[k] = s.value + (qv ? ':' + qv : ''); });
      document.querySelectorAll('.tSel').forEach(function (s) { tag[s.getAttribute('data-t')] = s.value; });
      var cat = {}; document.querySelectorAll('.kSel').forEach(function (s) { cat[s.getAttribute('data-c')] = s.value; });
      try { await api('admin_bonus_rules', { rules: { sku: sku, tag: tag, cat: cat, note: $('cNote').value || 'تصنيف منتجات' } }); M.toast('انحفظت نسخة قواعد جديدة', 'ok'); await loadBonus(); }
      catch (er) { err(er); }
      return;
    }
    if (a === 'rsave') {
      if (!confirm('نسخة قواعد جديدة؟ بتنطبق على المحاولات الجديدة بس.')) return;
      try { await api('admin_bonus_rules', { rules: { rates: { SELECTIVE: $('rSel').value, NICHE: $('rNic').value }, bundles: $('rBun').value, note: $('rNote').value } }); M.toast('انحفظ', 'ok'); await loadBonus(); }
      catch (er) { err(er); }
      return;
    }
    if (a === 'report') {
      $('bxRep').innerHTML = '<div class="sub">جاري تجهيز التقرير…</div>';
      try { var rp = await api('admin_bonus_report', { month: $('bxMonth').value }, 120000); $('bxRep').innerHTML = '<div class="acts"><a class="btn ok sm" href="' + esc(rp.xlsx) + '" target="_blank" rel="noopener">⬇️ Excel</a><a class="btn sm" href="' + esc(rp.pdf) + '" target="_blank" rel="noopener">⬇️ PDF</a><a class="btn ghost sm" href="' + esc(rp.url) + '" target="_blank" rel="noopener">فتح بالجدول</a></div>'; }
      catch (er) { err(er); $('bxRep').innerHTML = ''; }
    }
  });

  var iv = setInterval(function () { if ($('hb') && !$('hb').classList.contains('hide')) { addButtons(); clearInterval(iv); } }, 500);
})();
