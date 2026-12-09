/* 화면 공통 도우미 (ES5) */
(function () {
  var U = {};
  U.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  U.fmtDate = function (iso, withTime) {
    if (!iso) return "";
    var d = new Date(iso);
    var s = (d.getMonth() + 1) + "/" + d.getDate() + "(" + WD[d.getDay()] + ")";
    if (withTime) s += " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    return s;
  };
  U.dday = function (iso) {
    var due = new Date(iso), now = new Date();
    var ms = due - now;
    if (ms < 0) return { label: "마감 지남", cls: "late" };
    var h = Math.floor(ms / 3600000);
    if (h < 24) return { label: h + "시간 남음", cls: "soon" };
    return { label: "D-" + Math.ceil(ms / 86400000), cls: "" };
  };
  // 성을 뺀 이름 + 아/야 (받침 있으면 아)
  U.callName = function (full) {
    var n = String(full || "").trim();
    var given = n.length >= 3 ? n.slice(1) : n;
    var last = given.charCodeAt(given.length - 1);
    var batchim = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;
    return given + (batchim ? "아" : "야");
  };
  // 학생 앱 주소 (과제·강의·자료로 바로 가는 링크)
  U.appUrl = function (q) { return location.href.replace(/[^\/]*([?#].*)?$/, "") + "app.html" + (q ? "?" + q : ""); };
  // 카톡 보내기: 휴대폰이면 공유 창(카카오톡 → 단톡방 선택), 컴퓨터면 문구를 복사해 붙여 넣기
  U.share = function (text, url) {
    var full = text + (url ? "\n" + url : "");
    var mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ""));
    if (mobile && navigator.share) {
      return navigator.share({ text: full }).then(function () { return "shared"; }, function (e) { return e && e.name === "AbortError" ? "cancel" : U.copy(full).then(function (ok) { U.toast(ok ? "복사했어요. 카톡 단톡방에 붙여 넣으세요" : "복사하지 못했어요"); return "copied"; }); });
    }
    return U.copy(full).then(function (ok) { U.toast(ok ? "복사했어요. 카톡 단톡방에 붙여 넣으세요" : "복사하지 못했어요"); return "copied"; });
  };

  /* ---------- 온라인 자동 출결 ----------
     한 주(월~일)마다: 그 주에 마감인 과제를 다 냈으면 출석(○),
     일부만 냈거나 과제는 못 냈어도 강의·채점·질문 활동이 있으면 부분(△), 아무것도 없으면 결석(✕).
     그 주에 낼 과제도 활동도 없으면 빈칸(–). 가입하기 전 주는 셈하지 않는다. */
  function ymdL(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  /* 제작기가 만든 OMR·셀프해설지 html에서 과제 정보를 꺼낸다 (window.__BAKED_ASGN__) */
  U.siteBase = "https://saenarachild-crypto.github.io/korean-class/";
  function bakedJson(html) {
    var i = html.indexOf("window.__BAKED_ASGN__"); if (i < 0) return null;
    var j = html.indexOf("{", i), depth = 0, str = null, esc0 = false;
    for (var k = j; k < html.length; k++) {
      var c = html.charAt(k);
      if (str) { if (esc0) esc0 = false; else if (c === "\\") esc0 = true; else if (c === str) str = null; continue; }
      if (c === '"' || c === "'") str = c; else if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) return JSON.parse(html.slice(j, k + 1)); }
    }
    return null;
  }
  function areaOf(label) { return /독서/.test(label) && !/문학/.test(label) ? "독서" : /문학/.test(label) && !/독서/.test(label) ? "문학" : "공통"; }
  U.parseOmrHtml = function (html, url) {
    var d = bakedJson(html); if (!d) throw new Error("이 파일에서 정답 정보를 찾지 못했어요");
    var stem = (url.split("/").pop() || "").replace(/\.html?(\?.*)?$/, ""), items = [], o = { id: stem, src: url, files: [], readings: [], opt: null, timeLimit: 0, maxAttempts: 3, cooldownMin: 10, selfRequired: false, note: "" };
    if (d.sectionA) { // 주간과제·미니모의고사 OMR
      var A = d.sectionA, B = d.sectionB && d.sectionB.answers && d.sectionB.answers.length ? d.sectionB : null;
      [A].concat(B ? [B] : []).forEach(function (sec) {
        var ar = areaOf(sec.label || ""); if (sec === A && B && ar === "공통") ar = "독서"; if (sec === B && ar === "공통") ar = "문학";
        sec.answers.forEach(function (ans, i) { var it = { n: items.length + 1, answer: ans, area: ar }; if ((sec.startNum || 1) + i !== it.n) it.ln = (sec.startNum || 1) + i; items.push(it); });
      });
      if (d.sectionB && d.sectionB.variants) { o.opt = { start: d.sectionB.startNum || 35, sets: {} }; for (var vk in d.sectionB.variants) { var v = d.sectionB.variants[vk]; if (v.answers) o.opt.sets[v.name || vk] = v.answers; } }
      o.title = d.title; o.note = (d.subTitle || "").replace(/\s*·?\s*제출 기한[^·]*$/, "");
      o.maxAttempts = d.maxAttempts || 3; o.cooldownMin = d.cooldownMin == null ? 10 : d.cooldownMin;
      (d.requiredReadings || []).forEach(function (r) { o.readings.push({ qRange: r.qRange || "", title: r.title || "" }); });
      var tm = /(\d+)분/.exec(d.subTitle || ""); if (tm && items.length <= 20) o.timeLimit = +tm[1];
      if (d.problemLink) o.files.push({ name: d.problemLinkLabel || "문제지 PDF", url: d.problemLink });
      if (d.solutionLink) o.files.push({ name: "해설지 PDF", url: d.solutionLink, afterDone: true });
    } else if (d.questions) { // 마침내 시뮬 셀프해설지
      var lit = /소설|시가|현대시|고전 ?시|수필|극|갈래|문학/;
      var areaByQ = {}; (d.passages || []).forEach(function (p) { (p.qs || []).forEach(function (n) { areaByQ[p.sec + n] = p.sec === "c" ? (lit.test(p.field || "") ? "문학" : "독서") : ""; }); if (p.sec === "c") o.readings.push({ qRange: (p.label || "").replace(/[\[\]]/g, ""), title: (p.field ? p.field + " · " : "") + (p.title || "") }); });
      (d.questions.c || []).forEach(function (q) { items.push({ n: items.length + 1, answer: q.a, area: areaByQ["c" + q.n] || "공통" }); });
      var h = d.questions.h || [], e = d.questions.e || [];
      if (h.length && e.length) o.opt = { start: (h[0].n || 35), sets: { "화법과 작문": h.map(function (q) { return q.a; }), "언어와 매체": e.map(function (q) { return q.a; }) } };
      o.title = d.title; o.selfRequired = true; o.cooldownMin = 0; o.maxAttempts = 3;
      o.files.push({ name: "셀프해설지 (원래 양식)", url: url, afterDone: true });
    } else throw new Error("알 수 없는 OMR 형식이에요");
    o.items = items; return o;
  };
  U.confMark = { o: "○", t: "△", x: "✕" }; U.confName = { o: "확실", t: "애매", x: "모름" };
  U.weekStart = function (d) { d = new Date(d); var w = (d.getDay() + 6) % 7; d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - w); return d; };
  U.weeks = function (n) { var out = [], s = U.weekStart(new Date()); for (var i = n - 1; i >= 0; i--) { var a = new Date(s); a.setDate(a.getDate() - 7 * i); var e = new Date(a); e.setDate(e.getDate() + 7); out.push({ start: a, end: e, label: (a.getMonth() + 1) + "/" + a.getDate() }); } return out; };
  // o: { student, assignments(그 학생 반 과제), sub(aid)→제출, views(그 학생 것), questions(그 학생 것), weeks }
  U.attendance = function (o) {
    var st = o.student, joined = st.joinedAt ? U.weekStart(st.joinedAt) : null;
    return o.weeks.map(function (w) {
      var r = { label: w.label, start: w.start, req: 0, done: 0, mins: 0, acts: 0, status: "none" };
      if (joined && w.end <= joined) { r.status = "before"; return r; }
      o.assignments.forEach(function (a) {
        var d = new Date(a.due); if (d < w.start || d >= w.end) return;
        if (st.joinedAt && d < new Date(st.joinedAt)) return;
        r.req++; var s = o.sub(a.id); if (U.subState(a, s) === "done") r.done++;
      });
      var from = ymdL(w.start), to = ymdL(new Date(w.end - 1));
      (o.views || []).forEach(function (v) {
        var days = v.days || {};
        Object.keys(days).forEach(function (k) { if (k >= from && k <= to) { r.acts++; if (v.kind === "lec") r.mins += days[k] > 5 ? days[k] / 60 : 0; } });
      });
      o.assignments.forEach(function (a) { var s = o.sub(a.id); ((s && s.attempts) || []).forEach(function (t) { var d = new Date(t.at); if (d >= w.start && d < w.end) r.acts++; }); });
      (o.questions || []).forEach(function (q) { var d = new Date(q.at); if (d >= w.start && d < w.end) r.acts++; });
      r.mins = Math.round(r.mins);
      var future = w.start > new Date();
      if (r.req && r.done === r.req) r.status = "o";
      else if (r.done || r.acts) r.status = "t";
      else if (r.req && !future && (w.end <= new Date() || r.req)) r.status = new Date() < w.end ? "wait" : "x";
      return r;
    });
  };
  U.attMark = { o: "○", t: "△", x: "✕", none: "–", before: "", wait: "·" };
  U.attName = { o: "출석", t: "부분", x: "결석", none: "과제 없음", before: "가입 전", wait: "진행 중" };
  U.copy = function (text) {
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px"; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta); return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  };
  U.toast = function (msg) {
    var t = U.$("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.className = "show";
    clearTimeout(U._tt); U._tt = setTimeout(function () { t.className = ""; }, 2400);
  };
  U.typeLabel = { omr: "OMR", video: "영상 강의", essay: "논술 답안", material: "자료" };
  // 채점: 정답 개수와 틀린 번호
  // 채점할 문항: 공통 + 고른 선택과목(화작·언매)
  U.itemsOf = function (a, choice) {
    var list = (a.items || []).slice();
    if (a.opt && choice && a.opt.sets[choice]) a.opt.sets[choice].forEach(function (ans, i) { list.push({ n: list.length + 1, ln: a.opt.start + i, answer: ans, area: choice }); });
    return list;
  };
  U.grade = function (a, answers, items) {
    items = items || a.items; var wrong = [];
    for (var i = 0; i < items.length; i++) if (answers[i] !== items[i].answer) wrong.push(items[i].n);
    return { wrong: wrong, score: Math.round((items.length - wrong.length) / items.length * 100) };
  };
  // 제출 상태: 'none' | 'progress' | 'done'
  U.subState = function (a, s) {
    if (!s) return "none";
    if (s.done) return "done";
    if ((s.attempts && s.attempts.length) || s.essay || s.watched) return "progress";
    return "none";
  };
  U.firstScore = function (s) { return s && s.attempts && s.attempts.length ? s.attempts[0].score : null; };
  U.lastScore = function (s) { return s && s.attempts && s.attempts.length ? s.attempts[s.attempts.length - 1].score : null; };
  U.youtubeEmbed = function (url) {
    if (!url) return "";
    var m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
    return m ? "https://www.youtube-nocookie.com/embed/" + m[1] + "?rel=0" : "";
  };
  // 로고: 파란 원 + 빨간 점 + 먹선
  U.mark = function () { return ''; };
  // 과제 종류별 도형: OMR 원, 영상 삼각형, 논술 사각형, 자료 반원
  U.shape = function (type, done) {
    var c = done ? "#e9ecff" : { omr: "#5b86ff", video: "#ff5b4f", essay: "#ffcf4a", material: "#e9ecff" }[type] || "#e9ecff";
    var f = done ? "none" : c, st = done ? ' stroke="#e9ecff" stroke-width="2"' : "";
    if (type === "video") return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21 L12 3 L21 21z" fill="' + f + '"' + st + '/></svg>';
    if (type === "essay") return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" fill="' + f + '"' + st + '/></svg>';
    if (type === "material") return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 18 A10 10 0 0 1 22 18z" fill="' + f + '"' + st + '/></svg>';
    return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="' + f + '"' + st + '/></svg>';
  };
  // 로그인 화면 구성: 원·선·삼각형
  U.compo = function () {
    return '<div class="eyebrow"><i></i><span class="mono muted">2027 수능 국어 · 인문 논술 · 약술 논술</span></div>';
  };
  // 카카오톡·인스타그램 등 앱 안 브라우저: 구글 로그인이 막힘 → 외부 브라우저로 열기 안내
  U.inApp = function () { return /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(navigator.userAgent || ""); };
  U.inAppNotice = function () {
    if (!U.inApp()) return "";
    var url = location.href, kakao = /KAKAOTALK/i.test(navigator.userAgent);
    var ext = kakao ? "kakaotalk://web/openExternal?url=" + encodeURIComponent(url) : "";
    return '<div class="card" style="margin-top:16px;border-color:var(--tertiary)"><b>앱 안 브라우저에서는 구글 로그인이 안 돼요</b>' +
      '<p class="small muted" style="margin-top:6px">사파리나 크롬으로 열어 주세요. 카카오톡이면 오른쪽 아래 ⋯ 메뉴 → \'다른 브라우저로 열기\'를 누르면 돼요.</p>' +
      (ext ? '<a class="btn primary" style="width:100%;margin-top:10px" href="' + ext + '">사파리·크롬으로 열기</a>' : "") + '</div>';
  };
  window.onerror = function (msg) {
    var b = document.getElementById("errbar");
    if (b) { b.textContent = "화면에 오류가 생겼어요. 새로 고침해도 안 되면 선생님께 이 문구를 캡처해 보내 주세요: " + msg; b.hidden = false; }
  };
  window.KHS = window.KHS || {};
  window.KHS.u = U;
})();
