/* MAD franchise system - phone notifications. No fetch handler: this worker never touches page loading. */
var TXT={he:{PENDING_APPROVAL:'הזמנה חדשה ממתינה לאישורך',APPROVED:'הזכיין אישר את ההזמנה',REJECTED:'הזכיין דחה את ההזמנה',NEEDS_EDIT:'ההזמנה הוחזרה לעריכה',NEW_ORDER:'הזמנה חדשה התקבלה במחסן',PREPARING:'המחסן התחיל בהכנה',EDITED:'הסניף עדכן הזמנה',EDITED_AFTER_PRINT:'הסניף עדכן הזמנה שכבר הודפסה',CANCELLED:'הסניף ביטל הזמנה',CANCELLED_AFTER_PRINT:'הזמנה מודפסת בוטלה, יש להפסיק הכנה',READY:'ההזמנה מוכנה',_:'יש עדכון חדש',_test:'התראת בדיקה - ההתראות פועלות'},
ar:{PENDING_APPROVAL:'طلبية جديدة بانتظار اعتمادك',APPROVED:'اعتمد صاحب الامتياز الطلبية',REJECTED:'رفض صاحب الامتياز الطلبية',NEEDS_EDIT:'أُعيدت الطلبية للتعديل',NEW_ORDER:'وصلت طلبية جديدة إلى المخزن',PREPARING:'بدأ المخزن بتحضير الطلبية',EDITED:'عدّل الفرع طلبية',EDITED_AFTER_PRINT:'عدّل الفرع طلبية سبق أن طُبعت',CANCELLED:'ألغى الفرع طلبية',CANCELLED_AFTER_PRINT:'أُلغيت طلبية مطبوعة، يجب إيقاف التحضير',READY:'الطلبية جاهزة',_:'يوجد تحديث جديد',_test:'إشعار تجريبي - الإشعارات تعمل'}};
function cfg(){return new Promise(function(res){try{var r=indexedDB.open('madPush',1);r.onupgradeneeded=function(){r.result.createObjectStore('kv');};r.onsuccess=function(){try{var q=r.result.transaction('kv').objectStore('kv').get('cfg');q.onsuccess=function(){res(q.result||null);};q.onerror=function(){res(null);};}catch(e){res(null);}};r.onerror=function(){res(null);};}catch(e){res(null);}});}
self.addEventListener('install',function(){self.skipWaiting();});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());});
self.addEventListener('push',function(e){
  e.waitUntil(cfg().then(function(c){
    var show=function(title,body,tag){return self.registration.showNotification(title,{body:body||'',tag:tag,dir:'rtl',icon:'/storeg-test-icon-192.png',badge:'/storeg-test-icon-192.png',data:{page:(c&&c.page)||'/storeg-test.html'}});};
    if(!c)return show('MAD',TXT.he._,'mad');
    return fetch(c.api,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({__fr:1,action:'pushPull',subId:c.subId,key:c.key})}).then(function(r){return r.json();}).then(function(j){
      var d=(j&&j.ok&&j.data)||{},T=TXT[d.lang==='ar'?'ar':'he'],items=d.items||[];
      if(!items.length)return show('MAD',j&&j.ok?T._test:T._,'mad-test');
      return Promise.all(items.map(function(n){return show('MAD · '+(T[n.type]||T._),[n.branch,n.orderId].filter(Boolean).join(' · '),n.orderId+':'+n.type);}));
    }).catch(function(){return show('MAD',TXT.he._,'mad');});
  }));
});
self.addEventListener('notificationclick',function(e){
  e.notification.close();var page=(e.notification.data&&e.notification.data.page)||'/storeg-test.html';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(l){for(var i=0;i<l.length;i++){if(l[i].url.split('#')[0]===page&&'focus' in l[i])return l[i].focus();}return self.clients.openWindow(page);}));
});
