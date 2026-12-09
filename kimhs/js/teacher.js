/* 선생님 대시보드 */
(function () {
  var S = KHS.store, U = KHS.u, $ = U.$, esc = U.esc;
  var me = null, classes = [], students = [], assignments = [], allSubs = [];
  var tab = "status", selAid = null, editId = null, repClass = null, repWeek = null;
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

  function loadAll() {
    return Promise.all([S.listClasses(), S.listUsers(), S.listAssignments(null), S.listAllSubmissions(), S.listLectures(null), S.listMaterials(null),
      S.listAllViews(), S.listAllQuestions(), S.listFaq(null), S.listAllMessages(), S.listThreads(), S.listAllNotices()]).then(function (r) {
      notices = r[11].sort(function (a, b) { return (b.start || "") < (a.start || "") ? -1 : 1; });
      classes = r[0]; students = r[1].sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      assignments = r[2].sort(function (a, b) { return new Date(b.due) - new Date(a.due); });
      allSubs = r[3];
      lectures = r[4].sort(function (a, b) { return a.series === b.series ? (a.order || 0) - (b.order || 0) : (a.series < b.series ? -1 : 1); });
      materials = r[5].sort(function (a, b) { return a.kind === b.kind ? (a.order || 0) - (b.order || 0) : (a.kind < b.kind ? -1 : 1); });
      views = r[6]; questions = r[7].sort(function (a, b) { return a.at < b.at ? 1 : -1; }); faq = r[8];
      messages = r[9].sort(function (a, b) { return a.at < b.at ? -1 : 1; }); threads = r[10];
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
      '<main class="wrap"><div class="tabs" role="tablist">' + tb("status", "제출 현황") + tb("assign", "과제") + tb("learn", "강의·자료") + tb("news", "공지") + tb("qna", "질문" + (openQ() ? " " + openQ() : "")) +
      tb("talk", "상담" + (unreadThreads().length ? " " + unreadThreads().length : "")) + tb("students", "학생" + (pend ? " · 승인 대기 " + pend : "")) + tb("report", "학부모 리포트") + tb("data", "데이터") + '</div>' + body + '</main>';
    $("#out").onclick = function () { S.signOut(); };
    U.$$(".tabs button").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-t"); editId = null; learnEdit = null; nEdit = null; render(); }; });
  }
  function openQ() { return questions.filter(function (q) { return q.status === "open"; }).length; }
  function unreadThreads() { return threads.filter(function (t) { return t.lastFrom === "student" && (!t.teacherReadAt || t.teacherReadAt < t.lastAt); }); }
  function stu(uid) { for (var i = 0; i < students.length; i++) if (students[i].uid === uid) return students[i]; return { uid: uid, name: "(알 수 없음)", classIds: [] }; }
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
  function render() {
    if (!classes.length) {
      frame('<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.2rem">처음 설정</h2><p style="margin-top:8px">아직 반이 없어요. 기본 반 3개를 만들까요? (이름은 나중에 바꿀 수 있어요)</p><ul>' +
        DEFAULT_CLASSES.map(function (c) { return '<li>' + esc(c.name) + ' · ' + esc(c.schedule) + '</li>'; }).join("") +
        '</ul><button class="btn primary" id="mkc">반 3개 만들기</button></div>');
      $("#mkc").onclick = function () { Promise.all(DEFAULT_CLASSES.map(function (c) { return S.saveClass(c); })).then(loadAll).then(render); };
      return;
    }
    if (tab === "status") return renderStatus();
    if (tab === "assign") return renderAssign();
    if (tab === "students") return renderStudents();
    if (tab === "learn") return renderLearn();
    if (tab === "news") return renderNews();
    if (tab === "qna") return renderQna();
    if (tab === "talk") return renderTalk();
    if (tab === "data") return renderData();
    return renderReport();
  }

  /* ---------- 제출 현황 ---------- */
  function renderStatus() {
    if (!assignments.length) return frame('<div class="empty">등록한 과제가 없어요. "과제" 탭에서 만들어 주세요.</div>');
    var a = asg(selAid);
    var opts = assignments.map(function (x) { return '<option value="' + x.id + '"' + (x.id === selAid ? " selected" : "") + '>' + esc(x.title) + ' · ' + U.fmtDate(x.due) + '</option>'; }).join("");
    var order = {}; classes.forEach(function (c, i) { order[c.id] = i; });
    var tg = targets(a).sort(function (x, y) { var d = order[firstClassOf(a, x)] - order[firstClassOf(a, y)]; return d || (x.name < y.name ? -1 : 1); });
    var done = 0, prog = 0, firsts = [], wrongCount = {}, attempted = 0;
    var rows = tg.map(function (st) {
      var s = sub(a.id, st.uid), state = U.subState(a, s);
      if (state === "done") done++; else if (state === "progress") prog++;
      if (s && s.attempts && s.attempts.length) {
        attempted++; firsts.push(s.attempts[0].score);
        s.attempts[0].wrong.forEach(function (n) { wrongCount[n] = (wrongCount[n] || 0) + 1; });
      }
      var pill = state === "done" ? '<span class="pill done">완료</span>' : state === "progress" ? '<span class="pill progress">진행 중</span>' : '<span class="pill none">미제출</span>';
      var extra = "";
      if (a.type === "omr") {
        extra = '<td class="num">' + (U.firstScore(s) != null ? U.firstScore(s) : "–") + '</td><td class="num">' + (U.lastScore(s) != null ? U.lastScore(s) : "–") + '</td><td class="num">' + (s && s.attempts ? s.attempts.length : 0) + '</td>' +
          (a.selfRequired ? '<td>' + (s && s.self ? "작성" : "–") + '</td>' : "");
      } else if (a.type === "essay") {
        extra = '<td class="num">' + (s && s.essay ? s.essay.chars + "자" : "–") + '</td><td>' + (s && s.feedback ? esc(s.feedback.score) + "점" : (s && s.done ? '<button class="btn small" data-grade="' + st.uid + '">첨삭</button>' : "–")) + '</td>';
      }
      return '<tr><td>' + esc(cls(firstClassOf(a, st)).name) + '</td><td>' + esc(st.name) + '</td><td>' + pill + '</td>' + extra + '<td>' + (s && s.doneAt ? U.fmtDate(s.doneAt, true) : "") + '</td></tr>';
    }).join("");
    var head = '<th>반</th><th>학생</th><th>상태</th>' +
      (a.type === "omr" ? '<th>첫 점수</th><th>최종</th><th>채점</th>' + (a.selfRequired ? '<th>셀프해설</th>' : "") : a.type === "essay" ? '<th>분량</th><th>첨삭</th>' : "") + '<th>제출 시각</th>';
    var avg = firsts.length ? Math.round(firsts.reduce(function (x, y) { return x + y; }, 0) / firsts.length) : null;
    var h = '<div class="field" style="max-width:520px"><label for="selA">과제</label><select id="selA">' + opts + '</select></div>' +
      '<div class="stats"><div class="stat"><b>' + done + '/' + tg.length + '</b><span>제출 완료 (' + (tg.length ? Math.round(done / tg.length * 100) : 0) + '%)</span></div>' +
      '<div class="stat"><b>' + prog + '</b><span>진행 중</span></div><div class="stat"><b>' + (tg.length - done - prog) + '</b><span>미제출</span></div>' +
      '<div class="stat"><b>' + (avg != null ? avg : "–") + '</b><span>첫 채점 평균</span></div></div>';
    h += '<div class="tw"><table><thead><tr>' + head + '</tr></thead><tbody>' + (rows || '<tr><td colspan="9">대상 학생이 없어요</td></tr>') + '</tbody></table></div>';
    if (a.type === "omr" && attempted) {
      var top = Object.keys(wrongCount).map(function (n) { return { n: +n, c: wrongCount[n] }; }).sort(function (x, y) { return y.c - x.c || x.n - y.n; }).slice(0, 5);
      h += '<h2 class="sec-title">첫 채점에서 많이 틀린 문항</h2><div class="tw"><table><thead><tr><th>문항</th><th>영역</th><th>틀린 학생</th><th style="width:40%">오답률</th></tr></thead><tbody>' +
        top.map(function (t) {
          var it = a.items[t.n - 1] || {}; var pct = Math.round(t.c / attempted * 100);
          return '<tr><td>' + t.n + '번</td><td>' + esc(it.area || "") + '</td><td class="num">' + t.c + '/' + attempted + '명</td><td><div class="bar"><i style="width:' + pct + '%"></i></div> <span class="small">' + pct + '%</span></td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    var late = tg.filter(function (st) { return U.subState(a, sub(a.id, st.uid)) !== "done"; });
    h += '<h2 class="sec-title">미제출 독촉 문구 (' + late.length + '명)</h2>' +
      '<div class="field"><label for="tpl">문구 틀</label><span class="hint">(이름)은 성을 뺀 이름에 아/야를 붙여 넣고, (과제명)은 과제 제목으로 바꿔요.</span><input type="text" id="tpl" value="' + esc(remindTpl) + '"></div>' +
      '<pre class="msg" id="remind"></pre><button class="btn primary" id="copyR"' + (late.length ? "" : " disabled") + '>독촉 문구 모두 복사</button>' +
      '<p class="small muted" style="margin-top:6px">1단계에서는 복사해서 카톡으로 보내요. 알림 자동 발송은 다음 단계에서 붙여요.</p>';
    h += '<div id="gradebox"></div>';
    frame(h);
    $("#selA").onchange = function () { selAid = this.value; renderStatus(); };
    function fillRemind() {
      $("#remind").textContent = late.length ? late.map(function (st) {
        return "[" + st.name + "] " + remindTpl.replace(/\(이름\)/g, U.callName(st.name)).replace(/\(과제명\)/g, a.title);
      }).join("\n") : "미제출 학생이 없어요.";
    }
    fillRemind();
    $("#tpl").oninput = function () { remindTpl = this.value; try { localStorage.setItem("khs-remind", remindTpl); } catch (e) { /* 무시 */ } fillRemind(); };
    $("#copyR").onclick = function () { U.copy($("#remind").textContent).then(function (ok) { U.toast(ok ? "복사했어요" : "복사하지 못했어요. 직접 선택해 복사해 주세요."); }); };
    U.$$("[data-grade]").forEach(function (b) { b.onclick = function () { openGrade(a, b.getAttribute("data-grade")); }; });
  }
  function openGrade(a, uid) {
    var s = sub(a.id, uid), st = null;
    students.forEach(function (x) { if (x.uid === uid) st = x; });
    var box = $("#gradebox");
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
      return '<tr><td><span class="tag">' + U.typeLabel[a.type] + '</span>' + esc(a.title) + '</td><td>' + esc(a.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td><td>' + U.fmtDate(a.due, true) + '</td><td class="num">' + done + '/' + tg.length + '</td>' +
        '<td><button class="btn small" data-edit="' + a.id + '">수정</button></td></tr>';
    }).join("");
    frame('<p style="margin-bottom:12px"><button class="btn primary" id="new">새 과제 만들기</button></p>' +
      '<div class="tw"><table><thead><tr><th>과제</th><th>반</th><th>마감</th><th>완료</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">과제가 없어요</td></tr>') + '</tbody></table></div>');
    $("#new").onclick = function () { editId = ""; render(); };
    U.$$("[data-edit]").forEach(function (b) { b.onclick = function () { editId = b.getAttribute("data-edit"); render(); }; });
  }
  function toLocalInput(iso) {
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
    var a = editId ? asg(editId) : { title: "", type: "omr", classIds: [], week: "", due: null, items: [], maxAttempts: 3, cooldownMin: 10, selfRequired: false, files: [], videoUrl: "", note: "", minChars: 0 };
    var h = '<div class="card narrow" style="margin:0 auto"><h2 style="font-size:1.3rem">' + (editId ? "과제 수정" : "새 과제") + '</h2>' +
      '<div class="field"><label for="f-title">제목 <span class="req">*</span></label><input type="text" id="f-title" value="' + esc(a.title) + '" placeholder="예: 1월 2주차 주간과제"></div>' +
      '<div class="grid2"><div class="field"><label for="f-type">종류</label><select id="f-type">' +
      ["omr", "video", "essay", "material"].map(function (t) { return '<option value="' + t + '"' + (a.type === t ? " selected" : "") + '>' + U.typeLabel[t] + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="f-week">주차</label><input type="text" id="f-week" value="' + esc(a.week || "") + '" placeholder="예: 1월 2주차"></div></div>' +
      '<div class="field"><label>반 <span class="req">*</span></label><div class="checks">' + classes.map(function (c) {
        return '<label><input type="checkbox" class="f-cls" value="' + c.id + '"' + (a.classIds.indexOf(c.id) >= 0 ? " checked" : "") + '> ' + esc(c.name) + '</label>';
      }).join("") + '</div></div>' +
      '<div class="field"><label for="f-due">마감</label><input type="datetime-local" id="f-due" value="' + toLocalInput(a.due) + '"></div>' +
      '<div id="omr-fields"><div class="field"><label for="f-key">정답 <span class="req">*</span></label><span class="hint">번호 순서대로 1~5를 띄어 쓰거나 붙여 쓰세요. 예: 3142523145</span>' +
      '<input type="text" id="f-key" value="' + esc(a.items.map(function (i) { return i.answer; }).join("")) + '"></div>' +
      '<div class="field"><label for="f-area">영역 구분</label><span class="hint">예: 독서:1-17, 문학:18-34 (비우면 구분 없음)</span><input type="text" id="f-area" value="' + esc(a.items.length ? areasText(a.items) : "") + '"></div>' +
      '<div class="grid2"><div class="field"><label for="f-max">최대 채점 횟수</label><input type="number" id="f-max" min="1" max="10" value="' + (a.maxAttempts || 3) + '"></div>' +
      '<div class="field"><label for="f-cool">채점 사이 대기(분)</label><input type="number" id="f-cool" min="0" max="120" value="' + (a.cooldownMin == null ? 10 : a.cooldownMin) + '"></div></div>' +
      '<div class="checks"><label><input type="checkbox" id="f-self"' + (a.selfRequired ? " checked" : "") + '> 셀프해설지를 써야 제출 완료</label></div>' +
      '<div class="field"><label for="f-sol">해설 강의</label><span class="hint">채점이 끝나면 틀렸던 문항 옆에 해설 장면 바로가기가 생겨요</span><select id="f-sol"><option value="">없음</option>' +
      lectures.map(function (l) { return '<option value="' + l.id + '"' + (a.sol && a.sol.lid === l.id ? " selected" : "") + '>' + esc(l.series + " · " + l.title) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="f-soltimes">문항별 해설 시각</label><span class="hint">한 줄에 하나: 문항번호 시각 (예: 14 23:10)</span><textarea id="f-soltimes" placeholder="1 02:15&#10;14 23:10">' +
      esc(a.sol && a.sol.times ? Object.keys(a.sol.times).sort(function (x, y) { return x - y; }).map(function (n) { return n + " " + KHS.player.fmtTime(a.sol.times[n]); }).join("\n") : "") + '</textarea></div></div>' +
      '<div id="essay-fields"><div class="field"><label for="f-min">최소 글자 수</label><input type="number" id="f-min" min="0" value="' + (a.minChars || 0) + '"></div></div>' +
      '<div class="field"><label for="f-video">영상 링크 (유튜브)</label><span class="hint">유튜브에 \'일부 공개\'로 올린 영상 주소를 붙여 넣으세요.</span><input type="url" id="f-video" value="' + esc(a.videoUrl || "") + '"></div>' +
      '<div class="field"><label for="f-files">자료 링크</label><span class="hint">한 줄에 하나: 이름 | 주소. 채점이 끝난 뒤에만 보여 줄 자료(해설지)는 끝에 | 완료후</span>' +
      '<textarea id="f-files" placeholder="문제지 PDF | https://...&#10;해설지 PDF | https://... | 완료후">' + esc((a.files || []).map(function (f) { return f.name + " | " + f.url + (f.afterDone ? " | 완료후" : ""); }).join("\n")) + '</textarea></div>' +
      '<div class="field"><label for="f-note">학생에게 보일 안내</label><textarea id="f-note">' + esc(a.note || "") + '</textarea></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primary" id="f-save">저장</button><button class="btn" id="f-cancel">취소</button>' +
      (editId ? '<span class="sp" style="flex:1"></span><button class="btn danger" id="f-del">삭제</button>' : "") + '</div></div>';
    frame(h);
    function sync() { var t = $("#f-type").value; $("#omr-fields").hidden = t !== "omr"; $("#essay-fields").hidden = t !== "essay"; }
    $("#f-type").onchange = sync; sync();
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
      var na = { id: a.id, title: title, type: t, classIds: cids, week: $("#f-week").value.trim(), due: new Date($("#f-due").value).toISOString(),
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
        for (var i = 0; i < key.length; i++) na.items.push({ n: i + 1, answer: +key.charAt(i), area: areaMap[i + 1] || "" });
        na.maxAttempts = +$("#f-max").value || 3; na.cooldownMin = +$("#f-cool").value || 0; na.selfRequired = $("#f-self").checked;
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
      if (t === "essay") na.minChars = +$("#f-min").value || 0;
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
  function lecDetail(l) {
    var vs = views.filter(function (v) { return v.kind === "lec" && v.ref === l.id; });
    return '<tr class="detail-row"><td colspan="5"><div class="vrow">' + lecTargets(l).map(function (st) {
      var v = null; vs.forEach(function (x) { if (x.uid === st.uid) v = x; });
      var p = v ? (v.pct != null ? v.pct : v.done ? 100 : 0) : 0;
      return '<span class="chip' + (p >= 90 ? '" aria-pressed="true' : '') + '">' + esc(st.name) + ' ' + p + '%' + (v && v.notes && v.notes.length ? ' · 메모 ' + v.notes.length : '') + '</span>';
    }).join("") + '</div><p class="small muted" style="margin-top:6px">시청률은 영상에서 실제로 재생된 구간 기준이에요. 90%를 넘으면 자동으로 \'다 봄\'이 돼요.</p></td></tr>';
  }
  function renderLearn() {
    if (learnEdit) return renderLearnForm();
    var h = '<p style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn primary" id="nl">강의 올리기</button><button class="btn" id="nm">자료 올리기</button></p>' +
      '<p class="small muted" style="margin-bottom:16px">영상은 유튜브에 \'일부 공개\'로, 교재·PDF는 구글 드라이브에 올린 뒤 링크를 붙여 넣어요. 링크를 아는 학생만 볼 수 있고, 저장 공간 비용이 들지 않아요.</p>';
    h += '<h2 class="sec-title">강의 ' + lectures.length + '개</h2><div class="tw"><table><thead><tr><th>시리즈</th><th>강의</th><th>반</th><th>다 본 학생</th><th></th></tr></thead><tbody>' +
      (lectures.map(function (l) {
        return '<tr><td>' + esc(l.series) + '</td><td style="white-space:normal">' + esc(l.title) + (l.videoUrl ? "" : ' <span class="pill none">영상 없음</span>') + '</td><td>' + esc(l.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td>' +
          '<td class="num">' + viewStat("lec", l) + '</td><td style="white-space:nowrap"><button class="btn small" data-ld="' + l.id + '">학생별</button> <button class="btn small" data-le="lec|' + l.id + '">수정</button></td></tr>' +
          (openLec === l.id ? lecDetail(l) : "");
      }).join("") || '<tr><td colspan="5">강의가 없어요</td></tr>') + '</tbody></table></div>';
    h += '<h2 class="sec-title">자료 ' + materials.length + '개</h2><div class="tw"><table><thead><tr><th>분류</th><th>자료</th><th>반</th><th>연 학생</th><th></th></tr></thead><tbody>' +
      (materials.map(function (m) {
        return '<tr><td>' + esc(m.kind) + '</td><td style="white-space:normal">' + esc(m.title) + '</td><td>' + esc(m.classIds.map(function (c) { return cls(c).name; }).join(", ")) + '</td>' +
          '<td class="num">' + viewStat("mat", m) + '</td><td><button class="btn small" data-le="mat|' + m.id + '">수정</button></td></tr>';
      }).join("") || '<tr><td colspan="5">자료가 없어요</td></tr>') + '</tbody></table></div>';
    frame(h);
    $("#nl").onclick = function () { learnEdit = { kind: "lec", id: "" }; render(); };
    $("#nm").onclick = function () { learnEdit = { kind: "mat", id: "" }; render(); };
    U.$$("[data-le]").forEach(function (b) { b.onclick = function () { var p = b.getAttribute("data-le").split("|"); learnEdit = { kind: p[0], id: p[1] }; render(); }; });
    U.$$("[data-ld]").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-ld"); openLec = openLec === id ? null : id; renderLearn(); }; });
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
    if (isL) h += '<div class="field"><label for="l-url">유튜브 링크</label><span class="hint">유튜브 스튜디오에서 \'일부 공개\'로 올린 영상 주소</span><input type="url" id="l-url" value="' + esc(o.videoUrl) + '"></div>' +
      '<div class="field"><label for="l-min">길이(분)</label><input type="number" id="l-min" value="' + esc(o.minutes) + '"></div>' +
      '<div class="field"><label for="l-ch">목차</label><span class="hint">한 줄에 하나: 05:30 화자와 정서 — 학생이 눌러서 그 장면으로 이동해요</span><textarea id="l-ch" placeholder="00:00 도입&#10;05:30 화자와 정서&#10;18:20 기출 적용">' + esc(o.chapters || "") + '</textarea></div>' +
      '<div class="field"><label for="l-files">함께 볼 자료</label><span class="hint">한 줄에 하나: 이름 | 주소</span><textarea id="l-files">' + esc((o.files || []).map(function (f) { return f.name + " | " + f.url; }).join("\n")) + '</textarea></div>';
    else h += '<div class="field"><label for="l-url">파일 링크 <span class="req">*</span></label><span class="hint">구글 드라이브 파일 → 공유 → \'링크가 있는 모든 사용자\' 보기 권한 → 링크 복사</span><input type="url" id="l-url" value="' + esc(o.url) + '"></div>';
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
    $("#l-save").onclick = function () {
      var n = { title: $("#l-title").value.trim(), order: +$("#l-order").value || 0, note: $("#l-note").value.trim(), at: o.at || new Date().toISOString(),
        classIds: U.$$(".l-cls").filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) };
      if (o.id) n.id = o.id;
      n[group] = $("#l-group").value.trim() || (isL ? "강의" : "자료");
      if (!n.title) return U.toast("제목을 써 주세요");
      if (!n.classIds.length) return U.toast("반을 하나 이상 고르세요");
      if (isL) {
        n.videoUrl = $("#l-url").value.trim(); n.minutes = +$("#l-min").value || 0; n.files = [];
        n.chapters = $("#l-ch").value.trim();
        var badCh = n.chapters.split("\n").filter(function (x) { return x.trim() && !/^((\d{1,2}:)?\d{1,2}:\d{2})\s*\S/.test(x.trim()); });
        if (badCh.length) return U.toast("목차 줄을 확인해 주세요: " + badCh[0].slice(0, 20));
        if (n.videoUrl && !U.youtubeEmbed(n.videoUrl)) return U.toast("유튜브 주소를 확인해 주세요");
        $("#l-files").value.split("\n").forEach(function (line) { var p = line.split("|").map(function (x) { return x.trim(); }); if (p[0] && p[1]) n.files.push({ name: p[0], url: p[1] }); });
      } else {
        n.url = $("#l-url").value.trim(); if (!n.url) return U.toast("파일 링크를 붙여 넣어 주세요");
      }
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
          '<td style="white-space:nowrap"><button class="btn small" data-np="' + n.id + '">재생</button> <button class="btn small" data-ne="' + n.id + '">수정</button></td></tr>';
      }).join("") || '<tr><td colspan="6">아직 쓴 공지가 없어요</td></tr>') + '</tbody></table></div>';
    frame(h);
    $("#nnew").onclick = function () { nEdit = { id: "" }; render(); };
    if ($("#nplay")) $("#nplay").onclick = function () { KHS.notices.play(KHS.notices.active(notices), 0); };
    U.$$("[data-np]").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-np"); KHS.notices.play(notices.filter(function (n) { return n.id === id; }), 0); }; });
    U.$$("[data-ne]").forEach(function (b) { b.onclick = function () { nEdit = { id: b.getAttribute("data-ne") }; render(); }; });
  }
  function renderNewsForm() {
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
      '<label><input type="checkbox" id="n-pop"' + (o.popup ? " checked" : "") + '> 바로 띄우기 (처음 들어올 때 한 번 저절로 열림)</label></div>' +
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
      S.saveNotice(n).then(function () { U.toast("저장했어요"); nEdit = null; return loadAll(); }).then(render);
    };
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
    frame(h);
    U.$$("[data-csv]").forEach(function (b) { b.onclick = function () { downloadCsv(b.getAttribute("data-csv")); }; });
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
    h += '<h2 class="sec-title">학생 ' + act.filter(function (s) { return s.status === "active"; }).length + '명</h2><div class="tw"><table><thead><tr><th>이름</th><th>반</th><th>학부모 연락처</th><th>동의</th><th>상태</th><th></th></tr></thead><tbody>' +
      act.map(function (s) {
        return '<tr data-uid="' + s.uid + '"><td><input type="text" data-name value="' + esc(s.name) + '" style="min-width:90px"></td><td style="white-space:normal"><div class="checks">' + classChecks(s) + '</div></td>' +
          '<td><input type="tel" data-phone value="' + esc(s.parentPhone || "") + '" style="min-width:130px"></td>' +
          '<td>' + (s.consentAt ? U.fmtDate(s.consentAt) : '<span class="pill none">안 함</span>') + '</td>' +
          '<td><select data-status><option value="active"' + (s.status === "active" ? " selected" : "") + '>수강 중</option><option value="left"' + (s.status === "left" ? " selected" : "") + '>퇴원</option></select></td>' +
          '<td><button class="btn small" data-save>저장</button></td></tr>';
      }).join("") + '</tbody></table></div>';
    if (S.mode === "firebase") h += '<p class="small muted" style="margin-top:10px">초대 코드를 넣은 학생은 바로 위 목록에 들어와요. 코드 없이 로그인만 한 학생은 승인 대기에 나타나요.</p>';
    frame(h);
    function collect(el, s) {
      s.name = el.querySelector("[data-name]").value.trim() || s.name;
      s.classIds = U.$$("[data-cls]", el).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute("data-cls"); });
      var ph = el.querySelector("[data-phone]"); if (ph) s.parentPhone = ph.value.trim();
      var stt = el.querySelector("[data-status]"); if (stt) s.status = stt.value;
      return s;
    }
    function byUid(uid) { for (var i = 0; i < students.length; i++) if (students[i].uid === uid) return students[i]; return null; }
    function inviteText(c) {
      return "[김현석 국어] " + c.name + " 초대\n\n아래 링크를 사파리나 크롬에서 열고 구글 계정으로 로그인하세요.\n" + base + "app.html?code=" + (c.code || "") + "\n\n초대 코드: " + (c.code || "") + " (자동으로 채워져요)\n이름 쓰고 동의하면 바로 과제와 강의가 열려요.\n\n카톡에서 열면 로그인이 안 돼요. ⋯ 메뉴 → 다른 브라우저로 열기\n처음 쓰는 법: " + base + "help.html";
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
  function renderReport() {
    if (!repClass && classes.length) repClass = classes[0].id;
    var weeks = [];
    assignments.forEach(function (a) { if (a.week && a.classIds.indexOf(repClass) >= 0 && weeks.indexOf(a.week) < 0) weeks.push(a.week); });
    if (!repWeek || weeks.indexOf(repWeek) < 0) repWeek = weeks[0] || "";
    var list = assignments.filter(function (a) { return a.week === repWeek && a.classIds.indexOf(repClass) >= 0; }).reverse();
    var studs = students.filter(function (s) { return s.status === "active" && s.classIds.indexOf(repClass) >= 0; });
    var h = '<div class="grid2" style="max-width:640px"><div class="field"><label for="rc">반</label><select id="rc">' + classes.map(function (c) { return '<option value="' + c.id + '"' + (c.id === repClass ? " selected" : "") + '>' + esc(c.name) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label for="rw">주차</label><select id="rw">' + weeks.map(function (w) { return '<option' + (w === repWeek ? " selected" : "") + '>' + esc(w) + '</option>'; }).join("") + '</select></div></div>';
    if (!list.length || !studs.length) { frame(h + '<div class="empty">이 반·주차에 과제나 학생이 없어요.</div>'); bindRep(); return; }
    h += '<p class="small muted">학생마다 한마디를 쓰면 리포트에 붙어요. 복사해서 학부모님께 문자나 카톡으로 보내세요.</p><div class="list">' +
      studs.map(function (st) {
        return '<div class="card" data-uid="' + st.uid + '"><b>' + esc(st.name) + '</b> <span class="small muted">' + esc(st.parentPhone || "연락처 없음") + '</span>' +
          '<pre class="msg" data-msg></pre><div class="field"><label>선생님 한마디</label><input type="text" data-cmt placeholder="예: 문학 〈보기〉 문항이 좋아졌어요. 독서 시간 배분만 잡으면 됩니다."></div>' +
          '<button class="btn small" data-copy>이 리포트 복사</button></div>';
      }).join("") + '</div><p style="margin-top:12px"><button class="btn primary" id="copyAll">전체 복사</button></p>';
    frame(h); bindRep();
    function text(st, cmt) {
      var done = 0, lines = [], miss = [];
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
      var t = "[김현석 국어 · " + repWeek + " 리포트]\n" + st.name + " 학생 · " + cls(repClass).name + "\n\n과제 " + done + "/" + list.length + " 완료\n";
      if (lines.length) t += lines.join("\n") + "\n";
      if (miss.length) t += "· 미완료: " + miss.join(", ") + "\n";
      if (cmt) t += "\n선생님 한마디: " + cmt + "\n";
      return t;
    }
    U.$$("[data-uid]").forEach(function (el) {
      var st = null; students.forEach(function (x) { if (x.uid === el.getAttribute("data-uid")) st = x; });
      var pre = el.querySelector("[data-msg]"), inp = el.querySelector("[data-cmt]");
      function upd() { pre.textContent = text(st, inp.value.trim()); }
      inp.oninput = upd; upd();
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
    var h = '<div class="login">' + U.compo() + '<h1>선생님 화면</h1><p class="lead">제출 현황 · 과제 · 강의·자료 · 질문 · 상담 · 데이터</p><div class="card">';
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
