/* 학생 화면 */
(function () {
  var S = KHS.store, U = KHS.u, $ = U.$, esc = U.esc;
  var me = null, classes = [], assignments = [], upcoming = [], subs = {}, tab = "todo";
  var lectures = [], materials = [], views = {}, myQs = [], faq = [], msgs = [], thread = null, notices = [], nsAuto = false;
  var allLecs = []; // 아직 안 열린 강의까지(도우미가 마감을 계산할 때만 쓴다)
  var lives = [], liveSubs = {}; // 현장 강의(오늘 수업)는 과제와 섞이지 않게 따로 둔다
  var root = $("#root");
  if (S.mode === "firebase") U.escapeInApp();

  function classNames(ids) {
    return (ids || []).map(function (id) { for (var i = 0; i < classes.length; i++) if (classes[i].id === id) return classes[i].name; return id; }).join(", ");
  }

  /* ---------- 로고 = 홈페이지로 가는 버튼 ---------- */
  function homeLogo(big) {
    return '<a class="lg-home' + (big ? ' big' : '') + '" href="index.html" aria-label="1교시 김현석 국어, 홈페이지로 가기"><img src="img/logo.webp" srcset="img/logo.webp 480w, img/logo@2x.webp 960w" sizes="' + (big ? 250 : 146) + 'px" alt="" width="480" height="153"></a>';
  }
  U.homeLogo = homeLogo; // 내 정보 적기 화면(signup.js)도 쓴다
  // 아직 어디에도 저장되지 않은 답이나 글이 있는가. 스스로 저장되는 칸(약술 답, 셀프해설지, 논술 답안, 내 정보)은 뺀다
  function unsaved() {
    if (!me) return false;
    if (cur && cur.type === "omr" && document.querySelector("#omr button:not([disabled])")) {
      var at = (subs[cur.id] || {}).attempts || [], last = at[at.length - 1] || {}, n = U.itemsOf(cur, optPick).length;
      for (var i = 0; i < n; i++) if ((answers[i] || 0) !== ((last.answers || [])[i] || 0) || (confs[i] || "") !== ((last.conf || [])[i] || "")) return true;
    }
    return U.$$("#root textarea, #root input").some(function (t) {
      if (t.disabled || t.type === "hidden" || t.closest("#self, #su-form, .yin, .es-area")) return false;
      if (t.type === "radio" || t.type === "checkbox") return t.checked && !t.defaultChecked;
      return !!t.value.trim() && t.value !== t.defaultValue;
    });
  }
  var leaveOk = 0;
  root.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a.lg-home"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (Date.now() > leaveOk && unsaved()) {
      e.preventDefault(); leaveOk = Date.now() + 5000;
      U.toast("아직 보내지 않은 답이나 글이 있어요. 지우고 홈페이지로 가려면 로고를 한 번 더 눌러 주세요");
    } else if (document.querySelector("#root .es-area")) { // 논술 답안은 쓰고 0.5초 뒤에 이 기기에 저장되므로 잠깐 기다렸다 나간다
      e.preventDefault(); setTimeout(function () { location.href = a.href; }, 600);
    }
  });

  /* ---------- 로그인 ---------- */
  // 초대 링크로 온 학생: '구글로 시작하기' 한 번에 동의까지 받고, 구글 이름이 한글 실명이면 이름 화면 없이 바로 들어간다
  function renderLogin() {
    var invited = !!savedCode();
    var h = '<div class="login">' + homeLogo("big") + U.compo() + (invited ? '<h1>초대받았어요</h1>' : '') + '<p class="lead">' + (invited ? (KHS.signup.on() ? '구글로 로그인하고 내 정보를 적으면 시작해요.' : '버튼 하나면 바로 수업에 들어가요.') : '과제 · 강의 · 질문') + '</p>';
    var gbtn = '<button class="btn primary" style="width:100%;min-height:56px;font-size:18px" id="g">구글로 시작하기</button>';
    if (invited) {
      h += U.inAppNotice() + '<div class="card" style="margin-top:16px">' + gbtn +
        (KHS.signup.on() ? '<ol class="steps-mini"><li class="on">구글 계정</li><li>내 정보 적기</li><li>오늘 할 일</li></ol><p class="small muted" style="margin-top:14px">로그인하면 구글 이름과 이메일을 받아요. 다른 정보는 다음 화면에서 안내를 읽고 동의한 뒤에 모아요.</p>'
          : '<ol class="steps-mini"><li class="on">구글 계정 고르기</li><li>바로 오늘 할 일</li></ol>' + consentNote()) + '</div>';
    } else if (S.mode === "firebase") {
      h += U.inAppNotice() + '<div class="card" style="margin-top:16px">' + gbtn +
        '<p class="small muted" style="margin-top:10px">이미 가입했다면 이 버튼만 누르면 돼요. 처음이라면 선생님이 카톡으로 보낸 초대 링크를 눌러 주세요.</p></div>';
    } else {
      h += '<div class="card demo-box"><p class="small muted">데모 · 예시 데이터로 둘러봐요</p><div id="demo-list" style="margin-top:14px"></div>' +
        '<div class="demo-links"><button type="button" class="alink" id="demo-new">새 학생으로 가입해 보기</button><a class="alink" href="teacher.html">선생님 화면 보기</a></div></div>';
    }
    h += '<p class="small muted" style="text-align:center;margin-top:14px"><a href="help.html">처음 쓰는 법</a> · <a href="privacy.html">개인정보 처리방침</a> · <a href="index.html">소개 페이지</a></p></div>';
    root.innerHTML = h;
    if ($("#g")) $("#g").onclick = function () {
      if (invited && !KHS.signup.on()) markConsent();
      if (S.mode !== "firebase") return S.demoNewStudent("김새봄"); // 데모: 구글 이름이 '김새봄'인 새 학생으로
      S.signIn().catch(function (e) { U.toast(e.message); });
    };
    if (S.mode !== "firebase" && !invited) {
      S.listUsers().then(function (users) {
        var first = users.filter(function (u) { return u.role !== "teacher" && u.status === "active"; })[0];
        $("#demo-list").innerHTML = (first ? '<button class="btn primary" style="width:100%;min-height:48px;font-size:17px" data-uid="' + first.uid + '">' + esc(first.name) + ' 학생으로 들어가기</button>' : '') +
          '<div class="demo-pick"><select id="demo-sel" aria-label="다른 학생 고르기"><option value="">다른 학생 고르기</option>' + users.filter(function (u) { return u.role !== "teacher"; }).map(function (u) {
            return '<option value="' + u.uid + '">' + esc(u.name) + (u.status === "pending" ? " (승인 대기)" : "") + '</option>'; }).join("") + '</select></div>';
        $("#demo-sel").onchange = function () { if (this.value) S.demoLogin(this.value); };
        $("#demo-new").onclick = function () { S.demoNewStudent(); };
        U.$$("#demo-list button").forEach(function (b) { b.onclick = function () { S.demoLogin(b.getAttribute("data-uid")); }; });
      });
    }
  }
  // 동의는 '구글로 시작하기'를 누른 순간 받는다 (같은 브라우저에서 1시간 안에 로그인이 끝나면 유효)
  function markConsent() { try { localStorage.setItem("khs-consent-at", new Date().toISOString()); } catch (e) { /* 무시 */ } }
  function consentAt() { try { var v = localStorage.getItem("khs-consent-at"); return v && Date.now() - new Date(v).getTime() < 3600000 ? v : ""; } catch (e) { return ""; } }
  function looksName(n) { return /^[가-힣]{2,5}$/.test((n || "").trim()); }
  var CONSENT = "학습 관리를 위해 이름, 구글 계정 이메일, 학부모 연락처(선택), 과제·채점·시청·질문·상담 기록을 모아 씁니다. " +
    "이 기록은 김현석 국어 수업 운영과 학습 분석에만 쓰고 다른 곳에 주지 않습니다. 수강을 그만두고 요청하면 지웁니다.";
  function consentNote() {
    return '<p class="small muted" style="margin-top:14px">버튼을 누르면 학습 관리를 위한 개인정보 수집·이용에 동의하게 돼요.</p>' +
      '<details style="margin-top:4px"><summary class="small muted" style="cursor:pointer">무엇을 모으나요?</summary><p class="small muted" style="margin-top:6px">' + CONSENT + ' <a href="privacy.html" target="_blank">처리방침 전문</a></p></details>';
  }
  function consentHtml() {
    return '<div class="card" id="cbox" style="margin-top:16px">' +
      '<div class="field"><label for="rn">이름 (실명)</label><input type="text" id="rn" value="' + esc(me.name || "") + '" autocomplete="name"></div>' + consentNote() +
      '<button class="btn primary" id="cok" style="width:100%;min-height:52px;font-size:17px;margin-top:14px">동의하고 계속</button></div>';
  }
  function bindConsent(next) {
    $("#cok").onclick = function () {
      var rn = $("#rn").value.trim();
      if (rn.length < 2) return U.toast("실명을 써 주세요");
      var f = { consentAt: new Date().toISOString(), name: rn };
      S.updateMe(me.uid, f).then(function () { me.consentAt = f.consentAt; me.name = rn; next(); }, function (e) { U.toast("저장 실패: " + e.message); });
    };
  }
  // 초대 링크(app.html?code=XXXX)로 들어오면 코드를 기억해 두었다가 채워 준다
  var urlCode = (function () { var m = /[?&]code=([A-Za-z0-9]{4,8})/.exec(location.search); return m ? m[1].toUpperCase() : ""; })();
  function savedCode() { try { return localStorage.getItem("khs-join-code") || urlCode; } catch (e) { return urlCode; } } // 저장이 막힌 브라우저면 주소의 코드를 쓴다
  (function () { var m = /[?&]code=([A-Za-z0-9]{4,8})/.exec(location.search); if (m) try { localStorage.setItem("khs-join-code", m[1].toUpperCase()); } catch (e) { /* 무시 */ } })();
  /* 처음 가입: 코드·이름·동의를 한 화면에서 → 맞으면 바로 시작 */
  function renderJoin() {
    if (KHS.signup.on()) return renderInfo("join");
    var code = savedCode();
    if (!looksName(me.name)) me.name = ""; // 영어·별명은 비워 두고 실명을 쓰게 한다
    var codeField = '<div class="field"><label for="icode">초대 코드</label><input type="text" id="icode" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="예: KA27" value="' + esc(code) + '" style="text-transform:uppercase;letter-spacing:.25em;font-size:1.3rem;font-weight:700"></div>';
    var h = '<div class="login">' + homeLogo("big") + U.compo() + '<h1>' + (code ? '거의 다 됐어요' : '처음 오셨네요') + '</h1><p class="lead">' + (code ? '이름만 확인하면 시작해요.' : '선생님께 받은 초대 코드를 넣어 주세요.') + '</p>' +
      '<div class="card" style="margin-top:16px">' +
      (code ? '<p class="small muted" id="codeline" style="margin-bottom:12px">초대 코드 <b>' + esc(code) + '</b> 확인됨 · <a href="#" id="chcode">다른 코드</a></p><input type="hidden" id="icode" value="' + esc(code) + '">' : codeField) +
      '<div class="field"><label for="rn">이름 (실명)</label><input type="text" id="rn" value="' + esc(me.name || "") + '" autocomplete="name" placeholder="예: 홍길동"></div><p class="small muted" style="margin-top:-4px">선생님 출석부에 이 이름으로 보여요.</p>' + consentNote() +
      '<button class="btn primary" id="jok" style="width:100%;min-height:52px;font-size:17px;margin-top:14px">동의하고 시작하기</button></div>' +
      '<p class="small muted" style="text-align:center;margin-top:14px">' + esc(me.email || "") + ' · <a href="#" id="out">다른 계정으로</a></p></div>';
    root.innerHTML = h;
    $("#out").onclick = function (e) { e.preventDefault(); S.signOut(); };
    if ($("#chcode")) $("#chcode").onclick = function (e) { e.preventDefault(); var hid = $("#icode"); hid.parentNode.removeChild(hid); $("#codeline").outerHTML = codeField; $("#icode").value = ""; $("#icode").focus(); };
    $("#jok").onclick = function () {
      var btn = this, v = $("#icode").value.replace(/\s/g, "").toUpperCase(), rn = $("#rn").value.trim();
      if (v.length < 4) return U.toast("초대 코드를 넣어 주세요");
      if (rn.length < 2) return U.toast("실명을 써 주세요");
      btn.disabled = true; btn.textContent = "확인 중…";
      doJoin(v, rn, new Date().toISOString(), false).catch(function (e) { btn.disabled = false; btn.textContent = "동의하고 시작하기"; U.toast(joinErr(e)); });
    };
  }
  function joinErr(e) { var m = String(e && e.message || e); return m.indexOf("permission") >= 0 ? "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요" : m; }
  function doJoin(code, name, cAt, auto, v) { // v: 새 가입 화면에서 적은 것
    return S.getJoin(code).then(function (j) {
      if (!j) throw new Error("코드가 맞지 않아요. 선생님께 받은 코드를 다시 확인해 주세요");
      var f = { name: name, consentAt: cAt, status: "active", classIds: [j.classId], joinCode: code, joinedAt: new Date().toISOString() };
      if (v) f.parentPhone = v.parentPhone;
      return S.updateMe(me.uid, f).then(function () {
        // 반에는 들어왔는데 정보만 저장이 안 됐으면, 첫 화면의 「내 정보를 적어 주세요」에서 쓰던 그대로 다시 저장한다
        return v ? putInfo(v, true).catch(function () { /* 다시 물어본다 */ }) : null;
      }).then(function () {
        for (var k in f) me[k] = f[k];
        try { localStorage.removeItem("khs-join-code"); localStorage.removeItem("khs-consent-at"); localStorage.setItem("khs-welcome-" + me.uid, auto ? "auto" : "1"); } catch (e) { /* 무시 */ }
        U.toast(j.name + "에 들어왔어요"); enter();
      });
    });
  }
  // 초대 링크 + 버튼에서 동의 + 한글 실명 → 이름 화면을 건너뛰고 바로 들어간다. 안 맞으면 이름 화면으로
  function autoJoin() {
    root.innerHTML = '<div class="login">' + homeLogo("big") + U.compo() + '<h1>들어가는 중…</h1><p class="lead">' + esc(me.name) + ' 님, 반을 확인하고 있어요.</p></div>';
    doJoin(savedCode(), me.name.trim(), consentAt(), true).catch(function (e) { renderJoin(); U.toast(joinErr(e)); });
  }
  function renderConsentGate(next) {
    if (KHS.signup.on()) return renderInfo("gate", next);
    root.innerHTML = '<div class="login">' + homeLogo("big") + U.compo() + '<h1>시작하기 전에</h1><p class="lead">학습 기록을 모아 수업을 다듬어요. 한 번만 확인해 주세요.</p>' + consentHtml() + '</div>';
    bindConsent(next);
  }
  // 카톡으로 받은 링크: app.html?a=과제 / l=강의 / m=자료 / n=공지 → 로그인 뒤 바로 그 화면으로
  var deep = (function () { var q = {}; location.search.replace(/[?&]([alnm])=([^&#]+)/g, function (_, k, v) { q[k] = decodeURIComponent(v); }); return q; })();
  function openDeep() {
    var d = deep; deep = {};
    function isA(x) { return x.id === d.a || x.base === d.a; } // base: 반마다 따로 올린 과제의 공통 이름
    var da = d.a && assignments.filter(isA)[0]; if (da) return openTask(da.id);
    if (d.a) { var up = upcoming.filter(isA)[0]; U.toast(up ? U.fmtDate(up.openAt, true) + "에 열려요" : "아직 열리지 않은 과제예요. 선생님이 과제를 내면 이 QR로 바로 열려요"); }
    if (d.l) { var lm = null; lectures.forEach(function (x) { if (x.id === d.l || x.slug === d.l) lm = x; }); if (lm) return openLecture(lm.id); U.toast("아직 열리지 않은 강의예요. 선생님이 강의를 올리면 이 QR로 바로 열려요"); }
    if (d.m) { tab = "learn"; renderMain(); var el = document.querySelector('[data-mid="' + d.m + '"]'); if (el) { el.scrollIntoView(); el.classList.add("hl"); } return; }
    if (d.n) { var i = -1; notices.forEach(function (x, j) { if (x.id === d.n) i = j; }); if (i >= 0) KHS.notices.play(notices, i, { onSeen: nsMark }); }
  }
  function enter() {
    tab = "todo";
    S.listClasses().then(function (c) { classes = c; return loadAll(); }).then(loadPush).then(loadHelper).then(function () { markSeen(); renderMain(); openDeep(); })
      .catch(function (e) { root.innerHTML = '<div class="login"><div class="card">과제를 불러오지 못했어요: ' + esc(e.message) + '</div></div>'; });
  }

  /* ---------- AI 도우미 (js/helper.js): 지금 상황을 넘기고, 누른 곳으로 데려다준다 ---------- */
  var helpFill = "";
  function helpBusy() { // 시험 보는 중이면 "exam"(도우미 숨김), 채점 전에 고른 답이 있으면 "picks"
    if ($("#dgo")) return "exam";
    if ($("#root .es-wide")) return "picks";
    if (!$("#omr") || !cur) return "";
    var s = subs[cur.id] || {}, tr = s.attempts || [], last = tr.length ? tr[tr.length - 1].answers : [];
    if (cur.timeLimit && !tr.length) return "exam";
    return !finished(cur, s) && answers.some(function (v, i) { return v && v !== last[i]; }) ? "picks" : "";
  }
  function helpGo(t) { stopPlayer(); KHS.live.close(); tab = t; renderMain(); window.scrollTo(0, 0); }
  function loadHelper() {
    if (!KHS.helper) return null;
    return KHS.helper.load().then(function () {
      if (!KHS.helper.enabledFor(me.classIds)) return;
      KHS.helper.mount({ page: "app", ctx: function () { return { now: new Date(), me: me, className: classNames(me.classIds), assignments: assignments, upcoming: upcoming, subs: subs, lectures: lectures, allLecs: allLecs, views: views, materials: materials, lives: lives, liveSubs: liveSubs, stage: function (l) { return lecStage(l, views["lec_" + l.id]); } }; },
        api: { busy: helpBusy, live: openLive, tab: helpGo,
          task: function (id) { stopPlayer(); KHS.live.close(); if (!assignments.some(function (a) { return a.id === id; })) return helpGo("todo"); openTask(id); },
          lecture: function (id) { stopPlayer(); KHS.live.close(); openLecture(id); },
          ask: function (text) { helpFill = text; helpGo("qna"); if ($("#qtext")) { $("#qtext").value = helpFill; $("#qtext").focus(); } },
          send: function (r) { var at = new Date().toISOString(); // 「선생님께 → 상담」의 상담 신청과 같은 곳에 저장한다
            return S.sendMessage({ uid: me.uid, from: "student", kind: "request", topic: r.topic, slots: r.slots, text: r.text, at: at, via: "helper" })
              .then(function () { return S.saveThread({ uid: me.uid, name: me.name, lastAt: at, lastFrom: "student", studentReadAt: at, open: true }); })
              .then(function () { return loadAll().catch(function () { /* 보낸 것은 저장됐다. 목록은 다음에 새로 읽는다 */ }); }); } } });
    }, function () { return null; });
  }

  /* ---------- 알림 받기 (선생님이 알림을 켠 반만) ---------- */
  function loadPush() {
    if (!KHS.push || me.preview) return null;
    return KHS.push.loadSettings().then(function () { KHS.push.refresh(me); }, function () { return null; });
  }
  function pushOk() { return KHS.push && !me.preview && KHS.push.enabledFor(me.classIds); }
  function pushLater() { try { return +localStorage.getItem("khs-push-later-" + me.uid) || 0; } catch (e) { return 0; } }
  var PUSH_WHAT = "새 강의가 열릴 때, 과제 마감 전날 밤, 모의고사 시작 10분 전에 알려 드려요.";
  function pushCard() {
    if (!pushOk() || KHS.push.isOn(me) || KHS.push.permission() === "denied") return "";
    if (Date.now() - pushLater() < 3 * 86400000) return "";
    var P = KHS.push, h = '<section class="card push-card" id="pushcard"><b>알림 받기</b><p class="small" style="margin-top:6px">' + PUSH_WHAT + '</p>';
    if (P.needsHomeScreen()) h += '<p class="small" style="margin-top:8px">아이폰은 <b>홈 화면에 추가한 앱</b>에서만 알림이 와요. 사파리 아래 <b>공유 버튼(□↑)</b> → <b>홈 화면에 추가</b> → 홈 화면의 「김현석 국어」로 열어서 여기 버튼을 눌러 주세요.</p>';
    else if (!P.basicSupport()) h += '<p class="small muted" style="margin-top:8px">이 브라우저는 알림을 받을 수 없어요. 크롬으로 열거나 홈 화면에 추가해 주세요.</p>';
    else h += '<button class="btn primary" id="push-on" style="width:100%;margin-top:10px">알림 켜기</button>';
    return h + '<button class="btn small" id="push-later" style="margin-top:8px">나중에</button></section>';
  }
  function pushSetting() {
    if (!pushOk()) return "";
    var P = KHS.push, on = P.isOn(me), st;
    if (on) st = '<span class="pill done">켜짐</span>';
    else if (P.permission() === "denied") st = '<span class="pill none">막힘</span>';
    else st = '<span class="pill none">꺼짐</span>';
    var h = '<div class="card" style="margin-top:24px"><b>알림</b> ' + st + '<p class="small muted" style="margin-top:6px">' + PUSH_WHAT + '</p>';
    if (on) h += '<button class="btn small" id="push-off" style="margin-top:10px">이 기기 알림 끄기</button>';
    else if (P.permission() === "denied") h += '<p class="small" style="margin-top:8px">알림이 막혀 있어요. 휴대폰 <b>설정</b>에서 ' + (U.ios() ? '<b>알림 → 김현석 국어</b>' : '크롬(또는 이 앱)의 <b>알림</b>') + '을 허용한 뒤 다시 열어 주세요.</p>';
    else if (P.needsHomeScreen()) h += '<p class="small" style="margin-top:8px">아이폰은 홈 화면에 추가한 앱에서 켤 수 있어요.</p>';
    else if (P.basicSupport()) h += '<button class="btn small primary" id="push-on" style="margin-top:10px">알림 켜기</button>';
    return h + '</div>';
  }
  function bindPush() {
    var on = $("#push-on"), later = $("#push-later"), off = $("#push-off");
    if (on) on.onclick = function () {
      on.disabled = true; on.textContent = "켜는 중…";
      KHS.push.enable(me).then(function () { U.toast("알림을 켰어요"); renderMain(); }, function (e) { on.disabled = false; on.textContent = "알림 켜기"; U.toast(e.message); renderMain(); });
    };
    if (later) later.onclick = function () { try { localStorage.setItem("khs-push-later-" + me.uid, String(Date.now())); } catch (e) { /* 무시 */ } renderMain(); };
    if (off) off.onclick = function () { KHS.push.disable(me).then(function () { U.toast("이 기기 알림을 껐어요"); renderMain(); }); };
  }

  /* ---------- 가입 정보 (js/signup.js): 이름·부모님 번호는 users, 나머지는 본인과 선생님만 읽는 views 문서에 둔다 ---------- */
  var info = null;
  function putInfo(v, agreed) {
    var o = KHS.signup.toDoc(v, info, me.uid, "student", agreed);
    return S.saveView(o).then(function () { info = o; KHS.signup.clearDraft(me.uid); });
  }
  function renderInfo(mode, next) {
    stopPlayer(); KHS.live.close();
    function open() {
      KHS.signup.page(root, { mode: mode, me: me, info: info, code: savedCode(),
        out: mode === "join" || mode === "gate" ? function () { S.signOut(); } : null,
        back: mode === "later" || mode === "edit" ? function () { renderMain(); window.scrollTo(0, 0); } : null,
        submit: function (v, agreed, code) {
          if (mode === "join") return doJoin(code, v.name, new Date().toISOString(), false, v);
          var f = { name: v.name, parentPhone: v.parentPhone }; if (!me.consentAt) f.consentAt = new Date().toISOString();
          return S.updateMe(me.uid, f).then(function () { for (var k in f) me[k] = f[k]; return putInfo(v, agreed); }).then(function () { U.toast("저장했어요"); if (next) next(); else { renderMain(); window.scrollTo(0, 0); } });
        } });
    }
    if (mode !== "gate" || info) return open();
    // 승인받고 처음 들어온 학생: 선생님이 대신 적어 둔 것이 있으면 채워 준다
    S.listMyViews(me.uid).then(function (vs) { vs.forEach(function (v) { if (v.kind === "info") info = v; }); }, function () { /* 빈칸으로 */ }).then(open);
  }

  /* ---------- 메인 ---------- */
  function topbar() {
    var pv = me.preview ? '<div class="pvbar"><b>선생님 미리보기</b><select id="pvcls" aria-label="미리 볼 반">' + classes.map(function (c) { return '<option value="' + c.id + '"' + (me.classIds[0] === c.id ? " selected" : "") + '>' + esc(c.name) + '</option>'; }).join("") +
      '</select><span>여기서 누른 것은 저장되지 않아요</span><a href="teacher.html">선생님 화면으로</a></div>' : "";
    return pv + '<header class="topbar"><div class="wrap">' + homeLogo() + '<small class="lg-cls">' + esc(classNames(me.classIds)) + '</small>' +
      '<span class="sp"></span><span class="who">' + esc(me.name) + '</span>' + (me.preview ? "" : '<button class="btn small" id="out">로그아웃</button>') + '</div></header>';
  }
  function loadAll() {
    return Promise.all([S.listAssignments(me.classIds), S.listMySubmissions(me.uid), S.listLectures(me.classIds), S.listMaterials(me.classIds),
      S.listMyViews(me.uid), S.listMyQuestions(me.uid), S.listFaq(me.classIds), S.listMessages(me.uid), S.getThread(me.uid),
      S.listNotices(me.classIds).catch(function () { return []; })]).then(function (r) {
      notices = KHS.notices.active(r[9]);
      var nowT = Date.now();
      lives = r[0].filter(KHS.live.isLive); r[0] = r[0].filter(function (a) { return !KHS.live.isLive(a); });
      liveSubs = {}; r[1].forEach(function (s) { if (s.live) liveSubs[s.aid] = s; }); r[1] = r[1].filter(function (s) { return !s.live; });
      // 미리 올려 둔 과제·자료는 열리는 때가 되면 보인다
      upcoming = r[0].filter(function (a) { return a.openAt && new Date(a.openAt).getTime() > nowT; }).sort(function (a, b) { return new Date(a.openAt) - new Date(b.openAt); });
      assignments = r[0].filter(function (a) { return !a.openAt || new Date(a.openAt).getTime() <= nowT; }).sort(function (a, b) { return new Date(a.due) - new Date(b.due); });
      r[3] = r[3].filter(function (m) { return !m.openAt || new Date(m.openAt).getTime() <= nowT; });
      subs = {}; r[1].forEach(function (s) { subs[s.aid] = s; });
      var nowMs = Date.now();
      allLecs = r[2];
      lectures = r[2].filter(function (l) { return !l.openAt || new Date(l.openAt).getTime() <= nowMs; })
        .sort(function (a, b) { return a.series === b.series ? (a.order || 0) - (b.order || 0) : (a.series < b.series ? -1 : 1); });
      materials = r[3].sort(function (a, b) { return a.kind === b.kind ? (a.order || 0) - (b.order || 0) : (a.kind < b.kind ? -1 : 1); });
      info = null; r[4] = r[4].filter(function (v) { if (v.kind !== "info") return true; info = v; return false; });
      views = {}; r[4].forEach(function (v) { views[v.kind + "_" + v.ref] = v; });
      myQs = r[5].sort(byAtDesc); faq = r[6].sort(byAtDesc);
      msgs = r[7].sort(function (a, b) { return a.at < b.at ? -1 : 1; }); thread = r[8];
      markSeen();
    });
  }
  function byAtDesc(a, b) { return a.at < b.at ? 1 : -1; }
  function unreadTalk() {
    var since = thread && thread.studentReadAt || "";
    return msgs.filter(function (m) { return m.from === "teacher" && m.at > since; }).length;
  }
  function newAnswers() { return myQs.filter(function (q) { return q.status === "answered" && !q.seen; }).length; }
  // 시청·열람 기록 (데이터 축적)
  function touch(kind, ref, done) {
    var key = kind + "_" + ref, now = new Date().toISOString();
    var v = views[key] || { kind: kind, ref: ref, uid: me.uid, count: 0, first: now, done: false };
    v.count = (v.count || 0) + 1; v.last = now;
    if (done && !v.done) { v.done = true; v.doneAt = now; }
    views[key] = v;
    return S.saveView(v);
  }
  function stateHtml(a) {
    var s = subs[a.id], st = U.subState(a, s);
    if (st === "done") {
      var sc = U.lastScore(s);
      return '<span class="pill done">제출 완료' + (sc != null ? " · " + sc + "점" : "") + '</span>';
    }
    if (st === "progress") return '<span class="pill progress">진행 중</span>';
    return '<span class="pill none">미제출</span>';
  }
  function taskCard(a) {
    var d = U.dday(a.due);
    return '<button class="task" data-aid="' + a.id + '">' + U.shape(a.type, U.subState(a, subs[a.id]) === "done") + '<h3><span class="tag">' + U.typeLabel[a.type] + '</span>' + esc(a.title) + '</h3>' +
      '<div class="meta">마감 ' + U.fmtDate(a.due, true) + ' · <span class="' + d.cls + '">' + d.label + '</span></div>' +
      '<div class="state">' + stateHtml(a) + '</div></button>';
  }
  // 이번 주 강의: 일주일치가 한꺼번에 열린 강의(이틀 넘게 볼 수 있는 것). 볼 마감까지 첫 화면에 남는다
  function weekLecs() { var now = new Date(); return lectures.filter(function (l) { return l.openAt && l.dueAt && new Date(l.dueAt) > now && new Date(l.dueAt) - new Date(l.openAt) > 2 * DAY; }); }
  function openLive(id) {
    var d = lives.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    stopPlayer();
    if (!liveSubs[id]) liveSubs[id] = { aid: id, uid: me.uid, live: {} };
    KHS.live.open({ doc: d, sub: liveSubs[id], me: me, head: topbar(), bind: bindTop, back: function () { renderMain(); window.scrollTo(0, 0); } });
  }
  function renderMain() {
    stopPlayer(); KHS.live.close();
    if (!me.preview && KHS.signup.must(info)) return renderInfo("gate");
    if (KHS.notices && KHS.notices.isOpen()) KHS.notices.close();
    var now = new Date();
    var todo = assignments.filter(function (a) { return U.subState(a, subs[a.id]) !== "done" && new Date(a.due) >= now; });
    // 가입하기 전에 마감된 과제는 '밀린 과제'로 세지 않는다
    var joined = me.joinedAt ? new Date(me.joinedAt) : null;
    var before = assignments.filter(function (a) { return U.subState(a, subs[a.id]) !== "done" && joined && new Date(a.due) < joined; });
    var late = assignments.filter(function (a) { return U.subState(a, subs[a.id]) !== "done" && new Date(a.due) < now && !(joined && new Date(a.due) < joined); });
    var done = assignments.filter(function (a) { return U.subState(a, subs[a.id]) === "done"; }).reverse();
    var body = "";
    if (tab === "todo") {
      body += homeHero(todo, late);
      body += late.length ? '<h2 class="sec-title late">마감이 지난 과제 ' + late.length + '개</h2><div class="list">' + late.map(taskCard).join("") + '</div>' : "";
      body += '<h2 class="sec-title">이번 주 할 일</h2>' + (todo.length ? '<div class="list">' + todo.map(taskCard).join("") + '</div>' : '<div class="empty">남은 과제가 없어요. 잘했어요!</div>');
      var cont = lectures.filter(function (l) { var v = views["lec_" + l.id]; return v && !v.done && v.pos > 15; })
        .sort(function (x, y) { return (views["lec_" + y.id].last || "") < (views["lec_" + x.id].last || "") ? -1 : 1; })[0];
      if (false && cont) { var cv = views["lec_" + cont.id];
        body = '<button class="task cont" data-lid="' + cont.id + '"><span class="small muted">이어서 보기</span><h3>' + esc(cont.title) + '</h3>' +
          '<div class="meta"><span class="pbar"><i style="width:' + (cv.pct || 0) + '%"></i></span> ' + (cv.pct || 0) + '% · ' + KHS.player.fmtTime(cv.pos) + '부터</div></button>' + body; }
      // 오늘의 강의: 오늘 열린 강의(요일별 공개). 다 보면 '다 봄'으로 남는다
      var td0 = new Date(); td0.setHours(0, 0, 0, 0);
      var wkL = weekLecs(), todayLec = lectures.filter(function (l) { return l.openAt && new Date(l.openAt) >= td0 && wkL.indexOf(l) < 0; });
      if (todayLec.length) body = '<h2 class="sec-title">오늘의 강의 ' + todayLec.filter(function (l) { var v = views["lec_" + l.id]; return v && v.done; }).length + ' / ' + todayLec.length + '</h2>' +
        '<p class="small muted" style="margin:-4px 0 10px">' + (todayLec[0].dueAt ? U.fmtDate(todayLec[0].dueAt, true) + '까지 보면 돼요' : '오늘 안에 보면 돼요') + '</p><div class="list">' + todayLec.map(lecCard).join("") + '</div>' + body;
      if (wkL.length) { // 아직 안 본 앞의 2편만 펼치고 나머지는 접어 둔다
        var isD = function (l) { var v = views["lec_" + l.id]; return !!(v && v.done); }, wkN = wkL.filter(function (l) { return !isD(l); }), wkTop = wkN.slice(0, 2), wkRest = wkN.slice(2).concat(wkL.filter(isD));
        var wkDue = wkN.concat(wkL).map(function (l) { return l.dueAt; }).slice(0, wkN.length || wkL.length).sort()[0];
        body = '<h2 class="sec-title">이번 주 강의 ' + (wkL.length - wkN.length) + ' / ' + wkL.length + '</h2><p class="small muted" style="margin:-4px 0 10px">' + (wkN.length ? U.fmtDate(wkDue, true) + '까지 보면 돼요' : '이번 주 강의를 모두 봤어요') + '</p>' +
          (wkTop.length ? '<div class="list">' + wkTop.map(lecCard).join("") + '</div>' : '') +
          (wkRest.length ? '<details class="wnmore" style="margin-bottom:20px"><summary class="btn small">' + (wkTop.length ? '나머지 ' : '') + wkRest.length + '편 보기</summary><div class="list" style="margin-top:8px">' + wkRest.map(lecCard).join("") + '</div></details>' : '') + body;
        todayLec = todayLec.concat(wkL); // 아래 「강의 할 일」「새로 올라온 강의」에 겹쳐 나오지 않게
      }
      if (notices.length) body = '<div id="nsrings"></div>' + body;
      body = welcomeCard() + body;
      if (!welcomeCard()) body = pushCard() + body;
      body = KHS.signup.homeCard(me, info) + body;
      if (KHS.helper) body = KHS.helper.homeHtml() + body; // AI 도우미의 오늘 안내
      body = KHS.live.homeHtml(lives, liveSubs) + body; // 수업 날에는 「오늘 수업」이 맨 위
      var lecTodo = lectures.filter(function (l) { if (todayLec.indexOf(l) >= 0) return false; var k = lecStage(l, views["lec_" + l.id]).k; return k === "progress" || k === "quiz" || k === "review" || (k === "none" && l.dueAt && new Date(l.dueAt) < now); });
      if (lecTodo.length) body += '<h2 class="sec-title">강의 할 일</h2><div class="list">' + lecTodo.map(lecCard).join("") + '</div>';
      var soon = upcoming.filter(function (a) { return new Date(a.openAt) - now < 7 * 86400000; });
      if (soon.length) body += '<h2 class="sec-title">곧 열려요</h2><div class="list">' + soon.map(function (a) {
        return '<div class="task" style="opacity:.75;cursor:default"><h3><span class="tag">' + U.typeLabel[a.type] + '</span>' + esc(a.title) + '</h3><div class="meta">' + U.fmtDate(a.openAt, true) + ' 열림 · 마감 ' + U.fmtDate(a.due, true) + (a.timeLimit ? ' · ' + a.timeLimit + '분' : '') + '</div></div>'; }).join("") + '</div>';
      var fresh = lectures.filter(function (l) { return todayLec.indexOf(l) < 0 && lecTodo.indexOf(l) < 0 && !views["lec_" + l.id] && (now - new Date(l.openAt || l.at)) < 7 * 86400000; });
      // 오늘의 강의 칸에 없는 새 강의도 「오늘 할 일」에서 바로 보이게
      if (fresh.length) body += '<h2 class="sec-title">새로 올라온 강의</h2><div class="list">' + fresh.map(lecCard).join("") + '</div>';
      if (lectures.length) body += '<p class="small muted" style="margin-top:10px">올라온 강의는 모두 위쪽 「강의·자료」 탭에 있어요.</p>';
      if (before.length) body += '<details style="margin-top:24px"><summary class="small muted" style="cursor:pointer">들어오기 전에 나간 과제 ' + before.length + '개 · 원하면 풀어 볼 수 있어요</summary><div class="list" style="margin-top:10px">' + before.map(taskCard).join("") + '</div></details>';
    } else if (tab === "learn") {
      body += renderLearn();
    } else if (tab === "qna") {
      body += renderQna();
    } else if (tab === "talk") {
      body += renderTalk();
    } else {
      body += renderRecord(done) + analysis() + wrongNote() + lecWrongNote();
      body += '<h2 class="sec-title">끝낸 과제</h2>' + (done.length ? '<div class="list">' + done.map(taskCard).join("") + '</div>' : '<div class="empty">아직 끝낸 과제가 없어요.</div>');
      body += pushSetting();
      if (!me.preview && KHS.signup.on()) body += KHS.signup.recordCard(me, info);
      else if (!me.preview) body += '<div class="card" style="margin-top:24px"><b>학부모 연락처</b> <span class="small muted">선택 · 주간 학습 리포트를 받을 번호</span><div style="display:flex;gap:8px;margin-top:10px"><input type="tel" id="pp" value="' + esc(me.parentPhone || "") + '" placeholder="010-0000-0000" style="flex:1"><button class="btn small" id="ppsave">저장</button></div></div>';
    }
    var nt = todo.length + late.length, na = newAnswers(), nm = unreadTalk();
    root.innerHTML = topbar() + '<main class="wrap narrow"><div class="tabs" role="tablist">' +
      tabBtn("todo", "오늘 할 일" + (nt ? " " + nt : "")) + tabBtn("learn", "강의·자료", tab === "learn" || tab === "rec") + tabBtn("qna", "선생님께" + (na || nm ? ' <i class="dot"></i>' : ""), tab === "qna" || tab === "talk") +
      '</div>' + seg() + body + '</main>';
    bindTop();
    U.$$(".tabs button, .subnav button").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-t"); if (b.parentNode.classList.contains("tabs")) { if (tab === "learn" && lastSub.learn) tab = lastSub.learn; if (tab === "qna" && lastSub.qna) tab = lastSub.qna; } renderMain(); window.scrollTo(0, 0); }; });
    U.$$(".task[data-aid], .hc-next[data-aid], .dash-go[data-aid]").forEach(function (b) { b.onclick = function () { openTask(b.getAttribute("data-aid")); }; });
    U.$$(".hc-next[data-lid], .dash-go[data-lid]").forEach(function (b) { b.onclick = function () { openLecture(b.getAttribute("data-lid")); }; });
    bindWrongNote();
    U.$$(".task[data-lid]").forEach(function (b) { b.onclick = function () { openLecture(b.getAttribute("data-lid")); }; });
    U.$$("[data-live]").forEach(function (b) { b.onclick = function () { openLive(b.getAttribute("data-live")); }; });
    if (tab === "todo") { bindWelcome(); bindNotices(); U.$$("[data-goto]").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-goto"); renderMain(); window.scrollTo(0, 0); }; }); }
    bindPush();
    if (tab === "learn") bindLearn();
    if (tab === "qna") bindQna();
    if (tab === "talk") bindTalk();
    KHS.signup.bindCards(me, function () { renderInfo(info && info.agreedAt ? "edit" : "later"); }, renderMain);
    if ($("#ppsave")) $("#ppsave").onclick = function () { var v = $("#pp").value.trim(); S.updateMe(me.uid, { parentPhone: v }).then(function () { me.parentPhone = v; U.toast("저장했어요"); }, function (e) { U.toast("저장 실패: " + e.message); }); };
  }

  /* ---------- 처음 들어온 학생: 환영 + 이름 확인 + 홈 화면에 추가 (한 번만) ---------- */
  function welcomeState() { if (me.preview) return ""; try { return localStorage.getItem("khs-welcome-" + me.uid) || ""; } catch (e) { return ""; } }
  function installHtml() {
    if (U.standalone()) return "";
    var h = '<div class="wc-step"><b>다음부터 한 번에 열리게</b> <span class="small muted">홈 화면에 추가하면 앱처럼 바로 열려요</span>';
    if (U.installEvt) h += '<button class="btn primary" id="wc-install" style="width:100%;margin-top:10px">홈 화면에 추가</button>';
    else if (U.ios()) h += '<p class="small" style="margin-top:8px">사파리 아래 <b>공유 버튼(□↑)</b> → <b>홈 화면에 추가</b>. 홈 화면 앱에서는 처음 한 번만 다시 \'구글로 시작하기\'를 눌러요.</p>';
    else h += '<p class="small" style="margin-top:8px">크롬 오른쪽 위 <b>⋮</b> → <b>홈 화면에 추가</b>(또는 앱 설치)</p>';
    return h + '</div>';
  }
  function welcomeCard() {
    var st = welcomeState(); if (!st || st === "done") return "";
    var cls = classNames(me.classIds);
    return '<section class="card welcome" id="welcome"><p class="wc-ok">✓ ' + esc(cls || "수업") + '에 들어왔어요</p>' +
      '<div class="wc-step" id="wc-name"><b>이름</b> ' + esc(me.name) + (st === "auto" ? ' <a href="#" id="wc-rename" class="small">실명이 아니면 고치기</a>' : '') + '</div>' +
      installHtml() +
      '<button class="btn" id="wc-close" style="width:100%;margin-top:12px">확인했어요</button></section>';
  }
  function bindWelcome() {
    if (!$("#welcome")) return;
    U.onInstallReady = function () { if ($("#welcome") && !$("#wc-install")) renderMain(); };
    if ($("#wc-install")) $("#wc-install").onclick = function () {
      var ev = U.installEvt; if (!ev) return; ev.prompt();
      (ev.userChoice || Promise.resolve({})).then(function (r) { U.installEvt = null; if (r.outcome === "accepted") U.toast("홈 화면에 추가했어요"); renderMain(); });
    };
    if ($("#wc-rename")) $("#wc-rename").onclick = function (e) {
      e.preventDefault();
      $("#wc-name").innerHTML = '<label for="wc-rn"><b>이름 (실명)</b></label><div style="display:flex;gap:8px;margin-top:6px"><input type="text" id="wc-rn" value="' + esc(me.name) + '" autocomplete="name" style="flex:1"><button class="btn small primary" id="wc-save">저장</button></div>';
      $("#wc-rn").focus();
      $("#wc-save").onclick = function () {
        var v = $("#wc-rn").value.trim(); if (v.length < 2) return U.toast("실명을 써 주세요");
        S.updateMe(me.uid, { name: v }).then(function () { me.name = v; try { localStorage.setItem("khs-welcome-" + me.uid, "1"); } catch (e) { /* 무시 */ } U.toast("이름을 고쳤어요"); renderMain(); }, function (er) { U.toast("저장 실패: " + er.message); });
      };
    };
    $("#wc-close").onclick = function () { try { localStorage.setItem("khs-welcome-" + me.uid, "done"); } catch (e) { /* 무시 */ } renderMain(); };
  }

  /* ---------- 이번 주 소식 ---------- */
  function nsSeen() { try { return JSON.parse(localStorage.getItem("khs-ns-" + me.uid) || "{}"); } catch (e) { return {}; } }
  function nsMark(n) { var s = nsSeen(); s[n.id] = 1; try { localStorage.setItem("khs-ns-" + me.uid, JSON.stringify(s)); } catch (e) { /* 무시 */ } }
  function bindNoticesDraw(el) { KHS.notices.rings(el, notices, nsSeen(), function (i) { KHS.notices.play(notices, i, { onSeen: nsMark, onClose: function () { bindNoticesDraw(el); } }); }); }
  function bindNotices() {
    var el = $("#nsrings"); if (!el) return;
    var draw = function () { bindNoticesDraw(el); };
    draw();
    if (!nsAuto && !$("#welcome")) { // 처음 들어온 날은 환영 카드부터, 공지 팝업은 그다음에
      nsAuto = true;
      var seen = nsSeen(), pop = notices.filter(function (n) { return n.popup && !seen[n.id]; });
      if (pop.length) setTimeout(function () {
        if (tab !== "todo" || !$("#nsrings") || KHS.notices.isOpen()) { nsAuto = false; return; } // 다른 화면으로 갔으면 다음에
        KHS.notices.play(pop, 0, { onSeen: nsMark, onClose: function () { var r = $("#nsrings"); if (r) bindNoticesDraw(r); } });
      }, 700);
    }
  }

  /* ---------- 강의·자료 ---------- */
  // 강의 단계: 안 봄 → 보는 중 → 확인 문제 → (3일 뒤) 복습 퀴즈 → 끝
  var DAY = 86400000;
  function reviewDue(l, v) { return !!(v && v.quiz && v.quiz.wrong && v.quiz.wrong.length && !v.review && Date.now() - new Date(v.quiz.at) >= 3 * DAY); }
  // 강의 전에 풀어야 할 주간 과제(그 지문 문항 범위). 한 번이라도 채점했으면 열린다
  function asgLock(l) {
    var na = l && l.needAssign; if (!na || !na.id) return null;
    var s = subs[na.id]; if (s && s.attempts && s.attempts.length) return null;
    var a = null; assignments.forEach(function (x) { if (x.id === na.id) a = x; });
    return { na: na, a: a };
  }
  function lecStage(l, v) {
    if (asgLock(l)) return { k: "none", t: "과제 먼저" };
    if (!v) return { k: "none", t: "안 봄" };
    if (l.pre && !v.pre) return { k: "progress", t: "예습 남음" };
    if (!v.done) return { k: "progress", t: "보는 중" + (v.pct ? " " + v.pct + "%" : "") };
    if (l.quiz && l.quiz.length && !v.quiz) return { k: "quiz", t: "확인 문제 남음" };
    var gr = LG.grade(l, v);
    if (gr && gr.needFix && !gr.fixDone) return { k: "review", t: "보충 학습 남음" };
    if (reviewDue(l, v)) return { k: "review", t: "복습 퀴즈" };
    return { k: "done", t: "다 봄" + (v.quiz ? " · 확인 " + v.quiz.score + "/" + l.quiz.length : "") };
  }
  function lecCard(l) {
    var v = views["lec_" + l.id], st = lecStage(l, v);
    if (st.k === "none" && l.dueAt && new Date(l.dueAt) < new Date()) st = { k: "late", t: "마감 지남 · 안 봄" };
    var cls = st.k === "done" ? "done" : st.k === "none" ? "none" : st.k === "progress" ? "progress" : "late";
    return '<button class="task" data-lid="' + l.id + '"><h3><span class="tag">' + esc(l.series) + '</span>' + esc(l.title) + '</h3>' +
      '<div class="meta">' + (l.minutes ? l.minutes + "분 · " : "") + U.fmtDate(l.openAt || l.at) + (l.openAt ? ' 열림' : ' 올림') + (l.checks && l.checks.length ? ' · 영상 속 문제 ' + l.checks.length + '개' : '') + '</div><div class="state"><span class="pill ' + cls + '">' + st.t + '</span></div></button>';
  }
  function renderLearn() {
    var h = '<h2 class="sec-title">강의실</h2>';
    if (!lectures.length) h += '<div class="empty">아직 올라온 강의가 없어요.</div>';
    var series = [];
    lectures.forEach(function (l) { if (series.indexOf(l.series) < 0) series.push(l.series); });
    series.forEach(function (se) {
      var ls = lectures.filter(function (l) { return l.series === se; });
      var seen = ls.filter(function (l) { var v = views["lec_" + l.id]; return v && v.done; }).length;
      h += '<h3 class="sub-title">' + esc(se) + ' <span class="small muted">' + seen + '/' + ls.length + '</span></h3><div class="list">' + ls.map(lecCard).join("") + '</div>';
    });
    h += '<h2 class="sec-title">자료실</h2>';
    if (!materials.length) h += '<div class="empty">아직 올라온 자료가 없어요.</div>';
    var kinds = [];
    materials.forEach(function (m) { if (kinds.indexOf(m.kind) < 0) kinds.push(m.kind); });
    kinds.forEach(function (k) {
      h += '<h3 class="sub-title">' + esc(k) + '</h3><div class="tw"><table><tbody>' + materials.filter(function (m) { return m.kind === k; }).map(function (m) {
        return '<tr><td style="white-space:normal"><b>' + esc(m.title) + '</b>' + (m.note ? '<br><span class="small muted">' + esc(m.note) + '</span>' : "") + '</td>' +
          '<td style="width:1%;white-space:nowrap">' + (m.extra || []).map(function (x) { return '<a class="btn small" data-mid="' + m.id + '" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.name) + '</a> '; }).join("") +
          '<a class="btn small" data-mid="' + m.id + '" href="' + esc(m.url) + '" target="_blank" rel="noopener">' + (m.extra && m.extra.length ? "문제지" : "열기") + '</a></td></tr>';
      }).join("") + '</tbody></table></div>';
    });
    return h;
  }
  function bindLearn() {
    U.$$("[data-mid]").forEach(function (a) { a.addEventListener("click", function () { touch("mat", a.getAttribute("data-mid")); }); });
  }
  function watchMin(days) {
    var from = new Date(Date.now() - (days - 1) * 86400000), key = from.getFullYear() + "-" + ("0" + (from.getMonth() + 1)).slice(-2) + "-" + ("0" + from.getDate()).slice(-2), sec = 0;
    Object.keys(views).forEach(function (k) { var d = views[k].days; if (d) Object.keys(d).forEach(function (day) { if (day >= key) sec += d[day]; }); });
    return Math.round(sec / 60);
  }
  /* ---------- 강의 플레이어 ---------- */
  var curLec = null, player = null, pstate = null, nextTimer = null;
  var PL = KHS.player, fmtT = PL.fmtTime, LG = KHS.lecGrade;
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function lecView(l) {
    var key = "lec_" + l.id;
    var v = views[key] || { kind: "lec", ref: l.id, uid: me.uid, count: 0, first: new Date().toISOString(), done: false };
    views[key] = v; return v;
  }
  // 내 학습 기록: 켜 둔 시간·재생 시간·실제로 본 구간(넘긴 곳 제외)·마지막 위치
  function seenSecs(v) {
    var b = v.seen || "", c = 0; for (var k = 0; k < b.length; k++) if (b.charAt(k) === "1") c++;
    return v.dur ? Math.min(v.dur, c * 10) : c * 10;
  }
  function recCard(v) {
    var p = v.pct || 0;
    return '<div class="lrec-h"><div><p class="small muted">내 학습 기록</p><b>넘긴 부분은 빼고 본 만큼만 세요</b></div><span class="lrec-p">' + p + '%</span></div>' +
      '<span class="pbar lrec-bar"><i style="width:' + p + '%"></i></span>' +
      '<div class="lrec-g"><div><span>페이지 켜 둔 시간</span><b>' + fmtT(v.act || 0) + '</b></div><div><span>영상 재생 시간</span><b>' + fmtT(v.secs || 0) + '</b></div>' +
      '<div class="on"><span>실제로 본 구간</span><b>' + fmtT(seenSecs(v)) + '</b></div><div><span>마지막 위치</span><b>' + fmtT(v.pos || 0) + (v.dur ? ' / ' + fmtT(v.dur) : '') + '</b></div></div>' +
      '<p class="small muted" style="margin-top:10px">' + (v.secs ? '기록은 선생님도 함께 봐요. ' : '재생을 시작하면 기록이 쌓여요. ') + '카메라·마이크·키 입력은 기록하지 않아요.</p>';
  }
  function renderRec() { var bx = $("#lrec"); if (bx && pstate) bx.innerHTML = recCard(pstate.v); }
  function stopPlayer() {
    if (nextTimer) { clearInterval(nextTimer); nextTimer = null; }
    if (pstate && pstate.actTimer) { clearInterval(pstate.actTimer); pstate.actTimer = null; }
    if (pstate) { flushView(true); }
    if (player) { player.destroy(); player = null; }
    document.removeEventListener("visibilitychange", awayNote);
    pstate = null;
  }
  // 시청 기록 저장: 10초 칸 단위로 본 구간을 모아 시청률을 계산
  function flushView(force) {
    if (!pstate || !pstate.dirty) return;
    var now = Date.now();
    if (!force && now - pstate.savedAt < 15000) return;
    pstate.dirty = false; pstate.savedAt = now;
    S.saveView(pstate.v).catch(function () { pstate && (pstate.dirty = true); });
  }
  function onTick(t, dur, playing) {
    var st = pstate; if (!st) return;
    var v = st.v;
    if (dur > 0 && (!v.dur || Math.abs(v.dur - dur) > 2)) v.dur = Math.round(dur);
    if (!playing) st.lastT = null;
    if (playing) {
      var n = Math.max(1, Math.ceil((v.dur || dur || 1) / 10));
      var b = v.seen || ""; while (b.length < n) b += "0";
      var i = Math.min(n - 1, Math.floor(t / 10));
      // 이어서 재생된 구간이면 지난 확인 시점부터 지금까지 칸을 모두 채운다(배속 재생 대비)
      var from = i, rt = player && player.rate ? player.rate() : 1;
      if (st.lastT != null && t > st.lastT && t - st.lastT <= rt * 2.5 + 1) from = Math.min(i, Math.floor(st.lastT / 10));
      for (var q = from; q <= i; q++) if (b.charAt(q) !== "1") b = b.substr(0, q) + "1" + b.substr(q + 1);
      v.seen = b;
      var cnt = 0; for (var k = 0; k < b.length; k++) if (b.charAt(k) === "1") cnt++;
      v.pct = Math.max(v.pct || 0, Math.min(100, Math.round(cnt / n * 100))); // 예전 기록보다 내려가지 않게
      v.secs = (v.secs || 0) + 1;
      v.days = v.days || {}; var d = today(); v.days[d] = (v.days[d] || 0) + 1;
      v.pos = Math.floor(t); v.last = new Date().toISOString(); st.lastT = t;
      if (!v.done) v.max = Math.max(v.max || 0, Math.floor(t));
      var rr = player && player.rate ? player.rate() : 1; if (rr > (v.rmax || 1)) v.rmax = rr;
      st.dirty = true;
      if (!v.done && v.pct >= 90) { v.done = true; v.doneAt = v.last; st.dirty = true; flushView(true);
        U.toast(curLec.quiz && curLec.quiz.length ? "다 봤어요. 아래 확인 문제가 열렸어요" : "90% 넘게 봐서 '다 봄'으로 기록했어요"); renderQuizBox(); if ($("#locknote")) $("#locknote").hidden = true; }
      // 보충 학습: 설명 장면을 끝까지 보면 문제가 열린다
      if (st.fixWatch && t >= st.fixWatch.end - 1 && t <= st.fixWatch.end + 10) {
        var fw = st.fixWatch; st.fixWatch = null; v.fix = v.fix || { items: {} };
        (v.fix.items[fw.key] = v.fix.items[fw.key] || {}).watched = true; st.dirty = true; flushView(true);
        player.pause(); U.toast("이제 아래 보충 문제를 풀어요"); renderQuizBox(); var fb = document.querySelector('[data-fix="' + fw.key + '"]'); if (fb) fb.scrollIntoView({ block: "center" });
      } else if (st.fixWatch && Date.now() - st.fixWatch.since > 3000 && (t < st.fixWatch.from - 3 || t > st.fixWatch.end + 10)) st.fixWatch = null;
      // 구간 반복
      if (st.loopA != null && st.loopB != null && t >= st.loopB) player.seek(st.loopA);
      flushView(false);
    }
    var bar = $("#vstat");
    if (bar) bar.innerHTML = '<span class="pbar"><i style="width:' + (v.pct || 0) + '%"></i></span> 시청률 <b>' + (v.pct || 0) + '%</b>' + (v.done ? ' · 다 봄' : '') + ' · ' + fmtT(t) + (dur ? ' / ' + fmtT(dur) : '');
    // 지금 목차 강조
    var chs = st.chapters, cur = -1;
    for (var j = 0; j < chs.length; j++) if (t >= chs[j].t) cur = j;
    if (cur !== st.curCh) { st.curCh = cur; U.$$("#chtrack .chseg").forEach(function (b, idx) { b.className = "chseg" + (idx === cur ? " on" : ""); }); }
    chBar(t, dur);
    renderRec();
  }
  // 구간 막대: 구간마다 한 칸, 지금 위치 점. 커서를 올리거나 누르고 끌면 그 시각의 구간 제목이 뜨고, 눌러서 떼면 그 구간 처음으로 간다
  function chBar(t, dur) {
    var st = pstate, tr = $("#chtrack"); if (!st || !tr || !dur) return;
    st.chDur = dur;
    if (!st.chLaid) {
      var chs = st.chapters; st.chLaid = true;
      tr.innerHTML = chs.map(function (c, i) {
        var e = i + 1 < chs.length ? chs[i + 1].t : dur, l = Math.max(0, Math.min(100, c.t / dur * 100)), w = Math.max(0, Math.min(100 - l, (e - c.t) / dur * 100));
        return '<span class="chseg' + (i === st.curCh ? " on" : "") + '" style="left:' + l + '%;width:' + w + '%"></span>';
      }).join("");
      bindChBar();
    }
    var pos = $("#chpos"); if (pos) pos.style.left = Math.max(0, Math.min(100, t / dur * 100)) + "%";
  }
  function bindChBar() {
    var bar = $("#chbar"), tip = $("#chtip"); if (!bar || !tip) return;
    var dragging = false, last = null;
    function at(x) {
      var st = pstate, tr = $("#chtrack"); if (!st || !st.chDur || !tr) return null;
      var r = tr.getBoundingClientRect(), f = Math.max(0, Math.min(1, (x - r.left) / (r.width || 1)));
      var t = f * st.chDur, ch = null; st.chapters.forEach(function (c) { if (t >= c.t) ch = c; });
      return { t: t, f: f, ch: ch || st.chapters[0], w: r.width };
    }
    function show(x) {
      var a = at(x); if (!a || !a.ch) return; last = a;
      tip.innerHTML = '<b>' + fmtT(a.t) + '</b> ' + esc(a.ch.title) + (a.ch.sum ? '<span>' + esc(a.ch.sum) + '</span>' : '');
      tip.hidden = false;
      var tw = tip.offsetWidth || 200, px = a.f * a.w - tw / 2; tip.style.left = Math.max(0, Math.min(a.w - tw, px)) + "px";
    }
    function hide() { tip.hidden = true; }
    function go() { if (last && last.ch && player) player.seek(last.ch.t); }
    bar.addEventListener("mousemove", function (e) { show(e.clientX); });
    bar.addEventListener("mouseleave", hide);
    bar.addEventListener("click", function (e) { if (dragging) return; show(e.clientX); go(); });
    bar.addEventListener("touchstart", function (e) { dragging = true; if (e.touches[0]) show(e.touches[0].clientX); }, { passive: true });
    bar.addEventListener("touchmove", function (e) { if (dragging && e.touches[0]) { show(e.touches[0].clientX); e.preventDefault(); } }, { passive: false });
    bar.addEventListener("touchend", function (e) { if (!dragging) return; e.preventDefault(); go(); setTimeout(function () { dragging = false; hide(); }, 1200); });
  }
  function nextLecture(l) {
    var same = lectures.filter(function (x) { return x.series === l.series; });
    for (var i = 0; i < same.length - 1; i++) if (same[i].id === l.id) return same[i + 1];
    return null;
  }
  function openLecture(lid, startAt) {
    stopPlayer();
    curLec = null;
    lectures.forEach(function (l) { if (l.id === lid) curLec = l; });
    if (!curLec) return U.toast("이 강의는 아직 열 수 없어요");
    touch("lec", lid);
    renderLecture(startAt); window.scrollTo(0, 0);
  }
  var RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
  function renderLecture(startAt) {
    var l = curLec, v = lecView(l), vid = PL.videoId(l.videoUrl), file = l.videoFile || "";
    var has = !!(file || vid);
    var chapters = PL.parseChapters(l.chapters);
    var nxt = nextLecture(l), checks = l.checks || [];
    v.checks = v.checks || {};
    var preNeed = !!(l.pre && l.preRequired && !v.pre), lock = asgLock(l);
    var h = topbar() + '<main class="wrap narrow"><button class="btn ghost small" id="back" style="margin-top:12px">← 강의실</button>' +
      '<div class="detail-head"><span class="tag">' + esc(l.series) + '</span><h2>' + esc(l.title) + '</h2><p class="muted small">' + (l.minutes ? l.minutes + "분 · " : "") + U.fmtDate(l.at) + ' 올림</p></div>' + lecSteps(l, v);
    if (lock) {
      h += '<div class="qz lock"><b>① 주간 과제 먼저</b><p class="small muted" style="margin:6px 0 10px">이 강의는 주간 과제 <b>' + esc(lock.na.range ? "[" + lock.na.range + "] " : "") + esc(lock.na.title || "") + '</b>를 풀고 답을 입력해 한 번 채점해야 열려요. 강의는 여러분이 고른 답에서 출발해요.</p>' +
        (lock.a ? '<button class="btn primary" id="goasg">과제 풀러 가기</button>' : '<p class="small">과제가 아직 열리지 않았어요. 과제가 열리면 먼저 풀어 주세요.</p>') + '</div></main>';
      root.innerHTML = h; bindTop();
      $("#back").onclick = function () { tab = "learn"; renderMain(); };
      if ($("#goasg")) $("#goasg").onclick = function () { openTask(lock.na.id); };
      return;
    }
    if (preNeed) {
      h += preForm(l) + '</main>';
      root.innerHTML = h; bindTop();
      $("#back").onclick = function () { tab = "learn"; renderMain(); };
      bindPre(l, v); return;
    }
    h += '<div class="video" id="vbox">' + (has ? '<div id="yt"></div>' : '<div class="ph">강의 영상이 아직 등록되지 않았어요.<br>(선생님이 영상을 올리면 여기에서 재생돼요)</div>') + '</div>';
    if (has && chapters.length) h += '<div class="chbar" id="chbar"><div class="chtrack" id="chtrack"></div><i class="chpos" id="chpos"></i><div class="chtip" id="chtip" hidden></div></div>';
    if (has) {
      h += '<div class="vctl" id="vctl"><div class="vstat" id="vstat"><span class="pbar"><i style="width:' + (v.pct || 0) + '%"></i></span> 시청률 <b>' + (v.pct || 0) + '%</b>' + (v.done ? ' · 다 봄' : '') + '</div>';
      if (checks.length) h += '<div class="vrow" id="ckrow"></div>';
      if (file && l.firstLock && !v.done) h += '<p class="small muted" id="locknote" style="margin:2px 0 6px">처음 볼 때는 아직 안 본 곳으로 건너뛸 수 없어요. 다 보고 나면 자유롭게 돌려 볼 수 있어요.</p>';
      h += '<div class="vrow"><span class="small muted">배속</span>' + RATES.map(function (r) { return '<button class="chip" data-rate="' + r + '">' + r + '</button>'; }).join("") + '</div>' +
        '<div class="vrow"><span class="small muted">구간 반복</span><button class="chip" id="loopA">A 지점</button><button class="chip" id="loopB">B 지점</button><button class="chip" id="loopX" hidden>반복 끄기</button><span class="small muted" id="loopInfo"></span></div>' +
        '<div class="vrow"><button class="btn small" id="stuck">여기 이해 안 돼요</button><span class="small muted" id="stuckInfo">' + ((v.stuck || []).length ? '표시한 곳 ' + v.stuck.length + '개' : '누르면 지금 장면이 선생님께 표시돼요') + '</span></div></div>';
    }
    // 설명 구간 목록 대신: 영상 아래 구간 막대에 커서를 올리면(휴대폰은 누르고 끌면) 그 구간 제목이 뜬다
    if (has) h += '<div class="card lrec" id="lrec">' + recCard(v) + '</div>';
    if (l.note) h += '<div class="note">' + esc(l.note) + '</div>';
    var fl = (l.files || []).map(function (f) { return '<a class="btn small" href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + '</a>'; }).join("");
    if (fl) h += '<div class="files">' + fl + '</div>';
    if (l.pre) h += '<details class="card pv-again"><summary>작품 원문 다시 보기</summary>' + passageHtml(l.pre.passage) + '</details>';
    if ((l.quiz && l.quiz.length) || l.summary || l.write || l.pre) h += '<div id="qzbox"></div>';
    // 강의 노트
    h += '<h3 class="sub-title">내 노트 <span class="small muted">재생 시점이 함께 저장돼요</span></h3>' +
      '<div class="card" style="padding:14px 16px"><div style="display:flex;gap:8px"><input type="text" id="ntext" placeholder="' + (has ? '지금 장면에 메모 (Enter)' : '메모') + '" style="flex:1"><button class="btn small primary" id="nadd">저장</button></div>' +
      '<div id="nlist" class="notes"></div></div>';
    if (nxt) h += '<p class="small muted" style="margin-top:14px">다음 강의: <a href="#" id="gonext">' + esc(nxt.title) + '</a></p>';
    h += '<div class="stickybar">' + (v.done ? '<button class="btn" disabled>다 봤어요 · ' + U.fmtDate(v.doneAt) + '</button>' :
      '<button class="btn primary" id="lwatched"' + (has ? ' hidden' : '') + '>다 봤어요</button>') +
      '<button class="btn" id="lask">이 강의 질문하기</button></div></main>';
    root.innerHTML = h; bindTop();
    renderNotes(); renderChecks(); renderQuizBox();
    $("#back").onclick = function () { stopPlayer(); tab = "learn"; renderMain(); };
    if ($("#gonext")) $("#gonext").onclick = function (e) { e.preventDefault(); openLecture(nxt.id); };
    if ($("#lwatched")) $("#lwatched").onclick = function () { stopPlayer(); touch("lec", l.id, true).then(function () { U.toast("기록했어요"); renderLecture(); }); };
    $("#lask").onclick = function () {
      var t = player ? Math.floor(player.time()) : null;
      stopPlayer();
      askRef = { refType: "lecture", refId: l.id, refTitle: l.title, time: t }; tab = "qna"; renderMain(); window.scrollTo(0, 0);
    };
    $("#nadd").onclick = addNote;
    $("#ntext").onkeydown = function (e) { if (e.key === "Enter" || e.keyCode === 13) { e.preventDefault(); addNote(); } };
    if (!has) return;
    pstate = { v: v, dirty: false, savedAt: Date.now(), chapters: chapters, curCh: -2, loopA: null, loopB: null, ckOpen: false, shown: {} };
    pstate.actTimer = setInterval(function () {
      if (!pstate || document.hidden) return;
      pstate.v.act = (pstate.v.act || 0) + 1; pstate.dirty = true;
      if (!player || !player.playing || !player.playing()) renderRec(); // 멈춰 있을 때도 켜 둔 시간은 올라간다
      flushView(false);
    }, 1000);
    var savedRate = 1; try { savedRate = +localStorage.getItem("khs-rate") || 1; } catch (e) { /* 무시 */ }
    var resumeAt = startAt != null ? startAt : (v.pos > 15 && (!v.dur || v.pos < v.dur - 20) ? v.pos : 0);
    if (file) {
      if (l.firstLock && !v.done && resumeAt > (v.max || 0)) resumeAt = v.max || 0;
      $("#yt").innerHTML = '<div class="ph">영상을 불러오는 중…</div>';
      // 자막: 패키지에 들어 있는 글(captionsText)이 있으면 그걸 쓴다(저장소 주소는 브라우저가 자막으로 못 읽을 수 있음)
      var capUrl = l.captions || "";
      if (l.captionsText) { try { capUrl = URL.createObjectURL(new Blob([l.captionsText], { type: "text/vtt" })); } catch (e) { /* 무시 */ } }
      S.mediaUrl(file).then(function (src) { if (!pstate || curLec !== l) return; startFile(src); }, function () {
        $("#vbox").innerHTML = '<div class="ph">영상을 볼 권한이 없거나 불러오지 못했어요.<br>수강 승인이 끝났는지 확인하고 다시 열어 주세요.</div>';
      });
      function startFile(src) {
      player = PL.createVideo($("#yt"), src, {
        start: resumeAt, rate: savedRate, captions: capUrl,
        canSeekTo: function (t) { var vv = pstate && pstate.v; if (!vv || vv.done || !l.firstLock) return t; return Math.min(t, Math.max(vv.max || 0, player ? player.time() : 0) + 3); },
        onSeekBlocked: function () { if (!pstate) return; pstate.v.blocked = (pstate.v.blocked || 0) + 1; pstate.dirty = true; U.toast("처음 볼 때는 아직 안 본 곳으로 건너뛸 수 없어요"); },
        onHidden: function () { if (!pstate) return; pstate.v.away = (pstate.v.away || 0) + 1; pstate.dirty = true; pstate.wasAway = true; },
        onRate: function (r) { markRate(r); },
        onTick: onTick, onFast: onFast,
        onReady: function () { markRate(savedRate); if (resumeAt && startAt == null) showResume(resumeAt); },
        onEnded: function () { flushView(true); if (nxt && !(l.quiz && l.quiz.length)) autoNext(nxt); },
        onError: function () { $("#vbox").innerHTML = '<div class="ph">영상을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.</div>'; }
      });
      }
      document.addEventListener("visibilitychange", awayNote);
    } else {
      PL.load(6000).then(function (ok) {
        if (!pstate || curLec !== l) return;
        if (!ok) { // 플레이어 API를 못 불러오면 예전 방식
          $("#vbox").innerHTML = '<iframe src="' + U.youtubeEmbed(l.videoUrl) + (resumeAt ? "&start=" + resumeAt : "") + '" title="' + esc(l.title) + '" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>';
          if ($("#vctl")) $("#vctl").hidden = true;
          if ($("#lwatched")) $("#lwatched").hidden = false;
          U.$$("[data-ch]").forEach(function (b) { b.disabled = true; });
          pstate = null; return;
        }
        player = PL.create("yt", vid, {
          start: resumeAt, rate: savedRate, onTick: function (t, d, p) { onTick(t, d, p); onFast(t, p); },
          onReady: function () {
            markRate(savedRate);
            if (resumeAt && startAt == null) showResume(resumeAt);
          },
          onEnded: function () { flushView(true); if (nxt) autoNext(nxt); }
        });
      });
    }
    U.$$("[data-rate]").forEach(function (b) { b.onclick = function () { var r = +b.getAttribute("data-rate"); if (player) player.setRate(r); markRate(r); try { localStorage.setItem("khs-rate", r); } catch (e) { /* 무시 */ } }; });
    U.$$("[data-ch]").forEach(function (b) { b.onclick = function () { if (player) player.seek(chapters[+b.getAttribute("data-ch")].t); }; });
    $("#loopA").onclick = function () { if (!player) return; pstate.loopA = Math.floor(player.time()); pstate.loopB = null; loopInfo(); };
    $("#loopB").onclick = function () {
      if (!player || pstate.loopA == null) return U.toast("A 지점을 먼저 찍으세요");
      var t = Math.floor(player.time()); if (t <= pstate.loopA + 2) return U.toast("B 지점은 A보다 뒤여야 해요");
      pstate.loopB = t; loopInfo(); player.seek(pstate.loopA);
    };
    $("#loopX").onclick = function () { pstate.loopA = pstate.loopB = null; loopInfo(); };
    $("#stuck").onclick = function () {
      if (!player || !pstate) return;
      var t = Math.floor(player.time()), vv = pstate.v;
      vv.stuck = vv.stuck || [];
      if (vv.stuck.some(function (x) { return Math.abs(x.t - t) < 10; })) return U.toast("이 근처는 이미 표시했어요");
      vv.stuck.push({ t: t, at: new Date().toISOString() }); pstate.dirty = true; flushView(true);
      $("#stuckInfo").textContent = fmtT(t) + " 장면을 표시했어요 · 질문으로 자세히 물어봐도 좋아요";
    };
  }
  function awayNote() {
    if (!document.hidden && pstate && pstate.wasAway) { pstate.wasAway = false; U.toast("다른 화면으로 가서 영상을 멈췄어요. 재생을 눌러 이어 보세요"); }
  }
  // 영상 속 문제: 문항 직전에서 멈추고 답을 고르게 한다. 정답은 해설 장면이 나올 때 알려 준다
  function onFast(t, playing) {
    var st = pstate, l = curLec; if (!st || !l || !l.checks || st.ckOpen) return;
    var v = st.v;
    if (l.pre && v.pre) l.pre.items.forEach(function (it) {
      st.preShown = st.preShown || {};
      if (!st.preShown[it.n] && playing && t >= it.revealAt && t < it.revealAt + 20) {
        st.preShown[it.n] = true; var p = v.pre.picks[it.n];
        U.toast(it.n + "번 · 예습 때 고른 답 " + p + "번" + (p === it.answer ? ", 정답이에요" : " · 정답은 " + it.answer + "번이에요"));
      }
    });
    // 해설에서 정답이 나오는 순간: 주간 과제 첫 채점 때 고른 답을 알려 준다
    var na = l.needAssign, sb = na && na.reveal && subs[na.id];
    if (sb && sb.attempts && sb.attempts.length) na.reveal.forEach(function (r) {
      st.asgShown = st.asgShown || {};
      if (!st.asgShown[r.ln] && playing && t >= r.t && t < r.t + 20) {
        st.asgShown[r.ln] = true; var p = sb.attempts[0].answers[r.i];
        if (p) U.toast(r.ln + "번 · 과제 첫 채점 때 고른 답 " + p + "번" + (p === r.answer ? ", 정답이에요" : " · 정답은 " + r.answer + "번이에요"));
      }
    });
    for (var i = 0; i < l.checks.length; i++) {
      var c = l.checks[i], rec = v.checks[c.n];
      // 아직 못 푼 문제는 그 시점에 멈춘다 (다시 보기로 되감았다가 돌아와도 다시 열린다)
      if ((!rec || !LG.solvedOf(rec)) && playing && t >= c.t && t < c.t + 8) { openCheck(c); return; }
    }
  }
  function normAns(x) { return String(x || "").replace(/[\s.,·'"‘’“”()（）\[\]]/g, "").toLowerCase(); }
  // 영상 속 문제: 틀리면 힌트 → 다시 풀기 → 관련 설명 장면으로 되감아 다시 보기 → 다시 풀기 → 정답·해설
  function openCheck(c) {
    var st = pstate; if (!st || !player) return;
    st.ckOpen = true; player.pause(); if (player.exitFull) player.exitFull();
    var box = $("#vbox"); if (!box) return;
    var v = st.v, rec = v.checks[c.n] || { tries: [], at: new Date().toISOString() };
    if (!rec.tries) rec.tries = []; v.checks[c.n] = rec;
    var ov = document.createElement("div"); ov.className = "ck-card"; box.className += " ckwait";
    var opened = Date.now(), blank = c.type === "blank", N = curLec.checks.length;
    var wrongPicks = rec.tries.filter(function (x) { return !x.ok && x.a !== ""; }).map(function (x) { return +x.a; });
    var head = '<p class="small">' + (blank ? '판서 빈칸 ' : '영상 속 문제 ') + c.n + ' / ' + N + ' · ' + esc(c.concept || "") + (rec.tries.length ? ' · ' + (rec.tries.length + 1) + '번째 도전' : '') + '</p><b>' + esc(c.stem) + '</b>';
    var hintHtml = rec.tries.length && c.hint ? '<div class="ck-hint">힌트 · ' + esc(c.hint) + '</div>' : '';
    var body = blank ? '<div class="ck-fill"><span>' + esc(c.frame || "(　　　)").replace("(　　　)", '<input type="text" id="ckin" autocomplete="off" placeholder="직접 써 보세요">') + '</span></div>' :
      '<div class="ck-ch">' + c.choices.map(function (x, i) { var dis = wrongPicks.indexOf(i + 1) >= 0; return '<button data-pk="' + (i + 1) + '"' + (dis ? ' disabled class="no"' : '') + '><span>' + (i + 1) + '</span>' + esc(x) + '</button>'; }).join("") + '</div>';
    ov.innerHTML = '<div class="ck-in">' + head + '<div id="ckhint">' + hintHtml + '</div>' + body +
      '<div class="ck-act">' + (blank ? '<button class="btn primary small" id="ckgo">확인</button>' : '') + '<button class="btn small" id="ckskip">모르겠어요</button></div><div id="ckres"></div></div>';
    box.parentNode.insertBefore(ov, box.nextSibling);
    function close(play) { if (ov.parentNode) ov.parentNode.removeChild(ov); box.className = box.className.replace(" ckwait", ""); st.ckOpen = false; renderChecks(); if (play) player.play(); }
    function save() { st.dirty = true; flushView(true); }
    function finish(how) {
      rec.solved = how; rec.ok = !!rec.tries[0].ok; rec.revealed = true; rec.doneAt = new Date().toISOString(); save();
      var ok = how !== "shown";
      ov.querySelector(".ck-in").innerHTML = head + '<div class="ck-done ' + (ok ? "ok" : "no") + '"><b>' + (how === "first" ? "맞았어요!" : ok ? "이번엔 맞았어요!" : "정답을 확인해요") + '</b> 정답: <b>' + esc(blank ? c.answer : c.answer + "번 " + c.choices[c.answer - 1]) + '</b>' +
        (c.explain ? '<p>' + esc(c.explain) + '</p>' : '') + (how === "shown" ? '<p class="small muted">이 개념은 강의 끝에 보충 문제로 한 번 더 나올 수 있어요.</p>' : '') + '</div>' +
        '<div class="ck-act"><button class="btn primary small" id="ckgo">계속 보기</button></div>';
      $("#ckgo").onclick = function () { close(true); };
    }
    function answer(a) {
      var ms = Date.now() - opened;
      if (a !== "" && blank) { var j = LG.junk(a); if (j) { rec.junk = (rec.junk || 0) + 1; save(); $("#ckres").innerHTML = '<p class="small" style="color:#b3261e">' + j + '. 모르면 \'모르겠어요\'를 누르세요.</p>'; return; } }
      var ok = a !== "" && LG.checkOk(c, a);
      if (a !== "" && !ok && ms < (blank ? 1500 : 2500)) rec.rush = (rec.rush || 0) + 1;
      rec.tries.push({ a: a, ok: ok, ms: ms, at: new Date().toISOString() });
      var n = rec.tries.length;
      if (ok) return finish(n === 1 ? "first" : rec.rewound ? "rewind" : "hint");
      if (n === 1) { save(); close(false); return openCheck(c); }            // 힌트를 보고 다시
      if (n === 2 && c.reviewAt != null && !rec.rewound) {                    // 관련 설명 장면을 다시 보고 오기
        rec.rewound = true; save();
        ov.querySelector(".ck-in").innerHTML = head + '<div class="ck-done no"><b>아직 아니에요.</b> 관련 설명을 ' + fmtT(c.reviewAt) + '부터 다시 보고 와서 한 번 더 풀어요.</div><div class="ck-act"><button class="btn primary small" id="ckgo">▶ 설명 다시 보기</button></div>';
        $("#ckgo").onclick = function () { close(false); player.seek(c.reviewAt); player.play(); U.toast("다시 보고 나면 이 문제가 다시 나와요"); };
        return;
      }
      finish("shown");
    }
    if (blank) {
      var inp = $("#ckin"); setTimeout(function () { try { inp.focus(); } catch (e) { /* 무시 */ } }, 50);
      $("#ckgo").onclick = function () { answer(inp.value.trim()); };
      inp.onkeydown = function (e) { if (e.key === "Enter") answer(inp.value.trim()); };
    } else U.$$("[data-pk]", ov).forEach(function (b) { b.onclick = function () { answer(+b.getAttribute("data-pk")); }; });
    $("#ckskip").onclick = function () { answer(""); };
    ov.scrollIntoView({ block: "nearest" });
  }
  function renderChecks() {
    var row = $("#ckrow"), l = curLec; if (!row || !l.checks) return;
    var v = lecView(l);
    row.innerHTML = '<span class="small muted">' + "영상 속 문제" + '</span>' + l.checks.map(function (c) {
      var r = v.checks && v.checks[c.n], so = LG.solvedOf(r);
      return '<span class="ckdot' + (so ? (so === "first" || so === "hint" ? " ok" : " no") : r ? " on" : "") + '" title="' + esc((c.concept || "") + (so ? " · " + LG.SOLVED[so] : "")) + '">' + c.n + '</span>';
    }).join("") + '<span class="small muted">' + l.checks.filter(function (c) { return LG.solvedOf(v.checks && v.checks[c.n]); }).length + '/' + l.checks.length + ' 풀이</span>';
  }
  // 다 본 뒤 확인 문제, 3일 뒤 틀린 개념 복습
  function renderQuizBox() {
    var box = $("#qzbox"), l = curLec; if (!box || !l) return;
    var v = lecView(l), q = l.quiz || [];
    var ls = document.querySelector(".lsteps"); if (ls) ls.outerHTML = lecSteps(l, v);
    if (!v.done) {
      var opens = []; if (l.pre) opens.push("예습 채점과 해설"); if (l.summary) opens.push("핵심 정리 카드"); if (l.write) opens.push("한 줄 쓰기"); if (q.length) opens.push("확인 문제 " + q.length + "개");
      box.innerHTML = '<div class="qz lock"><b>③ 정리·확인</b><p class="small muted">영상을 끝까지 보면 열려요: ' + opens.join(" · ") + '</p></div>'; return;
    }
    var before = gradeCard(l, v) + fixBox(l, v) + preResult(l, v) + summaryCards(l) + writeBox(l, v);
    if (!q.length) { box.innerHTML = before; bindAfter(box, l, v); return; }
    if (!v.quiz) { quizForm(box, q, "quiz", before); bindAfter(box, l, v); return; }
    var res = before + resultHtml(q, v.quiz, "확인 문제 결과");
    if (reviewDue(l, v)) { quizForm(box, q.filter(function (k) { return v.quiz.wrong.indexOf(k.id) >= 0; }), "review", res); bindAfter(box, l, v); return; }
    if (v.review) res += resultHtml(q.filter(function (k) { return v.quiz.wrong.indexOf(k.id) >= 0; }), v.review, "3일 뒤 복습 결과");
    else if (v.quiz.wrong.length) res += '<p class="small muted" style="margin-top:10px">틀린 개념은 ' + U.fmtDate(new Date(new Date(v.quiz.at).getTime() + 3 * DAY).toISOString()) + '에 복습 퀴즈로 다시 나와요.</p>';
    box.innerHTML = res; bindQzSeek(box); bindAfter(box, l, v);
  }
  // ---- 단계 표시 · 예습 · 정리 카드 · 한 줄 쓰기 ----
  function lecSteps(l, v) {
    if (!l.pre && !l.summary && !l.write && !l.needAssign) return "";
    var after = (!l.quiz || !l.quiz.length || v.quiz) && (!l.write || v.write), lk = asgLock(l);
    var first = l.pre ? ["① 예습", v.pre ? "done" : "now"] : l.needAssign ? ["① 주간 과제", lk ? "now" : "done"] : ["", "skip"];
    var st = [first, ["② 영상", v.done ? "done" : (!lk && (!l.pre || v.pre) ? "now" : "")], ["③ 정리·확인", v.done ? (after ? "done" : "now") : ""]];
    return '<div class="lsteps">' + st.filter(function (x) { return x[1] !== "skip"; }).map(function (x) { return '<span class="' + x[1] + '">' + (x[1] === "done" ? "✓ " : "") + x[0] + '</span>'; }).join('<i></i>') + '</div>';
  }
  function passageHtml(ps) {
    return '<div class="pv">' + (ps || []).map(function (p) { return '<div class="pv-col"><h4>' + esc(p.label) + '</h4><div class="pv-t">' + p.html + '</div></div>'; }).join("") + '</div>';
  }
  function preForm(l) {
    return '<div class="qz"><b>① 예습 · 작품을 읽고 먼저 풀어요</b><p class="small muted">' + l.pre.items.length + '문항이에요. 채점은 영상에서 선생님 설명과 함께 해요. 제출하면 영상이 열려요.</p>' +
      passageHtml(l.pre.passage) + l.pre.items.map(function (it) {
        return '<div class="qz-it"><p><span class="tag">' + esc(it.concept) + '</span><b>' + esc(it.n) + '.</b> ' + esc(it.stem) + '</p>' +
          (it.view ? '<div class="pv-view">' + it.view + '</div>' : '') + '<div class="qz-ch">' +
          it.choices.map(function (c, j) { return '<label><input type="radio" name="pre_' + it.n + '" value="' + (j + 1) + '"> <span>' + "①②③④⑤".charAt(j) + '</span> ' + esc(c) + '</label>'; }).join("") + '</div></div>';
      }).join("") + '<button class="btn primary" id="prego">예습 제출하고 영상 보기</button></div>';
  }
  var preOpened = 0;
  function bindPre(l, v) {
    preOpened = Date.now();
    $("#prego").onclick = function () {
      var picks = {}, miss = 0;
      l.pre.items.forEach(function (it) { var c = document.querySelector('input[name="pre_' + it.n + '"]:checked'); if (c) picks[it.n] = +c.value; else miss++; });
      if (miss) return U.toast("아직 안 고른 문항이 " + miss + "개 있어요");
      var score = l.pre.items.filter(function (it) { return picks[it.n] === it.answer; }).length;
      v.pre = { picks: picks, score: score, at: new Date().toISOString(), secs: preOpened ? Math.round((Date.now() - preOpened) / 1000) : null };
      if (!v.first) v.first = v.pre.at;
      S.saveView(v).then(function () { U.toast("예습을 제출했어요. 이제 영상을 보며 확인해요"); renderLecture(); window.scrollTo(0, 0); }, function (e) { U.toast("저장 실패: " + e.message); });
    };
  }
  function preResult(l, v) {
    if (!l.pre || !v.pre) return "";
    return '<div class="qz"><b>예습 결과 · ' + v.pre.score + ' / ' + l.pre.items.length + '</b>' + l.pre.items.map(function (it) {
      var p = v.pre.picks[it.n], ok = p === it.answer;
      return '<div class="qz-it ' + (ok ? "ok" : "no") + '"><p><b>' + esc(it.n) + '번 ' + (ok ? "○" : "✕") + '</b> ' + esc(it.stem) + '</p>' +
        '<p class="small">' + (ok ? "" : "내 답 " + "①②③④⑤".charAt(p - 1) + " · ") + '정답 ' + "①②③④⑤".charAt(it.answer - 1) + '</p>' +
        (it.explain ? '<details><summary class="small">선지별 해설</summary><ol class="small muted ex">' + it.explain.map(function (e, j) { return '<li' + (j + 1 === it.answer ? ' class="a"' : '') + '>' + esc(e) + '</li>'; }).join("") + '</ol></details>' : '') +
        (!ok && it.t != null ? '<button class="chip" data-qzt="' + it.t + '">▶ ' + fmtT(it.t) + ' 설명 다시 보기</button>' : '') + '</div>';
    }).join("") + '</div>';
  }
  function summaryCards(l) {
    if (!l.summary) return "";
    return '<div class="sumc">' + l.summary.map(function (c) { return '<div><b>' + esc(c.title) + '</b><p>' + esc(c.body) + '</p></div>'; }).join("") + '</div>';
  }
  function writeBox(l, v) {
    if (!l.write) return "";
    var w = v.write, auto = l.write.keys && l.write.keys.length;
    var chk = function (wc) { return '<div class="wchk">' + wc.items.map(function (x) { return '<span class="' + (x.ok ? "ok" : "no") + '">' + (x.ok ? "✓ " : "✕ ") + esc(x.label) + '</span>'; }).join("") + '</div>'; };
    var form = function (title, note, val) { return '<div class="qz"><b>' + title + '</b><p style="margin:6px 0 8px">' + esc(l.write.prompt) + '</p>' + (note || '') + '<textarea id="wtext" rows="3" placeholder="내 말로 한두 문장">' + esc(val || "") + '</textarea><button class="btn primary" id="wgo">' + (w ? "고쳐 쓴 답 제출" : "제출하기") + '</button></div>'; };
    if (!w) return form("한 줄 쓰기", auto ? '<p class="small muted">제출하면 핵심이 들어갔는지 바로 점검해 줘요.</p>' : '');
    var wc = w.auto;
    if (auto && wc && !wc.all && !w.redo) return form("한 줄 쓰기 · 고쳐 쓰기 한 번", chk(wc) + '<p class="small" style="margin:6px 0">✕ 표시한 것을 넣어서 한 번 더 써 보세요.</p>', w.text);
    var fb = w.fb;
    return '<div class="qz"><b>한 줄 쓰기</b><p class="small muted" style="margin:6px 0">' + esc(l.write.prompt) + '</p>' +
      '<div class="wmine"><span class="small muted">내 답' + (w.redo ? ' (고쳐 씀)' : '') + '</span><p>' + esc(w.text) + '</p>' + (wc ? chk(wc) : '') + '</div>' +
      '<div class="wmodel"><span class="small muted">모범 답안</span><p>' + esc(l.write.model) + '</p></div>' +
      (fb ? '<div class="wfb"><span class="small">선생님 ' + (fb.ok ? "✓ 확인" : "다시 써 보자") + '</span>' + (fb.comment ? '<p>' + esc(fb.comment) + '</p>' : '') + '</div>' : '') + '</div>';
  }
  // 학습 점검 카드: 자동으로 매긴 충실도와 그 이유
  function gradeCard(l, v) {
    var gr = LG.grade(l, v); if (!gr) return "";
    var P = gr.parts, bar = function (name, val, max) { return val == null ? "" : '<div class="cbar"><span>' + name + '</span><i><b style="width:' + Math.round(val / max * 100) + '%" class="' + (val / max < 0.6 ? "lo" : val / max < 0.8 ? "mid" : "") + '"></b></i><em>' + val + '/' + max + '</em></div>'; };
    return '<div class="qz grade g' + (gr.g === "상" ? 3 : gr.g === "중" ? 2 : 1) + '"><b>이번 강의 학습 점검 · ' + gr.g + (gr.needFix && gr.fixDone ? ' (보충 완료)' : '') + '</b>' +
      '<div class="cbars" style="margin:8px 0">' + bar("스스로 이해", P.und, 30) + bar("확인 문제", P.quiz, 30) + bar("한 줄 쓰기", P.write, 15) + bar("성실하게", P.care, 25) + '</div>' +
      (gr.good.length ? '<p class="small">잘한 점: ' + gr.good.map(esc).join(" · ") + '</p>' : '') +
      (gr.why.length ? '<p class="small" style="color:#b3261e">' + (gr.needFix && !gr.fixDone ? '보충이 필요한 이유: ' : '아쉬운 점: ') + gr.why.map(esc).join(" · ") + '</p>' : '') + '</div>';
  }
  // 보충 학습: 틀린 개념의 설명 장면을 다시 보고(끝까지 봐야 열림) 같은 개념 문제를 다시 푼다
  function fixBox(l, v) {
    var gr = LG.grade(l, v); if (!gr || !gr.needFix) return "";
    var f = v.fix || { items: {} }, items = gr.fix;
    if (f.done) return '<div class="qz"><b>보충 학습 끝 · ' + (items.length - (f.wrong || 0)) + ' / ' + items.length + '</b><p class="small muted">' + U.fmtDate(f.at) + '에 마쳤어요.' + (f.wrong ? ' 끝내 틀린 개념은 선생님께도 알려 드렸어요.' : '') + '</p></div>';
    return '<div class="qz fix"><b>보충 학습 · 이것만 하면 마무리돼요</b><p class="small muted">설명 장면을 끝까지 다시 보면 문제가 열려요. 두 번 안에 맞히면 돼요.</p>' + items.map(function (it, i) {
      var r = f.items[it.key] || {}, w = pstate && pstate.fixWatch && pstate.fixWatch.key === it.key;
      var h = '<div class="qz-it ' + (r.done ? (r.ok ? "ok" : "no") : "") + '" data-fix="' + it.key + '"><p><span class="tag">' + esc(it.concept) + '</span>' + (i + 1) + '. ' + esc(it.stem) + '</p>';
      if (r.done) return h + '<p class="small">' + (r.ok ? "○ 맞았어요" : "✕ 정답: " + esc(it.kind === "blank" ? it.answer : it.answer + "번 " + it.choices[it.answer - 1])) + '</p>' + (it.explain ? '<p class="small muted">' + esc(it.explain) + '</p>' : '') + '</div>';
      if (!r.watched) return h + '<button class="btn small' + (w ? '' : ' primary') + '" data-fixw="' + it.key + '">' + (w ? '보는 중… ' : '▶ ') + fmtT(it.t) + '부터 ' + it.dur + '초 다시 보기</button></div>';
      h += it.kind === "blank" ? '<div class="ck-fill"><span>' + esc(it.frame || "(　　　)").replace("(　　　)", '<input type="text" data-fixin="' + it.key + '" autocomplete="off">') + '</span></div>' :
        '<div class="qz-ch">' + it.choices.map(function (c, j) { return '<label><input type="radio" name="fx_' + it.key + '" value="' + (j + 1) + '"' + ((r.picks || []).indexOf(j + 1) >= 0 ? ' disabled' : '') + '> <span>' + (j + 1) + '</span> ' + esc(c) + '</label>'; }).join("") + '</div>';
      return h + (r.tries ? '<p class="small" style="color:#b3261e">한 번 더! 마지막 기회예요.</p>' : '') + '<button class="btn small primary" data-fixgo="' + it.key + '">확인</button></div>';
    }).join("") + '</div>';
  }
  function bindFix(box, l, v) {
    var gr = LG.grade(l, v); if (!gr || !gr.needFix) return;
    var items = {}; gr.fix.forEach(function (it) { items[it.key] = it; });
    v.fix = v.fix || { items: {} };
    U.$$("[data-fixw]", box).forEach(function (b) { b.onclick = function () {
      var it = items[b.getAttribute("data-fixw")]; if (!player || !pstate) return;
      pstate.fixWatch = { key: it.key, end: it.t + it.dur, from: it.t, since: Date.now() }; player.seek(it.t); player.play(); window.scrollTo(0, 0);
      U.toast("끝까지 보면 문제가 열려요");
    }; });
    U.$$("[data-fixgo]", box).forEach(function (b) { b.onclick = function () {
      var it = items[b.getAttribute("data-fixgo")], r = v.fix.items[it.key] = v.fix.items[it.key] || {}, a;
      if (it.kind === "blank") { a = (box.querySelector('[data-fixin="' + it.key + '"]') || {}).value || ""; var j = LG.junk(a); if (j) return U.toast(j); }
      else { var c = box.querySelector('input[name="fx_' + it.key + '"]:checked'); if (!c) return U.toast("답을 고르세요"); a = +c.value; }
      var ok = it.kind === "blank" ? LG.blankOk(it, a) : a === it.answer;
      r.tries = (r.tries || 0) + 1;
      if (!ok && it.kind !== "blank") { r.picks = r.picks || []; r.picks.push(a); }
      if (ok || r.tries >= 2) { r.done = true; r.ok = ok; }
      var all = gr.fix.every(function (x) { return v.fix.items[x.key] && v.fix.items[x.key].done; });
      if (all) { v.fix.done = true; v.fix.at = new Date().toISOString(); v.fix.wrong = gr.fix.filter(function (x) { return !v.fix.items[x.key].ok; }).length; }
      S.saveView(v); U.toast(ok ? "맞았어요" : r.done ? "정답과 해설을 확인해요" : "아쉬워요. 한 번 더!"); renderQuizBox();
    }; });
  }
  function bindAfter(box, l, v) {
    bindQzSeek(box); bindFix(box, l, v);
    if ($("#wgo")) $("#wgo").onclick = function () {
      var t = $("#wtext").value.trim(); if (t.length < 8) return U.toast("한 문장 이상 써 주세요");
      if (LG.junk(t)) return U.toast(LG.junk(t));
      var prev = v.write;
      v.write = { text: t, at: new Date().toISOString(), auto: l.write.keys ? LG.writeCheck(l.write, t) : null };
      if (prev) { v.write.redo = true; v.write.first = prev.text; if (prev.fb) v.write.fb = prev.fb; }
      S.saveView(v).then(function () { renderQuizBox(); }, function (e) { U.toast("저장 실패: " + e.message); });
    };
  }
  function quizForm(box, items, kind, before) {
    var h = (before || "") + '<div class="qz"><b>' + (kind === "review" ? "복습 퀴즈 · 3일 전에 틀린 개념" : "확인 문제") + '</b><p class="small muted">' + (kind === "review" ? "한 번 더 풀어 보고 오래 기억해요." : "오늘 개념을 새 예로 확인해요. 다 고르고 채점을 누르세요.") + '</p>' +
      items.map(function (k, i) {
        return '<div class="qz-it" data-qid="' + k.id + '"><p><span class="tag">' + esc(k.concept) + '</span>' + (i + 1) + '. ' + esc(k.stem) + '</p><div class="qz-ch">' +
          k.choices.map(function (c, j) { return '<label><input type="radio" name="qz_' + k.id + '" value="' + (j + 1) + '"> <span>' + (j + 1) + '</span> ' + esc(c) + '</label>'; }).join("") + '</div></div>';
      }).join("") + '<button class="btn primary" id="qzgo">채점하기</button></div>';
    box.innerHTML = h; bindQzSeek(box);
    $("#qzgo").onclick = function () {
      var picks = {}, miss = 0;
      items.forEach(function (k) { var c = box.querySelector('input[name="qz_' + k.id + '"]:checked'); if (c) picks[k.id] = +c.value; else miss++; });
      if (miss) return U.toast("아직 안 고른 문제가 " + miss + "개 있어요");
      var wrong = items.filter(function (k) { return picks[k.id] !== k.answer; }).map(function (k) { return k.id; });
      var v = lecView(curLec), rec = { picks: picks, score: items.length - wrong.length, wrong: wrong, at: new Date().toISOString() };
      if (kind === "review") v.review = rec; else v.quiz = rec;
      S.saveView(v).then(function () { U.toast(rec.score + " / " + items.length + " 맞혔어요"); });
      renderQuizBox(); box.scrollIntoView({ block: "start" });
    };
  }
  function resultHtml(items, rec, title) {
    return '<div class="qz"><b>' + title + ' · ' + rec.score + ' / ' + items.length + '</b>' + items.map(function (k, i) {
      var p = rec.picks[k.id], ok = p === k.answer;
      return '<div class="qz-it ' + (ok ? "ok" : "no") + '"><p><span class="tag">' + esc(k.concept) + '</span>' + (i + 1) + '. ' + esc(k.stem) + ' <b>' + (ok ? "○" : "✕") + '</b></p>' +
        '<p class="small">' + (ok ? "" : "내 답 " + p + "번 · ") + '정답 ' + k.answer + '번 ' + esc(k.choices[k.answer - 1]) + '</p>' +
        '<p class="small muted">' + esc(k.explain || "") + '</p>' + (!ok && k.t != null ? '<button class="chip" data-qzt="' + k.t + '">▶ ' + fmtT(k.t) + ' 설명 다시 보기</button>' : '') + '</div>';
    }).join("") + '</div>';
  }
  function bindQzSeek(box) {
    U.$$("[data-qzt]", box).forEach(function (b) { b.onclick = function () { if (player) { player.seek(+b.getAttribute("data-qzt")); window.scrollTo(0, 0); } }; });
  }
  function markRate(r) { U.$$("[data-rate]").forEach(function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-rate") === +r ? "true" : "false"); }); }
  function loopInfo() {
    var st = pstate; if (!st) return;
    $("#loopInfo").textContent = st.loopA != null ? fmtT(st.loopA) + (st.loopB != null ? " ~ " + fmtT(st.loopB) + " 반복 중" : " ~ ?") : "";
    $("#loopX").hidden = st.loopA == null;
  }
  function showResume(t) {
    var el = document.createElement("div"); el.className = "resume";
    el.innerHTML = fmtT(t) + '부터 이어서 재생해요 <button class="chip" id="fromStart">처음부터</button>';
    var box = $("#vctl"); if (box) box.insertBefore(el, box.firstChild);
    $("#fromStart").onclick = function () { if (player) player.seek(0); el.parentNode.removeChild(el); };
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 12000);
  }
  function autoNext(nxt) {
    var box = $("#vbox"); if (!box) return;
    var ov = document.createElement("div"); ov.className = "next-ov";
    var n = 5;
    ov.innerHTML = '<p class="small">다음 강의</p><b>' + esc(nxt.title) + '</b><p class="small" id="nxc">5초 뒤 재생</p><div style="display:flex;gap:8px;justify-content:center;margin-top:10px"><button class="btn small primary" id="nxgo">바로 보기</button><button class="btn small" id="nxno">취소</button></div>';
    box.appendChild(ov);
    if (nextTimer) clearInterval(nextTimer);
    nextTimer = setInterval(function () {
      if (!ov.parentNode) { clearInterval(nextTimer); nextTimer = null; return; }
      n--; if ($("#nxc")) $("#nxc").textContent = n + "초 뒤 재생";
      if (n <= 0) { clearInterval(nextTimer); nextTimer = null; openLecture(nxt.id); }
    }, 1000);
    $("#nxgo").onclick = function () { clearInterval(nextTimer); nextTimer = null; openLecture(nxt.id); };
    $("#nxno").onclick = function () { clearInterval(nextTimer); nextTimer = null; ov.parentNode.removeChild(ov); };
  }
  function renderNotes() {
    var v = lecView(curLec), list = (v.notes || []).slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    $("#nlist").innerHTML = list.length ? list.map(function (n, i) {
      return '<div class="nrow">' + (n.t != null ? '<button class="chip" data-nt="' + n.t + '">' + fmtT(n.t) + '</button>' : '') + '<span>' + esc(n.text) + '</span><button class="x" data-nd="' + i + '" aria-label="메모 지우기">×</button></div>';
    }).join("") : '<p class="small muted" style="margin-top:8px">아직 메모가 없어요.</p>';
    U.$$("[data-nt]").forEach(function (b) { b.onclick = function () { if (player) player.seek(+b.getAttribute("data-nt")); }; });
    U.$$("[data-nd]").forEach(function (b) { b.onclick = function () {
      var target = list[+b.getAttribute("data-nd")]; v.notes = (v.notes || []).filter(function (x) { return x !== target; });
      S.saveView(v); renderNotes(); }; });
  }
  function addNote() {
    var text = $("#ntext").value.trim(); if (!text) return;
    var v = lecView(curLec);
    v.notes = v.notes || [];
    v.notes.push({ t: player ? Math.floor(player.time()) : null, text: text, at: new Date().toISOString() });
    $("#ntext").value = "";
    S.saveView(v).then(function () { U.toast("메모했어요"); });
    renderNotes();
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) flushView(true); });
  window.addEventListener("pagehide", function () { flushView(true); });

  /* ---------- 질문 ---------- */
  var askRef = null, qTime = null;
  var QTAG = { "개념": 1, "지문 이해": 1, "선지 판단": 1, "풀이 시간": 1, "학습 방법": 1, "기타": 1 };
  function renderQna() {
    var opts = '<option value="free|">자유 질문</option>' +
      assignments.map(function (a) { return '<option value="assignment|' + a.id + '">과제 · ' + esc(a.title) + '</option>'; }).join("") +
      lectures.map(function (l) { return '<option value="lecture|' + l.id + '">강의 · ' + esc(l.title) + '</option>'; }).join("");
    var h = '<div class="card" id="qform"><h3 style="font-size:1.05rem">질문하기</h3>' +
      '<div class="grid2"><div class="field"><label for="qref">어디에 대한 질문?</label><select id="qref">' + opts + '</select></div>' +
      '<div class="field"><label for="qnum">문항 번호 (있으면)</label><input type="text" id="qnum" placeholder="예: 14"></div></div>' +
      '<div class="field"><label for="qtext">질문 <span class="req">*</span></label><span class="hint">어디까지 생각했는지 같이 쓰면 답이 더 정확해져요.</span><textarea id="qtext" placeholder="예: ③이 3문단 내용과 같은 말 같은데 왜 틀렸나요? 저는 ○○라고 읽었어요."></textarea></div>' +
      '<div class="field"><label for="qlink">사진 링크 (선택)</label><span class="hint">풀이 사진을 구글 드라이브에 올리고 공유 링크를 붙여 넣으세요.</span><input type="url" id="qlink"></div>' +
      '<button class="btn primary" id="qsend">질문 올리기</button></div>';
    h += '<h2 class="sec-title">내 질문 ' + myQs.length + '개</h2>';
    h += myQs.length ? '<div class="list">' + myQs.map(function (q) {
      return '<div class="card qa' + (q.status === "answered" && !q.seen ? " fresh" : "") + '"><div class="small muted">' + esc(q.refTitle || "자유 질문") + (q.qnum ? " · " + esc(q.qnum) + "번" : "") +
        (q.time != null ? ' · <a href="#" data-qlec="' + esc(q.refId) + '" data-qt="' + q.time + '">▶ ' + KHS.player.fmtTime(q.time) + '</a>' : "") + ' · ' + U.fmtDate(q.at, true) + '</div>' +
        '<p class="q">' + esc(q.text) + '</p>' + (q.status === "answered" ? '<div class="a"><b>선생님</b> <span class="small muted">' + U.fmtDate(q.answer.at, true) + '</span><p>' + esc(q.answer.text) + '</p></div>' :
        '<p class="small muted" style="margin-top:8px"><span class="pill progress">답변 기다리는 중</span></p>') + '</div>';
    }).join("") + '</div>' : '<div class="empty">아직 올린 질문이 없어요.</div>';
    h += '<h2 class="sec-title">모두의 질문</h2><p class="small muted" style="margin:-6px 0 12px">다른 학생에게도 도움이 될 질문을 선생님이 이름을 빼고 공개해요.</p>';
    h += faq.length ? '<div class="list">' + faq.map(function (f) {
      return '<details class="card faq"><summary><span class="tag">' + esc(f.tag || "") + '</span>' + esc(f.q) + '</summary><div class="small muted" style="margin-top:6px">' + esc(f.refTitle || "") + '</div><p style="margin-top:8px;white-space:pre-wrap">' + esc(f.a) + '</p></details>';
    }).join("") + '</div>' : '<div class="empty">공개된 질문이 아직 없어요.</div>';
    return h;
  }
  function bindQna() {
    qTime = null;
    if (askRef) {
      var sel = $("#qref"); sel.value = askRef.refType + "|" + askRef.refId; if (askRef.qnum) $("#qnum").value = askRef.qnum;
      if (askRef.time != null) { qTime = askRef.time; var hint = document.createElement("p"); hint.className = "small muted"; hint.style.marginTop = "6px"; hint.textContent = "강의 " + KHS.player.fmtTime(qTime) + " 장면에서 보내는 질문이에요. 선생님이 그 장면을 바로 볼 수 있어요."; $("#qref").parentNode.appendChild(hint); }
      $("#qtext").focus(); askRef = null;
    }
    // 새 답변 확인 표시
    var unseen = myQs.filter(function (q) { return q.status === "answered" && !q.seen; });
    unseen.forEach(function (q) { q.seen = true; });
    try { var seen = JSON.parse(localStorage.getItem("khs-seen-" + me.uid) || "{}"); unseen.forEach(function (q) { seen[q.id] = 1; }); localStorage.setItem("khs-seen-" + me.uid, JSON.stringify(seen)); } catch (e) { /* 무시 */ }
    U.$$("[data-qlec]").forEach(function (a) { a.onclick = function (e) { e.preventDefault(); openLecture(a.getAttribute("data-qlec"), +a.getAttribute("data-qt")); }; });
    $("#qsend").onclick = function () {
      var text = $("#qtext").value.trim();
      if (text.length < 5) return U.toast("질문을 조금 더 자세히 써 주세요");
      var ref = $("#qref").value.split("|"), title = "";
      if (ref[0] === "assignment") assignments.forEach(function (a) { if (a.id === ref[1]) title = a.title; });
      if (ref[0] === "lecture") lectures.forEach(function (l) { if (l.id === ref[1]) title = l.title; });
      var q = { uid: me.uid, name: me.name, classId: (me.classIds || [])[0] || "", refType: ref[0], refId: ref[1], refTitle: title,
        qnum: $("#qnum").value.trim(), text: text, link: $("#qlink").value.trim(), at: new Date().toISOString(), status: "open" };
      if (qTime != null && ref[0] === "lecture") q.time = qTime;
      $("#qsend").disabled = true;
      S.saveQuestion(q).then(function () { U.toast("질문을 올렸어요"); return loadAll(); }).then(renderMain, function (e) { $("#qsend").disabled = false; U.toast("저장 실패: " + e.message); });
    };
  }
  function markSeen() {
    try { var seen = JSON.parse(localStorage.getItem("khs-seen-" + me.uid) || "{}"); myQs.forEach(function (q) { if (seen[q.id]) q.seen = true; }); } catch (e) { /* 무시 */ }
  }

  /* ---------- 상담 ---------- */
  var TOPICS = ["학습 방법", "성적·점수", "진도·과제 일정", "입시·진로", "기타"];
  function renderTalk() {
    var h = '<div class="chat" id="chat">';
    if (!msgs.length) h += '<div class="empty">선생님께 하고 싶은 말이나 상담 신청을 남겨 주세요.<br>과제 마감 조정, 공부 방법, 입시 고민 무엇이든 괜찮아요.</div>';
    msgs.forEach(function (m) {
      h += '<div class="bubble ' + (m.from === "teacher" ? "them" : "me") + '">' + (m.kind === "request" ? '<div class="req-head">상담 신청 · ' + esc(m.topic) + (m.slots ? " · 희망 " + esc(m.slots) : "") + '</div>' : "") +
        '<p>' + esc(m.text) + '</p><span class="t">' + (m.from === "teacher" ? "선생님 · " : "") + U.fmtDate(m.at, true) + '</span></div>';
    });
    h += '</div><div class="card" style="margin-top:16px"><div class="checks"><label><input type="checkbox" id="isreq"> 상담 신청으로 보내기</label></div>' +
      '<div id="reqf" hidden><div class="grid2"><div class="field"><label for="topic">주제</label><select id="topic">' + TOPICS.map(function (t) { return "<option>" + t + "</option>"; }).join("") + '</select></div>' +
      '<div class="field"><label for="slots">편한 시간</label><input type="text" id="slots" placeholder="예: 토요일 오후, 평일 밤 10시 뒤"></div></div></div>' +
      '<div class="field"><label for="mtext">메시지</label><textarea id="mtext" placeholder="선생님께 보낼 내용"></textarea></div><button class="btn primary" id="msend">보내기</button>' +
      '<p class="small muted" style="margin-top:8px">선생님이 확인하면 여기에 답장이 와요.</p></div>';
    return h;
  }
  function bindTalk() {
    $("#isreq").onchange = function () { $("#reqf").hidden = !this.checked; };
    var c = $("#chat"); if (c && c.lastElementChild) c.lastElementChild.scrollIntoView({ block: "nearest" });
    var now = new Date().toISOString();
    if (unreadTalk() || !thread) { thread = thread || { uid: me.uid, name: me.name }; thread.studentReadAt = now; S.saveThread({ uid: me.uid, name: me.name, studentReadAt: now }).catch(function () {}); }
    $("#msend").onclick = function () {
      var text = $("#mtext").value.trim(); if (!text) return U.toast("내용을 써 주세요");
      var req = $("#isreq").checked, at = new Date().toISOString();
      var m = { uid: me.uid, from: "student", kind: req ? "request" : "msg", text: text, at: at };
      if (req) { m.topic = $("#topic").value; m.slots = $("#slots").value.trim(); }
      $("#msend").disabled = true;
      S.sendMessage(m).then(function () {
        var t = { uid: me.uid, name: me.name, lastAt: at, lastFrom: "student", studentReadAt: at }; if (req) t.open = true;
        return S.saveThread(t);
      }).then(function () { U.toast(req ? "상담을 신청했어요" : "보냈어요"); return loadAll(); }).then(renderMain, function (e) { $("#msend").disabled = false; U.toast("보내지 못했어요: " + e.message); });
    };
  }
  var ICON = {
    todo: '<path d="M4 6h10M4 12h10M4 18h7"/><path d="M17 15l2 2 4-4"/>',
    learn: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M10 9l5 2.5-5 2.5z"/><path d="M8 21h8"/>',
    qna: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.2 2.4c-.5.2-.7.6-.7 1.1v.5"/><path d="M12 16.5h.01"/>',
    talk: '<path d="M4 5h16v10H9l-5 4z"/>',
    rec: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
  };
  // 탭은 셋(오늘 할 일·강의·자료·선생님께). 강의·자료 안에 강의 영상·교재/내 기록, 선생님께 안에 질문/상담
  var lastSub = {};
  function seg() {
    var g = tab === "learn" || tab === "rec" ? [["learn", "강의 영상·교재"], ["rec", "내 기록"]] : tab === "qna" || tab === "talk" ? [["qna", "질문" + (newAnswers() ? " ●" : "")], ["talk", "상담" + (unreadTalk() ? " ●" : "")]] : null;
    if (!g) return "";
    lastSub[g[0][0]] = tab;
    return '<div class="subnav">' + g.map(function (x) { return '<button data-t="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '">' + x[1] + '</button>'; }).join("") + '</div>';
  }
  function tabBtn(t, label, sel) { return '<button role="tab" data-t="' + t + '" aria-selected="' + (sel != null ? sel : tab === t) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[t] + '</svg><span>' + label + '</span></button>'; }
  function attHtml() {
    if (me.preview) return "";
    var vs = Object.keys(views).map(function (k) { return views[k]; });
    var att = U.attendance({ student: me, assignments: assignments, weeks: U.weeks(8), sub: function (aid) { return subs[aid]; }, views: vs, questions: myQs });
    return '<h2 class="sec-title">출결 <span class="small muted">최근 8주 · 과제와 강의로 자동 표시</span></h2><div class="attrow">' + att.map(function (c) {
      return '<div class="a-' + c.status + '"><b>' + U.attMark[c.status] + '</b><span>' + c.label + '</span></div>';
    }).join("") + '</div><p class="small muted" style="margin-top:6px">○ 그 주 과제를 다 냄 · △ 일부만 냄 · ✕ 아무것도 안 함</p>';
  }

  /* ---------- 홈: 이번 주 목표 · 연속 학습 · 다음 할 일 ---------- */
  function myStudyDays() {
    return U.studyDays(Object.keys(views).map(function (k) { return views[k]; }), Object.keys(subs).map(function (k) { return subs[k]; }), myQs);
  }
  function ring(pct, label, sub) {
    var r = 30, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, pct)));
    return '<div class="ring"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="' + r + '" class="rt"/><circle cx="36" cy="36" r="' + r + '" class="rv" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg><b>' + label + '</b><span>' + sub + '</span></div>';
  }
  function homeHero(todo, late) {
    // 첫 화면 한눈에: 오늘 볼 강의 · 오늘 할 과제 · 남은 시간 · 이번 주 진도
    var now = new Date(), ws = U.weekStart(now), we = new Date(ws); we.setDate(we.getDate() + 7);
    var td0 = new Date(now); td0.setHours(0, 0, 0, 0); var td1 = new Date(td0); td1.setDate(td1.getDate() + 1);
    var weekA = assignments.filter(function (a) { var d = new Date(a.due); return d >= ws && d < we; });
    var weekDone = weekA.filter(function (a) { return U.subState(a, subs[a.id]) === "done"; }).length;
    var days = myStudyDays(), streak = U.streak(days), DAY = ["월", "화", "수", "목", "금", "토", "일"], today = U.ymd(now);
    var strip = DAY.map(function (dn, i) { var d = new Date(ws); d.setDate(d.getDate() + i); var k = U.ymd(d); var cls = days[k] ? "on" : k === today ? "now" : d < now ? "off" : "";
      return '<span class="' + cls + '"><i></i>' + dn + '</span>'; }).join("");
    var mins = 0; Object.keys(views).forEach(function (k) { var v = views[k]; if (v.kind !== "lec") return; Object.keys(v.days || {}).forEach(function (d) { if (d >= U.ymd(ws)) mins += (v.days[d] || 0) / 60; }); });
    // 오늘 볼 강의: 오늘 열린 강의 + 일주일 안에 올라와 아직 다 안 본 강의
    var wkL = weekLecs(), lecT = lectures.filter(function (l) { var v = views["lec_" + l.id], o = new Date(l.openAt || l.at);
      return wkL.indexOf(l) >= 0 || (l.openAt && o >= td0) || (!(v && v.done) && now - o < 7 * 86400000); });
    var lecDone = lecT.filter(function (l) { var v = views["lec_" + l.id]; return v && v.done; }).length;
    var nextLec = lecT.filter(function (l) { var v = views["lec_" + l.id]; return !(v && v.done); })[0];
    // 오늘 할 과제: 마감 지난 것 + 오늘(내일 0시 전) 마감
    var taskT = late.concat(todo.filter(function (a) { return new Date(a.due) < td1; }));
    var next = late.concat(todo).sort(function (x, y) { return new Date(x.due) - new Date(y.due); })[0];
    var taskDoneT = assignments.filter(function (a) { var d = new Date(a.due); return d >= td0 && d < td1 && U.subState(a, subs[a.id]) === "done"; }).length;
    var todayTotal = lecT.length + taskT.length + taskDoneT, todayDone = lecDone + taskDoneT;
    var watching = lectures.filter(function (l) { var v = views["lec_" + l.id]; return v && !v.done && v.pos > 15; })
      .sort(function (x, y) { return (views["lec_" + y.id].last || "") < (views["lec_" + x.id].last || "") ? -1 : 1; })[0];
    // 남은 시간: 가장 가까운 마감까지(없으면 오늘 자정까지)
    var tgt = next && new Date(next.due) > now ? new Date(next.due) : td1, left = Math.max(0, tgt - now);
    var lh = Math.floor(left / 3600000), lm = Math.floor(left % 3600000 / 60000);
    var leftTxt = lh >= 48 ? Math.floor(lh / 24) + '<small>일</small>' : (lh ? lh + '<small>시간</small> ' : '') + lm + '<small>분</small>';
    var leftSub = next && new Date(next.due) > now ? esc(next.title.length > 18 ? next.title.slice(0, 18) + "…" : next.title) + ' 마감까지' : '오늘 남은 시간';
    var hour = now.getHours(), hi = hour < 11 ? "좋은 아침이에요" : hour < 18 ? "오늘도 한 걸음" : "오늘 마무리할 시간이에요";
    var wk = ["일", "월", "화", "수", "목", "금", "토"][now.getDay()];
    var h = '<section class="dash">' +
      '<div class="dash-top"><div><p class="dash-hi">' + (me.name && me.name !== "미리보기" ? esc(U.callName(me.name)) + ' · ' : '') + hi + '</p>' +
      '<p class="dash-date">' + (now.getMonth() + 1) + '/' + now.getDate() + ' <span>' + wk + '요일</span></p></div>' +
      ring(todayTotal ? todayDone / todayTotal : (days[today] ? 1 : 0), todayTotal ? todayDone + "/" + todayTotal : "–", wkL.length ? "이번 주 진도" : "오늘 진도") + '</div>';
    // 지금 할 일 하나(주황 알약)
    // 주황 버튼은 두 상태: 보던 강의가 있으면 「보는 중 · 이어 보기」, 아니면 「지금 볼 강의 열기」(오늘 마감 과제가 먼저면 과제)
    var go = null;
    if (watching) { var wv = views["lec_" + watching.id];
      go = '<button class="dash-go on" data-lid="' + watching.id + '"><i></i><span>보는 중 · ' + esc(watching.title) + '</span><em>' + (wv.pct || 0) + '% · 이어 보기</em></button>'; }
    else if (next && (new Date(next.due) < td1 || !nextLec)) go = '<button class="dash-go" data-aid="' + next.id + '"><i></i><span>지금 할 과제 · ' + esc(next.title) + '</span><em>시작 →</em></button>';
    else if (nextLec) go = '<button class="dash-go" data-lid="' + nextLec.id + '"><i></i><span>지금 볼 강의 · ' + esc(nextLec.title) + '</span><em>열기 ▶</em></button>';
    if (go) h += go;
    h += '<div class="dash-tiles">' +
      '<button class="tile" data-goto="learn"><span class="t-k">' + (wkL.length ? '이번 주 강의' : '오늘 볼 강의') + '</span><b>' + lecT.length + '<small>편</small></b><span class="t-s">' + (lecT.length ? '다 본 강의 ' + lecDone + '편' : '새 강의가 없어요') + '</span>' +
        '<span class="t-bar"><i style="width:' + (lecT.length ? Math.round(lecDone / lecT.length * 100) : 0) + '%"></i></span></button>' +
      '<div class="tile"><span class="t-k">오늘 할 과제</span><b>' + taskT.length + '<small>개</small></b><span class="t-s">' + (late.length ? '마감 지난 것 ' + late.length + '개' : taskT.length ? '오늘 마감' : todo.length ? '다음: ' + U.dday(next.due).label : '남은 과제 없음') + '</span></div>' +
      '<div class="tile"><span class="t-k">남은 시간</span><b class="t-time">' + leftTxt + '</b><span class="t-s">' + leftSub + '</span></div>' +
      '<div class="tile t-streak"><span class="t-k">연속 공부</span>' + ring(Math.min(1, streak / 14), String(streak), "일째") + '<span class="t-s">이번 주 강의 ' + Math.round(mins) + '분</span></div>' +
      '</div><div class="dash-week">' + strip + '</div></section>';
    return h;
  }

  /* ---------- 오답노트: 첫 채점에서 틀린 문항을 모아 다시 본다 ---------- */
  var wnFilter = "all";
  function wrongItems() {
    var out = [];
    assignments.forEach(function (a) {
      var s = subs[a.id]; if (a.type !== "omr" || !s || !s.attempts || !s.attempts.length) return;
      var items = U.itemsOf(a, s.opt), t0 = s.attempts[0], tl = s.attempts[s.attempts.length - 1], fin = finished(a, s) || s.done;
      items.forEach(function (it, i) {
        var w0 = t0.wrong.indexOf(it.n) >= 0, mk = (t0.conf || [])[i] || "";
        if (!w0 && !(mk === "t" || mk === "x")) return;
        out.push({ a: a, s: s, it: it, i: i, wrong: w0, fixed: w0 && tl.wrong.indexOf(it.n) < 0, mark: mk, fin: fin, done: !!(s.review && s.review[it.n]),
          why: s.self && s.self.why ? s.self.why[String(it.n)] : "", trap: s.self && s.self.trap ? s.self.trap[String(it.n)] : "" });
      });
    });
    return out;
  }
  function wrongNote() {
    var all = wrongItems(); if (!all.length) return "";
    var f = { all: function () { return true; }, risk: function (x) { return x.wrong && x.mark === "o"; }, lucky: function (x) { return !x.wrong; }, left: function (x) { return !x.done; } };
    var list = all.filter(f[wnFilter] || f.all);
    var areas = {}; all.forEach(function (x) { if (x.wrong) areas[x.it.area || "기타"] = (areas[x.it.area || "기타"] || 0) + 1; });
    var h = '<h2 class="sec-title">오답노트 <span class="small muted">첫 채점에서 틀렸거나 애매했던 문항 ' + all.length + '개</span></h2>' +
      '<div class="chips">' + [["all", "전체"], ["risk", "○인데 틀림"], ["lucky", "애매·모름인데 맞음"], ["left", "아직 안 본 것"]].map(function (c) { return '<button class="chip' + (wnFilter === c[0] ? " on" : "") + '" data-wn="' + c[0] + '">' + c[1] + ' ' + all.filter(f[c[0]]).length + '</button>'; }).join("") + '</div>' +
      '<p class="small muted" style="margin:6px 0 10px">많이 틀린 영역: ' + Object.keys(areas).sort(function (x, y) { return areas[y] - areas[x]; }).map(function (k) { return esc(k) + ' ' + areas[k]; }).join(" · ") + '</p>';
    var card = function (x) {
      var sol = x.a.sol && x.a.sol.times && x.a.sol.times[x.it.n] != null && x.fin;
      return '<div class="card wn' + (x.done ? " done" : "") + '"><div class="wn-h"><b>' + (x.it.ln || x.it.n) + '번</b><span class="small muted">' + esc(x.a.title) + (x.it.area ? ' · ' + esc(x.it.area) : '') + '</span><span style="flex:1"></span>' +
        (x.wrong ? (x.mark === "o" ? '<span class="pill none">○인데 틀림</span>' : '<span class="pill none">틀림</span>') : '<span class="pill progress">' + U.confMark[x.mark] + '인데 맞음</span>') + (x.fixed ? ' <span class="pill done">다시 풀어 맞힘</span>' : '') + '</div>' +
        (x.fin && x.wrong ? '<p class="small" style="margin-top:6px">정답 <b>' + ["", "①", "②", "③", "④", "⑤"][x.it.answer] + '</b></p>' : '') +
        (x.why ? '<p class="small" style="margin-top:6px"><b>내 근거</b> ' + esc(x.why) + '</p>' : '') + (x.trap ? '<p class="small"><b>함정</b> ' + esc(x.trap) + '</p>' : '') +
        '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' + (sol ? '<button class="btn small" data-wsol="' + x.a.id + '|' + x.it.n + '">▶ 해설 강의</button>' : '') + '<button class="btn small" data-wopen="' + x.a.id + '">과제 열기</button>' +
        '<button class="btn small' + (x.done ? '' : ' primary') + '" data-wdone="' + x.a.id + '|' + x.it.n + '">' + (x.done ? '다시 볼래요' : '복습했어요') + '</button></div></div>';
    };
    h += '<div class="list wnl">' + list.slice(0, 6).map(card).join("") + '</div>';
    if (list.length > 6) h += '<details class="wnmore"><summary class="btn small">' + (list.length - 6) + '개 더 보기</summary><div class="list wnl" style="margin-top:8px">' + list.slice(6, 80).map(card).join("") + '</div></details>';
    return h;
  }
  // 강의 오답: 예습·확인 문제에서 틀린 것. 설명 장면으로 바로 가고, 복습했으면 표시
  function lecWrongItems() {
    var out = [];
    lectures.forEach(function (l) {
      var v = views["lec_" + l.id]; if (!v) return;
      if (l.pre && v.pre) l.pre.items.forEach(function (it) {
        if (v.pre.picks[it.n] !== it.answer) out.push({ l: l, v: v, key: "p" + it.n, label: it.n + "번 (예습)", stem: it.stem, ans: "①②③④⑤".charAt(it.answer - 1) + " " + it.choices[it.answer - 1], ex: it.explain ? it.explain[it.answer - 1] : "", t: it.t });
      });
      if (l.quiz && v.quiz) l.quiz.forEach(function (k) {
        if (v.quiz.wrong.indexOf(k.id) >= 0) out.push({ l: l, v: v, key: "q" + k.id, label: "확인 문제 · " + k.concept, stem: k.stem, ans: k.answer + "번 " + k.choices[k.answer - 1], ex: k.explain || "", t: k.t });
      });
      (l.checks || []).forEach(function (c) {
        var so = LG.solvedOf(v.checks && v.checks[c.n]); if (so !== "shown" && so !== "rewind") return;
        out.push({ l: l, v: v, key: "c" + c.n, label: "영상 속 문제 · " + c.concept, stem: c.stem, ans: c.type === "blank" ? c.answer : c.answer + "번 " + c.choices[c.answer - 1], ex: c.explain || "", t: c.reviewAt != null ? c.reviewAt : c.t });
      });
    });
    return out;
  }
  function lecWrongNote() {
    var all = lecWrongItems(); if (!all.length) return "";
    var left = all.filter(function (x) { return !(x.v.wd && x.v.wd[x.key]); });
    return '<h2 class="sec-title">강의 오답 <span class="small muted">예습·확인 문제에서 틀린 것 ' + all.length + '개 · 남은 것 ' + left.length + '개</span></h2><div class="list wnl">' +
      all.slice(0, 30).map(function (x) {
        var d = x.v.wd && x.v.wd[x.key];
        return '<div class="card wn' + (d ? " done" : "") + '"><div class="wn-h"><b>' + esc(x.label) + '</b><span class="small muted">' + esc(x.l.title) + '</span></div>' +
          '<p class="small" style="margin-top:6px">' + esc(x.stem) + '</p><p class="small" style="margin-top:4px">정답 <b>' + esc(x.ans) + '</b></p>' + (x.ex ? '<p class="small muted">' + esc(x.ex) + '</p>' : '') +
          '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' + (x.t != null ? '<button class="btn small" data-lwt="' + x.l.id + '|' + x.t + '">▶ 설명 다시 보기</button>' : '') +
          '<button class="btn small' + (d ? '' : ' primary') + '" data-lwd="' + x.l.id + '|' + x.key + '">' + (d ? '다시 볼래요' : '복습했어요') + '</button></div></div>';
      }).join("") + '</div>';
  }
  function bindLecWrong() {
    U.$$("[data-lwt]").forEach(function (b) { b.onclick = function () { var p = b.getAttribute("data-lwt").split("|"); openLecture(p[0], +p[1]); }; });
    U.$$("[data-lwd]").forEach(function (b) { b.onclick = function () {
      var p = b.getAttribute("data-lwd").split("|"), v = views["lec_" + p[0]]; if (!v) return;
      v.wd = v.wd || {}; if (v.wd[p[1]]) delete v.wd[p[1]]; else v.wd[p[1]] = new Date().toISOString();
      S.saveView(v).then(renderMain, function (e) { U.toast("저장 실패: " + e.message); });
    }; });
  }
  function bindWrongNote() {
    bindLecWrong();
    U.$$("[data-wn]").forEach(function (b) { b.onclick = function () { wnFilter = b.getAttribute("data-wn"); renderMain(); }; });
    U.$$("[data-wopen]").forEach(function (b) { b.onclick = function () { openTask(b.getAttribute("data-wopen")); }; });
    U.$$("[data-wsol]").forEach(function (b) { b.onclick = function () { var p = b.getAttribute("data-wsol").split("|"), a = null; assignments.forEach(function (x) { if (x.id === p[0]) a = x; }); if (a) openLecture(a.sol.lid, a.sol.times[+p[1]]); }; });
    U.$$("[data-wdone]").forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute("data-wdone").split("|"), s = subs[p[0]]; if (!s) return;
        s.review = s.review || {}; if (s.review[p[1]]) delete s.review[p[1]]; else s.review[p[1]] = new Date().toISOString();
        S.saveSubmission(s).then(renderMain, function (e) { U.toast("저장 실패: " + e.message); });
      };
    });
  }

  /* ---------- 성적 분석: 첫 채점 점수 흐름 · 영역별 정답률 ---------- */
  function analysis() {
    var omr = assignments.filter(function (a) { var s = subs[a.id]; return a.type === "omr" && s && s.attempts && s.attempts.length; })
      .sort(function (x, y) { return new Date(subs[x.id].attempts[0].at) - new Date(subs[y.id].attempts[0].at); });
    if (omr.length < 2) return "";
    var pts = omr.map(function (a) { return U.firstScore(subs[a.id]); }), n = pts.length, W = 320, H = 120, P = 16;
    var xy = pts.map(function (v, i) { return [P + (W - 2 * P) * (n === 1 ? 0.5 : i / (n - 1)), H - P - (H - 2 * P) * v / 100]; });
    var path = xy.map(function (q, i) { return (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); }).join(" ");
    var area = {}; omr.forEach(function (a) { var s = subs[a.id], t0 = s.attempts[0]; U.itemsOf(a, s.opt).forEach(function (it) { var k = it.area || "공통"; area[k] = area[k] || [0, 0]; area[k][1]++; if (t0.wrong.indexOf(it.n) < 0) area[k][0]++; }); });
    var bars = Object.keys(area).map(function (k) { var p = Math.round(area[k][0] / area[k][1] * 100); return '<div class="abar"><span>' + esc(k) + '</span><i><b style="width:' + p + '%"></b></i><em>' + p + '%</em></div>'; }).join("");
    return '<h2 class="sec-title">성적 분석 <span class="small muted">첫 채점 기준</span></h2><div class="card"><p class="small muted">점수 흐름 · 최근 ' + n + '번</p>' +
      '<svg class="trend" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="첫 채점 점수 흐름: ' + pts.join(", ") + '"><line x1="' + P + '" x2="' + (W - P) + '" y1="' + (H - P - (H - 2 * P) * 0.8) + '" y2="' + (H - P - (H - 2 * P) * 0.8) + '" class="g80"/><path d="' + path + '"/>' +
      xy.map(function (q, i) { return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3.5"><title>' + esc(omr[i].title) + ' ' + pts[i] + '점</title></circle>'; }).join("") + '</svg>' +
      '<p class="small muted" style="margin-top:12px">영역별 정답률</p>' + bars + '</div>';
  }
  function renderRecord(done) {
    return attHtml() + renderRecord0(done);
  }
  function renderRecord0(done) {
    var omr = done.filter(function (a) { return a.type === "omr"; });
    var seenL = lectures.filter(function (l) { var v = views["lec_" + l.id]; return v && v.done; }).length;
    var learn = '<div class="stats"><div class="stat"><b>' + done.length + '/' + assignments.length + '</b><span>끝낸 과제</span></div><div class="stat"><b>' + seenL + '/' + lectures.length + '</b><span>다 본 강의</span></div>' +
      '<div class="stat"><b>' + myQs.length + '</b><span>올린 질문</span></div>' +
      '<div class="stat"><b>' + watchMin(7) + '분</b><span>최근 7일 강의 시청</span></div><div class="stat"><b>' + watchMin(30) + '분</b><span>최근 30일 강의 시청</span></div>';
    if (!omr.length) return learn + '<div class="stat"><b>–</b><span>첫 채점 평균</span></div></div>';
    var firsts = omr.map(function (a) { return U.firstScore(subs[a.id]); });
    var avg = Math.round(firsts.reduce(function (x, y) { return x + y; }, 0) / firsts.length);
    var rows = omr.map(function (a) {
      var s = subs[a.id];
      return '<tr><td>' + esc(a.title) + '</td><td class="num">' + U.firstScore(s) + '</td><td class="num">' + U.lastScore(s) + '</td><td class="num">' + s.attempts.length + '</td></tr>';
    }).join("");
    var acc = {}, cz = {}; omr.forEach(function (a) { var s = subs[a.id]; U.skillStats(a, s, acc); var c = s.causes || {}; Object.keys(c).forEach(function (n) { var k = c[n].t || c[n].c; if (k) cz[k] = (cz[k] || 0) + 1; }); });
    var top3 = Object.keys(cz).sort(function (x, y) { return cz[y] - cz[x]; }).slice(0, 3);
    var skillRec = Object.keys(acc).length ? '<h2 class="sec-title">풀이법별 정답률 <span class="small muted">첫 채점 누적</span></h2><div class="card skillrec">' + skillBars(acc, "") +
      (top3.length ? '<p class="small muted" style="margin-top:10px">내 오답 원인 TOP 3: ' + top3.map(function (k, i) { return '<b>' + (i + 1) + '. ' + esc(k) + '</b> ' + cz[k] + '번'; }).join(" · ") + '</p>' : '') + '</div>' : '';
    return learn + '<div class="stat"><b>' + avg + '</b><span>첫 채점 평균</span></div></div>' + skillRec +
      '<div class="tw"><table><thead><tr><th>과제</th><th>첫 점수</th><th>최종 점수</th><th>채점 횟수</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  function bindTop() {
    var o = $("#out"); if (o) o.onclick = function () { S.signOut(); };
    var pc = $("#pvcls"); if (pc) pc.onchange = function () { try { localStorage.setItem("khs-preview-class", pc.value); } catch (e) { /* 무시 */ } location.reload(); };
  }

  /* ---------- 과제 상세 ---------- */
  var cur = null, answers = [], confs = [], optPick = "", coolTimer = null, clockTimer = null;
  function openTask(aid) {
    for (var i = 0; i < assignments.length; i++) if (assignments[i].id === aid) cur = assignments[i];
    var s = subs[aid] || { aid: aid, uid: me.uid, attempts: [], done: false };
    subs[aid] = s;
    answers = [];
    var last = s.attempts && s.attempts.length ? s.attempts[s.attempts.length - 1] : null;
    if (last) answers = last.answers.slice();
    confs = last && last.conf ? last.conf.slice() : []; optPick = s.opt || "";
    if (cur.type === "yaksul") { var dr = yDraft(cur); if (dr && (!last || dr.at > last.at)) { answers = dr.answers; confs = dr.conf || confs; } }
    renderTask();
    window.scrollTo(0, 0);
  }
  function finished(a, s) { // 채점이 끝났는가(100점 또는 횟수 소진)
    if (!s.attempts || !s.attempts.length) return false;
    return U.lastScore(s) === 100 || s.attempts.length >= (a.maxAttempts || 3);
  }
  function fileLinks(a, s) {
    var open = U.subState(a, s) === "done" || finished(a, s);
    return (a.files || []).filter(function (f) { return !f.afterDone || open; }).map(function (f) {
      return '<a class="btn small" href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + '</a>';
    }).join("");
  }
  function renderTask() {
    var a = cur, s = subs[a.id], d = U.dday(a.due);
    var h = topbar() + '<main class="wrap ' + (a.type === "essay" ? "es-wide" : "narrow") + '"><button class="btn ghost small" id="back" style="margin-top:12px">← 목록</button>' +
      '<div class="detail-head"><span class="tag">' + U.typeLabel[a.type] + '</span><h2>' + esc(a.title) + '</h2>' +
      '<p class="muted small">마감 ' + U.fmtDate(a.due, true) + ' · <span class="' + d.cls + '">' + d.label + '</span> · ' + stateHtml(a) + '</p></div>';
    if (a.note) h += '<div class="note">' + esc(a.note) + '</div>';
    var fl = fileLinks(a, s); if (fl) h += '<div class="files">' + fl + '</div>';
    if (a.type === "video" || a.videoUrl) {
      var src = U.youtubeEmbed(a.videoUrl);
      h += '<div class="video">' + (src ? '<iframe src="' + src + '" title="' + esc(a.title) + '" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>' :
        '<div class="ph">강의 영상이 아직 등록되지 않았어요.<br>(선생님이 유튜브 링크를 넣으면 여기에서 재생돼요)</div>') + '</div>';
    }
    if (a.type === "omr") h += omrHtml(a, s);
    if (a.type === "yaksul") h += yHtml(a, s);
    if (a.type === "drill") h += drillHtml(a, s);
    if (a.type === "material") h += s.done ? '<div class="result"><b>다 했어요</b> · ' + U.fmtDate(s.doneAt, true) + '</div>' :
      '<div class="stickybar"><button class="btn primary" id="watched">다 했어요</button></div>';
    if (a.type === "video") h += s.watched ? '<div class="result"><b>다 봤어요</b> · ' + U.fmtDate(s.doneAt, true) + '</div>' :
      '<div class="stickybar"><button class="btn primary" id="watched">다 봤어요</button></div>';
    if (a.type === "essay") h += essayHtml(a, s);
    h += '<p style="margin:18px 0 30px"><button class="btn small" id="ask">이 과제 질문하기</button></p></main>';
    root.innerHTML = h;
    bindTop();
    $("#back").onclick = function () { loadAll().then(function () { markSeen(); renderMain(); }); };
    if (a.type === "omr") bindOmr(a, s);
    if (a.type === "yaksul") bindY(a, s);
    if (a.type === "drill") bindDrill(a, s);
    if ((a.type === "video" || a.type === "material") && !s.done && $("#watched")) $("#watched").onclick = function () {
      s.watched = true; s.done = true; s.doneAt = new Date().toISOString();
      S.saveSubmission(s).then(function () { U.toast("기록했어요"); renderTask(); });
    };
    if (a.type === "essay") bindEssay(a, s);
    $("#ask").onclick = function () { askRef = { refType: "assignment", refId: a.id, refTitle: a.title }; tab = "qna"; renderMain(); window.scrollTo(0, 0); };
  }

  function coolLeft(a, s) { // 채점 뒤 대기 시간이 얼마나 남았나(ms)
    var tries = s.attempts ? s.attempts.length : 0; if (!tries || finished(a, s) || s.done) return 0;
    var left = (a.cooldownMin || 0) * 60000 - (Date.now() - new Date(s.attempts[tries - 1].at)); return left > 0 ? left : 0;
  }
  function mmss(ms) { var t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ":" + ("0" + t % 60).slice(-2); }
  function timerKey(a) { return "khs-timer-" + a.id + "-" + me.uid; }
  function timerGet(a) { try { return JSON.parse(localStorage.getItem(timerKey(a)) || "{}"); } catch (e) { return {}; } }
  function timerSet(a, t) { try { localStorage.setItem(timerKey(a), JSON.stringify(t)); } catch (e) { /* 무시 */ } }
  function riskHtml(a, s) { // 확신도와 실제 결과가 어긋난 문항
    var t = s.attempts[0]; if (!t || !t.conf) return "";
    var items = U.itemsOf(a, s.opt), bad = [], lucky = [];
    items.forEach(function (it, i) { var w = t.wrong.indexOf(it.n) >= 0, c = t.conf[i]; var lb = (it.ln || it.n) + "번"; if (c === "o" && w) bad.push(lb); if ((c === "t" || c === "x") && !w) lucky.push(lb + (c === "t" ? "△" : "✕")); });
    if (!bad.length && !lucky.length) return '<div class="card"><b>위험 문항 없음</b><p class="small muted">확신한 문항은 맞았고, 애매하거나 몰랐던 문항은 틀렸어요. 내 판단이 정확했어요.</p></div>';
    return '<div class="card risk"><b>위험 문항</b> <span class="small muted">첫 채점 기준</span>' +
      (bad.length ? '<p style="margin-top:8px"><span class="pill none">○인데 틀림</span> ' + bad.join(", ") + '<br><span class="small muted">확실하다고 생각했는데 틀렸어요. 가장 먼저 다시 보세요.</span></p>' : '') +
      (lucky.length ? '<p style="margin-top:8px"><span class="pill progress">애매·모름인데 맞음</span> ' + lucky.join(", ") + '<br><span class="small muted">운이 좋았을 수 있어요. 근거를 다시 확인하세요.</span></p>' : '') + '</div>';
  }
  function skillBars(st, focus) {
    return U.SKILLS.filter(function (k) { return st[k]; }).map(function (k) {
      var p = Math.round(st[k][0] / st[k][1] * 100);
      return '<div class="abar' + (k === focus ? " focus" : "") + '"><span>' + esc(k) + '</span><i><b style="width:' + p + '%"></b></i><em>' + st[k][0] + '/' + st[k][1] + '</em></div>';
    }).join("");
  }
  function skillHtml(a, s) { // 풀이법별 성적표 (첫 채점 기준)
    var st = U.skillStats(a, s), keys = Object.keys(st); if (!keys.length) return "";
    var f = a.focus && st[a.focus];
    return '<div class="card skillcard"><b>풀이법 성적표</b> <span class="small muted">첫 채점 기준</span>' +
      (f ? '<p class="skillhead">이번 주 풀이법 <b>' + esc(a.focus) + '</b> 문항 <b>' + f[1] + '문제 중 ' + f[0] + '문제</b>를 맞혔어요.</p>' : '') +
      skillBars(st, a.focus) + '</div>';
  }
  function causeHtml(a, s) { // 틀린 문항마다 오답 원인 고르기
    var t0 = s.attempts && s.attempts[0]; if (!t0 || !t0.wrong.length) return "";
    var items = U.itemsOf(a, s.opt), cz = s.causes || {};
    var rows = t0.wrong.map(function (n) {
      var it = items[n - 1] || {}, c = cz[n] || {};
      return '<div class="crow"><b>' + (it.ln || n) + '번</b>' + (it.tag ? '<span class="small muted">' + esc(it.tag) + '</span>' : '') +
        '<select data-cause="' + n + '"><option value="">원인 고르기</option>' + U.CAUSES.map(function (k) { return '<option' + (c.c === k ? " selected" : "") + '>' + k + '</option>'; }).join("") + '</select>' +
        (c.c === "비틀기에 속음" ? '<select data-twist="' + n + '"><option value="">어떤 비틀기?</option>' + U.TWISTS.map(function (k) { return '<option' + (c.t === k ? " selected" : "") + '>' + k + '</option>'; }).join("") + '</select>' : '') + '</div>';
    }).join("");
    var left = t0.wrong.filter(function (n) { return !(cz[n] && cz[n].c); }).length;
    return '<div class="card causecard"><b>오답 원인 한 번 누르기</b> <span class="small muted">' + (left ? "남은 문항 " + left + "개" : "다 골랐어요 👍") + '</span>' +
      '<p class="small muted" style="margin:4px 0 8px">처음 틀린 문항마다 왜 틀렸는지 고르세요. 비틀기에 속았다면 어떤 비틀기였는지도요.</p>' + rows + '</div>';
  }
  function bindCause(a, s) {
    var tm = null;
    function save() { clearTimeout(tm); tm = setTimeout(function () { S.saveSubmission(s).then(null, function (e) { U.toast("저장 실패: " + e.message); }); }, 400); }
    U.$$("[data-cause]").forEach(function (sel) { sel.onchange = function () { var n = sel.getAttribute("data-cause"); s.causes = s.causes || {}; s.causes[n] = { c: sel.value }; save(); renderTask(); }; });
    U.$$("[data-twist]").forEach(function (sel) { sel.onchange = function () { var n = sel.getAttribute("data-twist"); s.causes = s.causes || {}; s.causes[n] = { c: "비틀기에 속음", t: sel.value }; save(); renderTask(); }; });
  }
  /* 암기 쪽지 시험: 짧은 답 10개, 한 번만 */
  function drillList(a) { // 이번 주 항목 + 지난 쪽지 시험에서 틀린 항목(최대 5개)
    var q = (a.drill || []).map(function (x) { return { q: x.q, a: x.a }; }), seen = {};
    q.forEach(function (x) { seen[x.q] = 1; });
    assignments.filter(function (b) { return b.type === "drill" && b.id !== a.id && subs[b.id] && subs[b.id].drill; })
      .sort(function (x, y) { return new Date(y.due) - new Date(x.due); }).forEach(function (b) {
        var r = subs[b.id].drill, src = r.items || b.drill || [];
        src.forEach(function (x, i) { if (!r.ok[i] && !seen[x.q] && q.length < (a.drill || []).length + 5) { seen[x.q] = 1; q.push({ q: x.q, a: x.a, again: true }); } });
      });
    return q;
  }
  function drillHtml(a, s) {
    var q = s.drill && s.drill.items ? s.drill.items : drillList(a);
    if (s.drill) {
      var r = s.drill, pass = r.ok.filter(Boolean).length;
      return '<div class="result' + (pass >= (a.pass || 8) ? "" : " bad") + '"><div class="big">' + pass + ' / ' + q.length + '</div><p>' + (pass >= (a.pass || 8) ? "통과! 오늘 모의고사에서 바로 써먹으세요." : "기준 " + (a.pass || 8) + "개 미만이에요. 틀린 항목은 다음 주 암기 쪽지에 다시 나와요.") + '</p></div>' +
        '<div class="card"><b>정답 확인</b><ol class="drill">' + q.map(function (x, i) { return '<li class="' + (r.ok[i] ? "ok" : "no") + '"><span>' + esc(x.q) + '</span><b>' + esc(x.a[0]) + '</b>' + (r.ok[i] ? '' : '<em>내 답: ' + esc(r.answers[i] || "(빈칸)") + '</em>') + '</li>'; }).join("") + '</ol></div>';
    }
    return '<div class="card guide small">' + (a.timeLimit ? '<b>' + a.timeLimit + '분</b> 안에 ' : '') + '빈칸에 답을 쓰고 [채점]을 누르세요. <b>한 번만</b> 채점해요. 띄어쓰기·문장부호는 따지지 않아요.</div>' +
      '<div class="card"><ol class="drill">' + q.map(function (x, i) { return '<li><label for="dq' + i + '">' + esc(x.q) + (x.again ? ' <span class="pill progress">다시</span>' : '') + '</label><input type="text" id="dq' + i + '" class="dqi" autocomplete="off" autocapitalize="off" spellcheck="false"></li>'; }).join("") + '</ol></div>' +
      '<div class="stickybar"><button class="btn primary" id="dgo">채점하기</button></div>';
  }
  function bindDrill(a, s) {
    var g = $("#dgo"); if (!g) return;
    g.onclick = function () {
      var q = drillList(a), ans = U.$$(".dqi").map(function (x) { return x.value.trim(); });
      var ok = q.map(function (x, i) { var v = U.yNorm(ans[i]); return !!v && x.a.some(function (k) { return U.yNorm(k) === v; }); });
      var n = ok.filter(Boolean).length;
      s.drill = { answers: ans, ok: ok, items: q, at: new Date().toISOString() };
      s.attempts = [{ at: s.drill.at, answers: [], score: q.length ? Math.round(n / q.length * 100) : 0, wrong: ok.map(function (v, i) { return v ? 0 : i + 1; }).filter(Boolean) }];
      s.done = true; s.doneAt = s.drill.at; g.disabled = true;
      S.saveSubmission(s).then(function () { renderTask(); window.scrollTo(0, 0); }, function (e) { g.disabled = false; U.toast("저장 실패: " + e.message); });
    };
  }
  function omrHtml(a, s) {
    var tries = s.attempts ? s.attempts.length : 0, max = a.maxAttempts || 3, fin = finished(a, s);
    var lastWrong = tries ? s.attempts[tries - 1].wrong : [];
    var cool = coolLeft(a, s), locked = fin || s.done || cool > 0;
    var items = U.itemsOf(a, optPick);
    var h = "", pre = "";
    if (!tries) pre += '<div class="card guide small">채점은 최대 <b>' + max + '번</b>' + (a.cooldownMin ? ', 채점 사이 <b>' + a.cooldownMin + '분</b>은 다시 풀어 보는 시간이에요' : '') + '. 틀린 <b>개수</b>만 알려 주고, ' + max + '번을 다 쓰거나 100점이면 틀린 번호와 해설지가 열려요. 문항마다 <b>○ 확실 · △ 애매 · ✕ 모름</b>도 함께 표시하세요.</div>';
    if (a.readings && a.readings.length) pre += '<div class="card"><b>📌 지정 지문</b> <span class="small muted">꼭 풀어야 할 핵심 지문</span><ul class="readings">' + a.readings.map(function (r) { return '<li>' + (r.qRange ? '<b>' + esc(r.qRange) + '</b> ' : '') + esc(r.title) + '</li>'; }).join("") + '</ul></div>';
    if (a.timeLimit && !tries) {
      var tm = timerGet(a);
      pre += '<div class="card timer"><div><b>⏱ 제한 시간 ' + a.timeLimit + '분</b><div class="clock" id="clock">' + (tm.start ? "" : a.timeLimit + ":00") + '</div><span class="small muted" id="clockmsg">' + (tm.start ? (tm.end ? "풀이 끝" : "푸는 중") : "문제지를 펴고 [시작]을 누르세요") + '</span></div>' +
        (tm.end ? '<button class="btn small" id="treset">다시 재기</button>' : tm.start ? '<button class="btn primary" id="tstop">풀이 끝</button>' : '<button class="btn primary" id="tstart">시작</button>') + '</div>';
    }
    if (a.opt) {
      var ch = Object.keys(a.opt.sets);
      pre += '<div class="card"><b>📝 선택과목</b> <span class="small muted">' + (tries ? "채점한 뒤에는 바꿀 수 없어요" : "응시한 과목을 골라야 채점돼요") + '</span><div class="vrow" style="margin-top:8px">' +
        ch.map(function (c) { return '<button type="button" class="chip' + (optPick === c ? " on" : "") + '" data-opt="' + esc(c) + '"' + (tries ? " disabled" : "") + '>' + esc(c) + '</button>'; }).join("") + '</div></div>';
    }
    if (tries) {
      var last = s.attempts[tries - 1];
      h += '<div class="result' + (last.score === 100 ? "" : " bad") + '">';
      if (last.score === 100) h += '<div class="big">100점</div><p>모두 맞았어요.</p>';
      else if (fin) h += '<div class="big">' + last.score + '점</div><p>틀린 문항: <b class="late">' + last.wrong.map(function (n) { var it = a.items[n - 1] || {}; return it.ln ? it.area + " " + it.ln : n; }).join(", ") + '번</b> · 해설지가 열렸어요.</p>';
      else h += '<div class="big">틀린 개수 ' + last.wrong.length + '개</div><p>어느 문항인지 다시 찾아서 고친 뒤 채점하세요. (남은 채점 ' + (max - tries) + '번)</p>';
      h += '<div class="attempts">' + s.attempts.map(function (t, i) { return '<span>' + (i + 1) + '차 ' + t.score + '점</span>'; }).join("") + '</div>';
      if (cool > 0) h += '<p class="cool">⏳ 다음 채점까지 <b id="cooldown">' + mmss(cool) + '</b> · 그동안 문제지를 다시 풀어 보세요. 대기가 끝나면 답을 고칠 수 있어요.</p>';
      h += '<p style="margin-top:10px"><button class="btn small" id="report">카톡 보고서 복사</button> <span class="small muted">선생님은 결과를 이미 보고 있어요. 부모님께 보낼 때 쓰세요.</span></p></div>';
      var gate = null; lectures.forEach(function (l) { if (l.needAssign && l.needAssign.id === a.id) gate = l; });
      if (gate) h += '<div class="card" style="margin-top:12px"><b>이 지문 강의가 열렸어요</b><p class="small muted" style="margin:4px 0 10px">' + esc(gate.title) + '</p><button class="btn primary small" id="golec" data-lid="' + esc(gate.id) + '">▶ 강의 보러 가기</button></div>';
      if (fin || s.done) h += skillHtml(a, s) + causeHtml(a, s) + riskHtml(a, s);
    }
    h += pre;
    if ((fin || s.done) && a.sol && a.sol.lid && tries) {
      var everWrong = [];
      s.attempts.forEach(function (t) { t.wrong.forEach(function (n) { if (everWrong.indexOf(n) < 0) everWrong.push(n); }); });
      everWrong.sort(function (x, y) { return x - y; });
      var solLec = null; lectures.forEach(function (l) { if (l.id === a.sol.lid) solLec = l; });
      var links = everWrong.filter(function (n) { return a.sol.times && a.sol.times[n] != null; });
      if (solLec && links.length) h += '<div class="card sol"><b>틀렸던 문항 해설 강의</b><p class="small muted" style="margin:4px 0 10px">' + esc(solLec.title) + '</p><div class="vrow">' +
        links.map(function (n) { return '<button class="chip" data-sol="' + n + '">' + n + '번 ▶ ' + KHS.player.fmtTime(a.sol.times[n]) + '</button>'; }).join("") + '</div></div>';
    }
    var lastArea = "";
    h += '<div class="omr" id="omr">';
    items.forEach(function (it, i) {
      if (it.area && it.area !== lastArea) { h += '<div class="area">' + esc(it.area) + '</div>'; lastArea = it.area; }
      var wrongCls = fin && lastWrong.indexOf(it.n) >= 0 ? " wrong" : "";
      h += '<div class="row' + wrongCls + '"><span class="num">' + (it.ln || it.n) + '</span>';
      for (var c = 1; c <= 5; c++) h += '<button type="button" data-i="' + i + '" data-c="' + c + '" aria-label="' + (it.area && it.ln ? it.area + ' ' : '') + (it.ln || it.n) + '번 ' + c + '번" aria-pressed="' + (answers[i] === c) + '"' + (locked ? " disabled" : "") + '>' + c + '</button>';
      h += '<span class="conf">' + ["o", "t", "x"].map(function (k) { return '<button type="button" data-ci="' + i + '" data-k="' + k + '" aria-label="' + (it.ln || it.n) + '번 ' + U.confName[k] + '" aria-pressed="' + (confs[i] === k) + '"' + (locked ? " disabled" : "") + '>' + U.confMark[k] + '</button>'; }).join("") + '</span>';
      h += '</div>';
    });
    h += '</div>';
    if (fin && a.selfRequired && !s.done) h += selfHtml(a, s);
    if (!fin && !s.done) h += '<div class="stickybar"><button class="btn primary" id="grade"' + (cool > 0 ? " disabled" : "") + '>' + (cool > 0 ? "대기 중 · " + mmss(cool) : "채점하기 (" + (tries + 1) + "/" + max + ")") + '</button></div>';
    if (s.done && s.self) h += '<details class="card"><summary><b>내 셀프해설지</b> <span class="small muted">' + esc(s.self.summary || "") + '</span></summary><pre class="msg" style="margin-top:8px">' + esc(s.self.pa ? U.selfReport(a, s, me.name) : s.self.summary) + '</pre></details>';
    if (s.feedback && s.feedback.comment) h += '<div class="card"><b>선생님 코멘트</b><p style="white-space:pre-wrap;margin-top:6px">' + esc(s.feedback.comment) + '</p></div>';
    if (s.done) h += '<div class="card" style="margin-top:12px"><b>제출 완료</b> <span class="muted small">' + U.fmtDate(s.doneAt, true) + '</span></div>';
    return h;
  }
  /* 셀프해설지 (예전 마침내 시뮬 셀프해설지와 같은 항목) */
  var selfS = null;
  function selfKey(a) { return "khs-self-" + a.id + "-" + me.uid; }
  function selfLoad(a, s) {
    var d = null; try { d = JSON.parse(localStorage.getItem(selfKey(a)) || "null"); } catch (e) { d = null; }
    selfS = d || JSON.parse(JSON.stringify(s.self && s.self.pa ? s.self : {})); ["pa", "ptime", "ty", "why", "trap", "plan", "g"].forEach(function (k) { selfS[k] = selfS[k] || {}; });
  }
  function selfStore(a) { try { localStorage.setItem(selfKey(a), JSON.stringify(selfS)); } catch (e) { /* 무시 */ } }
  function selfHtml(a, s) {
    var K = KHS.selfKit, plan = U.selfPlanOf(a); selfLoad(a, s);
    var CIR = ["", "①", "②", "③", "④", "⑤"];
    function ta(attr, key, val, req) { return '<textarea ' + attr + '="' + esc(key) + '"' + (req ? ' data-req="1"' : '') + '>' + esc(val || "") + '</textarea>'; }
    var h = '<div class="card selfsheet" id="self"><h3 style="font-size:1.15rem">셀프해설지</h3><p class="small muted" style="margin:4px 0 0">채점이 끝났어요. <b>지문 → 문항 → 총평</b> 순서로 쓰세요. 쓰는 대로 이 휴대폰에 저장돼요. <b class="late">*</b> 칸은 꼭 써야 제출돼요.</p>';
    // 1. 지문별
    var ps = plan.passages.filter(function (p) { return !(p.sec === "h" && s.opt !== "화법과 작문") && !(p.sec === "e" && s.opt !== "언어와 매체"); });
    if (ps.length) {
      h += '<h4 class="sh">① 지문별 분석</h4>';
      ps.forEach(function (p) {
        h += '<details class="pcard"><summary><b>' + esc(p.label) + '</b> ' + esc(p.title) + (p.field ? ' <span class="small muted">' + esc(p.field) + '</span>' : '') + '</summary>' +
          '<div class="ptime"><label>이 지문에 쓴 시간</label><input type="text" inputmode="numeric" data-pt="' + esc(p.id) + '" value="' + esc(selfS.ptime[p.id] || "") + '" placeholder="0"> 분 <span class="small muted">읽기 + 풀이</span></div>';
        (p.works || [{ name: "", fs: p.kind }]).forEach(function (w, k) {
          if (w.name) h += '<div class="workname">' + esc(w.name) + '</div>';
          var fs = K.fieldsets[w.fs] || K.fieldsets.read, gd = K.fguides[w.fs] || [];
          fs.forEach(function (f, fi) { var key = p.id + "_" + k + "_" + fi; h += '<label class="f">' + esc(f) + (gd[fi] ? '<span class="q">' + esc(gd[fi]) + '</span>' : '') + '</label>' + ta("data-pa", key, selfS.pa[key]); });
        });
        h += '</details>';
      });
    }
    // 2. 문항
    var qs = U.selfQs(a, s);
    h += '<h4 class="sh">② 문항 분석 <span class="small muted">틀린 문항과 △·✕ 문항 ' + qs.length + '개</span></h4>';
    if (!qs.length) h += '<p class="small muted">다시 볼 문항이 없어요. 총평으로 넘어가세요.</p>';
    qs.forEach(function (q) {
      var id = String(q.it.n), info = U.qInfo(a, q.it.n);
      h += '<div class="qcard' + (q.wrong ? " bad" : "") + '"><div class="qhead"><b>' + (q.it.ln || q.it.n) + '번</b> ' + (q.wrong ? '<span class="pill none">오답' + (q.mine ? ' · 내 답 ' + CIR[q.mine] : '') + '</span>' : '<span class="pill done">맞음</span>') +
        (q.mark ? ' <span class="pill progress">내 표시 ' + U.confMark[q.mark] + '</span>' : '') + (q.mark === "o" && q.firstWrong ? ' <span class="pill none">확실했는데 틀림</span>' : '') + '</div>' +
        (info ? '<p class="small muted" style="margin:4px 0">출제 유형(참고): ' + esc(info.t) + ' — ' + esc(info.d) + '</p>' : '') +
        '<select data-ty="' + id + '"><option value="">유형 고르기</option>' + K.types.map(function (t) { return '<option' + ((selfS.ty[id] || "") === t ? " selected" : "") + '>' + esc(t) + '</option>'; }).join("") + '</select>' +
        '<label class="f">왜 이게 답인가 — 내 논리' + (q.wrong ? ' <b class="late">*</b>' : '') + '<span class="q">' + esc(K.qguides.why) + '</span></label>' + ta("data-why", id, selfS.why[id], q.wrong) +
        '<label class="f">출제자의 함정' + (q.wrong ? ' <b class="late">*</b>' : '') + '<span class="q">' + esc(K.qguides.trap) + '</span></label>' + ta("data-trap", id, selfS.trap[id], q.wrong) +
        '<label class="f">다음엔 이렇게<span class="q">' + esc(K.qguides.plan) + '</span></label>' + ta("data-qplan", id, selfS.plan[id]) + '</div>';
    });
    // 3. 총평 · 할 일
    h += '<h4 class="sh">③ 총평</h4>' + K.general.map(function (g) { return '<label class="f">' + esc(g[1]) + (g[3] ? ' <b class="late">*</b>' : '') + (g[2] ? '<span class="q">' + esc(g[2]) + '</span>' : '') + '</label>' + ta("data-g", g[0], selfS.g[g[0]], g[3]); }).join("");
    h += '<h4 class="sh">④ 앞으로 할 일</h4>' + K.todo.map(function (g) { return '<label class="f">' + esc(g[1]) + (g[3] ? ' <b class="late">*</b>' : '') + (g[2] ? '<span class="q">' + esc(g[2]) + '</span>' : '') + '</label>' + ta("data-g", g[0], selfS.g[g[0]], g[3]); }).join("");
    h += '<button class="btn primary" id="selfsend" style="width:100%;margin-top:14px">셀프해설지 제출</button></div>';
    return h;
  }
  function bindOmr(a, s) {
    bindCause(a, s);
    U.$$("[data-sol]").forEach(function (b) { b.onclick = function () { openLecture(a.sol.lid, a.sol.times[+b.getAttribute("data-sol")]); }; });
    clearInterval(coolTimer); clearInterval(clockTimer);
    if (coolLeft(a, s) > 0) coolTimer = setInterval(function () {
      var l = coolLeft(a, s), el = $("#cooldown"), g0 = $("#grade");
      if (!el || cur !== a) { clearInterval(coolTimer); return; }
      if (l <= 0) { clearInterval(coolTimer); renderTask(); U.toast("다시 채점할 수 있어요"); return; }
      el.textContent = mmss(l); if (g0) g0.textContent = "대기 중 · " + mmss(l);
    }, 1000);
    if ($("#golec")) $("#golec").onclick = function () { openLecture($("#golec").getAttribute("data-lid")); };
    U.$$("[data-ci]").forEach(function (b) {
      b.onclick = function () {
        var i = +b.getAttribute("data-ci"), k = b.getAttribute("data-k");
        confs[i] = confs[i] === k ? undefined : k;
        U.$$('[data-ci="' + i + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-k") === confs[i])); });
      };
    });
    U.$$("[data-opt]").forEach(function (b) { b.onclick = function () { optPick = b.getAttribute("data-opt"); renderTask(); }; });
    var rep0 = $("#report");
    if (rep0) rep0.onclick = function () {
      var t = s.attempts, last = t[t.length - 1], items = U.itemsOf(a, s.opt);
      var txt = "[김현석 국어 보고서] " + me.name + "\n" + a.title + (s.opt ? " (" + s.opt + ")" : "") + "\n채점 " + t.length + "/" + (a.maxAttempts || 3) + " · " + t.map(function (x, i) { return (i + 1) + "차 " + x.score + "점"; }).join(" → ") +
        (finished(a, s) ? "\n틀린 문항: " + (last.wrong.map(function (n) { var it = items[n - 1] || {}; return it.ln || n; }).join(", ") || "없음") : "\n틀린 개수: " + last.wrong.length + "개") + (s.secs ? "\n푼 시간: " + Math.round(s.secs / 60) + "분" : "");
      U.copy(txt).then(function (ok) { U.toast(ok ? "복사했어요" : "복사하지 못했어요"); });
    };
    if (a.timeLimit) {
      var tickClock = function () {
        var tm = timerGet(a), el = $("#clock"); if (!el || cur !== a) { clearInterval(clockTimer); return; }
        if (!tm.start) return;
        var used = (tm.end || Date.now()) - tm.start, left = a.timeLimit * 60000 - used;
        el.textContent = left >= 0 ? mmss(left) : "+" + mmss(-left); el.className = "clock" + (left < 0 ? " over" : left < 300000 ? " soon" : "");
        if (!tm.end && left < 0 && !tm.alerted) { tm.alerted = true; timerSet(a, tm); U.toast("제한 시간이 끝났어요"); }
      };
      tickClock(); clockTimer = setInterval(tickClock, 1000);
      if ($("#tstart")) $("#tstart").onclick = function () { timerSet(a, { start: Date.now() }); renderTask(); };
      if ($("#tstop")) $("#tstop").onclick = function () { var tm = timerGet(a); tm.end = Date.now(); timerSet(a, tm); renderTask(); };
      if ($("#treset")) $("#treset").onclick = function () { timerSet(a, {}); renderTask(); };
    }
    U.$$("#omr button[data-c]").forEach(function (b) {
      b.onclick = function () {
        var i = +b.getAttribute("data-i"), c = +b.getAttribute("data-c");
        answers[i] = answers[i] === c ? undefined : c;
        U.$$('#omr button[data-i="' + i + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(+x.getAttribute("data-c") === answers[i])); });
      };
    });
    var g = $("#grade");
    if (g) g.onclick = function () {
      if (a.opt && !optPick) { U.toast("선택과목을 먼저 고르세요"); return; }
      var items = U.itemsOf(a, optPick), blank = [];
      for (var i = 0; i < items.length; i++) if (!answers[i]) blank.push(items[i].ln || items[i].n);
      if (blank.length) { U.toast("안 고른 문항: " + blank.slice(0, 8).join(", ") + (blank.length > 8 ? " …" : "") + "번"); return; }
      var last = s.attempts && s.attempts.length ? s.attempts[s.attempts.length - 1] : null;
      var cool = (a.cooldownMin || 0) * 60000;
      if (last && cool && Date.now() - new Date(last.at) < cool) {
        U.toast(Math.ceil((cool - (Date.now() - new Date(last.at))) / 60000) + "분 뒤에 다시 채점할 수 있어요. 그동안 다시 풀어 보세요."); return;
      }
      var r = U.grade(a, answers, items);
      s.attempts = s.attempts || [];
      if (a.opt) s.opt = optPick;
      var tm = a.timeLimit ? timerGet(a) : {};
      if (tm.start && !s.secs) s.secs = Math.round(((tm.end || Date.now()) - tm.start) / 1000);
      var at = { at: new Date().toISOString(), answers: answers.slice(), wrong: r.wrong, score: r.score };
      if (confs.some(function (x) { return x; })) at.conf = items.map(function (_, i) { return confs[i] || ""; });
      s.attempts.push(at);
      if (finished(a, s) && !a.selfRequired) { s.done = true; s.doneAt = new Date().toISOString(); }
      g.disabled = true;
      S.saveSubmission(s).then(function () { renderTask(); var r = $(".result") || $("#self") || $("#omr"); if (r) { r.scrollIntoView(); window.scrollBy(0, -80); } }, function (e) { g.disabled = false; U.toast("저장 실패: " + e.message); });
    };
    var send = $("#selfsend");
    if (send) {
      var root0 = $("#self");
      root0.addEventListener("input", function (e) {
        var t = e.target, m;
        if (t.getAttribute("data-pa")) selfS.pa[t.getAttribute("data-pa")] = t.value;
        else if (t.getAttribute("data-pt")) { t.value = t.value.replace(/[^0-9]/g, "").slice(0, 3); selfS.ptime[t.getAttribute("data-pt")] = t.value; }
        else if (t.getAttribute("data-why")) selfS.why[t.getAttribute("data-why")] = t.value;
        else if (t.getAttribute("data-trap")) selfS.trap[t.getAttribute("data-trap")] = t.value;
        else if (t.getAttribute("data-qplan")) selfS.plan[t.getAttribute("data-qplan")] = t.value;
        else if (t.getAttribute("data-g")) selfS.g[t.getAttribute("data-g")] = t.value;
        if (t.value && t.value.trim().length >= 5) t.style.borderColor = "";
        selfStore(a);
      });
      root0.addEventListener("change", function (e) { var t = e.target; if (t.getAttribute("data-ty") != null) { selfS.ty[t.getAttribute("data-ty")] = t.value; selfStore(a); } });
      send.onclick = function () {
        var empty = 0, firstEl = null;
        U.$$("#self textarea[data-req]").forEach(function (t) { if (t.value.trim().length < 5) { empty++; t.style.borderColor = "var(--pen)"; if (!firstEl) firstEl = t; } else t.style.borderColor = ""; });
        if (empty) { U.toast("빨간 칸 " + empty + "개를 채워 주세요 (5자 이상)"); firstEl.scrollIntoView({ block: "center" }); return; }
        var items = {}; for (var k in selfS.why) if (selfS.why[k]) items[k] = selfS.why[k];
        s.self = JSON.parse(JSON.stringify(selfS)); s.self.summary = selfS.g["g-one"] || ""; s.self.items = items;
        s.done = true; s.doneAt = new Date().toISOString();
        send.disabled = true;
        S.saveSubmission(s).then(function () { try { localStorage.removeItem(selfKey(a)); } catch (e) { /* 무시 */ } U.toast("제출했어요"); renderTask(); }, function (e) { send.disabled = false; U.toast("저장 실패: " + e.message); });
      };
    }
  }

  /* ---------- 약술형 (예전 약술 논술 OMR과 같은 채점) ---------- */
  function yKey(a) { return "khs-y-" + a.id + "-" + me.uid; }
  function yDraft(a) { try { return JSON.parse(localStorage.getItem(yKey(a)) || "null"); } catch (e) { return null; } }
  function ySave(a) { try { localStorage.setItem(yKey(a), JSON.stringify({ at: new Date().toISOString(), answers: answers, conf: confs })); } catch (e) { /* 무시 */ } }
  function yHtml(a, s) {
    var tries = s.attempts ? s.attempts.length : 0, max = a.maxAttempts || 3, fin = finished(a, s), cool = coolLeft(a, s), locked = fin || s.done || cool > 0;
    var auto = U.yAutoMax(a), h = "";
    if (tries) {
      var last = s.attempts[tries - 1];
      h += '<div class="result' + (last.pts >= auto ? "" : " bad") + '"><div class="big">' + last.pts + ' <small style="font-size:.5em">/ ' + auto + '점</small></div>' +
        '<p>자동 채점 ' + last.correct + '/' + last.graded + '칸' + (last.wrongs.length ? ' · <b class="late">틀린 칸 ' + last.wrongs.join(", ") + '</b>' : ' · 자동 채점 만점') + '</p>' +
        (last.partials.length ? '<p class="small">🔶 선생님 확인: ' + esc(last.partials.join(", ")) + '</p>' : '') +
        (a.essayPts ? '<p class="small muted">✍️ 서술형 ' + a.essayPts + '점은 선생님이 채점해요.</p>' : '') +
        '<div class="attempts">' + s.attempts.map(function (t, i) { return '<span>' + (i + 1) + '차 ' + t.pts + '점</span>'; }).join("") + '</div>';
      if (cool > 0) h += '<p class="cool">⏳ 다음 채점까지 <b id="cooldown">' + mmss(cool) + '</b> · 그동안 다시 고민해 보세요.</p>';
      if (!fin && !s.done) h += '<p class="small muted" style="margin-top:6px">남은 채점 ' + (max - tries) + '번 · 정답은 공개되지 않아요.</p>';
      if ((fin || s.done) && s.attempts[0].conf) {
        var t0 = s.attempts[0], bad = [], lucky = [];
        a.yitems.forEach(function (it, qi) { var w = t0.wrongs.some(function (x) { return x.indexOf(it.n + "-") === 0; }); if (t0.conf[qi] === "o" && w) bad.push(it.n + "번"); if ((t0.conf[qi] === "t" || t0.conf[qi] === "x") && !w) lucky.push(it.n + "번"); });
        if (bad.length || lucky.length) h += '<p class="small" style="margin-top:8px"><b>위험 문항</b> ' + (bad.length ? '<span class="pill none">○인데 틀림</span> ' + bad.join(", ") + ' ' : '') + (lucky.length ? '<span class="pill progress">애매·모름인데 맞음</span> ' + lucky.join(", ") : '') + '</p>';
      }
      if (s.feedback) h += '<p style="margin-top:10px"><b>선생님 최종 점수 ' + esc(s.feedback.score) + '점</b>' + (s.feedback.comment ? '<br><span style="white-space:pre-wrap">' + esc(s.feedback.comment) + '</span>' : '') + '</p>';
      h += '</div>';
    } else h += '<div class="card guide small">종이 문제지로 풀고 답만 입력하세요. 띄어쓰기와 문장 부호는 채점에 영향이 없어요. 채점은 최대 <b>' + max + '번</b>' + (a.cooldownMin ? ', 사이에 <b>' + a.cooldownMin + '분</b> 대기' : '') + '. 문항마다 ○ 확실 · △ 애매 · ✕ 모름도 표시하세요.</div>';
    var slot = 0;
    h += '<div id="yq">';
    a.yitems.forEach(function (it, qi) {
      var cnt = it.score && it.score.mode === "count";
      h += '<div class="card ycard"><div class="yhead"><b>' + it.n + '번</b><span class="tag">' + esc(it.univ || "") + ' 변형</span><span class="small muted">' + esc(it.area || "") + ' · ' + it.pts + '점</span><span style="flex:1"></span><span class="conf">' +
        ["o", "t", "x"].map(function (k) { return '<button type="button" data-yc="' + qi + '" data-k="' + k + '" aria-label="' + it.n + '번 ' + U.confName[k] + '" aria-pressed="' + (confs[qi] === k) + '"' + (locked ? " disabled" : "") + '>' + U.confMark[k] + '</button>'; }).join("") + '</span></div>' +
        '<p class="small muted" style="margin:4px 0 8px">' + esc(it.src || "") + (cnt ? ' · 맞힌 칸 수로 채점(' + it.score.table.slice(1).join("·") + '점)' : '') + '</p>';
      it.blanks.forEach(function (b) {
        var v = answers[slot] || "";
        if (b.essay) h += '<div class="field"><label>' + esc(b.label) + ' <span class="small muted">' + b.essay.limit + '자 이내 · ' + b.pts + '점 · 선생님 채점</span></label><textarea class="yin" data-slot="' + slot + '" rows="3"' + (locked ? " disabled" : "") + '>' + esc(v) + '</textarea><span class="hint" data-cnt="' + slot + '">' + v.length + ' / ' + b.essay.limit + '자</span></div>';
        else h += '<div class="yrow"><span class="ylab">' + esc(b.label) + (b.limit ? '<small>' + b.limit + '자 이내</small>' : '') + '</span><input type="text" class="yin" data-slot="' + slot + '" value="' + esc(v) + '" autocomplete="off" autocapitalize="off" spellcheck="false"' + (locked ? " disabled" : "") + '><span class="small muted">' + (cnt ? "" : b.pts) + '</span></div>';
        slot++;
      });
      h += '</div>';
    });
    h += '</div>';
    if (!fin && !s.done) h += '<div class="stickybar"><button class="btn primary" id="ygrade"' + (cool > 0 ? " disabled" : "") + '>' + (cool > 0 ? "대기 중 · " + mmss(cool) : "채점하기 (" + (tries + 1) + "/" + max + ")") + '</button></div>';
    if (s.done) h += '<div class="card" style="margin-top:12px"><b>제출 완료</b> <span class="muted small">' + U.fmtDate(s.doneAt, true) + '</span></div>';
    return h;
  }
  function bindY(a, s) {
    clearInterval(coolTimer);
    if (coolLeft(a, s) > 0) coolTimer = setInterval(function () {
      var l = coolLeft(a, s), el = $("#cooldown"), g0 = $("#ygrade");
      if (!el || cur !== a) { clearInterval(coolTimer); return; }
      if (l <= 0) { clearInterval(coolTimer); renderTask(); U.toast("다시 채점할 수 있어요"); return; }
      el.textContent = mmss(l); if (g0) g0.textContent = "대기 중 · " + mmss(l);
    }, 1000);
    U.$$(".yin").forEach(function (inp) {
      inp.oninput = function () {
        var i = +inp.getAttribute("data-slot"); answers[i] = inp.value; ySave(a);
        var c = document.querySelector('[data-cnt="' + i + '"]'); if (c) c.textContent = inp.value.length + " / " + c.textContent.split("/")[1].trim();
      };
    });
    U.$$("[data-yc]").forEach(function (b) {
      b.onclick = function () {
        var i = +b.getAttribute("data-yc"), k = b.getAttribute("data-k"); confs[i] = confs[i] === k ? undefined : k; ySave(a);
        U.$$('[data-yc="' + i + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-k") === confs[i])); });
      };
    });
    var g = $("#ygrade");
    if (g) g.onclick = function () {
      if (coolLeft(a, s) > 0) return;
      var total = U.ySlots(a.yitems), filled = 0;
      for (var i = 0; i < total; i++) if (answers[i] && String(answers[i]).trim()) filled++;
      if (filled < total && !g.getAttribute("data-armed")) { g.setAttribute("data-armed", "1"); g.textContent = "빈칸 " + (total - filled) + "개 · 그래도 채점하려면 한 번 더"; return; }
      var r = U.yGrade(a.yitems, answers), auto = U.yAutoMax(a);
      s.attempts = s.attempts || [];
      var at = { at: new Date().toISOString(), answers: a.yitems.length ? answers.slice(0, total).map(function (x) { return x || ""; }) : [], pts: r.pts, correct: r.correct, graded: r.graded, wrongs: r.wrongs, partials: r.partials, wrong: [], score: auto ? Math.round(r.pts / auto * 100) : 0 };
      if (confs.some(function (x) { return x; })) at.conf = a.yitems.map(function (_, i) { return confs[i] || ""; });
      s.attempts.push(at);
      if (finished(a, s)) { s.done = true; s.doneAt = new Date().toISOString(); }
      g.disabled = true;
      S.saveSubmission(s).then(function () { renderTask(); window.scrollTo(0, 0); }, function (e) { g.disabled = false; U.toast("저장 실패: " + e.message); });
    };
  }
  // 논술 답안: 쓰기·제출·첨삭 결과·고쳐 쓰기는 essay.js가 맡는다
  function essayHtml(a, s) { return KHS.essay.studentHtml(a, s); }
  function bindEssay(a, s) { KHS.essay.bindStudent(a, s, { save: function (x) { return S.saveSubmission(x); }, rerender: renderTask }); }

  /* ---------- 시작 ---------- */
  function boot() {
    if (S.mode === "demo") {
      var bn = document.createElement("div"); bn.className = "demo-banner";
      bn.innerHTML = '데모 모드 · 예시 데이터입니다. <button id="reset">처음 상태로</button>';
      document.body.insertBefore(bn, root);
      $("#reset").onclick = function () { S.resetDemo().then(function () { location.reload(); }); };
    }
    S.init().then(function () {
      S.onAuth(function (u) {
        me = u;
        if (KHS.helper && (!u || !me || !me.uid)) KHS.helper.unmount(); // 로그아웃하면 도우미와 나눈 말도 지운다
        if (!u) return renderLogin();
        if (u.error) { root.innerHTML = '<div class="login"><div class="card">로그인 정보를 불러오지 못했어요: ' + esc(u.error) + '</div></div>'; return; }
        if (u.role === "teacher") {
          if (/[?&]preview=1/.test(location.search)) return startPreview(u);
          if (S.mode === "demo") return renderLogin();
          // 선생님 계정으로 학생 페이지에 왔을 때: 바로 넘기지 않고 고르게 한다
          root.innerHTML = '<div class="login">' + homeLogo("big") + U.compo() + '<h1>선생님 계정이에요</h1><p class="lead">' + esc(u.email || "") + ' 로 로그인돼 있어요.</p>' +
            '<div class="card" style="margin-top:16px;display:grid;gap:10px"><a class="btn primary" style="width:100%" href="teacher.html">선생님 화면으로</a>' +
            '<a class="btn" style="width:100%" href="app.html?preview=1">학생 화면 미리보기</a>' +
            '<button class="btn" style="width:100%" id="other">로그아웃하고 학생 계정으로 로그인</button>' +
            '<p class="small muted">학생 계정으로 직접 써 보려면 크롬 시크릿 창(⌘+Shift+N)이나 다른 크롬 프로필에서 여는 게 편해요. 선생님 로그인이 그대로 유지돼요.</p></div></div>';
          $("#other").onclick = function () { S.signOut(); };
          return;
        }
        if (u.status === "pending") return !KHS.signup.on() && savedCode() && consentAt() && looksName(u.name) ? autoJoin() : renderJoin();
        if (u.status !== "active") { root.innerHTML = '<div class="login">' + homeLogo("big") + U.compo() + '<h1>수강이 끝난 계정이에요</h1><p class="lead">다시 들으려면 선생님께 말씀해 주세요.</p><p style="text-align:center;margin-top:16px"><button class="btn" id="out">로그아웃</button></p></div>'; $("#out").onclick = function () { S.signOut(); }; return; }
        if (!u.consentAt) return renderConsentGate(enter);
        enter();
      });
    }).catch(function (e) { root.innerHTML = '<div class="login"><div class="card">시작하지 못했어요: ' + esc(e.message) + '</div></div>'; });
  }
  /* ---------- 선생님 미리보기: 학생 화면을 보되 아무것도 저장하지 않는다 ---------- */
  function startPreview(u) {
    var mem = { subs: [], views: [], qs: [], msgs: [], thread: null };
    function keep(list, key) { return function (o) { o = JSON.parse(JSON.stringify(o)); if (key && !o[key]) o[key] = "p" + Date.now() + Math.random(); var i = -1; list.forEach(function (x, j) { if (key && x[key] === o[key]) i = j; }); if (i >= 0) list[i] = o; else list.push(o); return Promise.resolve(o); }; }
    S.saveSubmission = function (o) { o.id = o.aid + "_" + o.uid; return keep(mem.subs, "id")(o); };
    S.listMySubmissions = function () { return Promise.resolve(JSON.parse(JSON.stringify(mem.subs))); };
    S.saveLive = function (aid, uid, sid, rec) { var l = null; mem.subs.forEach(function (x) { if (x.aid === aid) l = x; }); if (!l) { l = { id: aid + "_" + uid, aid: aid, uid: uid, live: {} }; mem.subs.push(l); } l.live[sid] = JSON.parse(JSON.stringify(rec)); return Promise.resolve(); };
    S.saveView = function (o) { o.id = o.kind + "_" + o.ref + "_" + o.uid; return keep(mem.views, "id")(o); };
    S.listMyViews = function () { return Promise.resolve(JSON.parse(JSON.stringify(mem.views))); };
    S.saveQuestion = keep(mem.qs, "id");
    S.listMyQuestions = function () { return Promise.resolve(JSON.parse(JSON.stringify(mem.qs))); };
    S.sendMessage = keep(mem.msgs, "id");
    S.listMessages = function () { return Promise.resolve(JSON.parse(JSON.stringify(mem.msgs))); };
    S.saveThread = function (t) { mem.thread = mem.thread || {}; for (var k in t) mem.thread[k] = t[k]; return Promise.resolve(mem.thread); };
    S.getThread = function () { return Promise.resolve(mem.thread); };
    S.updateMe = function () { return Promise.resolve(); };
    S.listClasses().then(function (c) {
      classes = c;
      var pick = ""; try { pick = localStorage.getItem("khs-preview-class") || ""; } catch (e) { /* 무시 */ }
      if (!c.some(function (x) { return x.id === pick; })) pick = c.length ? c[0].id : "";
      me = { uid: u.uid, name: "미리보기", role: "student", status: "active", classIds: pick ? [pick] : [], consentAt: new Date().toISOString(), preview: true };
      tab = "todo";
      return loadAll();
    }).then(loadHelper).then(function () { renderMain(); }).catch(function (e) { root.innerHTML = '<div class="login"><div class="card">미리보기를 열지 못했어요: ' + esc(e.message) + '</div></div>'; });
  }
  boot();
})();
