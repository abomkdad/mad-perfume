/* MAD — Service Worker لإشعارات تطبيق المندوب ولوحة الإدارة.
 * الإشعار بيوصل بدون محتوى، والـ SW بيسأل النظام عن النص (عدد الطلبيات واسم الفرع). */
var API_URL = 'https://script.google.com/macros/s/AKfycbzy-fmEXBzIzAslvyvJdbSpdfxVeM2f_ZEI2YoV-I1pEs1XE6GJTwPmgW4uH4XinDMl7Q/exec';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

function idbGet(key) {
  return new Promise(function (resolve) {
    try {
      var req = indexedDB.open('mad-courier', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
      req.onsuccess = function () {
        try {
          var tx = req.result.transaction('kv', 'readonly');
          var g = tx.objectStore('kv').get(key);
          g.onsuccess = function () { resolve(g.result || null); };
          g.onerror = function () { resolve(null); };
        } catch (err) { resolve(null); }
      };
      req.onerror = function () { resolve(null); };
    } catch (err) { resolve(null); }
  });
}

function fetchNotice(auth) {
  if (!auth || !auth.token) return Promise.resolve(null);
  var body = auth.role === 'admin'
    ? { action: 'courier', op: 'admin_notice', token: auth.token }
    : { action: 'courier', op: 'notice', carrier: auth.carrier, token: auth.token };
  return fetch(API_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
    .then(function (r) { return r.json(); })
    .then(function (j) { return j && j.ok ? j.data : null; })
    .catch(function () { return null; });
}

self.addEventListener('push', function (event) {
  event.waitUntil((async function () {
    var data = null;
    try { data = event.data ? event.data.json() : null; } catch (e) { data = null; }
    var scope = self.registration.scope || '';
    var isAdmin = /courier-admin/.test(scope);
    if (!data) {
      var auth = await idbGet(isAdmin ? 'admin' : 'courier');
      var timeout = new Promise(function (res) { setTimeout(function () { res(null); }, 8000); });
      data = await Promise.race([fetchNotice(auth), timeout]);
    }
    data = data || (isAdmin
      ? { title: 'MAD — تنبيه المندوبين', body: 'في تنبيه جديد بلوحة المندوبين', url: '/courier-admin.html' }
      : { title: 'MAD — طلبيات جديدة', body: 'في طلبيات إلك بالفرع — افتح التطبيق', url: '/courier.html' });
    await self.registration.showNotification(data.title, {
      body: data.body, icon: '/assets/courier-192.png', badge: '/assets/courier-192.png',
      tag: isAdmin ? 'mad-admin' : 'mad-courier', renotify: true, dir: 'rtl', lang: 'ar',
      vibrate: [200, 100, 200], data: { url: data.url || (isAdmin ? '/courier-admin.html' : '/courier.html') }
    });
  })());
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || '/courier.html';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(url) !== -1 && 'focus' in list[i]) { list[i].postMessage({ type: 'refresh' }); return list[i].focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
