/* 강의 학습 자동 점검: 영상 속 문제 채점 · 건성 답 거르기 · 한 줄 쓰기 핵심 점검 · 학습 충실도 등급 · 보충 학습 목록
   학생 화면과 선생님 화면이 같은 기준을 쓰도록 한곳에 둔다. */
(function () {
  var G = {};
  var DAY = 86400000;
  function norm(x) { return String(x || "").replace(/[\s.,·'"‘’“”()（）\[\]!?~]/g, "").toLowerCase(); }
  G.norm = norm;
  // 건성 답: 빈칸, 같은 글자 반복, 자모만, 숫자·영문·기호만
  G.junk = function (txt) {
    var n = norm(txt);
    if (!n) return "답을 써야 넘어가요";
    if (n.length >= 2 && /^(.)\1+$/.test(n)) return "같은 글자만 반복했어요";
    if (/^[ㄱ-ㅎㅏ-ㅣ]+$/.test(n)) return "자음·모음만 쓰면 안 돼요";
    if (!/[가-힣]/.test(n)) return "우리말로 써 주세요";
    return "";
  };
  G.blankOk = function (c, txt) {
    var n = norm(txt); if (!n) return false;
    return (c.accept || [c.answer]).some(function (a) { a = norm(a); return a && (n === a || n.indexOf(a) >= 0); });
  };
  G.checkOk = function (c, a) { return c.type === "blank" ? G.blankOk(c, a) : +a === +c.answer; };
  // 영상 속 문제를 어떻게 해결했는지: 바로 / 힌트 뒤 / 다시 본 뒤 / 정답 확인
  G.SOLVED = { first: "바로", hint: "힌트 뒤", rewind: "다시 보고", shown: "정답 확인" };
  var WEIGHT = { first: 1, hint: 0.6, rewind: 0.3, shown: 0 };
  // 예전 기록(한 번만 답하던 때)도 읽는다
  G.solvedOf = function (rec) {
    if (!rec) return null;
    if (rec.solved) return rec.solved;
    if (rec.ok != null && (rec.text != null || rec.pick != null)) return rec.ok ? "first" : "shown";
    return null;
  };
  // 한 줄 쓰기 자동 점검: 요소마다 '누구'와 '처지'가 함께 있어야 인정
  G.writeCheck = function (w, text) {
    var keys = (w && w.keys) || [], t = String(text || "").replace(/\s+/g, "");
    var res = keys.map(function (k) {
      var who = !k.who || k.who.some(function (x) { return t.indexOf(x) >= 0; });
      var what = (k.any || []).some(function (x) { return t.indexOf(x.replace(/\s+/g, "")) >= 0; });
      return { label: k.label, ok: who && what };
    });
    var hit = res.filter(function (r) { return r.ok; }).length;
    return { items: res, hit: hit, n: res.length, all: !res.length || hit === res.length };
  };

  // 학습 충실도: 이해(영상 속 문제) 30 · 확인 문제 30 · 한 줄 쓰기 15 · 성실 25
  // 강의를 끝까지 보고 정리(확인 문제·한 줄 쓰기)까지 해야 판정한다
  G.grade = function (l, v, now) {
    now = now || Date.now();
    if (!v || !v.done) return null;
    var nq = (l.quiz || []).length;
    if (nq && !v.quiz) return null;
    if (l.write && !v.write) return null;
    var why = [], good = [], parts = {};
    // 이해
    var ck = l.checks || [], cs = 0, cn = 0, flat = 0;
    ck.forEach(function (c) { var s = G.solvedOf(v.checks && v.checks[c.n]); cn++; cs += s ? WEIGHT[s] : 0; if (s === "shown" || !s) flat++; });
    parts.und = cn ? Math.round(cs / cn * 30) : null;
    if (cn && flat >= 2) why.push("영상 속 문제 " + flat + "개를 끝내 못 풂");
    else if (cn && cs / cn >= 0.85) good.push("영상 속 문제를 스스로 해결");
    // 확인 문제
    parts.quiz = nq ? Math.round(v.quiz.score / nq * 30) : null;
    if (nq && v.quiz.score / nq < 0.5) why.push("확인 문제 " + v.quiz.score + "/" + nq);
    else if (nq && v.quiz.score === nq) good.push("확인 문제 모두 맞힘");
    // 한 줄 쓰기
    if (l.write) {
      var wc = v.write.auto || G.writeCheck(l.write, v.write.text);
      parts.write = wc.n ? Math.round(wc.hit / wc.n * 15) : 15;
      if (wc.n && wc.hit === 0) why.push("한 줄 쓰기에 핵심이 없음");
    } else parts.write = null;
    // 성실: 찍기·건성 답·화면 이탈·건너뛰기·고배속·예습 대충
    var rush = 0, junk = 0;
    ck.forEach(function (c) { var r = v.checks && v.checks[c.n]; if (r) { rush += r.rush || 0; junk += r.junk || 0; } });
    var away = v.away || 0, blocked = v.blocked || 0, pen = 0;
    pen += rush * 4 + junk * 3 + Math.max(0, away - 2) * 2 + Math.max(0, blocked - 2) * 2;
    if ((v.rmax || 1) >= 1.75) pen += 5;
    var preFast = !!(v.pre && v.pre.secs != null && l.pre && v.pre.secs < l.pre.items.length * 20);
    if (preFast) pen += 6;
    parts.care = Math.max(0, 25 - pen);
    if (rush >= 2) why.push("영상 속 문제를 " + rush + "번 너무 빨리 고름(찍기)");
    if (junk >= 2) why.push("성의 없는 답 " + junk + "번");
    if (away >= 5) why.push("재생 중 화면 이탈 " + away + "번");
    if (blocked >= 5) why.push("건너뛰기 시도 " + blocked + "번");
    if ((v.rmax || 1) >= 1.75) why.push("처음부터 " + v.rmax + "배속");
    if (preFast) why.push("예습을 " + v.pre.secs + "초 만에 제출");
    // 합계 (없는 항목은 비율로 환산)
    var got = 0, max = 0;
    [["und", 30], ["quiz", 30], ["write", 15], ["care", 25]].forEach(function (p) { if (parts[p[0]] != null) { got += parts[p[0]]; max += p[1]; } });
    var score = max ? Math.round(got / max * 100) : 0;
    var g = score >= 80 ? "상" : score >= 60 ? "중" : "하";
    if (g !== "하" && (rush >= 3 || junk >= 3)) { g = "하"; why.unshift("건성으로 푼 흔적"); }
    // 보충 학습
    var fix = G.fixItems(l, v), fixDone = !!(v.fix && v.fix.done);
    var need = g === "하" && fix.length > 0;
    var after = g;
    if (need && fixDone) after = "중";
    // 3일 뒤 복습에서 또 틀리면 기억이 안 남은 것
    if (v.review && v.quiz && v.quiz.wrong && v.quiz.wrong.length && v.review.score < v.quiz.wrong.length) why.push("3일 뒤 복습 " + v.review.score + "/" + v.quiz.wrong.length);
    var gradedAt = v.gradedAt || (v.quiz && v.quiz.at) || (v.write && v.write.at) || v.doneAt;
    var late = need && !fixDone && gradedAt && now - new Date(gradedAt) > 2 * DAY;
    return { g: after, raw: g, score: score, parts: parts, why: why, good: good, fix: fix, needFix: need, fixDone: fixDone, late: !!late, at: gradedAt };
  };

  // 보충 학습 목록: 확인 문제에서 틀린 문항 + 영상 속 문제를 끝내 못 푼 것 (최대 3개)
  G.fixItems = function (l, v) {
    var out = [], chs = [];
    String(l.chapters || "").split("\n").forEach(function (s) { var m = /^(\d+):(\d+)/.exec(s.trim()); if (m) chs.push(+m[1] * 60 + +m[2]); });
    function span(t) { var e = null; chs.forEach(function (x) { if (x > t + 1 && (e == null || x < e)) e = x; }); var d = e ? e - t : 60; return Math.max(15, Math.min(75, Math.round(d))); }
    (l.quiz || []).forEach(function (k) {
      if (v.quiz && v.quiz.wrong && v.quiz.wrong.indexOf(k.id) >= 0 && k.t != null)
        out.push({ key: "q_" + k.id, kind: "mc", concept: k.concept, t: k.t, dur: span(k.t), stem: k.stem, choices: k.choices, answer: k.answer, explain: k.explain });
    });
    (l.checks || []).forEach(function (c) {
      var s = G.solvedOf(v.checks && v.checks[c.n]);
      if (s !== "shown" && s) return;
      if (!s && !(v.checks && v.checks[c.n])) return;
      var t = c.reviewAt != null ? c.reviewAt : (c.from != null ? c.from : Math.max(0, c.t - 20));
      out.push({ key: "c_" + c.n, kind: c.type === "blank" ? "blank" : "mc", concept: c.concept, t: t, dur: Math.max(15, Math.min(60, Math.round(c.t - t))),
        stem: c.stem, frame: c.frame, choices: c.choices, answer: c.answer, accept: c.accept, explain: c.explain });
    });
    return out.slice(0, 3);
  };
  // 선생님이 직접 챙길 학생인지: 보충을 이틀 넘게 안 함 · 보충 뒤에도 틀림 · 두 강의 연속 '하'
  G.escalate = function (grades) {
    var out = [];
    grades.forEach(function (x) {
      if (!x.gr) return;
      if (x.gr.late) out.push(x.short + " 보충 학습을 이틀째 안 함");
      if (x.gr.needFix && x.v.fix && x.v.fix.done && x.v.fix.wrong) out.push(x.short + " 보충 뒤에도 " + x.v.fix.wrong + "개 틀림");
    });
    var raws = grades.filter(function (x) { return x.gr; }).sort(function (a, b) { return new Date(a.gr.at || 0) - new Date(b.gr.at || 0); }).map(function (x) { return x.gr.raw; });
    if (raws.length >= 2 && raws[raws.length - 1] === "하" && raws[raws.length - 2] === "하") out.push("강의 두 개 연속 '하'");
    return out;
  };
  window.KHS = window.KHS || {};
  window.KHS.lecGrade = G;
})();
