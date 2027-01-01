/* 선생님 대시보드 */
(function () {
  var S = KHS.store, U = KHS.u, $ = U.$, esc = U.esc;
  var me = null, classes = [], students = [], assignments = [], allSubs = [];
  var tab = "today", selAid = null, editId = null, repClass = null, repWeek = null;
  var infos = {}; // 학생 신상(views의 kind info)
  var lectures = [], materials = [], views = [], questions = [], faq = [], messages = [], threads = [];
  var learnEdit = null, qFilter = "open", talkUid = null, openLec = null, notices = [], nEdit = null;
  var REMIND_DEFAULT = "(이름), (과제명) 미제출이다. 얼른 해서 내라. 밀리면 끝이 없다.";
  var remindTpl = REMIND_DEFAULT;
  try { remindTpl = localStorage.getItem("khs-remind") || REMIND_DEFAULT; } catch (e) { /* 무시 */ }
  var root = $("#root");

  function cls(id) { for (var i = 0; i < classes.length; i++) if (classes[i].id === id) return classes[i]; return { name: id }; }
  function sub(aid, uid) { for (var i = 0; i < allSubs.length; i++) if (allSubs[i].aid === aid && allSubs[i].uid === uid) return allSubs[i]; return null; }
  function asg(id) { for (var i = 0; i < assignments.length; i++) if (assignments[i].id === id) return assignments[i]; return null; }
  function targets(a) { // 과제 대상 학생
    return students.filter(function (s) {
      if (s.status !== "active") return false;
      for (var i = 0; i < a.classIds.length; i++) if (s.classIds.indexOf(a.classIds[i]) >= 0) return true;
      return false;
    });
  }
  function firstClassOf(a, s) { for (var i = 0; i < a.classIds.length; i++) if (s.classIds.indexOf(a.classIds[i]) >= 0) return a.classIds[i]; return ""; }

  var preset = null, bank = null, bankView = null, bankSel = {};
  function loadBank() { if (bank) return Promise.resolve(bank); return fetch("bank.json?v=" + Date.now()).then(function (r) { return r.json(); }).then(function (d) { bank = d; return d; }); }
  var lives = [], liveKeys = []; // 현장 강의(오늘 수업): 반별 문항과 선생님만 읽는 정답
  var infos = {}; // 학생이 가입할 때 적은 정보(js/signup.js)
  var contactDocs = []; // 연락 기록과 연동 설정(js/contact.js)
  var offline = [], lessons = [], lesSel = "", lesEdit = null, offEdit = null;
  function loadAll() {
    return Promise.all([S.listClasses(), S.listUsers(), S.listAssignments(null), S.listAllSubmissions(), S.listLectures(null), S.listMaterials(null),
      S.listAllViews(), S.listAllQuestions(), S.listFaq(null), S.listAllMessages(), S.listThreads(), S.listAllNotices(),
      S.listOffline().catch(function () { return []; }), S.listLessons().catch(function () { return []; })]).then(function (r) {
      r[13] = KHS.attend.take(r[3], r[13]);
      lives = r[2].filter(KHS.live.isLive); r[2] = r[2].filter(function (a) { return !KHS.live.isLive(a); }); r[3] = r[3].filter(function (x) { return !x.live; });
      liveKeys = r[13].filter(function (x) { return x.kind === "livekey"; }); r[13] = r[13].filter(function (x) { return x.kind !== "livekey"; });
      contactDocs = r[13].filter(function (x) { return /^contact/.test(x.kind || ""); }); r[13] = r[13].filter(function (x) { return !/^contact/.test(x.kind || ""); });
      offline = r[12].sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); lessons = r[13].sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      notices = r[11].sort(function (a, b) { return (b.start || "") < (a.start || "") ? -1 : 1; });
      classes = r[0]; students = r[1].sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      assignments = r[2].sort(function (a, b) { return new Date(b.due) - new Date(a.due); });
      allSubs = r[3];
      lectures = r[4].sort(function (a, b) { return a.series === b.series ? (a.order || 0) - (b.order || 0) : (a.series < b.series ? -1 : 1); });
      materials = r[5].sort(function (a, b) { return a.kind === b.kind ? (a.order || 0) - (b.order || 0) : (a.kind < b.kind ? -1 : 1); });
      infos = {}; r[6] = r[6].filter(function (v) { if (v.kind !== "info") return true; infos[v.uid] = v; return false; });
      views = r[6]; questions = r[7].sort(function (a, b) { return a.at < b.at ? 1 : -1; }); faq = r[8];
      messages = r[9].sort(function (a, b) { return a.at < b.at ? -1 : 1; }); threads = r[10];
      var inf = views.filter(function (v) { return v.kind === "info"; }); // 가입 화면 쪽이 먼저 나눴으면 비어 있다
      if (inf.length) { infos = {}; inf.forEach(function (v) { infos[v.uid] = v; }); views = views.filter(function (v) { return v.kind !== "info"; }); }
      if (!selAid || !asg(selAid)) selAid = pickDefault();
      syncJoins();
    });
  }
  function pickDefault() { // 가장 최근에 마감됐거나 곧 마감인 과제
    var now = Date.now(), best = null;
    assignments.forEach(function (a) { if (!best || Math.abs(new Date(a.due) - now) < Math.abs(new Date(best.due) - now)) best = a; });
    return best ? best.id : null;
  }

  /* ---------- 틀 ---------- */
  function frame(body) {
    var pend = students.filter(function (s) { return s.status === "pending"; }).length;
    root.innerHTML = '<header class="topbar"><div class="wrap"><a class="brand" href="index.html">' + U.mark() + '김현석 국어<small>선생님</small></a><span class="sp"></span>' +
      '<a class="btn small" href="' + (S.mode === "firebase" ? "app.html?preview=1" : "app.html") + '">학생 화면' + (S.mode === "firebase" ? " 미리보기" : "") + '</a><button class="btn small" id="out">로그아웃</button></div></header>' +
      '<main class="wrap"><div class="tabs" role="tablist">' + tb("today", "오늘" + (todayCount() ? " " + todayCount() : "")) + tb("status", "과제 현황") + tb("students", "학생" + (pend ? " " + pend : "")) + tb("contact", "연락") +
      '<button role="tab" data-t="more" aria-selected="' + (tab === "more" || isMore(tab)) + '">더보기</button></div>' + (isMore(tab) ? moreChips() : "") + body + '</main>';
    $("#out").onclick = function () { S.signOut(); };
    U.$$(".tabs button, .more-chips button").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-t"); editId = null; learnEdit = null; nEdit = null; pushData = null; lesEdit = null; offEdit = null; bankView = null; manage = false; if (tab === "live") KHS.live.tGo(null); if (tab === "came") KHS.attend.go(null); render(); }; });
  }
  function openQ() { return questions.filter(function (q) { return q.status === "open"; }).length; }
  function unreadThreads() { return threads.filter(function (t) { return t.lastFrom === "student" && (!t.teacherReadAt || t.teacherReadAt < t.lastAt); }); }
  function stu(uid) { for (var i = 0; i < students.length; i++) if (students[i].uid === uid) return students[i]; return { uid: uid, name: "(알 수 없음)", classIds: [] }; }
  // 자주 안 쓰는 화면은 '더보기'로 접는다
  var MORE = [["live", "현장 강의"], ["came", "현장 출석"], ["assign", "과제 만들기"], ["learn", "강의·자료"], ["news", "공지"], ["push", "알림"], ["qna", "질문"], ["talk", "상담"], ["helper", "AI 도우미"], ["attend", "온라인 출결"], ["lessons", "오프라인 수업"], ["report", "학부모 리포트"], ["data", "데이터"]];
  function isMore(t) { for (var i = 0; i < MORE.length; i++) if (MORE[i][0] === t) return true; return false; }
  function moreLabel(t) {
    if (t === "qna" && openQ()) return "질문 " + openQ();
    if (t === "talk" && unreadThreads().length) return "상담 " + unreadThreads().length;
    for (var i = 0; i < MORE.length; i++) if (MORE[i][0] === t) return MORE[i][1];
    return t;
  }
  function moreChips() { return '<div class="more-chips">' + MORE.map(function (m) { return '<button data-t="' + m[0] + '" aria-pressed="' + (tab === m[0]) + '">' + esc(moreLabel(m[0])) + '</button>'; }).join("") + '</div>'; }
  function todayCount() { return students.filter(function (s) { return s.status === "pending"; }).length + openQ() + unreadThreads().length; }
  function renderMore() {
    frame('<p class="small muted" style="margin-bottom:14px">자주 쓰지 않는 화면이에요. 평소에는 「오늘」만 보면 돼요.</p><div class="more-grid">' + MORE.map(function (m) {
      return '<button class="more-card" data-t="' + m[0] + '"><b>' + esc(moreLabel(m[0])) + '</b></button>'; }).join("") + '</div>');
    U.$$(".more-card").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-t"); if (tab === "live") KHS.live.tGo(null); if (tab === "came") KHS.attend.go(null); render(); window.scrollTo(0, 0); }; });
  }
  /* ---------- 오늘: 선생님이 할 일만 ---------- */
  function renderToday() {
    var pend = students.filter(function (s) { return s.status === "pending"; }).length, oq = openQ(), ut = unreadThreads().length;
    var now = new Date(), cur = null;
    assignments.forEach(function (a) { var d = new Date(a.due); if (d >= new Date(now - 2 * 86400000) && (!cur || d < new Date(cur.due))) cur = a; });
    var tg = cur ? targets(cur) : [], late = cur ? tg.filter(function (st) { return U.subState(cur, sub(cur.id, st.uid)) !== "done"; }) : [];
    function row(label, val, go, btn) { return '<button class="todo-row" data-go="' + go + '"><span>' + esc(label) + '</span><b>' + esc(val) + '</b><span class="go">' + (btn || "열기") + ' ›</span></button>'; }
    var rows = "";
    if (pend) rows += row("가입을 기다리는 학생", pend + "명", "students", "승인하기");
    if (oq) rows += row("답할 질문", oq + "개", "qna", "답하기");
    if (ut) rows += row("읽을 상담", ut + "건", "talk", "읽기");
    if (cur && late.length) rows += row(cur.title + " 안 낸 학생", late.length + " / " + tg.length + "명", "status", "카톡 문구");
    var essW = 0, essA = null;
    assignments.forEach(function (a) { if (a.type !== "essay") return; var n = targets(a).filter(function (st) { return KHS.essay.waiting(sub(a.id, st.uid)); }).length; if (n) { essW += n; if (!essA) essA = a; } });
    if (essW) rows += '<button class="todo-row" data-essay="' + essA.id + '"><span>첨삭할 논술 답안</span><b>' + essW + '편</b><span class="go">첨삭하기 ›</span></button>';
    var h = KHS.live.todayHtml(liveCtx()) + '<div class="card up-card"><div style="flex:1"><b style="font-size:1.05rem">이번 주 자료 올리기</b><p class="small muted" style="margin-top:4px">월요일 녹음이 끝나면 묶음 파일과 영상만 고르면 돼요. 강의·과제·공지가 한 번에 올라가요.</p></div>' +
      '<button class="btn primary" id="goWeek">올리기</button></div>';
    h += '<h2 class="sec-title">오늘 챙길 일</h2>' + (rows ? '<div class="list">' + rows + '</div>' : '<div class="empty">지금 챙길 일이 없어요. 학생들은 자동 점검과 보충으로 관리되고 있어요.</div>');
    h += watchHtml();
    frame(h);
    bindWatch();
    U.$$("[data-tlive]").forEach(function (b) { b.onclick = function () { tab = "live"; KHS.live.tGo(b.getAttribute("data-tlive")); render(); window.scrollTo(0, 0); }; });
    $("#goWeek").onclick = function () { tab = "learn"; bankView = "week"; render(); window.scrollTo(0, 0); };
    U.$$("[data-go]").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-go"); if (tab === "status" && cur) selAid = cur.id; render(); window.scrollTo(0, 0); }; });
    U.$$("[data-essay]").forEach(function (b) { b.onclick = function () { tab = "status"; selAid = b.getAttribute("data-essay"); render(); window.scrollTo(0, 0); }; });
  }
  function tb(t, l) { return '<button role="tab" data-t="' + t + '" aria-selected="' + (tab === t) + '">' + l + '</button>'; }
  // 초대 코드 → 반 연결표(joins). 학생은 코드를 알아야만 반을 찾을 수 있다
  var joinsDone = false;
  function syncJoins() {
    if (joinsDone) return; joinsDone = true;
    classes.forEach(function (c) { if (c.code) S.saveJoin(c.code.toUpperCase(), { classId: c.id, name: c.name }).catch(function () { /* 다음에 다시 */ }); });
  }
  function newCode() { // 헷갈리는 글자(0·O·1·I) 뺀 4자리
    var A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", c = "";
    for (var i = 0; i < 4; i++) c += A.charAt(Math.floor(Math.random() * A.length));
    return c;
  }
  var DEFAULT_CLASSES = [
    { id: "c1618", name: "수능 국어 A반", academy: "", schedule: "온라인", order: 1, code: newCode() },
    { id: "cnesK", name: "수능 국어 B반", academy: "", schedule: "온라인", order: 2, code: newCode() },
    { id: "cnesN", name: "인문 논술반", academy: "", schedule: "온라인", order: 3, code: newCode() }
  ];
  function liveCtx() { return { lives: lives, classes: classes, keys: liveKeys, students: students, cls: cls, classBoxes: lecClassBoxes, frame: frame, reload: function () { return loadAll().then(render); } }; }
  // 학생 한눈에 보기(js/roster.js): 오늘 챙길 학생 · 학생 명단 · 학생 한 명
  var manage = false; // 학생 탭 안의 초대·승인·반 바꾸기 화면
  function rosterCtx() {
    return { students: students, classes: classes, assignments: assignments, lectures: lectures, subs: allSubs, views: views, infos: infos, questions: questions, messages: messages, threads: threads,
      cls: cls, stu: stu, notices: notices, contact: contactDocs, report: reportOf, watchList: watchList, qtags: QTAGS, frame: frame, liveHtml: KHS.live.todayHtml(liveCtx()), liveCtx: liveCtx(), attend: function (st) { return attOf(st, U.weeks(8)); },
      essays: function () { var n = 0, aid = null; assignments.forEach(function (a) { if (a.type !== "essay") return; var k = targets(a).filter(function (st) { return KHS.essay.waiting(sub(a.id, st.uid)); }).length; if (k) { n += k; aid = aid || a.id; } }); return { n: n, aid: aid }; },
      reload: function () { return loadAll().then(function () { if (tab === "today" || tab === "contact" || (tab === "students" && !manage)) { var y = window.pageYOffset; render(); window.scrollTo(0, y); } KHS.roster.refresh(rosterCtx()); }); },
      goLive: function (id) { tab = "live"; KHS.live.tGo(id); render(); window.scrollTo(0, 0); },
      go: function (t, o) { o = o || {}; if (t === "contact") KHS.contact.open(o); tab = t; manage = !!o.manage; if (o.bank) bankView = o.bank; if (o.aid) selAid = o.aid; if (o.cls) { repClass = o.cls; repWeek = null; } render(); window.scrollTo(0, 0); } };
  }
  KHS.attend.bindStrip(function (id) { tab = "came"; KHS.attend.go(id); render(); window.scrollTo(0, 0); });
  function render() {
    KHS.live.tStop();
    KHS.attend.stop();
    if (!classes.length) {
      frame('<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.2rem">처음 설정</h2><p style="margin-top:8px">아직 반이 없어요. 기본 반 3개를 만들까요? (이름은 나중에 바꿀 수 있어요)</p><ul>' +
        DEFAULT_CLASSES.map(function (c) { return '<li>' + esc(c.name) + ' · ' + esc(c.schedule) + '</li>'; }).join("") +
        '</ul><button class="btn primary" id="mkc">반 3개 만들기</button></div>');
      $("#mkc").onclick = function () { Promise.all(DEFAULT_CLASSES.map(function (c) { return S.saveClass(c); })).then(loadAll).then(render); };
      return;
    }
    if (tab !== "students") manage = false;
    if (KHS.roster && tab === "today") return KHS.roster.today(rosterCtx());
    if (KHS.roster && tab === "students" && !manage) return KHS.roster.board(rosterCtx());
    if (tab === "today") return renderToday();
    if (tab === "contact") return KHS.contact.render(rosterCtx());
    if (tab === "more") return renderMore();
    if (tab === "status") return renderStatus();
    if (tab === "assign") return renderAssign();
    if (tab === "students") return renderStudents();
    if (tab === "learn") return renderLearn();
    if (tab === "news") return renderNews();
    if (tab === "push") return renderPush();
    if (tab === "qna") return renderQna();
    if (tab === "talk") return renderTalk();
    if (tab === "helper") return KHS.helperTeacher.render({ frame: frame, classes: classes, messages: messages, threads: threads, stu: stu, clsName: function (id) { return cls(id).name; }, current: function () { return tab === "helper"; }, openTalk: function (uid) { tab = "talk"; talkUid = uid; renderTalk(); window.scrollTo(0, 0); } });
    if (tab === "data") return renderData();
    if (tab === "attend") return renderAttend();
    if (tab === "lessons") return renderLessons();
    if (tab === "live") return KHS.live.teacher(liveCtx());
    if (tab === "came") return KHS.attend.teacher(liveCtx());
    return renderReport();
  }



  /* ---------- 보관함: 2026년에 만든 OMR·셀프해설지·암기 훈련·약술 논술 ---------- */
  function bankGroups(list) { var g = {}, order = []; list.forEach(function (x) { if (!g[x.group]) { g[x.group] = []; order.push(x.group); } g[x.group].push(x); }); return order.map(function (k) { return { name: k, list: g[k] }; }); }
  function usedSrc() { var u = {}; assignments.forEach(function (a) { if (a.src) u[a.src] = (u[a.src] || 0) + 1; }); materials.forEach(function (m) { u[m.url] = (u[m.url] || 0) + 1; }); return u; }
  function nextFri() { var d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7)); d.setHours(23, 0, 0, 0); return d.toISOString(); }
  // 파일 이름이 곧 과제 번호(QR 주소의 a=). 이미 있으면 그 과제를 열어 반만 더한다
  function relUrl(url) { return url.indexOf(U.siteBase) === 0 ? "../" + url.slice(U.siteBase.length) : url; }
  function offerPreset(o) {
    if (o.lazy) { // 약술 논술처럼 보관함에 이름만 있는 것: 파일을 읽어서 채운다
      U.toast("파일을 읽는 중…");
      return fetch(relUrl(o.src) + "?v=" + Date.now()).then(function (r) { if (!r.ok) throw new Error("파일을 찾지 못했어요"); return r.text(); })
        .then(function (html) { var p = U.parseOmrHtml(html, o.src); if (o.title) p.title = o.title; if (o.paper) p.files = [{ name: "문제지", url: o.paper }]; offerPreset(p); }, function (e) { U.toast(e.message); });
    }
    if (o.type === "yaksul" && !o.files.length && !o.paperTried) { // 같은 이름의 문제지 html이 있으면 붙인다
      o.paperTried = true;
      var cands = [o.src.replace(/_OMR\.html$/, "_paper.html"), o.src.replace(/_OMR\.html$/, "_문제지.html")].filter(function (u) { return u !== o.src; });
      return Promise.all(cands.map(function (u) { return fetch(relUrl(u), { method: "HEAD" }).then(function (r) { return r.ok ? u : null; }, function () { return null; }); }))
        .then(function (r) { r.forEach(function (u) { if (u && !o.files.length) o.files.push({ name: "문제지", url: u }); }); offerPreset(o); });
    }
    var ex = asg(o.id);
    if (ex) { editId = ex.id; bankView = null; render(); U.toast("이미 낸 과제예요. 반을 더하거나 마감을 바꿔 저장하세요"); return; }
    preset = { fixedId: o.id, title: o.title, type: o.type || "omr", yitems: o.yitems, ymax: o.ymax, essayPts: o.essayPts, essayDesc: o.essayDesc, classIds: [], week: "", due: nextFri(), items: o.items ? JSON.parse(JSON.stringify(o.items)) : [], maxAttempts: o.maxAttempts || 3, cooldownMin: o.cooldownMin == null ? 10 : o.cooldownMin,
      selfPlan: o.selfPlan || null, selfRequired: !!o.selfRequired, files: JSON.parse(JSON.stringify(o.files || [])), videoUrl: "", note: o.note || "", minChars: 0, src: o.src, readings: o.readings || [], opt: o.opt || null, timeLimit: o.timeLimit || 0 };
    bankView = null; editId = ""; render();
    U.toast("정답·문제지를 채웠어요. 반과 마감을 정해 저장하세요");
  }
  function renderBankOmr() {
    frame('<p class="muted">보관함을 여는 중…</p>');
    loadBank().then(function (b) {
      var used = usedSrc();
      var h = '<p style="margin-bottom:12px"><button class="btn" id="bback">← 과제 목록</button></p><h2 class="sec-title">지난 과제 보관함 · OMR ' + b.omr.length + '개</h2>' +
        '<p class="small muted" style="margin-bottom:12px">2026년에 만든 OMR의 정답·문제지·해설지를 그대로 가져와요. \'이 과제 내기\'를 누르면 반과 마감만 정해서 바로 낼 수 있어요. 채점과 기록은 이 사이트에 쌓여요.</p>' +
        '<div class="field" style="max-width:360px"><input type="search" id="bq" placeholder="찾기: 미니, 9월, 끝판…"></div>';
      h += bankGroups(b.omr).map(function (g) {
        return '<details class="bankg" open><summary><b>' + esc(g.name) + '</b> <span class="small muted">' + g.list.length + '개</span></summary><div class="tw"><table><tbody>' + g.list.map(function (o) {
          var i = b.omr.indexOf(o);
          return '<tr data-bt="' + esc((g.name + " " + o.title).toLowerCase()) + '"><td style="white-space:normal">' + esc(o.title) + (used[o.src] ? ' <span class="pill done">낸 적 있음</span>' : '') + '<div class="small muted">' + esc(o.note || "") + '</div></td><td class="num">' + (o.lazy ? (o.type === "yaksul" ? "약술형" : "셀프해설") : o.items.length + '문항') + '</td>' +
            '<td style="white-space:nowrap"><a class="btn small" href="' + esc(o.src) + '" target="_blank" rel="noopener">원본</a> <button class="btn small primary" data-bo="' + i + '">이 과제 내기</button></td></tr>';
        }).join("") + '</tbody></table></div></details>';
      }).join("");
      frame(h);
      $("#bback").onclick = function () { bankView = null; render(); };
      $("#bq").oninput = function () { var q = this.value.trim().toLowerCase(); U.$$("[data-bt]").forEach(function (r) { r.style.display = !q || r.getAttribute("data-bt").indexOf(q) >= 0 ? "" : "none"; }); };
      U.$$("[data-bo]").forEach(function (bt) {
        bt.onclick = function () { var o = b.omr[+bt.getAttribute("data-bo")]; offerPreset(o); };
      });
    }).catch(function (e) { frame('<div class="card">보관함을 열지 못했어요: ' + esc(e.message) + '</div>'); });
  }
  function renderBankLinks() {
    frame('<p class="muted">보관함을 여는 중…</p>');
    loadBank().then(function (b) {
      var used = usedSrc();
      var h = '<p style="margin-bottom:12px"><button class="btn" id="bback">← 강의·자료</button></p><h2 class="sec-title">지난 자료 보관함 · ' + b.links.length + '개</h2>' +
        '<p class="small muted" style="margin-bottom:12px">셀프해설지·암기 훈련·약술 논술 문제지와 OMR이에요. 골라서 반에 올리면 학생의 \'강의·자료\'에 생기고, 누가 열어 봤는지 기록돼요.</p>' +
        '<div class="field" style="max-width:360px"><input type="search" id="bq" placeholder="찾기: 시뮬 20, 진성현, 수원대…"></div>';
      h += bankGroups(b.links).map(function (g, gi) {
        return '<details class="bankg"><summary><b>' + esc(g.name) + '</b> <span class="small muted">' + g.list.length + '개</span> <button class="btn small" data-ball="' + gi + '">전부 고르기</button></summary><div class="list" style="margin-top:8px">' + g.list.map(function (o) {
          var i = b.links.indexOf(o);
          return '<label class="card bankrow" data-bt="' + esc((g.name + " " + o.title).toLowerCase()) + '"><input type="checkbox" data-bl="' + i + '" data-g="' + gi + '"' + (bankSel[i] ? " checked" : "") + '> <span style="flex:1">' + esc(o.title) + (used[o.url] ? ' <span class="pill done">올림</span>' : '') + '</span>' +
            '<a class="small" href="' + esc(o.url) + '" target="_blank" rel="noopener">열기</a>' + (o.omr ? ' · <a class="small" href="' + esc(o.omr) + '" target="_blank" rel="noopener">OMR</a>' : '') + '</label>';
        }).join("") + '</div></details>';
      }).join("");
      h += '<div class="stickybar card" style="margin-top:16px"><div class="field" style="margin:0"><label>올릴 반</label>' + classBoxes([]) + '</div><button class="btn primary" id="bsave" style="margin-top:10px">고른 자료 <span id="bcnt">0</span>개 올리기</button></div>';
      frame(h);
      function cnt() { var n = U.$$("[data-bl]").filter(function (c) { return c.checked; }).length; $("#bcnt").textContent = n; }
      cnt();
      $("#bback").onclick = function () { bankView = null; render(); };
      $("#bq").oninput = function () { var q = this.value.trim().toLowerCase(); U.$$(".bankrow").forEach(function (r) { r.style.display = !q || r.getAttribute("data-bt").indexOf(q) >= 0 ? "" : "none"; }); if (q) U.$$(".bankg").forEach(function (d) { d.open = true; }); };
      U.$$("[data-bl]").forEach(function (c) { c.onchange = function () { bankSel[c.getAttribute("data-bl")] = c.checked; cnt(); }; });
      U.$$("[data-ball]").forEach(function (bt) { bt.onclick = function (e) { e.preventDefault(); var gi = bt.getAttribute("data-ball"); var boxes = U.$$('[data-g="' + gi + '"]'); var all = boxes.every(function (c) { return c.checked; }); boxes.forEach(function (c) { c.checked = !all; bankSel[c.getAttribute("data-bl")] = !all; }); bt.closest("details").open = true; cnt(); }; });
      $("#bsave").onclick = function () {
        var picks = U.$$("[data-bl]").filter(function (c) { return c.checked; }).map(function (c) { return b.links[+c.getAttribute("data-bl")]; });
        var cids = U.$$(".l-cls").filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
        if (!picks.length) return U.toast("올릴 자료를 고르세요");
        if (!cids.length) return U.toast("반을 하나 이상 고르세요");
        var now = new Date().toISOString(), btn = this; btn.disabled = true;
        Promise.all(picks.map(function (o, i) {
          var m = { kind: o.group, order: o.order || i + 1, title: o.title, classIds: cids, url: o.url, note: "", at: now };
          if (o.omr) m.extra = [{ name: "OMR", url: o.omr }];
          return S.saveMaterial(m);
        })).then(function () { U.toast(picks.length + "개 올렸어요"); bankSel = {}; bankView = null; return loadAll(); }).then(render, function (e) { btn.disabled = false; U.toast("올리지 못했어요: " + e.message); });
      };
    }).catch(function (e) { frame('<div class="card">보관함을 열지 못했어요: ' + esc(e.message) + '</div>'); });
  }

  /* ---------- 오프라인 수업 (선생님만 봄) ---------- */
  var DAYN = ["일", "월", "화", "수", "목", "금", "토"];
  function off(id) { for (var i = 0; i < offline.length; i++) if (offline[i].id === id) return offline[i]; return null; }
  function sched(o) { return (o.days && o.days.length ? o.days.slice().sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); }).map(function (d) { return DAYN[d]; }).join("·") : "요일 미정") + (o.time ? " " + o.time : ""); }
  function upcoming(n) { // 앞으로 n일 수업
    var out = [], d0 = new Date(); d0.setHours(0, 0, 0, 0);
    for (var i = 0; i < n; i++) {
      var d = new Date(d0); d.setDate(d.getDate() + i); var key = ymd(d);
      offline.forEach(function (o) { if ((o.days || []).indexOf(d.getDay()) >= 0) out.push({ o: o, date: key, d: d, log: lessons.filter(function (l) { return l.oid === o.id && l.date === key; })[0] }); });
    }
    return out;
  }
  function recentMissing() { // 지난 14일 중 일지 안 쓴 수업
    var out = [], d0 = new Date(); d0.setHours(0, 0, 0, 0);
    for (var i = 1; i <= 14; i++) {
      var d = new Date(d0); d.setDate(d.getDate() - i); var key = ymd(d);
      offline.forEach(function (o) { if ((o.days || []).indexOf(d.getDay()) >= 0 && !lessons.some(function (l) { return l.oid === o.id && l.date === key; })) out.push({ o: o, date: key, d: d }); });
    }
    return out;
  }
  function renderLessons() {
    if (offEdit) return renderOffForm();
    if (lesEdit) return renderLesForm();
    if (!offline.length) {
      frame('<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.2rem">오프라인 반 만들기</h2><p style="margin-top:8px">학원 반을 등록하면 수업 일지를 쓰고, 연결한 온라인 반 학생의 과제·출결을 함께 볼 수 있어요. 이 탭은 선생님만 보여요.</p><ul>' +
        '<li>1618 화·일반 · 화·일 19:00-22:00 → 수능 국어 A반</li><li>네스 수능 국어반 → 수능 국어 B반</li><li>네스 인문 논술반 → 인문 논술반</li></ul><button class="btn primary" id="mko">이대로 만들기</button> <button class="btn" id="mko2">직접 만들기</button></div>');
      $("#mko").onclick = function () {
        var cs = classes.map(function (c) { return c.id; });
        var base = [{ name: "1618 화·일반", place: "1618학원", days: [2, 0], time: "19:00-22:00", linked: cs[0] || "", order: 1, memo: "" },
          { name: "네스 수능 국어반", place: "네스 학원", days: [], time: "", linked: cs[1] || "", order: 2, memo: "" },
          { name: "네스 인문 논술반", place: "네스 학원", days: [], time: "", linked: cs[2] || "", order: 3, memo: "" }];
        Promise.all(base.map(function (o) { return S.saveOffline(o); })).then(loadAll).then(render);
      };
      $("#mko2").onclick = function () { offEdit = { id: "" }; render(); };
      return;
    }
    var up = upcoming(8), miss = recentMissing();
    var h = '<p class="small muted" style="margin-bottom:14px">학원 수업 기록이에요. 학생 화면과 홈페이지에는 보이지 않아요.</p>';
    h += '<h2 class="sec-title">다가오는 수업</h2>' + (up.length ? '<div class="list">' + up.map(function (u) {
      var today = u.date === ymd(new Date());
      return '<div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap' + (today ? ';border:2px solid #111' : '') + '"><b style="min-width:7em">' + (today ? "오늘 " : "") + U.fmtDate(u.d.toISOString()) + '</b><span>' + esc(u.o.name) + '</span><span class="small muted">' + esc(u.o.time || "") + ' ' + esc(u.o.place || "") + '</span><span style="flex:1"></span>' +
        (u.log ? '<span class="pill done">일지 씀</span> <button class="btn small" data-les="' + u.log.id + '">보기</button>' : '<button class="btn small' + (today ? " primary" : "") + '" data-newles="' + u.o.id + '|' + u.date + '">일지 쓰기</button>') + '</div>';
    }).join("") + '</div>' : '<div class="empty">요일이 정해진 반이 없어요. 반 정보에서 요일을 넣어 주세요.</div>');
    if (miss.length) h += '<div class="card" style="margin-top:12px"><b>일지를 안 쓴 지난 수업 ' + miss.length + '개</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
      miss.map(function (m) { return '<button class="btn small" data-newles="' + m.o.id + '|' + m.date + '">' + U.fmtDate(m.d.toISOString()) + ' ' + esc(m.o.name) + '</button>'; }).join("") + '</div></div>';
    h += '<h2 class="sec-title">반</h2><div class="list">' + offline.map(function (o) {
      var oc = o.linked ? cls(o.linked) : null, n = o.linked ? students.filter(function (s) { return s.status === "active" && s.classIds.indexOf(o.linked) >= 0; }).length : 0;
      var cnt = lessons.filter(function (l) { return l.oid === o.id; }).length;
      return '<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:1.1rem">' + esc(o.name) + '</b><span class="small muted">' + esc(o.place || "") + ' · ' + esc(sched(o)) + '</span><span style="flex:1"></span>' +
        '<button class="btn small" data-lsel="' + o.id + '">일지 ' + cnt + '개</button> <button class="btn small" data-newles="' + o.id + '|">일지 쓰기</button> <button class="btn small" data-oedit="' + o.id + '">수정</button></div>' +
        '<p class="small" style="margin-top:6px">온라인 반: ' + (oc ? '<b>' + esc(oc.name) + '</b> · 수강생 ' + n + '명' : '<span class="muted">연결 안 함</span>') + (o.memo ? ' · <span class="muted">' + esc(o.memo) + '</span>' : '') + '</p>' +
        (lesSel === o.id ? lessonTable(o) : '') + '</div>';
    }).join("") + '</div><p style="margin-top:12px"><button class="btn" id="newo">오프라인 반 추가</button></p>';
    frame(h);
    U.$$("[data-newles]").forEach(function (b) { b.onclick = function () { var p = b.getAttribute("data-newles").split("|"); lesEdit = { id: "", oid: p[0], date: p[1] || ymd(new Date()) }; render(); }; });
    U.$$("[data-les]").forEach(function (b) { b.onclick = function () { lesEdit = { id: b.getAttribute("data-les") }; render(); }; });
    U.$$("[data-lsel]").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-lsel"); lesSel = lesSel === id ? "" : id; renderLessons(); }; });
    U.$$("[data-oedit]").forEach(function (b) { b.onclick = function () { offEdit = { id: b.getAttribute("data-oedit") }; render(); }; });
    $("#newo").onclick = function () { offEdit = { id: "" }; render(); };
  }
  function lessonTable(o) {
    var ls = lessons.filter(function (l) { return l.oid === o.id; });
    if (!ls.length) return '<p class="small muted" style="margin-top:10px">아직 쓴 일지가 없어요.</p>';
    return '<div class="tw" style="margin-top:10px"><table><thead><tr><th>날짜</th><th>진도</th><th>숙제</th><th>메모</th><th></th></tr></thead><tbody>' + ls.map(function (l) {
      var a = l.aid ? asg(l.aid) : null;
      return '<tr><td>' + U.fmtDate(l.date + "T12:00:00") + '</td><td style="white-space:normal">' + esc(l.topic || "") + '</td><td style="white-space:normal">' + esc(l.homework || "") + (a ? ' <span class="small muted">(' + targets(a).filter(function (st) { return U.subState(a, sub(a.id, st.uid)) === "done"; }).length + '/' + targets(a).length + ' 제출)</span>' : '') + '</td><td style="white-space:normal">' + esc(l.memo || "") + '</td><td><button class="btn small" data-les="' + l.id + '">수정</button></td></tr>';
    }).join("") + '</tbody></table></div>';
  }
  function renderOffForm() {
    var o = off(offEdit.id) || { name: "", place: "", days: [], time: "", linked: "", order: offline.length + 1, memo: "" };
    var h = '<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.3rem">오프라인 반 ' + (o.id ? "수정" : "추가") + '</h2>' +
      '<div class="field"><label for="o-name">반 이름 <span class="req">*</span></label><input type="text" id="o-name" value="' + esc(o.name) + '" placeholder="예: 1618 화·일반"></div>' +
      '<div class="grid2"><div class="field"><label for="o-place">학원</label><input type="text" id="o-place" value="' + esc(o.place || "") + '"></div>' +
      '<div class="field"><label for="o-time">시간</label><input type="text" id="o-time" value="' + esc(o.time || "") + '" placeholder="19:00-22:00"></div></div>' +
      '<div class="field"><label>요일</label><div class="checks">' + [1, 2, 3, 4, 5, 6, 0].map(function (d) { return '<label><input type="checkbox" class="o-day" value="' + d + '"' + ((o.days || []).indexOf(d) >= 0 ? " checked" : "") + '> ' + DAYN[d] + '</label>'; }).join(" ") + '</div></div>' +
      '<div class="field"><label for="o-link">연결할 온라인 반</label><span class="hint">이 반 학생들의 과제·출결을 일지와 함께 봐요.</span><select id="o-link"><option value="">연결 안 함</option>' +
      classes.map(function (c) { return '<option value="' + c.id + '"' + (o.linked === c.id ? " selected" : "") + '>' + esc(c.name) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="o-memo">메모</label><textarea id="o-memo">' + esc(o.memo || "") + '</textarea></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primary" id="o-save">저장</button><button class="btn" id="o-cancel">취소</button>' + (o.id ? '<span style="flex:1"></span><button class="btn danger" id="o-del">삭제</button>' : '') + '</div></div>';
    frame(h);
    $("#o-cancel").onclick = function () { offEdit = null; render(); };
    if ($("#o-del")) $("#o-del").onclick = function () { var b = this; if (!b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "한 번 더 누르면 삭제 (일지는 남아요)"; return; } S.deleteOffline(o.id).then(function () { offEdit = null; return loadAll(); }).then(render); };
    $("#o-save").onclick = function () {
      var n = { name: $("#o-name").value.trim(), place: $("#o-place").value.trim(), time: $("#o-time").value.trim(), linked: $("#o-link").value, memo: $("#o-memo").value.trim(), order: o.order || 0,
        days: U.$$(".o-day").filter(function (c) { return c.checked; }).map(function (c) { return +c.value; }) };
      if (o.id) n.id = o.id;
      if (!n.name) return U.toast("반 이름을 써 주세요");
      S.saveOffline(n).then(function () { U.toast("저장했어요"); offEdit = null; return loadAll(); }).then(render);
    };
  }
  function renderLesForm() {
    var l = null; lessons.forEach(function (x) { if (x.id === lesEdit.id) l = x; });
    l = l || { oid: lesEdit.oid, date: lesEdit.date, topic: "", homework: "", aid: "", memo: "" };
    var o = off(l.oid) || offline[0];
    var lastL = lessons.filter(function (x) { return x.oid === o.id && x.id !== l.id; })[0];
    var linkedA = assignments.filter(function (a) { return !o.linked || a.classIds.indexOf(o.linked) >= 0; });
    var h = '<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.3rem">수업 일지</h2>' +
      '<div class="grid2"><div class="field"><label for="ls-o">반</label><select id="ls-o">' + offline.map(function (x) { return '<option value="' + x.id + '"' + (x.id === o.id ? " selected" : "") + '>' + esc(x.name) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="ls-date">날짜</label><input type="date" id="ls-date" value="' + esc(l.date) + '"></div></div>' +
      (lastL ? '<p class="small muted">지난 수업(' + U.fmtDate(lastL.date + "T12:00:00") + '): ' + esc(lastL.topic || "") + (lastL.homework ? ' · 숙제 ' + esc(lastL.homework) : '') + '</p>' : '') +
      '<div class="field"><label for="ls-topic">진도 · 수업 내용</label><textarea id="ls-topic" placeholder="예: 현대시 개념어 · 화자와 정서, 2026 수특 문학 12~15">' + esc(l.topic || "") + '</textarea></div>' +
      '<div class="field"><label for="ls-aid">숙제로 낸 온라인 과제</label><span class="hint">고르면 일지에 제출 현황이 같이 보여요.</span><select id="ls-aid"><option value="">없음</option>' +
      linkedA.map(function (a) { return '<option value="' + a.id + '"' + (l.aid === a.id ? " selected" : "") + '>' + esc(a.title) + ' · ' + U.fmtDate(a.due) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="ls-hw">숙제 (직접 쓰기)</label><input type="text" id="ls-hw" value="' + esc(l.homework || "") + '"></div>' +
      '<div class="field"><label for="ls-memo">메모</label><span class="hint">결석·지각, 상담할 학생, 다음 시간 준비물 등</span><textarea id="ls-memo">' + esc(l.memo || "") + '</textarea></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primary" id="ls-save">저장</button><button class="btn" id="ls-cancel">취소</button>' + (l.id ? '<span style="flex:1"></span><button class="btn danger" id="ls-del">삭제</button>' : '') + '</div></div>';
    frame(h);
    $("#ls-aid").onchange = function () { var a = asg(this.value); if (a && !$("#ls-hw").value.trim()) $("#ls-hw").value = a.title; };
    $("#ls-cancel").onclick = function () { lesEdit = null; render(); };
    if ($("#ls-del")) $("#ls-del").onclick = function () { var b = this; if (!b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "한 번 더 누르면 삭제"; return; } S.deleteLesson(l.id).then(function () { lesEdit = null; return loadAll(); }).then(render); };
    $("#ls-save").onclick = function () {
      var n = { oid: $("#ls-o").value, date: $("#ls-date").value, topic: $("#ls-topic").value.trim(), aid: $("#ls-aid").value, homework: $("#ls-hw").value.trim(), memo: $("#ls-memo").value.trim(), at: l.at || new Date().toISOString() };
      if (l.id) n.id = l.id;
      if (!n.date) return U.toast("날짜를 골라 주세요");
      S.saveLesson(n).then(function () { U.toast("저장했어요"); lesSel = n.oid; lesEdit = null; return loadAll(); }).then(render);
    };
  }

  /* ---------- 출결 (온라인 자동) ---------- */
  var attCls = "", attWeeks = 8;
  function attOf(st, weeks) {
    var mine = assignments.filter(function (a) { for (var i = 0; i < a.classIds.length; i++) if (st.classIds.indexOf(a.classIds[i]) >= 0) return true; return false; });
    return U.attendance({ student: st, assignments: mine, weeks: weeks, sub: function (aid) { return sub(aid, st.uid); },
      views: views.filter(function (v) { return v.uid === st.uid; }), questions: questions.filter(function (q) { return q.uid === st.uid; }) });
  }
  function attRate(list) { var now = Date.now(); var c = list.filter(function (r) { return (r.status === "o" || r.status === "t" || r.status === "x") && r.start.getTime() + 7 * 86400000 <= now; }); if (!c.length) return null; return Math.round(c.reduce(function (n, r) { return n + (r.status === "o" ? 1 : r.status === "t" ? 0.5 : 0); }, 0) / c.length * 100); }
  function renderAttend() {
    if (!attCls && classes.length) attCls = classes[0].id;
    var weeks = U.weeks(attWeeks);
    var list = students.filter(function (s) { return s.status === "active" && s.classIds.indexOf(attCls) >= 0; });
    var rows = list.map(function (st) {
      var att = attOf(st, weeks), rate = attRate(att);
      return { st: st, att: att, rate: rate };
    });
    var h = '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end"><div class="field" style="margin:0"><label for="attc">반</label><select id="attc">' +
      classes.map(function (c) { return '<option value="' + c.id + '"' + (c.id === attCls ? " selected" : "") + '>' + esc(c.name) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field" style="margin:0"><label for="attw">기간</label><select id="attw">' + [4, 8, 12, 20].map(function (n) { return '<option value="' + n + '"' + (n === attWeeks ? " selected" : "") + '>최근 ' + n + '주</option>'; }).join("") + '</select></div>' +
      '<span style="flex:1"></span><button class="btn" id="attcsv">출결표 복사 (엑셀 붙여넣기)</button></div>' +
      '<p class="small muted" style="margin:12px 0">과제와 강의로 저절로 매겨요. 수업에 왔는지는 「현장 출석」에서 봐요. 한 주(월~일)에 마감인 과제를 다 냈으면 <b>○ 출석</b>, 일부만 냈거나 강의·채점·질문을 했으면 <b>△ 부분</b>, 아무것도 안 했으면 <b>✕ 결석</b>이에요. 칸에 마우스를 올리면 자세히 보여요. 가입 전 주는 비워 두고, 출석률은 끝난 주만 셈해요.</p>';
    h += '<div class="tw"><table class="att"><thead><tr><th>학생</th>' + weeks.map(function (w) { return '<th class="num">' + w.label + '</th>'; }).join("") + '<th class="num">출석률</th></tr></thead><tbody>' +
      (rows.map(function (r) {
        return '<tr><td>' + esc(r.st.name) + '</td>' + r.att.map(function (c) {
          var tip = U.attName[c.status] + (c.req ? " · 과제 " + c.done + "/" + c.req : "") + (c.mins ? " · 강의 " + c.mins + "분" : "") + (c.acts ? " · 활동 " + c.acts + "번" : "");
          return '<td class="num a-' + c.status + '" title="' + esc(tip) + '">' + U.attMark[c.status] + '</td>';
        }).join("") + '<td class="num"><b>' + (r.rate == null ? "–" : r.rate + "%") + '</b></td></tr>';
      }).join("") || '<tr><td colspan="' + (attWeeks + 2) + '">이 반에 수강 중인 학생이 없어요</td></tr>') + '</tbody>';
    if (rows.length) {
      h += '<tfoot><tr><td>주별 출석</td>' + weeks.map(function (w, i) {
        var c = rows.map(function (r) { return r.att[i]; }).filter(function (x) { return x.status === "o" || x.status === "t" || x.status === "x"; });
        var o = c.filter(function (x) { return x.status === "o"; }).length;
        return '<td class="num small">' + (c.length ? o + "/" + c.length : "") + '</td>';
      }).join("") + '<td></td></tr></tfoot>';
    }
    h += '</table></div>';
    var risk = rows.filter(function (r) { var last2 = r.att.slice(-3, -1); return last2.length && last2.every(function (c) { return c.status === "x"; }); });
    if (risk.length) h += '<div class="card" style="margin-top:14px"><b>2주 연속 결석</b> · ' + risk.map(function (r) { return esc(r.st.name); }).join(", ") + '<p class="small muted" style="margin-top:4px">상담 탭에서 먼저 말을 걸어 보세요.</p></div>';
    frame(h);
    $("#attc").onchange = function () { attCls = this.value; renderAttend(); };
    $("#attw").onchange = function () { attWeeks = +this.value; renderAttend(); };
    $("#attcsv").onclick = function () {
      var t = ["학생\t" + weeks.map(function (w) { return w.label; }).join("\t") + "\t출석률"].concat(rows.map(function (r) {
        return r.st.name + "\t" + r.att.map(function (c) { return U.attName[c.status] === "가입 전" ? "" : U.attMark[c.status]; }).join("\t") + "\t" + (r.rate == null ? "" : r.rate + "%");
      })).join("\n");
      U.copy(t).then(function (ok) { U.toast(ok ? "복사했어요. 엑셀이나 구글 시트에 붙여 넣으세요" : "복사하지 못했어요"); });
    };
  }

  /* ---------- 제출 현황 ---------- */
  /* 챙길 학생: 며칠째 공부 기록이 없거나, 최근 첫 채점 점수가 떨어지는 학생 */
  function watchList() {
    var act = students.filter(function (st) { return st.status === "active"; }), out = [], now = new Date();
    act.forEach(function (st) {
      var days = U.studyDays(views.filter(function (v) { return v.uid === st.uid; }), allSubs.filter(function (x) { return x.uid === st.uid; }), questions.filter(function (q) { return q.uid === st.uid; }));
      var keys = Object.keys(days).sort(), last = keys[keys.length - 1];
      var gap = last ? Math.floor((now - new Date(last + "T00:00:00")) / 86400000) : null;
      var joined = st.joinedAt ? Math.floor((now - new Date(st.joinedAt)) / 86400000) : 99;
      var fs = allSubs.filter(function (x) { var a = asg(x.aid); return x.uid === st.uid && a && a.type === "omr" && x.attempts && x.attempts.length; })
        .sort(function (x, y) { return new Date(x.attempts[0].at) - new Date(y.attempts[0].at); }).map(function (x) { return x.attempts[0].score; });
      var why = [];
      if (gap == null && joined >= 3) why.push("들어온 뒤 공부 기록 없음");
      else if (gap != null && gap >= 4) why.push(gap + "일째 쉬는 중");
      if (fs.length >= 3) { var r3 = fs.slice(-3); if (r3[2] < r3[1] && r3[1] < r3[0]) why.push("첫 채점 3번 연속 하락(" + r3.join("→") + ")"); }
      // 강의 학습: 자동 점검·보충 학습이 먼저 처리하고, 그래도 안 되는 학생만 올린다
      var grs = [];
      views.filter(function (v) { return v.uid === st.uid && v.kind === "lec"; }).forEach(function (v) {
        var l = null; lectures.forEach(function (x) { if (x.id === v.ref) l = x; }); if (!l) return;
        grs.push({ v: v, l: l, short: l.title.split("·")[0].trim(), gr: KHS.lecGrade.grade(l, v, now) });
      });
      KHS.lecGrade.escalate(grs).forEach(function (w) { why.push(w); });
      var miss = lectures.filter(function (l) { return l.dueAt && new Date(l.dueAt) < now && now - new Date(l.dueAt) < 7 * 86400000 && l.classIds.some(function (c) { return st.classIds.indexOf(c) >= 0; }) &&
        !views.some(function (v) { return v.uid === st.uid && v.kind === "lec" && v.ref === l.id && v.done; }); });
      if (miss.length) why.push("마감 지난 강의 " + miss.length + "편 안 봄");
      if (why.length) out.push({ st: st, why: why, streak: U.streak(days) });
    });
    return out;
  }
  function watchHtml() {
    var w = watchList(); if (!w.length) return "";
    return '<div class="card watch"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>챙길 학생 ' + w.length + '명</b><span class="small muted">4일 넘게 기록이 없거나, 점수가 계속 떨어지거나, 강의 보충 학습까지 안 된 학생</span><span style="flex:1"></span><button class="btn small" id="watchmsg">개별 안부 문구 복사</button></div>' +
      '<div class="watch-list">' + w.map(function (x) { return '<span class="wchip"><b>' + esc(x.st.name) + '</b> ' + esc(x.why.join(" · ")) + '</span>'; }).join("") + '</div></div>';
  }
  function bindWatch() {
    var b = $("#watchmsg"); if (!b) return;
    b.onclick = function () {
      var txt = watchList().map(function (x) {
        var n = U.callName(x.st.name);
        return "[" + x.st.name + "]\n" + n + ", 요즘 어떻게 지내? " + (x.why[0].indexOf("하락") >= 0 ? "최근 과제 점수가 조금 내려가서 걱정돼서 연락했어. 막히는 부분 있으면 질문 탭에 남겨 줘." :
          /보충|연속 '하'/.test(x.why[0]) ? "강의 보충 학습이 아직 남아 있더라. 강의실에서 그 강의를 열면 다시 볼 장면이랑 문제가 바로 나와. 10분이면 끝나니까 오늘 해 보고, 그래도 모르겠으면 질문 남겨 줘." :
          "며칠째 공부 기록이 안 보여서 연락했어. 오늘 과제 하나만 열어 보자!") + "\n" + U.appUrl();
      }).join("\n\n");
      U.share(txt);
    };
  }
  function renderStatus() {
    if (!assignments.length) { frame(watchHtml() + '<div class="empty">등록한 과제가 없어요. "과제" 탭에서 만들어 주세요.</div>'); bindWatch(); return; }
    var a = asg(selAid);
    var opts = assignments.map(function (x) { return '<option value="' + x.id + '"' + (x.id === selAid ? " selected" : "") + '>' + esc(x.title) + ' · ' + U.fmtDate(x.due) + '</option>'; }).join("");
    var order = {}; classes.forEach(function (c, i) { order[c.id] = i; });
    var tg = targets(a).sort(function (x, y) { var d = order[firstClassOf(a, x)] - order[firstClassOf(a, y)]; return d || (x.name < y.name ? -1 : 1); });
    var done = 0, prog = 0, firsts = [], wrongCount = {}, attempted = 0, skAcc = {}, causeCnt = {}, twistCnt = {}, drillMiss = {};
    var rows = tg.map(function (st) {
      var s = sub(a.id, st.uid), state = U.subState(a, s);
      if (state === "done") done++; else if (state === "progress") prog++;
      if (s && s.attempts && s.attempts.length) {
        attempted++; firsts.push(s.attempts[0].score);
        s.attempts[0].wrong.forEach(function (n) { wrongCount[n] = (wrongCount[n] || 0) + 1; });
        if (a.type === "omr") { U.skillStats(a, s, skAcc); var cz0 = s.causes || {}; Object.keys(cz0).forEach(function (n) { var k = cz0[n].c; if (k) { causeCnt[k] = (causeCnt[k] || 0) + 1; if (cz0[n].t) twistCnt[cz0[n].t] = (twistCnt[cz0[n].t] || 0) + 1; } }); }
        if (a.type === "drill" && s.drill) (s.drill.items || a.drill || []).forEach(function (x, i) { if (!s.drill.ok[i]) drillMiss[x.q] = (drillMiss[x.q] || 0) + 1; });
      }
      var pill = state === "done" ? '<span class="pill done">완료</span>' : state === "progress" ? '<span class="pill progress">진행 중</span>' : '<span class="pill none">미제출</span>';
      var extra = "";
      if (a.type === "omr") {
        var t0 = s && s.attempts && s.attempts[0], risk = "–";
        if (t0 && t0.conf) { var it0 = U.itemsOf(a, s.opt), rb = 0; it0.forEach(function (it, i) { if (t0.conf[i] === "o" && t0.wrong.indexOf(it.n) >= 0) rb++; }); risk = rb ? '<b class="late">' + rb + '</b>' : "0"; }
        extra = '<td class="num">' + (U.firstScore(s) != null ? U.firstScore(s) : "–") + '</td><td class="num">' + (U.lastScore(s) != null ? U.lastScore(s) : "–") + '</td><td class="num">' + (s && s.attempts ? s.attempts.length : 0) + '</td>' +
          '<td class="num" title="확실(○)이라고 했는데 틀린 문항 수">' + risk + '</td>' + (a.timeLimit ? '<td class="num">' + (s && s.secs ? Math.round(s.secs / 60) + "분" : "–") + '</td>' : '') + (a.opt ? '<td>' + esc(s && s.opt ? s.opt.replace("화법과 작문", "화작").replace("언어와 매체", "언매") : "–") + '</td>' : '') +
          (a.selfRequired ? '<td>' + (s && s.self ? '<button class="btn small" data-grade="' + st.uid + '">' + (s.feedback && s.feedback.comment ? "첨삭함" : "보기·첨삭") + '</button>' : "–") + '</td>' : "");
      } else if (a.type === "yaksul") {
        var tl = s && s.attempts && s.attempts.length ? s.attempts[s.attempts.length - 1] : null, t1 = s && s.attempts && s.attempts[0];
        extra = '<td class="num">' + (t1 ? t1.pts : "–") + '</td><td class="num">' + (tl ? tl.pts : "–") + '</td><td class="num">' + (s && s.attempts ? s.attempts.length : 0) + '</td>' +
          '<td class="num">' + (tl && tl.partials.length ? '<b class="late">' + tl.partials.length + '</b>' : "–") + '</td>' +
          '<td>' + (s && s.feedback ? esc(s.feedback.score) + "점" : (s && s.done ? '<button class="btn small" data-grade="' + st.uid + '">확인·채점</button>' : "–")) + '</td>';
      } else if (a.type === "essay") {
        extra = '<td class="num">' + KHS.essay.charsCell(a, s) + '</td><td style="white-space:nowrap">' + KHS.essay.teacherCell(a, s, st.uid) + '</td>';
      }
      return '<tr><td>' + esc(cls(firstClassOf(a, st)).name) + '</td><td>' + esc(st.name) + '</td><td>' + pill + '</td>' + extra + '<td>' + (s && s.doneAt ? U.fmtDate(s.doneAt, true) : "") + '</td></tr>';
    }).join("");
    var head = '<th>반</th><th>학생</th><th>상태</th>' +
      (a.type === "yaksul" ? '<th>첫 자동</th><th>최종 자동</th><th>채점</th><th>부분 정답</th><th>선생님 채점</th>' : '') + (a.type === "omr" ? '<th>첫 점수</th><th>최종</th><th>채점</th><th>○인데 틀림</th>' + (a.timeLimit ? '<th>푼 시간</th>' : '') + (a.opt ? '<th>선택</th>' : '') + (a.selfRequired ? '<th>셀프해설</th>' : "") : a.type === "essay" ? '<th>분량</th><th>첨삭</th>' : "") + '<th>제출 시각</th>';
    var avg = firsts.length ? Math.round(firsts.reduce(function (x, y) { return x + y; }, 0) / firsts.length) : null;
    var h = '<div class="field" style="max-width:520px"><label for="selA">과제</label><select id="selA">' + opts + '</select></div>' +
      '<div class="stats"><div class="stat"><b>' + done + '/' + tg.length + '</b><span>제출 완료 (' + (tg.length ? Math.round(done / tg.length * 100) : 0) + '%)</span></div>' +
      '<div class="stat"><b>' + prog + '</b><span>진행 중</span></div><div class="stat"><b>' + (tg.length - done - prog) + '</b><span>미제출</span></div>' +
      '<div class="stat"><b>' + (avg != null ? avg : "–") + '</b><span>첫 채점 평균</span></div></div>';
    h += '<div class="tw"><table><thead><tr>' + head + '</tr></thead><tbody>' + (rows || '<tr><td colspan="9">대상 학생이 없어요</td></tr>') + '</tbody></table></div>';
    if (a.type === "omr" && attempted) {
      var top = Object.keys(wrongCount).map(function (n) { return { n: +n, c: wrongCount[n] }; }).sort(function (x, y) { return y.c - x.c || x.n - y.n; }).slice(0, 5);
      h += '<h2 class="sec-title">첫 채점에서 많이 틀린 문항</h2><div class="tw"><table><thead><tr><th>문항</th><th>영역</th><th>풀이법</th><th>틀린 학생</th><th style="width:36%">오답률</th></tr></thead><tbody>' +
        top.map(function (t) {
          var it = a.items[t.n - 1] || {}; var pct = Math.round(t.c / attempted * 100);
          return '<tr><td>' + t.n + '번</td><td>' + esc(it.area || "") + '</td><td>' + esc(it.tag || "–") + '</td><td class="num">' + t.c + '/' + attempted + '명</td><td><div class="bar"><i style="width:' + pct + '%"></i></div> <span class="small">' + pct + '%</span></td></tr>';
        }).join("") + '</tbody></table></div>';
      var skK = U.SKILLS.filter(function (k) { return skAcc[k]; });
      if (skK.length) h += '<h2 class="sec-title">풀이법별 반 정답률 <span class="small muted">첫 채점</span></h2><div class="tw"><table><thead><tr><th>풀이법</th><th>맞힌 문항</th><th style="width:45%">정답률</th></tr></thead><tbody>' +
        skK.map(function (k) { var p = Math.round(skAcc[k][0] / skAcc[k][1] * 100); return '<tr' + (k === a.focus ? ' style="font-weight:600"' : '') + '><td>' + esc(k) + (k === a.focus ? ' <span class="pill done">이번 주</span>' : '') + '</td><td class="num">' + skAcc[k][0] + '/' + skAcc[k][1] + '</td><td><div class="bar"><i style="width:' + p + '%"></i></div> <span class="small">' + p + '%</span></td></tr>'; }).join("") + '</tbody></table></div>';
      var cK = Object.keys(causeCnt).sort(function (x, y) { return causeCnt[y] - causeCnt[x]; });
      if (cK.length) h += '<h2 class="sec-title">오답 원인 분포</h2><p>' + cK.map(function (k) { return '<span class="chip">' + esc(k) + ' ' + causeCnt[k] + '</span>'; }).join(" ") + '</p>' +
        (Object.keys(twistCnt).length ? '<p class="small muted">속은 비틀기: ' + Object.keys(twistCnt).sort(function (x, y) { return twistCnt[y] - twistCnt[x]; }).map(function (k) { return esc(k) + ' ' + twistCnt[k]; }).join(" · ") + '</p>' : '');
    }
    if (a.type === "drill" && Object.keys(drillMiss).length) h += '<h2 class="sec-title">암기 쪽지에서 많이 틀린 항목</h2><p>' + Object.keys(drillMiss).sort(function (x, y) { return drillMiss[y] - drillMiss[x]; }).slice(0, 10).map(function (k) { return '<span class="chip">' + esc(k) + ' · ' + drillMiss[k] + '명</span>'; }).join(" ") + '</p>';
    var late = tg.filter(function (st) { return U.subState(a, sub(a.id, st.uid)) !== "done"; });
    var link = U.appUrl("a=" + a.id);
    // 반 단톡방에 올릴 문구 (반마다 하나)
    var groups = a.classIds.map(function (cid) {
      var names = late.filter(function (st) { return firstClassOf(a, st) === cid; }).map(function (st) { return st.name; });
      return { cid: cid, names: names, text: "[김현석 국어] " + a.title + "\n마감 " + U.fmtDate(a.due, true) + (new Date(a.due) < new Date() ? " (지남)" : " · " + U.dday(a.due).label) +
        "\n아직 안 낸 학생: " + (names.join(", ") || "없음") + "\n지금 바로 내 주세요 👇" };
    }).filter(function (g) { return g.names.length; });
    h += '<h2 class="sec-title">카톡으로 독촉하기 · 미제출 ' + late.length + '명</h2>';
    if (!late.length) h += '<div class="empty">모두 냈어요.</div>';
    else {
      h += '<div class="list">' + groups.map(function (g, i) {
        return '<div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>' + esc(cls(g.cid).name) + ' 단톡방</b><span class="small muted">' + g.names.length + '명</span><span style="flex:1"></span>' +
          '<button class="btn small primary" data-gshare="' + i + '">카톡으로 보내기</button></div><pre class="msg" style="margin-top:8px">' + esc(g.text + "\n" + link) + '</pre></div>';
      }).join("") + '</div>';
      h += '<details style="margin-top:14px"><summary style="cursor:pointer"><b>한 명씩 보낼 문구</b> <span class="small muted">개인톡</span></summary>' +
        '<div class="field" style="margin-top:10px"><label for="tpl">문구 틀</label><span class="hint">(이름)은 성을 뺀 이름에 아/야를 붙이고, (과제명)은 과제 제목으로 바꿔요.</span><input type="text" id="tpl" value="' + esc(remindTpl) + '"></div>' +
        '<div class="list" id="remind"></div></details>';
    }
    h += '<h2 class="sec-title">이번 주 요약</h2><p class="small muted">최근 7일 안에 마감된 과제의 반별 미제출 명단이에요. 토요일 아침에 확인하기 좋아요.</p><pre class="msg" id="weekly"></pre>' +
      '<button class="btn" id="copyW">요약 복사</button>';
    h += '<div id="gradebox"></div>';
    frame(watchHtml() + h);
    bindWatch();
    $("#selA").onchange = function () { selAid = this.value; renderStatus(); };
    U.$$("[data-gshare]").forEach(function (bt) { bt.onclick = function () { var g = groups[+bt.getAttribute("data-gshare")]; U.share(g.text, link); }; });
    function fillRemind() {
      if (!$("#remind")) return;
      $("#remind").innerHTML = late.map(function (st, i) {
        return '<div class="card" style="display:flex;gap:10px;align-items:center"><span style="flex:1"><b>' + esc(st.name) + '</b> <span class="small muted">' + esc(remindTpl.replace(/\(이름\)/g, U.callName(st.name)).replace(/\(과제명\)/g, a.title)) + '</span></span><button class="btn small" data-one="' + i + '">보내기</button></div>';
      }).join("");
      U.$$("[data-one]").forEach(function (bt) { bt.onclick = function () { var st = late[+bt.getAttribute("data-one")]; U.share(remindTpl.replace(/\(이름\)/g, U.callName(st.name)).replace(/\(과제명\)/g, a.title), link); }; });
    }
    fillRemind();
    if ($("#tpl")) $("#tpl").oninput = function () { remindTpl = this.value; try { localStorage.setItem("khs-remind", remindTpl); } catch (e) { /* 무시 */ } fillRemind(); };
    $("#weekly").textContent = weeklySummary();
    $("#copyW").onclick = function () { U.copy($("#weekly").textContent).then(function (ok) { U.toast(ok ? "복사했어요" : "복사하지 못했어요"); }); };
    U.$$("[data-grade]").forEach(function (b) { b.onclick = function () { openGrade(a, b.getAttribute("data-grade")); }; });
  }
  // 약술형: 부분 정답·서술형 답안을 보고 선생님 점수를 더한다
  function openYGrade(a, s, st, box) {
    var last = s.attempts[s.attempts.length - 1], base = 0, rows = "";
    a.yitems.forEach(function (it) {
      it.blanks.forEach(function (b, k) {
        var ans = (last.answers[base + k] || "").trim(), key = it.n + "-" + b.label;
        var pw = last.partials.filter(function (p) { return p.indexOf(key) === 0; })[0];
        if (b.essay || pw) rows += '<tr><td>' + it.n + '번 ' + esc(b.label) + '</td><td style="white-space:normal">' + esc(ans || "(빈칸)") + '</td><td style="white-space:normal" class="small muted">' + (b.essay ? "서술형 " + b.pts + "점 · " + b.essay.limit + "자 이내" : "부분 정답 " + esc(pw.slice(key.length)) + " · 정답: " + esc((b.accept || []).join(", "))) + '</td></tr>';
      });
      base += it.blanks.length;
    });
    box.innerHTML = '<div class="card" style="margin-top:16px"><h3 style="font-size:1.1rem">' + esc(st.name) + ' · ' + esc(a.title) + '</h3><p class="small muted" style="margin:4px 0 10px">자동 채점 ' + last.pts + ' / ' + U.yAutoMax(a) + '점 · 채점 ' + s.attempts.length + '번</p>' +
      (rows ? '<div class="tw"><table><thead><tr><th>칸</th><th>학생 답</th><th>확인할 것</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="small">부분 정답이나 서술형 칸이 없어요.</p>') +
      '<div class="grid2"><div class="field"><label for="gs">최종 점수 (' + (a.ymax || 100) + '점 만점)</label><span class="hint">자동 점수에 부분 정답·서술형 점수를 더해 넣으세요</span><input type="number" id="gs" step="0.5" min="0" max="' + (a.ymax || 100) + '" value="' + last.pts + '"></div></div>' +
      '<div class="field"><label for="gc">코멘트</label><textarea id="gc"></textarea></div><button class="btn primary" id="gsave">저장</button></div>';
    box.scrollIntoView({ behavior: "smooth" });
    $("#gsave").onclick = function () {
      s.feedback = { score: $("#gs").value, comment: $("#gc").value, at: new Date().toISOString() };
      S.saveSubmission(s).then(function () { U.toast("저장했어요"); return loadAll(); }).then(renderStatus);
    };
  }
  function weeklySummary() {
    var now = new Date(), from = new Date(now - 7 * 86400000);
    var recent = assignments.filter(function (x) { var d = new Date(x.due); return d <= now && d >= from; }).sort(function (x, y) { return new Date(x.due) - new Date(y.due); });
    if (!recent.length) return "최근 7일 안에 마감된 과제가 없어요.";
    var out = ["[김현석 국어] 이번 주 과제 제출 현황 (" + U.fmtDate(now.toISOString()) + ")"];
    classes.forEach(function (c) {
      var lines = [];
      recent.forEach(function (x) {
        if (x.classIds.indexOf(c.id) < 0) return;
        var tg = targets(x).filter(function (st) { return firstClassOf(x, st) === c.id; });
        var miss = tg.filter(function (st) { return U.subState(x, sub(x.id, st.uid)) !== "done"; }).map(function (st) { return st.name; });
        lines.push("· " + x.title + " " + (tg.length - miss.length) + "/" + tg.length + (miss.length ? " — 미제출: " + miss.join(", ") : " — 모두 제출"));
      });
      if (lines.length) out.push("\n■ " + c.name + "\n" + lines.join("\n"));
    });
    return out.join("\n");
  }
  function openGrade(a, uid) {
    var s = sub(a.id, uid), st = null;
    students.forEach(function (x) { if (x.uid === uid) st = x; });
    var box = $("#gradebox");
    if (a.type === "yaksul") return openYGrade(a, s, st, box);
    if (a.type === "omr") { // 셀프해설지 읽고 코멘트
      box.innerHTML = '<div class="card" style="margin-top:16px"><h3 style="font-size:1.1rem">' + esc(st.name) + ' · 셀프해설지</h3><pre class="msg" style="margin-top:8px;max-height:60vh;overflow:auto">' + esc(s.self && s.self.pa ? U.selfReport(a, s, st.name) : (s.self ? s.self.summary : "")) + '</pre>' +
        '<div class="field"><label for="gc">코멘트 (학생 화면에 보여요)</label><textarea id="gc">' + esc(s.feedback ? s.feedback.comment : "") + '</textarea></div><button class="btn primary" id="gsave">저장</button> <button class="btn" id="gcopy">복사</button></div>';
      box.scrollIntoView({ behavior: "smooth" });
      $("#gcopy").onclick = function () { U.copy(box.querySelector("pre").textContent).then(function (ok) { U.toast(ok ? "복사했어요" : "복사하지 못했어요"); }); };
      $("#gsave").onclick = function () { s.feedback = { score: s.feedback ? s.feedback.score : "", comment: $("#gc").value, at: new Date().toISOString() }; S.saveSubmission(s).then(function () { U.toast("저장했어요"); return loadAll(); }).then(renderStatus); };
      return;
    }
    if (a.type === "essay") return KHS.essay.openGrade(box, a, s, { name: st.name, save: function (x) { return S.saveSubmission(x); }, after: function () { return loadAll().then(renderStatus); } });
    box.innerHTML = '<div class="card" style="margin-top:16px"><h3 style="font-size:1.1rem">' + esc(st.name) + ' · ' + esc(a.title) + '</h3>' +
      '<p style="white-space:pre-wrap;margin-top:8px">' + esc(s.essay.text) + '</p>' +
      '<div class="grid2"><div class="field"><label for="gs">점수 (100점)</label><input type="number" id="gs" min="0" max="100"></div></div>' +
      '<div class="field"><label for="gc">첨삭 코멘트</label><textarea id="gc"></textarea></div><button class="btn primary" id="gsave">첨삭 저장</button></div>';
    box.scrollIntoView({ behavior: "smooth" });
    $("#gsave").onclick = function () {
      s.feedback = { score: $("#gs").value, comment: $("#gc").value, at: new Date().toISOString() };
      S.saveSubmission(s).then(function () { U.toast("저장했어요"); return loadAll(); }).then(renderStatus);
    };
  }

  /* ---------- 과제 ---------- */
  function renderAssign() {
    if (editId !== null) return renderForm();
    var rows = assignments.map(function (a) {
      var tg = targets(a), done = tg.filter(function (st) { return U.subState(a, sub(a.id, st.uid)) === "done"; }).length;
      return '<tr><td><span class="tag">' + U.typeLabel[a.type] + '</span>' + esc(a.title) + (a.openAt && new Date(a.openAt) > new Date() ? ' <span class="pill progress">' + U.fmtDate(a.openAt, true) + ' 열림</span>' : '') + '</td><td>' + esc(a.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td><td>' + U.fmtDate(a.due, true) + '</td><td class="num">' + done + '/' + tg.length + '</td>' +
        '<td style="white-space:nowrap">' + (a.type === "omr" || a.type === "yaksul" ? '<button class="btn small" data-qr="' + a.id + '">QR</button> ' : '') + '<button class="btn small" data-ashare="' + a.id + '">카톡</button> <button class="btn small" data-edit="' + a.id + '">수정</button></td></tr>';
    }).join("");
    if (bankView === "omr") return renderBankOmr();
    frame('<p style="margin-bottom:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="new">새 과제 만들기</button></p>' +
      '<div class="card" style="margin-bottom:16px"><b>OMR 파일로 과제 내기</b> <span class="small muted">제작기가 만든 OMR·셀프해설지 파일을 GitHub에 올린 뒤, 파일 이름을 넣으세요. 문제지 QR이 바로 이 과제로 연결돼요.</span>' +
      '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input type="text" id="omrfile" placeholder="예: omr-2027-01-05-mini1.html 또는 self-simul24.html" style="flex:1;min-width:220px"><button class="btn primary" id="omrload">불러오기</button></div></div>' +
      '<div class="tw"><table><thead><tr><th>과제</th><th>반</th><th>마감</th><th>완료</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">과제가 없어요</td></tr>') + '</tbody></table></div>');
    $("#new").onclick = function () { editId = ""; render(); };
    if ($("#bankO")) $("#bankO").onclick = function () { bankView = "omr"; render(); };
    $("#omrload").onclick = function () {
      var v = $("#omrfile").value.trim(); if (!v) return U.toast("파일 이름을 넣어 주세요");
      if (!/\.html?$/.test(v.split("?")[0])) v += ".html";
      var url = /^https?:/.test(v) ? v : U.siteBase + v.replace(/^\/+/, "");
      var rel = url.indexOf(U.siteBase) === 0 ? "../" + url.slice(U.siteBase.length) : url; // 같은 사이트라 바로 읽힌다
      var btn = this; btn.disabled = true; btn.textContent = "읽는 중…";
      fetch(rel + (rel.indexOf("?") < 0 ? "?v=" : "&v=") + Date.now()).then(function (r) { if (!r.ok) throw new Error("파일을 찾지 못했어요 (" + r.status + "). GitHub에 올라갔는지 확인해 주세요"); return r.text(); })
        .then(function (html) { offerPreset(U.parseOmrHtml(html, url)); })
        .catch(function (e) { btn.disabled = false; btn.textContent = "불러오기"; U.toast(e.message); });
    };
    U.$$("[data-edit]").forEach(function (b) { b.onclick = function () { editId = b.getAttribute("data-edit"); render(); }; });
    U.$$("[data-ashare]").forEach(function (b) { b.onclick = function () { var a = asg(b.getAttribute("data-ashare")); U.share(shareText(a), U.appUrl("a=" + a.id)); }; });
    U.$$("[data-qr]").forEach(function (b) { b.onclick = function () { showQr(asg(b.getAttribute("data-qr"))); }; });
  }
  /* 문제지 표지에 넣을 OMR QR: 찍으면 로그인 후 바로 이 과제 답안 입력 화면 */
  function loadQrLib() {
    if (window.qrcode) return Promise.resolve();
    return new Promise(function (ok, no) { var sc = document.createElement("script"); sc.src = "js/qrcode.js?v=20261214e"; sc.onload = ok; sc.onerror = function () { no(new Error("QR 도구를 불러오지 못했어요")); }; document.head.appendChild(sc); });
  }
  function showQr(a) {
    var url = U.appUrl("a=" + a.id);
    loadQrLib().then(function () {
      var q = window.qrcode(0, "M"); q.addData(url); q.make();
      var n = q.getModuleCount(), cell = 10, pad = 4, size = (n + pad * 2) * cell;
      var cv = document.createElement("canvas"); cv.width = size; cv.height = size + 70;
      var g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = "#000";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + pad) * cell, (r + pad) * cell, cell, cell);
      g.font = "bold 26px sans-serif"; g.textAlign = "center"; g.fillText(a.title.slice(0, 22), size / 2, size + 22); g.font = "20px sans-serif"; g.fillText("찍어서 답 입력 · 자동 채점", size / 2, size + 54);
      var img = cv.toDataURL("image/png");
      var ov = document.createElement("div"); ov.className = "qr-ov";
      ov.innerHTML = '<div class="card"><h3 style="font-size:1.1rem">' + esc(a.title) + ' · OMR QR</h3><p class="small muted" style="margin:4px 0 12px">문제지 표지에 넣으세요. 학생이 카메라로 찍으면 로그인한 뒤 바로 이 과제의 답안 입력 화면이 열려요.</p>' +
        '<img src="' + img + '" alt="OMR QR" style="width:260px;max-width:100%;display:block;margin:0 auto"><p class="small" style="word-break:break-all;margin-top:10px">' + esc(url) + '</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><a class="btn primary" download="QR_' + esc(a.title.replace(/[^\w가-힣 -]/g, "")) + '.png" href="' + img + '">그림 파일로 받기</a><button class="btn" id="qrcopy">주소 복사</button><button class="btn" id="qrx">닫기</button></div></div>';
      document.body.appendChild(ov);
      ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
      ov.querySelector("#qrx").onclick = function () { ov.remove(); };
      ov.querySelector("#qrcopy").onclick = function () { U.copy(url).then(function (ok) { U.toast(ok ? "복사했어요" : "복사하지 못했어요"); }); };
    }, function (e) { U.toast(e.message); });
  }
  function shareText(a) {
    var note = (a.note || "").split("\n")[0];
    return "[김현석 국어] " + (a.week ? a.week + " · " : "") + a.title + "\n마감 " + U.fmtDate(a.due, true) + (note ? "\n" + note : "") + "\n바로 풀기 👇";
  }
  function toLocalInput(iso, dflt) { // 비어 있으면 빈칸. dflt일 때만 이번 금요일 밤 11시를 채운다(새 과제 마감)
    if (!iso && !dflt) return "";
    var d = iso ? new Date(iso) : (function () { var x = new Date(); x.setDate(x.getDate() + (5 - x.getDay() + 7) % 7); x.setHours(23, 0, 0, 0); return x; })();
    function p(n) { return ("0" + n).slice(-2); }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function areasText(items) { // [{n,area}] -> "독서:1-5, 문학:6-10"
    var out = [], start = null, cur = null;
    items.forEach(function (it, i) {
      if (it.area !== cur) { if (cur !== null) out.push(cur + ":" + start + "-" + items[i - 1].n); cur = it.area; start = it.n; }
    });
    if (cur) out.push(cur + ":" + start + "-" + items[items.length - 1].n);
    return out.join(", ");
  }
  function renderForm() {
    var a = editId ? asg(editId) : (preset || { title: "", type: "omr", classIds: [], week: "", due: null, items: [], maxAttempts: 3, cooldownMin: 10, selfRequired: false, files: [], videoUrl: "", note: "", minChars: 0 });
    preset = null;
    var h = '<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.3rem">' + (editId ? "과제 수정" : "새 과제") + '</h2>' +
      '<div class="field"><label for="f-title">제목 <span class="req">*</span></label><input type="text" id="f-title" value="' + esc(a.title) + '" placeholder="예: 1월 2주차 주간과제"></div>' +
      '<div class="grid2"><div class="field"><label for="f-type">종류</label><select id="f-type">' +
      (a.type === "yaksul" || a.yitems ? ["yaksul"] : a.type === "drill" ? ["drill"] : ["omr", "video", "essay", "material"]).map(function (t) { return '<option value="' + t + '"' + (a.type === t ? " selected" : "") + '>' + U.typeLabel[t] + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="f-week">주차</label><input type="text" id="f-week" value="' + esc(a.week || "") + '" placeholder="예: 1월 2주차"></div></div>' +
      '<div class="field"><label>반 <span class="req">*</span></label><div class="checks">' + classes.map(function (c) {
        return '<label><input type="checkbox" class="f-cls" value="' + c.id + '"' + (a.classIds.indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + '</label>';
      }).join("") + '</div></div>' +
      '<div class="grid2"><div class="field"><label for="f-open">학생에게 열리는 때 (비우면 바로)</label><input type="datetime-local" id="f-open" value="' + toLocalInput(a.openAt) + '"></div>' +
      '<div class="field"><label for="f-due">마감</label><input type="datetime-local" id="f-due" value="' + toLocalInput(a.due, true) + '"></div></div>' +
      '<div id="omr-fields"><div class="field"><label for="f-key">정답 <span class="req">*</span></label><span class="hint">번호 순서대로 1~5를 띄어 쓰거나 붙여 쓰세요. 예: 3142523145</span>' +
      '<input type="text" id="f-key" value="' + esc((a.items || []).map(function (i) { return i.answer; }).join("")) + '"></div>' +
      '<div class="field"><label for="f-area">영역 구분</label><span class="hint">예: 독서:1-17, 문학:18-34 (비우면 구분 없음)</span><input type="text" id="f-area" value="' + esc((a.items && a.items.length) ? areasText(a.items) : "") + '"></div>' +
      '<div class="grid2"><div class="field"><label for="f-max">최대 채점 횟수</label><input type="number" id="f-max" min="1" max="10" value="' + (a.maxAttempts || 3) + '"></div>' +
      '<div class="field"><label for="f-cool">채점 사이 대기(분)</label><input type="number" id="f-cool" min="0" max="120" value="' + (a.cooldownMin == null ? 10 : a.cooldownMin) + '"></div></div>' +
      '<div class="grid2"><div class="field"><label for="f-time">제한 시간(분)</label><span class="hint">미니모의고사처럼 시간을 재려면. 비우면 타이머 없음</span><input type="number" id="f-time" min="0" max="200" value="' + (a.timeLimit || "") + '"></div>' +
      '<div class="field"><label for="f-optstart">선택과목 시작 번호</label><span class="hint">화작·언매가 있으면 (보통 35)</span><input type="number" id="f-optstart" min="0" value="' + (a.opt ? a.opt.start : "") + '"></div></div>' +
      '<div class="grid2"><div class="field"><label for="f-opt1">화법과 작문 정답</label><input type="text" id="f-opt1" value="' + esc(a.opt && a.opt.sets["화법과 작문"] ? a.opt.sets["화법과 작문"].join("") : "") + '"></div>' +
      '<div class="field"><label for="f-opt2">언어와 매체 정답</label><input type="text" id="f-opt2" value="' + esc(a.opt && a.opt.sets["언어와 매체"] ? a.opt.sets["언어와 매체"].join("") : "") + '"></div></div>' +
      '<div class="field"><label for="f-read">지정 지문</label><span class="hint">꼭 풀어야 할 지문. 한 줄에 하나: 문항 범위 | 지문 이름 (예: 1~6 | 독서 인문 AI 책임 귀속)</span><textarea id="f-read">' + esc((a.readings || []).map(function (r) { return r.qRange + " | " + r.title; }).join("\n")) + '</textarea></div>' +
      '<div class="checks"><label><input type="checkbox" id="f-self"' + (a.selfRequired ? " checked" : "") + '> 셀프해설지를 써야 제출 완료</label></div>' +
      '<div class="field"><label for="f-sol">해설 강의</label><span class="hint">채점이 끝나면 틀렸던 문항 옆에 해설 장면 바로가기가 생겨요</span><select id="f-sol"><option value="">없음</option>' +
      lectures.map(function (l) { return '<option value="' + l.id + '"' + (a.sol && a.sol.lid === l.id ? " selected" : "") + '>' + esc(l.series + " · " + l.title) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="f-soltimes">문항별 해설 시각</label><span class="hint">한 줄에 하나: 문항번호 시각 (예: 14 23:10)</span><textarea id="f-soltimes" placeholder="1 02:15&#10;14 23:10">' +
      esc(a.sol && a.sol.times ? Object.keys(a.sol.times).sort(function (x, y) { return x - y; }).map(function (n) { return n + " " + KHS.player.fmtTime(a.sol.times[n]); }).join("\n") : "") + '</textarea></div></div>' +
      '<div id="yaksul-fields">' + (a.yitems ? '<div class="card guide small">약술형 <b>' + a.yitems.length + '문항</b> · 칸 <b>' + U.ySlots(a.yitems) + '개</b> · 자동 채점 <b>' + U.yAutoMax(a) + '점</b>' + (a.essayPts ? ' + 서술형 <b>' + a.essayPts + '점</b>(선생님 채점)' : '') + '<br>정답과 채점 규칙은 OMR 파일에서 그대로 가져왔어요.</div>' : '') +
      '<div class="grid2"><div class="field"><label for="y-max">최대 채점 횟수</label><input type="number" id="y-max" min="1" max="10" value="' + (a.maxAttempts || 3) + '"></div>' +
      '<div class="field"><label for="y-cool">채점 사이 대기(분)</label><input type="number" id="y-cool" min="0" max="120" value="' + (a.cooldownMin == null ? 5 : a.cooldownMin) + '"></div></div></div>' +
      '<div id="essay-fields">' + KHS.essay.formHtml(a) + '</div>' +
      '<div class="field"><label for="f-video">영상 링크 (유튜브)</label><span class="hint">유튜브에 \'일부 공개\'로 올린 영상 주소를 붙여 넣으세요.</span><input type="url" id="f-video" value="' + esc(a.videoUrl || "") + '"></div>' +
      '<div class="field"><label for="f-files">자료 링크</label><span class="hint">한 줄에 하나: 이름 | 주소. 채점이 끝난 뒤에만 보여 줄 자료(해설지)는 끝에 | 완료후</span>' +
      '<textarea id="f-files" placeholder="문제지 PDF | https://...&#10;해설지 PDF | https://... | 완료후">' + esc((a.files || []).map(function (f) { return f.name + " | " + f.url + (f.afterDone ? " | 완료후" : ""); }).join("\n")) + '</textarea></div>' +
      '<div class="field"><label for="f-note">학생에게 보일 안내</label><textarea id="f-note">' + esc(a.note || "") + '</textarea></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primary" id="f-save">저장</button><button class="btn" id="f-cancel">취소</button>' +
      (editId ? '<span class="sp" style="flex:1"></span><button class="btn danger" id="f-del">삭제</button>' : "") + '</div></div>';
    frame(h);
    function sync() { var t = $("#f-type").value; $("#omr-fields").hidden = t !== "omr"; $("#essay-fields").hidden = t !== "essay"; $("#yaksul-fields").hidden = t !== "yaksul"; }
    $("#f-type").onchange = sync; sync(); KHS.essay.bindForm(document);
    $("#f-cancel").onclick = function () { editId = null; render(); };
    if ($("#f-del")) $("#f-del").onclick = function () {
      var b = $("#f-del");
      if (!b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "한 번 더 누르면 삭제"; U.toast("학생 제출 기록은 남아요"); return; }
      S.deleteAssignment(editId).then(function () { editId = null; return loadAll(); }).then(render);
    };
    $("#f-save").onclick = function () {
      var t = $("#f-type").value, title = $("#f-title").value.trim();
      var cids = U.$$(".f-cls").filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
      if (!title) return U.toast("제목을 써 주세요");
      if (!cids.length) return U.toast("반을 하나 이상 고르세요");
      var na = { id: a.id, title: title, type: t, classIds: cids, week: $("#f-week").value.trim(), due: new Date($("#f-due").value).toISOString(), openAt: $("#f-open").value ? new Date($("#f-open").value).toISOString() : null,
        videoUrl: $("#f-video").value.trim(), note: $("#f-note").value.trim(), items: [], files: [] };
      $("#f-files").value.split("\n").forEach(function (line) {
        var p = line.split("|").map(function (x) { return x.trim(); });
        if (p[0] && p[1]) na.files.push({ name: p[0], url: p[1], afterDone: p[2] === "완료후" });
      });
      if (t === "omr") {
        var key = $("#f-key").value.replace(/[^1-5]/g, "");
        if (!key.length) return U.toast("정답을 입력하세요 (1~5)");
        var areaMap = {};
        $("#f-area").value.split(",").forEach(function (seg) {
          var m = seg.match(/^\s*([^:]+):\s*(\d+)\s*-\s*(\d+)\s*$/);
          if (m) for (var n = +m[2]; n <= +m[3]; n++) areaMap[n] = m[1].trim();
        });
        for (var i = 0; i < key.length; i++) {
          var it0 = { n: i + 1, answer: +key.charAt(i), area: areaMap[i + 1] || "" };
          if (a.items && a.items.length === key.length) for (var ik in a.items[i]) if (!(ik in it0)) it0[ik] = a.items[i][ik]; // 시험지 번호(ln)·풀이법 태그·비틀기 이름은 그대로
          na.items.push(it0);
        }
        if (a.src) na.src = a.src;
        if (a.selfPlan) na.selfPlan = a.selfPlan;
        na.maxAttempts = +$("#f-max").value || 3; na.cooldownMin = +$("#f-cool").value || 0; na.selfRequired = $("#f-self").checked;
        na.timeLimit = +$("#f-time").value || 0;
        na.readings = $("#f-read").value.split("\n").map(function (line) { var p = line.split("|"); return p.length > 1 ? { qRange: p[0].trim(), title: p.slice(1).join("|").trim() } : (line.trim() ? { qRange: "", title: line.trim() } : null); }).filter(Boolean);
        var o1 = $("#f-opt1").value.replace(/[^1-5]/g, ""), o2 = $("#f-opt2").value.replace(/[^1-5]/g, "");
        if (o1 || o2) {
          if (o1.length !== o2.length) return U.toast("화작과 언매 정답 개수가 달라요 (" + o1.length + " / " + o2.length + ")");
          na.opt = { start: +$("#f-optstart").value || key.length + 1, sets: { "화법과 작문": o1.split("").map(Number), "언어와 매체": o2.split("").map(Number) } };
        } else na.opt = null;
        var solLid = $("#f-sol").value, times = {}, solBad = "";
        $("#f-soltimes").value.split("\n").forEach(function (line) {
          line = line.trim(); if (!line) return;
          var m = line.match(/^(\d+)\s*(?:번)?\s*[:|=]?\s*((?:\d{1,2}:)?\d{1,2}:\d{2}|\d+)$/);
          if (!m) { solBad = solBad || line; return; }
          times[m[1]] = KHS.player.parseTime(m[2]);
        });
        if (solBad) return U.toast("해설 시각 줄을 확인해 주세요: " + solBad);
        if (Object.keys(times).length && !solLid) return U.toast("해설 강의를 골라 주세요");
        na.sol = solLid ? { lid: solLid, times: times } : null;
      }
      if (t === "essay") {
        var ef = KHS.essay.readForm(document);
        if (typeof ef === "string") return U.toast(ef);
        for (var ek in ef) if (ef.hasOwnProperty(ek)) na[ek] = ef[ek];
      }
      if (t === "yaksul") {
        if (!a.yitems) return U.toast("약술형은 'OMR 파일로 과제 내기'로 불러와 주세요");
        na.yitems = a.yitems; na.ymax = a.ymax || 100; na.essayPts = a.essayPts || 0; na.essayDesc = a.essayDesc || "";
        na.maxAttempts = +$("#y-max").value || 3; na.cooldownMin = +$("#y-cool").value || 0;
        if (a.src) na.src = a.src;
      }
      if (editId && t === a.type) for (var ok in a) if (!(ok in na)) na[ok] = a[ok]; // 이 화면에 칸이 없는 값(focus·쪽지 문항 등)은 그대로 둔다
      if (!na.id && a.fixedId) na.id = a.fixedId;
      if (!na.id) delete na.id;
      S.saveAssignment(na).then(function (saved) { U.toast("저장했어요" + (t === "omr" ? " · " + na.items.length + "문항" : "")); editId = null; selAid = saved.id; return loadAll(); }).then(render);
    };
  }


  /* ---------- 강의·자료 ---------- */
  function classBoxes(sel) {
    return '<div class="checks">' + classes.map(function (c) { return '<label><input type="checkbox" class="l-cls" value="' + c.id + '"' + ((sel || []).indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + '</label>'; }).join("") + '</div>';
  }
  function lecTargets(item) { return students.filter(function (s) { if (s.status !== "active") return false; for (var i = 0; i < item.classIds.length; i++) if (s.classIds.indexOf(item.classIds[i]) >= 0) return true; return false; }); }
  function viewStat(kind, item) {
    var tg = lecTargets(item);
    var vs = views.filter(function (v) { return v.kind === kind && v.ref === item.id; });
    var n = kind === "lec" ? vs.filter(function (v) { return v.done; }).length : vs.length;
    if (kind !== "lec") return n + "/" + tg.length;
    var sum = 0; tg.forEach(function (st) { vs.forEach(function (v) { if (v.uid === st.uid) sum += v.pct || (v.done ? 100 : 0); }); });
    return n + "/" + tg.length + (tg.length ? ' <span class="small muted">평균 ' + Math.round(sum / tg.length) + '%</span>' : "");
  }
  // 강의 하나의 학생별 학습 기록: 시청 · 영상 속 문제 · 확인 문제 · 복습 · 건너뛰기 · 이탈 · 막힌 곳
  function lecRows(l) {
    var vs = views.filter(function (v) { return v.kind === "lec" && v.ref === l.id; });
    return lecTargets(l).map(function (st) {
      var v = null; vs.forEach(function (x) { if (x.uid === st.uid) v = x; });
      return { st: st, v: v };
    });
  }
  function lecConcepts(l, rows) {
    var c = {};
    function add(name, ok) { if (!name) return; c[name] = c[name] || { n: 0, ok: 0 }; c[name].n++; if (ok) c[name].ok++; }
    rows.forEach(function (r) {
      var v = r.v; if (!v) return;
      (l.checks || []).forEach(function (k) { var x = v.checks && v.checks[k.n]; if (x) add(k.concept, x.ok); });
      (l.quiz || []).forEach(function (k) { if (v.quiz && v.quiz.picks[k.id] != null) add(k.concept, v.quiz.picks[k.id] === k.answer); });
      if (l.pre && v.pre) l.pre.items.forEach(function (it) { if (v.pre.picks[it.n] != null) add(it.concept, v.pre.picks[it.n] === it.answer); });
    });
    return Object.keys(c).map(function (k) { return { name: k, n: c[k].n, rate: Math.round(c[k].ok / c[k].n * 100) }; }).sort(function (x, y) { return x.rate - y.rate; });
  }
  function lecDetail(l) {
    var rows = lecRows(l), rich = !!(l.checks || l.quiz || l.videoFile || l.pre || l.write);
    if (!rich) return '<tr class="detail-row"><td colspan="5"><div class="vrow">' + rows.map(function (r) {
      var v = r.v, p = v ? (v.pct != null ? v.pct : v.done ? 100 : 0) : 0;
      return '<span class="chip' + (p >= 90 ? '" aria-pressed="true' : '') + '">' + esc(r.st.name) + ' ' + p + '%' + (v && v.notes && v.notes.length ? ' · 메모 ' + v.notes.length : '') + '</span>';
    }).join("") + '</div><p class="small muted" style="margin-top:6px">시청률은 영상에서 실제로 재생된 구간 기준이에요. 90%를 넘으면 자동으로 \'다 봄\'이 돼요.</p></td></tr>';
    var nk = (l.checks || []).length, nq = (l.quiz || []).length, P = KHS.player;
    var h = '<tr class="detail-row"><td colspan="5">';
    // 자동 점검 요약: 선생님은 '직접 볼 학생'만 보면 된다
    var cnt = { "상": 0, "중": 0, "하": 0 }, fixing = 0, mine = [], ing = 0;
    rows.forEach(function (r) {
      r.gr = r.v ? KHS.lecGrade.grade(l, r.v) : null;
      if (!r.gr) { if (r.v) ing++; return; }
      cnt[r.gr.g]++; if (r.gr.needFix && !r.gr.fixDone) fixing++;
      var e = KHS.lecGrade.escalate([{ v: r.v, l: l, short: "", gr: r.gr }]);
      if (e.length) mine.push('<b>' + esc(r.st.name) + '</b> ' + esc(e.join(" · ").trim()));
    });
    h += '<div class="autobox"><b>자동 점검</b> <span class="small muted">영상 속 문제는 힌트·되감기로, 낮은 등급은 보충 학습으로 사이트가 먼저 처리해요</span>' +
      '<div class="vrow" style="margin-top:6px"><span class="chip">상 ' + cnt["상"] + '명</span><span class="chip">중 ' + cnt["중"] + '명</span><span class="chip">하 ' + cnt["하"] + '명</span><span class="chip">보충 하는 중 ' + fixing + '명</span><span class="chip">아직 진행 중 ' + ing + '명</span></div>' +
      '<p class="small" style="margin-top:6px">' + (mine.length ? '<b style="color:#b3261e">선생님이 직접 볼 학생 ' + mine.length + '명</b> · ' + mine.join(" / ") : '선생님이 직접 볼 학생은 없어요.') + '</p></div>';
    // 개념별 정답률
    var cs = lecConcepts(l, rows);
    if (cs.length) h += '<p class="small" style="margin-bottom:6px"><b>개념별 정답률</b> <span class="muted">영상 속 문제 + 확인 문제</span></p><div class="cbars">' + cs.map(function (c) {
      return '<div class="cbar"><span>' + esc(c.name) + '</span><i><b style="width:' + c.rate + '%" class="' + (c.rate < 60 ? "lo" : c.rate < 80 ? "mid" : "") + '"></b></i><em>' + c.rate + '%</em></div>'; }).join("") + '</div>';
    // 문항별 첫 답 정답률
    if (l.pre) h += '<p class="small" style="margin:12px 0 6px"><b>예습 (영상 보기 전 첫 답)</b></p><div class="vrow">' + l.pre.items.map(function (it) {
      var n = 0, ok = 0, pick = {}; rows.forEach(function (r) { var p = r.v && r.v.pre && r.v.pre.picks[it.n]; if (p) { n++; if (p === it.answer) ok++; else pick[p] = (pick[p] || 0) + 1; } });
      var top = Object.keys(pick).sort(function (a, b) { return pick[b] - pick[a]; })[0];
      return '<span class="chip">' + esc(it.n) + '번 ' + (n ? Math.round(ok / n * 100) + '%' : '-') + (top ? ' · 많이 고른 오답 ' + top + '번' : '') + '</span>'; }).join("") + '</div>';
    if (nk) h += '<p class="small" style="margin:12px 0 6px"><b>영상 속 문제</b> <span class="muted">첫 답에 맞힌 비율과, 틀린 뒤 어떻게 해결했는지</span></p><div class="vrow">' + l.checks.map(function (k) {
      var n = 0, ok = 0, pick = {}, so = { first: 0, hint: 0, rewind: 0, shown: 0 };
      rows.forEach(function (r) { var x = r.v && r.v.checks && r.v.checks[k.n], s2 = KHS.lecGrade.solvedOf(x); if (!s2) return; n++; so[s2]++; if (x.ok) ok++; else { var a0 = x.tries && x.tries[0] ? x.tries[0].a : x.pick; if (a0 && k.type !== "blank") pick[a0] = (pick[a0] || 0) + 1; } });
      var top = Object.keys(pick).sort(function (a, b) { return pick[b] - pick[a]; })[0];
      return '<span class="chip" title="' + esc(k.stem) + '">' + k.n + ' ' + esc(k.type === "blank" ? k.answer : (k.concept || "")) + ' · 바로 ' + (n ? Math.round(ok / n * 100) + '%' : '-') + (n ? ' (힌트 뒤 ' + so.hint + ' · 다시 보고 ' + so.rewind + ' · 못 풂 ' + so.shown + ')' : '') + (top ? ' · 많이 고른 오답 ' + top + '번' : '') + '</span>'; }).join("") + '</div>';
    // 막힌 곳: '이해 안 돼요' 표시를 1분 단위로
    var stuck = {}; rows.forEach(function (r) { (r.v && r.v.stuck || []).forEach(function (x) { var m = Math.floor(x.t / 60) * 60; stuck[m] = (stuck[m] || 0) + 1; }); });
    var sk = Object.keys(stuck).sort(function (a, b) { return stuck[b] - stuck[a]; });
    h += '<p class="small" style="margin:12px 0 6px"><b>이해 안 돼요 표시</b></p>' + (sk.length ? '<div class="vrow">' + sk.slice(0, 6).map(function (m) { return '<span class="chip">' + P.fmtTime(+m) + '~ · ' + stuck[m] + '명</span>'; }).join("") + '</div>' : '<p class="small muted">아직 없어요</p>');
    // 학생별 표
    h += '<div class="tw" style="margin-top:12px"><table><thead><tr><th>학생</th><th>점검</th><th>예습</th><th>시청</th><th>영상 속</th><th>확인 문제</th><th>복습</th><th>건너뛰기 시도</th><th>화면 이탈</th><th>배속</th><th>막힘</th></tr></thead><tbody>' + rows.map(function (r) {
      var v = r.v;
      if (!v) return '<tr><td>' + esc(r.st.name) + '</td><td colspan="10" class="muted">안 봄</td></tr>';
      var ck = Object.keys(v.checks || {}).filter(function (n) { return KHS.lecGrade.solvedOf(v.checks[n]); }), ckok = ck.filter(function (n) { return v.checks[n].ok; }).length;
      var warn = function (b) { return b ? ' style="color:#b3261e;font-weight:700"' : ''; };
      var gr = r.gr, gcell = !gr ? '<span class="muted">진행 중</span>' : '<b' + warn(gr.g === "하") + '>' + gr.g + '</b> <span class="small muted">' + gr.score + '</span>' + (gr.needFix ? '<br><span class="small' + (gr.late ? '" style="color:#b3261e' : ' muted') + '">' + (gr.fixDone ? '보충 끝' + (v.fix.wrong ? ' · ' + v.fix.wrong + '개 틀림' : '') : gr.late ? '보충 안 함' : '보충 중') + '</span>' : '');
      return '<tr><td>' + esc(r.st.name) + (gr && gr.why.length ? '<br><span class="small muted" style="white-space:normal">' + esc(gr.why.slice(0, 2).join(" · ")) + '</span>' : '') + '</td><td class="num">' + gcell + '</td><td class="num">' + (l.pre ? (v.pre ? v.pre.score + '/' + l.pre.items.length : '<span class="muted">안 함</span>') : '-') + '</td><td class="num">' + (v.pct || 0) + '%' + (v.done ? ' ✓' : '') + (v.secs || v.act ? '<br><span class="small muted" title="켜 둔 시간 / 영상 재생 시간">' + (v.act ? '켜 둠 ' + Math.round(v.act / 60) + '분 · ' : '') + '재생 ' + Math.round((v.secs || 0) / 60) + '분</span>' : '') + '</td>' +
        '<td class="num"' + warn(ck.length >= 3 && ckok / ck.length < 0.5) + '>' + (nk ? ckok + '/' + ck.length + (ck.length < nk ? ' <span class="muted">(' + nk + '개 중)</span>' : '') : '-') + '</td>' +
        '<td class="num"' + warn(v.quiz && v.quiz.score / nq < 0.6) + '>' + (v.quiz ? v.quiz.score + '/' + nq : v.done && nq ? '<span class="muted">안 풂</span>' : '-') + '</td>' +
        '<td class="num">' + (v.review ? v.review.score + '/' + v.quiz.wrong.length : v.quiz && v.quiz.wrong.length ? '<span class="muted">예정</span>' : '-') + '</td>' +
        '<td class="num"' + warn((v.blocked || 0) >= 5) + '>' + (v.blocked || 0) + '</td><td class="num"' + warn((v.away || 0) >= 5) + '>' + (v.away || 0) + '</td>' +
        '<td class="num">' + (v.rmax && v.rmax > 1 ? v.rmax + '배' : '1배') + '</td><td class="num">' + ((v.stuck || []).length || 0) + '</td></tr>';
    }).join("") + '</tbody></table></div><p class="small muted" style="margin-top:6px">건너뛰기 시도: 처음 볼 때 안 본 곳으로 넘기려 한 횟수 · 화면 이탈: 재생 중 다른 앱·탭으로 가서 멈춘 횟수</p>';
    if (l.write) {
      var ws = rows.filter(function (r) { return r.v && r.v.write; });
      var wauto = ws.filter(function (r) { var wc = r.v.write.auto || KHS.lecGrade.writeCheck(l.write, r.v.write.text); return wc.all; }).length;
      h += '<details class="wdet"><summary class="small" style="margin:14px 0 6px"><b>한 줄 쓰기</b> <span class="muted">' + esc(l.write.prompt) + ' · ' + ws.length + '명 제출 · 자동 점검 통과 ' + wauto + '명 · 한마디는 하고 싶을 때만</span></summary>' +
        (ws.length ? ws.map(function (r) {
          var w = r.v.write, fb = w.fb || {}, wc = w.auto || KHS.lecGrade.writeCheck(l.write, w.text);
          return '<div class="wrow"><div><b>' + esc(r.st.name) + '</b> <span class="small muted">' + U.fmtDate(w.at) + (w.redo ? ' · 고쳐 씀' : '') + '</span><p>' + esc(w.text) + '</p>' +
            (wc.n ? '<div class="wchk">' + wc.items.map(function (x) { return '<span class="' + (x.ok ? "ok" : "no") + '">' + (x.ok ? "✓ " : "✕ ") + esc(x.label) + '</span>'; }).join("") + '</div>' : '') + '</div>' +
            '<div class="wact"><input type="text" placeholder="한마디 (선택)" value="' + esc(fb.comment || "") + '" data-wc="' + r.v.id + '">' +
            '<button class="btn small' + (fb.ok ? ' primary' : '') + '" data-wok="' + r.v.id + '">✓ 확인</button><button class="btn small" data-wre="' + r.v.id + '">다시 써 보자</button></div></div>';
        }).join("") : '<p class="small muted">아직 없어요</p>') + '<p class="small muted" style="margin-top:4px">모범 답안: ' + esc(l.write.model) + '</p></details>';
    }
    h += '</td></tr>';
    return h;
  }

  /* ---------- 이번 주 한꺼번에 올리기 ----------
     Claude가 만든 주간 묶음 파일(…_주간묶음.json) 하나와 강의 영상 파일들을 고르면
     과제·강의·공지·자료를 한 번에 올린다.
     일주일치 강의는 1일차 0시에 한꺼번에 열리고, 마지막 일차 다음 날 07:00까지 본다.
     강의마다 openDay·openTime·dueDay·dueTime(N일차)을 적으면 그대로 따른다. */
  var wk = null;
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function wkAssigns(b) { return (b.assignments || []).concat(b.assignment ? [b.assignment] : []); }
  function atDay(start, day, hm) { var d = addDays(start, day - 1), p = String(hm || "00:00").split(":"); d.setHours(+p[0] || 0, +p[1] || 0, 0, 0); return d; }
  function ymdLocal(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function liveDay() { return wk.liveDate || (wk.start ? ymdLocal(addDays(new Date(wk.start + "T00:00:00"), (wk.bundle.live.day == null ? 4 : wk.bundle.live.day) - 1)) : ""); } // day 0 = 1일차 전날(수업 먼저, 다음 날 과제)
  /* 반마다 따로 저장: 같은 묶음을 다른 반에 올려도 먼저 올린 반의 날짜·기록을 건드리지 않는다.
     그 반이 이미 쓰는 이름(w1-d1-lit)이면 그대로 덮고, 아니면 뒤에 반을 붙인다(w1-d1-lit-c1618). 과제↔강의 연결도 같은 이름으로 바뀐다. */
  function wkNames(b) { // 묶음 안의 이름표. l 강의, a 과제, n 공지, m 자료
    var p = b.id || "wk", x = { l: [], a: [], n: [], m: [] };
    (b.lectures || []).forEach(function (l, i) { x.l.push(l.id || p + "-" + (i + 1)); });
    wkAssigns(b).forEach(function (a, i) { x.a.push(a.id || p + (i ? "-a" + (i + 1) : "-omr")); });
    (b.notices || []).forEach(function (n, i) { x.n.push(n.id || p + "-n" + (i + 1)); });
    (b.materials || []).forEach(function (m, i) { x.m.push(m.id || p + "-m" + (i + 1)); });
    return x;
  }
  function wkList(k) { return { l: lectures, a: assignments, n: notices, m: materials }[k]; }
  function wkDoc(k, id) { return wkList(k).filter(function (x) { return x.id === id; })[0]; }
  function wkOnly(k, id, cid) { var o = wkDoc(k, id); return !!o && (o.classIds || []).join() === cid; }
  function wkId(b, k, base, cid) {
    if (wkOnly(k, base, cid)) return base;
    if (!wkDoc(k, base + "-" + cid) && !wkDoc(k, base)) { // 이름이 비어 있으면: 이 묶음의 짝(강의나 과제)을 이미 이 반이 쓰는지 본다
      var x = wkNames(b), ls = x.l.concat(wkAssigns(b).map(function (a) { return a.sol && a.sol.lid; })), as = x.a.concat((b.lectures || []).map(function (l) { return l.needAssign && l.needAssign.id; }));
      if (ls.some(function (id) { return id && wkOnly("l", id, cid); }) || as.some(function (id) { return id && wkOnly("a", id, cid); })) return base;
    }
    return base + "-" + cid;
  }
  function wkLec(b, l, start) { // 강의가 열리는 때와 볼 마감
    var last = Math.max.apply(null, b.lectures.map(function (x) { return +x.day || 1; }));
    return { open: atDay(start, l.openDay != null ? l.openDay : 1, l.openTime || "00:00"), due: atDay(start, l.dueDay != null ? l.dueDay : last + 1, l.dueTime || "07:00") };
  }
  function wkShared(b, cids) { // 여러 반이 한 문서를 같이 쓰는 예전 자료: 날짜를 나눌 수 없으니 올리기 전에 알린다
    var x = wkNames(b), out = [];
    ["l", "a", "n", "m"].forEach(function (k) { x[k].forEach(function (id) { var o = wkDoc(k, id); if (o && (o.classIds || []).length > 1 && o.classIds.some(function (c) { return cids.indexOf(c) >= 0; })) out.push(o); }); });
    return out;
  }
  function wkVideo(l, base) { // 다른 반에 올릴 때 이미 올려 둔 영상을 다시 쓴다
    if (/^lectures\//.test(l.videoFile || "")) return l.videoFile;
    var o = lectures.filter(function (x) { return /^lectures\//.test(x.videoFile || "") && (x.id === base || x.base === base || (l.slug && x.slug === l.slug)); }).sort(function (p, q) { return (p.at || "") < (q.at || "") ? 1 : -1; })[0];
    return o ? o.videoFile : "";
  }
  function wkMiss(b) { var x = wkNames(b).l; return b.lectures.filter(function (l, i) { return !wk.files[l.video] && !wkVideo(l, x[i]); }); }
  function wkOld(b, cids) { // 고른 반에 이미 있는 같은 주차 자료 가운데 이번에 덮이지 않는 것
    var W = (wkAssigns(b)[0] || {}).week || (b.live || {}).week || (String(b.week || "").match(/\d+주차/) || [""])[0], x = wkNames(b), out = [];
    if (!W) return out;
    ["a", "l", "n", "m"].forEach(function (k) {
      var mine = []; cids.forEach(function (c) { x[k].forEach(function (id) { mine.push(wkId(b, k, id, c)); }); });
      wkList(k).forEach(function (o) {
        if (mine.indexOf(o.id) >= 0 || !(o.classIds || []).some(function (c) { return cids.indexOf(c) >= 0; })) return;
        if (o.week === W || o.group === W || String(o.title || "").indexOf(W) === 0) out.push({ k: k, o: o });
      });
    });
    return out;
  }
  function renderWeek() {
    var b = wk && wk.bundle, files = (wk && wk.files) || {};
    var h = '<p><button class="btn ghost small" id="wback">← 강의·자료</button></p><h2 class="sec-title">이번 주 한꺼번에 올리기</h2>' +
      '<p class="small muted">Claude가 만든 <b>주간 묶음 파일</b>(…_주간묶음.json)과 강의 영상(mp4)을 고르면 과제·강의·공지·자료가 한 번에 올라가요. 일주일치 강의는 1일차 0시에 한꺼번에 열리고, 볼 마감은 아래 표에 나와요.</p>' +
      '<div class="card" style="padding:16px;margin-top:12px"><div class="field"><label>① 주간 묶음 파일</label><label class="btn small" for="wkf">묶음 파일 고르기</label><input type="file" id="wkf" accept=".json,application/json" hidden> <span class="small muted" id="wkfn">' + (b ? esc(b.week || "") : "") + '</span></div>';
    if (b) {
      var first = wk.start || b.start || "";
      h += '<div class="field"><label for="wks">② 첫날(1일차)</label><span class="hint">1일차 강의와 과제가 열리는 날이에요. 현장 강의를 먼저 하는 반은 수업 다음 날</span><input type="date" id="wks" value="' + esc(first) + '"></div>' +
        '<div class="field"><label>③ 반</label><span class="hint">날짜가 다른 반은 한 반씩 올려요. 먼저 올린 반의 날짜와 기록은 그대로예요</span>' + lecClassBoxes(wk.classIds || []) + '</div>' +
        '<div class="field"><label>④ 강의 영상 ' + (b.lectures || []).length + '개</label><label class="btn small" for="wkv">영상 파일 고르기 (여러 개)</label><input type="file" id="wkv" accept="video/*" multiple hidden></div>';
      var start = first ? new Date(first + "T00:00:00") : null;
      h += '<div class="tw"><table><thead><tr><th>일차</th><th>열리는 때</th><th>볼 마감</th><th>강의</th><th>영상</th></tr></thead><tbody>' + (b.lectures || []).map(function (l, i) {
        var f = files[l.video], at = start && wkLec(b, l, start);
        return '<tr><td class="num">' + l.day + '</td><td>' + (at ? U.fmtDate(at.open.toISOString(), true) : "-") + '</td><td>' + (at ? U.fmtDate(at.due.toISOString(), true) : "-") + '</td><td style="white-space:normal">' + esc(l.title) + '</td><td>' + (f ? '<span class="pill done">' + esc(f.name) + '</span>' : wkVideo(l, wkNames(b).l[i]) ? '<span class="pill done">올라가 있음</span>' : '<span class="pill none">' + esc(l.video || "") + ' 필요</span>') + '</td></tr>';
      }).join("") + '</tbody></table></div>';
      var sched = wkAssigns(b).map(function (a) { return { k: "과제", t: a.title, o: a.openDay != null ? atDay(start || new Date(), a.openDay, a.openTime || "00:00") : null, d: atDay(start || new Date(), a.dueDay || 5, a.dueTime || "23:00") }; })
        .concat((b.materials || []).map(function (m) { return { k: "자료", t: m.title, o: m.openDay != null ? atDay(start || new Date(), m.openDay, m.openTime || "00:00") : null, d: null }; }));
      h += '<h3 style="margin-top:16px;font-size:1rem">과제·자료</h3><div class="tw"><table><thead><tr><th>종류</th><th>이름</th><th>열리는 때</th><th>마감</th></tr></thead><tbody>' + sched.map(function (x) {
        return '<tr><td>' + x.k + '</td><td style="white-space:normal">' + esc(x.t) + '</td><td>' + (start ? (x.o ? U.fmtDate(x.o.toISOString(), true) : "바로") : "-") + '</td><td>' + (start && x.d ? U.fmtDate(x.d.toISOString(), true) : "") + '</td></tr>'; }).join("") +
        '</tbody></table></div><p class="small" style="margin-top:8px"><b>올라갈 것</b> 강의 ' + (b.lectures || []).length + ' · 과제 ' + wkAssigns(b).length + ' · 공지 ' + (b.notices || []).length + ' · 자료 ' + (b.materials || []).length + (b.live ? ' · 현장 강의 문항' : '') + '</p>' +
        (wkAssigns(b).length ? '' : '<p class="small late">이 묶음에는 과제가 없어요. 고른 파일이 맞는지 확인해 주세요.</p>');
      if (b.live) h += '<div class="field"><label for="wklive">⑤ 현장 강의 날</label><span class="hint">이날 학생 앱에 「오늘 수업」(' + esc(b.live.title) + ' · 보내기 ' + b.live.sends.length + '칸)이 떠요. 반마다 다르면 올린 뒤 더보기 › 현장 강의에서 고쳐요</span><input type="date" id="wklive" value="' + esc(liveDay()) + '"></div>';
      var olds = wkOld(b, wk.classIds || []);
      if (olds.length) h += '<h3 style="margin-top:16px;font-size:1rem">고른 반에 이미 있는 같은 주차 자료 ' + olds.length + '개</h3><p class="small muted">이번에 올려도 그대로 남아요. 겹치는 예전 자료면 지우세요.</p><div class="tw"><table><thead><tr><th>종류</th><th>이름</th><th>반</th><th>열리는 때</th><th></th></tr></thead><tbody>' + olds.map(function (x, i) {
        var o = x.o, n = x.k === "a" ? allSubs.filter(function (s) { return s.aid === o.id; }).length : 0, other = o.classIds.some(function (c) { return wk.classIds.indexOf(c) < 0; });
        return '<tr><td>' + { a: "과제", l: "강의", n: "공지", m: "자료" }[x.k] + '</td><td style="white-space:normal">' + esc(o.title) + (n ? ' <span class="small muted">답을 낸 학생 ' + n + '명</span>' : '') + '</td><td>' + esc(o.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td><td>' + (o.openAt ? U.fmtDate(o.openAt, true) : o.start ? esc(o.start.slice(5).replace("-", "/")) : "바로") + '</td><td>' + (other ? '<span class="small muted">다른 반도 써요</span>' : '<button class="btn small danger" data-wko="' + i + '">지우기</button>') + '</td></tr>';
      }).join("") + '</tbody></table></div>';
      h +=
        '<button class="btn primary" id="wkgo" style="margin-top:12px">올리기</button><p class="small" id="wkmsg" style="margin-top:8px"></p>';
    }
    h += '</div>';
    frame(h);
    $("#wback").onclick = function () { bankView = null; render(); };
    $("#wkf").onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var r = new FileReader(); r.onload = function () {
        try { var d = JSON.parse(r.result); if (d.kind !== "khs-week" || !d.lectures) throw 0; var le = d.live ? KHS.live.check(d.live) : []; if (le.length) return U.toast("현장 강의 문항을 고쳐야 해요: " + le[0]); wk = { bundle: d, files: {}, start: d.start || "", classIds: d.classIds || [] }; render(); }
        catch (x) { U.toast("주간 묶음 파일이 아니에요. …_주간묶음.json 파일을 골라 주세요"); }
      }; r.readAsText(f);
    };
    if (!b) return;
    if ($("#wklive")) $("#wklive").onchange = function () { wk.liveDate = this.value; };
    $("#wks").onchange = function () { wk.start = this.value; render(); };
    U.$$(".l-cls").forEach(function (c) { c.onchange = function () { wk.classIds = U.$$(".l-cls").filter(function (x) { return x.checked; }).map(function (x) { return x.value; }); render(); }; });
    U.$$("[data-wko]").forEach(function (t) { t.onclick = function () {
      var x = wkOld(b, wk.classIds)[+t.getAttribute("data-wko")];
      if (!t.getAttribute("data-armed")) { t.setAttribute("data-armed", "1"); t.textContent = "한 번 더 누르면 삭제"; return; }
      t.disabled = true; ({ a: S.deleteAssignment, l: S.deleteLecture, n: S.deleteNotice, m: S.deleteMaterial })[x.k](x.o.id).then(function () { U.toast("지웠어요: " + x.o.title); return loadAll(); }).then(render, function (e) { t.disabled = false; U.toast("지우지 못했어요: " + e.message); });
    }; });
    $("#wkv").onchange = function (e) {
      [].forEach.call(e.target.files, function (f) { wk.files[f.name] = f; });
      var miss = wkMiss(b);
      U.toast(miss.length ? "아직 " + miss.length + "개 영상이 비어 있어요" : "영상이 모두 골라졌어요");
      render();
    };
    $("#wkgo").onclick = function () {
      var btn = this, msg = $("#wkmsg");
      if (!wk.start) return U.toast("첫날을 골라 주세요");
      if (!wk.classIds.length) return U.toast("반을 하나 이상 고르세요");
      var miss = wkMiss(b);
      if (miss.length) return U.toast("영상이 빠졌어요: " + miss.map(function (l) { return l.video; }).join(", "));
      var sh = wkShared(b, wk.classIds);
      if (sh.length) { msg.textContent = "여러 반이 함께 쓰는 예전 자료가 있어 반마다 날짜를 나눌 수 없어요: " + sh[0].title + (sh.length > 1 ? " 등 " + sh.length + "개" : "") + ". 그 자료를 지우거나 반을 하나만 남긴 뒤 다시 올려 주세요."; return; }
      btn.disabled = true;
      var start = new Date(wk.start + "T00:00:00"), done = 0, total = b.lectures.length * wk.classIds.length, names = wkNames(b);
      var chain = Promise.resolve();
      wk.saved = wk.saved || {}; wk.paths = wk.paths || {};
      var ids = {}; wk.classIds.forEach(function (c) { ["l", "a", "n", "m"].forEach(function (k) { names[k].forEach(function (id) { ids[k + id + "|" + c] = wkId(b, k, id, c); }); }); });
      function idOf(k, base, c) { return ids[k + base + "|" + c] || wkId(b, k, base, c); }
      function each(k, list, make, save) { // 반마다 하나씩 만들어 저장
        var ps = []; wk.classIds.forEach(function (c) { (list || []).forEach(function (o0, i) {
          var o = JSON.parse(JSON.stringify(o0)); o.base = names[k][i]; o.id = idOf(k, o.base, c); o.classIds = [c]; make(o, c); ps.push(save(o)); }); });
        return Promise.all(ps);
      }
      wk.classIds.forEach(function (c) { b.lectures.forEach(function (l, idx) {
        var base = names.l[idx], lid = idOf("l", base, c);
        chain = chain.then(function () {
          if (wk.saved[lid]) { done++; return; }
          var up = wk.paths[base] ? Promise.resolve(wk.paths[base]) : !wk.files[l.video] ? Promise.resolve(wkVideo(l, base)) :
            S.uploadMedia(wk.files[l.video], function (p) { msg.textContent = "영상 올리는 중 " + (idx + 1) + "/" + b.lectures.length + " · " + p + "%"; });
          return up.then(function (path) {
            wk.paths[base] = path;
            var n = JSON.parse(JSON.stringify(l)); delete n.video; delete n.day; n.id = lid; n.base = base;
            n.videoFile = path; n.classIds = [c]; n.at = new Date().toISOString();
            if (n.needAssign && n.needAssign.id) n.needAssign.id = idOf("a", n.needAssign.id, c);
            var at = wkLec(b, l, start); n.openAt = at.open.toISOString(); n.dueAt = at.due.toISOString();
            ["openDay", "openTime", "dueDay", "dueTime"].forEach(function (k) { delete n[k]; });
            if (n.firstLock !== false) n.firstLock = true;
            done++; msg.textContent = "강의 저장 " + done + "/" + total;
            return S.saveLecture(n).then(function () { wk.saved[lid] = path; });
          });
        });
      }); });
      chain = chain.then(function () {
        msg.textContent = "과제 저장";
        return each("a", wkAssigns(b), function (a, c) {
          a.due = atDay(start, a.dueDay || 5, a.dueTime || "23:00").toISOString();
          a.openAt = a.openDay != null ? atDay(start, a.openDay, a.openTime || "00:00").toISOString() : null;
          if (a.sol && a.sol.lid) a.sol.lid = idOf("l", a.sol.lid, c);
          ["dueDay", "dueTime", "openDay", "openTime"].forEach(function (k) { delete a[k]; });
        }, S.saveAssignment);
      }).then(function () {
        return each("n", b.notices, function (n) { n.at = new Date().toISOString(); n.start = n.start || ymdLocal(addDays(start, -1)); n.end = n.end || ymdLocal(addDays(start, 5)); }, S.saveNotice);
      }).then(function () {
        return each("m", b.materials, function (m) { m.at = new Date().toISOString();
          m.openAt = m.openDay != null ? atDay(start, m.openDay, m.openTime || "00:00").toISOString() : (m.openAt || null); delete m.openDay; delete m.openTime; }, S.saveMaterial);
      }).then(function () {
        if (!b.live) return null;
        msg.textContent = "현장 강의 문항 저장"; return KHS.live.save(b.live, wk.classIds, liveDay(), lives);
      }).then(function () {
        U.toast("이번 주 자료를 모두 올렸어요"); bankView = null; wk = null; return loadAll();
      }).then(render, function (err) { btn.disabled = false; msg.textContent = "중간에 멈췄어요: " + ((err && err.message) || "연결을 확인해 주세요") + " · 다시 누르면 이어서 올려요"; });
    };
  }
  function lecClassBoxes(sel) {
    return '<div class="checks">' + classes.map(function (c) { return '<label><input type="checkbox" class="l-cls" value="' + c.id + '"' + (sel.indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + '</label>'; }).join("") + '</div>';
  }
  function renderLearn() {
    if (learnEdit) return renderLearnForm();
    if (bankView === "links") return renderBankLinks();
    if (bankView === "week") return renderWeek();
    var h = '<p style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn primary" id="nw">이번 주 한꺼번에 올리기</button><button class="btn" id="nl">강의 올리기</button><button class="btn" id="nm">자료 올리기</button></p>' +
      '<p class="small muted" style="margin-bottom:16px">강의 영상은 영상 파일과 강의 패키지(목차·영상 속 문제·확인 문제)를 함께 등록하면 시청 확인과 이해도 관리가 돼요. 유튜브 링크도 쓸 수 있어요. 교재·PDF는 구글 드라이브 링크를 붙여 넣어요.</p>';
    h += '<h2 class="sec-title">강의 ' + lectures.length + '개</h2><div class="tw"><table><thead><tr><th>시리즈</th><th>강의</th><th>반</th><th>다 본 학생</th><th></th></tr></thead><tbody>' +
      (lectures.map(function (l) {
        return '<tr><td>' + esc(l.series) + '</td><td style="white-space:normal">' + esc(l.title) + (l.videoUrl || l.videoFile ? "" : ' <span class="pill none">영상 없음</span>') + (l.openAt && new Date(l.openAt) > new Date() ? ' <span class="pill progress">' + U.fmtDate(l.openAt, true) + ' 열림</span>' : '') + '</td><td>' + esc(l.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td>' +
          '<td class="num">' + viewStat("lec", l) + '</td><td style="white-space:nowrap"><button class="btn small" data-ld="' + l.id + '">학생별</button> <button class="btn small" data-lshare="l|' + l.id + '">카톡</button> <button class="btn small" data-le="lec|' + l.id + '">수정</button></td></tr>' +
          (openLec === l.id ? lecDetail(l) : "");
      }).join("") || '<tr><td colspan="5">강의가 없어요</td></tr>') + '</tbody></table></div>';
    h += '<h2 class="sec-title">자료 ' + materials.length + '개</h2><div class="tw"><table><thead><tr><th>분류</th><th>자료</th><th>반</th><th>연 학생</th><th></th></tr></thead><tbody>' +
      (materials.map(function (m) {
        return '<tr><td>' + esc(m.kind) + '</td><td style="white-space:normal">' + esc(m.title) + (m.public ? ' <span class="pill done">홈페이지</span>' : '') + '</td><td>' + esc(m.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td>' +
          '<td class="num">' + viewStat("mat", m) + '</td><td style="white-space:nowrap"><button class="btn small" data-lshare="m|' + m.id + '">카톡</button> <button class="btn small" data-le="mat|' + m.id + '">수정</button></td></tr>';
      }).join("") || '<tr><td colspan="5">자료가 없어요</td></tr>') + '</tbody></table></div>';
    frame(h);
    $("#nw").onclick = function () { bankView = "week"; wk = null; render(); };
    $("#nl").onclick = function () { learnEdit = { kind: "lec", id: "" }; render(); };
    $("#nm").onclick = function () { learnEdit = { kind: "mat", id: "" }; render(); };
    if ($("#bankL")) $("#bankL").onclick = function () { bankView = "links"; render(); };
    U.$$("[data-le]").forEach(function (b) { b.onclick = function () { var p = b.getAttribute("data-le").split("|"); learnEdit = { kind: p[0], id: p[1] }; render(); }; });
    U.$$("[data-ld]").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-ld"); openLec = openLec === id ? null : id; renderLearn(); }; });
    var wfb = function (id, ok) {
      var v = null; views.forEach(function (x) { if (x.id === id) v = x; }); if (!v) return;
      var inp = document.querySelector('[data-wc="' + id + '"]');
      S.saveWriteFeedback(v, { ok: ok, comment: inp ? inp.value.trim() : "", at: new Date().toISOString() }).then(function () { U.toast(ok ? "확인 표시를 남겼어요" : "다시 써 보라고 남겼어요"); renderLearn(); }, function (e) { U.toast("저장 실패: " + e.message); });
    };
    U.$$("[data-wok]").forEach(function (b) { b.onclick = function () { wfb(b.getAttribute("data-wok"), true); }; });
    U.$$("[data-wre]").forEach(function (b) { b.onclick = function () { wfb(b.getAttribute("data-wre"), false); }; });
    U.$$("[data-lshare]").forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute("data-lshare").split("|"), o = null;
        (p[0] === "l" ? lectures : materials).forEach(function (x) { if (x.id === p[1]) o = x; });
        if (!o) return;
        U.share("[김현석 국어] " + (p[0] === "l" ? "새 강의 · " + (o.series ? o.series + " " : "") : (o.kind || "자료") + " · ") + o.title + (o.minutes ? " (" + o.minutes + "분)" : "") + (o.note ? "\n" + o.note.split("\n")[0] : "") + "\n👇", U.appUrl(p[0] + "=" + o.id));
      };
    });
  }
  function renderLearnForm() {
    var isL = learnEdit.kind === "lec", o = null;
    (isL ? lectures : materials).forEach(function (x) { if (x.id === learnEdit.id) o = x; });
    o = o || (isL ? { series: lectures.length ? lectures[lectures.length - 1].series : "개념 강의", order: lectures.length + 1, title: "", classIds: [], videoUrl: "", minutes: "", files: [], note: "" } :
      { kind: "교재", order: materials.length + 1, title: "", classIds: [], url: "", note: "" });
    var group = isL ? "series" : "kind";
    var known = []; (isL ? lectures : materials).forEach(function (x) { if (known.indexOf(x[group]) < 0) known.push(x[group]); });
    var h = '<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.3rem">' + (isL ? "강의" : "자료") + (learnEdit.id ? " 수정" : " 올리기") + '</h2>' +
      '<div class="field"><label for="l-title">제목 <span class="req">*</span></label><input type="text" id="l-title" value="' + esc(o.title) + '" placeholder="' + (isL ? "예: 4강 · 고전소설 서술상 특징" : "예: 2027 수능 국어 개념 교재 2권") + '"></div>' +
      '<div class="grid2"><div class="field"><label for="l-group">' + (isL ? "시리즈" : "분류") + '</label><input type="text" id="l-group" list="l-groups" value="' + esc(o[group]) + '"><datalist id="l-groups">' +
      known.concat(isL ? ["개념 강의", "주간과제 해설", "실전 모의고사 해설", "논술 기본 원리"] : ["교재", "양식", "참고 자료", "해설"]).filter(function (v, i, a) { return a.indexOf(v) === i; }).map(function (k) { return '<option value="' + esc(k) + '">'; }).join("") + '</datalist></div>' +
      '<div class="field"><label for="l-order">순서</label><input type="number" id="l-order" value="' + esc(o.order) + '"></div></div>' +
      '<div class="field"><label>반 <span class="req">*</span></label>' + classBoxes(o.classIds) + '</div>';
    if (isL) h += '<div class="field"><label>강의 영상</label><span class="hint">완성된 mp4 파일을 고르면 수강생만 볼 수 있는 영상 저장소에 올라가요</span>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><label class="btn small" for="l-up">영상 파일 올리기</label><input type="file" id="l-up" accept="video/mp4" hidden>' +
      '<input type="text" id="l-file" value="' + esc(o.videoFile || "") + '" placeholder="lectures/…mp4" style="flex:1;min-width:200px"></div><p class="small muted" id="l-upmsg" style="margin-top:4px"></p></div>' +
      '<div class="field"><label for="l-pkg">강의 패키지</label><span class="hint">강의 영상과 함께 받은 …pkg.json 파일을 고르면 목차·자막·영상 속 문제·확인 문제가 한 번에 채워져요</span>' +
      '<div style="margin-bottom:6px"><label class="btn small" for="l-pkgf">패키지 파일 고르기</label><input type="file" id="l-pkgf" accept=".json,application/json" hidden></div><textarea id="l-pkg" placeholder="{ ... }">' + (o.checks || o.quiz ? esc(JSON.stringify({ captions: o.captions || "", captionsText: o.captionsText || "", checks: o.checks || [], quiz: o.quiz || [], firstLock: !!o.firstLock, concepts: o.concepts || [], pre: o.pre || null, preRequired: !!o.preRequired, summary: o.summary || null, write: o.write || null })) : "") + '</textarea>' +
      ((o.checks || o.quiz) ? '<p class="small muted" style="margin-top:4px">지금: 영상 속 문제 ' + (o.checks || []).length + '개 · 확인 문제 ' + (o.quiz || []).length + '개' + (o.firstLock ? ' · 첫 시청 건너뛰기 제한' : '') + '</p>' : '') + '</div>' +
      '<div class="field"><label for="l-url">유튜브 링크 (영상 파일이 없을 때)</label><span class="hint">유튜브 스튜디오에서 \'일부 공개\'로 올린 영상 주소</span><input type="url" id="l-url" value="' + esc(o.videoUrl) + '"></div>' +
      '<div class="field"><label for="l-min">길이(분)</label><input type="number" id="l-min" value="' + esc(o.minutes) + '"></div>' +
      '<div class="field"><label for="l-open">학생에게 열리는 때 (비우면 바로)</label><span class="hint">열린 날부터 볼 마감까지 학생 첫 화면 맨 위에 떠요</span><input type="datetime-local" id="l-open" value="' + toLocalInput(o.openAt) + '"></div>' +
      '<div class="field"><label for="l-due">볼 마감 (선택)</label><input type="datetime-local" id="l-due" value="' + toLocalInput(o.dueAt) + '"></div>' +
      '<div class="field"><label for="l-ch">목차</label><span class="hint">한 줄에 하나: 05:30 화자와 정서 — 학생이 눌러서 그 장면으로 이동해요. 뒤에 || 를 쓰고 한두 줄 설명을 붙이면 학생 화면에 「설명 구간」으로 보여요 (예: 05:30 화자와 정서 || 화자가 처한 상황과 정서의 변화를 정리함)</span><textarea id="l-ch" placeholder="00:00 도입&#10;05:30 화자와 정서&#10;18:20 기출 적용">' + esc(o.chapters || "") + '</textarea></div>' +
      '<div class="field"><label for="l-files">함께 볼 자료</label><span class="hint">한 줄에 하나: 이름 | 주소</span><textarea id="l-files">' + esc((o.files || []).map(function (f) { return f.name + " | " + f.url; }).join("\n")) + '</textarea></div>';
    else h += '<div class="field"><label for="l-url">파일 링크 <span class="req">*</span></label><span class="hint">구글 드라이브 파일 → 공유 → \'링크가 있는 모든 사용자\' 보기 권한 → 링크 복사</span><input type="url" id="l-url" value="' + esc(o.url) + '"></div>' +
      '<div class="field"><label for="m-open">학생에게 열리는 때 (비우면 바로)</label><span class="hint">수업 교재는 보통 수업 전날로</span><input type="datetime-local" id="m-open" value="' + toLocalInput(o.openAt) + '"></div>' +
      '<div class="checks"><label><input type="checkbox" id="l-pub"' + (o.public ? " checked" : "") + '> 홈페이지 자료실에도 공개 (로그인 안 한 사람도 봐요)</label></div>';
    h += '<div class="field"><label for="l-note">학생에게 보일 안내</label><textarea id="l-note">' + esc(o.note || "") + '</textarea></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primary" id="l-save">저장</button><button class="btn" id="l-cancel">취소</button>' +
      (learnEdit.id ? '<span style="flex:1"></span><button class="btn danger" id="l-del">삭제</button>' : "") + '</div></div>';
    frame(h);
    $("#l-cancel").onclick = function () { learnEdit = null; render(); };
    if ($("#l-del")) $("#l-del").onclick = function () {
      var b = $("#l-del");
      if (!b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "한 번 더 누르면 삭제"; return; }
      (isL ? S.deleteLecture(o.id) : S.deleteMaterial(o.id)).then(function () { learnEdit = null; return loadAll(); }).then(render);
    };
    if ($("#l-up")) $("#l-up").onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      if (!/\.mp4$/i.test(f.name)) return U.toast("mp4 파일만 올릴 수 있어요");
      var msg = $("#l-upmsg"), save = $("#l-save"); save.disabled = true;
      msg.textContent = "올리는 중… 0%";
      S.uploadMedia(f, function (p) { msg.textContent = "올리는 중… " + p + "%"; }).then(function (path) {
        $("#l-file").value = path; msg.textContent = "올렸어요 (" + Math.round(f.size / 1048576) + "MB). 저장을 눌러 마무리하세요."; save.disabled = false;
      }, function (err) { msg.textContent = "올리지 못했어요: " + ((err && err.message) || "연결을 확인해 주세요"); save.disabled = false; });
    };
    if ($("#l-pkgf")) $("#l-pkgf").onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try { var pk = JSON.parse(r.result); } catch (x) { return U.toast("강의 패키지 파일이 아니에요"); }
        $("#l-pkg").value = r.result;
        if (pk.title && !$("#l-title").value.trim()) $("#l-title").value = pk.title;
        if (pk.series && $("#l-group") && !$("#l-group").value.trim()) $("#l-group").value = pk.series;
        if (pk.chapters && !$("#l-ch").value.trim()) $("#l-ch").value = pk.chapters;
        if (pk.minutes && !$("#l-min").value) $("#l-min").value = pk.minutes;
        if (pk.videoFile && !$("#l-file").value.trim() && !/^lectures\//.test(pk.videoFile)) $("#l-file").value = pk.videoFile;
        U.toast("패키지를 읽었어요: 영상 속 문제 " + (pk.checks || []).length + "개 · 확인 문제 " + (pk.quiz || []).length + "개");
      };
      r.readAsText(f, "utf-8");
    };
    $("#l-save").onclick = function () {
      var n = { title: $("#l-title").value.trim(), order: +$("#l-order").value || 0, note: $("#l-note").value.trim(), at: o.at || new Date().toISOString(),
        classIds: U.$$(".l-cls").filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) };
      if (o.id) n.id = o.id; if (o.needAssign) n.needAssign = o.needAssign;
      n[group] = $("#l-group").value.trim() || (isL ? "강의" : "자료");
      if (!n.title) return U.toast("제목을 써 주세요");
      if (!n.classIds.length) return U.toast("반을 하나 이상 고르세요");
      if (isL) {
        n.videoUrl = $("#l-url").value.trim(); n.minutes = +$("#l-min").value || 0; n.files = [];
        n.openAt = $("#l-open").value ? new Date($("#l-open").value).toISOString() : null;
        n.dueAt = $("#l-due").value ? new Date($("#l-due").value).toISOString() : null;
        n.videoFile = $("#l-file").value.trim();
        var pk = $("#l-pkg").value.trim();
        if (pk) {
          try { pk = JSON.parse(pk); } catch (e) { return U.toast("강의 패키지 형식이 맞지 않아요. 전체를 그대로 붙여 넣어 주세요"); }
          if (pk.videoFile && !n.videoFile && !/^lectures\//.test(pk.videoFile)) n.videoFile = pk.videoFile;
          n.captions = pk.captions || ""; n.captionsText = pk.captionsText || ""; n.checks = pk.checks || []; n.quiz = pk.quiz || []; n.firstLock = pk.firstLock !== false;
          if (pk.concepts) n.concepts = pk.concepts;
          if (pk.slug) n.slug = pk.slug;
          n.pre = pk.pre || null; n.preRequired = !!pk.preRequired; n.summary = pk.summary || null; n.write = pk.write || null;
          if (pk.needAssign) n.needAssign = pk.needAssign;
          if (!$("#l-ch").value.trim() && pk.chapters) $("#l-ch").value = pk.chapters;
          if (!n.minutes && pk.minutes) n.minutes = pk.minutes;
        } else { n.pre = null; n.summary = null; n.write = null; n.captions = ""; n.captionsText = ""; n.checks = []; n.quiz = []; n.firstLock = false; }
        n.chapters = $("#l-ch").value.trim();
        var badCh = n.chapters.split("\n").filter(function (x) { return x.trim() && !/^((\d{1,2}:)?\d{1,2}:\d{2})\s*\S/.test(x.trim()); });
        if (badCh.length) return U.toast("목차 줄을 확인해 주세요: " + badCh[0].slice(0, 20));
        if (n.videoUrl && !U.youtubeEmbed(n.videoUrl)) return U.toast("유튜브 주소를 확인해 주세요");
        $("#l-files").value.split("\n").forEach(function (line) { var p = line.split("|").map(function (x) { return x.trim(); }); if (p[0] && p[1]) n.files.push({ name: p[0], url: p[1] }); });
      } else {
        n.url = $("#l-url").value.trim(); if (!n.url) return U.toast("파일 링크를 붙여 넣어 주세요");
        n.public = $("#l-pub").checked;
      }
      if (!isL) n.openAt = $("#m-open").value ? new Date($("#m-open").value).toISOString() : null;
      (isL ? S.saveLecture(n) : S.saveMaterial(n)).then(function () { U.toast("저장했어요"); learnEdit = null; return loadAll(); }).then(render);
    };
  }


  /* ---------- 공지·홍보 ---------- */
  function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function nStatus(n) {
    var t = ymd(new Date());
    if (n.start && n.start > t) return '<span class="pill none">예정 ' + esc(n.start.slice(5).replace("-", "/")) + '</span>';
    if (n.end && n.end < t) return '<span class="pill">종료</span>';
    return '<span class="pill done">게시 중</span>';
  }
  function renderNews() {
    if (nEdit) return renderNewsForm();
    var h = '<p style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn primary" id="nnew">공지·홍보 쓰기</button>' +
      (KHS.notices.active(notices).length ? '<button class="btn" id="nplay">게시 중인 것 전부 재생</button>' : '') + '</p>' +
      '<p class="small muted" style="margin-bottom:16px">쓴 글은 스토리처럼 움직이는 카드로 보여요. \'홈페이지에도 공개\'를 켜면 첫 화면의 흐르는 띠에 뜨고, \'바로 띄우기\'를 켜면 처음 들어올 때 한 번 저절로 열려요.</p>' +
      '<div class="tw"><table><thead><tr><th>상태</th><th>주차</th><th>종류</th><th>제목</th><th>보이는 곳</th><th></th></tr></thead><tbody>' +
      (notices.map(function (n) {
        return '<tr><td>' + nStatus(n) + '</td><td>' + esc(n.week || "") + '</td><td>' + esc(n.kind || "") + '</td><td style="white-space:normal">' + esc(n.title) + (n.popup ? ' <span class="pill progress">바로 띄우기</span>' : '') + '</td>' +
          '<td>' + (n.public ? "홈페이지 + " : "") + esc((n.classIds || []).map(function (c) { return cls(c).name; }).join(", ") || "-") + '</td>' +
          '<td style="white-space:nowrap"><button class="btn small" data-np="' + n.id + '">재생</button> <button class="btn small" data-nshare="' + n.id + '">카톡</button> <button class="btn small" data-ne="' + n.id + '">수정</button></td></tr>';
      }).join("") || '<tr><td colspan="6">아직 쓴 공지가 없어요</td></tr>') + '</tbody></table></div>';
    frame(h);
    $("#nnew").onclick = function () { nEdit = { id: "" }; render(); };
    if ($("#nplay")) $("#nplay").onclick = function () { KHS.notices.play(KHS.notices.active(notices), 0); };
    U.$$("[data-np]").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-np"); KHS.notices.play(notices.filter(function (n) { return n.id === id; }), 0); }; });
    U.$$("[data-ne]").forEach(function (b) { b.onclick = function () { nEdit = { id: b.getAttribute("data-ne") }; render(); }; });
    U.$$("[data-nshare]").forEach(function (b) {
      b.onclick = function () {
        var n = null; notices.forEach(function (x) { if (x.id === b.getAttribute("data-nshare")) n = x; });
        if (n) U.share("[김현석 국어] " + (n.kind ? n.kind + " · " : "") + n.title + (n.body ? "\n\n" + n.body : ""), U.appUrl("n=" + n.id));
      };
    });
  }
  function renderNewsForm() {
    if (KHS.push && !KHS.push.settings()) { KHS.push.loadSettings().then(function () { if (tab === "news" && nEdit) renderNewsForm(); }); }
    var o = null; notices.forEach(function (n) { if (n.id === nEdit.id) o = n; });
    var now = new Date(), wk = Math.ceil(now.getDate() / 7);
    o = o || { kind: "공지", week: (now.getMonth() + 1) + "월 " + wk + "주차", title: "", body: "", cta: null, theme: "dark", public: false, popup: false,
      classIds: classes.map(function (c) { return c.id; }), start: ymd(now), end: ymd(new Date(Date.now() + 7 * 86400000)), order: 5 };
    var kinds = ["공지", "홍보", "이벤트", "개강"], themes = [["dark", "검정"], ["chrome", "크롬"], ["light", "밝은 회색"]];
    var h = '<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.3rem">공지·홍보 ' + (nEdit.id ? "수정" : "쓰기") + '</h2>' +
      '<div class="grid2"><div class="field"><label for="n-kind">종류</label><select id="n-kind">' + kinds.map(function (k) { return '<option' + (o.kind === k ? " selected" : "") + '>' + k + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="n-week">주차</label><input type="text" id="n-week" value="' + esc(o.week || "") + '" placeholder="1월 1주차"></div></div>' +
      '<div class="field"><label for="n-title">제목 <span class="req">*</span></label><span class="hint">단어가 하나씩 떠오르며 등장해요. 20자 안팎이 가장 보기 좋아요.</span><input type="text" id="n-title" value="' + esc(o.title) + '" placeholder="1월 1주차, 첫 강의가 열려요"></div>' +
      '<div class="field"><label for="n-body">본문</label><span class="hint">한 줄씩 차례로 올라와요. 3~4줄을 권해요.</span><textarea id="n-body" placeholder="강의·자료 탭에서 개념 강의 1강부터 보세요&#10;주간과제 마감은 금요일 밤 11시">' + esc(o.body || "") + '</textarea></div>' +
      '<div class="grid2"><div class="field"><label for="n-ctal">버튼 글자 (선택)</label><input type="text" id="n-ctal" value="' + esc(o.cta ? o.cta.label : "") + '" placeholder="강의 보러 가기"></div>' +
      '<div class="field"><label for="n-ctau">버튼 링크</label><input type="text" id="n-ctau" value="' + esc(o.cta ? o.cta.url : "") + '" placeholder="app.html 또는 https://…"></div></div>' +
      '<div class="field"><label>배경</label><div class="seg">' + themes.map(function (t) { return '<button type="button" data-th="' + t[0] + '" aria-pressed="' + (o.theme === t[0]) + '">' + t[1] + '</button>'; }).join("") + '</div></div>' +
      '<div class="grid2"><div class="field"><label for="n-start">시작일</label><input type="date" id="n-start" value="' + esc(o.start || "") + '"></div>' +
      '<div class="field"><label for="n-end">종료일</label><input type="date" id="n-end" value="' + esc(o.end || "") + '"></div></div>' +
      '<div class="field"><label>보이는 반</label>' + classBoxes(o.classIds) + '</div>' +
      '<div class="checks"><label><input type="checkbox" id="n-pub"' + (o.public ? " checked" : "") + '> 홈페이지에도 공개 (로그인 안 한 사람도 봐요)</label>' +
      '<label><input type="checkbox" id="n-pop"' + (o.popup ? " checked" : "") + '> 바로 띄우기 (처음 들어올 때 한 번 저절로 열림)</label>' +
      (KHS.push && KHS.push.settings() && KHS.push.settings().vapidKey ? '<label><input type="checkbox" id="n-push"> 저장하면서 알림도 보내기 (알림을 켠 반의 학생 폰에 제목·본문 첫 줄이 떠요)</label>' : '') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button class="btn" id="n-prev">미리 보기</button><button class="btn primary" id="n-save">저장</button><button class="btn" id="n-cancel">취소</button>' +
      (nEdit.id ? '<span style="flex:1"></span><button class="btn danger" id="n-del">삭제</button>' : '') + '</div></div>';
    frame(h);
    var theme = o.theme || "dark";
    U.$$("[data-th]").forEach(function (b) { b.onclick = function () { theme = b.getAttribute("data-th"); U.$$("[data-th]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }; });
    function collect() {
      var n = { kind: $("#n-kind").value, week: $("#n-week").value.trim(), title: $("#n-title").value.trim(), body: $("#n-body").value.trim(), theme: theme,
        start: $("#n-start").value, end: $("#n-end").value, public: $("#n-pub").checked, popup: $("#n-pop").checked, order: o.order || 5, at: o.at || new Date().toISOString(),
        classIds: U.$$(".l-cls").filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) };
      var cl = $("#n-ctal").value.trim(), cu = $("#n-ctau").value.trim();
      n.cta = cu ? { label: cl || "자세히 보기", url: cu } : null;
      if (o.id) n.id = o.id;
      return n;
    }
    $("#n-prev").onclick = function () { var n = collect(); if (!n.title) return U.toast("제목을 써 주세요"); KHS.notices.play([n], 0); };
    $("#n-cancel").onclick = function () { nEdit = null; render(); };
    if ($("#n-del")) $("#n-del").onclick = function () {
      var b = $("#n-del");
      if (!b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "한 번 더 누르면 삭제"; return; }
      S.deleteNotice(o.id).then(function () { nEdit = null; return loadAll(); }).then(render);
    };
    $("#n-save").onclick = function () {
      var n = collect();
      if (!n.title) return U.toast("제목을 써 주세요");
      if (!n.public && !n.classIds.length) return U.toast("보이는 반을 고르거나 홈페이지 공개를 켜 주세요");
      if (n.start && n.end && n.end < n.start) return U.toast("종료일이 시작일보다 앞이에요");
      var withPush = $("#n-push") && $("#n-push").checked;
      S.saveNotice(n).then(function (saved) {
        var id = (saved && saved.id) || n.id;
        if (withPush && n.classIds.length) {
          return KHS.push.send({ kind: "notice", title: n.title, body: (n.body || "").split("\n")[0], classIds: n.classIds, url: "app.html" + (id ? "?n=" + id : ""), by: me.uid })
            .then(function () { U.toast("저장하고 알림을 보냈어요. 결과는 더보기 → 알림에서 봐요"); }, function (e) { U.toast("저장은 했지만 알림은 못 보냈어요: " + e.message); });
        }
        U.toast("저장했어요");
      }).then(function () { nEdit = null; return loadAll(); }).then(render);
    };
  }

  /* ---------- 알림 (푸시) ---------- */
  var pushData = null;
  function pushLoad() {
    var P = KHS.push;
    return Promise.all([P.loadSettings(), P.listPushes().catch(function () { return []; }), P.listTokens().catch(function () { return []; }), P.serverStatus()])
      .then(function (r) { pushData = { set: JSON.parse(JSON.stringify(r[0])), list: r[1], tokens: r[2], server: r[3] }; });
  }
  function pushClassStat(cid) { // 반 학생 중 알림을 켠 학생 수
    var tg = students.filter(function (s) { return s.status === "active" && s.classIds.indexOf(cid) >= 0; });
    var on = {}; pushData.tokens.forEach(function (t) { on[t.uid] = (on[t.uid] || 0) + 1; });
    return { all: tg.length, on: tg.filter(function (s) { return on[s.uid]; }).length };
  }
  function pushReach(cids) {
    var uids = {}; students.forEach(function (s) { if (s.status === "active" && s.classIds.some(function (c) { return cids.indexOf(c) >= 0; })) uids[s.uid] = 1; });
    var n = 0, dev = 0, who = {}; pushData.tokens.forEach(function (t) { if (uids[t.uid]) { dev++; if (!who[t.uid]) { who[t.uid] = 1; n++; } } });
    return { students: n, devices: dev };
  }
  var PUSH_KIND = { notice: "공지", manual: "직접", test: "시험", lecture: "새 강의", due: "마감 전날", mock: "모의고사" };
  function renderPush() {
    var P = KHS.push;
    if (!P) return frame('<div class="empty">알림 기능을 불러오지 못했어요.</div>');
    if (!pushData) { frame('<p class="small muted">불러오는 중…</p>'); pushLoad().then(function () { if (tab === "push") renderPush(); }, function (e) { frame('<div class="empty">불러오지 못했어요: ' + esc(e.message) + '</div>'); }); return; }
    var st = pushData.set, sv = pushData.server, now = Date.now();
    var svOk = sv && sv.lastRun && now - new Date(sv.lastRun).getTime() < 30 * 60000;
    var myOn = P.isOn(me);
    var h = '<p class="small muted" style="margin-bottom:14px">학생이 앱에서 「알림 켜기」를 한 번 누르면, 폰 잠금 화면에 카톡처럼 알림이 떠요. 안드로이드는 크롬에서 바로, 아이폰은 홈 화면에 추가한 앱(iOS 16.4 이상)에서만 돼요.</p>';
    // 1. 준비 상태
    h += '<div class="card"><b>준비 상태</b><ol class="push-ready" style="margin:10px 0 0 18px;line-height:1.9">' +
      '<li>웹 푸시 공개 키 ' + (st.vapidKey ? '<span class="pill done">넣음</span>' : '<span class="pill none">아직</span>') + '</li>' +
      '<li>알림 서버(자동 알림·보내기) ' + (svOk ? '<span class="pill done">작동 중</span> <span class="small muted">' + U.fmtDate(sv.lastRun, true) + ' 확인</span>' : sv && sv.lastRun ? '<span class="pill none">멈춤</span> <span class="small muted">마지막 ' + U.fmtDate(sv.lastRun, true) + '</span>' : '<span class="pill none">아직 안 올림</span>') + '</li>' +
      '<li>알림 켠 반 ' + (st.classIds.length ? '<span class="pill done">' + st.classIds.length + '개</span>' : '<span class="pill none">없음</span>') + '</li></ol>';
    if (!st.vapidKey) h += '<details style="margin-top:10px" open><summary class="small" style="cursor:pointer"><b>공개 키 받는 법</b></summary><ol class="small" style="margin:8px 0 0 18px;line-height:1.8">' +
      '<li>console.firebase.google.com → kimhs-korean 프로젝트</li><li>왼쪽 위 톱니바퀴 → <b>프로젝트 설정</b> → <b>클라우드 메시징</b> 탭</li>' +
      '<li>맨 아래 <b>웹 구성 → 웹 푸시 인증서</b>에서 <b>키 쌍 생성</b></li><li>생긴 긴 글자(키 쌍)를 복사해 아래 칸에 붙여 넣고 저장. 이 키는 공개용이라 밖에 보여도 괜찮아요.</li></ol></details>';
    h += '<div class="field" style="margin-top:12px"><label for="p-vapid">웹 푸시 공개 키</label><input type="text" id="p-vapid" value="' + esc(st.vapidKey) + '" placeholder="B로 시작하는 긴 글자" autocomplete="off" spellcheck="false"></div></div>';
    // 2. 반과 자동 알림
    h += '<div class="card" style="margin-top:16px"><b>알림 켠 반</b> <span class="small muted">여기 고른 반의 학생에게만 「알림 켜기」 버튼이 보이고 자동 알림이 가요. 처음엔 시범반 하나로 시험하세요.</span>' +
      '<div class="checks" style="margin-top:10px">' + classes.map(function (c) { var cs = pushClassStat(c.id);
        return '<label><input type="checkbox" class="p-cls" value="' + c.id + '"' + (st.classIds.indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + ' <span class="small muted">알림 켠 학생 ' + cs.on + ' / ' + cs.all + '</span></label>'; }).join("") + '</div>' +
      '<div style="margin-top:14px"><b>자동 알림</b></div><div class="checks" style="margin-top:6px">' +
      '<label><input type="checkbox" id="p-a-lec"' + (st.auto.lecture ? " checked" : "") + '> 새 강의가 열리면 (밤 11시~아침 7시에 열린 강의는 아침 7시 30분에)</label>' +
      '<label><input type="checkbox" id="p-a-due"' + (st.auto.due ? " checked" : "") + '> 과제 마감 전날 밤, 아직 안 낸 학생에게만</label>' +
      '<label><input type="checkbox" id="p-a-mock"' + (st.auto.mock ? " checked" : "") + '> 모의고사(제한 시간이 있는 과제) 열리기 10분 전</label></div>' +
      '<div class="field" style="margin-top:10px;max-width:220px"><label for="p-hour">마감 전날 알림 시각</label><select id="p-hour">' + [18, 19, 20, 21, 22].map(function (x) { return '<option value="' + x + '"' + (st.dueHour === x ? " selected" : "") + '>밤 ' + (x - 12) + '시</option>'; }).join("") + '</select></div>' +
      '<button class="btn primary" id="p-save" style="margin-top:12px">설정 저장</button></div>';
    // 3. 보내기
    var defCls = st.classIds.length ? st.classIds : [];
    h += '<div class="card" style="margin-top:16px"><b>알림 보내기</b>' +
      '<div class="field" style="margin-top:10px"><label for="p-title">제목</label><input type="text" id="p-title" maxlength="40" placeholder="오늘 수업 자료 올렸어요"></div>' +
      '<div class="field"><label for="p-body">내용</label><span class="hint">잠금 화면에는 두세 줄만 보여요</span><textarea id="p-body" maxlength="150" rows="3" placeholder="강의·자료 탭에서 1주차 교재를 내려받아 오세요"></textarea></div>' +
      '<div class="field"><label for="p-go">누르면 열 곳</label><select id="p-go"><option value="app.html">학생 앱 첫 화면(오늘)</option>' +
        lectures.filter(function (l) { return !l.openAt || new Date(l.openAt) <= new Date(); }).slice(-15).reverse().map(function (l) { return '<option value="app.html?l=' + esc(l.id) + '">강의 · ' + esc(l.title) + '</option>'; }).join("") +
        assignments.filter(function (a) { return new Date(a.due) > new Date(); }).slice(0, 10).map(function (a) { return '<option value="app.html?a=' + esc(a.id) + '">과제 · ' + esc(a.title) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label>받을 반</label><div class="checks">' + classes.map(function (c) { return '<label><input type="checkbox" class="p-to" value="' + c.id + '"' + (defCls.indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + '</label>'; }).join("") + '</div></div>' +
      '<p class="small muted" id="p-reach"></p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn" id="p-test">나에게 먼저 보내 보기</button><button class="btn primary" id="p-send">반에 보내기</button></div>' +
      '<p class="small" style="margin-top:12px">이 기기(선생님) 알림: ' + (myOn ? '<span class="pill done">켜짐</span> <button class="btn small" id="p-me-off">끄기</button>' : '<span class="pill none">꺼짐</span> <button class="btn small" id="p-me-on">이 기기로 받기</button>') +
      ' <span class="muted">시험 알림은 선생님이 켠 기기로만 가요.</span></p></div>';
    // 4. 기록
    h += '<h2 class="sec-title">보낸 알림</h2><div class="tw"><table><thead><tr><th>시각</th><th>종류</th><th>제목</th><th>반</th><th>결과</th></tr></thead><tbody>' +
      (pushData.list.map(function (x) {
        var res = x.status === "sent" ? (x.sent || 0) + '대 보냄' + (x.failed ? ' · ' + x.failed + '대 실패' : '') + (x.students != null ? ' <span class="muted">(' + x.students + '명)</span>' : '') :
          x.status === "error" ? '<span class="late">못 보냄</span> <span class="small muted">' + esc(x.error || "") + '</span>' : x.status === "demo" ? '데모' : '<span class="muted">보내는 중</span>';
        return '<tr><td>' + U.fmtDate(x.at, true) + '</td><td>' + esc(PUSH_KIND[x.kind] || x.kind || "") + '</td><td style="white-space:normal">' + esc(x.title || "") + '</td><td>' + esc((x.classIds || []).map(function (c) { return cls(c).name; }).join(", ")) + '</td><td>' + res + '</td></tr>';
      }).join("") || '<tr><td colspan="5">아직 보낸 알림이 없어요</td></tr>') + '</tbody></table></div>';
    frame(h);
    function reach() {
      var cids = U.$$(".p-to").filter(function (c) { return c.checked; }).map(function (c) { return c.value; }), r = pushReach(cids);
      $("#p-reach").textContent = cids.length ? "지금 받을 수 있는 학생 " + r.students + "명 (기기 " + r.devices + "대). 알림을 안 켠 학생에게는 가지 않아요." : "받을 반을 골라 주세요.";
    }
    U.$$(".p-to").forEach(function (c) { c.onchange = reach; }); reach();
    $("#p-save").onclick = function () {
      var o = { vapidKey: $("#p-vapid").value.trim().replace(/\s+/g, ""), classIds: U.$$(".p-cls").filter(function (c) { return c.checked; }).map(function (c) { return c.value; }),
        auto: { lecture: $("#p-a-lec").checked, due: $("#p-a-due").checked, mock: $("#p-a-mock").checked }, dueHour: +$("#p-hour").value };
      if (o.vapidKey && !/^[A-Za-z0-9_-]{80,100}$/.test(o.vapidKey)) return U.toast("공개 키 모양이 아니에요. 키 쌍 글자 전체를 복사해 주세요");
      P.saveSettings(o).then(function () { U.toast("저장했어요"); pushData = null; renderPush(); }, function (e) { U.toast("저장 실패: " + e.message); });
    };
    function collect(kind) {
      var o = { kind: kind, title: $("#p-title").value.trim(), body: $("#p-body").value.trim(), url: $("#p-go").value, by: me.uid,
        classIds: kind === "test" ? [] : U.$$(".p-to").filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) };
      if (!o.title) { U.toast("제목을 써 주세요"); return null; }
      if (kind !== "test" && !o.classIds.length) { U.toast("받을 반을 골라 주세요"); return null; }
      return o;
    }
    function after(o) {
      U.toast(o.kind === "test" ? "선생님 기기로 보냈어요" : "보냈어요. 결과는 아래 표에 떠요");
      var stop = P.watchPush(o.id, function (x) { if (x.status !== "queued") { stop(); pushData = null; if (tab === "push") renderPush(); } });
      setTimeout(stop, 60000);
      pushData = null; renderPush();
    }
    $("#p-test").onclick = function () {
      if (!st.vapidKey) return U.toast("공개 키부터 넣어 주세요");
      if (!myOn) return U.toast("먼저 아래 「이 기기로 받기」를 눌러 주세요");
      var o = collect("test"); if (!o) return; P.send(o).then(after, function (e) { U.toast("못 보냈어요: " + e.message); });
    };
    $("#p-send").onclick = function () {
      var b = $("#p-send"), o = collect("manual"); if (!o) return;
      if (!b.getAttribute("data-armed")) { var r = pushReach(o.classIds); if (!r.students) return U.toast("고른 반에 아직 알림을 켠 학생이 없어요"); b.setAttribute("data-armed", "1"); b.textContent = "한 번 더 누르면 " + r.students + "명에게 보내요"; return; }
      b.disabled = true; P.send(o).then(after, function (e) { b.disabled = false; U.toast("못 보냈어요: " + e.message); });
    };
    if ($("#p-me-on")) $("#p-me-on").onclick = function () { P.enable(me).then(function () { U.toast("이 기기로 알림을 받아요"); pushData = null; renderPush(); }, function (e) { U.toast(e.message); }); };
    if ($("#p-me-off")) $("#p-me-off").onclick = function () { P.disable(me).then(function () { U.toast("이 기기 알림을 껐어요"); pushData = null; renderPush(); }); };
  }

  /* ---------- 질문 ---------- */
  var QTAGS = ["개념", "지문 이해", "선지 판단", "풀이 시간", "학습 방법", "기타"];
  function renderQna() {
    var list = questions.filter(function (q) { return qFilter === "all" || q.status === qFilter; });
    var h = '<div class="seg">' + [["open", "답변 기다림 " + openQ()], ["answered", "답변함"], ["all", "전체 " + questions.length]].map(function (x) {
      return '<button data-qf="' + x[0] + '" aria-pressed="' + (qFilter === x[0]) + '">' + x[1] + '</button>'; }).join("") + '</div>';
    h += list.length ? '<div class="list">' + list.map(function (q) {
      var st = stu(q.uid);
      var lecUrl = ""; lectures.forEach(function (l) { if (l.id === q.refId) lecUrl = l.videoUrl; });
      var vidId = KHS.player.videoId(lecUrl);
      var head = '<div class="small muted"><b style="color:var(--ink)">' + esc(st.name || q.name) + '</b> · ' + esc(cls(q.classId).name) + ' · ' + esc(q.refTitle || "자유 질문") + (q.qnum ? " · " + esc(q.qnum) + "번" : "") +
        (q.time != null ? ' · ' + (vidId ? '<a href="https://youtu.be/' + vidId + '?t=' + q.time + '" target="_blank" rel="noopener">▶ ' + KHS.player.fmtTime(q.time) + ' 장면</a>' : KHS.player.fmtTime(q.time) + ' 장면') : "") + ' · ' + U.fmtDate(q.at, true) + '</div>';
      var body = '<p class="q">' + esc(q.text) + '</p>' + (q.link ? '<p><a class="small" href="' + esc(q.link) + '" target="_blank" rel="noopener">첨부 사진 보기</a></p>' : "");
      if (q.status === "answered") {
        return '<div class="card qa">' + head + body + '<div class="a"><b>답변</b> <span class="tag">' + esc(q.answer.tag || "") + '</span><p>' + esc(q.answer.text) + '</p></div>' +
          '<p style="margin-top:10px">' + (q.faqId ? '<span class="pill done">모두의 질문에 공개됨</span>' : '<button class="btn small" data-pub="' + q.id + '">이름 빼고 모두에게 공개</button>') + '</p></div>';
      }
      return '<div class="card qa" data-qid="' + q.id + '">' + head + body +
        '<div class="field"><label>답변</label><textarea data-ans></textarea></div>' +
        '<div class="grid2"><div class="field"><label>질문 유형</label><select data-tag>' + QTAGS.map(function (t) { return "<option>" + t + "</option>"; }).join("") + '</select></div>' +
        '<div class="field"><label>&nbsp;</label><div class="checks"><label><input type="checkbox" data-faq> 이름 빼고 모두에게 공개</label></div></div></div>' +
        '<button class="btn primary small" data-answer>답변 등록</button></div>';
    }).join("") + '</div>' : '<div class="empty">' + (qFilter === "open" ? "기다리는 질문이 없어요." : "질문이 없어요.") + '</div>';
    h += '<p class="small muted" style="margin-top:14px">질문 유형은 학생에게는 보이지 않고, 데이터 탭에서 어떤 부분을 많이 묻는지 모아 보는 데 쓰여요.</p>';
    frame(h);
    U.$$("[data-qf]").forEach(function (b) { b.onclick = function () { qFilter = b.getAttribute("data-qf"); renderQna(); }; });
    function byId(id) { for (var i = 0; i < questions.length; i++) if (questions[i].id === id) return questions[i]; }
    function publish(q) {
      var f = { classIds: [q.classId], refTitle: q.refTitle || "", q: q.text, a: q.answer.text, tag: q.answer.tag, at: new Date().toISOString() };
      return S.saveFaq(f).then(function (saved) { q.faqId = saved.id; return S.saveQuestion(q); });
    }
    U.$$("[data-answer]").forEach(function (b) {
      b.onclick = function () {
        var el = b.parentNode, q = byId(el.getAttribute("data-qid"));
        var t = el.querySelector("[data-ans]").value.trim(); if (!t) return U.toast("답변을 써 주세요");
        q.answer = { text: t, tag: el.querySelector("[data-tag]").value, at: new Date().toISOString() }; q.status = "answered";
        b.disabled = true;
        S.saveQuestion(q).then(function () { return el.querySelector("[data-faq]").checked ? publish(q) : null; })
          .then(function () { U.toast("답변했어요"); return loadAll(); }).then(renderQna);
      };
    });
    U.$$("[data-pub]").forEach(function (b) { b.onclick = function () { publish(byId(b.getAttribute("data-pub"))).then(function () { U.toast("공개했어요"); return loadAll(); }).then(renderQna); }; });
  }

  /* ---------- 상담 ---------- */
  function renderTalk() {
    var unread = unreadThreads().map(function (t) { return t.uid; });
    var ts = threads.slice().sort(function (a, b) { var ua = unread.indexOf(a.uid) >= 0, ub = unread.indexOf(b.uid) >= 0; if (ua !== ub) return ua ? -1 : 1; return a.lastAt < b.lastAt ? 1 : -1; });
    var others = students.filter(function (s) { return s.status === "active" && !threads.some(function (t) { return t.uid === s.uid; }); });
    if (!talkUid && ts.length) talkUid = ts[0].uid;
    var h = '<div class="talk"><div class="talk-list">' + ts.map(function (t) {
      var st = stu(t.uid);
      return '<button data-tu="' + t.uid + '" aria-pressed="' + (t.uid === talkUid) + '"><b>' + esc(st.name || t.name) + '</b>' + (unread.indexOf(t.uid) >= 0 ? ' <i class="dot"></i>' : "") + (t.open ? ' <span class="pill progress">상담 신청</span>' : "") +
        '<span class="small muted">' + U.fmtDate(t.lastAt, true) + '</span></button>';
    }).join("") + (others.length ? '<div class="field" style="padding:0 12px"><label for="newt">먼저 말 걸기</label><select id="newt"><option value="">학생 선택</option>' + others.map(function (s) { return '<option value="' + s.uid + '">' + esc(s.name) + '</option>'; }).join("") + '</select></div>' : "") +
      '</div><div class="talk-main" id="tmain"></div></div>';
    frame(h);
    U.$$("[data-tu]").forEach(function (b) { b.onclick = function () { talkUid = b.getAttribute("data-tu"); renderTalk(); }; });
    if ($("#newt")) $("#newt").onchange = function () { if (this.value) { talkUid = this.value; renderTalk(); } };
    if (talkUid) openThread(talkUid);
    else $("#tmain").innerHTML = '<div class="empty">아직 상담 메시지가 없어요.</div>';
  }
  function openThread(uid) {
    var st = stu(uid), t = null; threads.forEach(function (x) { if (x.uid === uid) t = x; });
    var ms = messages.filter(function (m) { return m.uid === uid; });
    var box = $("#tmain");
    box.innerHTML = '<h2 style="font-size:1.2rem">' + esc(st.name) + ' <span class="small muted">' + esc(st.classIds.map(function (c) { return cls(c).name; }).join(", ")) + (st.parentPhone ? " · 학부모 " + esc(st.parentPhone) : "") + '</span></h2>' +
      '<div class="chat">' + (ms.length ? ms.map(function (m) {
        return '<div class="bubble ' + (m.from === "teacher" ? "me" : "them") + '">' + (m.kind === "request" ? '<div class="req-head">상담 신청 · ' + esc(m.topic) + (m.slots ? " · 희망 " + esc(m.slots) : "") + '</div>' : "") +
          '<p>' + esc(m.text) + '</p><span class="t">' + U.fmtDate(m.at, true) + '</span></div>';
      }).join("") : '<div class="empty">아직 주고받은 메시지가 없어요.</div>') + '</div>' +
      '<div class="field"><label for="treply">답장</label><textarea id="treply" placeholder="' + esc(U.callName(st.name)) + ', …"></textarea></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="tsend">보내기</button>' + (t && t.open ? '<button class="btn" id="tclose">상담 완료로 표시</button>' : "") + '</div>' +
      '<div class="field" style="margin-top:22px"><label for="tnote">상담 메모 <span class="small muted">(선생님만 봐요)</span></label><textarea id="tnote" placeholder="상담 내용, 약속한 것, 다음에 확인할 것"></textarea></div><button class="btn small" id="tnsave">메모 저장</button>';
    var c = box.querySelector(".chat"); if (c.lastElementChild) c.scrollTop = c.scrollHeight;
    S.getNote(uid).then(function (n) { if (n) $("#tnote").value = n.text; });
    var now = new Date().toISOString();
    if (t && t.lastFrom === "student" && (!t.teacherReadAt || t.teacherReadAt < t.lastAt)) { t.teacherReadAt = now; S.saveThread({ uid: uid, teacherReadAt: now }); }
    $("#tsend").onclick = function () {
      var text = $("#treply").value.trim(); if (!text) return U.toast("내용을 써 주세요");
      var at = new Date().toISOString();
      S.sendMessage({ uid: uid, from: "teacher", kind: "msg", text: text, at: at })
        .then(function () { return S.saveThread({ uid: uid, name: st.name, lastAt: at, lastFrom: "teacher", teacherReadAt: at }); })
        .then(function () { U.toast("보냈어요"); return loadAll(); }).then(renderTalk);
    };
    if ($("#tclose")) $("#tclose").onclick = function () { S.saveThread({ uid: uid, open: false }).then(loadAll).then(renderTalk); };
    $("#tnsave").onclick = function () { S.saveNote({ uid: uid, text: $("#tnote").value, at: new Date().toISOString() }).then(function () { U.toast("메모를 저장했어요"); }); };
  }

  /* ---------- 데이터 ---------- */
  function renderData() {
    var act = students.filter(function (s) { return s.status === "active"; });
    var now = Date.now();
    var dueA = assignments.filter(function (a) { return new Date(a.due) < now; });
    var need = 0, got = 0;
    dueA.forEach(function (a) { targets(a).forEach(function (st) { need++; if (U.subState(a, sub(a.id, st.uid)) === "done") got++; }); });
    var h = '<p class="small muted">2027년 한 해 동안 쌓이는 기록이에요. 마감이 지난 과제만 제출률에 넣어요.</p>' +
      '<div class="stats"><div class="stat"><b>' + act.length + '</b><span>수강 학생</span></div><div class="stat"><b>' + (need ? Math.round(got / need * 100) : 0) + '%</b><span>마감 과제 제출률</span></div>' +
      '<div class="stat"><b>' + questions.length + '</b><span>질문 (기다림 ' + openQ() + ')</span></div><div class="stat"><b>' + messages.filter(function (m) { return m.kind === "request"; }).length + '</b><span>상담 신청</span></div></div>';
    // 학생별
    h += '<h2 class="sec-title">학생별 기록</h2><div class="tw"><table><thead><tr><th>학생</th><th>반</th><th>제출률</th><th>첫 채점 평균</th><th>셀프해설</th><th>다 본 강의</th><th>강의 시청</th><th>자료 열람</th><th>질문</th><th>마지막 활동</th></tr></thead><tbody>' +
      act.map(function (st) {
        var mine = dueA.filter(function (a) { return targets(a).indexOf(st) >= 0; });
        var d = mine.filter(function (a) { return U.subState(a, sub(a.id, st.uid)) === "done"; }).length;
        var fs = [], selfN = 0, selfNeed = 0, last = "";
        allSubs.forEach(function (s) { if (s.uid !== st.uid) return; if (s.attempts && s.attempts.length) fs.push(s.attempts[0].score); var a = asg(s.aid); if (a && a.selfRequired) { selfNeed++; if (s.self) selfN++; } if ((s.updatedAt || s.doneAt || "") > last) last = s.updatedAt || s.doneAt; });
        var vs = views.filter(function (v) { return v.uid === st.uid; });
        vs.forEach(function (v) { if ((v.last || "") > last) last = v.last; });
        var qn = questions.filter(function (q) { return q.uid === st.uid; });
        qn.forEach(function (q) { if (q.at > last) last = q.at; });
        var rate = mine.length ? Math.round(d / mine.length * 100) : null;
        return '<tr><td>' + esc(st.name) + '</td><td>' + esc(st.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td>' +
          '<td class="num' + (rate != null && rate < 70 ? ' late' : '') + '">' + (rate == null ? "–" : rate + "%") + '</td><td class="num">' + (fs.length ? Math.round(fs.reduce(function (x, y) { return x + y; }, 0) / fs.length) : "–") + '</td>' +
          '<td class="num">' + (selfNeed ? selfN + "/" + selfNeed : "–") + '</td><td class="num">' + vs.filter(function (v) { return v.kind === "lec" && v.done; }).length + '</td>' +
          '<td class="num">' + Math.round(vs.reduce(function (x, v) { return x + (v.secs || 0); }, 0) / 60) + '분</td>' +
          '<td class="num">' + vs.filter(function (v) { return v.kind === "mat"; }).length + '</td><td class="num">' + qn.length + '</td><td>' + (last ? U.fmtDate(last, true) : "–") + '</td></tr>';
      }).join("") + '</tbody></table></div><p class="small muted" style="margin-top:6px">제출률 70% 아래는 빨간색이에요.</p>';
    // 영역별 오답률
    var area = {};
    allSubs.forEach(function (s) {
      var a = asg(s.aid); if (!a || a.type !== "omr" || !s.attempts || !s.attempts.length) return;
      a.items.forEach(function (it) { var k = it.area || "구분 없음"; area[k] = area[k] || { n: 0, w: 0 }; area[k].n++; if (s.attempts[0].wrong.indexOf(it.n) >= 0) area[k].w++; });
    });
    var ak = Object.keys(area);
    if (ak.length) h += '<h2 class="sec-title">영역별 첫 채점 오답률</h2><div class="tw"><table><thead><tr><th>영역</th><th>푼 문항 수</th><th style="width:50%">오답률</th></tr></thead><tbody>' +
      ak.map(function (k) { var p = Math.round(area[k].w / area[k].n * 100); return '<tr><td>' + esc(k) + '</td><td class="num">' + area[k].n + '</td><td><div class="bar"><i style="width:' + p + '%"></i></div> <span class="small">' + p + '%</span></td></tr>'; }).join("") + '</tbody></table></div>';
    // 질문 유형
    var tags = {};
    questions.forEach(function (q) { if (q.answer && q.answer.tag) tags[q.answer.tag] = (tags[q.answer.tag] || 0) + 1; });
    var tk = Object.keys(tags).sort(function (a, b) { return tags[b] - tags[a]; });
    if (tk.length) h += '<h2 class="sec-title">많이 묻는 유형</h2><div class="tw"><table><tbody>' + tk.map(function (k) { return '<tr><td>' + esc(k) + '</td><td class="num">' + tags[k] + '개</td></tr>'; }).join("") + '</tbody></table></div>';
    h += '<h2 class="sec-title">내려받기</h2><p class="small muted" style="margin-bottom:10px">엑셀이나 구글 시트에서 열 수 있는 CSV 파일이에요. 한 달에 한 번 받아 두면 백업도 돼요.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-csv="sub">채점 기록 (회차별)</button><button class="btn" data-csv="view">시청·열람 기록</button><button class="btn" data-csv="q">질문·답변</button><button class="btn" data-csv="msg">상담 메시지</button></div>';
    h += histSection();
    frame(h);
    bindHist();
    U.$$("[data-csv]").forEach(function (b) { b.onclick = function () { downloadCsv(b.getAttribute("data-csv")); }; });
  }

  /* ---------- 2026 기록 (지난 과제 관리 페이지·구글 시트에서 가져온 것) ---------- */
  var hist = null, histQ = "";
  function histKey(r) { return (r.className + "|" + r.name + "|" + r.type + "|" + r.detail).replace(/[\/.#$\[\]]/g, "_").slice(0, 300); }
  function parseHist(txt) {
    txt = txt.trim(); if (!txt) return [];
    if (txt.charAt(0) === "{" || txt.charAt(0) === "[") {
      var d = JSON.parse(txt), list = d.recs || d;
      return list.map(function (r) { return { className: r.className || "", name: r.name || "", type: r.type || "", detail: r.detail || "", submittedAt: r.submittedAt || "", summary: r.summary || "", source: r.source || "과제 관리" }; })
        .filter(function (r) { return r.name && r.type; });
    }
    // 구글 시트에서 복사한 줄: 제출시각 반 이름 과제종류 회차 상태 요약
    return txt.split(/\r?\n/).map(function (line) { return line.split("\t"); }).filter(function (c) { return c.length >= 5 && c[2] && c[0] !== "제출시각"; })
      .map(function (c) { return { submittedAt: c[0].replace(" ", "T").slice(0, 16), className: c[1], name: c[2], type: c[3], detail: c[4], summary: c[6] || c[5] || "", source: "구글 시트" }; });
  }
  function histSection() {
    var h = '<h2 class="sec-title">2026 기록</h2><p class="small muted">작년까지 카톡으로 받아 과제 관리 페이지와 구글 시트에 정리한 제출 기록이에요. 선생님만 봐요.</p>';
    if (hist === null) return h + '<div id="histbox"><p class="muted">불러오는 중…</p></div>';
    h += '<div id="histbox">';
    if (hist.length) {
      var q = histQ.toLowerCase(), shown = hist.filter(function (r) { return !q || (r.name + " " + r.className + " " + r.type + " " + r.detail).toLowerCase().indexOf(q) >= 0; });
      var byStu = {}; hist.forEach(function (r) { byStu[r.name] = (byStu[r.name] || 0) + 1; });
      h += '<div class="stats"><div class="stat"><b>' + hist.length + '</b><span>기록</span></div><div class="stat"><b>' + Object.keys(byStu).length + '</b><span>학생</span></div></div>' +
        '<div class="field" style="max-width:360px;margin-top:12px"><input type="search" id="hq" value="' + esc(histQ) + '" placeholder="이름·반·과제로 찾기"></div>' +
        '<div class="tw"><table><thead><tr><th>제출</th><th>반</th><th>이름</th><th>과제</th><th>결과</th></tr></thead><tbody>' +
        shown.slice(0, 300).map(function (r) { return '<tr><td>' + esc((r.submittedAt || "").slice(5, 16).replace("T", " ")) + '</td><td>' + esc(r.className) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.type + " " + r.detail) + '</td><td style="white-space:normal">' + esc(r.summary) + '</td></tr>'; }).join("") +
        '</tbody></table></div>' + (shown.length > 300 ? '<p class="small muted">앞의 300건만 보여요. 이름으로 찾아 보세요.</p>' : '');
    }
    h += '<details style="margin-top:14px"' + (hist.length ? '' : ' open') + '><summary style="cursor:pointer"><b>기록 가져오기</b></summary>' +
      '<ol class="small" style="margin:8px 0 8px 18px"><li>예전 <b>김현석 국어 과제 관리</b> 페이지를 열고 오른쪽 아래 <b>새 사이트로 옮길 기록 전체 복사</b>를 누르세요.</li><li>아래 칸에 붙여 넣고 <b>가져오기</b>를 누르세요. 구글 시트 \'제출기록\' 칸을 복사해 붙여도 돼요.</li><li>같은 기록은 한 번만 들어가요. 여러 번 해도 괜찮아요.</li></ol>' +
      '<textarea id="hpaste" style="min-height:120px" placeholder="여기에 붙여 넣기"></textarea><button class="btn primary" id="himp" style="margin-top:8px">가져오기</button></details></div>';
    return h;
  }
  function bindHist() {
    if (hist === null) { S.listHistory().then(function (l) { hist = l.sort(function (a, b) { return (b.submittedAt || "") < (a.submittedAt || "") ? -1 : 1; }); }, function () { hist = []; }).then(function () { if (tab === "data") renderData(); }); return; }
    if ($("#hq")) $("#hq").oninput = function () { histQ = this.value; var v = this.value, pos = this.selectionStart; renderData(); var e = $("#hq"); e.focus(); e.setSelectionRange(pos, pos); };
    $("#himp").onclick = function () {
      var list; try { list = parseHist($("#hpaste").value); } catch (e) { return U.toast("붙여 넣은 내용을 읽지 못했어요"); }
      if (!list.length) return U.toast("가져올 기록이 없어요");
      var btn = this; btn.disabled = true; btn.textContent = list.length + "건 저장 중…";
      list.forEach(function (r) { r.id = histKey(r); });
      S.saveHistory(list).then(function () { U.toast(list.length + "건을 가져왔어요"); hist = null; renderData(); }, function (e) { btn.disabled = false; btn.textContent = "가져오기"; U.toast("저장하지 못했어요: " + e.message); });
    };
  }
  function csvCell(v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function downloadCsv(kind) {
    var rows = [], name = "";
    function cn(st) { return st.classIds.map(function (c) { return cls(c).name; }).join("/"); }
    if (kind === "sub") {
      name = "채점기록"; rows.push(["학생", "반", "과제", "종류", "주차", "회차", "시각", "점수", "틀린 문항", "완료", "셀프해설", "논술 점수"]);
      allSubs.forEach(function (s) {
        var a = asg(s.aid) || { title: s.aid, type: "", week: "" }, st = stu(s.uid);
        if (s.attempts && s.attempts.length) s.attempts.forEach(function (t, i) { rows.push([st.name, cn(st), a.title, U.typeLabel[a.type] || a.type, a.week, i + 1, t.at, t.score, t.wrong.join(" "), s.done ? "Y" : "", s.self ? "Y" : "", ""]); });
        else rows.push([st.name, cn(st), a.title, U.typeLabel[a.type] || a.type, a.week, "", s.doneAt || "", "", "", s.done ? "Y" : "", "", s.feedback ? s.feedback.score : ""]);
      });
    } else if (kind === "view") {
      name = "시청열람기록"; rows.push(["학생", "반", "종류", "제목", "연 횟수", "처음", "마지막", "다 봄", "시청률(%)", "시청 시간(분)", "메모 수"]);
      views.forEach(function (v) {
        var st = stu(v.uid), t = ""; (v.kind === "lec" ? lectures : materials).forEach(function (x) { if (x.id === v.ref) t = x.title; });
        rows.push([st.name, cn(st), v.kind === "lec" ? "강의" : "자료", t || v.ref, v.count, v.first, v.last, v.done ? "Y" : "", v.pct != null ? v.pct : "", v.secs ? Math.round(v.secs / 60) : "", v.notes ? v.notes.length : ""]);
      });
    } else if (kind === "q") {
      name = "질문"; rows.push(["학생", "반", "대상", "문항", "질문", "시각", "유형", "답변", "답변 시각", "공개"]);
      questions.forEach(function (q) { var st = stu(q.uid); rows.push([st.name, cn(st), q.refTitle || "자유", q.qnum, q.text, q.at, q.answer ? q.answer.tag : "", q.answer ? q.answer.text : "", q.answer ? q.answer.at : "", q.faqId ? "Y" : ""]); });
    } else {
      name = "상담"; rows.push(["학생", "보낸 사람", "종류", "주제", "희망 시간", "내용", "시각"]);
      messages.forEach(function (m) { var st = stu(m.uid); rows.push([st.name, m.from === "teacher" ? "선생님" : "학생", m.kind === "request" ? "상담 신청" : "메시지", m.topic || "", m.slots || "", m.text, m.at]); });
    }
    var text = "﻿" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    var d = new Date(), fn = "김현석국어_" + name + "_" + d.getFullYear() + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2) + ".csv";
    try {
      var url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
      var a = document.createElement("a"); a.href = url; a.download = fn; document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      U.toast(fn + " · " + (rows.length - 1) + "줄");
    } catch (e) { U.copy(text).then(function () { U.toast("내려받기가 막혀서 내용을 복사했어요"); }); }
  }

  /* ---------- 학생 ---------- */
  function renderStudents() {
    var pend = students.filter(function (s) { return s.status === "pending"; });
    var act = students.filter(function (s) { return s.status !== "pending"; });
    function classChecks(s) {
      var sel = s.classIds.length ? s.classIds : (s.requestClass ? [s.requestClass] : []);
      return classes.map(function (c) { return '<label class="small"><input type="checkbox" data-cls="' + c.id + '"' + (sel.indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + '</label>'; }).join(" ");
    }
    var base = location.href.replace(/[^\/]*([?#].*)?$/, "");
    var inv = '<h2 class="sec-title">초대하기</h2><p class="small muted">반마다 초대 코드가 있어요. 문구를 복사해 카톡으로 보내면, 학생이 링크를 열어 로그인하는 순간 코드가 채워져 있고 바로 그 반에서 시작해요. 승인할 필요가 없어요. 코드가 밖으로 퍼졌으면 「코드 새로 만들기」를 누르세요.</p><div class="list">' +
      classes.map(function (c) {
        return '<div class="card" data-inv="' + c.id + '"><div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><b>' + esc(c.name) + '</b><span class="code">' + esc(c.code || "없음") + '</span><span style="flex:1"></span>' +
          '<button class="btn small" data-newcode>코드 새로 만들기</button><button class="btn small primary" data-inv-copy>초대 문구 복사</button></div><details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">문구 미리 보기</summary><pre class="msg" data-inv-msg></pre></details></div>';
      }).join("") + '</div>';
    var h = "";
    if (pend.length) {
      var withReq = pend.filter(function (s) { return s.requestClass; });
      h += '<h2 class="sec-title">승인 대기 ' + pend.length + '명</h2><p class="small muted">초대 코드를 넣은 학생은 반이 미리 골라져 있어요. 실명만 확인하고 승인하세요.</p>' +
        (withReq.length ? '<p style="margin:10px 0"><button class="btn primary small" id="approveAll">코드 넣은 ' + withReq.length + '명 모두 승인</button></p>' : "") + '<div class="list">' +
        pend.map(function (s) {
          return '<div class="card" data-uid="' + s.uid + '"><b>' + esc(s.name || "(이름 없음)") + '</b> <span class="small muted">' + esc(s.email || "") + '</span> ' +
            (s.requestClass ? '<span class="pill done">코드: ' + esc(cls(s.requestClass).name) + '</span>' : '<span class="pill none">코드 없음</span>') + (s.consentAt ? "" : ' <span class="pill progress">동의 전</span>') +
            '<div class="field"><label>이름 (실명)</label><input type="text" data-name value="' + esc(s.name || "") + '"></div><div class="checks">' + classChecks(s) + '</div>' +
            '<p style="margin-top:10px"><button class="btn primary small" data-approve>승인</button></p></div>';
        }).join("") + '</div>';
    }
    h += inv;
    var suOpt = { students: students, infos: infos, classes: classes, clsName: function (id) { return cls(id).name; }, appUrl: base + "app.html",
      save: function (f, doc) { var s = stu(f.uid); s.name = f.name; s.parentPhone = f.parentPhone; return S.saveUser(s).then(function () { return S.saveView(doc); }); },
      rerender: function () { loadAll().then(render); } };
    h += KHS.signup.teacherHtml(suOpt);
    h += '<h2 class="sec-title">학생 ' + act.filter(function (s) { return s.status === "active"; }).length + '명</h2><div class="tw"><table><thead><tr><th>이름</th><th>반</th><th>학부모 연락처</th><th>동의</th><th>상태</th><th></th></tr></thead><tbody>' +
      act.map(function (s) {
        return '<tr data-uid="' + s.uid + '"><td><input type="text" data-name value="' + esc(s.name) + '" style="min-width:90px"></td><td style="white-space:normal"><div class="checks">' + classChecks(s) + '</div></td>' +
          '<td><input type="tel" data-phone value="' + esc(s.parentPhone || "") + '" style="min-width:130px"></td>' +
          '<td>' + (s.consentAt ? U.fmtDate(s.consentAt) : '<span class="pill none">안 함</span>') + '</td>' +
          '<td><select data-status><option value="active"' + (s.status === "active" ? " selected" : "") + '>수강 중</option><option value="left"' + (s.status === "left" ? " selected" : "") + '>퇴원</option></select></td>' +
          '<td><button class="btn small" data-save>저장</button></td></tr>';
      }).join("") + '</tbody></table></div>';
    if (S.mode === "firebase") h += '<p class="small muted" style="margin-top:10px">초대 코드를 넣은 학생은 바로 위 목록에 들어와요. 코드 없이 로그인만 한 학생은 승인 대기에 나타나요.</p>';
    frame((KHS.roster ? '<p style="margin-bottom:12px"><button class="btn small" id="rsback">‹ 학생 명단</button></p>' : "") + h);
    if ($("#rsback")) $("#rsback").onclick = function () { manage = false; render(); window.scrollTo(0, 0); };
    KHS.signup.teacherBind(suOpt);
    function collect(el, s) {
      s.name = el.querySelector("[data-name]").value.trim() || s.name;
      s.classIds = U.$$("[data-cls]", el).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute("data-cls"); });
      var ph = el.querySelector("[data-phone]"); if (ph) s.parentPhone = ph.value.trim();
      var stt = el.querySelector("[data-status]"); if (stt) s.status = stt.value;
      return s;
    }
    function byUid(uid) { for (var i = 0; i < students.length; i++) if (students[i].uid === uid) return students[i]; return null; }
    function inviteText(c) {
      return "[김현석 국어] " + c.name + " 초대\n\n아래 링크를 누르고 '구글로 시작하기' → 구글 계정 고르기 → " + (KHS.signup.on() ? "내 정보 적기 → " : "") + "끝!\n" + base + "app.html?code=" + (c.code || "") + "\n\n카톡에서 누르면 사파리·크롬으로 넘어가요. 안 넘어가면 ⋯ → 다른 브라우저로 열기\n(초대 코드: " + (c.code || "") + ")";
    }
    U.$$("[data-inv]").forEach(function (el) {
      var c = cls(el.getAttribute("data-inv"));
      el.querySelector("[data-inv-msg]").textContent = inviteText(c);
      el.querySelector("[data-inv-copy]").onclick = function () { U.copy(inviteText(c)).then(function (ok) { U.toast(ok ? "초대 문구를 복사했어요" : "복사하지 못했어요"); }); };
      el.querySelector("[data-newcode]").onclick = function () {
        var b = this;
        if (!b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "한 번 더 누르면 바뀜 (이전 코드는 못 씀)"; return; }
        var old = c.code; c.code = newCode();
        S.saveClass(c).then(function () { return Promise.all([old ? S.deleteJoin(old.toUpperCase()).catch(function () { }) : null, S.saveJoin(c.code, { classId: c.id, name: c.name })]); })
          .then(function () { U.toast("새 코드: " + c.code + " (이전 코드는 이제 안 돼요)"); return loadAll(); }).then(render);
      };
    });
    if ($("#approveAll")) $("#approveAll").onclick = function () {
      var list = pend.filter(function (s) { return s.requestClass; });
      Promise.all(list.map(function (s) {
        var el = $('[data-uid="' + s.uid + '"]'); collect(el, s);
        if (!s.classIds.length) s.classIds = [s.requestClass];
        s.status = "active"; return S.saveUser(s);
      })).then(function () { U.toast(list.length + "명 승인했어요"); return loadAll(); }).then(render);
    };
    U.$$("[data-approve]").forEach(function (b) {
      b.onclick = function () {
        var el = b.closest ? b.closest("[data-uid]") : b.parentNode.parentNode;
        var s = collect(el, byUid(el.getAttribute("data-uid")));
        if (!s.classIds.length) return U.toast("반을 골라 주세요");
        s.status = "active";
        S.saveUser(s).then(function () { U.toast(s.name + " 승인"); return loadAll(); }).then(render);
      };
    });
    U.$$("[data-save]").forEach(function (b) {
      b.onclick = function () {
        var el = b.parentNode.parentNode;
        var s = collect(el, byUid(el.getAttribute("data-uid")));
        S.saveUser(s).then(function () { U.toast("저장했어요"); return loadAll(); }).then(render);
      };
    });
  }

  /* ---------- 학부모 리포트 ---------- */
  var repAsk = false;
  function reportOf(cid, week) { // 그 반의 리포트 글 만드는 함수들. 화면은 그리지 않는다
    var c0 = repClass, w0 = repWeek, r; repClass = cid; repWeek = week || null; repAsk = true;
    try { r = renderReport() || null; if (r) { r.week = repWeek; r.cls = cls(cid).name; var c1 = repClass, w1 = repWeek, f = r.text; r.text = function (st, cmt) { var a = repClass, b = repWeek; repClass = c1; repWeek = w1; try { return f(st, cmt); } finally { repClass = a; repWeek = b; } }; } }
    finally { repAsk = false; repClass = c0; repWeek = w0; }
    return r;
  }
  function renderReport() {
    if (!repClass && classes.length) repClass = classes[0].id;
    var weeks = [];
    assignments.forEach(function (a) { if (a.week && a.classIds.indexOf(repClass) >= 0 && weeks.indexOf(a.week) < 0) weeks.push(a.week); });
    if (!repWeek || weeks.indexOf(repWeek) < 0) repWeek = weeks[0] || "";
    var list = assignments.filter(function (a) { return a.week === repWeek && a.classIds.indexOf(repClass) >= 0; }).reverse();
    var studs = students.filter(function (s) { return s.status === "active" && s.classIds.indexOf(repClass) >= 0; });
    var h = '<div class="grid2" style="max-width:640px"><div class="field"><label for="rc">반</label><select id="rc">' + classes.map(function (c) { return '<option value="' + c.id + '"' + (c.id === repClass ? " selected" : "") + '>' + esc(c.name) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="rw">주차</label><select id="rw">' + weeks.map(function (w) { return '<option' + (w === repWeek ? " selected" : "") + '>' + esc(w) + '</option>'; }).join("") + '</select></div></div>';
    if (repAsk && (!list.length || !studs.length)) return null;
    if (!list.length || !studs.length) { frame(h + '<div class="empty">이 반·주차에 과제나 학생이 없어요.</div>'); bindRep(); return; }
    h += '<p class="small muted">학생마다 한마디를 쓰면 리포트에 붙어요. 복사해서 학부모님께 문자나 카톡으로 보내세요.</p><div class="list">' +
      studs.map(function (st) {
        return '<div class="card" data-uid="' + st.uid + '"><b>' + esc(st.name) + '</b> <span class="small muted">' + esc(st.parentPhone || "연락처 없음") + '</span>' +
          '<pre class="msg" data-msg></pre><div class="field"><label>선생님 한마디</label><input type="text" data-cmt placeholder="예: 문학 〈보기〉 문항이 좋아졌어요. 독서 시간 배분만 잡으면 됩니다."></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" data-draft>한마디 초안 쓰기</button><button class="btn small primary" data-copy>이 리포트 복사</button></div></div>';
      }).join("") + '</div><p style="margin-top:12px"><button class="btn primary" id="copyAll">전체 복사</button></p>';
    if (!repAsk) { frame(h); bindRep(); }
    // 이 주차의 7일: 가장 늦은 마감일까지
    var endD = new Date(Math.max.apply(null, list.map(function (a) { return +new Date(a.due); }))); if (endD > new Date()) endD = new Date();
    var startD = new Date(endD); startD.setDate(startD.getDate() - 6);
    var k0 = U.ymd(startD), k1 = U.ymd(endD);
    function stats(st) {
      var vs = views.filter(function (v) { return v.uid === st.uid; }), ss = allSubs.filter(function (x) { return x.uid === st.uid; });
      var days = U.studyDays(vs, ss, questions.filter(function (q) { return q.uid === st.uid; }));
      var dn = Object.keys(days).filter(function (k) { return k >= k0 && k <= k1; }).length, mins = 0;
      vs.forEach(function (v) { if (v.kind !== "lec") return; Object.keys(v.days || {}).forEach(function (k) { if (k >= k0 && k <= k1) mins += (v.days[k] || 0) / 60; }); });
      var omr = ss.filter(function (x) { var a = asg(x.aid); return a && a.type === "omr" && x.attempts && x.attempts.length && U.ymd(x.attempts[0].at) <= k1; })
        .sort(function (x, y) { return new Date(x.attempts[0].at) - new Date(y.attempts[0].at); });
      var trend = omr.slice(-4).map(function (x) { return x.attempts[0].score; });
      var area = {}, risk = 0, wrong = 0, reviewed = 0;
      omr.forEach(function (x) {
        var a = asg(x.aid), t0 = x.attempts[0], inWeek = list.indexOf(a) >= 0;
        U.itemsOf(a, x.opt).forEach(function (it, i) {
          var k = it.area || "공통", w = t0.wrong.indexOf(it.n) >= 0;
          area[k] = area[k] || [0, 0]; area[k][1]++; if (!w) area[k][0]++;
          if (inWeek && w) { wrong++; if (x.review && x.review[it.n]) reviewed++; if ((t0.conf || [])[i] === "o") risk++; }
        });
      });
      var ar = Object.keys(area).filter(function (k) { return area[k][1] >= 5; }).map(function (k) { return [k, Math.round(area[k][0] / area[k][1] * 100)]; }).sort(function (x, y) { return x[1] - y[1]; });
      return { days: dn, streak: U.streak(days), mins: Math.round(mins), trend: trend, weak: ar.length > 1 ? ar[0] : null, strong: ar.length > 1 ? ar[ar.length - 1] : null, risk: risk, wrong: wrong, reviewed: reviewed };
    }
    function draft(st) {
      var x = stats(st), n = U.callName(st.name).replace(/[아야]$/, ""), parts = [];
      if (x.days >= 5) parts.push("이번 주 " + x.days + "일 동안 꾸준히 공부했어요");
      else if (x.days >= 3) parts.push("이번 주 " + x.days + "일 공부했어요. 하루이틀만 더 늘리면 좋겠어요");
      else parts.push("이번 주 공부한 날이 " + x.days + "일로 적어서 다음 주는 매일 과제 하나씩 열도록 챙길게요");
      if (x.trend.length >= 2) { var d = x.trend[x.trend.length - 1] - x.trend[x.trend.length - 2];
        parts.push(d > 0 ? "첫 채점 점수가 " + d + "점 올랐어요" : d < 0 ? "첫 채점 점수가 조금 내려가서 다음 주에 원인을 같이 보겠습니다" : "점수는 지난번과 같아요"); }
      if (x.weak) parts.push(x.weak[0] + " 영역(정답률 " + x.weak[1] + "%)을 집중해서 보완하겠습니다");
      if (x.risk) parts.push("확신하고 틀린 문항이 " + x.risk + "개 있어 근거 찾는 연습을 시키고 있어요");
      return n + " 학생, " + parts.join(". ") + ".";
    }
    function text(st, cmt) {
      var done = 0, lines = [], miss = [], x = stats(st);
      list.forEach(function (a) {
        var s = sub(a.id, st.uid), state = U.subState(a, s);
        if (state === "done") done++; else miss.push(a.title);
        if (a.type === "omr" && s && s.attempts && s.attempts.length) {
          var f = U.firstScore(s), l = U.lastScore(s);
          lines.push("· " + a.title + ": 첫 채점 " + f + "점" + (l !== f ? " → 최종 " + l + "점" : "") + (a.selfRequired ? (s.self ? ", 셀프해설지 작성" : ", 셀프해설지 미작성") : ""));
        } else if (a.type === "essay" && s && s.done) {
          lines.push("· " + a.title + ": 제출" + (s.feedback ? " (" + s.feedback.score + "점)" : ""));
        } else if (state === "done") lines.push("· " + a.title + ": 완료");
      });
      var t = "[김현석 국어 · " + repWeek + " 리포트]\n" + st.name + " 학생 · " + cls(repClass).name + "\n\n";
      t += "■ 학습 습관\n· 공부한 날 " + x.days + "/7일 (" + U.fmtDate(startD) + "~" + U.fmtDate(endD) + ")" + (x.streak >= 3 && k1 === U.ymd(new Date()) ? " · 지금 " + x.streak + "일 연속" : "") + "\n· 강의 시청 " + x.mins + "분\n";
      t += "\n■ 과제 " + done + "/" + list.length + " 완료\n";
      if (lines.length) t += lines.join("\n") + "\n";
      if (miss.length) t += "· 미완료: " + miss.join(", ") + "\n";
      if (x.wrong) t += "· 틀린 문항 " + x.wrong + "개 중 오답노트 복습 " + x.reviewed + "개" + (x.risk ? " (확신하고 틀린 문항 " + x.risk + "개)" : "") + "\n";
      if (x.trend.length >= 2 || x.weak) {
        t += "\n■ 성적 흐름\n";
        if (x.trend.length >= 2) t += "· 최근 첫 채점 점수: " + x.trend.join(" → ") + "\n";
        if (x.weak) t += "· 강한 영역 " + x.strong[0] + " " + x.strong[1] + "% · 보완할 영역 " + x.weak[0] + " " + x.weak[1] + "%\n";
      }
      if (cmt) t += "\n선생님 한마디: " + cmt + "\n";
      return t;
    }
    if (repAsk) return { text: text, draft: draft, stats: stats, list: list };
    U.$$("[data-uid]").forEach(function (el) {
      var st = null; students.forEach(function (x) { if (x.uid === el.getAttribute("data-uid")) st = x; });
      var pre = el.querySelector("[data-msg]"), inp = el.querySelector("[data-cmt]");
      function upd() { pre.textContent = text(st, inp.value.trim()); }
      inp.oninput = upd; upd();
      el.querySelector("[data-draft]").onclick = function () { inp.value = draft(st); upd(); inp.focus(); };
      el.querySelector("[data-copy]").onclick = function () { U.copy(pre.textContent).then(function (ok) { U.toast(ok ? "복사했어요" : "복사하지 못했어요"); }); };
    });
    $("#copyAll").onclick = function () {
      U.copy(U.$$("[data-msg]").map(function (p) { return p.textContent; }).join("\n────────\n")).then(function (ok) { U.toast(ok ? "전체 복사했어요" : "복사하지 못했어요"); });
    };
  }
  function bindRep() {
    $("#rc").onchange = function () { repClass = this.value; repWeek = null; renderReport(); };
    var rw = $("#rw"); if (rw) rw.onchange = function () { repWeek = this.value; renderReport(); };
  }

  /* ---------- 시작 ---------- */
  function renderLogin() {
    var h = '<div class="login">' + U.compo() + '<h1>선생님 화면</h1><p class="lead">오늘 챙길 일 · 과제 현황 · 학생</p><div class="card">';
    h += S.mode === "firebase" ? '<button class="btn primary" style="width:100%" id="g">구글 계정으로 로그인</button>' + U.inAppNotice() :
      '<p><b>데모 모드</b> · 예시 데이터로 선생님 화면을 봅니다.</p><button class="btn primary" style="width:100%;margin-top:10px" id="d">선생님으로 들어가기</button>';
    h += '</div></div>';
    root.innerHTML = h;
    if ($("#g")) $("#g").onclick = function () { S.signIn().catch(function (e) { U.toast(e.message); }); };
    if ($("#d")) $("#d").onclick = function () { S.demoLogin("t1"); };
  }
  if (S.mode === "demo") {
    var bn = document.createElement("div"); bn.className = "demo-banner";
    bn.innerHTML = '데모 모드 · 예시 데이터입니다. <button id="reset">처음 상태로</button>';
    document.body.insertBefore(bn, root);
    $("#reset").onclick = function () { S.resetDemo().then(function () { location.reload(); }); };
  }
  S.init().then(function () {
    S.onAuth(function (u) {
      me = u;
      if (!u) return renderLogin();
      if (u.role !== "teacher") { if (S.mode === "demo") return renderLogin(); root.innerHTML = '<div class="login"><div class="card">선생님 계정이 아니에요. <a href="app.html">학생 화면으로</a></div></div>'; return; }
      loadAll().then(render).catch(function (e) { root.innerHTML = '<div class="login"><div class="card">불러오지 못했어요: ' + esc(e.message) + '</div></div>'; });
    });
  }).catch(function (e) { root.innerHTML = '<div class="login"><div class="card">시작하지 못했어요: ' + esc(e.message) + '</div></div>'; });
})();
