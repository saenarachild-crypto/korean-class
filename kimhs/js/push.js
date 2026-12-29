/* 김현석 국어 · 푸시 알림 (Firebase 클라우드 메시징, 웹 푸시)
   - 학생: 「알림 받기」를 누르면 이 기기의 알림 주소(토큰)를 pushTokens에 저장한다.
   - 선생님: 알림 설정(settings/push)과 보낼 알림(pushes)을 쓴다. 실제 발송은 서버 함수(functions/index.js)가 한다.
   - 아이폰은 홈 화면에 추가한 앱 + iOS 16.4 이상에서만 된다.
   ES5만 사용. store.js가 Firebase를 먼저 띄운 뒤에 쓴다. */
(function () {
  "use strict";
  var KHS = window.KHS = window.KHS || {};
  var S = KHS.store, U = KHS.u;
  var V = "10.12.5", BASE = "https://www.gstatic.com/firebasejs/" + V + "/";
  var P = {};
  var settings = null, swReg = null, msgReady = null;

  function db() { return firebase.firestore(); }
  function nowIso() { return new Date().toISOString(); }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("알림 기능을 불러오지 못했어요")); };
      document.head.appendChild(s);
    });
  }
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* 무시 */ } }

  /* ---------- 이 기기가 알림을 받을 수 있나 ---------- */
  P.live = function () { return S.mode === "firebase"; };
  P.basicSupport = function () { return "Notification" in window && "serviceWorker" in navigator && "PushManager" in window; };
  // 아이폰·아이패드인데 홈 화면 앱이 아니면 '홈 화면에 추가'부터
  P.needsHomeScreen = function () { return U.ios() && !U.standalone(); };
  P.permission = function () { return "Notification" in window ? Notification.permission : "unsupported"; };

  /* ---------- 설정: settings/push ---------- */
  // { vapidKey, classIds: [알림을 켠 반], auto: { lecture, due, mock }, dueHour }
  P.DEFAULTS = { vapidKey: "", classIds: [], auto: { lecture: true, due: true, mock: true }, dueHour: 21 };
  P.loadSettings = function () {
    if (!P.live()) { settings = JSON.parse(lsGet("khs-demo-push") || "null") || JSON.parse(JSON.stringify(P.DEFAULTS)); return Promise.resolve(settings); }
    return db().collection("settings").doc("push").get().then(function (d) {
      var o = d.exists ? d.data() : {};
      settings = { vapidKey: o.vapidKey || "", classIds: o.classIds || [], auto: o.auto || P.DEFAULTS.auto, dueHour: o.dueHour == null ? 21 : o.dueHour };
      return settings;
    }, function () { settings = JSON.parse(JSON.stringify(P.DEFAULTS)); return settings; });
  };
  P.saveSettings = function (o) {
    settings = o;
    if (!P.live()) { lsSet("khs-demo-push", JSON.stringify(o)); return Promise.resolve(o); }
    return db().collection("settings").doc("push").set(o).then(function () { return o; });
  };
  P.settings = function () { return settings; };
  // 서버 함수가 돌 때마다 남기는 기록(마지막으로 돈 시각)
  P.serverStatus = function () {
    if (!P.live()) return Promise.resolve(null);
    return db().collection("settings").doc("pushServer").get().then(function (d) { return d.exists ? d.data() : null; }, function () { return null; });
  };
  // 내 반 중에 알림을 켠 반이 있나
  P.enabledFor = function (classIds) {
    if (!settings || !settings.vapidKey) return false;
    return (classIds || []).some(function (c) { return settings.classIds.indexOf(c) >= 0; });
  };

  /* ---------- 이 기기 등록 ---------- */
  function ready() {
    if (msgReady) return msgReady;
    msgReady = (firebase.messaging ? Promise.resolve() : loadScript(BASE + "firebase-messaging-compat.js")).then(function () {
      return navigator.serviceWorker.register("firebase-messaging-sw.js?v=" + V);
    }).then(function (reg) {
      swReg = reg;
      // 앱을 보고 있을 때 온 알림은 화면 아래 짧은 안내로
      firebase.messaging().onMessage(function (m) {
        var n = m.notification || {}, d = m.data || {};
        U.toast((n.title || "김현석 국어") + (n.body ? " · " + n.body : ""));
        if (P.onForeground) P.onForeground(n, d);
      });
      return reg;
    });
    msgReady.catch(function () { msgReady = null; });
    return msgReady;
  }
  function saveToken(me, token) {
    var key = "khs-push-tok-" + me.uid, prev = lsGet(key), last = +lsGet(key + "-at") || 0;
    // 같은 토큰이면 일주일에 한 번만 다시 적는다
    if (prev === token && Date.now() - last < 7 * 86400000) return Promise.resolve(token);
    var doc = { uid: me.uid, role: me.role || "student", token: token, ua: (navigator.userAgent || "").slice(0, 160),
      ios: !!U.ios(), standalone: !!U.standalone(), at: nowIso() };
    var ops = [db().collection("pushTokens").doc(token).set(doc)];
    if (prev && prev !== token) ops.push(db().collection("pushTokens").doc(prev).delete().catch(function () { /* 이미 없음 */ }));
    return Promise.all(ops).then(function () { lsSet(key, token); lsSet(key + "-at", String(Date.now())); return token; });
  }
  P.isOn = function (me) { return P.permission() === "granted" && !!lsGet("khs-push-tok-" + me.uid); };
  // 버튼을 눌렀을 때만 부른다(아이폰은 누른 순간에만 허락 창이 뜬다)
  P.enable = function (me) {
    if (!P.live()) return Promise.reject(new Error("데모에서는 알림을 시험할 수 없어요"));
    if (P.needsHomeScreen()) return Promise.reject(new Error("아이폰은 홈 화면에 추가한 앱에서 알림을 켤 수 있어요"));
    if (!P.basicSupport()) return Promise.reject(new Error("이 브라우저는 알림을 받을 수 없어요. 크롬이나 홈 화면 앱으로 열어 주세요"));
    if (!settings || !settings.vapidKey) return Promise.reject(new Error("선생님이 아직 알림을 준비하지 않았어요"));
    return Promise.resolve(Notification.requestPermission()).then(function (perm) {
      if (perm !== "granted") throw new Error(perm === "denied" ? "알림이 막혀 있어요. 휴대폰 설정에서 이 앱의 알림을 허용해 주세요" : "알림을 허용하지 않았어요");
      return ready();
    }).then(function (reg) {
      return firebase.messaging().getToken({ vapidKey: settings.vapidKey, serviceWorkerRegistration: reg });
    }).then(function (tok) {
      if (!tok) throw new Error("알림 주소를 받지 못했어요. 잠시 뒤 다시 눌러 주세요");
      lsSet("khs-push-off-" + me.uid, "");
      return saveToken(me, tok);
    });
  };
  // 앱을 열 때마다: 이미 켠 기기면 토큰이 바뀌었는지 조용히 확인
  P.refresh = function (me) {
    if (!P.live() || !P.basicSupport() || P.permission() !== "granted" || !settings || !settings.vapidKey) return Promise.resolve(null);
    if (lsGet("khs-push-off-" + me.uid)) return Promise.resolve(null);
    return ready().then(function (reg) { return firebase.messaging().getToken({ vapidKey: settings.vapidKey, serviceWorkerRegistration: reg }); })
      .then(function (tok) { return tok ? saveToken(me, tok) : null; }).catch(function () { return null; });
  };
  P.disable = function (me) {
    var key = "khs-push-tok-" + me.uid, tok = lsGet(key);
    lsSet("khs-push-off-" + me.uid, "1"); lsSet(key, ""); lsSet(key + "-at", "");
    if (!P.live()) return Promise.resolve();
    var del = tok ? db().collection("pushTokens").doc(tok).delete().catch(function () { /* 무시 */ }) : Promise.resolve();
    return del.then(function () { return ready(); }).then(function () { return firebase.messaging().deleteToken(); }).catch(function () { /* 무시 */ });
  };

  /* ---------- 선생님: 보내기·기록 ---------- */
  // pushes 문서를 만들면 서버 함수가 받아서 보낸다. test면 선생님 본인 기기로만
  P.send = function (o) {
    o.at = nowIso(); o.status = "queued";
    if (!P.live()) { var l = JSON.parse(lsGet("khs-demo-pushes") || "[]"); o.id = "p" + Date.now(); o.status = "demo"; l.unshift(o); lsSet("khs-demo-pushes", JSON.stringify(l.slice(0, 30))); return Promise.resolve(o); }
    var ref = db().collection("pushes").doc(); o.id = ref.id;
    return ref.set(o).then(function () { return o; });
  };
  P.listPushes = function () {
    if (!P.live()) return Promise.resolve(JSON.parse(lsGet("khs-demo-pushes") || "[]"));
    return db().collection("pushes").orderBy("at", "desc").limit(30).get().then(function (snap) { var out = []; snap.forEach(function (d) { var x = d.data(); x.id = d.id; out.push(x); }); return out; });
  };
  P.watchPush = function (id, cb) {
    if (!P.live()) return function () {};
    return db().collection("pushes").doc(id).onSnapshot(function (d) { if (d.exists) { var x = d.data(); x.id = d.id; cb(x); } }, function () { /* 무시 */ });
  };
  P.listTokens = function () {
    if (!P.live()) return Promise.resolve([]);
    return db().collection("pushTokens").get().then(function (snap) { var out = []; snap.forEach(function (d) { out.push(d.data()); }); return out; });
  };

  KHS.push = P;
})();
