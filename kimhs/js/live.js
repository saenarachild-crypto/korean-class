/* 현장 강의 「오늘 수업」 (ES5)
   학생: 교재의 '앱으로 보내기' ①~⑤ 답을 보낸다.  선생님: 반 전체 답을 바로 보고 많이 틀린 곳부터 짚는다.
   - 문항: assignments 문서(type:"live", 반마다 하나). 정답은 넣지 않는다.
   - 정답: 선생님만 읽는 lessons 문서(livekey-…). '정답 공개'를 누른 칸만 문항 문서의 shown에 옮겨 학생에게 보인다.
   - 학생 답: submissions 문서의 live 칸. Firestore 규칙은 그대로 쓴다. */
(function () {
  var U = KHS.u, S = KHS.store, esc = U.esc, $ = U.$, $$ = U.$$;
  var CIR = ["", "①", "②", "③", "④", "⑤"], OX = { o: "○", x: "×" };
  var L = {};

  function ymd(d) { d = new Date(d); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function hm(iso) { var d = new Date(iso); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function has(it, k) { return it.ask.indexOf(k) >= 0; }
  function nOf(it) { return it.options ? it.options.length : it.n || 5; }
  // 선지 판정 줄: 보통 ①~⑤에 ○/×. marks(ㄱ~ㄹ)와 yn(대상/아님)을 적으면 그 말로 바뀐다
  function nRow(it) { return it.marks ? it.marks.length : it.n || 5; }
  function mark(it, i) { return it.marks ? it.marks[i] : CIR[i + 1]; }
  function yn(it, x) { return it.yn ? it.yn[x === "o" ? 0 : 1] : OX[x]; }
  L.isLive = function (a) { return a.type === "live"; };

  /* ---------- 문항 파일 점검: 틀린 곳을 우리말로 알려 준다 ---------- */
  L.check = function (b) {
    var err = [], ids = {};
    function bad(m) { err.push(m); }
    if (!b || !b.id || !/^[\w-]+$/.test(b.id)) return ["id가 없거나 영문·숫자·-가 아니에요"];
    if (!b.week || !b.title) bad("week(예: 1주차)나 title이 없어요");
    if (!b.sends || !b.sends.length) return err.concat("sends(보내기 칸)가 비어 있어요");
    if (!b.key) return err.concat("key(정답)가 없어요");
    b.sends.forEach(function (s) {
      var at = "보내기 " + (CIR[s.no] || "?") + " " + (s.label || s.id);
      if (!s.id || !/^\w+$/.test(s.id)) bad(at + ": id는 영문·숫자·_만 써요"); else if (ids[s.id]) bad(at + ": id가 겹쳐요"); ids[s.id] = 1;
      if (!(s.no >= 1 && s.no <= 5)) bad(at + ": no는 1~5");
      if (!s.items || !s.items.length) return bad(at + ": items가 비어 있어요");
      var seen = {};
      s.items.forEach(function (it) {
        var w = at + " · " + (it.label || it.id), k = (b.key[s.id] || {})[it.id];
        if (!it.id || !/^\w+$/.test(it.id) || seen[it.id]) bad(w + ": 문항 id가 없거나 겹쳐요"); seen[it.id] = 1;
        if (!it.ask || !it.ask.length || it.ask.some(function (x) { return ["ox", "opts", "pick", "para"].indexOf(x) < 0; })) return bad(w + ": ask는 ox·opts·pick·para 가운데서");
        if (!k) return bad(w + ": 정답이 없어요");
        if (has(it, "ox") && k.ox !== "o" && k.ox !== "x") bad(w + ": ox 정답은 o나 x");
        if (has(it, "opts") && !new RegExp("^[ox]{" + nRow(it) + "}$").test(k.opts || "")) bad(w + ": opts 정답은 o·x " + nRow(it) + "글자");
        if (has(it, "pick") && !(k.pick >= 1 && k.pick <= nOf(it))) bad(w + ": pick 정답은 1~" + nOf(it));
        if (has(it, "para")) {
          if (!it.paras || !it.paras.length) bad(w + ": 고를 문단(paras)이 없어요");
          else if (!k.para || !k.para.length || k.para.some(function (p) { return it.paras.indexOf(p) < 0; })) bad(w + ": para 정답이 paras 안에 없어요");
        }
        if (it.yn && it.yn.length !== 2) bad(w + ": yn은 두 마디(예: 대상, 아님)");
        if (it.key || it.answer) bad(w + ": 정답은 key에만 적어요");
      });
    });
    return err;
  };

  /* ---------- 답 한 칸(cell): 채점과 집계의 가장 작은 단위 ---------- */
  L.cells = function (s) {
    var out = [];
    s.items.forEach(function (it) {
      var i;
      if (has(it, "ox")) out.push({ it: it, part: "ox", label: it.label + " 판정", ch: ["o", "x"] });
      if (has(it, "opts")) for (i = 0; i < nRow(it); i++) out.push({ it: it, part: "opts", i: i, label: (s.items.length > 1 ? it.label + " " : "") + mark(it, i), full: it.label + " " + mark(it, i), ch: ["o", "x"] });
      if (has(it, "pick")) { var c = []; for (i = 1; i <= nOf(it); i++) c.push(i); out.push({ it: it, part: "pick", label: it.label, ch: c }); }
      if (has(it, "para")) out.push({ it: it, part: "para", label: it.label + " " + (it.paraLabel || "근거"), ch: it.paras.slice() });
    });
    return out;
  };
  L.val = function (c, v) { // 학생이 그 칸에 고른 값(안 골랐으면 "")
    var a = v && v[c.it.id]; if (!a) return "";
    if (c.part === "opts") { var x = (a.opts || "").charAt(c.i); return x === "o" || x === "x" ? x : ""; }
    return a[c.part] || "";
  };
  L.right = function (c, key, x) {
    var k = key && key[c.it.id]; if (!k) return null;
    if (c.part === "opts") return k.opts.charAt(c.i) === x;
    if (c.part === "para") return k.para.indexOf(x) >= 0;
    return k[c.part] === x;
  };
  L.note = function (c, key) {
    var k = key && key[c.it.id]; if (!k) return "";
    if (c.part === "opts") return (k.notes || [])[c.i] || "";
    return c.part === "para" ? "" : k.note || "";
  };
  function show(c, x) { return x === "" ? "–" : c.part === "opts" || c.part === "ox" ? yn(c.it, x) : (typeof x === "number" ? CIR[x] : x); }
  function clock(ms) { var t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ":" + ("0" + t % 60).slice(-2); }
  function tickClocks() { $$("[data-lvend]").forEach(function (el) { var l = +el.getAttribute("data-lvend") - Date.now(); el.textContent = l > 0 ? clock(l) : "시간 끝"; el.classList.toggle("over", l <= 0); }); }
  function clockHtml(doc, s) { var st = s.minutes && doc.timer && doc.timer[s.id]; if (!st) return ""; return '<span class="lv-clock" data-lvend="' + (new Date(st).getTime() + s.minutes * 60000) + '"></span>'; }

  /* ================= 학생 ================= */
  var st = null; // { doc, sub, me, draft, open, busy, off, tick }
  L.sentCount = function (doc, sub) { return doc.sends.filter(function (s) { return sub && sub.live && sub.live[s.id]; }).length; };
  L.homeHtml = function (docs, subs) {
    var t = ymd(new Date()), wk = ymd(Date.now() - 7 * 86400000);
    var today = docs.filter(function (d) { return d.date === t; }), past = docs.filter(function (d) { return d.date < t && d.date >= wk; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    return today.map(function (d) {
      var n = L.sentCount(d, subs[d.id]);
      return '<button class="lv-home" data-live="' + esc(d.id) + '"><span class="k"><i></i>오늘 수업</span><b>' + esc(d.week) + ' 현장 강의</b><span class="s">' + esc(d.title) + (d.time ? ' · ' + esc(d.time) : '') + '</span><em>' + KHS.attend.homeLabel(d, subs[d.id], n ? "보낸 답 " + n + " / " + d.sends.length : "답 보내기") + ' →</em></button>';
    }).join("") + past.map(function (d) {
      return '<button class="task lv-past" data-live="' + esc(d.id) + '"><h3><span class="tag">지난 수업</span>' + esc(d.week) + ' 현장 강의</h3><div class="meta">' + U.fmtDate(d.date + "T12:00:00") + ' · ' + KHS.attend.pastLabel(d, subs[d.id]) + '보낸 답과 정답 다시 보기</div><div class="state"><span class="pill none">' + L.sentCount(d, subs[d.id]) + ' / ' + d.sends.length + '</span></div></button>';
    }).join("");
  };
  function dkey() { return "khs-live-" + st.doc.id + "-" + st.me.uid; }
  function keepDraft() { try { localStorage.setItem(dkey(), JSON.stringify(st.draft)); } catch (e) { /* 무시 */ } }
  function sent(s) { return st.sub.live && st.sub.live[s.id]; }
  function shownKey(s) { return st.doc.shown && st.doc.shown[s.id]; }
  function firstOpen() { for (var i = 0; i < st.doc.sends.length; i++) { var s = st.doc.sends[i]; if (!sent(s) && !shownKey(s)) return s.id; } return null; }
  function score(s) { // 정답이 공개된 칸: 맞은 수 / 전체
    var k = shownKey(s), r = sent(s), cs = L.cells(s), n = 0; if (!k || !r) return null;
    cs.forEach(function (c) { if (L.right(c, k, L.val(c, r.v))) n++; }); return n + " / " + cs.length;
  }
  // o: { doc, sub, me, head, bind, back }
  L.open = function (o) {
    L.close();
    st = { doc: o.doc, sub: o.sub || { aid: o.doc.id, uid: o.me.uid, live: {} }, me: o.me, draft: {}, busy: {} };
    if (!st.sub.live) st.sub.live = {};
    try { st.draft = JSON.parse(localStorage.getItem(dkey()) || "{}") || {}; } catch (e) { st.draft = {}; }
    st.doc.sends.forEach(function (s) { if (!st.draft[s.id]) st.draft[s.id] = sent(s) ? clone(sent(s).v) : {}; });
    st.open = firstOpen();
    $("#root").innerHTML = o.head + '<main class="wrap narrow lv"><button class="btn ghost small" id="lvback" style="margin-top:12px">← 처음 화면</button><div class="lv-head"><p class="k">오늘 수업</p><h2>' + esc(o.doc.week) + ' 현장 강의</h2><p class="muted small">' + esc(o.doc.title) + ' · ' + U.fmtDate(o.doc.date + "T12:00:00") + '</p><p class="lv-prog" id="lvprog"></p></div><div id="lvatt"></div><div id="lvlist"></div>' +
      '<p class="small muted lv-foot">답은 선생님만 봐요. 정답이 공개되기 전까지는 고쳐서 다시 보낼 수 있어요.</p></main>';
    o.bind(); $("#lvback").onclick = function () { L.close(); o.back(); };
    var list = $("#lvlist");
    list.onclick = onClick;
    draw(); window.scrollTo(0, 0);
    KHS.attend.mount($("#lvatt"), { doc: st.doc, sub: st.sub, me: st.me, done: function () { var el = st && $("#lv-" + st.open); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset - 70, behavior: "smooth" }); } });
    st.tick = setInterval(tickClocks, 500);
    st.off = S.watchAssignment(st.doc.id, function (d) {
      if (!st || !d || !d.sends) return;
      var before = JSON.stringify([st.doc.shown || {}, st.doc.timer || {}]), now = JSON.stringify([d.shown || {}, d.timer || {}]);
      st.doc = d; o.doc.shown = d.shown; o.doc.timer = d.timer;
      if (before !== now) draw();
    });
  };
  L.close = function () { if (!st) return; if (st.off) st.off(); clearInterval(st.tick); st = null; };
  function draw() {
    if (KHS.attend.redraw) KHS.attend.redraw();
    var n = L.sentCount(st.doc, st.sub), all = st.doc.sends.length;
    $("#lvprog").innerHTML = '<span class="t-bar"><i style="width:' + Math.round(n / all * 100) + '%"></i></span><span>보낸 답 <b>' + n + '</b> / ' + all + '</span>';
    $("#lvlist").innerHTML = st.doc.sends.map(sendHtml).join("");
    tickClocks();
  }
  function sendHtml(s) {
    var r = sent(s), k = shownKey(s), on = st.open === s.id, sc = score(s);
    var pill = k ? '<span class="pill done">정답 공개' + (sc ? ' · ' + sc : '') + '</span>' : r ? '<span class="pill done">보냄 ' + hm(r.at) + '</span>' : '<span class="pill none">안 보냄</span>';
    var h = '<section class="lv-card' + (on ? " on" : "") + (r ? " sent" : "") + '" id="lv-' + s.id + '"><button class="lv-top" data-lvo="' + s.id + '" aria-expanded="' + on + '"><i>' + CIR[s.no] + '</i><b>' + esc(s.label) + '</b>' + pill + '</button>';
    if (on) {
      h += '<div class="lv-body">';
      var ck = clockHtml(st.doc, s);
      if (s.minutes) h += '<p class="lv-time">' + (ck ? "남은 시간 " + ck : s.minutes + "분 동안 혼자 풀어요. 선생님이 시간을 재면 여기에 남은 시간이 나와요.") + '</p>';
      if (!k && s.items.some(function (it) { return has(it, "opts") || has(it, "ox"); })) h += '<p class="small muted">' + esc(s.hint || "맞는 말이면 ○, 지문과 어긋나면 ×") + '</p>';
      h += s.items.map(function (it) { return itemHtml(s, it, k); }).join("");
      if (!k) h += '<button class="btn primary lv-send" data-lvs="' + s.id + '"' + (st.busy[s.id] ? " disabled" : "") + '>' + (st.busy[s.id] ? "보내는 중…" : r ? "고쳐서 다시 보내기" : "답 보내기") + '</button>';
      else if (!r) h += '<p class="small muted">답을 보내기 전에 정답이 공개됐어요.</p>';
      h += '</div>';
    }
    return h + '</section>';
  }
  function itemHtml(s, it, k) {
    var v = (k ? (sent(s) || { v: {} }).v : st.draft[s.id]) || {}, h = '<div class="lv-it"><p class="q"><b>' + esc(it.label) + '</b>' + (it.text ? ' ' + esc(it.text) : '') + '</p>';
    function btn(c, x, label, cls) {
      var mine = L.val(c, v) === x, ok = k ? L.right(c, k, x) : null;
      return '<button type="button" class="' + cls + (k ? (ok ? " ok" : mine ? " no" : "") : "") + '" data-lvp="' + s.id + '|' + it.id + '|' + c.part + '|' + (c.i == null ? "" : c.i) + '|' + esc(x) + '" aria-label="' + esc((c.full || c.label) + " " + label) + '" aria-pressed="' + mine + '"' + (k ? " disabled" : "") + '>' + esc(label) + '</button>';
    }
    var cs = L.cells({ items: [it] }), notes = [];
    cs.forEach(function (c) { var t = L.note(c, k); if (t) notes.push((c.part === "opts" ? mark(it, c.i) + " " : "") + t); });
    var opts = cs.filter(function (c) { return c.part === "opts"; });
    if (opts.length) h += '<div class="lv-ox' + (it.yn ? " word" : "") + '">' + opts.map(function (c) { return '<div><span>' + esc(mark(it, c.i)) + '</span>' + btn(c, "o", yn(it, "o"), it.yn ? "p" : "b") + btn(c, "x", yn(it, "x"), it.yn ? "p" : "b") + '</div>'; }).join("") + '</div>';
    cs.forEach(function (c) {
      if (c.part === "ox") h += '<div class="lv-row"><span class="lab">판정</span>' + btn(c, "o", "○", "b") + btn(c, "x", "×", "b") + '</div>';
      if (c.part === "pick") h += it.options ? '<div class="lv-opt">' + it.options.map(function (t, i) { return btn(c, i + 1, CIR[i + 1] + " " + t, "o"); }).join("") + '</div>'
        : '<div class="lv-row">' + (has(it, "para") ? '<span class="lab">답</span>' : '') + c.ch.map(function (x) { return btn(c, x, String(x), "b"); }).join("") + '</div>';
      if (c.part === "para") h += '<div class="lv-row multi"><span class="lab">' + esc(it.paraLabel || "근거") + '</span>' + c.ch.map(function (x) { return btn(c, x, x, "p"); }).join("") + '</div>';
    });
    if (notes.length) h += '<p class="lv-note">' + notes.map(esc).join('<br>') + '</p>';
    return h + '</div>';
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest("button") : e.target; if (!b || !st) return;
    var x = b.getAttribute("data-lvo");
    if (x) { st.open = st.open === x ? null : x; draw(); return; }
    x = b.getAttribute("data-lvp");
    if (x) {
      var p = x.split("|"), d = st.draft[p[0]], a = d[p[1]] = d[p[1]] || {}, val = p[2] === "pick" ? +p[4] : p[4];
      if (p[2] === "opts") {
        var it = null; st.doc.sends.forEach(function (s) { if (s.id === p[0]) s.items.forEach(function (i) { if (i.id === p[1]) it = i; }); });
        var arr = ((a.opts || "") + "-----").slice(0, nRow(it)).split(""); arr[+p[3]] = arr[+p[3]] === val ? "-" : val; a.opts = arr.join("");
      } else if (a[p[2]] === val) delete a[p[2]]; else a[p[2]] = val;
      st.warned = null; keepDraft();
      var pre = p.slice(0, 4).join("|") + "|"; // 같은 칸의 단추만 고쳐 그린다(화면이 튀지 않게)
      $$("[data-lvp]").forEach(function (o) { var q = o.getAttribute("data-lvp"); if (q.indexOf(pre) !== 0) return; var y = q.slice(pre.length); o.setAttribute("aria-pressed", String(p[2] === "opts" ? a.opts.charAt(+p[3]) === y : String(a[p[2]] == null ? "" : a[p[2]]) === y)); });
      return;
    }
    x = b.getAttribute("data-lvs"); if (x) send(x);
  }
  function send(sid) {
    var s = st.doc.sends.filter(function (y) { return y.id === sid; })[0], v = clone(st.draft[sid] || {});
    var cs = L.cells(s), blank = cs.filter(function (c) { return L.val(c, v) === ""; });
    if (blank.length === cs.length) { U.toast("아직 고른 답이 없어요"); return; }
    if (blank.length && st.warned !== sid) { st.warned = sid; U.toast("빈칸: " + blank.slice(0, 4).map(function (c) { return c.full || c.label; }).join(", ") + (blank.length > 4 ? " 등 " + blank.length + "곳" : "") + ". 그대로 보내려면 한 번 더 누르세요"); return; }
    st.warned = null;
    var me = st, old = sent(s), rec = { at: new Date().toISOString(), n: ((old && old.n) || 0) + 1, v: v };
    me.busy[sid] = 1; draw();
    var slow = setTimeout(function () { if (st === me && me.busy[sid]) U.toast("인터넷이 느려요. 이 화면을 켜 두면 연결되는 대로 보내져요"); }, 7000);
    S.saveLive(me.doc.id, me.me.uid, sid, rec).then(function () {
      clearTimeout(slow); delete me.busy[sid]; me.sub.live[sid] = rec;
      if (st !== me) return;
      U.toast("보냈어요"); me.open = firstOpen() || sid; draw();
      var el = $("#lv-" + me.open); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset - 70, behavior: "smooth" });
    }, function (e) { clearTimeout(slow); delete me.busy[sid]; if (st === me) draw(); U.toast("보내지 못했어요. 다시 눌러 주세요 (" + ((e && e.message) || "연결 오류") + ")"); });
  }

  /* ================= 선생님 ================= */
  // 반마다 문서 하나. 정답(key)은 떼어 선생님만 읽는 곳에 따로 저장한다
  L.docId = function (b, classId) { return b.id + "-" + classId; };
  L.keyId = function (id) { return "livekey-" + id; };
  L.save = function (b, classIds, date, olds) {
    var e = L.check(b); if (e.length) return Promise.reject(new Error("현장 강의 문항 파일을 고쳐야 해요: " + e[0]));
    return S.saveLesson({ id: L.keyId(b.id), kind: "livekey", live: b.id, week: b.week, key: clone(b.key), at: new Date().toISOString() }).then(function () {
      return Promise.all(classIds.map(function (cid) {
        var id = L.docId(b, cid), old = (olds || []).filter(function (x) { return x.id === id; })[0], shown = {};
        if (old) Object.keys(old.shown || {}).forEach(function (sid) { if (b.key[sid]) shown[sid] = clone(b.key[sid]); }); // 이미 공개한 칸은 새 정답으로
        return S.saveAssignment({ id: id, type: "live", live: b.id, week: b.week, title: b.title, classIds: [cid], date: date, time: b.time || "", sends: clone(b.sends), shown: shown, timer: (old && old.timer) || {}, at: new Date().toISOString() });
      }));
    });
  };

  var T = null; // 선생님 화면: { ctx, view, id, sid, picked, hide, subs, off, tick, up }
  L.tStop = function () { if (T) { if (T.off) T.off(); T.off = null; clearInterval(T.tick); T.tick = null; } };
  function tInit(ctx) { if (!T) { T = { view: "list", hide: false, sort: "wrong", ans: false }; } T.ctx = ctx; }
  L.tGo = function (id) { if (!T) T = { hide: false, sort: "wrong" }; L.tStop(); T.view = id === "up" ? "up" : id ? "one" : "list"; T.id = id; T.picked = false; T.sid = null; T.subs = []; T.up = null; };
  function tDoc() { return T.ctx.lives.filter(function (d) { return d.id === T.id; })[0]; }
  function tKey(d) { var k = T.ctx.keys.filter(function (x) { return x.live === d.live; })[0]; return k ? k.key : null; }
  function roster(d) { return T.ctx.students.filter(function (s) { return s.status === "active" && s.classIds.some(function (c) { return d.classIds.indexOf(c) >= 0; }); }); }
  // 「오늘」 탭에 띄울 오늘 수업 카드
  L.todayHtml = function (ctx) {
    var t = ymd(new Date());
    return ctx.lives.filter(function (d) { return d.date === t; }).map(function (d) {
      return '<button class="lv-home" data-tlive="' + esc(d.id) + '"><span class="k"><i></i>오늘 수업</span><b>' + esc(d.week) + ' 현장 강의 · ' + esc(ctx.cls(d.classIds[0]).name) + '</b><span class="s">' + esc(d.title) + (d.time ? " · " + esc(d.time) : "") + '</span><em>반 답 보기 →</em></button>' + KHS.attend.stripHtml(ctx, d);
    }).join("");
  };
  // ctx: { lives, keys, students, cls, classBoxes, frame, reload }
  L.teacher = function (ctx) {
    tInit(ctx); L.tStop();
    if (T.view === "one" && tDoc()) return tOne();
    if (T.view === "up") return tUp();
    return tList();
  };
  function go(id) { L.tGo(id); L.teacher(T.ctx); window.scrollTo(0, 0); }
  function tList() {
    var t = ymd(new Date()), ls = T.ctx.lives.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? -1 : 1; });
    T.ctx.frame('<p style="margin-bottom:12px"><button class="btn primary" id="lvup">현장 강의 문항 올리기</button></p><p class="small muted" style="margin-bottom:16px">교재의 「앱으로 보내기」 답을 받는 곳이에요. 수업 날이 되면 그 반 학생 앱 첫 화면에 「오늘 수업」이 떠요.</p>' +
      (ls.length ? '<div class="tw"><table><thead><tr><th>수업 날</th><th>주차</th><th>반</th><th></th></tr></thead><tbody>' + ls.map(function (d) {
        return '<tr><td>' + U.fmtDate(d.date + "T12:00:00") + (d.date === t ? ' <span class="pill progress">오늘</span>' : '') + '</td><td style="white-space:normal">' + esc(d.week) + ' · ' + esc(d.title) + '</td><td>' + esc(T.ctx.cls(d.classIds[0]).name) + '</td><td><button class="btn small" data-tl="' + esc(d.id) + '">반 답 보기</button></td></tr>'; }).join("") + '</tbody></table></div>'
        : '<div class="empty">아직 올린 현장 강의가 없어요.</div>'));
    $("#lvup").onclick = function () { go("up"); };
    $$("[data-tl]").forEach(function (b) { b.onclick = function () { go(b.getAttribute("data-tl")); }; });
  }
  function tUp() { // 이미 올린 강의·과제는 건드리지 않고 현장 강의 문항만 올린다
    var u = T.up = T.up || { b: null, classIds: [], date: ymd(new Date()) }, b = u.b;
    T.ctx.frame('<p><button class="btn ghost small" id="lvb">← 현장 강의</button></p><h2 class="sec-title">현장 강의 문항 올리기</h2><p class="small muted">이미 올린 강의와 과제는 그대로 두고 현장 강의 문항만 올려요. 같은 주차를 다시 올리면 문항만 바뀌고 학생이 보낸 답은 남아요.</p>' +
      '<div class="card" style="padding:16px;margin-top:12px"><div class="field"><label>① 문항 파일 (…_현장강의_문항.json)</label><label class="btn small" for="lvf">파일 고르기</label><input type="file" id="lvf" accept=".json,application/json" hidden> <span class="small">' + (b ? '<b>' + esc(b.week) + ' · ' + esc(b.title) + '</b> · 보내기 ' + b.sends.length + '칸' : '') + '</span></div>' +
      (b ? '<div class="field"><label>② 반</label>' + T.ctx.classBoxes(u.classIds) + '</div><div class="field"><label for="lvd">③ 수업 날</label><span class="hint">반마다 다르면 올린 뒤에 반별 화면에서 고칠 수 있어요</span><input type="date" id="lvd" value="' + esc(u.date) + '"></div><button class="btn primary" id="lvgo">올리기</button><p class="small" id="lvmsg" style="margin-top:8px"></p>' : '') + '</div>');
    $("#lvb").onclick = function () { go(null); };
    $("#lvf").onchange = function (e) {
      var f = e.target.files[0]; if (!f) return; var r = new FileReader();
      r.onload = function () {
        var d = null; try { d = JSON.parse(r.result); } catch (x) { /* 아래에서 알림 */ }
        if (d && d.kind === "khs-week" && d.live) d = d.live; // 주간 묶음 파일을 골라도 현장 강의만 꺼내 쓴다
        else if (!d || d.kind !== "khs-live") return U.toast("현장 강의 문항 파일이 아니에요. …_현장강의_문항.json 파일을 골라 주세요");
        var er = L.check(d); if (er.length) return U.toast("파일을 고쳐야 해요: " + er[0]);
        u.b = d; tUp();
      }; r.readAsText(f);
    };
    if (!b) return;
    function read() { u.classIds = $$(".l-cls").filter(function (x) { return x.checked; }).map(function (x) { return x.value; }); u.date = $("#lvd").value; }
    $("#lvgo").onclick = function () {
      read(); if (!u.classIds.length) return U.toast("반을 하나 이상 고르세요"); if (!u.date) return U.toast("수업 날을 골라 주세요");
      var btn = this; btn.disabled = true; $("#lvmsg").textContent = "올리는 중…";
      L.save(b, u.classIds, u.date, T.ctx.lives).then(function () { U.toast("현장 강의 문항을 올렸어요"); L.tGo(null); return T.ctx.reload(); }).then(null, function (e) { btn.disabled = false; if ($("#lvmsg")) $("#lvmsg").textContent = "올리지 못했어요: " + e.message; });
    };
  }
  function tOne() {
    var d = tDoc();
    T.ctx.frame('<p><button class="btn ghost small" id="lvb">← 현장 강의</button></p><div class="lv-thead"><div><h2>' + esc(d.week) + ' 현장 강의 · ' + esc(T.ctx.cls(d.classIds[0]).name) + '</h2><p class="small muted">' + esc(d.title) + ' · 학생이 보내면 바로 바뀌어요</p></div><span class="sp"></span>' +
      '<label class="small lv-hide"><input type="checkbox" id="lvh"' + (T.hide ? " checked" : "") + '> 이름·정답 가리기 (교실 화면용)</label></div><div class="lv-chips" id="lvc"></div><div id="lvp"></div>' +
      '<details class="lv-set"><summary class="small muted">수업 날 바꾸기 · 지우기</summary><div class="card"><input type="date" id="lvd" value="' + esc(d.date) + '"> <button class="btn small" id="lvds">수업 날 저장</button> <button class="btn small danger" id="lvdel">이 반 현장 강의 지우기</button></div></details>');
    $("#lvb").onclick = function () { go(null); };
    $("#lvh").onchange = function () { T.hide = this.checked; tDraw(); };
    $("#lvds").onclick = function () { var v = $("#lvd").value; if (!v) return; S.mergeAssignment(d.id, { date: v }).then(function () { d.date = v; U.toast("수업 날을 " + U.fmtDate(v + "T12:00:00") + "로 바꿨어요"); }, fail); };
    $("#lvdel").onclick = function () { if (!this.getAttribute("data-sure")) { this.setAttribute("data-sure", "1"); this.textContent = "정말 지우려면 한 번 더 누르세요"; return; } S.deleteAssignment(d.id).then(function () { U.toast("지웠어요"); L.tGo(null); return T.ctx.reload(); }).then(null, fail); };
    $("#lvc").onclick = function (e) { var b = e.target.closest("[data-tc]"); if (!b) return; T.sid = b.getAttribute("data-tc"); T.picked = true; tDraw(); };
    $("#lvp").onclick = tClick;
    T.subs = T.subs || []; tDraw();
    T.off = S.watchSubmissionsFor(d.id, function (list) { T.subs = list; tDraw(); }, function () { U.toast("실시간 연결이 끊겼어요. 새로 고침해 주세요"); });
    T.tick = setInterval(tickClocks, 500);
  }
  function fail(e) { U.toast("저장하지 못했어요: " + ((e && e.message) || "연결 오류")); }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function tDraw() {
    var d = tDoc(), box = $("#lvp"), chips = $("#lvc"); if (!d || !box) return L.tStop();
    var ros = roster(d), by = {}; T.subs.forEach(function (x) { by[x.uid] = x.live || {}; });
    // 명단에 없는(반을 옮긴) 학생이 보낸 답은 세지 않는다
    function got(s) { return ros.filter(function (x) { return by[x.uid] && by[x.uid][s.id]; }); }
    if (!T.picked) { T.sid = d.sends[0].id; d.sends.forEach(function (s) { if (got(s).length) T.sid = s.id; }); } // 고르기 전에는 마지막으로 답이 들어온 칸
    var keep = chips.scrollLeft;
    chips.innerHTML = d.sends.map(function (s) { var n = got(s).length; return '<button data-tc="' + s.id + '" aria-pressed="' + (s.id === T.sid) + '"><b>' + CIR[s.no] + '</b> ' + esc(s.short || s.label) + '<em>' + n + '/' + ros.length + '</em></button>'; }).join("");
    chips.scrollLeft = keep;
    var s = d.sends.filter(function (x) { return x.id === T.sid; })[0] || d.sends[0], who = got(s), key = (tKey(d) || {})[s.id], cs = L.cells(s), isOpen = !!(d.shown && d.shown[s.id]);
    var seeKey = key && (!T.hide || isOpen); // 교실 화면에서는 공개한 정답만 보인다
    var rows = cs.map(function (c, i) {
      var cnt = {}, wrong = 0, blank = 0;
      who.forEach(function (x) { var v = L.val(c, by[x.uid][s.id].v); if (v === "") blank++; cnt[v] = (cnt[v] || 0) + 1; if (key && !L.right(c, key, v)) wrong++; });
      return { c: c, i: i, cnt: cnt, wrong: wrong, blank: blank };
    });
    var byWrong = T.sort === "wrong" && seeKey;
    if (byWrong) rows.sort(function (a, b) { return b.wrong - a.wrong || a.i - b.i; });
    var h = '<div class="card lv-panel"><div class="lv-ph"><div><h3>' + CIR[s.no] + ' ' + esc(s.label) + '</h3><p><b class="n">' + who.length + '</b> / ' + ros.length + '명 보냄</p></div><span class="sp"></span>' +
      (s.minutes ? clockHtml(d, s) + '<button class="btn small" data-ta="timer">' + (d.timer && d.timer[s.id] ? "시간 지우기" : s.minutes + "분 재기") + '</button>' : '') +
      (key ? '<button class="btn small' + (isOpen ? "" : " primary") + '" data-ta="show">' + (isOpen ? "정답 다시 감추기" : "학생에게 정답 공개") + '</button>' : '') + '</div>';
    if (!key) h += '<p class="note">이 주차의 정답을 찾지 못했어요. 문항 파일을 다시 올려 주세요.</p>';
    if (!who.length) h += '<div class="empty">아직 들어온 답이 없어요.</div>';
    else {
      if (seeKey) h += '<div class="seg lv-sort"><button data-ta="wrong" aria-pressed="' + byWrong + '">많이 틀린 순</button><button data-ta="order" aria-pressed="' + !byWrong + '">문항 순</button></div>';
      h += '<div class="lv-rows">' + rows.map(function (r) {
        var p = pct(r.wrong, who.length);
        return '<div class="lv-r' + (seeKey && p >= 40 ? " hot" : "") + '"><b class="lab">' + esc(r.c.full || r.c.label) + '</b>' + (seeKey ? '<span class="w"><i style="width:' + p + '%"></i></span><span class="p">' + (r.wrong ? r.wrong + '명 틀림' : '모두 맞음') + '</span>' : '') +
          '<span class="d">' + r.c.ch.map(function (x) { var n = r.cnt[x] || 0, ok = seeKey && L.right(r.c, key, x); return n || ok ? '<span class="' + (ok ? "ok" : "") + '">' + esc(show(r.c, x)) + ' <b>' + n + '</b></span>' : ''; }).join("") + (r.blank ? '<span class="blank">빈칸 <b>' + r.blank + '</b></span>' : '') + '</span>' +
          (seeKey && L.note(r.c, key) ? '<span class="why">' + esc(L.note(r.c, key)) + '</span>' : '') + '</div>'; }).join("") + '</div>';
    }
    h += '</div>';
    if (!T.hide) {
      var miss = ros.filter(function (x) { return who.indexOf(x) < 0; });
      if (miss.length) h += '<div class="card lv-miss"><b>아직 안 보낸 학생 ' + miss.length + '명</b><p>' + miss.map(function (x) { return '<span>' + esc(x.name) + '</span>'; }).join("") + '</p></div>';
      if (who.length) h += '<h3 class="lv-h3">학생별 답</h3><div class="tw lv-grid" id="lvg"><table><thead><tr><th>이름</th>' + (key ? '<th>맞음</th>' : '') + cs.map(function (c) { return '<th>' + esc(c.label) + '</th>'; }).join("") + '</tr></thead><tbody>' +
        who.map(function (x) { var v = by[x.uid][s.id].v, n = 0, td = cs.map(function (c) { var y = L.val(c, v), ok = key ? L.right(c, key, y) : null; if (ok) n++; return '<td class="' + (ok === false ? "no" : "") + '">' + esc(show(c, y)) + '</td>'; }).join("");
          return { n: n, h: '<tr><td>' + esc(x.name) + '</td>' + (key ? '<td class="num">' + n + '/' + cs.length + '</td>' : '') + td + '</tr>' }; }).sort(function (a, b) { return a.n - b.n; }).map(function (x) { return x.h; }).join("") + '</tbody></table></div>';
    }
    var g = $("#lvg"), gx = g ? g.scrollLeft : 0; box.innerHTML = h; if ($("#lvg")) $("#lvg").scrollLeft = gx;
    tickClocks();
  }
  function tClick(e) {
    var b = e.target.closest("[data-ta]"); if (!b) return;
    var a = b.getAttribute("data-ta"), d = tDoc(), sid = T.sid, p = {}, f = {};
    if (a === "wrong" || a === "order") { T.sort = a; return tDraw(); }
    T.picked = true;
    if (a === "show") { f = "shown"; p[sid] = d.shown && d.shown[sid] ? null : clone(tKey(d)[sid]); }
    if (a === "timer") { f = "timer"; p[sid] = d.timer && d.timer[sid] ? null : new Date().toISOString(); }
    var ch = {}; ch[f] = p; b.disabled = true;
    S.mergeAssignment(d.id, ch).then(function () { d[f] = d[f] || {}; if (p[sid] === null) delete d[f][sid]; else d[f][sid] = p[sid]; tDraw(); if (a === "show") U.toast(p[sid] ? "학생 화면에 정답이 열렸어요" : "정답을 다시 감췄어요"); }, function (er) { b.disabled = false; fail(er); });
  }

  KHS.live = L;
})();
