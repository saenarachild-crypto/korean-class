/* AI 도우미 · 계산과 답 고르기 (ES5). 화면과 서버를 건드리지 않는다.
   날짜·마감·진도는 앱 기록(과제·강의·제출)에서만 계산하고, 사용법은 매뉴얼에서 옮긴 글로 답한다. 정답은 여기에 없다.
   x(지금 상황) = { now, page:"app"|"home", me, className, assignments, upcoming, subs, lectures(열린 강의), allLecs(안 열린 것까지), views,
                   materials, lives, liveSubs, stage(강의)→{k}, know(주간 안내), kinds(받는 신청) }
   답 = { id, text, steps:[{t, s, done, act}], btns:[{t, act}], src:"app"|"man"|"ask"|"help"|"none" } */
(function (root) {
  var DAY = 86400000, WD = ["일", "월", "화", "수", "목", "금", "토"];
  var B = {};
  function p2(n) { return ("0" + n).slice(-2); }
  function ymd(d) { d = new Date(d); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function noon(s) { var p = String(s).split("-"); return new Date(+p[0], p[1] - 1, +p[2], 12, 0, 0); }
  function addD(s, n) { var d = noon(s); d.setDate(d.getDate() + n); return ymd(d); }
  function diffD(a, b) { return Math.round((noon(b) - noon(a)) / DAY); } // a에서 b까지 며칠
  function fd(s) { var d = noon(s); return (d.getMonth() + 1) + "/" + d.getDate() + "(" + WD[d.getDay()] + ")"; }
  function hm(d) { d = new Date(d); var h = d.getHours(), m = d.getMinutes(), k = h < 6 ? "새벽" : h < 12 ? "아침" : h < 18 ? "오후" : h < 21 ? "저녁" : "밤"; if (!h && !m) return "밤 12시"; return k + " " + (h % 12 || 12) + "시" + (m ? " " + m + "분" : ""); }
  function hmr(a, b) { a = hm(a); b = hm(b); var k = a.split(" ")[0]; return a + "~" + (b.indexOf(k + " ") === 0 ? b.slice(k.length + 1) : b); }
  function fdt(iso) { return fd(ymd(iso)) + " " + hm(iso); }
  function left(ms) { var h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000); return h >= 48 ? Math.floor(h / 24) + "일" : h ? h + "시간" + (m ? " " + m + "분" : "") : m + "분"; }
  // 받침에 따라 조사 고르기. 숫자·영문·괄호로 끝나면 읽는 소리로 정한다
  function bat(w) { var s = String(w || "").replace(/[\s)」』"'~]+$/g, ""), c = s.charCodeAt(s.length - 1); if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28; var n = "0136780".indexOf(s.slice(-1)); return n >= 0 ? (/[178]/.test(s.slice(-1)) ? 8 : 1) : 0; }
  function j(w, a, b) { return w + (bat(w) ? a : b); }            // j("문학", "은", "는")
  function ro(w) { var t = bat(w); return w + (t && t !== 8 ? "으로" : "로"); }
  B.t = { ymd: ymd, addD: addD, diffD: diffD, fd: fd, hm: hm, fdt: fdt, left: left, j: j, ro: ro };

  /* ---------- 이번 주 계산 ---------- */
  function parse(title) { var m = /^\s*(\d+)\s*주차\s*(\d+)\s*일차?\s*(독서|문학)/.exec(title || ""); return m ? { w: +m[1], d: +m[2], ar: m[3] } : null; }
  function wkOf(o) { var m = /^\s*(\d+)\s*주차/.exec(o.week || "") || /^\s*(\d+)\s*주차/.exec(o.title || "") || /^\s*(\d+)\s*주차/.exec(o.series || ""); return m ? +m[1] : 0; }
  function range(title) { var m = /\[(\d+)\s*[~\-]\s*(\d+)\]/.exec(title || ""); return m ? [+m[1], +m[2]] : null; }
  function stateOf(a, s) { if (s && s.done) return "done"; return s && s.attempts && s.attempts.length ? "progress" : "none"; }
  function knowClass(x) {
    var k = x.know, hit = null; if (!k) return null;
    k.classes.forEach(function (c) { if (c.name === x.className) hit = c; });
    if (hit) return hit;
    var m = /[(（]([월화수목금토일])[)）]/.exec(x.className || "") || /([월화수목금토일])요일/.exec(x.className || "");
    k.classes.forEach(function (c) { if (m && c.name.indexOf("(" + m[1] + ")") >= 0) hit = c; if (/시범/.test(x.className || "") && /시범/.test(c.name)) hit = c; });
    return hit;
  }
  // 주차마다: 1일차 날짜, 지문 묶음(과제+강의), 쪽지·모의고사, 마감
  B.weeks = function (x) {
    var W = {}, kc = knowClass(x);
    function g(w) { return W[w] || (W[w] = { w: w, sets: [], drill: null, mock: null, live: null, d1: "", due: "", lecDue: "", openAt: "", info: x.know && x.know.weeks[w] || null }); }
    var all = (x.assignments || []).concat(x.upcoming || []), locked = {}, now = +x.now;
    (x.upcoming || []).forEach(function (a) { locked[a.id] = 1; });
    all.forEach(function (a) {
      var p = parse(a.title), w = p ? p.w : wkOf(a); if (!w) return;
      if (p && a.type === "omr") {
        var r = range(a.title), s = x.subs && x.subs[a.id] || null;
        g(w).sets.push({ w: w, d: p.d, ar: p.ar, a: r ? r[0] : 0, b: r ? r[1] : 0, task: a, sub: s, st: stateOf(a, s), locked: !!locked[a.id], lec: null, lecOpen: false });
        if (!g(w).due || a.due > g(w).due) g(w).due = a.due;
        if (a.openAt && (!g(w).openAt || a.openAt < g(w).openAt)) g(w).openAt = a.openAt;
      } else if (a.type === "drill") g(w).drill = a;
      else if (a.timeLimit && /모의고사/.test(a.title)) g(w).mock = a;
    });
    var openLec = {}; (x.lectures || []).forEach(function (l) { openLec[l.id] = 1; });
    (x.allLecs || x.lectures || []).forEach(function (l) {
      var p = parse(l.title); if (!p) return; var G = g(p.w);
      if (l.dueAt && (!G.lecDue || l.dueAt > G.lecDue)) G.lecDue = l.dueAt;
      if (l.openAt && !G.openAt) G.openAt = l.openAt;
      var hit = null;
      G.sets.forEach(function (s) { if (l.needAssign && l.needAssign.id === s.task.id) hit = s; });
      if (!hit) G.sets.forEach(function (s) { if (s.d === p.d && s.ar === p.ar) hit = s; });
      if (hit) { hit.lec = l; hit.lecOpen = !!openLec[l.id]; }
    });
    (x.lives || []).forEach(function (d) { var w = wkOf(d); if (w) g(w).live = d; });
    if (kc) kc.lessons.forEach(function (d, i) { var w = i + 1; if (d || W[w]) g(w).plan = d || ""; if (!W[w] && x.know.weeks[w]) g(w); });
    Object.keys(W).forEach(function (k) {
      var G = W[k];
      if (G.sets.length) { var last = 0; G.sets.forEach(function (s) { if (s.d > last) last = s.d; }); G.d1 = addD(ymd(G.due), 1 - last); G.up = true; }
      else if (G.plan) { G.d1 = addD(G.plan, 1); G.up = false; }
      G.d0 = G.d1 ? addD(G.d1, -1) : "";
      G.lesson = G.live && G.live.date || (kc && kc.live && G.plan) || "";
      G.lessonAt = G.live && G.live.time || (kc && kc.start) || "";
      G.lessonEnd = kc && kc.end || "";
      G.openAt = G.openAt || (G.d0 ? noon(G.d0).toISOString() : "");
      if (!G.up && G.d0) { var o = noon(G.d0); o.setHours(23, 0, 0, 0); G.openAt = o.toISOString(); }
      G.opened = G.up && G.sets.some(function (s) { return !s.locked; });
      G.sets.forEach(function (s) {
        var inf = null; if (G.info) G.info.sets.forEach(function (i) { if (i.d === s.d && i.ar === s.ar && (!s.a || i.a === s.a)) inf = i; });
        s.pages = inf ? inf.p : null; s.name = inf ? inf.t : String(s.task.title).replace(/^.*?\]\s*/, "");
        s.k = setStage(x, s, now); s.date = addD(G.d1, s.d - 1);
      });
      G.sets.sort(function (a, b) { return a.d - b.d || a.a - b.a; });
    });
    return W;
  };
  function coolLeft(a, s, now) { var n = s && s.attempts ? s.attempts.length : 0; if (!n || s.done || !a.cooldownMin) return 0; var l = a.cooldownMin * 60000 - (now - new Date(s.attempts[n - 1].at)); return l > 0 ? l : 0; }
  // 지문 하나가 지금 어느 단계인가: solve 풀기 → watch 강의 → quiz 확인 문제 → review 보충 → again 다시 채점 → done
  function setStage(x, s, now) {
    if (s.locked) return "locked";
    var n = s.sub && s.sub.attempts ? s.sub.attempts.length : 0;
    if (!n && s.st !== "done") return "solve";
    if (s.lec && s.lecOpen) { var k = x.stage ? x.stage(s.lec).k : "done"; if (k === "none" || k === "progress") return "watch"; if (k === "quiz") return "quiz"; if (k === "review") return "review"; }
    return s.st === "done" ? "done" : "again";
  }
  B.current = function (x) {
    var W = x._W || (x._W = B.weeks(x)), t = ymd(x.now), ks = Object.keys(W).map(Number).sort(function (a, b) { return a - b; });
    var cur = null, next = null, prev = null;
    ks.forEach(function (k) { var G = W[k]; if (!G.d0) return; var d = diffD(G.d0, t);
      if (d >= 0 && d <= 6) cur = G; else if (d < 0 && !next) next = G; else if (d > 6) prev = G; });
    if (cur) { next = null; ks.forEach(function (k) { if (!next && k > cur.w) next = W[k]; }); }
    var unk = null; ks.forEach(function (k) { if (!unk && !W[k].d0 && (!prev || k > prev.w) && (!cur || k > cur.w)) unk = W[k]; });
    return { cur: cur, day: cur ? diffD(cur.d0, t) : null, next: next, prev: prev, unk: unk, W: W, today: t };
  };

  /* ---------- 안내 글 조각 ---------- */
  function nm(s) { return s.ar + (s.a ? " " + s.a + "~" + s.b + "번" : ""); }
  function pg(s) { return s.pages ? "교재 " + s.pages[0] + (s.pages[1] > s.pages[0] ? "~" + s.pages[1] : "") + "쪽" : ""; }
  function actTask(a) { return { k: "a", id: a.id }; } function actLec(l) { return { k: "l", id: l.id }; }
  function R(k) { return { t: { solve: "교재에서 풀고 한 번 채점하기", watch: "강의 보기", quiz: "확인 문제 풀기", review: "보충 학습이나 복습 퀴즈 하기", again: "다시 채점하기", done: "끝났어요", locked: "아직 안 열렸어요" }[k] }; }
  function stepOf(x, s, tag) {
    var n = s.sub && s.sub.attempts ? s.sub.attempts.length : 0, max = s.task.maxAttempts || 3, cl = coolLeft(s.task, s.sub, +x.now), sub = [];
    var o = { t: (tag ? tag + " " : "") + nm(s) + " · " + R(s.k).t, done: s.k === "done" };
    if (s.k === "solve") { if (pg(s)) sub.push(pg(s)); sub.push("채점하면 이 지문 강의가 열려요"); o.act = actTask(s.task); }
    else if (s.k === "watch" || s.k === "quiz" || s.k === "review") { if (s.k === "watch") { if (s.lec.minutes) sub.push(s.lec.minutes + "분"); if (s.lec.checks && s.lec.checks.length) sub.push("영상 속 문제 " + s.lec.checks.length + "개"); }
      if (s.k === "quiz") sub.push("한 번만 채점해요"); if (s.st !== "done") sub.push("과제는 " + n + "번 채점했고 " + (max - n) + "번 남았어요"); o.act = actLec(s.lec); }
    else if (s.k === "again") { sub.push((n + 1) + "차 채점, 기회 " + (max - n) + "번 남음"); if (cl) sub.push("다음 채점까지 " + Math.ceil(cl / 60000) + "분"); o.act = actTask(s.task); }
    else if (s.k === "done") { sub.push("제출 완료"); o.act = s.lec && s.lecOpen ? actLec(s.lec) : actTask(s.task); }
    o.s = sub.join(" · "); return o;
  }
  function openSets(G) { return G.sets.filter(function (s) { return !s.locked; }); }
  function unsub(G) { return openSets(G).filter(function (s) { return s.st !== "done"; }); }
  function lessonLine(G) { return fd(G.lesson) + " " + (G.lessonAt ? clock(G.lessonAt) : "") ; }
  function clock(h) { var p = String(h).split(":"), d = new Date(2000, 0, 1, +p[0], +p[1] || 0); return hm(d); }
  function at(day, h) { var d = noon(day), p = String(h || "0:0").split(":"); d.setHours(+p[0], +p[1] || 0, 0, 0); return d; }
  function liveBtn(x, G) { return G.live ? { t: "「오늘 수업」 열기", act: { k: "live", id: G.live.id } } : null; }
  function memLine(G) { return G.info ? "교재 " + G.info.memPage + "쪽 「이번 주 암기」 5분" : ""; }
  function push(a, v) { if (v) a.push(v); return a; }

  /* ---------- 오늘 할 공부 ---------- */
  B.today = function (x) {
    var c = B.current(x), G = c.cur, D = c.day, now = +x.now, r = { id: "today", src: "app", steps: [], btns: [], notes: [] };
    if (!G) return restDay(x, c, r);
    r.w = G.w; r.d = D; r.title = D === 0 ? G.w + "주차 · 1일차 전날" : G.w + "주차 " + D + "일차"; r.date = fd(c.today);
    if (D === 0) return dayZero(x, c, r);
    if (!G.up || !G.opened) {
      r.text = "오늘은 " + G.w + "주차 " + D + "일차인데, 과제와 강의가 아직 안 보여요. 앱을 새로 고침해 보고, 그래도 없으면 선생님께 알려 주세요.";
      if (G.openAt && new Date(G.openAt) > now) r.text = G.w + "주차 과제와 강의는 " + fdt(G.openAt) + "에 열려요.";
      r.btns.push({ t: "선생님께 알리기", act: { k: "req", kind: "app" } }); return r;
    }
    if (D === 6) return examDay(x, c, r);
    var today = G.sets.filter(function (s) { return s.d === D; }), back = openSets(G).filter(function (s) { return s.d < D && (s.k === "solve"); });
    var semi = openSets(G).filter(function (s) { return s.d < D && s.k !== "solve" && s.k !== "done"; }), ahead = openSets(G).filter(function (s) { return s.d > D && s.k === "solve"; });
    var liveToday = G.live && G.live.date === c.today, due = new Date(G.due);
    if (liveToday) { r.steps.push({ t: "현장 강의 " + (G.live.time ? clock(G.live.time) : ""), s: "답은 「오늘 수업」에서 보내요", act: { k: "live", id: G.live.id } }); }
    var rem = back.length + today.filter(function (s) { return s.k === "solve"; }).length + ahead.length, daysLeft = 5 - D + 1;
    if (back.length > 2) {
      var per = Math.ceil(rem / daysLeft);
      var joined = x.me && x.me.joinedAt && G.d1 && ymd(x.me.joinedAt) > G.d1;
      r.text = "오늘은 " + r.title + "예요. " + (joined ? "중간에 들어왔으니 1일차 지문부터 차례로 해요. 남은 지문 " : "앞에서 못 한 지문이 " + back.length + "개 있어요. 괜찮아요, 한꺼번에 하지 말고 앞에서부터 해요. 남은 지문 ") + rem + "개를 " + (daysLeft > 1 ? "남은 " + daysLeft + "일로 나누면 하루 " + per + "개예요." : "오늘 안에 첫 채점까지 해 두면 돼요.");
      var list = back.concat(today.filter(function (s) { return s.k === "solve"; }), ahead).slice(0, Math.max(2, Math.min(4, per)));
      list.forEach(function (s) { r.steps.push(stepOf(x, s, s.d < D ? s.d + "일차" : "")); });
      if (per > 4 && now < +due) r.notes.push("하루 4지문은 넘기지 않는 게 좋아요. 다 하기 어려우면 선생님께 마감 조정을 상의해요.");
    } else {
      r.text = "오늘은 " + r.title + "예요. " + (today.length ? today.map(nm).join(", ") + " 두 지문을 해요." : "");
      if (today.length && today.every(function (s) { return s.k === "done"; })) r.text = "오늘은 " + r.title + "예요. 오늘 두 지문을 다 끝냈어요. 잘했어요!";
      back.forEach(function (s) { r.steps.push(stepOf(x, s, "밀린 " + s.d + "일차")); });
      today.forEach(function (s) { r.steps.push(stepOf(x, s)); });
    }
    if (semi.length) r.notes.push("앞 일차에서 마무리할 것이 " + semi.length + "개 있어요: " + semi.slice(0, 3).map(function (s) { return s.d + "일차 " + s.ar + " " + ({ watch: "강의", quiz: "확인 문제", review: "보충 학습", again: "다시 채점" }[s.k]); }).join(", ") + (semi.length > 3 ? " 등" : "") + ".");
    if (memLine(G)) r.steps.push({ t: memLine(G), s: "" });
    var un = unsub(G);
    if (D === 5) {
      if (now > due) r.text = "과제 마감(" + fdt(G.due) + ")이 지났어요. " + (un.length ? "안 끝난 과제 " + un.length + "개는 「마감이 지난 과제」에서 늦게라도 채점할 수 있어요." : "과제는 다 냈어요. 잘했어요!");
      else r.notes.unshift("과제 10개 마감이 오늘 " + j(hm(G.due), "이에요", "예요") + "(" + left(due - now) + " 남음). " + (un.length ? "아직 「제출 완료」가 아닌 과제가 " + un.length + "개예요. 채점 사이에 10분씩 기다리니, 마지막 과제의 첫 채점은 30분 전까지 해요." : "모두 「제출 완료」예요."));
      r.notes.push("내일은 6일차예요. 아침 시험이 있으니 " + (G.info ? "교재 " + G.info.memPage + "쪽 암기를 안 보고 채워 보고, " : "") + "8시 알람을 맞춰 두세요.");
    } else r.notes.push("과제 마감은 " + fdt(G.due) + (G.lecDue ? ", 강의는 " + fdt(G.lecDue) : "") + "까지예요.");
    nextBtn(r); return r;
  };
  function nextBtn(r) { var f = null; r.steps.forEach(function (s) { if (!f && s.act && !s.done) f = s; }); if (f) r.btns.unshift({ t: "첫 번째부터 시작", act: f.act, main: true }); }
  function dayZero(x, c, r) {
    var G = c.cur, now = +x.now, open = new Date(G.openAt), kc = knowClass(x);
    if (G.lesson === c.today) {
      var st = at(c.today, G.lessonAt), en = at(c.today, G.lessonEnd || "22:00");
      if (now < +st) {
        r.text = "오늘 " + clock(G.lessonAt) + "에 " + G.w + "주차 현장 강의가 있어요" + (G.info ? " (「" + G.info.live + "」)" : "") + ".";
        r.steps.push({ t: G.w + "주차 현장 강의 교재와 펜 두 색 챙기기", s: "검은색은 내 생각, 빨간색은 고친 것" }, { t: "휴대폰 충전하고, 앱이 로그인돼 있는지 보기", s: "답은 「오늘 수업」으로 보내요" });
        if (G.info && G.info.recall.length) r.steps.push({ t: "10분 복습하고 오기", s: G.info.recall.join(", ") });
        r.notes.push("실전 적용 지문은 미리 풀지 않아요. 처음 보는 글로 시간을 재야 해요.");
        r.btns.push({ t: "못 가게 됐어요", act: { k: "req", kind: "absent" } });
      } else if (now < +en) { r.text = "지금은 " + G.w + "주차 현장 강의 시간이에요. 교재에 「앱으로 보내기」가 나오면 「오늘 수업」에서 같은 번호 칸에 답을 보내요."; push(r.btns, liveBtn(x, G)); }
    }
    if (!r.text) {
      if (now < +open || !G.opened) r.text = (G.lesson === c.today ? "수업하느라 수고했어요. " : "") + "이번 주 강의 10편과 과제 10개는 " + (ymd(open) === c.today ? "오늘 " + hm(open) : fdt(G.openAt)) + "에 한꺼번에 열려요. 1일차는 내일 " + fd(G.d1) + "이에요." + (now > +open ? " 지금 안 보이면 앱을 새로 고침해 보세요." : "");
      else r.text = "이번 주 강의 10편과 과제 10개가 열렸어요. 오늘 밤에 시작하지 않아도 늦지 않아요. 1일차는 내일 " + fd(G.d1) + "이에요.";
      var f = G.sets.filter(function (s) { return s.d === 1; }); if (f.length) r.notes.push("1일차에는 " + f.map(nm).join(", ") + "을 해요.");
    }
    leftover(x, c, r); return r;
  }
  function examDay(x, c, r) {
    var G = c.cur, now = +x.now, d = G.drill, m = G.mock, sub = function (a) { return a && x.subs && x.subs[a.id]; };
    function did(a) { var s = sub(a); return !!(s && (s.done || s.attempts && s.attempts.length)); }
    function one(a, name, more) {
      var o = new Date(a.openAt || 0), e = new Date(a.due), v = { t: name + " " + hmr(o, e), s: more };
      if (did(a)) { v.done = true; v.s = "끝냈어요"; v.act = actTask(a); } else if (now < +o) v.s = left(o - now) + " 뒤에 열려요 · " + more; else if (now <= +e) { v.s = "지금 열려 있어요 · " + more; v.act = actTask(a); } else { v.s = "시간이 지났어요"; v.late = true; }
      return v;
    }
    r.text = "오늘은 " + r.title + ", 시험 보는 날이에요.";
    if (d) r.steps.push(one(d, "암기 쪽지 시험", "한 번만 채점해요")); if (m) r.steps.push(one(m, "실전 모의고사", (m.timeLimit || 80) + "분, 채점은 한 번"));
    if (!d) r.notes.push("암기 쪽지 시험이 아직 앱에 안 보여요. 새로 고침해 보세요.");
    if (!m) r.notes.push("실전 모의고사는 앱에 뜨면 봐요. 안내가 없으면 표시해 둔 지문을 독서 35분, 문학 30분, 검토 15분으로 다시 풀어요.");
    if (r.steps.some(function (s) { return s.late; })) { r.notes.push("시험 시간을 놓쳤다면 채점을 누르기 전에 선생님께 먼저 여쭤 보세요."); r.btns.push({ t: "시험을 놓쳤어요", act: { k: "req", kind: "due" } }); }
    else if (r.steps.some(function (s) { return !s.done; })) r.notes.push("시각이 됐는데 안 보이면 앱을 새로 고침해요. 열어 둔 채로 기다리면 저절로 나타나지 않아요.");
    var un = unsub(G), nl = openSets(G).filter(function (s) { return s.k === "watch"; }).length;
    if (un.length) r.notes.push("마감이 지난 과제 " + un.length + "개가 남았어요. 늦게라도 채점할 수 있어요.");
    if (nl) r.notes.push("안 본 강의 " + nl + "편은 " + (G.lecDue && new Date(G.lecDue) < now ? "「마감 지남」으로 표시되지만 그대로 볼 수 있어요." : fdt(G.lecDue) + "까지 봐요."));
    r.notes.push(G.info && G.info.self ? "시험이 끝나면 점수를 보고 셀프해설지를 써요." : "시험이 끝나면 틀린 문항 세 개를 골라 오답을 정리해요.");
    nextBtn(r); return r;
  }
  function lateOf(G) { return G ? openSets(G).filter(function (s) { return s.st !== "done"; }) : []; }
  function leftover(x, c, r) {
    var P = c.cur ? c.W[c.cur.w - 1] : c.prev, l = lateOf(P);
    if (l.length) { r.notes.push(P.w + "주차에서 안 끝난 과제가 " + l.length + "개 있어요. 「마감이 지난 과제」에서 이어서 할 수 있어요."); r.btns.push({ t: P.w + "주차 " + nm(l[0]) + " 이어 하기", act: actTask(l[0].task) }); }
  }
  function restDay(x, c, r) {
    r.date = fd(c.today); var N = c.next, kc = knowClass(x), last = x.know ? Math.max.apply(null, Object.keys(x.know.weeks).map(Number)) : 0;
    if (N) {
      r.title = N.w + "주차 준비"; r.w = N.w;
      r.text = N.lesson ? N.w + "주차 현장 강의는 " + lessonLine(N) + "예요. 그날 " + hm(N.openAt) + "에 강의 10편과 과제 10개가 한꺼번에 열리고, 1일차는 " + fd(N.d1) + "이에요." : N.w + "주차 1일차는 " + fd(N.d1) + "이에요. 강의와 과제는 " + fdt(N.openAt) + "에 열려요.";
      if (!c.prev) r.notes.push("그 전에 홈 화면에 앱을 추가하고 알림을 켜 두면 편해요.");
    } else if (c.prev && c.prev.w >= last && last) { r.title = "5주 과정 마무리"; r.text = "5주 과정이 끝났어요. 정말 애썼어요. 오답노트에서 틀린 문항을 하루 하나씩 다시 보면 좋아요."; r.btns.push({ t: "내 기록 열기", act: { k: "tab", id: "rec" } }); }
    else if (c.unk) { r.title = c.unk.w + "주차 준비"; r.w = c.unk.w; r.text = c.unk.w + "주차 날짜는 아직 정해지지 않았어요. 정해지면 선생님이 알려 드려요."; }
    else { r.title = "준비 중"; r.src = "none"; r.text = "아직 앱에 열린 과제나 강의가 없어요. 날짜는 선생님이 알려 드려요."; }
    leftover(x, c, r); return r;
  }

  /* ---------- 신청 종류 ---------- */
  B.KINDS = [
    { k: "due", t: "마감 조정", hint: "예: 학교 시험 때문에 5일차 과제를 하루만 미루고 싶어요.", ask: "어떤 과제를 언제까지 미루고 싶은지, 까닭을 써 주세요." },
    { k: "absent", t: "결석 · 보강", hint: "예: 가족 행사로 이번 수업에 못 가요. 어떻게 보충하면 될까요?", ask: "못 오는 날과 까닭을 써 주세요." },
    { k: "book", t: "교재 요청", hint: "예: 2주차 주간 교재를 못 받았어요.", ask: "몇 주차 어떤 교재인지 써 주세요." },
    { k: "talk", t: "상담", hint: "예: 독서 지문을 읽는 데 시간이 너무 오래 걸려요.", ask: "무엇을 상담하고 싶은지 써 주세요.", slots: true },
    { k: "class", t: "반 · 수강 변경", hint: "예: 토요일반으로 옮길 수 있을까요?", ask: "어떻게 바꾸고 싶은지 써 주세요." },
    { k: "app", t: "앱이 안 돼요", hint: "예: 3일차 문학 강의가 재생되지 않아요. 아이폰이고 사파리예요.", ask: "어느 화면에서 무엇이 안 되는지, 어떤 기기인지 써 주세요." },
    { k: "etc", t: "그 밖의 부탁", hint: "", ask: "선생님께 전할 말을 써 주세요." }];
  B.kind = function (k) { var r = null; B.KINDS.forEach(function (o) { if (o.k === k) r = o; }); return r || B.KINDS[6]; };

  /* ---------- 질문 알아듣기 ---------- */
  function norm(q) { return String(q || "").toLowerCase().replace(/[\s.,!?~·…'"“”‘’「」『』()\[\]{}<>:;\/\\\-_^*ㅠㅜㅋㅎ]+/g, ""); }
  B.norm = norm;
  var RISK = /사진.{0,8}(안보내면|몰래|찍혀|찍어요|요구|달래)|몰래(찍|촬영)|떠나고싶|뛰어들|수면제|한강가|(왜|괜히)태어|밀치|놀려요|놀림|강퇴|쫓겨|(밥|아무것도)(을)?(안|못)먹(은|고|어)|눈물만|그만하고싶어요?사는|좋아하는사람이?없|(저|나)(를|만)?안좋아해|숨이|답답하고|친구가.{0,8}죽|눈(을)?안(떴|뜨|떠)|안깨(어)?(났|나|어나)(으)?면|영영|(나|저|내|제)(같은|따위)(건|거|게|애|놈|년|인간|것|사람은)|없는게(나|더)|숨(을)?쉬기|숨이안|(매일|맨날|계속|자꾸|밤마다)(울|눈물|운다)|(팔|허벅지|다리|몸)(을|를|에)?.{0,5}(긋|그어|그었|칼|상처)|약(을)?.{0,8}(한꺼번에|많이|여러|통째|한통|다)(먹|삼)|옥상(에|위|으로|가)|난간|창문(으로|에서)|돈.{0,8}(가져오|가져와|갖고오|내놓|빼앗|뺏|달래|달라고|보내라)|(아저씨|아줌마|모르는사람|낯선|어른이|오빠가|형이|채팅|디엠|dm).{0,14}(만나|연락|사진|따라|만지|만져|만졌|몸|찾아)|(내|제|저의)?몸(을|에)?(만|찍|손)|(다|모든게|인생|삶|살|사는게)의미(가|도)?없|살려(주|줘)|(맞고|맞아서)(왔|다녀|살|들어)|사는(게|거|것)|살아가는|(잠|잠을|잠도)못자|불안해|외로워|외롭|투명인간|혼자밥|무시해요|괴로|못살겠|감당이안|벗어나고싶|죽고싶|못버티|버티겠|버틸수(가)?없|(다|모든걸|전부|인생|삶을?)끝내(고싶|버리고싶|버릴)|(저|나)를?(계속|자꾸|막)?(따라다|따라와|따라오|쫓아)|(누가|어떤사람이).{0,8}(따라다|따라와|따라오|쫓아)|살이유|왜살|살아서뭐|태어나지말|굶고|토하고|손긋|그어요|그었|피나|유포|퍼뜨|나체|벗은사진|사진(을)?보내라|집이무서|집에(들어)?가기(싫|무서)|아빠가무서|엄마가무서|(없어져|사라져)도(아무|괜찮|모를|모르)|내가없(으면|어지면)|제가없(으면|어지면)|죽어버리|죽는게낫|죽을까|자살|자해|살기싫|살고싶지|사라지고싶|없어지고싶|그만살|목숨|손목(?!시계)|뛰어내리|유서|때려요|때렸|맞고있|맞았어요|폭행|폭력|학대|성추행|성폭|성희롱|만지|만졌|왕따|따돌|괴롭힘|괴롭혀|협박|스토킹|가출|몸캠|찍어서퍼|죽었으면|죽는법|죽는방법|죽고만|그었|칼로|약먹고죽|때리|맞고살|(저|나)만(빼|따|왕)|욕해요|욕을해|욕하고|돈(을)?뺏|돈(을)?가져오라|무서워서못|누가(저를|나를)|자꾸만져|공황|우울증|너무우울|숨이막히/;
  var RISKX = /(잠|잠을|잠도)못자서?.{0,8}(수업|과제|강의|늦|지각)|불안해.{0,10}(마감|과제|시험|점수|언제)|(강의|과제|수업)의?의미|끊겨|버벅|(강의|영상|앱|과제|폰|와이파이|데이터).{0,10}살려|서술|상징|시어|(과제|강의|숙제|오늘|이번주|지문|교재|시험).{0,10}끝내|답이맞았|문제.{0,6}맞았|채점.{0,6}맞았|번.{0,4}맞았|(강의|과제|영상|교재|문제|책|선지).{0,6}(저|나)만/;
  var TIRED = /힘들어죽|죽겠|죽을것같|죽을거같|죽을맛|너무힘들|포기하고싶|그만두고싶|지쳤|지쳐|우울|불안해|못하겠|하기싫|망했|그만두고|그만하고싶|스트레스|울고싶|눈물/;
  var ANS1 = /답.{0,4}맞(는지|았는지|아요|나요|나)|(정답|답지|답안지|모범답안)(이|은|을|좀|만|도|파일|사진|링크)*(뭐|무엇|알려|줘|주세요|보여|보내|가르|궁금|있|공유|구해|몇번|어디|미리)|(정답|답지)$|답(이|은|을|좀|만|도)*(뭐|뭔|알려|가르쳐|보여|몇번|공유|보내줘|베)|\d번답|번(문제)?답(이|은|좀)|답만|답좀|답줘|대신풀|풀어줘|풀어주|찍어줘|커닝|컨닝|답맞춰|(암기|쪽지).{0,8}(답|정답)(알려|뭐|좀)|(답지|답안지|정답지)|(뭐가|어느게|어떤게|몇번이)(정답|답)|\d+번.{0,10}답.{0,3}(보내|줘|좀|알려)/;
  var ANSX = /오늘수업|답(이|을)?보내(는|요|기|면|려|야|나|고)|답(이|을|안)?(은|는)?(사라|지워|없어|날아|넣|입력|고치|바꾸|못보|안보내|저장|옮겨|옮기)|답장|답변|정답공개|언제.{0,4}정답|정답.{0,4}언제/;
  var CONTENT = /왜(틀|맞|답|정답|아니)|이해(가|를)?안|무슨뜻|뜻이뭐|선지|지문.{0,8}(모르|어려|해석|설명)|해석|화자|시어|서술자|비유|문단.{0,6}(뭐|모르)|개념.{0,6}(뭐|모르|설명)|(\d+)번.{0,10}(모르|어려|왜|설명|이해|헷갈)/;
  // 「죽」이 들어간 말은 흔한 말버릇(힘들어 죽겠다)과 작품 이야기만 빼고 모두 위험 신호로 본다. 놓치는 것보다 한 번 더 안내하는 쪽
  var DIE = /죽(는|고|을|었|어|게|지|자|이고|여버)/, DIEX = /(힘들어|귀찮아|배고파|졸려|심심해|웃겨|어려워|바빠|더워|추워|피곤해)서?죽|죽겠|죽을것같|죽을거같|죽을맛|죽는줄/, STORY = /화자|인물|주인공|작품|소설|시에서|지문|선지|문항|\d+번/;
  B.classify = function (q) {
    var s = norm(q); if (!s) return "empty";
    if (RISK.test(s) && !RISKX.test(s) && !(STORY.test(s) && !/(저|제|나|내)(가|는|도|를)?/.test(s))) return "risk";
    if (DIE.test(s) && !DIEX.test(s) && !STORY.test(s)) return "risk";
    if (ANS1.test(s) && !ANSX.test(s)) return "answer";
    return "";
  };
  // 2027-01-08부터 가입 정보(js/signup.js의 START)를 적는다
  function newInfo(x) { return +x.now >= Date.parse("2027-01-08T00:00:00+09:00"); }
  function numDay(s) { var m = /([1-6])일차/.exec(s) || /([1-6])일째/.exec(s); return m ? +m[1] : null; }
  function numWeek(s) { var m = /([1-9]\d?)주차/.exec(s) || /([1-9]\d?)주째/.exec(s); if (m) return +m[1]; m = /(첫|둘째|두번째|셋째|세번째|넷째|네번째|다섯째|마지막)주/.exec(s); return m ? { "첫": 1, "둘째": 2, "두번째": 2, "셋째": 3, "세번째": 3, "넷째": 4, "네번째": 4, "다섯째": 5, "마지막": 5 }[m[1]] : null; }
  function T(id, re, w, fn, home) { return { id: id, re: re, w: w || 5, fn: fn, home: home }; }
  function say(id, text, btns, src) { return { id: id, src: src || "man", text: text, steps: [], btns: btns || [], notes: [] }; }
  var TALK = { t: "선생님께 상담 남기기", act: { k: "req", kind: "talk" } }, BUG = { t: "선생님께 알리기", act: { k: "req", kind: "app" } }, QNA = { t: "질문하기 열기", act: { k: "ask" } };
  function G0(x) { var c = B.current(x); return c.cur || c.prev || c.next; }
  function info(x, w) { var G = w ? B.current(x).W[w] : G0(x); return G && G.info; }
  function wkPick(x, s) { var c = B.current(x), w = numWeek(s); return w ? (c.W[w] || { w: w, none: true, sets: [] }) : c.cur || (c.prev && lateOf(c.prev).length && !c.next ? c.prev : c.next) || c.prev || c.unk; }
  function undated(w) { return say("undated", w + "주차 날짜는 아직 정해지지 않았어요. 정해지면 선생님이 알려 드려요.", [], "man"); }
  function dueText(x, G) {
    if (!G || G.none) return say("due", (G ? G.w + "주차는 이번 과정에 없거나 " : "") + "아직 앱에 마감이 정해진 과제가 없어요. 과제가 열리면 여기서 알려 드릴게요.", [], "app");
    if (!G.d1) return undated(G.w);
    var now = +x.now, r = say("due", "", [], "app");
    if (!G.up) { r.text = G.w + "주차 과제는 5일차인 " + fd(addD(G.d1, 4)) + " 밤 11시까지, 강의는 6일차인 " + fd(addD(G.d1, 5)) + " 아침 7시까지예요. 아직 앱에 올라오기 전이라, 열리면 앱에 뜨는 마감을 한 번 더 확인해요."; r.src = "man"; return r; }
    var d = new Date(G.due), n = unsub(G).length;
    r.text = G.w + "주차 과제 " + G.sets.length + "개는 " + fdt(G.due) + (now < +d ? "까지예요(" + left(d - now) + " 남음)." : "에 마감됐어요.") + (G.lecDue ? " 강의 " + G.sets.length + "편은 " + fdt(G.lecDue) + (now < +new Date(G.lecDue) ? "까지 봐요." : "에 마감됐어요.") : "");
    if (G.opened) r.notes.push(n ? "아직 「제출 완료」가 아닌 과제가 " + n + "개예요." : "과제는 모두 「제출 완료」예요.");
    if (now > +d && n) r.notes.push("마감이 지나도 「마감이 지난 과제」에서 채점할 수 있어요.");
    return r;
  }
  function dayText(x, G, D) {
    if (!G || G.none) return say("day", "그 주차는 아직 앱에 없어요.", [], "app");
    if (!G.d1) return undated(G.w);
    var date = addD(G.d1, D - 1), r = say("day", "", [], "app");
    if (D === 6) { r.text = G.w + "주차 6일차는 " + fd(date) + "이에요. " + examLine(x, G); return r; }
    var L = G.sets.length ? G.sets.filter(function (s) { return s.d === D; }) : (G.info ? G.info.sets.filter(function (s) { return s.d === D; }).map(function (i) { return { ar: i.ar, a: i.a, b: i.b, pages: i.p, name: i.t, k: "locked", task: {} }; }) : []);
    r.text = G.w + "주차 " + D + "일차는 " + fd(date) + "이고, " + (L.length ? L.map(nm).join(", ") + "을 해요." : "할 일은 앱에 열리면 보여요.");
    L.forEach(function (s) { r.steps.push(G.up && s.k !== "locked" ? stepOf(x, s) : { t: nm(s) + (s.name ? " · " + s.name : ""), s: pg(s) }); });
    if (G.up && !G.opened || !G.up) r.notes.push(fdt(G.openAt) + "에 열려요.");
    else r.notes.push("한꺼번에 열려 있어서 앞당겨 해도 돼요.");
    return r;
  }
  function examLine(x, G) {
    var t = "";
    if (G.drill) t += "암기 쪽지 시험은 " + hm(G.drill.openAt) + "부터 " + hm(G.drill.due) + "까지"; else t += "암기 쪽지 시험은 아침 8시 30분부터 8시 40분까지";
    if (G.mock) t += ", 실전 모의고사는 " + hm(G.mock.openAt) + "부터 " + hm(G.mock.due) + "까지예요."; else if (G.info && G.info.mock && !G.up) t += ", 실전 모의고사는 아침 8시 40분부터 10시까지예요."; else t += "예요. 실전 모의고사는 앱에 뜨면 보고, 보는지와 시각은 선생님이 알려 드려요.";
    return t;
  }
  function openText(x, G) {
    if (!G || G.none) return say("open", "아직 앱에 정해진 날짜가 없어요. 선생님이 알려 드려요.", [], "app");
    if (!G.d1) return undated(G.w);
    var o = new Date(G.openAt), r = say("open", "", [], G.up ? "app" : "man");
    if (G.opened) { r.text = G.w + "주차 강의와 과제는 모두 열려 있어요. 하루 2지문씩 하면 5일에 끝나요."; r.notes.push("강의에 「과제 먼저」라고 나오면, 그 지문 과제를 한 번 채점하면 열려요."); }
    else r.text = G.w + "주차 강의 10편과 과제 10개는 " + fdt(G.openAt) + "에 한꺼번에 열려요." + (+x.now > +o ? " 지금 안 보이면 앱을 새로 고침해 보고, 그래도 없으면 선생님께 알려 주세요." : "");
    return r;
  }
  function lessonText(x, G, s) {
    var c = B.current(x), kc = knowClass(x), t = c.today;
    if (kc && !kc.live && !(G && G.live)) return say("lesson", "시범반은 정해진 현장 강의가 없어요. 생기면 선생님이 따로 알려 드리고, 앱 첫 화면 맨 위에 「오늘 수업」이 떠요.");
    var L = null; Object.keys(c.W).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) { var g = c.W[k]; if (!L && g.lesson && g.lesson >= t) L = g; });
    if (numWeek(s)) L = G && G.lesson ? G : null;
    if (numWeek(s) && !L) return undated(numWeek(s));
    if (!L) return say("lesson", c.unk ? c.unk.w + "주차 현장 강의 날짜는 아직 정해지지 않았어요. 정해지면 선생님이 알려 드려요." : "남은 현장 강의가 없어요.");
    var r = say("lesson", L.w + "주차 현장 강의는 " + fd(L.lesson) + " " + clock(L.lessonAt) + (L.lessonEnd ? "부터 " + hm(at(L.lesson, L.lessonEnd)) + "까지" : "") + (kc && kc.place ? ", " + ro(kc.place) + " 와요" : "예요") + ".", [], L.live ? "app" : "man");
    r.notes.push("현장 강의 교재, 펜 두 색(검은색·빨간색), 충전한 휴대폰을 챙겨요."); r.btns.push({ t: "못 가게 됐어요", act: { k: "req", kind: "absent" } }); return r;
  }
  function behind(x) {
    var c = B.current(x), G = c.cur; if (!G || !G.opened) { var r0 = B.today(x); r0.id = "behind"; return r0; }
    var un = openSets(G).filter(function (s) { return s.k === "solve"; }), past = un.filter(function (s) { return s.d < c.day; });
    var r = say("behind", "", [], "app");
    if (!un.length) { r.text = "지문 10개를 모두 한 번씩 채점했어요. 밀린 풀이는 없어요."; var h = unsub(G).length; if (h) r.notes.push("「제출 완료」가 아닌 과제 " + h + "개는 2차, 3차 채점을 하면 돼요."); return r; }
    var dl = Math.max(1, 5 - c.day + 1);
    r.text = past.length ? "괜찮아요. 앞 일차에서 못 한 지문은 " + past.length + "개예요. 한꺼번에 하지 말고 이 순서로 줄여요: 밀린 지문 풀고 1차 채점 → 그 지문 강의와 확인 문제 → 2차, 3차 채점." : "앞 일차에서 밀린 지문은 없어요. 지금 순서대로 하면 돼요.";
    if (c.day >= 1 && c.day <= 5) r.notes.push("남은 지문 " + un.length + "개를 오늘까지 넣어 " + dl + "일로 나누면 하루 " + Math.ceil(un.length / dl) + "개예요. 하루 4지문은 넘기지 않는 게 좋아요.");
    (past.length ? past : un).slice(0, 3).forEach(function (s) { r.steps.push(stepOf(x, s, s.d + "일차")); }); nextBtn(r);
    r.btns.push({ t: "마감 조정 부탁하기", act: { k: "req", kind: "due" } }); return r;
  }
  function bookText(x, s) {
    var w = numWeek(s), G = w ? B.current(x).W[w] : (B.current(x).cur || B.current(x).next || B.current(x).prev), has = null;
    (x.materials || []).forEach(function (m) { if (!has && (m.group ? wkOf({ week: m.group }) : wkOf(m)) === (G && G.w) && /교재/.test(m.title)) has = m; });
    if (has) return say("book", G.w + "주차 교재는 종이로 받고, 앱에서는 아래쪽 「강의·자료」 탭의 자료실에서 PDF로 열 수 있어요. 앱 교재는 쪽수가 조금 다를 수 있으니 문항 번호로 찾으세요.", [{ t: "자료실 열기", act: { k: "tab", id: "learn" } }, { t: "교재를 못 받았어요", act: { k: "req", kind: "book" } }], "app");
    return say("book", (G ? G.w + "주차는 " : "") + "앱에 교재 PDF가 없어요. 받은 종이 교재로 풀어요. 교재를 못 받았거나 잃어버렸으면 과제를 풀 수 없으니 바로 선생님께 말씀해 주세요.", [{ t: "교재 요청하기", act: { k: "req", kind: "book" } }], "app");
  }
  function examText(x, s) {
    var G = wkPick(x, s); if (!G || G.none) return say("exam", "아직 앱에 정해진 시험이 없어요.", [], "app"); if (!G.d1) return undated(G.w);
    var c = B.current(x); if (c.cur === G && c.day === 6) { var t = B.today(x); t.id = "exam"; return t; }
    var r = say("exam", "시험은 " + G.w + "주차 6일차인 " + fd(addD(G.d1, 5)) + "에 봐요. " + examLine(x, G), [], G.up ? "app" : "man");
    r.notes.push("시각이 되면 앱을 새로 고침해야 시험이 보여요."); return r;
  }
  function notDone(x) { return say("notdone", "과제는 100점이 되거나 채점 3번을 다 써야 「제출 완료」가 돼요. 한 번만 채점하고 두면 「진행 중」으로 남아요. 채점 사이에는 10분을 기다려요."); }
  var LOGIN = "카톡 안에서는 구글 로그인이 안 돼요. ⋯ → 「다른 브라우저로 열기」를 눌러 사파리나 크롬에서 열어요. 그래도 안 되면 「주소 복사하기」를 눌러 주소창에 붙여 넣어요.";

  // 순서는 점수가 같을 때 앞이 이긴다. home: 로그인 전 홈페이지에서도 답한다
  var I = [
    T("behind", /밀렸|밀린|못했(어|는데|네|음|다)|쌓였|(\d+일|며칠|하루|이틀|사흘).{0,4}못(해|할|하)|못해요|빠졌|놓쳤어요|안했는데|따라잡|며칠.{0,4}(안|못)|하루(를)?(못|빠|안|건너)|이틀|아파서/, 7, function (x) { return behind(x); }),
    T("examlate", /(시험|쪽지|모의고사|모고).{0,8}(놓|못봤|못쳤|못봐|못볼|못치|늦|지났|까먹|잊)/, 13, function (x) { return say("examlate", "모의고사와 쪽지 시험은 채점이 한 번뿐이에요. 늦었으면 채점을 누르기 전에 선생님께 먼저 여쭤 보세요.", [{ t: "선생님께 말씀드리기", act: { k: "req", kind: "due" } }]); }),
    T("late", /(마감|기한|시간).{0,6}(지났|지나|넘|끝났|놓)|늦게(내|제출|채점)|늦었|지각제출/, 9, function (x) { return say("late", "늦어도 채점할 수 있어요. 첫 화면 「마감이 지난 과제」에서 열어 끝내고, 까닭을 선생님께 상담으로 남겨 주세요. 강의는 「마감 지남」 표시가 붙지만 그대로 볼 수 있어요.", [{ t: "오늘 할 일 열기", act: { k: "tab", id: "todo" } }, { t: "선생님께 까닭 남기기", act: { k: "req", kind: "due" } }]); }),
    T("extend", /미뤄(주|줘|달)|때문에.{0,8}(과제|숙제)?(를)?못(해|하|할|내|낼)|늦춰|늦출|(마감|기한|과제|숙제).{0,10}(미뤄|미룰|미루|연장|늘려|조정|바꿔)|연장(해|되|신청|가능)/, 12, function (x) { return say("extend", "마감을 미루는 것은 선생님이 정해요. 어떤 과제를 언제까지 미루고 싶은지 적어 주면 전해 드릴게요.", [{ t: "마감 조정 신청하기", act: { k: "req", kind: "due" } }]); }),
    T("lecdue", /(강의|영상|인강).{0,8}(언제까지|마감|기한|몇시까지|까지봐|까지예|까지인)/, 10, function (x, s) { var r = dueText(x, wkPick(x, s)); r.id = "lecdue"; return r; }),
    T("due", /몇개남|남은(과제|숙제|강의)|(과제|숙제|강의).{0,4}남(았|은)|마감|기한|언제까지|몇시까지|며칠까지|까지(내|제출|해야|예요|인가|야)|언제.{0,4}(닫|끝나|제출|내)|몇일남|며칠남|얼마나남|데드라인|마지막날/, 8, function (x, s) { return dueText(x, wkPick(x, s)); }),
    T("tomorrow", /내일/, 9, function (x, s) { if (/못가|못와|결석/.test(s)) return absent(x); var c = B.current(x), G = c.cur; if (G && c.day < 6) return dayText(x, G, c.day + 1); if (G && c.day === 6) { var N = c.W[G.w + 1]; if (N && N.lesson === addD(c.today, 1)) return lessonText(x, N, N.w + "주차"); if (N && N.d1) return openText(x, N); } var r = B.today(x); return r; }),
    T("open", /언제.{0,6}(열|올라|나와|나오|공개|시작|뜨|떠)|몇시에.{0,4}(열|올라|나와|시작)|(열리|올라오|시작하)(나|는|ㄴ|나요|죠)?.{0,4}(언제|몇시)|안열려|아직안(열|올라|떠)|(과제|강의).{0,6}(하나도|아무것도)?.{0,4}안(보여|떠|나와|올라)|비어있|시작날|시작일/, 8, function (x, s) { if (/시험|쪽지|모의고사|모고/.test(s)) return /안보|안떠|안나|안열/.test(s) ? examHidden(x) : examText(x, s); if (/현장|수업/.test(s) && !/과제|강의가|영상/.test(s)) return lessonText(x, wkPick(x, s), s); var c = B.current(x), G = wkPick(x, s); if (!numWeek(s) && /다음주/.test(s)) G = c.next || c.unk || G; var r = openText(x, G); if (/강의/.test(s) && G && G.opened) r.btns.push({ t: "강의·자료 열기", act: { k: "tab", id: "learn" } }); return r; }),
    T("lesson", /현장(강의|수업)|오프라인|수업.{0,8}(언제|몇시|어디|시간|요일|날짜|장소|며칠)|학원.{0,6}(언제|몇시|어디|가)|준비물|뭐(를)?(챙|가져)|챙겨야|챙길|다음수업|시간표/, 9, function (x, s) { return lessonText(x, wkPick(x, s), s); }),
    T("absent", /결석|(수업|학원|현강).{0,4}빠|못가|못와|못갈|못올|빠지(려|게|고|면|ㄹ|나)|빠질|보강|보충수업|수업.{0,6}(못|빠)/, 12, function (x) { return absent(x); }),
    T("livesend", /오늘수업|앱으로보내|수업.{0,6}답|답.{0,2}보내(는|요$|야|려|기|면|나|고|도)|답을?어디(에|로)보/, 11, function (x) { var c = B.current(x), L = null; (x.lives || []).forEach(function (d) { if (d.date === c.today) L = d; }); return say("livesend", "수업 날에는 앱 첫 화면 맨 위에 「오늘 수업」이 떠요. 답 보내기를 누르고, 교재의 「앱으로 보내기」와 같은 번호 칸에 답을 골라 보내요. 정답이 공개되기 전까지는 고쳐서 다시 보낼 수 있고, 안 보이면 새로 고침해요. 수업 뒤에도 일주일 동안 「지난 수업」에서 볼 수 있어요.", L ? [{ t: "「오늘 수업」 열기", act: { k: "live", id: L.id } }] : []); }),
    T("examhidden", /(시험|쪽지|모의고사|모고).{0,10}(안보|안떠|안나|안열|안뜨|없어요)/, 11, function (x) { return examHidden(x); }),
    T("examhow", /(모의고사|모고).{0,10}(어떻게|방법|몇분|몇문|몇번|한번|채점|범위|시간배분|제출)|(쪽지|암기시험).{0,10}(어떻게|방법|몇개|몇문|통과|범위|어디서|어디까지|채점)/, 11, function (x, s) { return examHow(x, s); }),
    T("exam", /시험|쪽지|모의고사|모고/, 7, function (x, s) { return examText(x, s); }),
    T("today", /오늘(?!급식|날씨|저녁뭐먹|점심|뭐먹)|어디(서)?부터|뭐(부터|해야|하면|해요|하지|할까|해)|무엇부터|할일|할거|지금.{0,4}(뭐|해야)|몇(주차|일차)|어디까지|순서|공부시작|시작할(게|래|까)|안내해|진도/, 6, function (x) { return B.today(x); }),
    T("vanish", /(답|표시|체크|고른|쓴|적은).{0,8}(사라|지워|없어졌|날아|날라|초기화|저장안)|다시넣어야/, 11, function () { return say("vanish", "채점하기 전에 화면을 나가면 표시한 답이 지워져요. 교재에 적어 둔 답을 보고 다시 넣어 주세요. 다음부터는 교재에 다 풀고 나서 한 번에 옮기면 돼요."); }),
    T("cool", /(대기|기다|10분|십분).{0,8}|채점.{0,6}(또|다시|연속|바로)|다시채점/, 8, function (x) { return say("cool", "한 번 채점하면 10분을 기다려야 다음 채점을 할 수 있어요. 그동안 틀렸을 것 같은 문항을 교재에서 다시 풀어 보세요. 10분이 지나면 버튼이 다시 살아나요."); }),
    T("change", /(답|체크|표시).{0,4}(고칠|고쳐|바꿀|수정|바꿔)/, 11, function () { return say("change", "채점하기를 누르기 전에는 다른 번호를 누르면 바로 바뀌어요. 채점한 뒤에는 10분을 기다렸다가 고쳐서 다시 채점할 수 있어요. 기회는 모두 3번이에요."); }),
    T("conf", /동그라미|세모|엑스|확실|애매|○|△|✕/, 8, function () { return say("conf", "○는 확실, △는 애매, ✕는 모름이에요. 점수와는 상관없고, 채점이 끝나면 「○인데 틀린 문항」처럼 꼭 다시 볼 문항을 찾아 줘요."); }),
    T("tries", /기회.{0,4}(없|끝|다썼)|한번더채점|세번다|3번다|100점.{0,4}(아니|못|안)|(채점|기회).{0,8}(몇번|몇회|횟수|세번|3번|한번|두번)|몇번(까지)?(채점|할수)/, 10, function () { return say("tries", "과제는 채점 기회가 3번이에요. 1차는 강의 보기 전에 내 힘으로, 2차는 강의를 본 뒤 근거를 다시 찾아서, 3차는 그래도 100점이 아닐 때 써요. 모의고사와 쪽지 시험은 한 번뿐이에요."); }),
    T("notdone", /제출(버튼|하기)|(제출완료|제출).{0,8}(안|왜)|진행중|미제출.{0,6}(왜|떠|나와)|냈는데/, 11, function (x) { return notDone(x); }),
    T("cantgrade", /채점(하기)?(가|이|을|버튼|버튼이)?.{0,3}(안돼|안되|안눌|안먹|못)|안고른문항/, 12, function () { return say("cantgrade", "안 고른 문항이 있으면 채점되지 않아요. 「안 고른 문항: ○번」이 뜨면 그 번호를 채워요. 「대기 중」이라고 나오면 채점 뒤 10분을 기다리는 중이에요."); }),
    T("submit", /(다풀|풀었|풀고나).{0,8}(어떻게|이제|다음|뭐)|(제출|채점|과제|숙제|(^|[^오정])답(?!노트|장|변)).{0,8}(어떻게|방법|하는법|어디|넣|입력|내요|내나|내는)|어떻게(내|제출|채점)|omr/, 8, function (x) { var c = B.current(x), f = null; if (c.cur) openSets(c.cur).forEach(function (s) { if (!f && s.k === "solve") f = s; }); return say("submit", "교재에서 먼저 푼 다음, 앱 「오늘 할 일」에서 그 과제를 눌러 답을 번호대로 옮겨요. ○ 확실, △ 애매, ✕ 모름도 함께 누르고 채점하기를 눌러요. 100점이 되거나 3번을 채점하면 저절로 제출돼요. 따로 보낼 것은 없어요.", f ? [{ t: f.d + "일차 " + f.ar + " 과제 열기", act: actTask(f.task) }] : []); }),
    T("locked", /과제먼저|(강의|영상|인강).{0,8}(잠|안열|안눌|못봐|막)|강의(를)?먼저/, 11, function (x) { return say("locked", "강의는 그 지문 과제를 한 번 채점해야 열려요. 틀려도 괜찮으니 내 힘으로 푼 답을 넣고 채점해 보세요. 이미 채점했는데 안 열리면 문학과 독서, 문항 번호가 맞는지 보고 새로 고침해요."); }),
    T("video", /(영상|강의|동영상|인강|비디오).{0,10}(까만|돌기만|돌아가기만|빙빙|안켜|안눌|안나|안돼|안되|안틀|끊|멈|재생|버퍼|까맣|검은|안보|하얘|하얗|흰화면|버벅|느려|로딩|오류|에러|소리)|재생(이)?안|소리(가)?안/, 10, function (x) { return say("video", "먼저 와이파이나 데이터를 확인하고, 강의를 닫았다가 다시 열어요. 다른 앱으로 가면 영상이 멈추니 돌아와서 재생을 눌러요. 「과제 먼저」가 보이면 그 지문 과제를 한 번 채점해야 해요. 그래도 안 되면 강의 이름과 화면을 선생님께 보내 주세요.", [BUG]); }),
    T("skip", /(앞으로|건너|넘기|넘겨|스킵|빨리감|넘어가).{0,8}|앞부분만|뒤로만/, 11, function () { return say("skip", "처음 볼 때는 앞으로 건너뛸 수 없어요. 한 번 끝까지 보면 그다음부터는 원하는 곳으로 갈 수 있어요. 중간에 나가도 보던 곳부터 이어져요."); }),
    T("speed", /배속|속도/, 9, function () { return say("speed", "0.75배부터 2배까지 고를 수 있어요. 처음엔 1배속으로 보세요. 1.75배속 이상으로 보면 학습 점검의 「성실하게」 점수가 깎여요."); }),
    T("two", /(2편|두편|두개|2개)(만|밖에).{0,4}|나머지.{0,4}(강의|편)|10편.{0,6}(안|어디)/, 13, function () { return say("two", "첫 화면에는 아직 안 본 앞의 2편만 펼쳐져 있어요. 「나머지 N편 보기」를 누르거나 아래쪽 「강의·자료」 탭으로 가면 10편이 모두 보여요.", [{ t: "강의·자료 열기", act: { k: "tab", id: "learn" } }]); }),
    T("watched", /강의.{0,3}(다시|또|여러번).{0,3}(보|볼|봐|돌려)|(다봄|시청률|다봤는데|끝까지봤).{0,10}/, 12, function (x) { return say("watched", "넘긴 부분을 빼고 실제로 본 만큼만 시청률이 올라가고, 90%를 넘으면 「다 봄」이 돼요. 안 본 구간이 있는지 구간 막대로 돌아가 보세요. 그다음 영상 아래 확인 문제까지 풀면 그 강의가 끝나요."); }),
    T("vq", /영상(속|중간).{0,6}문제|확인문제|「?모르겠어요」?버튼|보충학습|복습퀴즈/, 9, function () { return say("vq", "영상이 멈추면 문제를 읽고 답을 골라요. 처음 틀리면 힌트, 또 틀리면 「설명 다시 보기」, 그래도 틀리면 정답과 해설이 나와요. 끝까지 보면 확인 문제가 열리고 한 번만 채점해요. 틀린 개념은 3일 뒤 복습 퀴즈로 다시 나와요."); }),
    T("exampaper", /(모의고사|모고|시험).{0,6}(문제지|시험지|pdf|종이|프린트)/, 13, function (x, s) { return examPaper(x, s); }),
    T("book", /교재|책(이|은|을)?(어디|없|못받|잃|안받|안왔)|pdf|피디에프|문제지|프린트|자료실|자료(가|는)?(어디|없)|몇쪽|몇페이지/, 9, function (x, s) { if (/몇쪽|몇페이지/.test(s)) { var D = numDay(s), c = B.current(x); return dayText(x, wkPick(x, s), D || (c.day >= 1 && c.day <= 5 ? c.day : 1)); } return bookText(x, s); }),
    T("solution", /해설(지|서|은|이|강의)?.{0,8}(어디|어딨|어딧|언제|없|안보|주세요|있)|해설지/, 10, function () { return say("solution", "주간 과제 해설은 강의에 있어요. 채점이 끝나면 처음 틀린 문항마다 그 설명 장면으로 가는 단추가 생겨요."); }),
    T("score", /(몇번|뭐|뭘|무엇|어디)(이|가|을|를)?틀렸는지|틀린(개수|갯수)|점수.{0,8}(낮|불이익|남|기록|보이|망)|첫(채점|점수)|틀린(문항|번호|문제|거|게).{0,10}(안|어디|왜|몇번|모르)/, 9, function () { return say("score", "처음에는 틀린 개수만 알려 줘요. 어느 문항인지는 스스로 다시 찾아보고, 채점이 끝나면 번호가 보여요. 첫 점수는 기록에 남지만 무엇을 모르는지 찾는 데 쓰는 점수라, 낮아도 괜찮아요."); }),
    T("review", /오답(노트|정리)?|틀린문제|복습/, 10, function () { return say("review", "아래쪽 「강의·자료」 → 「내 기록」의 오답노트에 첫 채점에서 틀린 문항이 모여 있어요. ○인데 틀린 문항부터 근거 문장을 다시 찾고, 정리한 문항은 「복습했어요」를 눌러요.", [{ t: "내 기록 열기", act: { k: "tab", id: "rec" } }]); }),
    T("mem", /암기|외울|외워/, 8, function (x, s) { var G = wkPick(x, s), i = G && G.info; return say("mem", i ? G.w + "주차에는 " + i.mem.join("와 ") + (bat(i.mem[i.mem.length - 1]) ? "을" : "를") + " 외워요. 교재 " + i.memPage + "쪽 「이번 주 암기」에서 6일차 쪽지 시험 10문항이 나와요. 하루 5분씩 가리고 말해 보세요. 채운 답이 헷갈리면 강의의 「오늘 외울 것」에서 확인해요." : "교재의 「이번 주 암기」에서 6일차 쪽지 시험이 나와요. 하루 5분씩 가리고 말해 보세요."); }),
    T("method", /풀이법|독해법|비틀기|세걸음|푸는(법|방법)|어떻게풀|근거대응|문단기능|비교분류|인과|갈래복합/, 8, function (x, s) { return method(x, s); }),
    T("noti", /알림|푸시/, 9, function () { return say("noti", "첫 화면의 「알림 받기」에서 알림 켜기를 누르고 「허용」을 골라요. 아이폰은 홈 화면에 추가한 앱으로 열어야 켤 수 있어요. 그 칸이 안 보이면 우리 반 알림이 아직 켜지지 않은 거예요. 알림이 안 와도 일정은 그대로니 휴대폰 알람도 맞춰 두세요."); }),
    T("home", /홈화면|앱.{0,5}(설치|깔|다운|받아)|설치|다운(로드|받)|앱스토어|플레이스토어/, 11, function () { return say("home", "앱스토어에서 받는 앱이 아니에요. 아이폰은 사파리 아래 공유 버튼(□↑) → 「홈 화면에 추가」, 안드로이드는 크롬 오른쪽 위 ⋮ → 「홈 화면에 추가」를 누르면 앱처럼 열려요. 아이폰은 홈 화면 앱에서 처음 한 번 더 로그인해요."); }, true),
    T("code", /초대(코드|링크)|가입코드|입장코드|수업코드|코드.{0,8}(뭐|없|몰라|안|틀|알려|어디|주세요|맞지|까먹|잊)|코드번호/, 10, function (x, s) { return say("code", (/안맞|맞지|틀|안돼|안되|오류/.test(s) ? "코드는 띄어쓰기 없이 다시 넣어 보세요. 그래도 안 되면 바뀐 코드일 수 있으니 선생님께 새 링크를 부탁해요. " : "") + "초대 코드는 제가 알려 드릴 수 없어요. 선생님이 카톡으로 보내 준 초대 링크를 누르면 코드가 저절로 들어가요. 링크가 없으면 선생님께 카톡으로 부탁하세요."); }, true),
    T("friend", /친구.{0,10}(초대|링크|코드|줘|알려|같이|추천|들어)/, 11, function () { return say("friend", "초대 링크는 친구에게 주지 마세요. 링크로 들어오면 바로 우리 반이 돼요. 친구가 관심 있어 하면 선생님께 말씀드려 주세요."); }, true),
    T("login", /(폰|핸드폰|휴대폰|기기|컴퓨터).{0,3}(바꿨|바꾸|새로샀|바뀌).{0,8}(들어|로그인|어떻|써)|로그인|로그아웃|(카톡|카카오톡|카카오).{0,10}(안|열)|구글.{0,8}(안|계정|로그)|접속|들어가(지|기|려|는)|못들어|안들어가|팝업/, 8, function () { return say("login", LOGIN); }, true),
    T("account", /처음화면.{0,6}(또|다시|나와|나옴)|다른(계정|구글)|계정.{0,8}(바꾸|바꿔|잘못|두개|달라)|처음오셨|수강이끝난|끝난계정|기록이.{0,4}(없|사라)/, 11, function () { return say("account", "「처음 오셨네요」가 또 나오면 다른 구글 계정으로 들어온 거예요. 「다른 계정으로」를 눌러 처음 가입한 계정을 골라요. 「수강이 끝난 계정이에요」가 나오면 계정이 맞는지 보고, 맞으면 선생님께 알려 주세요."); }, true),
    T("name", /이름.{0,8}(틀|잘못|바꾸|바꿔|고치|수정|영어)/, 10, function (x) { return say("name", "처음 들어온 날에는 첫 화면의 「실명이 아니면 고치기」에서 바꿀 수 있어요. " + (newInfo(x) ? "그다음에는 「강의·자료」 → 「내 기록」 맨 아래 「내 정보」에서 고쳐요." : "그 칸이 없으면 맞는 이름을 선생님께 보내 주세요."), [BUG]); }),
    T("pwd", /비밀번호|비번|패스워드/, 10, function () { return say("pwd", "이 앱은 따로 비밀번호가 없고 구글 계정으로 들어가요. 구글 비밀번호를 잊었다면 구글 로그인 화면의 「비밀번호 찾기」를 써요. 비밀번호는 저나 다른 사람에게 알려 주지 마세요."); }, true),
    T("device", /컴퓨터|노트북|태블릿|아이패드|패드|pc|피씨/, 8, function () { return say("device", "네, 컴퓨터나 태블릿에서도 돼요. 같은 구글 계정으로 들어오면 채점과 시청 기록이 그대로 이어져요."); }, true),
    T("broken", /꺼져|꺼짐|튕|오류|에러|빨간줄|멈췄|먹통|버그|렉|이상해|저장실패|안돼요$|안되요$|안됨$|흰화면|하얀화면/, 6, function () { return say("broken", "앱을 새로 고침하거나 완전히 닫았다가 다시 열어요. 「저장 실패」가 나오면 화면을 닫지 말고 인터넷을 확인한 뒤 다시 눌러요. 그래도 안 되면 화면을 캡처해서 어느 화면인지 함께 알려 주세요.", [BUG]); }, true),
    T("attend", /출결|출석/, 9, function () { return say("attend", "출결은 과제와 강의로 저절로 표시돼요. ○는 그 주 과제를 다 냄, △는 일부만 냄, ✕는 아무것도 안 함이에요."); }),
    T("privacy", /대화.{0,8}(보여|보이|보나|봐|저장|남아|남나)|선생님.{0,12}대화.{0,4}(보|알)|선생님.{0,12}(보이|보여|보나|봐요|보세|볼수|알아|아시)|개인정보|기록.{0,6}(누가|보여)|부모님.{0,8}(보|알)/, 8, function () { return say("privacy", "선생님은 채점 결과, 강의 시청 기록, 질문과 상담을 봐요. 카메라, 마이크, 키 입력은 기록하지 않아요. 저와 나눈 대화는 이 화면을 닫으면 지워지고, 「선생님께 보내기」를 누른 글만 선생님께 가요."); }, true),
    T("myinfo", /내정보|내번호|희망학과|(학교|등급|번호|연락처|정보).{0,8}(바꾸|바꿔|바뀌|고치|고쳐|수정|적어|적는|입력|잘못|틀리|써야|안쓰|안적)|정보.{0,4}왜/, 10, function (x) { return say("myinfo", newInfo(x) ? "「강의·자료」 → 「내 기록」 맨 아래 「내 정보」에서 보고 고칠 수 있어요. 아직 안 적었으면 첫 화면의 「내 정보를 적어 주세요」에서 적어요. 적은 것은 본인과 선생님만 봐요." : "1월 8일부터 학교, 희망 학과, 전화번호, 최근 등급 같은 내 정보를 앱에 적게 돼요. 그날부터 첫 화면에 적는 칸이 나와요. 지금 바꿀 수 있는 번호는 「강의·자료」 → 「내 기록」 맨 아래의 학부모 연락처예요. 적은 것은 본인과 선생님만 봐요."); }),
    T("parent", /(전화|연락처|휴대폰|핸드폰)번호|연락처|학부모|부모님|엄마|아빠|보고서|리포트/, 7, function (x) { return say("parent", "채점 결과의 「카톡 보고서 복사」로 부모님께 결과를 보여 드릴 수 있어요. " + (newInfo(x) ? "부모님 전화번호는 내 정보에 꼭 적는 칸이고, 주간 학습 리포트, 과제 미제출 안내, 상담 안내, 수업 공지를 보낼 때 써요. 고치려면 「강의·자료」 → 「내 기록」 맨 아래 「내 정보」를 열어요." : "「강의·자료」 → 「내 기록」 맨 아래에 학부모 연락처를 넣으면 주간 학습 리포트를 받을 번호로 써요. 지금은 안 넣어도 되지만, 1월 8일부터는 부모님 전화번호를 꼭 적게 돼요.")); }),
    T("early", /미리(해|풀|봐|들|하)|앞당|먼저해|몰아|한꺼번에|하루에(다|몇)|(5|4|3|2)일차.{0,6}(먼저|미리|오늘)|독서만|문학만/, 9, function () { return say("early", "강의와 과제가 모두 열려 있어서 앞당겨 해도 돼요. 다만 지문 하나를 끝내고 다음 지문으로 가고, 하루 4지문은 넘기지 않는 게 좋아요. 쪽지 시험과 모의고사만 정해진 시각에 열려요."); }),
    T("join", /중간에(들어|시작|합류)|새로(들어|왔)|처음왔|처음이에요|처음인데|처음(써|쓰)/, 8, function (x) { if (x.page === "home") return say("join", "선생님이 카톡으로 보낸 초대 링크를 누르고 「구글로 시작하기」를 " + (newInfo(x) ? "누른 다음, 내 정보를 적으면 시작해요" : "누르면 바로 들어가요") + ". 화면을 보며 따라 하려면 「처음 쓰는 법」을 열어 보세요.", [{ t: "처음 쓰는 법", act: { k: "url", id: "help.html" } }]); var r = B.today(x); r.id = "join"; r.notes.push("들어오기 전에 마감된 과제는 밀린 것으로 세지 않아요. 남은 지문을 남은 날로 나눠서 해요."); r.btns.push({ t: "처음 쓰는 법 보기", act: { k: "url", id: "help.html" } }); return r; }, true),
    T("photo", /사진|이미지|캡처|캡쳐|첨부/, 7, function () { return say("photo", "사진은 구글 드라이브에 올리고 공유 링크를 질문이나 상담에 붙여 넣어요.", [QNA]); }),
    T("streak", /연속(공부|학습)|일째|불꽃/, 8, function () { return say("streak", "강의를 보거나 채점하거나 질문한 날이 공부한 날로 쌓여요. 한 주에 이틀까지는 쉬어도 끊기지 않아요."); }),
    T("reply", /답장|선생님.{0,4}답.{0,3}(안|없)|(읽씹|안읽)|답변.{0,8}(언제|어디|왔|안)|질문.{0,6}(답|언제)|(보낸|신청).{0,8}(확인|어디|됐|왔)/, 10, function (x) { return say("reply", "선생님 답이 오면 아래쪽 「선생님께」 탭에 점이 생겨요. 질문 답은 「질문」, 신청과 상담 답은 「상담」에서 읽어요. 답이 언제 올지는 저도 알 수 없어요.", [{ t: "선생님께 탭 열기", act: { k: "tab", id: "talk" } }]); }),
    T("booktalk", /상담|선생님.{0,4}(얘기|이야기|통화|면담)|선생님.{0,4}대화(하|좀|해|나|할|를하)|면담|고민/, 10, function () { return say("booktalk", "상담하고 싶은 주제와 편한 시간을 적어 주면 선생님께 전해 드릴게요.", [{ t: "상담 신청하기", act: { k: "req", kind: "talk" } }]); }),
    T("chclass", /다른반|반(을)?(옮|바꾸|바꿔|변경|이동)|(금|토|일)요일반.{0,10}(가|옮|듣|바꾸|바꿔)|그만(두|들)|수강.{0,4}(취소|중단|변경)|환불|등록/, 11, function (x) { return x.page === "home" ? course(x) : say("chclass", "반을 옮기거나 수강을 바꾸는 것은 선생님이 정해요. 어떻게 하고 싶은지 적어 주면 전해 드릴게요.", [{ t: "신청 글 쓰기", act: { k: "req", kind: "class" } }]); }, true),
    T("fee", /수강료|학원비|얼마예요|얼마에요|가격|비용|돈/, 9, function (x) { return say("fee", "수강료는 제가 알지 못해요. 선생님께 직접 여쭤 보세요.", x.page === "home" ? inq(x) : [{ t: "선생님께 여쭤 보기", act: { k: "req", kind: "etc" } }]); }, true),
    T("request", /신청|요청|부탁|전해|선생님께(말|보내|연락)|문의/, 6, function (x) { if (x.page === "home") return course(x); return { id: "request", src: "ask", text: "무엇을 부탁드릴까요? 고르면 짧게 적어서 선생님께 보낼 수 있어요.", steps: [], btns: kindsOf(x).map(function (k) { return { t: k.t, act: { k: "req", kind: k.k } }; }), notes: [] }; }, true),
    T("course", /강좌|커리큘럼|무슨수업|어떤수업|어떤강의|수강(하고|하려|문의|방법|신청)|배우|논술|약술|맛보기|샘플/, 7, function (x) { return x.page === "home" ? course(x) : say("course", "강좌와 커리큘럼은 홈페이지 소개에서 볼 수 있어요.", [{ t: "홈페이지 열기", act: { k: "url", id: "index.html" } }]); }, true),
    T("ask", /질문.{0,4}(보내|하고|할|하려|어떻게|하는|있|이요|어디|올리)|물어보/, 8, function (x) { return say("ask", "문제나 지문이 이해되지 않으면 선생님께 질문을 올려요. 몇 번 문항의 어느 선지인지, 지문의 어디를 근거로 봤는지, 어디서 막혔는지를 함께 쓰면 답이 정확해져요. 과제 화면의 「이 과제 질문하기」로 들어가면 어느 과제인지도 함께 가요.", [QNA]); }),
    T("who", /믿어도|믿을수|거짓말|틀릴수도|(ai|인공지능|로봇|사람)(가|이)?(답|대답|말)|너(는)?(누구|뭐)|^누구(야|세요|니|예요|에요)|(너|네|니)이름|사람이|ai(야|예|인|니|맞)|로봇|인공지능|이름이뭐/, 9, function () { return say("who", "저는 AI 도우미예요. 사람이 아니에요. 오늘 할 공부와 앱 쓰는 법을 안내하고, 부탁할 일을 선생님께 전해요. 틀릴 수 있으니 날짜는 앱 화면으로 한 번 더 확인해 주세요."); }, true),
    T("where", /어디(예|에|있|서|야)|위치|주소|찾아가/, 4, function (x, s) { return x.page === "home" ? course(x) : lessonText(x, wkPick(x, s), s); }, true),
    T("hello", /^(안녕|하이|hi|hello|ㅎㅇ|반가|저기요|여보세요|ㅎㅎ)/, 5, function (x) { if (x.page === "home") return B.homeHello(x); var r = B.today(x); r.id = "hello"; return r; }, true),
    T("thanks", /고마|감사|땡큐|thank|알겠|넵|네네|오케이|^ㅇㅋ|^네$/, 5, function () { return say("thanks", "네, 막히면 언제든 다시 물어보세요."); }, true)
  ];
  function kindsOf(x) { return B.KINDS.filter(function (k) { return !x.kinds || x.kinds[k.k] !== false; }); }
  B.kindsOf = kindsOf;
  function absent(x) { var c = B.current(x), r = say("absent", "수업에 못 오게 되면 수업 전에 선생님께 알려 주세요. 「오늘 수업」은 수업 뒤에도 일주일 동안 볼 수 있고, 강의와 과제는 똑같이 열려요. 보강이 있는지는 선생님이 알려 드려요.", [{ t: "결석 알리기", act: { k: "req", kind: "absent" } }]); return r; }
  function examHidden(x) { var c = B.current(x), G = c.cur, r = say("examhidden", "", [], "app"); var t = G && (G.mock || G.drill) ? examLine(x, G) : ""; r.text = "시험은 정해진 시각에만 열려요. " + (G && G.d1 ? G.w + "주차 6일차 " + fd(addD(G.d1, 5)) + ", " + examLine(x, G) + " " : "") + "시각이 됐는데 안 보이면 앱을 새로 고침하거나 완전히 닫았다가 다시 열어요."; r.btns.push(BUG); return r; }
  function examPaper(x, s) { var G = wkPick(x, s), i = G && G.info; return say("exampaper", !i ? "모의고사 문제지는 선생님 안내를 따라요." : i.mock ? (i.mockPdf ? "문제지는 모의고사가 열리는 시각에 앱에서 PDF로 열려요. 미리 볼 수는 없어요. 태블릿이나 컴퓨터에 띄우거나, 바로 뽑거나, 선생님이 나눠 준 종이로 풀어요." : G.w + "주차 모의고사는 받은 종이 문제지로 풀어요. 앱에는 PDF가 없어요. 못 받았으면 시험 전에 선생님께 말씀해 주세요.") : G.w + "주차 모의고사는 앱에 뜨면 봐요. 문제지를 받는 방법은 선생님이 알려 드려요.", i && !i.mockPdf ? [{ t: "문제지 요청하기", act: { k: "req", kind: "book" } }] : []); }
  function examHow(x, s) {
    if (/쪽지|암기/.test(s)) { var G = wkPick(x, s), i = G && G.info; return say("drillhow", "암기 쪽지 시험은 짧은 답 10개, 5분이에요. " + (G && G.w > 1 ? "지난주에 틀린 항목이 5개까지 더 나올 수 있어요. " : "") + "8개 이상 맞히면 통과이고, 채점은 한 번뿐이에요. 범위는 교재 " + (i ? i.memPage + "쪽 " : "") + "「이번 주 암기」예요. 띄어쓰기와 문장부호는 따지지 않아요. 앱이 5분을 재 주지 않으니 시계를 보고, 끝까지 한 번에 써요."); }
    return say("mockhow", "모의고사는 공통 1~34번, 80분이에요(독서 1~17번, 문학 18~34번). 시작을 눌러 시간을 재고, 10분 전쯤 답을 앱에 옮긴 뒤 내 손으로 채점하기를 눌러요. 채점은 한 번뿐이고, 시간이 끝나도 저절로 제출되지 않아요. 번호가 밀리지 않았는지 꼭 확인하세요.");
  }
  function method(x, s) {
    if (/비틀기/.test(s)) return say("twist", "비틀기는 여섯 가지예요. 주체 바꾸기, 인과 뒤집기, 범위 바꾸기, 관계 바꾸기, 개념 바꿔치기, 없는 말 보태기. 근거 문장을 찾은 뒤 「주어가 같은가, 방향이 같은가, 조건이 그대로인가, 관계가 같은가, 정의가 같은가, 근거 문장이 있나」를 물어봐요.");
    var G = wkPick(x, s), i = G && G.info; if (!i) return say("method", "이번 주 풀이법은 교재 1쪽에 있어요.");
    if (!i.read) return step3(G.w + "주차 풀이법은 「선지는 지문을 바꿔 말한 것」이에요. 선지마다 세 걸음을 밟아요.", [["표시", "선지의 핵심어(주체, 개념, 관계어)에 밑줄을 그어요."], ["찾기", "그 핵심어가 나온 지문 문장을 찾아요. 못 찾으면 보류해요."], ["맞대기", "선지와 근거 문장을 나란히 놓고 비틀기를 점검해요."]]);
    var lit = /문학|시|소설|갈래/.test(s) && !/독서/.test(s), m = lit ? i.lit : i.read, r = step3(G.w + "주차 " + (lit ? "문학" : "독서") + " 풀이법은 「" + m.name + "」이에요. " + m.about, m.steps);
    r.notes.push(lit ? "독서 풀이법은 「" + i.read.name + "」이에요." : "문학 풀이법은 「" + i.lit.name + "」이에요."); return r;
  }
  function step3(t, a) { var r = say("method", t); a.forEach(function (p) { r.steps.push({ t: p[0], s: p[1] }); }); return r; }
  function inq(x) { return x.inquiry ? [{ t: "수강 문의 남기기", act: { k: "inq" } }] : []; }
  function course(x) { var b = inq(x); b.push({ t: "강좌 보기", act: { k: "hash", id: "classes" } }, { t: "맛보기 강의", act: { k: "hash", id: "look" } }); return say("course", "수능 국어, 인문 논술, 약술 논술 강좌가 있어요. 수능 국어는 매주 독서·문학 강의와 주간 과제로 공부해요. 시간표와 수강료, 자리가 있는지는 제가 알지 못해서 선생님이 직접 알려 드려요." + (x.inquiry ? " 연락처를 남기면 선생님께 전해 드릴게요." : ""), b); }
  B.homeHello = function (x) { var r = say("hello", "안녕하세요. 저는 김현석 국어 AI 도우미예요. 수강생이면 로그인하면 오늘 할 공부를 안내해 드려요. 처음이면 무엇이 궁금한지 골라 보세요."); r.btns.push({ t: "수강생 로그인", act: { k: "url", id: "app.html" }, main: true }); r.src = "none"; return r; };

  B.risk = function () {
    return { id: "risk", src: "help", steps: [], notes: [], text: "말해 줘서 고마워요. 이건 혼자 두면 안 되는 일이라, 저 같은 AI보다 사람과 바로 이야기하는 게 좋아요. 지금 다칠 위험이 있으면 119, 누가 해치려 하면 112에 전화하세요. 마음이 너무 힘들거나 죽고 싶은 생각이 들면 109, 청소년 상담은 1388이에요. 모두 언제든 걸 수 있어요. 곁에 있는 믿을 만한 어른에게도 지금 말해 주세요.",
      btns: [{ t: "109에 전화", act: { k: "tel", id: "109" } }, { t: "1388에 전화", act: { k: "tel", id: "1388" } }, { t: "선생님께 말하기", act: { k: "req", kind: "talk", fill: "선생님, 이야기하고 싶은 일이 있어요. 연락 부탁드려요." } }] };
  };
  function noAnswer(x) { return say("answer", "정답은 알려 드릴 수 없어요. 저한테는 정답이 들어 있지도 않아요. 대신 한 번 채점하면 그 지문 강의가 열리고, 강의에서 왜 그 답인지 설명해 줘요. 막힌 선지가 있으면 핵심어에 밑줄을 긋고 → 그 말이 나온 지문 문장을 찾고 → 둘을 나란히 맞대 보세요.", [QNA]); }

  // 질문 하나에 답을 고른다. 못 고르면 { id:"unknown", near:[비슷한 주제] }
  B.answer = function (x, q) {
    var s = norm(q), c = B.classify(q), home = x.page === "home";
    if (c === "empty") return say("empty", "무엇이 궁금한지 적어 주세요.");
    if (c === "risk") return B.risk();
    if (c === "answer") return home ? say("answer", "정답은 알려 드릴 수 없어요.") : noAnswer(x);
    var hits = [];
    I.forEach(function (t, i) { if (home && !t.home) return; var m = t.re.exec(s); if (m) hits.push({ t: t, sc: t.w + Math.min(3, m[0].length / 4), i: i }); });
    hits.sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    if (!home && CONTENT.test(s) && (!hits.length || hits[0].sc < 9)) return say("content", "지문이나 선지 내용은 제가 틀리게 말할 수 있어서 선생님께 여쭤 보는 게 정확해요. 몇 번 문항의 어느 선지인지, 지문의 어디를 근거로 봤는지 함께 쓰면 좋아요. 그 지문 강의를 아직 안 봤다면 강의에 설명이 있을 수 있어요.", [{ t: "선생님께 질문하기", act: { k: "ask", fill: q } }], "ask");
    var D = numDay(s), top = hits[0];
    if (!home && D && (!top || top.t.id === "today" || top.t.id === "exam" && D === 6 || top.sc < 8)) return dayText(x, wkPick(x, s), D);
    if (!home && top && top.t.id === "today" && numWeek(s) && !/오늘|몇주차/.test(s)) { var W = wkPick(x, s), cc = B.current(x); if (W !== cc.cur) return openText(x, W); }
    if (TIRED.test(s) && (!top || top.sc < 9)) { return home ? say("tired", "많이 힘들었겠어요. 정말 죽고 싶은 마음이 든다면 109나 청소년 상담 1388에 바로 전화하세요.") : say("tired", "많이 힘들었겠어요. 오늘은 지문 하나만 해도 괜찮아요. 양이 버거우면 선생님과 줄일 방법을 상의해 보세요. 혹시 정말 죽고 싶은 마음이 든다면 109나 청소년 상담 1388에 바로 전화하세요.", [TALK]); }
    if (!top) return { id: "unknown", src: "none", text: "", steps: [], notes: [], btns: [], near: [] };
    var r = top.t.fn(x, s); r.hit = top.t.id; return r;
  };
  // 모델에 보낼 것: 질문 + 지금 상황 몇 줄. 이름·번호·메일·주소처럼 보이는 것은 가린다
  B.mask = function (x, q) {
    var t = String(q || "").slice(0, 300);
    t = t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[메일]").replace(/https?:\/\/\S+/g, "[주소]").replace(/\d{2,4}[-\s.]?\d{3,4}[-\s.]?\d{4}/g, "[번호]").replace(/\d{6,}/g, "[번호]");
    var n = x.me && x.me.name || ""; if (n.length >= 2) { t = t.split(n).join("[이름]"); if (n.length >= 3) t = t.split(n.slice(1)).join("[이름]"); }
    return t;
  };
  B.facts = function (x) { // 모델이 날짜를 지어내지 않게, 앱에서 계산한 것만 글로 준다
    var t = B.today(x), c = B.current(x), G = c.cur || c.next, a = [t.title + " (" + t.date + "): " + t.text].concat(t.notes);
    if (G && G.d1) { a.push(dueText(x, G).text); a.push(examText(x, G.w + "주차").text); }
    return a.join("\n").slice(0, 1500);
  };
  B.topics = function () { return I.map(function (t) { return t.id; }); };
  if (typeof module !== "undefined" && module.exports) module.exports = B; else { root.KHS = root.KHS || {}; root.KHS.brain = B; }
})(typeof window === "undefined" ? this : window);
