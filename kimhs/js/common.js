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
  function bakedJson(html, marker) {
    var i = html.indexOf(marker || "window.__BAKED_ASGN__"); if (i < 0) return null;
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
    var stem = (url.split("/").pop() || "").replace(/\.html?(\?.*)?$/, "");
    var y = bakedJson(html, "var OMR = ");
    if (y && y.items && y.items.length && y.items[0].blanks) { // 약술 논술 OMR
      return { id: stem, src: url, type: "yaksul", title: "약술 논술 " + y.round + "회", yitems: y.items, ymax: y.max || 100, essayPts: y.essayPts || 0, essayDesc: y.essayDesc || "",
        files: [], readings: [], opt: null, timeLimit: 0, maxAttempts: 3, cooldownMin: 5, selfRequired: false, note: y.items.map(function (it) { return it.univ; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(" · ") + " 유형" };
    }
    var d = bakedJson(html); if (!d) throw new Error("이 파일에서 정답 정보를 찾지 못했어요");
    var items = [], o = { id: stem, src: url, files: [], readings: [], opt: null, timeLimit: 0, maxAttempts: 3, cooldownMin: 10, selfRequired: false, note: "" };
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
      o.selfPlan = { passages: (d.passages || []).map(function (p) { return { id: p.id, label: p.label, sec: p.sec, kind: p.kind, field: p.field, title: p.title, qs: p.qs, note: p.note || "", ebs: p.ebs || "", works: p.works }; }),
        qinfo: { c: (d.questions.c || []).map(function (q) { return { n: q.n, t: q.t, d: q.d, p: q.p }; }), h: (d.questions.h || []).map(function (q) { return { n: q.n, t: q.t, d: q.d, p: q.p }; }), e: (d.questions.e || []).map(function (q) { return { n: q.n, t: q.t, d: q.d, p: q.p }; }) } };
      o.files.push({ name: "셀프해설지 (원래 양식)", url: url, afterDone: true });
    } else throw new Error("알 수 없는 OMR 형식이에요");
    o.items = items; return o;
  };
  /* 약술 논술 채점 (예전 약술 논술 OMR 공통 스크립트와 같은 규칙)
     accept 정답, alt[{accept,pts}] 감점 인정, partial 부분 정답(선생님 확인), grp 묶음(모두 맞아야 점수),
     set 순서 무관 묶음, dep 앞 칸이 맞아야 인정, keepHyphen, limit 글자 수(띄어쓰기 제외, 넘으면 2점 감점), essay 서술형(선생님 채점),
     문항 score {mode:'count', table} → 맞힌 칸 수로 점수 */
  U.yNorm = function (str, keepHyphen) {
    var s = String(str || "").replace(/^\s+|\s+$/g, "").toLowerCase();
    s = s.replace(/[‐-―－・·‧\/]/g, "-").replace(/\s+/g, "").replace(/[\[\]\(\)\{\}<>《》「」『』.,'"“”‘’:;!?~…·]/g, "");
    if (!keepHyphen) s = s.replace(/-/g, "");
    return s;
  };
  function yIn(list, v, kh) { if (!list || !v) return false; for (var i = 0; i < list.length; i++) if (U.yNorm(list[i], kh) === v) return true; return false; }
  U.ySlots = function (items) { var n = 0; items.forEach(function (it) { n += it.blanks.length; }); return n; };
  U.yAutoMax = function (a) { return Math.round(((a.ymax || 100) - (a.essayPts || 0)) * 10) / 10; };
  U.yGrade = function (items, answers) {
    var correct = 0, graded = 0, pts = 0, wrongs = [], partials = [], base = 0, byItem = [];
    items.forEach(function (it) {
      var n = it.blanks.length, ok = [], got = [], used = {}, k;
      for (k = 0; k < n; k++) {
        var b = it.blanks[k]; ok.push(null); got.push(0);
        if (b.essay) continue;
        var raw = answers[base + k], v = U.yNorm(raw, !!b.keepHyphen);
        var hit = !!v && yIn(b.accept, v, !!b.keepHyphen);
        var over = hit && b.limit && String(raw || "").replace(/\s+/g, "").length > b.limit;
        if (over) hit = false;
        if (hit && b.dep != null && !ok[b.dep]) hit = false;
        if (hit && b.set) { used[b.set] = used[b.set] || {}; if (used[b.set][v]) hit = false; else used[b.set][v] = true; }
        ok[k] = hit;
        if (hit) got[k] = b.pts || 0;
        else if (over) { got[k] = Math.max(0, (b.pts || 0) - 2); partials.push(it.n + "-" + b.label + "(글자 수 초과 2점 감점)"); }
        else if (v && b.alt) { for (var a = 0; a < b.alt.length; a++) if (yIn(b.alt[a].accept, v, !!b.keepHyphen)) { got[k] = b.alt[a].pts; partials.push(it.n + "-" + b.label + "(" + b.alt[a].pts + "점 인정)"); break; } }
        if (!hit && v && got[k] === 0 && yIn(b.partial, v, !!b.keepHyphen)) partials.push(it.n + "-" + b.label);
      }
      var grpOK = {};
      for (k = 0; k < n; k++) { var g = it.blanks[k].grp; if (g) grpOK[g] = (grpOK[g] !== false) && ok[k]; }
      var itemPts = 0, nOK = 0;
      for (k = 0; k < n; k++) {
        var bb = it.blanks[k]; if (bb.essay) continue;
        graded++;
        if (ok[k]) { correct++; nOK++; } else wrongs.push(it.n + "-" + bb.label);
        if (bb.grp) { if (grpOK[bb.grp]) itemPts += bb.pts; } else itemPts += got[k];
      }
      if (it.score && it.score.mode === "count") itemPts = it.score.table[Math.min(nOK, it.score.table.length - 1)];
      pts += itemPts; byItem.push(itemPts); base += n;
    });
    return { correct: correct, graded: graded, wrongs: wrongs, partials: partials, pts: Math.round(pts * 10) / 10, byItem: byItem };
  };
  /* 셀프해설지: 지문별 분석 · 문항 분석(근거·함정·대응) · 총평 · 할 일 */
  U.selfPlanOf = function (a) {
    if (a.selfPlan) return a.selfPlan;
    var ps = (a.readings || []).map(function (r, i) {
      var m = /(\d+)\s*[~\-]\s*(\d+)/.exec(r.qRange || ""), qs = [];
      if (m) for (var n = +m[1]; n <= +m[2]; n++) qs.push(n);
      var t = r.title || "", fs = /현대시|고전 ?시가|시조|가사|향가|시\b/.test(t) ? "poem" : /수필/.test(t) ? "essay" : /소설|희곡|시나리오|판소리|전\b|문학/.test(t) ? "novel" : /화법|작문/.test(t) ? "speech" : /문법|언어/.test(t) ? "grammar" : /매체/.test(t) ? "media" : "read";
      return { id: "r" + i, label: r.qRange || "", sec: "c", field: "", title: t, qs: qs, works: [{ name: "", fs: fs }] };
    });
    return { passages: ps, qinfo: null };
  };
  U.qInfo = function (a, n) { var p = a.selfPlan && a.selfPlan.qinfo; if (!p) return null; var all = (p.c || []).concat(p.h || [], p.e || []); for (var i = 0; i < all.length; i++) if (all[i].n === n) return all[i]; return null; };
  // 다시 볼 문항: 틀렸거나(마지막 채점) △·✕로 표시한 문항
  U.selfQs = function (a, s) {
    var items = U.itemsOf(a, s.opt), last = s.attempts[s.attempts.length - 1], first = s.attempts[0], out = [];
    items.forEach(function (it, i) {
      var wrong = last.wrong.indexOf(it.n) >= 0, mk = (first.conf || [])[i] || (last.conf || [])[i] || "";
      if (wrong || mk === "t" || mk === "x") out.push({ it: it, i: i, wrong: wrong, firstWrong: first.wrong.indexOf(it.n) >= 0, mark: mk, mine: last.answers[i] });
    });
    return out;
  };
  U.selfReport = function (a, s, name) {
    var K = window.KHS.selfKit, plan = U.selfPlanOf(a), sf = s.self || {}, L = [], CIR = ["", "①", "②", "③", "④", "⑤"];
    function blk(v) { return String(v || "").replace(/\s+$/g, "").replace(/\n/g, "\n     "); }
    var last = s.attempts[s.attempts.length - 1], first = s.attempts[0];
    L.push("[" + a.title + " · 셀프해설지]"); L.push("이름 : " + (name || "")); if (s.opt) L.push("선택 : " + s.opt);
    L.push(""); L.push("■ 채점"); L.push("첫 채점 " + first.score + "점 → 최종 " + last.score + "점 (채점 " + s.attempts.length + "번)");
    var items = U.itemsOf(a, s.opt);
    L.push("오답(첫 채점) : " + (first.wrong.map(function (n) { var it = items[n - 1] || {}; return it.ln || n; }).join(", ") || "없음"));
    if (first.conf) { var dg = []; items.forEach(function (it, i) { if (first.conf[i] === "o" && first.wrong.indexOf(it.n) >= 0) dg.push(it.ln || it.n); }); L.push("※ ○인데 틀림 : " + (dg.length ? dg.join(", ") + "번 ← 최우선 복습" : "없음")); }
    L.push(""); L.push("■ 지문별 분석"); var wrote = 0, tsum = 0;
    plan.passages.forEach(function (p) {
      if (p.sec === "h" && s.opt !== "화법과 작문") return; if (p.sec === "e" && s.opt !== "언어와 매체") return;
      var lines = [], tv = +((sf.ptime || {})[p.id] || 0); if (tv) tsum += tv;
      (p.works || [{ fs: p.kind }]).forEach(function (w, k) {
        var fs = K.fieldsets[w.fs] || K.fieldsets.read, sub = [];
        fs.forEach(function (f, fi) { var v = (sf.pa || {})[p.id + "_" + k + "_" + fi]; if (v && v.trim()) sub.push("  · " + f.replace(/\s*\([^)]*\)\s*$/, "") + " : " + blk(v)); });
        if (sub.length) { if (w.name) lines.push(" [" + w.name + "]"); lines.push(sub.join("\n")); }
      });
      if (lines.length || tv) { wrote++; L.push("▷ " + p.label + " " + p.title + (tv ? " — " + tv + "분" : "")); if (lines.length) L.push(lines.join("\n")); }
    });
    if (!wrote) L.push("(작성 없음)"); else if (tsum) L.push("  지문 시간 합계 " + tsum + "분");
    L.push(""); L.push("■ 문항 분석"); var wrote2 = 0;
    U.selfQs(a, s).forEach(function (q) {
      var id = String(q.it.n), why = (sf.why || {})[id], trap = (sf.trap || {})[id], pl = (sf.plan || {})[id];
      if (!why && !trap && !pl) return; wrote2++;
      L.push("▷ " + (q.it.ln || q.it.n) + "번 [" + (q.wrong ? "오답" + (q.mine ? " · 내 답 " + CIR[q.mine] : "") : "맞음") + (q.mark ? " / 내 표시 " + U.confMark[q.mark] : "") + "] " + ((sf.ty || {})[id] || ""));
      if (why) L.push("  · 근거 : " + blk(why)); if (trap) L.push("  · 함정 : " + blk(trap)); if (pl) L.push("  · 대응 : " + blk(pl));
    });
    if (!wrote2) L.push("(작성 없음)");
    L.push(""); L.push("■ 총평"); K.general.forEach(function (g) { var v = (sf.g || {})[g[0]]; if (v && v.trim()) L.push("[" + g[1] + "] " + blk(v)); });
    L.push(""); L.push("■ 앞으로 할 일"); K.todo.forEach(function (g) { var v = (sf.g || {})[g[0]]; if (v && v.trim()) L.push(g[1] + " : " + blk(v)); });
    return L.join("\n");
  };
  /* 학습한 날: 강의 시청·자료 열람·채점·질문·셀프해설 제출이 있었던 날 */
  U.ymd = function (d) { d = new Date(d); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
  U.studyDays = function (views, subsList, questions) {
    var set = {};
    (views || []).forEach(function (v) { Object.keys(v.days || {}).forEach(function (k) { if (v.days[k]) set[k] = 1; }); });
    (subsList || []).forEach(function (s) { ((s && s.attempts) || []).forEach(function (t) { set[U.ymd(t.at)] = 1; }); if (s && s.doneAt) set[U.ymd(s.doneAt)] = 1; });
    (questions || []).forEach(function (q) { if (q.at) set[U.ymd(q.at)] = 1; });
    return set;
  };
  // 연속 학습: 한 주(월~일)에 쉬는 날 2번까지는 끊기지 않는다(듀오링고의 '스트릭 프리즈'처럼 숨 돌릴 틈)
  U.streak = function (days) {
    var d = new Date(); d.setHours(0, 0, 0, 0);
    var n = 0, rest = {}, today = U.ymd(d), started = false;
    for (var i = 0; i < 400; i++) {
      var k = U.ymd(d), wk = U.ymd(U.weekStart(d));
      if (days[k]) { n++; started = true; }
      else if (k !== today) { rest[wk] = (rest[wk] || 0) + 1; if (rest[wk] > 2) break; }
      d.setDate(d.getDate() - 1);
    }
    return started ? n : 0;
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
  U.typeLabel = { omr: "OMR", yaksul: "약술형", video: "영상 강의", essay: "논술 답안", material: "자료", drill: "암기 쪽지" };
  // 12주 풀이법 · 비틀기 여섯 가지 · 오답 원인
  U.SKILLS = ["선지=바꿔 말하기", "문단 기능", "비교·분류", "인과·과정", "<보기> 적용", "현대시 상황·정서·태도", "표현·서술 용어", "고전시가", "현대소설", "고전소설·극", "갈래복합", "실전 운용"];
  U.TWISTS = ["주체 바꾸기", "인과 뒤집기", "범위 바꾸기", "관계 바꾸기", "개념 바꿔치기", "없는 말 보태기"];
  U.CAUSES = ["독해 실패", "근거를 못 찾음", "비틀기에 속음", "시간 부족", "실수"];
  // 풀이법별 [맞힌 수, 문항 수] (첫 채점 기준)
  U.skillStats = function (a, s, acc) {
    acc = acc || {}; var t0 = s && s.attempts && s.attempts[0]; if (!t0) return acc;
    U.itemsOf(a, s.opt).forEach(function (it) { if (!it.tag) return; var k = acc[it.tag] = acc[it.tag] || [0, 0]; k[1]++; if (t0.wrong.indexOf(it.n) < 0) k[0]++; });
    return acc;
  };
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
  U.inApp = function () { return /KAKAOTALK|KAKAOSTORY|Instagram|FBAN|FBAV|NAVER\(inapp|Line\/|BAND\/|DaumApps|everytimeApp/i.test(navigator.userAgent || ""); };
  U.inAppNotice = function () {
    if (!U.inApp()) return "";
    var url = location.href, kakao = /KAKAOTALK/i.test(navigator.userAgent);
    var ext = kakao ? "kakaotalk://web/openExternal?url=" + encodeURIComponent(url) : "";
    return '<div class="card" style="margin-top:16px;border-color:var(--tertiary)"><b>사파리·크롬에서 열어야 로그인돼요</b>' +
      '<p class="small muted" style="margin-top:6px">' + (kakao ? '아래 버튼을 누르세요. 안 되면 오른쪽 아래 ⋯ → \'다른 브라우저로 열기\'.' : '오른쪽 위나 아래의 ⋯ 메뉴에서 \'브라우저로 열기\'를 누르세요.') + '</p>' +
      (ext ? '<a class="btn primary" style="width:100%;margin-top:10px" href="' + ext + '">사파리·크롬으로 열기</a>' : "") +
      '<button type="button" class="btn" style="width:100%;margin-top:8px" onclick="KHS.u.copy(location.href).then(function (ok) { KHS.u.toast(ok ? \'주소를 복사했어요. 사파리·크롬 주소창에 붙여 넣으세요\' : \'복사하지 못했어요\'); })">주소 복사하기</button></div>';
  };
  // 카톡·인스타 같은 앱 안 브라우저면 사파리·크롬으로 바로 넘긴다 (한 번만 시도)
  U.escapeInApp = function () {
    if (!U.inApp()) return false;
    try { if (sessionStorage.getItem("khs-esc")) return false; sessionStorage.setItem("khs-esc", "1"); } catch (e) { /* 무시 */ }
    var ua = navigator.userAgent || "", url = location.href;
    if (/KAKAOTALK/i.test(ua)) { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(url); return true; }
    if (/Android/i.test(ua)) { location.href = "intent://" + url.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;end"; return true; }
    return false;
  };
  // 홈 화면에 추가: 안드로이드 크롬은 설치 창을 띄울 수 있고, 아이폰은 공유 버튼 안내
  U.ios = function () { return /iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); };
  U.standalone = function () { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; };
  U.installEvt = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); U.installEvt = e; if (U.onInstallReady) U.onInstallReady(); });
  window.onerror = function (msg) {
    var b = document.getElementById("errbar");
    if (b) { b.textContent = "화면에 오류가 생겼어요. 새로 고침해도 안 되면 선생님께 이 문구를 캡처해 보내 주세요: " + msg; b.hidden = false; }
  };
  window.KHS = window.KHS || {};
  window.KHS.u = U;
})();
