/* AI 도우미 · 화면 (ES5). 답은 helper-brain.js가 고르고, 여기서는 보여 주고 눌러 갈 곳으로 데려다준다.
   - 설정은 반마다 classes/반 문서의 helper 칸에 둔다: { on, kinds, know(주간 안내를 글로), ai:{ on, url } }. 이 칸이 없는 반에는 도우미가 안 보인다.
   - 학생이 쓴 글은 화면을 닫으면 사라진다. 「선생님께 보내기」를 누른 글만 상담(messages)으로 간다.
   - AI 연결(ai.on)이 꺼져 있으면 정해 둔 답만 한다. 켜도 정해 둔 답이 먼저고, 모르는 질문만 서버 함수로 보낸다. 열쇠는 서버에만 있다. */
(function () {
  "use strict";
  var KHS = window.KHS = window.KHS || {}, B = KHS.brain, S = KHS.store, H = KHS.helper = {};
  var KEY = "khs-demo-helper", INQ = "khs-demo-inquiries";
  var cfg = null, o = null, fab = null, sheet = null, log = [], form = null, busy = false, lastFocus = null, seen = null;

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function live() { return S && S.mode === "firebase"; }
  function db() { return firebase.firestore(); }
  function lsGet(k) { try { return JSON.parse(window.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }

  /* ---------- 설정과 저장 ---------- */
  // 진짜 사이트에서는 반 문서(classes/반)의 helper 칸에 둔다: 수강생은 읽기만, 선생님만 고칠 수 있는 곳이라 보안 규칙을 바꾸지 않아도 된다
  H.load = function (list) {
    if (!live()) { cfg = lsGet(KEY); return Promise.resolve(cfg); }
    return (list ? Promise.resolve(list) : S.listClasses()).then(function (cs) {
      cfg = null; cs.forEach(function (c) {
        var h = c.helper; if (!h) return;
        if (!cfg) { var k = null; try { k = h.know ? JSON.parse(h.know) : null; } catch (e) { /* 안내 없이 */ } cfg = { on: false, classIds: [], kinds: h.kinds || {}, know: k, ai: h.ai || { on: false, url: "" } }; }
        if (h.on) { cfg.on = true; cfg.classIds.push(c.id); }
      }); return cfg;
    }, function () { cfg = null; return null; });
  };
  // list: 선생님 화면이 들고 있는 반 목록. 저장한 것을 여기에도 적어, 반 이름이나 초대 코드를 고칠 때 지워지지 않게 한다
  H.save = function (c, list) {
    cfg = c; if (!live()) { lsSet(KEY, c); return Promise.resolve(c); }
    var todo = (list || []).filter(function (k) { return k.helper || (c.classIds || []).indexOf(k.id) >= 0; });
    return Promise.all(todo.map(function (k) {
      var h = { on: (c.classIds || []).indexOf(k.id) >= 0, kinds: c.kinds || {}, know: c.know ? JSON.stringify(c.know) : "", ai: c.ai || { on: false, url: "" } };
      return db().collection("classes").doc(k.id).update({ helper: h }).then(function () { k.helper = h; });
    })).then(function () { return c; });
  };
  H.config = function () { return cfg; };
  H.enabledFor = function (ids) { return !!(cfg && cfg.on && (ids || []).some(function (i) { return (cfg.classIds || []).indexOf(i) >= 0; })); };
  H.sendInquiry = function (v) { // 홈페이지 수강 문의: 로그인하지 않은 사람이 남긴다
    v.at = new Date().toISOString(); v.done = false;
    if (!live()) { var a = lsGet(INQ) || []; v.id = "i" + Date.now(); a.push(v); lsSet(INQ, a); return Promise.resolve(); }
    return db().collection("inquiries").add(v);
  };
  H.listInquiries = function () { if (!live()) return Promise.resolve(lsGet(INQ) || []); return db().collection("inquiries").orderBy("at", "desc").limit(100).get().then(function (q) { var a = []; q.forEach(function (d) { var v = d.data(); v.id = d.id; a.push(v); }); return a; }, function () { return []; }); };
  H.closeInquiry = function (id) { if (!live()) { var a = lsGet(INQ) || []; a.forEach(function (v) { if (v.id === id) v.done = true; }); lsSet(INQ, a); return Promise.resolve(); } return db().collection("inquiries").doc(id).update({ done: true }); };

  /* ---------- 붙이기 ---------- */
  // opt = { page:"app"|"home", ctx(), api:{ task, lecture, live, tab, ask, send, busy }, inquiry }
  H.mount = function (opt) {
    o = opt; if (fab) return H.sync();
    fab = document.createElement("button"); fab.type = "button"; fab.className = "hp-fab" + (o.page === "home" ? " home" : ""); fab.setAttribute("aria-haspopup", "dialog");
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/></svg><span>AI 도우미</span>';
    fab.onclick = function () { H.open(); }; document.body.appendChild(fab);
    if (!H.heard) { H.heard = 1; document.addEventListener("click", function (e) { if (!o) return; var t = e.target.closest ? e.target.closest("[data-hp-open],[data-hp-act]") : null; if (!t || sheet && sheet.contains(t)) return; if (t.hasAttribute("data-hp-open")) H.open(t.getAttribute("data-hp-open")); else act(JSON.parse(t.getAttribute("data-hp-act"))); }); }
    var root = document.getElementById("root"); if (root && window.MutationObserver) { if (seen) seen.disconnect(); seen = new MutationObserver(H.sync); seen.observe(root, { childList: true }); }
    H.sync();
  };
  H.unmount = function () { log = []; H.close(); if (fab) { fab.parentNode.removeChild(fab); fab = null; } o = null; };
  function busyNow() { return o && o.api && o.api.busy ? o.api.busy() : ""; }
  H.sync = function () { if (fab) { fab.hidden = busyNow() === "exam"; place(); } if (sheet && busyNow() === "exam") H.close(); }; // 시험을 보는 동안에는 도우미를 숨긴다
  function place() { // 과제·강의 화면은 아래에 채점 단추가 있으니, 도우미 단추를 「← 목록」 줄 오른쪽에 둔다
    var b = document.querySelector("#root #back"), m = b && b.closest("main"); fab.classList.toggle("top", !!m); fab.style.top = fab.style.right = "";
    if (m) { var r = b.getBoundingClientRect(), y = window.pageYOffset || 0; fab.style.top = Math.round(r.top + y + (r.height - fab.offsetHeight) / 2) + "px"; fab.style.right = Math.max(14, Math.round(document.documentElement.clientWidth - m.getBoundingClientRect().right + parseFloat(getComputedStyle(m).paddingRight))) + "px"; }
  }
  window.addEventListener("resize", function () { if (fab) place(); });
  function X() { var x = o.ctx ? o.ctx() : {}; x.page = o.page; x.now = x.now || new Date(); x.know = cfg && cfg.know || null; x.kinds = cfg && cfg.kinds || null; x.inquiry = !!o.inquiry; return x; }

  /* ---------- 첫 화면 안내 카드 ---------- */
  H.homeHtml = function () {
    if (!o) return ""; var r; try { r = B.today(X()); } catch (e) { return ""; }
    var todo = r.steps.filter(function (s) { return !s.done; }), top = todo.slice(0, 3), main = r.btns.filter(function (b) { return b.main; })[0];
    return '<section class="card hp-card" aria-label="AI 도우미의 오늘 안내"><p class="hp-k"><b>AI 도우미</b><span>' + esc([r.title, r.date].filter(Boolean).join(" · ")) + '</span></p><p class="hp-t">' + esc(r.text) + '</p>' +
      (top.length ? '<ol class="hp-ol">' + top.map(function (s) { return '<li><b>' + esc(s.t) + '</b>' + (s.s ? '<small>' + esc(s.s) + '</small>' : '') + '</li>'; }).join("") + '</ol>' : '') +
      '<div class="hp-row">' + (main ? btnHtml(main) : '') + '<button type="button" class="btn small" data-hp-open="today">' + (todo.length > 3 || r.notes.length ? "더 보고 물어보기" : "물어보기") + '</button></div></section>';
  };

  /* ---------- 대화창 ---------- */
  function btnHtml(b) { return '<button type="button" class="btn small' + (b.main ? ' primary' : '') + '" data-hp-act="' + esc(JSON.stringify(b.act)) + '">' + esc(b.t) + '</button>'; }
  var SRC = { app: "앱 기록으로 계산한 답", man: "매뉴얼에 있는 답", ask: "선생님께 여쭤 볼 내용", help: "사람의 도움이 먼저예요", ai: "AI가 쓴 답 · 틀릴 수 있어요", none: "" };
  function answerHtml(r) {
    var h = '<div class="hp-a' + (r.id === "risk" ? " risk" : "") + '">';
    if (r.title) h += '<p class="hp-k"><b>' + esc(r.title) + '</b><span>' + esc(r.date || "") + '</span></p>';
    h += '<p>' + esc(r.text) + '</p>';
    if (r.steps && r.steps.length) h += '<ol class="hp-steps">' + r.steps.map(function (s) {
      var in_ = '<b>' + esc(s.t) + '</b>' + (s.s ? '<small>' + esc(s.s) + '</small>' : '');
      return '<li class="' + (s.done ? "done" : "") + '">' + (s.act ? '<button type="button" data-hp-act="' + esc(JSON.stringify(s.act)) + '">' + in_ + '<i aria-hidden="true">›</i></button>' : '<div>' + in_ + '</div>') + '</li>'; }).join("") + '</ol>';
    if (r.notes && r.notes.length) h += '<ul class="hp-notes">' + r.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join("") + '</ul>';
    if (r.btns && r.btns.length) h += '<div class="hp-row">' + r.btns.map(btnHtml).join("") + '</div>';
    if (SRC[r.src]) h += '<p class="hp-src">' + SRC[r.src] + '</p>';
    return h + '</div>';
  }
  function chips() {
    var a = o.page === "home" ? ["어떤 강좌가 있어요?", "로그인이 안 돼요", "초대 코드가 없어요", "맛보기 강의 볼 수 있어요?"].concat(o.inquiry ? ["수강 문의하기"] : []) : ["오늘 뭐 해요?", "신청하기", "마감 언제예요?", "밀렸어요"];
    return '<div class="hp-chips">' + a.map(function (q) { return '<button type="button" data-hp-q="' + esc(q) + '">' + esc(q) + '</button>'; }).join("") + '</div>';
  }
  var NET = "혹시 힘들거나 무서운 일이라면 1388(청소년 상담)이나 112에 바로 전화해도 돼요."; // 못 알아들은 말이 도움 요청일 수도 있어서 늘 붙인다
  function unknown(q) {
    if (o.page === "home") return { id: "unknown", src: "none", text: "이건 제가 확실히 아는 게 아니에요. 아래에서 골라 보거나 다르게 물어봐 주세요.", steps: [], notes: [], btns: o.inquiry ? [{ t: "선생님께 문의 남기기", act: { k: "inq", fill: q } }] : [{ t: "사용 안내 보기", act: { k: "url", id: "help.html" } }] };
    return { id: "unknown", src: "none", text: "이건 제가 확실히 아는 게 아니라서 지어내지 않을게요. 선생님께 그대로 전해 드릴까요?", steps: [], notes: [NET].concat(H.unknownNote ? [H.unknownNote] : []), btns: [{ t: "선생님께 전하기", act: { k: "req", kind: "etc", fill: q }, main: true }, { t: "오늘 할 공부", act: { k: "q", id: "오늘 뭐 해요?" } }] };
  }
  function reqMenu() { return { id: "reqs", src: "none", text: "무엇을 신청할까요? 고르면 글을 쓰고, 보내기 전에 한 번 더 보여 드려요.", steps: [], notes: [], btns: B.kindsOf(X()).map(function (k) { return { t: k.t, act: { k: "req", kind: k.k } }; }) }; }

  function build() {
    sheet = document.createElement("div"); sheet.className = "hp-ov"; sheet.innerHTML = '<div class="hp-sheet" role="dialog" aria-modal="true" aria-labelledby="hp-h"><header><div><h2 id="hp-h">AI 도우미</h2><p>사람이 아닌 자동 안내예요. 틀릴 수 있으니 중요한 건 선생님께 확인해요.</p></div><button type="button" class="hp-x" aria-label="닫기">✕</button></header><div class="hp-log" aria-live="polite"></div><div class="hp-foot"></div></div>';
    document.body.appendChild(sheet); document.documentElement.classList.add("hp-lock");
    sheet.addEventListener("click", function (e) {
      e.stopPropagation(); // 누르면 창을 새로 그리므로, 문서 쪽 듣기에서 한 번 더 처리하지 않게 한다
      if (e.target === sheet || e.target.closest(".hp-x")) return H.close();
      var q = e.target.closest("[data-hp-q]"), a = e.target.closest("[data-hp-act]");
      if (q) ask(q.getAttribute("data-hp-q")); else if (a) act(JSON.parse(a.getAttribute("data-hp-act")));
    });
    sheet.addEventListener("keydown", function (e) {
      if (e.key === "Escape") return H.close();
      if (e.key !== "Tab") return; var f = sheet.querySelectorAll("button:not([disabled]),input,textarea,a[href]"); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  }
  function foot() {
    var f = sheet.querySelector(".hp-foot"); if (form) { f.innerHTML = ""; f.hidden = true; return; } f.hidden = false;
    f.innerHTML = chips() + '<form><input type="text" maxlength="300" aria-label="도우미에게 물어보기" placeholder="' + "궁금한 것을 써 보세요" + '" autocomplete="off" enterkeyhint="send"><button class="btn primary small" type="submit">묻기</button></form>';
    f.querySelector("form").onsubmit = function (e) { e.preventDefault(); var i = this.querySelector("input"), v = i.value.trim(); if (v) { i.value = ""; ask(v); } };
  }
  function draw() {
    if (!sheet) return; var l = sheet.querySelector(".hp-log");
    l.innerHTML = log.map(function (m) { return m.q ? '<div class="hp-q"><p>' + esc(m.q) + '</p></div>' : answerHtml(m.r); }).join("") + (busy ? '<div class="hp-a"><p class="hp-wait">찾아보고 있어요…</p></div>' : "") + (form ? formHtml() : "");
    foot(); if (form) bindForm(); var c = l.lastElementChild; if (c) { l.scrollTop = Math.max(0, (c.previousElementSibling && c.previousElementSibling.className === "hp-q" ? c.previousElementSibling : c).offsetTop - 12); }
  }
  H.open = function (q) {
    if (!o || busyNow() === "exam") return; lastFocus = document.activeElement; if (!sheet) build();
    if (!log.length) log.push({ r: o.page === "home" ? B.homeHello(X()) : B.today(X()) }); else if (q === "today") log.push({ r: B.today(X()) });
    form = null; draw(); var x = sheet.querySelector(".hp-x"); if (x) x.focus({ preventScroll: true });
  };
  H.close = function () { if (!sheet) return; sheet.parentNode.removeChild(sheet); sheet = null; form = null; document.documentElement.classList.remove("hp-lock"); if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true }); };
  H.reset = function () { log = []; H.close(); };
  H.isOpen = function () { return !!sheet; };

  function ask(q) {
    if (busy) return; log.push({ q: q });
    if (/^신청하기$/.test(q)) { log.push({ r: reqMenu() }); return draw(); }
    if (q === "수강 문의하기" && o.inquiry) { form = { inq: true, v: { text: "" } }; return draw(); }
    var x = X(), r = B.answer(x, q);
    if (r.id !== "unknown") { log.push({ r: r }); return draw(); }
    if (o.page === "app" && cfg && cfg.ai && cfg.ai.on && cfg.ai.url && live()) return askModel(x, q);
    log.push({ r: unknown(q) }); draw();
  }
  H.ask = ask;
  function askModel(x, q) { // 이름·번호를 가린 질문과, 앱이 계산한 날짜 몇 줄만 보낸다
    busy = true; draw(); var done = false;
    function end(r) { if (done) return; done = true; busy = false; log.push({ r: r }); draw(); }
    setTimeout(function () { end(unknown(q)); }, 15000);
    firebase.auth().currentUser.getIdToken().then(function (t) {
      return fetch(cfg.ai.url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t }, body: JSON.stringify({ q: B.mask(x, q), facts: B.facts(x) }) });
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.risk) return end(B.risk());
      if (!d.text) { var u = unknown(q); if (d.limit) u.text = "오늘 물어볼 수 있는 횟수를 다 썼어요. 정해 둔 답은 계속 쓸 수 있고, 급하면 선생님께 전해 드릴게요."; return end(u); }
      end({ id: "ai", src: "ai", text: d.text, steps: [], notes: [], btns: [{ t: "선생님께 확인하기", act: { k: "req", kind: "etc", fill: q } }] });
    }).catch(function () { end(unknown(q)); });
  }

  /* ---------- 누르면 가는 곳 ---------- */
  H.nav = function (u) { location.href = u; };
  function act(a) {
    if (a.k === "q") { if (!sheet) H.open(); return ask(a.id); }
    if (a.k === "req") { if (!sheet) H.open(); var ks = B.kindsOf(X()); if (!ks.some(function (k) { return k.k === a.kind; })) { if (!ks.length) { log.push({ r: { id: "noreq", src: "none", text: "지금은 여기서 신청을 받지 않아요. 「선생님께 → 상담」에 글을 남겨 주세요.", btns: [{ t: "상담 열기", act: { k: "tab", id: "talk" } }] } }); form = null; return draw(); } a.kind = ks[ks.length - 1].k; }
      form = { kind: a.kind, v: { text: a.fill || "", slots: "" } }; return draw(); }
    if (a.k === "inq") { if (!sheet) H.open(); form = { inq: true, v: { text: a.fill || "" } }; return draw(); }
    if (a.k === "tel") return H.nav("tel:" + a.id);
    if (a.k === "url") return H.nav(a.id);
    if (a.k === "hash") { H.close(); var el = document.getElementById(a.id); if (el) el.scrollIntoView({ behavior: "smooth" }); return; }
    var b = busyNow();
    if (b === "picks" && !a.sure) { // 채점 전에 고른 답은 다른 화면으로 가면 사라진다
      if (!sheet) H.open(); a.sure = 1; log.push({ r: { id: "warn", src: "none", text: "지금 과제에 고른 답이 아직 채점 전이라, 다른 화면으로 가면 사라져요. 먼저 채점하는 게 좋아요. 그래도 갈까요?", btns: [{ t: "여기 있을게요", act: { k: "stay" }, main: true }, { t: "사라져도 갈게요", act: a }] } }); return draw();
    }
    H.close(); if (a.k === "stay") return; var P = o.api;
    if (a.k === "a") P.task(a.id); else if (a.k === "l") P.lecture(a.id); else if (a.k === "live") P.live(a.id); else if (a.k === "tab") P.tab(a.id); else if (a.k === "ask") P.ask(a.fill || "");
  }

  /* ---------- 신청 ---------- */
  function formHtml() {
    var f = form, k = f.inq ? null : B.kind(f.kind), v = f.v;
    if (f.step === 2) return '<div class="hp-form"><h3>이대로 보낼까요?</h3><dl><dt>받는 사람</dt><dd>김현석 선생님</dd>' + (k ? '<dt>종류</dt><dd>' + esc(k.t) + '</dd>' : '<dt>연락처</dt><dd>' + esc(v.contact) + '</dd>') + (v.name ? '<dt>이름</dt><dd>' + esc(v.name) + '</dd>' : '') + (v.slots ? '<dt>편한 시간</dt><dd>' + esc(v.slots) + '</dd>' : '') + '<dt>글</dt><dd class="hp-pre">' + esc(v.text) + '</dd></dl>' +
      '<p class="hp-src">' + (k ? '앱에 등록된 이름으로 선생님 상담 화면에 가요.' : '선생님 화면에만 보이고, 답은 남긴 연락처로 드려요.') + '</p><div class="hp-row"><button type="button" class="btn primary small" id="hp-send">보내기</button><button type="button" class="btn small" id="hp-back">고치기</button></div></div>';
    var h = '<form class="hp-form"><h3>' + (k ? esc(k.t) + ' 신청' : '수강 문의') + '</h3>';
    if (f.inq) h += '<label>연락처 <small>전화번호나 메일</small><input type="text" name="contact" maxlength="60" value="' + esc(v.contact || "") + '"></label><label>이름 <small>안 써도 돼요</small><input type="text" name="name" maxlength="20" value="' + esc(v.name || "") + '"></label>';
    h += '<label>' + esc(k ? k.ask : "궁금한 것을 써 주세요.") + '<textarea name="text" rows="4" maxlength="800" placeholder="' + esc(k ? k.hint : "예: 이제 고3인데 겨울방학 수능 국어반 시간이 궁금해요.") + '">' + esc(v.text || "") + '</textarea></label>';
    if (k && k.slots) h += '<label>편한 시간 <small>안 써도 돼요</small><input type="text" name="slots" maxlength="60" placeholder="예: 토요일 오후" value="' + esc(v.slots || "") + '"></label>';
    if (f.inq) h += '<label class="hp-ck"><input type="checkbox" name="ok"' + (v.ok ? " checked" : "") + '> 문의에 답하려고 연락처를 받아 두는 데 동의해요. 답을 드린 뒤 지워요.</label>';
    return h + '<p class="hp-err" role="alert" hidden></p><div class="hp-row"><button class="btn primary small" type="submit">다음</button><button type="button" class="btn small" id="hp-cancel">그만두기</button></div></form>';
  }
  function bindForm() {
    var el = sheet.querySelector(".hp-form"), v = form.v;
    if (form.step === 2) {
      el.querySelector("#hp-back").onclick = function () { form.step = 1; draw(); };
      el.querySelector("#hp-send").onclick = function () {
        var b = this; b.disabled = true; b.textContent = "보내는 중…";
        var k = form.inq ? null : B.kind(form.kind), p = form.inq ? H.sendInquiry({ contact: v.contact, name: v.name || "", text: v.text }) : o.api.send({ topic: k.t, slots: v.slots || "", text: v.text });
        p.then(function () { form = null; log.push({ r: k ? { id: "sent", src: "none", text: "보냈어요. 답장은 「선생님께 → 상담」에 와요. 마감 조정이나 반 변경은 선생님이 답하기 전까지 바뀌지 않아요.", btns: [{ t: "보낸 글 보기", act: { k: "tab", id: "talk" } }] } : { id: "sent", src: "none", text: "선생님께 전했어요. 남겨 준 연락처로 답을 드릴 거예요." } }); draw(); },
          function () { b.disabled = false; b.textContent = "다시 보내기"; var e = document.createElement("p"); e.className = "hp-err"; e.textContent = "보내지 못했어요. 인터넷을 확인하고 다시 눌러 주세요. 쓴 글은 그대로 있어요."; el.appendChild(e); });
      };
      return;
    }
    el.querySelector("#hp-cancel").onclick = function () { form = null; draw(); };
    el.onsubmit = function (e) {
      e.preventDefault(); ["contact", "name", "text", "slots"].forEach(function (n) { if (el.elements[n]) v[n] = el.elements[n].value.trim(); }); if (el.elements.ok) v.ok = el.elements.ok.checked;
      var err = form.inq && !/(\d[\d\s-]{7,}\d)|\S+@\S+\.\S+/.test(v.contact) ? "답을 받을 전화번호나 메일을 써 주세요." : v.text.length < 5 ? "조금만 더 자세히 써 주세요." : form.inq && !v.ok ? "동의에 표시해야 보낼 수 있어요." : "";
      if (err) { var p = el.querySelector(".hp-err"); p.textContent = err; p.hidden = false; return; }
      if (!form.inq && B.classify(v.text) === "risk" && !form.warned) { form.warned = 1; log.push({ r: B.risk() }); } // 위험 신호가 있는 글이면 바로 걸 수 있는 번호를 함께 보여 준다
      form.step = 2; draw();
    };
    var t = el.elements.contact || el.elements.text; if (t) t.focus({ preventScroll: true });
  }
})();
