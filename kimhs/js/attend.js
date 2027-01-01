/* 현장 출석 (ES5)
   학생: 수업 시간에 「오늘 수업」 맨 위의 「출석하기」를 한 번 누른다. 깜빡해도 수업 시간에 교재 답을 보내면 출석으로 적힌다.
   선생님: 수업 때 할 일이 없다. 반별 출석부에서 누가 몇 시에 왔는지 보고, 고칠 것만 고친다.
   과제와 강의로 저절로 매기는 「온라인 출결」(common.js의 attendance)과는 다른 기록이다.
   - 학생이 누른 것: 자기 submissions 문서의 live._att.
   - 선생님이 고친 것: 같은 문서의 feedback.att. Firestore 규칙이 feedback을 학생이 못 쓰게 막는다. 규칙은 그대로 쓴다.
   - 지각 기준을 바꾼 수업만 lessons 문서(att-…, kind:"attend")가 생긴다. */
(function () {
  var U = KHS.u, S = KHS.store, esc = U.esc, $ = U.$, $$ = U.$$;
  var A = KHS.attend = {};
  A.START = "2027-01-08"; // 처리방침에 출석 기록이 들어간 시행일. 이 날짜 앞의 수업은 출석을 모으지 않는다 (끼우기.py가 privacy.html에서 읽어 넣는다)
  A.LATE = 10;            // 시작하고 이만큼 지나 확인하면 지각(분). 0이면 지각을 저절로 매기지 않는다
  A.BEFORE = 30;          // 수업 시작 몇 분 전부터 누를 수 있는지
  A.LONG = 210;           // 수업 시작 뒤 몇 분까지 출석으로 받는지(7시 수업이면 10시 반)
  A.NAME = { here: "출석", late: "지각", absent: "결석", wait: "아직", none: "기록 없음" };

  function p2(n) { return ("0" + n).slice(-2); }
  function ymd(d) { d = new Date(d); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function hm(t) { var d = new Date(t); return p2(d.getHours()) + ":" + p2(d.getMinutes()); }
  function day(s) { return U.fmtDate(s + "T12:00:00"); }
  function md(s) { return +s.slice(5, 7) + "/" + +s.slice(8, 10); }
  function why(e) { return (e && e.message) || "연결 오류"; }
  A.docId = function (id) { return "att-" + id; };
  A.on = function (d) { return d.date >= A.START; };

  // 그 수업에서 출석을 받는 시간. 시각이 없는 수업은 그날 하루
  A.span = function (d) { var s = new Date(d.date + "T" + (d.time || "00:00") + ":00").getTime(); return d.time ? { from: s - A.BEFORE * 60000, start: s, to: s + A.LONG * 60000 } : { from: s, start: s, to: s + 86400000 - 1 }; };
  function within(d, t) { var w = A.span(d); return t >= w.from && t <= w.to; }

  /* ---------- 한 학생의 출석: 모든 화면이 이 함수 하나로 정한다 ---------- */
  // 누른 때: 서버 시각(sv)이 있으면 그것, 없으면 휴대폰 시각
  A.when = function (rec) { if (!rec) return 0; var s = rec.sv; return s && s.toMillis ? s.toMillis() : s && s.seconds ? s.seconds * 1000 : new Date(rec.at).getTime(); };
  function answers(sub) { var l = sub && sub.live || {}; return Object.keys(l).filter(function (k) { return k.charAt(0) !== "_"; }).map(function (k) { return new Date(l[k].at).getTime(); }); }
  function inAnswers(d, sub) { return answers(sub).filter(function (t) { return within(d, t); }).sort(); } // 수업 시간에 보낸 답
  // d: 현장 강의 문서, att: 지각 기준 문서(없으면 null), sub: 학생이 낸 문서(없으면 null), called: 이 수업에서 한 명이라도 출석이 적혔는지
  A.status = function (d, att, sub, stu, called) {
    var r = sub && sub.live && sub.live._att, mark = sub && sub.feedback && sub.feedback.att, t = A.when(r), ans = inAnswers(d, sub), now = Date.now();
    var o = { k: "none", at: t, by: "" };
    if (r && !within(d, t)) { r = null; o.at = 0; }
    if (mark && A.NAME[mark.m]) { o.k = mark.m; o.by = "teacher"; return o; }
    if (r) {
      var lim = att && att.late != null ? att.late : A.LATE; o.by = "phone"; o.k = d.time && lim > 0 && t >= A.span(d).start + lim * 60000 ? "late" : "here";
      return o;
    }
    if (ans.length) { o.k = "here"; o.by = "answer"; o.at = ans[0]; return o; } // 누르는 것을 깜빡했지만 수업 시간에 답을 보냄
    if (stu && stu.joinedAt && ymd(stu.joinedAt) > d.date) return o;
    o.k = now <= A.span(d).to ? "wait" : called ? "absent" : "none"; return o;
  };

  /* ================= 학생 ================= */
  function rec(sub) { return sub && sub.live && sub.live._att; }
  function myMark(sub) { var m = sub && sub.feedback && sub.feedback.att; return m && A.NAME[m.m] ? m.m : ""; }
  // 첫 화면 「오늘 수업」 카드의 단추 말. 출석 전이면 출석부터
  A.homeLabel = function (d, sub, label) { return A.on(d) && within(d, Date.now()) && !rec(sub) && !myMark(sub) && !inAnswers(d, sub).length ? "출석하기" : label; };
  A.pastLabel = function (d, sub) { var m = myMark(sub), o = A.on(d) ? A.status(d, null, sub, null) : { k: "none" }; return m ? A.NAME[m] + " · " : o.at ? hm(o.at) + " 출석 · " : ""; };
  // o: { doc, sub, me, done }
  A.mount = function (box, o) {
    A.redraw = null; if (!box || !A.on(o.doc)) return;
    var d = o.doc, busy = false, msg = "", last = "";
    function html() {
      var s = A.status(d, null, o.sub, null), m = myMark(o.sub), now = Date.now(), w = A.span(d);
      if (m || s.at) return '<section class="at-done ' + (m || "sent") + '"><i aria-hidden="true">' + (m === "absent" ? "–" : "✓") + '</i><div><b>' + (m ? "선생님이 " + A.NAME[m] + "으로 적었어요" : "출석했어요" + (s.at ? " · " + hm(s.at) : "")) + '</b>' + (!m && s.by === "answer" ? '<p>수업 시간에 답을 보내서 출석으로 적혔어요.</p>' : '') + '</div></section>';
      if (ymd(now) !== d.date) return "";
      if (now < w.from) return '<section class="at-card"><b>출석은 ' + hm(w.from) + '부터 할 수 있어요</b></section>';
      if (now > w.to) return '<section class="at-card"><b>출석 시간이 끝났어요</b><p>수업에 왔는데 누르지 못했으면 선생님께 말씀해 주세요.</p></section>';
      return '<section class="at-card"><b>교실에 도착했나요?</b><button class="btn primary" id="atgo"' + (busy ? " disabled" : "") + '>' + (busy ? "보내는 중…" : "출석하기") + '</button><p class="at-hint">깜빡해도 수업 시간에 답을 보내면 출석으로 적혀요.</p><p class="at-msg" role="alert">' + esc(msg) + '</p></section>';
    }
    function draw() { var h = html(); if (h === last) return; last = h; box.innerHTML = h; if ($("#atgo")) $("#atgo").onclick = go; }
    function go() {
      if (busy) return;
      var r = { at: new Date().toISOString() }, wire = { at: r.at };
      if (S.mode === "firebase" && window.firebase && firebase.firestore) wire.sv = firebase.firestore.FieldValue.serverTimestamp(); // 휴대폰 시계가 틀려도 누른 때가 맞게
      busy = true; msg = ""; draw();
      var slow = setTimeout(function () { U.toast("인터넷이 느려요. 이 화면을 켜 두면 연결되는 대로 보내져요"); }, 7000);
      S.saveLive(d.id, o.me.uid, "_att", wire).then(function () {
        clearTimeout(slow); busy = false; o.sub.live._att = r;
        if (!document.body.contains(box)) return;
        draw(); U.toast("출석했어요. 이어서 답을 적어요"); if (o.done) o.done();
      }, function (e) { clearTimeout(slow); busy = false; msg = "보내지 못했어요. 다시 눌러 주세요 (" + why(e) + ")"; if (document.body.contains(box)) draw(); });
    }
    draw(); A.redraw = draw; // 답을 보내면 live.js가 다시 부른다
    var t = setInterval(function () { if (!document.body.contains(box)) return clearInterval(t); draw(); }, 15000);
  };

  /* ================= 선생님 ================= */
  var subs = {}, atts = {}; // 수업별 학생이 낸 문서, 지각 기준을 바꾼 수업
  var T = { id: null, cls: null, off: [] };
  // teacher.js loadAll에서: 현장 강의 제출을 챙기고, 지각 기준 문서를 수업 일지와 나눈다
  A.take = function (allSubs, lessons) {
    subs = {}; atts = {};
    allSubs.forEach(function (x) { if (x.live) { subs[x.aid] = subs[x.aid] || {}; subs[x.aid][x.uid] = x; } });
    return lessons.filter(function (x) { if (x.kind !== "attend") return true; atts[x.live] = x; return false; });
  };
  function days(ctx) { return ctx.lives.filter(A.on).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1; }); }
  function inClass(s, cid) { return s.status === "active" && s.classIds.indexOf(cid) >= 0; }
  A.roster = function (ctx, d) { return ctx.students.filter(function (s) { return inClass(s, d.classIds[0]); }); };
  function called(d) { var l = subs[d.id] || {}; return Object.keys(l).some(function (u) { return (l[u].live || {})._att || (l[u].feedback || {}).att || inAnswers(d, l[u]).length; }); }
  A.of = function (d, s) { return A.status(d, atts[d.id] || null, (subs[d.id] || {})[s.uid] || null, s, called(d)); };
  // 수업이 끝난 뒤, 오지 않고 누른 것일 수 있는 학생을 답 보낸 모습으로 짚는다: 답이 없음 / 반 가운데값의 절반보다 적음 / 반은 나눠 보냈는데 몇 분 사이에 몰아 보냄
  function mid(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : 0; }
  A.checks = function (ctx, d) {
    var out = {}; if (Date.now() <= A.span(d).to) return out;
    var came = A.roster(ctx, d).map(function (s) { var t = inAnswers(d, (subs[d.id] || {})[s.uid]); return { s: s, o: A.of(d, s), n: t.length, gap: t.length ? t[t.length - 1] - t[0] : 0 }; }).filter(function (x) { return x.o.k === "here" || x.o.k === "late"; });
    var did = came.filter(function (x) { return x.n; }), n = mid(did.map(function (x) { return x.n; })), gap = mid(did.map(function (x) { return x.gap; }));
    came.forEach(function (x) {
      if (x.o.by === "teacher") return; // 선생님이 직접 본 학생
      if (!x.n) out[x.s.uid] = "출석만 누르고 답을 안 보냄";
      else if (did.length >= 3 && x.n < n / 2) out[x.s.uid] = "답을 " + x.n + "칸만 보냄 (반은 보통 " + n + "칸)";
      else if (did.length >= 3 && x.n >= 3 && gap >= 30 * 60000 && x.gap < 10 * 60000) out[x.s.uid] = "답 " + x.n + "칸을 " + Math.max(1, Math.round(x.gap / 60000)) + "분 사이에 몰아 보냄";
    });
    return out;
  };
  A.count = function (ctx, d) { var c = { all: 0, here: 0, late: 0, absent: 0, wait: 0, none: 0, check: 0 }; A.roster(ctx, d).forEach(function (s) { c.all++; c[A.of(d, s).k]++; }); c.check = Object.keys(A.checks(ctx, d)).length; c.came = c.here + c.late; return c; };
  // 「오늘」 탭의 「오늘 수업」 카드 아래에 붙는 출석 단추
  A.stripHtml = function (ctx, d) {
    if (!A.on(d)) return ""; var c = A.count(ctx, d);
    return '<button class="at-strip" data-tatt="' + esc(d.id) + '"><b>출석부</b><span>' + c.came + " / " + c.all + "명 왔어요" + (c.check ? " · 확인할 학생 " + c.check + "명" : "") + '</span><em>열기 ›</em></button>';
  };
  A.bindStrip = function (go) { document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-tatt]"); if (b) go(b.getAttribute("data-tatt")); }); };
  // 학생 한 명 화면에 들어가는 현장 출석 줄
  A.studentHtml = function (ctx, s) {
    var ds = days(ctx).filter(function (d) { return s.classIds.indexOf(d.classIds[0]) >= 0 && d.date <= ymd(new Date()); });
    return '<section><div class="rs-h"><h2>현장 출석</h2></div>' + (ds.length ? '<ul class="at-hist">' + ds.map(function (d) { var o = A.of(d, s); return '<li class="' + o.k + '"><span>' + day(d.date) + ' · ' + esc(d.week) + '</span><b>' + A.NAME[o.k] + (o.at && o.k !== "absent" ? " " + hm(o.at) : "") + '</b></li>'; }).join("") + '</ul>' : '<p class="small muted">아직 현장 수업 기록이 없어요.</p>') + '</section>';
  };

  A.stop = function () { T.off.forEach(function (f) { f(); }); T.off = []; };
  A.go = function (id) { A.stop(); T.id = id || null; };
  // ctx: live.js와 같다 { lives, students, classes, cls, frame }
  A.teacher = function (ctx) {
    A.stop(); T.ctx = ctx;
    var d = T.id && ctx.lives.filter(function (x) { return x.id === T.id; })[0];
    return d && A.on(d) ? tDay(d) : tAll();
  };
  function open(id) { A.go(id); A.teacher(T.ctx); window.scrollTo(0, 0); }

  /* ---------- 반별 출석표: 학생 × 수업 날 ---------- */
  function tAll() {
    var ctx = T.ctx, all = days(ctx), t = ymd(new Date()), cl = ctx.classes.filter(function (c) { return all.some(function (d) { return d.classIds[0] === c.id; }); });
    var now = all.filter(function (d) { return d.date === t; });
    if (!cl.some(function (c) { return c.id === T.cls; })) T.cls = now.length ? now[0].classIds[0] : cl.length ? cl[0].id : null;
    var h = '<h2 class="at-h">현장 출석</h2><p class="small muted at-lead">학생이 수업 시간에 앱에서 누르면 저절로 적혀요. 과제와 강의로 매기는 것은 「온라인 출결」에 따로 있어요.</p>';
    h += now.map(function (d) { var c = A.count(ctx, d); return '<button class="lv-home" data-d="' + esc(d.id) + '"><span class="k"><i></i>오늘 수업' + (d.time ? " " + esc(d.time) : "") + '</span><b>' + esc(ctx.cls(d.classIds[0]).name) + '</b><span class="s">' + c.came + " / " + c.all + "명 왔어요" + '</span><em>출석부 열기 →</em></button>'; }).join("");
    if (!cl.length) { ctx.frame(h + '<div class="empty">' + (ymd(new Date()) < A.START ? day(A.START) + " 수업부터 쓸 수 있어요." : "현장 강의 문항을 올리면 그 수업의 출석부가 생겨요.") + '</div>'); return; }
    var ds = all.filter(function (d) { return d.classIds[0] === T.cls; }), st = ctx.students.filter(function (s) { return inClass(s, T.cls); });
    h += '<div class="at-cls" role="group" aria-label="반 고르기">' + cl.map(function (c) { return '<button data-c="' + esc(c.id) + '" aria-pressed="' + (c.id === T.cls) + '">' + esc(c.name) + '</button>'; }).join("") + '</div>';
    h += '<div class="tw"><table class="at-tab"><thead><tr><th>이름</th>' + ds.map(function (d) { return '<th><button data-d="' + esc(d.id) + '" aria-label="' + day(d.date) + ' 출석부 열기">' + esc(d.week) + '<small>' + md(d.date) + '</small></button></th>'; }).join("") + '</tr></thead><tbody>' +
      (st.map(function (s) { return '<tr><td>' + esc(s.name) + '</td>' + ds.map(function (d) { var o = d.date > t ? { k: "none" } : A.of(d, s); return '<td class="' + o.k + '">' + (o.k === "none" ? "" : A.NAME[o.k] + (o.at && o.k !== "absent" ? "<small>" + hm(o.at) + "</small>" : "")) + '</td>'; }).join("") + '</tr>'; }).join("") || '<tr><td colspan="' + (ds.length + 1) + '">이 반에 수강 중인 학생이 없어요</td></tr>') + '</tbody></table></div>' +
      '<p class="small muted" style="margin:12px 0">날짜를 누르면 그날 출석부가 열리고, 거기서 고칠 수 있어요.</p><button class="btn small" id="atcopy">출석표 복사 (엑셀 붙여넣기)</button>';
    ctx.frame(h);
    $$("[data-d]").forEach(function (b) { b.onclick = function () { open(b.getAttribute("data-d")); }; });
    $$("[data-c]").forEach(function (b) { b.onclick = function () { T.cls = b.getAttribute("data-c"); tAll(); }; });
    $("#atcopy").onclick = function () {
      var x = [["이름"].concat(ds.map(function (d) { return d.week + " " + md(d.date); })).join("\t")].concat(st.map(function (s) { return [s.name].concat(ds.map(function (d) { var o = d.date > t ? { k: "none" } : A.of(d, s); return o.k === "none" ? "" : A.NAME[o.k] + (o.at && o.k !== "absent" ? " " + hm(o.at) : ""); })).join("\t"); })).join("\n");
      U.copy(x).then(function (ok) { U.toast(ok ? "복사했어요. 엑셀이나 구글 시트에 붙여 넣으세요" : "복사하지 못했어요"); });
    };
  }

  /* ---------- 하루 출석부 ---------- */
  function tDay(d) {
    var ctx = T.ctx;
    ctx.frame('<p><button class="btn ghost small" id="atb">← 현장 출석</button></p><div class="at-top"><h2>' + esc(ctx.cls(d.classIds[0]).name) + '</h2><p class="small muted">' + day(d.date) + (d.time ? " " + esc(d.time) : "") + ' · ' + esc(d.week) + ' 현장 강의</p></div><div id="atlist" aria-live="polite"></div><div id="atset"></div>');
    $("#atb").onclick = function () { open(null); };
    $("#atlist").onclick = function (e) { var b = e.target.closest("[data-m]"); if (b) setMark(d, b.getAttribute("data-u"), b.getAttribute("data-m")); };
    $("#atset").onchange = function (e) {
      var a = { id: A.docId(d.id), kind: "attend", live: d.id, classId: d.classIds[0], date: d.date, late: +e.target.value };
      S.saveLesson(a).then(function () { atts[d.id] = a; drawList(d); }, function (x) { U.toast("저장하지 못했어요: " + why(x)); drawSet(d); });
    };
    drawSet(d); drawList(d);
    T.off.push(S.watchSubmissionsFor(d.id, function (ls) { subs[d.id] = {}; ls.forEach(function (x) { subs[d.id][x.uid] = x; }); drawList(d); }, function () { U.toast("실시간 연결이 끊겼어요. 새로 고침해 주세요"); }));
  }
  function startAt(d, n) { return hm(A.span(d).start + n * 60000); }
  function drawSet(d) {
    var a = atts[d.id], v = a && a.late != null ? a.late : A.LATE; if (!d.time) return;
    $("#atset").innerHTML = '<label class="at-late">이 수업의 지각은 <select id="atlate">' + [5, 10, 15, 20, 30].map(function (n) { return '<option value="' + n + '"' + (v === n ? " selected" : "") + '>' + startAt(d, n) + '부터</option>'; }).join("") + '<option value="0"' + (v === 0 ? " selected" : "") + '>매기지 않기</option></select></label>';
  }
  function row(d, s, o) {
    var mine = (subs[d.id] || {})[s.uid], r = mine && mine.live && mine.live._att, note = "";
    if (o.by === "answer") note = "안 눌렀지만 " + hm(o.at) + "에 답을 보냄";
    else if (o.at) { note = hm(o.at) + "에 누름"; if (r && Math.abs(new Date(r.at).getTime() - o.at) > 3 * 60000) note += " · 휴대폰 시각은 " + hm(r.at); if (o.by === "teacher") note += " · 선생님이 고침"; }
    else if (o.by === "teacher") note = "선생님이 적음"; else if (o.k === "absent") note = "안 누름";
    return '<div class="at-row ' + o.k + '"><div class="who"><b>' + esc(s.name) + '</b>' + (note ? '<span>' + esc(note) + '</span>' : '') + '</div><div class="set" role="group" aria-label="' + esc(s.name) + ' 출석 고치기">' + ["here", "late", "absent"].map(function (m) { return '<button data-u="' + esc(s.uid) + '" data-m="' + m + '" class="' + m + '" aria-pressed="' + (o.k === m) + '">' + A.NAME[m] + '</button>'; }).join("") + '</div></div>';
  }
  function drawList(d) {
    var box = $("#atlist"); if (!box) return;
    var ros = A.roster(T.ctx, d).map(function (s) { return { s: s, o: A.of(d, s) }; }), c = A.count(T.ctx, d), t = ymd(new Date());
    function grp(title, ks, sort) { var g = ros.filter(function (x) { return ks.indexOf(x.o.k) >= 0; }); if (sort) g.sort(function (a, b) { return (a.o.at || 9e15) - (b.o.at || 9e15); }); return g.length ? '<h3 class="lv-h3">' + title + ' ' + g.length + '명</h3><div class="card at-rows">' + g.map(function (x) { return row(d, x.s, x.o); }).join("") + '</div>' : ""; }
    var ck = A.checks(T.ctx, d), chk = ros.filter(function (x) { return ck[x.s.uid]; });
    box.innerHTML = (ros.length ? '<div class="at-sum"><p><b>' + c.came + '</b> / ' + c.all + '명 왔어요</p><span>' + [["late", "지각"], ["absent", "결석"], ["wait", "아직"]].filter(function (x) { return c[x[0]]; }).map(function (x) { return x[1] + " " + c[x[0]]; }).join(" · ") + '</span></div>' : '<div class="empty">이 반에 수강 중인 학생이 없어요.</div>') +
      (chk.length ? '<div class="card at-check"><b>정말 왔는지 확인해 보세요</b>' + chk.map(function (x) { return '<p><b>' + esc(x.s.name) + '</b> ' + esc(ck[x.s.uid]) + '</p>'; }).join("") + '<p class="small muted">안 왔으면 아래에서 「결석」을, 왔으면 「출석」을 누르면 여기서 사라져요.</p></div>' : '') +
      grp("아직 안 온 학생", ["wait"]) + grp("결석", ["absent"]) + grp("지각", ["late"], 1) + grp("출석", ["here"], 1) + grp("기록 없음", ["none"]) +
      (ros.length && d.date <= t ? '<p class="small muted at-foot">휴대폰이 없는 학생은 이름 옆 단추로 적어 주세요. 눌린 단추를 한 번 더 누르면 선생님이 적은 것을 지워요.</p>' : '');
    if (d.date > t) $$("#atlist .set button").forEach(function (b) { b.disabled = true; });
  }
  function setMark(d, uid, m) { // 학생이 쓸 수 없는 칸(feedback.att)에 적는다
    var s = (subs[d.id] = subs[d.id] || {})[uid], cur = s && s.feedback && s.feedback.att, next = cur && cur.m === m ? null : { m: m, at: new Date().toISOString() };
    $$('#atlist [data-u="' + uid + '"]').forEach(function (b) { b.disabled = true; });
    S.saveAttend(d.id, uid, next).then(function () {
      s = subs[d.id][uid] = subs[d.id][uid] || { aid: d.id, uid: uid, live: {} }; s.feedback = s.feedback || {}; if (next) s.feedback.att = next; else delete s.feedback.att; drawList(d);
    }, function (e) { U.toast("저장하지 못했어요: " + why(e)); drawList(d); });
  }
})();
