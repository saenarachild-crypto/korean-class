/* 선생님 화면 · 학생 한눈에 보기 (오늘 챙길 학생 / 학생 명단 / 학생 한 명)
   teacher.js가 읽어 둔 자료를 ctx로 받아 그리기만 한다. 저장은 KHS.store의 있던 함수만 쓴다. */
(function () {
  var KHS = window.KHS, U = KHS.u, S = KHS.store, $ = U.$, esc = U.esc, DAY = 86400000;
  var R = KHS.roster = {};
  var X = null, I = null, open = null, wkSel = "", editing = false, pick = "", sort = "care", find = "", draft = {}, spread = {}, lastFocus = null;
  var WD = ["일", "월", "화", "수", "목", "금", "토"];

  /* ---------- 자료 정리 ---------- */
  function midnight(d) { d = new Date(d); d.setHours(0, 0, 0, 0); return d; }
  function shared(a, b) { return (a || []).some(function (x) { return (b || []).indexOf(x) >= 0; }); }
  function use(ctx) {
    X = ctx; I = { sub: {}, view: {}, q: {}, m: {}, th: {}, week: {}, watch: null, st: {} };
    X.subs.forEach(function (s) { (I.sub[s.uid] = I.sub[s.uid] || {})[s.aid] = s; });
    X.views.forEach(function (v) { (I.view[v.uid] = I.view[v.uid] || []).push(v); });
    X.questions.forEach(function (q) { (I.q[q.uid] = I.q[q.uid] || []).push(q); });
    X.messages.forEach(function (m) { (I.m[m.uid] = I.m[m.uid] || []).push(m); });
    X.threads.forEach(function (t) { I.th[t.uid] = t; });
  }
  function active() { return X.students.filter(function (s) { return s.status === "active"; }); }
  function seen(uid, lid) { var vs = I.view[uid] || []; for (var i = 0; i < vs.length; i++) if (vs[i].kind === "lec" && vs[i].ref === lid) return vs[i]; return null; }
  function dayOf(a) { var m = /^w\d+-d(\d+)-/.exec(a.id || "") || /(\d+)일차/.exec(a.title || ""); return m ? +m[1] : 0; }
  function areaOf(a) { return /독서/.test(a.title) ? "독서" : /문학/.test(a.title) ? "문학" : (a.items && a.items[0] && a.items[0].area) || "과제"; }
  // 그 반이 지금 하고 있는 주: 이미 열린 과제 가운데 가장 늦게 열린 주차
  function weekOf(cid, label) {
    var key = cid + "|" + (label || ""); if (I.week[key] !== undefined) return I.week[key];
    var now = new Date(), best = null;
    X.assignments.forEach(function (a) {
      if (a.classIds.indexOf(cid) < 0 || !a.week || !dayOf(a) || (label && a.week !== label) || (a.openAt && new Date(a.openAt) > now)) return;
      if (!best || (a.openAt || a.due) > (best.openAt || best.due)) best = a;
    });
    if (!best) return (I.week[key] = null);
    var w = { label: best.week, cid: cid, days: [], extra: [], n: 0 }, due = 0;
    X.assignments.forEach(function (a) {
      if (a.classIds.indexOf(cid) < 0 || a.week !== best.week) return;
      var d = dayOf(a), l = null;
      if (!d) { w.extra.push(a); return; }
      X.lectures.forEach(function (x) { if ((x.needAssign && x.needAssign.id === a.id) || (a.sol && a.sol.lid === x.id)) l = x; });
      while (w.days.length < d) w.days.push({ n: w.days.length + 1, sets: [] });
      w.days[d - 1].sets.push({ a: a, l: l, area: areaOf(a) }); due = Math.max(due, +new Date(a.due));
    });
    w.days.forEach(function (d) { d.sets.sort(function (p, q) { return p.area < q.area ? -1 : 1; }); });
    w.extra.sort(function (p, q) { return new Date(p.openAt || p.due) - new Date(q.openAt || q.due); });
    w.start = midnight(due); w.start.setDate(w.start.getDate() - (w.days.length - 1));
    w.today = Math.round((midnight(now) - w.start) / DAY) + 1;
    return (I.week[key] = w);
  }
  function weekLabels(st) { // 그 학생 반에서 이미 열린 주차들
    var now = new Date(), o = [];
    X.assignments.forEach(function (a) { if (dayOf(a) && a.week && shared(a.classIds, st.classIds) && !(a.openAt && new Date(a.openAt) > now) && o.indexOf(a.week) < 0) o.push(a.week); });
    return o.sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); });
  }
  function dateOf(w, n) { var d = new Date(w.start); d.setDate(d.getDate() + n - 1); return d; }
  function stuWeek(st, cid, label) {
    if (cid) return weekOf(cid, label);
    var b = null; st.classIds.forEach(function (c) { var w = weekOf(c, label); if (w && (!b || w.start > b.start)) b = w; });
    return b;
  }
  function tried(s) { return !!(s && ((s.attempts && s.attempts.length) || s.done)); }
  function setState(st, w, d, x) { // full 과제와 강의 모두 · half 하나만 · miss 지났는데 안 함 · wait 아직
    var s = (I.sub[st.uid] || {})[x.a.id], v = x.l && seen(st.uid, x.l.id), ok = tried(s), saw = !x.l || !!(v && v.done);
    var past = d.n < w.today && !(st.joinedAt && midnight(st.joinedAt) > dateOf(w, d.n));
    return { s: s, v: v, ok: ok, saw: saw, k: ok && saw ? "full" : ok || (v && (v.done || v.pct)) ? "half" : past ? "miss" : "wait", late: past && !ok };
  }
  // 이번 주 말고도 지난 2주 안에 마감됐는데 한 번도 안 푼 과제. 주차가 없는 반(논술 등)은 이것으로 본다
  function overdue(st, w) {
    var now = Date.now();
    return X.assignments.filter(function (a) {
      var due = +new Date(a.due); if (!(due < now && now - due < 14 * DAY) || a.type === "material" || !shared(a.classIds, st.classIds)) return false;
      if (w ? (a.week === w.label || !dayOf(a)) : false) return false;
      return !(st.joinedAt && due < +new Date(st.joinedAt));
    });
  }
  function lastStudy(uid) {
    var ds = U.studyDays(I.view[uid], Object.keys(I.sub[uid] || {}).map(function (k) { return I.sub[uid][k]; }), I.q[uid]);
    var k = Object.keys(ds).sort(); return { days: ds, last: k[k.length - 1] || "" };
  }
  function ago(ymd) { if (!ymd) return "기록 없음"; var n = Math.round((midnight(new Date()) - midnight(ymd + "T00:00:00")) / DAY); return n <= 0 ? "오늘" : n === 1 ? "어제" : n + "일 전"; }
  function watch(uid) {
    if (!I.watch) { I.watch = {}; X.watchList().forEach(function (w) { I.watch[w.st.uid] = w.why; }); }
    return I.watch[uid] || [];
  }
  function status(st, cid) {
    var key = st.uid + "|" + (cid || ""); if (I.st[key]) return I.st[key];
    var w = stuWeek(st, cid), r = { w: w, why: [], first: null, behind: 0, open: 0 };
    if (w) w.days.forEach(function (d) {
      var miss = d.sets.filter(function (x) { return setState(st, w, d, x).late; });
      if (miss.length) { r.behind++; r.open += miss.length; if (!r.first) r.first = { d: d, x: miss[0] }; }
    });
    var od = overdue(st, w), left = od.filter(function (a) { return U.subState(a, (I.sub[st.uid] || {})[a.id]) === "none"; });
    // 쉬는 중·기록 없음은 할 과제가 남아 있을 때만 센다(다 끝냈거나 반의 첫 수업 전이라 열린 과제가 없으면 챙길 일이 아니다)
    var ws = watch(st.uid).filter(function (x) { return !/쉬는 중|기록 없음/.test(x) || (w ? r.behind >= 2 : left.length > 0); });
    if (r.behind) r.why.push(w.today > w.days.length + 1 ? w.label + " 과제 " + r.open + "개 안 풂" : r.behind + "일 치 밀림");
    if (left.length) r.why.push((w ? "지난주 과제 " : "마감 지난 과제 ") + left.length + "개 안 " + (w ? "풂" : "냄"));
    ws.forEach(function (x) { if (!(r.behind && /마감 지난 강의/.test(x))) r.why.push(x); });
    r.open += left.length; r.lv = r.behind >= 2 || left.length >= 2 || ws.length ? "care" : r.behind || left.length ? "slow" : w ? (w.today >= 1 ? "ok" : "idle") : od.length ? "ok" : "idle";
    r.name = r.lv === "idle" && !w ? "이번 주 과제 없음" : LV[r.lv];
    r.act = lastStudy(st.uid);
    return (I.st[key] = r);
  }
  var LV = { care: "챙기기", slow: "조금 늦음", ok: "잘 따라옴", idle: "시작 전" }, RANK = { care: 0, slow: 1, ok: 2, idle: 3 };
  function openQs(uid) { return (I.q[uid] || []).filter(function (q) { return q.status === "open"; }); }
  function unread(uid) { var t = I.th[uid]; return !!(t && t.lastFrom === "student" && (!t.teacherReadAt || t.teacherReadAt < t.lastAt)); }
  function clsName(id) { return X.cls(id).name; }
  function stuCls(st) { return st.classIds.map(clsName).join(", "); }
  function info(uid) { return X.infos[uid] || {}; }
  // 신상 칸은 가입 화면(js/signup.js)의 목록을 그대로 쓴다. 거기서 칸이 바뀌면 여기도 저절로 바뀐다. 이름과 부모님 번호는 users 문서에 있다
  var SHORT = { korGrade: "국어", mathGrade: "수학", exam: "본 시험", phone: "본인", history: "국어 공부한 내력", help: "도움이 필요한 부분" };
  function fields() { return KHS.signup.F.filter(function (f) { return f.k !== "name" && f.k !== "parentPhone"; }); }
  function val(f, i) { return KHS.signup.show(f.k, i); }
  function lab(f) { return SHORT[f.k] || f.t; }
  function noInfo(st) { return !(X.infos[st.uid] && X.infos[st.uid].agreedAt); }
  function oneLine(uid) { // 학교 · 희망 학과 · 등급처럼 짧은 칸만
    var i = info(uid); return fields().filter(function (f) { return !f.tel && !f.area && f.k !== "exam" && i[f.k]; }).map(function (f) { var v = val(f, i); return f.sel ? lab(f) + " " + v : v === "미정" ? "학과 미정" : v; }).join(" · ");
  }
  function firsts(uid) { // 첫 채점 점수, 푼 차례대로
    return X.assignments.filter(function (a) { var s = (I.sub[uid] || {})[a.id]; return a.type === "omr" && s && s.attempts && s.attempts.length; })
      .map(function (a) { var s = I.sub[uid][a.id]; return { a: a, s: s, p: s.attempts[0].score, at: s.attempts[0].at }; }).sort(function (x, y) { return x.at < y.at ? -1 : 1; });
  }
  function avg(list) { return list.length ? Math.round(list.reduce(function (n, x) { return n + x; }, 0) / list.length) : null; }
  function weekAvg(st, w) { return w ? avg(firsts(st.uid).filter(function (f) { return f.a.week === w.label && dayOf(f.a); }).map(function (f) { return f.p; })) : null; }

  /* ---------- 문구와 저장 ---------- */
  function nudge(st, r) {
    var n = U.callName(st.name), why = r.why.join(" ");
    if (r.first && r.behind) return n + ", " + r.w.label + " " + r.first.d.n + "일차 " + r.first.x.area + "부터 비어 있더라. 오늘은 그 지문 하나만 먼저 풀고 채점해 보자. 막히는 데 있으면 질문 남겨 줘.\n" + U.appUrl("a=" + r.first.x.a.id);
    if (/하락/.test(why)) return n + ", 최근 과제 점수가 조금 내려가서 걱정돼서 연락했어. 막히는 부분 있으면 질문 탭에 남겨 줘.\n" + U.appUrl();
    if (/보충|연속 '하'/.test(why)) return n + ", 강의 보충 학습이 아직 남아 있더라. 그 강의를 열면 다시 볼 장면이랑 문제가 바로 나와. 오늘 해 보고, 그래도 모르겠으면 질문 남겨 줘.\n" + U.appUrl();
    if (r.lv === "ok") return n + ", 이번 주 과제 꾸준히 하고 있는 거 보고 있어. 잘하고 있다. 이대로 가자.\n" + U.appUrl();
    return n + ", 며칠째 공부 기록이 안 보여서 연락했어. 오늘 과제 하나만 열어 보자!\n" + U.appUrl();
  }
  // 카톡: 휴대폰은 공유 창, 컴퓨터는 복사. 취소했거나 복사가 안 되면 '연락함'으로 세지 않는다
  function kakao(t) {
    var mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ""));
    if (mobile && navigator.share) return U.share(t).then(function (r) { return r !== "cancel"; });
    return U.copy(t).then(function (ok) { U.toast(ok ? "복사했어요. 카톡에 붙여 넣으세요" : "복사하지 못했어요. 문구를 길게 눌러 복사해 주세요"); return ok; });
  }
  function contacted(st) { return st.contactAt && Date.now() - new Date(st.contactAt) < 2 * DAY; }
  function markContact(st) { st.contactAt = new Date().toISOString(); return S.saveUser(S.mode === "firebase" ? { uid: st.uid, contactAt: st.contactAt } : st); }
  function sendMsg(st, text) {
    var at = new Date().toISOString();
    return S.sendMessage({ uid: st.uid, from: "teacher", kind: "msg", text: text, at: at }).then(function () { return S.saveThread({ uid: st.uid, name: st.name, lastAt: at, lastFrom: "teacher", teacherReadAt: at }); });
  }
  function done(msg, p) { return p.then(function () { U.toast(msg); return X.reload(); }, function (e) { U.toast("저장하지 못했어요: " + e.message); }); }
  function answer(q, text, tag, pub) {
    q.answer = { text: text, tag: tag, at: new Date().toISOString() }; q.status = "answered";
    return S.saveQuestion(q).then(function () {
      if (!pub) return;
      return S.saveFaq({ classIds: [q.classId], refTitle: q.refTitle || "", q: q.text, a: text, tag: tag, at: new Date().toISOString() }).then(function (f) { q.faqId = f.id; return S.saveQuestion(q); });
    });
  }

  /* ---------- 같이 쓰는 조각 ---------- */
  function area(key, label, ph, val) { return '<label class="rs-sr" for="' + key + '">' + esc(label) + '</label><textarea id="' + key + '" data-draft="' + key + '" placeholder="' + esc(ph) + '">' + esc(draft[key] != null ? draft[key] : val || "") + '</textarea>'; }
  function whoBtn(st, extra) { return '<button class="rs-who" data-stu="' + esc(st.uid) + '"><b>' + esc(st.name) + '</b><span>' + esc(extra || stuCls(st)) + '</span></button>'; }
  function openBtn(k, label) { var on = !!spread[k]; return '<button class="btn small rs-go" data-spread="' + esc(k) + '" aria-expanded="' + on + '">' + (on ? "접기" : label) + '</button>'; }
  function qFrom(q) { return (q.refTitle || "자유 질문") + (q.qnum ? " · " + q.qnum + "번" : "") + (q.time != null ? " · " + KHS.player.fmtTime(q.time) + " 장면" : "") + " · " + U.fmtDate(q.at, true); }
  function qSay(q) { return '<p class="rs-say">' + esc(q.text) + '</p>' + (q.link ? '<p><a class="small" href="' + esc(q.link) + '" target="_blank" rel="noopener">첨부 사진 보기</a></p>' : ""); }
  function qBlock(q, p) {
    var k = p + "q" + q.id;
    return '<div class="rs-ans" data-q="' + esc(q.id) + '">' + (p === "t" ? "" : '<p class="rs-from">' + esc(qFrom(q)) + '</p>' + qSay(q)) + area(k, "답변", "답을 쓰면 학생 앱에 바로 보여요") +
      '<div class="rs-acts"><button class="btn primary small" data-answer="' + k + '">답하기</button><label class="rs-ck"><input type="checkbox" data-faq> 이름 빼고 모두에게 공개</label><label class="rs-tag"><span class="rs-sr">질문 유형</span><select data-tag>' + X.qtags.map(function (t) { return "<option>" + esc(t) + "</option>"; }).join("") + '</select></label></div></div>';
  }
  function bindCommon(root) {
    U.$$("[data-draft]", root).forEach(function (t) { t.oninput = function () { draft[t.getAttribute("data-draft")] = t.value; }; });
    U.$$("[data-stu]", root).forEach(function (b) { b.onclick = function () { R.openStu(b.getAttribute("data-stu")); }; });
    U.$$("[data-answer]", root).forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute("data-answer"), el = b.closest("[data-q]"), id = el.getAttribute("data-q"), t = document.getElementById(k).value.trim();
        var q = X.questions.filter(function (x) { return x.id === id; })[0];
        if (!t) return U.toast("답변을 써 주세요");
        b.disabled = true; delete draft[k]; done("답했어요", answer(q, t, el.querySelector("[data-tag]").value, el.querySelector("[data-faq]").checked));
      };
    });
    U.$$("[data-reply]", root).forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute("data-reply"), st = X.stu(b.getAttribute("data-uid")), t = document.getElementById(k).value.trim();
        if (!t) return U.toast("내용을 써 주세요");
        b.disabled = true; delete draft[k]; done("보냈어요", sendMsg(st, t));
      };
    });
    U.$$("[data-kakao],[data-inapp]", root).forEach(function (b) {
      b.onclick = function () {
        var kk = b.hasAttribute("data-kakao"), k = b.getAttribute(kk ? "data-kakao" : "data-inapp"), st = X.stu(b.getAttribute("data-uid")), t = document.getElementById(k).value.trim();
        if (!t) return U.toast("내용을 써 주세요");
        if (kk) return kakao(t).then(function (ok) { if (!ok) return; delete draft[k]; return markContact(st).then(X.reload); });
        b.disabled = true; delete draft[k]; done(st.name + " 학생 앱으로 보냈어요", sendMsg(st, t).then(function () { return markContact(st); }));
      };
    });
  }
  function nudgeBox(st, r, p) {
    var k = p + "n" + st.uid;
    return '<div class="rs-ans">' + area(k, st.name + " 학생에게 보낼 문구", "", nudge(st, r)) + '<div class="rs-acts"><button class="btn primary small" data-kakao="' + k + '" data-uid="' + esc(st.uid) + '">카톡으로 보내기</button><button class="btn small" data-inapp="' + k + '" data-uid="' + esc(st.uid) + '">학생 앱으로 보내기</button></div></div>';
  }

  /* ---------- 오늘 ---------- */
  // 밀린 학생(챙기기와 조금 늦음). 이틀 안에 연락한 학생은 따로 둔다. 「오늘」과 「과제 현황」이 함께 쓴다
  function lateOf() {
    var all = active().map(function (s) { return { st: s, r: status(s) }; }).filter(function (x) { return x.r.lv === "care" || x.r.lv === "slow"; })
      .sort(function (x, y) { return RANK[x.r.lv] - RANK[y.r.lv] || y.r.open - x.r.open || (x.st.name < y.st.name ? -1 : 1); });
    return { late: all.filter(function (x) { return !contacted(x.st); }), told: all.filter(function (x) { return contacted(x.st); }) };
  }
  R.late = function (ctx) { use(ctx); return lateOf(); };
  R.copyLate = function (ctx) {
    use(ctx); var late = lateOf().late;
    if (KHS.contact) return X.go("contact", { kind: "late", cls: "" });
    U.copy(late.map(function (x) { var k = "tn" + x.st.uid; return "[" + x.st.name + "]\n" + (draft[k] != null ? draft[k] : nudge(x.st, x.r)); }).join("\n\n")).then(function (ok) { U.toast(ok ? late.length + "명 문구를 복사했어요" : "복사하지 못했어요"); });
  };
  R.today = function (ctx) {
    use(ctx);
    var pend = X.students.filter(function (s) { return s.status === "pending"; });
    var qs = X.questions.filter(function (q) { return q.status === "open"; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
    var ms = active().filter(function (s) { return unread(s.uid); });
    var L = lateOf(), late = L.late, told = L.told;
    var ess = X.essays(), who = {};
    pend.concat(ms).forEach(function (s) { who[s.uid] = 1; }); qs.forEach(function (q) { who[q.uid] = 1; }); late.forEach(function (x) { who[x.st.uid] = 1; });
    var n = Object.keys(who).length, d = new Date();
    function tile(id, label, c) { return '<button class="rs-tile' + (c ? "" : " zero") + '" data-jump="' + id + '"><b>' + c + '</b><span>' + label + '</span></button>'; }
    var h = '<div class="rs-hi"><p>' + (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + WD[d.getDay()] + '요일</p><h1>' + (n ? "챙길 학생이 " + n + "명 있어요" : "지금 챙길 학생이 없어요") + '</h1></div>' + X.liveHtml +
      '<div class="rs-tiles">' + tile("rs-join", "가입 승인", pend.length) + tile("rs-q", "질문", qs.length) + tile("rs-m", "메시지", ms.length) + tile("rs-late", "밀린 학생", late.length) + '</div><div class="rs-two"><div class="rs-main">';
    if (pend.length) {
      var req = pend.filter(function (s) { return s.requestClass; });
      h += '<section id="rs-join"><div class="rs-h"><h2>가입 승인</h2>' + (req.length > 1 ? '<button class="btn small" id="rsall">초대 코드 넣은 ' + req.length + '명 모두 승인</button>' : "") + '</div><div class="rs-list">' + pend.map(function (s) {
        var k = "nm" + s.uid;
        return '<div class="rs-item" data-join="' + esc(s.uid) + '"><div class="rs-top">' + whoBtn(s, (s.requestClass ? clsName(s.requestClass) + " 초대 코드 · " : "") + (oneLine(s.uid) || s.email || "신상을 아직 안 적었어요") + (s.consentAt ? "" : " · 아직 동의 전")) + '<button class="btn small rs-go" data-ok>승인</button></div>' +
          (s.name ? "" : '<div class="field"><label for="' + k + '">이름 (실명)</label><input type="text" id="' + k + '" data-name></div>') +
          (s.requestClass ? "" : '<p class="rs-from">초대 코드 없이 들어왔어요. 반을 고르고 승인해 주세요.</p>') + '<div class="rs-pick" role="group" aria-label="반"' + (s.requestClass ? " hidden" : "") + '>' + X.classes.map(function (c) { var on = spread["c" + s.uid] ? spread["c" + s.uid] === c.id : s.requestClass === c.id; return '<button data-cl="' + esc(c.id) + '" aria-pressed="' + on + '">' + esc(c.name) + '</button>'; }).join("") + '</div></div>';
      }).join("") + '</div></section>';
    }
    if (qs.length) h += '<section id="rs-q"><div class="rs-h"><h2>답을 기다리는 질문</h2></div><div class="rs-list">' + qs.map(function (q) { var st = X.stu(q.uid); return '<div class="rs-item"><div class="rs-top">' + whoBtn(st, stuCls(st) + " · " + qFrom(q)) + openBtn("q" + q.id, "답 쓰기") + '</div>' + qSay(q) + (spread["q" + q.id] ? qBlock(q, "t") : "") + '</div>'; }).join("") + '</div></section>';
    if (ms.length) h += '<section id="rs-m"><div class="rs-h"><h2>읽지 않은 메시지</h2></div><div class="rs-list">' + ms.map(function (st) {
      var list = (I.m[st.uid] || []).filter(function (m) { return m.from === "student"; }), m = list[list.length - 1] || { text: "", at: I.th[st.uid].lastAt }, k = "tm" + st.uid;
      return '<div class="rs-item"><div class="rs-top">' + whoBtn(st, stuCls(st) + " · " + (m.kind === "request" ? "신청 · " + (m.topic || "상담") + (m.slots ? " · 희망 " + m.slots : "") + " · " : "") + U.fmtDate(m.at, true)) + openBtn("m" + st.uid, "답장 쓰기") + '</div><p class="rs-say">' + esc(m.text) + '</p>' + (spread["m" + st.uid] ? '<div class="rs-ans">' + area(k, "답장", U.callName(st.name) + ", …") +
        '<div class="rs-acts"><button class="btn primary small" data-reply="' + k + '" data-uid="' + esc(st.uid) + '">답장 보내기</button><button class="btn small" data-read="' + esc(st.uid) + '">답장 없이 읽음으로 표시</button></div></div>' : "") + '</div>';
    }).join("") + '</div></section>';
    if (ess.n) h += '<section><div class="rs-h"><h2>첨삭할 논술 답안</h2><button class="btn small" id="rsess">' + ess.n + '편 첨삭하기</button></div></section>';
    if (late.length) h += '<section id="rs-late"><div class="rs-h"><h2>공부가 밀린 학생</h2><button class="btn small" id="rscopy">' + (KHS.contact ? "골라서 보내기" : "문구 모두 복사") + '</button></div><div class="rs-list tight">' + late.map(function (x) {
      return '<div class="rs-item rs-lv-' + x.r.lv + '"><div class="rs-top">' + whoBtn(x.st, x.r.why.join(" · ") + " · " + stuCls(x.st)) + openBtn("l" + x.st.uid, "문구 보내기") + '</div>' + (spread["l" + x.st.uid] ? nudgeBox(x.st, x.r, "t") : "") + '</div>';
    }).join("") + '</div></section>';
    if (told.length) h += '<details class="rs-told"><summary>이미 연락한 학생 ' + told.length + '명</summary><div class="rs-list tight">' + told.map(function (x) { return '<div class="rs-item"><div class="rs-top">' + whoBtn(x.st, U.fmtDate(x.st.contactAt, true) + " 연락함 · " + x.r.why.join(" · ")) + '</div></div>'; }).join("") + '</div></details>';
    if (!n && !ess.n) h += '<div class="empty">승인할 가입도, 답할 질문도, 밀린 학생도 없어요.</div>';
    h += '</div><aside class="rs-side"><h2>반별 진행</h2>' + X.classes.map(classCard).join("") +
      '<button class="rs-up" id="goWeek"><b>이번 주 자료 올리기</b><span>묶음 파일과 영상을 고르면 강의, 과제, 공지가 한 번에 올라가요</span></button></aside></div>';
    X.frame(h); bindToday(pend, late);
  };
  function classCard(c) {
    var list = active().filter(function (s) { return s.classIds.indexOf(c.id) >= 0; }), w = weekOf(c.id), n = { care: 0, slow: 0, ok: 0, idle: 0 };
    if (!list.length) return "";
    list.forEach(function (s) { n[status(s, c.id).lv]++; });
    return '<button class="rs-class" data-cls="' + esc(c.id) + '"><span class="t"><b>' + esc(c.name) + '</b><span>' + list.length + '명' + (w ? " · " + esc(w.label) + " " + (w.today < 1 ? "시작 전" : w.today > w.days.length + 1 ? "끝남" : w.today + "일차") : "") + '</span></span>' +
      '<span class="bar" aria-hidden="true">' + ["care", "slow", "ok", "idle"].map(function (k) { return n[k] ? '<i class="' + k + '" style="flex:' + n[k] + '"></i>' : ""; }).join("") + '</span>' +
      '<span class="k">' + ["care", "slow", "ok", "idle"].filter(function (k) { return n[k]; }).map(function (k) { return '<span class="' + k + '">' + LV[k] + " " + n[k] + '</span>'; }).join("") + '</span></button>';
  }
  function bindToday(pend, late) {
    var root = $("#root"); bindCommon(root);
    U.$$("[data-tlive]", root).forEach(function (b) { b.onclick = function () { X.goLive(b.getAttribute("data-tlive")); }; });
    $("#goWeek").onclick = function () { X.go("learn", { bank: "week" }); };
    if ($("#rsess")) $("#rsess").onclick = function () { X.go("status", { aid: X.essays().aid }); };
    U.$$("[data-jump]", root).forEach(function (b) { b.onclick = function () { var t = document.getElementById(b.getAttribute("data-jump")); if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.pageYOffset - 70, behavior: "smooth" }); }; });
    U.$$("[data-cls]", root).forEach(function (b) { b.onclick = function () { pick = b.getAttribute("data-cls"); X.go("students"); }; });
    U.$$("[data-spread]", root).forEach(function (b) { b.onclick = function () { var k = b.getAttribute("data-spread"); spread[k] = !spread[k]; var y = window.pageYOffset; R.today(X); window.scrollTo(0, y); }; });
    U.$$("[data-read]", root).forEach(function (b) { b.onclick = function () { done("읽음으로 표시했어요", S.saveThread({ uid: b.getAttribute("data-read"), teacherReadAt: new Date().toISOString() })); }; });
    if ($("#rscopy")) $("#rscopy").onclick = function () { R.copyLate(X); };
    function approve(s, el) {
      var nm = el.querySelector("[data-name]"), on = el.querySelector('[data-cl][aria-pressed="true"]');
      if (nm) { if (!nm.value.trim()) { U.toast("이름을 적어 주세요"); return null; } s.name = nm.value.trim(); }
      if (!on) { U.toast("반을 골라 주세요"); return null; }
      s.classIds = [on.getAttribute("data-cl")]; s.status = "active"; s.joinedAt = s.joinedAt || new Date().toISOString(); return S.saveUser(s);
    }
    U.$$("[data-join]", root).forEach(function (el) {
      var s = pend.filter(function (x) { return x.uid === el.getAttribute("data-join"); })[0];
      U.$$("[data-cl]", el).forEach(function (b) { b.onclick = function () { spread["c" + s.uid] = b.getAttribute("data-cl"); U.$$("[data-cl]", el).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); }; });
      el.querySelector("[data-ok]").onclick = function () { var p = approve(s, el); if (p) done(s.name + " 학생을 승인했어요", p); };
    });
    if ($("#rsall")) $("#rsall").onclick = function () {
      var list = pend.filter(function (s) { return s.requestClass && s.name; });
      done(list.length + "명을 승인했어요", Promise.all(list.map(function (s) { return approve(s, $('[data-join="' + s.uid + '"]')); })));
    };
  }

  /* ---------- 학생 명단 ---------- */
  function cells(st, w) {
    if (!w) return "";
    return w.days.map(function (d) {
      var t = [], m = d.sets.map(function (x) { var c = setState(st, w, d, x); t.push(x.area + " " + { full: "과제와 강의 끝", half: c.ok ? "과제만 풂" : "강의만 봄", miss: "안 함", wait: "아직" }[c.k]); return '<i class="' + c.k + '"></i>'; }).join("");
      return '<span class="c' + (d.n === w.today ? " now" : "") + '" title="' + esc(d.n + "일차 " + t.join(", ")) + '">' + m + '</span>';
    }).join("") + (w.extra.length ? '<span class="c x' + (w.today === w.days.length + 1 ? " now" : "") + '" title="6일차 시험">' + w.extra.map(function (a) { var ok = tried((I.sub[st.uid] || {})[a.id]); return '<i class="' + (ok ? "full" : new Date(a.due) < new Date() ? "miss" : "wait") + '"></i>'; }).join("") + '</span>' : "");
  }
  function row(st, cid) {
    var r = status(st, cid), a = weekAvg(st, r.w), q = openQs(st.uid).length, u = unread(st.uid);
    return '<button class="rs-row rs-lv-' + r.lv + '" data-stu="' + esc(st.uid) + '" data-n="' + esc(st.name + " " + (info(st.uid).school || "")) + '"><span class="n"><b>' + esc(st.name) + '</b>' + (q ? '<em>질문 ' + q + '</em>' : "") + (u ? '<em>메시지</em>' : "") + '<small>' + esc(r.why.length ? r.why.join(" · ") : oneLine(st.uid) || r.name) + '</small></span>' +
      '<span class="cs">' + cells(st, r.w) + '</span><span class="a"><small>첫 점수</small>' + (a == null ? "–" : a) + '</span><span class="l"><small>마지막 공부</small>' + ago(r.act.last) + '</span></button>';
  }
  function head(w) {
    if (!w) return "";
    return '<div class="rs-row rs-head" aria-hidden="true"><span class="n">' + esc(w.label) + '</span><span class="cs">' + w.days.map(function (d) { return '<span class="c' + (d.n === w.today ? " now" : "") + '">' + WD[dateOf(w, d.n).getDay()] + '</span>'; }).join("") + (w.extra.length ? '<span class="c x">시험</span>' : "") + '</span><span class="a">첫 점수</span><span class="l">마지막 공부</span></div>';
  }
  R.board = function (ctx) {
    use(ctx);
    var act = active(), cs = X.classes.filter(function (c) { return act.some(function (s) { return s.classIds.indexOf(c.id) >= 0; }); });
    if (pick && !cs.some(function (c) { return c.id === pick; })) pick = "";
    var pend = X.students.filter(function (s) { return s.status === "pending"; }).length, left = X.students.filter(function (s) { return s.status === "left"; });
    function chip(id, l) { return '<button data-pick="' + esc(id) + '" aria-pressed="' + (pick === id) + '">' + esc(l) + '</button>'; }
    var h = '<div class="rs-bar"><div class="rs-pick" role="group" aria-label="반 고르기">' + chip("", "전체 " + act.length) + cs.map(function (c) { return chip(c.id, c.name + " " + act.filter(function (s) { return s.classIds.indexOf(c.id) >= 0; }).length); }).join("") + '</div>' +
      '<div class="rs-tools"><label class="rs-sr" for="rsfind">이름이나 학교 찾기</label><input type="search" id="rsfind" placeholder="이름이나 학교 찾기" value="' + esc(find) + '"><button class="btn small" id="rssort">' + (sort === "care" ? "챙길 학생 먼저" : "이름 순서") + '</button><button class="btn small" id="rsman">초대하기 · 반 바꾸기' + (pend ? " · 승인 " + pend : "") + '</button></div></div>' +
      '<p class="rs-key"><span><i class="full"></i>과제와 강의 끝</span><span><i class="half"></i>하나만 함</span><span><i class="miss"></i>날짜가 지났는데 안 함</span><span><i class="wait"></i>아직</span><span>위 칸 독서, 아래 칸 문학</span></p>';
    var miss = KHS.signup.on() ? act.filter(function (s) { return (!pick || s.classIds.indexOf(pick) >= 0) && noInfo(s); }) : [];
    if (miss.length) h += '<div class="rs-item rs-miss"><p><b>신상을 아직 안 적은 학생 ' + miss.length + '명</b><span>' + esc(miss.map(function (s) { return s.name; }).join(", ")) + '</span></p><button class="btn small rs-go" id="rsask">카톡 문구 복사</button></div>';
    (pick ? cs.filter(function (c) { return c.id === pick; }) : cs).forEach(function (c) {
      var list = act.filter(function (s) { return s.classIds.indexOf(c.id) >= 0; }).sort(function (a, b) {
        var x = status(a, c.id), y = status(b, c.id); return (sort === "care" ? RANK[x.lv] - RANK[y.lv] || y.open - x.open : 0) || (a.name < b.name ? -1 : 1);
      });
      h += '<section class="rs-group"><div class="rs-h"><h2>' + esc(c.name) + '</h2><button class="btn small" data-room="' + esc(c.id) + '">단톡방 문구</button></div><div class="rs-table">' + head(weekOf(c.id)) + list.map(function (s) { return row(s, c.id); }).join("") + '</div></section>';
    });
    if (!act.length) h += '<div class="empty">아직 수강 중인 학생이 없어요. 「초대하기」에서 초대 문구를 복사해 보내 주세요.</div>';
    if (left.length) h += '<details class="rs-told"><summary>퇴원한 학생 ' + left.length + '명</summary><div class="rs-list tight">' + left.map(function (s) { return '<div class="rs-item"><div class="rs-top">' + whoBtn(s) + '</div></div>'; }).join("") + '</div></details>';
    X.frame(h);
    var root = $("#root"); bindCommon(root);
    U.$$("[data-pick]", root).forEach(function (b) { b.onclick = function () { pick = b.getAttribute("data-pick"); R.board(X); }; });
    if ($("#rsask")) $("#rsask").onclick = function () { U.copy(KHS.signup.askText(U.appUrl())).then(function (ok) { U.toast(ok ? "문구를 복사했어요. 카톡에 붙여 넣으세요" : "복사하지 못했어요"); }); };
    $("#rssort").onclick = function () { sort = sort === "care" ? "name" : "care"; R.board(X); };
    $("#rsman").onclick = function () { X.go("students", { manage: true }); };
    function filter() { U.$$(".rs-row[data-stu]", root).forEach(function (b) { b.hidden = !!find && b.getAttribute("data-n").indexOf(find) < 0; }); U.$$(".rs-group", root).forEach(function (g) { g.hidden = !!find && !g.querySelector(".rs-row[data-stu]:not([hidden])"); }); }
    $("#rsfind").oninput = function () { find = this.value.trim(); filter(); }; filter();
    U.$$("[data-room]", root).forEach(function (b) {
      b.onclick = function () {
        if (KHS.contact) return X.go("contact", { page: "room", kind: "late" });
        var id = b.getAttribute("data-room"), w = weekOf(id), names = act.filter(function (s) { return s.classIds.indexOf(id) >= 0 && status(s, id).behind; }).map(function (s) { return s.name + "(" + status(s, id).first.d.n + "일차부터)"; });
        if (!w || !names.length) return U.toast("이 반에는 밀린 학생이 없어요");
        U.share("[김현석 국어] " + w.label + " 과제\n아직 안 푼 학생: " + names.join(", ") + "\n오늘 안에 풀고 채점해 주세요 👇", U.appUrl());
      };
    });
  };

  /* ---------- 학생 한 명 ---------- */
  function order() { return U.$$("#root .rs-row[data-stu]:not([hidden]), #root .rs-who[data-stu]").map(function (b) { return b.getAttribute("data-stu"); }).filter(function (u, i, a) { return a.indexOf(u) === i; }); }
  R.openStu = function (uid) {
    if (!open) { lastFocus = document.activeElement; try { history.pushState({ rs: 1 }, ""); } catch (e) { /* 무시 */ } }
    open = uid; wkSel = ""; editing = false; paint(true);
  };
  function shut(fromPop) {
    if (!open) return; open = null; var d = $("#rsd"); if (d) d.remove(); document.body.classList.remove("rs-lock"); $("#root").inert = false;
    if (!fromPop) try { if (history.state && history.state.rs) history.back(); } catch (e) { /* 무시 */ }
    if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  }
  window.addEventListener("popstate", function () { if (open) shut(true); });
  document.addEventListener("keydown", function (e) {
    if (!open) return;
    if (e.key === "Escape") return shut();
    if (/^Arrow(Left|Right)$/.test(e.key) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) step(e.key === "ArrowRight" ? 1 : -1);
  });
  function step(n) { var o = order(), i = o.indexOf(open); if (i < 0 || !o[i + n]) return; open = o[i + n]; wkSel = ""; editing = false; paint(true); }
  R.refresh = function (ctx) { if (open) { use(ctx); paint(false); } };
  function tel(label, no) { return no ? '<a class="rs-tel" href="tel:' + esc(String(no).replace(/[^\d+]/g, "")) + '"><small>' + label + '</small>' + esc(no) + '</a>' : '<span class="rs-tel none"><small>' + label + '</small>아직 없음</span>'; }
  function pct(n) { return '<span class="rs-pct"><i style="width:' + n + '%"></i></span>'; }
  function paint(top) {
    var st = X.stu(open), i = info(open), r = status(st), w = wkSel && stuWeek(st, "", wkSel) || r.w, o = order(), at = o.indexOf(open), labels = weekLabels(st);
    var d = $("#rsd"), y = d && !top ? d.querySelector(".rs-sheet").scrollTop : 0;
    if (!d) { d = document.createElement("div"); d.id = "rsd"; document.body.appendChild(d); document.body.classList.add("rs-lock"); $("#root").inert = true; }
    var h = '<div class="rs-back" data-x></div><div class="rs-sheet" role="dialog" aria-modal="true" aria-label="' + esc(st.name) + ' 학생"><div class="rs-nav"><button class="btn small" data-x>‹ 닫기</button><span class="sp"></span>' +
      (at >= 0 && o.length > 1 ? '<button class="btn small" data-step="-1"' + (at ? "" : " disabled") + '>이전 학생</button><button class="btn small" data-step="1"' + (at < o.length - 1 ? "" : " disabled") + '>다음 학생</button>' : "") + '</div>';
    h += '<header class="rs-id"><h1>' + esc(st.name || "(이름 없음)") + '</h1><p>' + esc(st.classIds.length ? stuCls(st) : st.requestClass ? clsName(st.requestClass) + " 신청" : "반 없음") + (st.status === "pending" ? " · 승인 대기" : st.status === "left" ? " · 퇴원" : "") + '</p></header>';
    if (st.status === "active") h += '<div class="rs-now rs-lv-' + r.lv + '"><b>' + r.name + '</b><span>' + esc(r.why.length ? r.why.join(" · ") : r.lv === "ok" ? "밀린 과제가 없어요" : "이번 주 과제가 아직 안 열렸어요") + (r.act.last ? ' · 마지막 공부 ' + ago(r.act.last) : "") + (contacted(st) ? " · " + U.fmtDate(st.contactAt) + " 연락함" : "") + '</span></div>';
    var qs = openQs(open), ms = I.m[open] || [];
    if (qs.length) h += '<section><h2>답을 기다리는 질문</h2>' + qs.map(function (q) { return qBlock(q, "s"); }).join("") + '</section>';
    if (unread(open)) h += '<section><h2>새 메시지</h2>' + chat(st, ms, "su") + '</section>';
    // 신상
    h += '<section><div class="rs-h"><h2>신상</h2><button class="btn small" id="rsedit">' + (editing ? "고치기 취소" : "고치기") + '</button></div>' + (editing ? form(st, i) : profile(st, i)) + '</section><section><h2>선생님 메모</h2><p class="small muted">선생님만 봐요</p>' + area("note" + open, "선생님 메모", "상담한 내용, 약속한 것, 다음에 확인할 것") + '<div class="rs-acts"><button class="btn small" id="rsnote">메모 저장</button></div></section>';
    if (st.status !== "pending") {
      // 이번 주
      if (w) h += '<section><h2>' + esc(w.label) + ' 과제와 강의</h2>' + (labels.length > 1 ? '<div class="rs-pick" role="group" aria-label="주차 고르기">' + labels.map(function (l) { return '<button data-wk="' + esc(l) + '" aria-pressed="' + (l === w.label) + '">' + esc(l) + '</button>'; }).join("") + '</div>' : "") + '<div class="rs-week">' + w.days.map(function (x) {
        return '<div class="d' + (x.n === w.today ? " now" : "") + '"><span class="dn"><b>' + x.n + '일차</b>' + U.fmtDate(dateOf(w, x.n)) + '</span>' + x.sets.map(function (e) {
          var c = setState(st, w, x, e), f = U.firstScore(c.s), l = U.lastScore(c.s), t = (e.a.readings && e.a.readings[0] && e.a.readings[0].title || e.a.title).replace(/^(독서|문학)\s*/, "");
          return '<div class="s ' + c.k + '" title="' + esc(e.a.title) + '"><span><b>' + e.area + '</b> ' + esc(t) + '</span><em>' + (c.ok ? (f != null ? f + "점" + (l !== f ? " → " + l + "점" : "") : "풀었음") : c.k === "miss" ? "안 풂" : "아직") + (c.k === "wait" || !e.l ? "" : " · ") + (c.k === "wait" || !e.l ? "" : c.saw ? "강의 봄" : c.v && c.v.pct ? "강의 " + c.v.pct + "%" : "강의 안 봄") + '</em></div>';
        }).join("") + '</div>';
      }).join("") + w.extra.map(function (a) { var s = (I.sub[open] || {})[a.id], sc = U.firstScore(s); return '<div class="d"><span class="dn"><b>시험</b>' + U.fmtDate(a.openAt || a.due) + '</span><div class="s ' + (tried(s) ? "full" : new Date(a.due) < new Date() ? "miss" : "wait") + ' one"><span>' + esc(a.title.replace(w.label + " ", "")) + '</span><em>' + (tried(s) ? (sc != null ? sc + "점" : "봤음") : new Date(a.due) < new Date() ? "안 봄" : "아직") + '</em></div></div>'; }).join("") + '</div></section>';
      // 점수
      var fs = firsts(open), ar = {}, sk = {};
      fs.forEach(function (f) { U.itemsOf(f.a, f.s.opt).forEach(function (it) { var k = it.area || "공통"; ar[k] = ar[k] || [0, 0]; ar[k][1]++; if (f.s.attempts[0].wrong.indexOf(it.n) < 0) ar[k][0]++; }); U.skillStats(f.a, f.s, sk); });
      var weak = Object.keys(sk).filter(function (k) { return sk[k][1] >= 3 && sk[k][0] < sk[k][1]; }).sort(function (a, b) { return sk[a][0] / sk[a][1] - sk[b][0] / sk[b][1]; })[0];
      h += '<section><h2>점수</h2>' + (fs.length ? '<div class="rs-score"><div class="cols" role="img" aria-label="최근 첫 채점 점수 ' + fs.slice(-10).map(function (f) { return f.p; }).join(", ") + '">' + fs.slice(-10).map(function (f) { return '<span title="' + esc(f.a.title) + '"><b>' + f.p + '</b><i style="height:' + Math.max(4, f.p * .72) + 'px"></i></span>'; }).join("") + '</div><p class="small muted">최근 첫 채점 점수, 오른쪽이 가장 최근이에요</p>' +
        Object.keys(ar).map(function (k) { var p = Math.round(ar[k][0] / ar[k][1] * 100); return '<div class="ln"><span>' + esc(k) + '</span>' + pct(p) + '<b>' + p + '%</b></div>'; }).join("") + (weak ? '<p class="wk">가장 약한 풀이법은 <b>' + esc(weak) + '</b>이에요 (' + sk[weak][1] + '문항 가운데 ' + sk[weak][0] + '개 맞음)</p>' : "") + '</div>' : '<p class="small muted">아직 채점한 과제가 없어요.</p>') + '</section>';
      var att = X.attend(st).filter(function (a) { return a.status !== "before"; });
      if (X.liveCtx) h += KHS.attend.studentHtml(X.liveCtx, st);
      h += '<section><div class="rs-h"><h2>온라인 출결</h2><button class="btn small" id="rsrep">학부모 리포트</button></div><div class="rs-att">' + att.map(function (a) { return '<span class="a-' + a.status + '"><small>' + a.label + '</small>' + (U.attMark[a.status] || "–") + '</span>'; }).join("") + '</div><p class="small muted">한 주 과제를 다 내면 ○, 일부만 하면 △, 아무것도 안 하면 ✕예요</p></section>';
      h += '<section><h2>연락하기</h2>' + nudgeBox(st, r, "s") + '</section>';
      if (!unread(open)) h += '<section><details class="rs-told"' + (spread.chat ? " open" : "") + ' data-keep="chat"><summary>주고받은 메시지 ' + ms.length + '개</summary>' + chat(st, ms, "sc") + '</details></section>';
      var old = (I.q[open] || []).filter(function (q) { return q.status === "answered"; });
      if (old.length) h += '<section><details class="rs-told"><summary>답한 질문 ' + old.length + '개</summary>' + old.map(function (q) { return '<div class="rs-ans"><p class="rs-from">' + esc(q.refTitle || "자유 질문") + " · " + U.fmtDate(q.at) + '</p><p class="rs-say">' + esc(q.text) + '</p><p class="small">' + esc(q.answer.text) + '</p></div>'; }).join("") + '</details></section>';
    }
    h += '</div>';
    d.innerHTML = h; var sh = d.querySelector(".rs-sheet"); sh.scrollTop = y; bindSheet(d, st, i);
    if (top) d.querySelector("[data-x].btn").focus();
  }
  function profile(st, i) {
    if (!i.uid) return '<div class="rs-tels">' + tel("학부모", st.parentPhone) + '</div><p class="small muted">학생이 아직 신상을 안 적었어요. 「고치기」로 선생님이 적어 둘 수도 있어요.</p>';
    return '<dl class="rs-dl">' + fields().filter(function (f) { return !f.tel && !f.area; }).map(function (f) { return '<div><dt>' + esc(lab(f)) + '</dt><dd>' + esc(val(f, i) || "–") + '</dd></div>'; }).join("") + '</dl><div class="rs-tels">' +
      fields().filter(function (f) { return f.tel; }).map(function (f) { return tel(esc(lab(f)), i[f.k]); }).join("") + tel("학부모", st.parentPhone) + '</div>' +
      fields().filter(function (f) { return f.area && i[f.k]; }).sort(function (x, y) { return (x.k === "help" ? 0 : 1) - (y.k === "help" ? 0 : 1); }).map(function (f) { return '<div class="rs-help' + (f.k === "help" ? "" : " plain") + '"><h3>' + esc(lab(f)) + '</h3><p>' + esc(i[f.k]) + '</p></div>'; }).join("") + '<p class="small muted">' + (i.last ? U.fmtDate(i.last) + (i.by === "teacher" ? "에 선생님이 고침" : "에 학생이 적음") : "") + (i.agreedAt ? "" : " · 학생 동의 전") + '</p>';
  }
  function form(st, i) {
    function fld(k, l, inner) { return '<div class="field"><label for="p-' + k + '">' + l + '</label>' + inner + '</div>'; }
    function inp(k, v, t) { return '<input type="' + (t || "text") + '" id="p-' + k + '" value="' + esc(v || "") + '">'; }
    return '<div class="rs-form">' + fld("name", "이름 (실명)", inp("name", st.name)) + fld("parentPhone", "학부모 전화번호", inp("parentPhone", st.parentPhone, "tel")) + fields().map(function (f) {
      var k = f.k, v = i[k] == null ? "" : String(i[k]), ops = f.sel || f.opt, t = f.sel || f.opt || f.tel ? f.t : lab(f);
      if (ops) return fld(k, t, '<select id="p-' + k + '"><option value="">고르기</option>' + ops.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (v === o[0] ? " selected" : "") + '>' + esc(o[1]) + '</option>'; }).join("") + '</select>');
      return f.area ? '<div class="field wide"><label for="p-' + k + '">' + esc(t) + '</label><textarea id="p-' + k + '" maxlength="' + f.max + '">' + esc(v) + '</textarea></div>' : fld(k, t, inp(k, v, f.tel ? "tel" : "text"));
    }).join("") + '<div class="field wide"><label>반</label><div class="checks">' + X.classes.map(function (c) { return '<label><input type="checkbox" data-pc value="' + esc(c.id) + '"' + (st.classIds.indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + '</label>'; }).join(" ") + '</div></div>' +
      (st.status === "pending" ? "" : fld("status", "상태", '<select id="p-status"><option value="active"' + (st.status === "active" ? " selected" : "") + '>수강 중</option><option value="left"' + (st.status === "left" ? " selected" : "") + '>퇴원</option></select>')) + '<div class="rs-acts wide"><button class="btn primary" id="rssave">저장</button></div></div>';
  }
  function chat(st, ms, p) {
    var k = p + st.uid;
    return '<div class="chat">' + (ms.length ? ms.slice(-20).map(function (m) { return '<div class="bubble ' + (m.from === "teacher" ? "me" : "them") + '">' + (m.kind === "request" ? '<div class="req-head">신청 · ' + esc(m.topic || "상담") + (m.slots ? " · 희망 " + esc(m.slots) : "") + '</div>' : "") + '<p>' + esc(m.text) + '</p><span class="t">' + U.fmtDate(m.at, true) + '</span></div>'; }).join("") : '<p class="small muted">아직 주고받은 메시지가 없어요.</p>') + '</div>' +
      area(k, "답장", U.callName(st.name) + ", …") + '<div class="rs-acts"><button class="btn primary small" data-reply="' + k + '" data-uid="' + esc(st.uid) + '">보내기</button>' + (I.th[st.uid] && I.th[st.uid].open ? '<button class="btn small" data-closeth="' + esc(st.uid) + '">상담 완료로 표시</button>' : "") + '</div>';
  }
  function bindSheet(d, st, i) {
    bindCommon(d);
    U.$$("[data-x]", d).forEach(function (b) { b.onclick = function () { shut(); }; });
    U.$$("[data-step]", d).forEach(function (b) { b.onclick = function () { step(+b.getAttribute("data-step")); }; });
    U.$$("[data-keep]", d).forEach(function (b) { b.ontoggle = function () { spread[b.getAttribute("data-keep")] = b.open; }; });
    U.$$(".chat", d).forEach(function (c) { c.scrollTop = c.scrollHeight; });
    U.$$("[data-closeth]", d).forEach(function (b) { b.onclick = function () { done("상담을 마쳤어요", S.saveThread({ uid: st.uid, open: false })); }; });
    U.$$("[data-wk]", d).forEach(function (b) { b.onclick = function () { wkSel = b.getAttribute("data-wk"); paint(false); }; });
    $("#rsedit").onclick = function () { editing = !editing; paint(false); };
    if ($("#rsrep")) $("#rsrep").onclick = function () { var c = st.classIds[0]; shut(); X.go("report", { cls: c }); };
    if ($("#rssave")) $("#rssave").onclick = function () {
      var SU = KHS.signup, v = {}; // 검사와 저장할 모양은 가입 화면 것을 쓴다
      SU.F.forEach(function (f) { var t = document.getElementById("p-" + f.k).value.trim(); v[f.k] = f.tel ? SU.tel(t) : t; });
      var er = SU.check(v, true), bad = Object.keys(er)[0];
      if (bad) { document.getElementById("p-" + bad).focus(); return U.toast(er[bad]); }
      var cs = U.$$("[data-pc]", d).filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
      if (!cs.length && st.status !== "pending") return U.toast("반을 하나 이상 골라 주세요");
      st.name = v.name; st.parentPhone = v.parentPhone; if (st.status !== "pending") { st.classIds = cs; st.status = $("#p-status").value; } else if (cs.length) st.requestClass = cs[0];
      this.disabled = true; editing = false; done("저장했어요", Promise.all([S.saveUser(st), S.saveView(SU.toDoc(v, X.infos[st.uid], st.uid, "teacher", false))]));
    };
    var nk = "note" + st.uid, ta = document.getElementById(nk);
    if (draft[nk] == null) S.getNote(st.uid).then(function (n) { if (n && draft[nk] == null && ta.isConnected && !ta.value) ta.value = n.text; });
    $("#rsnote").onclick = function () { S.saveNote({ uid: st.uid, text: ta.value, at: new Date().toISOString() }).then(function () { delete draft[nk]; U.toast("메모를 저장했어요"); }, function (e) { U.toast("저장하지 못했어요: " + e.message); }); };
  }
  R.api = { use: use, active: active, status: status, weekOf: weekOf, setState: setState, overdue: overdue, areaOf: areaOf, nudge: nudge }; // 연락 화면(js/contact.js)이 같은 방식으로 세게
})();
