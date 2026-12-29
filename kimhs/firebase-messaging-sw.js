/* 김현석 국어 · 알림 서비스 워커
   앱이 꺼져 있거나 화면이 잠겨 있을 때 온 알림을 띄우고, 누르면 그 화면(app.html?l=… 등)을 연다.
   알림을 띄우는 일은 Firebase가 맡고(notification 메시지), 여기서는 누른 뒤 열 곳만 챙긴다. */
self.window = self; // config.js가 window.KHS_CONFIG에 설정을 넣으므로
importScripts("js/config.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.5/firebase-messaging-compat.js");

firebase.initializeApp(self.KHS_CONFIG.firebase);
firebase.messaging();

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

// 링크가 없는 알림을 눌렀을 때: 열려 있는 앱 창이 있으면 그 창으로, 없으면 학생 화면을 연다
self.addEventListener("notificationclick", function (e) {
  var data = (e.notification && e.notification.data) || {};
  var fcm = data.FCM_MSG || {};
  var url = (fcm.data && fcm.data.url) || data.url || "app.html";
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    var target = new URL(url, self.registration.scope).href;
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf("/kimhs/") >= 0 && "focus" in list[i]) { if ("navigate" in list[i]) list[i].navigate(target); return list[i].focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
