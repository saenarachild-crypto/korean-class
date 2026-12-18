/* 논술 쓰기 · 첨삭 (학생 화면과 선생님 화면이 함께 씀, ES5)
   과제 a      type "essay" · prompt(논제) · passages[{label,text}] · minChars · maxChars · rubric[{name,pts}]
   제출 s      draft · draftAt · essay{text,chars,at} · rewrite{text,chars,at} · done · doneAt   (학생이 씀)
   첨삭 s.feedback  marks[{s,q,kind,note,fix}] · rubric[{name,pts,got}] · score · comment · returned · at · returnedAt   (선생님만 씀)
   returned가 false면 선생님이 쓰는 중이라 학생 화면에 보이지 않는다. 예전 첨삭({score, comment})은 돌려준 것으로 본다. */
(function () {
  var K = window.KHS = window.KHS || {};
  var U = K.u;
  var esc = U.esc, $ = U.$, $$ = U.$$;
  var E = {};

  E.DEFAULT_RUBRIC = [{ name: "논제 파악", pts: 30 }, { name: "제시문 이해·활용", pts: 30 }, { name: "논리 전개", pts: 25 }, { name: "표현·어법", pts: 15 }];
  E.KINDS = [
    { id: "good", label: "잘 쓴 문장" },
    { id: "logic", label: "논리가 끊김" },
    { id: "ground", label: "근거 부족" },
    { id: "expr", label: "표현·어법" }
  ];
  function kindLabel(id) { for (var i = 0; i < E.KINDS.length; i++) if (E.KINDS[i].id === id) return E.KINDS[i].label; return "메모"; }
  E.rubricOf = function (a) { return a.rubric && a.rubric.length ? a.rubric : E.DEFAULT_RUBRIC; };
  E.returned = function (s) { return !!(s && s.feedback && s.feedback.returned !== false); };
  // 글자 수: 띄어쓰기 포함, 줄바꿈은 세지 않음 (대학 대부분의 기준)
  E.count = function (t) { return String(t || "").replace(/\r?\n/g, "").length; };
  E.rangeText = function (a) {
    if (a.minChars && a.maxChars) return a.minChars + "~" + a.maxChars + "자";
    if (a.maxChars) return a.maxChars + "자 이내";
    if (a.minChars) return a.minChars + "자 이상";
    return "";
  };

  /* 문장 나누기: 마침표·물음표·느낌표 뒤 띄어쓰기, 또는 줄바꿈에서 끊는다.
     같은 글이면 언제나 같은 번호가 나오므로 메모는 문장 번호(s)로 붙인다. */
  E.split = function (text) {
    var out = [], buf = "", n = 0, t = String(text || "").replace(/\r/g, "");
    function push() { if (buf) { if (/\S/.test(buf)) out.push({ s: n++, text: buf }); else out.push({ gap: buf }); buf = ""; } }
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i);
      if (c === "\n") { push(); out.push({ br: true }); continue; }
      if (/\s/.test(c) && !/\S/.test(buf)) { buf += c; continue; }
      if (/\s/.test(c) && /\S/.test(buf) && !/[.?!。…][\)\]"'”’」』]*$/.test(buf)) { buf += c; continue; }
      if (/\s/.test(c)) { push(); buf = c; continue; }
      if (buf && !/\S/.test(buf)) { out.push({ gap: buf }); buf = ""; }
      buf += c;
    }
    push();
    return out;
  };
  E.sentences = function (text) { return E.split(text).filter(function (x) { return x.s != null; }); };

  /* 빨간펜이 그어진 답안. opt.pick이면 문장을 눌러 고를 수 있다 */
  E.paperHtml = function (text, marks, opt) {
    opt = opt || {};
    var by = {}, order = numbered(marks);
    order.forEach(function (m) { (by[m.s] = by[m.s] || []).push(m); });
    var h = '<div class="es-paper' + (opt.pick ? " pick" : "") + '"><p>';
    E.split(text).forEach(function (x) {
      if (x.br) { h += '</p><p>'; return; }
      if (x.gap != null) { h += esc(x.gap); return; }
      var ms = by[x.s] || [], cls = "es-s";
      if (ms.length) cls += " es-m es-k-" + ms[0].kind;
      if (opt.sel === x.s) cls += " on";
      h += '<span class="' + cls + '" data-s="' + x.s + '"' + (opt.pick ? ' role="button" tabindex="0"' : '') + '>' + esc(x.text) + '</span>' +
        ms.map(function (m) { return '<sup class="es-n es-k-' + m.kind + '" data-n="' + m.no + '">' + m.no + '</sup>'; }).join("");
    });
    return h + '</p></div>';
  };
  function numbered(marks) {
    return (marks || []).map(function (m, i) { var o = JSON.parse(JSON.stringify(m)); o.idx = i; return o; })
      .sort(function (x, y) { return x.s - y.s || x.idx - y.idx; })
      .map(function (m, i) { m.no = i + 1; return m; });
  }
  E.notesHtml = function (marks, opt) {
    opt = opt || {};
    var list = numbered(marks);
    if (!list.length) return opt.empty ? '<p class="small muted es-empty">' + opt.empty + '</p>' : "";
    return '<ol class="es-notes">' + list.map(function (m) {
      return '<li class="es-note es-k-' + m.kind + '" data-s="' + m.s + '" data-i="' + m.idx + '"><span class="es-no">' + m.no + '</span><div>' +
        '<span class="es-kind">' + esc(kindLabel(m.kind)) + '</span>' +
        '<q>' + esc(m.q) + '</q>' +
        (m.note ? '<p>' + esc(m.note) + '</p>' : '') +
        (m.fix ? '<p class="es-fix"><b>이렇게 고쳐 보기</b> ' + esc(m.fix) + '</p>' : '') +
        (opt.edit ? '<p class="es-noteact"><button class="btn small ghost" data-edit="' + m.idx + '">고치기</button></p>' : '') +
        '</div></li>';
    }).join("") + '</ol>';
  };

  /* 논제·제시문 */
  E.promptHtml = function (a) {
    var h = "";
    if (a.prompt) h += '<section class="es-prompt"><span class="es-eye">논제</span><p>' + esc(a.prompt) + '</p>' +
      (E.rangeText(a) ? '<span class="es-cond">분량 ' + E.rangeText(a) + ' · 띄어쓰기 포함</span>' : '') + '</section>';
    (a.passages || []).forEach(function (p, i) {
      h += '<details class="es-pass"' + (i < 3 ? " open" : "") + '><summary><b>' + esc(p.label || "제시문") + '</b></summary><div class="es-ptext">' +
        String(p.text || "").split(/\n+/).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join("") + '</div></details>';
    });
    return h;
  };

  /* ---------------- 학생 화면 ---------------- */
  var timers = [];
  function clearTimers() { timers.forEach(function (t) { clearTimeout(t); clearInterval(t); }); timers = []; }
  function localKey(a, s) { return "khs-essay-" + a.id + "-" + (s.uid || "me"); }
  function readLocal(a, s) { try { return JSON.parse(localStorage.getItem(localKey(a, s)) || "null"); } catch (e) { return null; } }
  function writeLocal(a, s, text) { try { localStorage.setItem(localKey(a, s), JSON.stringify({ text: text, at: new Date().toISOString() })); } catch (e) { /* 무시 */ } }
  function dropLocal(a, s) { try { localStorage.removeItem(localKey(a, s)); } catch (e) { /* 무시 */ } }
  function hm(iso) { var d = new Date(iso); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }

  function meterHtml(a, id) {
    var max = a.maxChars || 0, min = a.minChars || 0;
    return '<div class="es-meter" id="' + id + '">' + (max && min ? '<b class="es-tick" style="left:' + Math.round(min / max * 100) + '%"></b>' : '') + '<i></i></div>';
  }
  function updMeter(a, n, cntEl, meterEl) {
    var max = a.maxChars || 0, min = a.minChars || 0, st = "";
    if (max && n > max) st = "over"; else if (min && n < min) st = "under"; else if (n) st = "ok";
    cntEl.innerHTML = '<b>' + n + '</b>자' + (E.rangeText(a) ? ' <span class="muted">/ ' + E.rangeText(a) + '</span>' : '') +
      (st === "over" ? ' <span class="late">' + (n - max) + '자 넘음</span>' : st === "under" ? ' <span class="soon">' + (min - n) + '자 더</span>' : "");
    if (meterEl) {
      var w = max ? Math.min(100, n / max * 100) : Math.min(100, n / ((min || 800) * 1.2) * 100);
      meterEl.querySelector("i").style.width = w + "%";
      meterEl.className = "es-meter " + st;
    }
  }

  E.studentHtml = function (a, s) {
    var left = '<div class="es-left">' + E.promptHtml(a) + '</div>';
    if (!s.done) {
      var loc = readLocal(a, s), text = s.draft || "";
      if (loc && (!s.draftAt || loc.at > s.draftAt)) text = loc.text;
      return '<div class="es-grid">' + left + '<div class="es-right">' +
        '<div class="es-head"><span class="es-eye">답안</span><span class="es-cnt" id="es-cnt"></span></div>' + meterHtml(a, "es-meter") +
        '<textarea id="es-text" class="es-area" spellcheck="false" placeholder="여기에 답안을 쓰세요. 문단은 줄을 바꿔 나누세요.">' + esc(text) + '</textarea>' +
        '<p class="small muted" id="es-saved">' + (s.draftAt ? "임시 저장 " + U.fmtDate(s.draftAt, true) : "쓰는 동안 이 기기에 자동으로 저장돼요.") + '</p>' +
        '</div></div>' +
        '<div class="stickybar"><button class="btn" id="es-draft">임시 저장</button><button class="btn primary" id="es-send">제출하기</button></div>';
    }
    var txt = s.essay ? s.essay.text : "", chars = s.essay ? s.essay.chars : 0;
    if (!E.returned(s)) {
      return '<div class="result es-wait"><b>제출했어요</b> · ' + U.fmtDate(s.doneAt, true) + ' · ' + chars + '자<p class="small muted" style="margin-top:4px">선생님이 첨삭을 마치면 빨간펜과 점수가 여기에 보여요.</p></div>' +
        '<div class="es-grid">' + left + '<div class="es-right"><div class="es-head"><span class="es-eye">제출한 답안</span></div>' + E.paperHtml(txt, []) + '</div></div>';
    }
    var f = s.feedback, h = scoreHtml(a, f);
    if (f.comment) h += '<section class="es-comment"><span class="es-eye">선생님 총평</span><p>' + esc(f.comment) + '</p></section>';
    h += '<div class="es-review"><div><div class="es-head"><span class="es-eye">빨간펜</span><span class="small muted">' + chars + '자 · ' + U.fmtDate(s.doneAt, true) + ' 제출</span></div>' + E.paperHtml(txt, f.marks) + '</div>' +
      '<div class="es-side">' + E.notesHtml(f.marks, { empty: "문장 메모가 없는 첨삭이에요." }) + '</div></div>';
    h += '<details class="es-pass es-again"><summary><b>논제·제시문 다시 보기</b></summary><div class="es-ptext">' + E.promptHtml(a) + '</div></details>';
    h += rewriteHtml(a, s);
    return h;
  };
  function scoreHtml(a, f) {
    var rub = f.rubric && f.rubric.length ? f.rubric : null, tot = rub ? rub.reduce(function (x, r) { return x + (+r.pts || 0); }, 0) : 100;
    return '<section class="es-score"><div class="es-total"><b>' + esc(f.score === "" || f.score == null ? "–" : f.score) + '</b><span>/ ' + tot + '점</span></div>' +
      (rub ? '<div class="es-rub">' + rub.map(function (r) {
        var p = r.pts ? Math.round((+r.got || 0) / r.pts * 100) : 0;
        return '<div class="es-rrow"><span>' + esc(r.name) + '</span><div class="bar"><i style="width:' + p + '%"></i></div><b>' + (r.got === "" || r.got == null ? "–" : esc(r.got)) + '<small>/' + r.pts + '</small></b></div>';
      }).join("") + '</div>' : '') + '</section>';
  }
  function rewriteHtml(a, s) {
    if (s.rewrite) return '<section class="es-rw"><div class="es-head"><span class="es-eye">고쳐 쓴 답안</span><span class="small muted">' + s.rewrite.chars + '자 · ' + U.fmtDate(s.rewrite.at, true) + '</span></div>' + E.paperHtml(s.rewrite.text, []) +
      '<p class="small muted" style="margin-top:8px">선생님이 고쳐 쓴 답안도 볼 수 있어요.</p></section>';
    return '<section class="es-rw" id="es-rw"><div class="es-head"><span class="es-eye">고쳐 쓰기</span></div><p class="small muted">빨간펜을 보고 한 번 더 써 보면 같은 실수가 줄어요. 고쳐 쓴 답안은 선생님께 보내져요.</p>' +
      '<p style="margin-top:10px"><button class="btn" id="es-rwopen">고쳐 쓰기 시작</button></p></section>';
  }

  E.bindStudent = function (a, s, o) {
    clearTimers();
    var t = $("#es-text");
    if (t) {
      var cnt = $("#es-cnt"), meter = $("#es-meter"), saved = $("#es-saved"), dirty = false, sent = false;
      var upd = function () { updMeter(a, E.count(t.value), cnt, meter); };
      upd();
      var saveServer = function (quiet) {
        s.draft = t.value; s.draftAt = new Date().toISOString(); dirty = false;
        return o.save(s).then(function () { saved.textContent = "임시 저장 " + hm(s.draftAt); if (!quiet) U.toast("임시 저장했어요"); }, function (e) { if (!quiet) U.toast("저장 실패: " + e.message); });
      };
      var lt = null;
      t.oninput = function () {
        upd(); dirty = true;
        clearTimeout(lt); lt = setTimeout(function () { writeLocal(a, s, t.value); saved.textContent = "이 기기에 저장 " + hm(new Date().toISOString()); }, 500);
        timers.push(lt);
      };
      timers.push(setInterval(function () { if (dirty && document.body.contains(t)) saveServer(true); }, 45000));
      $("#es-draft").onclick = function () { saveServer(false); };
      var send = $("#es-send");
      send.onclick = function () {
        var n = E.count(t.value);
        if (!t.value.trim()) return U.toast("답안을 써 주세요");
        if (a.minChars && n < a.minChars) return U.toast(a.minChars + "자 이상 써야 제출할 수 있어요 (지금 " + n + "자)");
        if (!sent) { sent = true; send.textContent = (a.maxChars && n > a.maxChars ? n - a.maxChars + "자 넘었어요. 그래도 " : "") + "제출할까요? 한 번 더 누르세요"; setTimeout(function () { sent = false; if (document.body.contains(send)) send.textContent = "제출하기"; }, 4000); return; }
        send.disabled = true;
        s.essay = { text: t.value, chars: n, at: new Date().toISOString() }; s.done = true; s.doneAt = s.essay.at; delete s.draft; delete s.draftAt;
        o.save(s).then(function () { dropLocal(a, s); U.toast("제출했어요"); o.rerender(); window.scrollTo(0, 0); }, function (e) { send.disabled = false; U.toast("저장 실패: " + e.message); });
      };
    }
    bindLinks();
    var ro = $("#es-rwopen");
    if (ro) ro.onclick = function () {
      var box = $("#es-rw"), orig = s.essay ? s.essay.text : "";
      box.innerHTML = '<div class="es-head"><span class="es-eye">고쳐 쓰기</span><span class="es-cnt" id="es-cnt2"></span></div>' + meterHtml(a, "es-meter2") +
        '<textarea id="es-text2" class="es-area" spellcheck="false">' + esc(orig) + '</textarea>' +
        '<p style="margin-top:10px;display:flex;gap:8px"><button class="btn primary" id="es-rwsend">고쳐 쓴 답안 보내기</button><button class="btn ghost" id="es-rwcancel">닫기</button></p>';
      var t2 = $("#es-text2"), u2 = function () { updMeter(a, E.count(t2.value), $("#es-cnt2"), $("#es-meter2")); };
      t2.oninput = u2; u2(); t2.focus();
      $("#es-rwcancel").onclick = function () { o.rerender(); };
      $("#es-rwsend").onclick = function () {
        if (t2.value.trim() === orig.trim()) return U.toast("고친 곳이 없어요");
        s.rewrite = { text: t2.value, chars: E.count(t2.value), at: new Date().toISOString() };
        o.save(s).then(function () { U.toast("고쳐 쓴 답안을 보냈어요"); o.rerender(); });
      };
    };
  };
  // 답안의 번호 ↔ 메모를 서로 짚어 준다
  function bindLinks(root) {
    root = root || document;
    function flash(sIdx) {
      $$(".es-s.on, .es-note.on", root).forEach(function (x) { x.classList.remove("on"); });
      $$('.es-s[data-s="' + sIdx + '"], .es-note[data-s="' + sIdx + '"]', root).forEach(function (x) { x.classList.add("on"); });
    }
    $$(".es-paper:not(.pick) .es-m, .es-paper:not(.pick) .es-n", root).forEach(function (el) {
      el.onclick = function () {
        var sp = el.classList.contains("es-n") ? el.previousElementSibling : el; while (sp && !sp.classList.contains("es-s")) sp = sp.previousElementSibling;
        if (!sp) return; var si = sp.getAttribute("data-s"); flash(si);
        var n = $('.es-note[data-s="' + si + '"]', root); if (n && window.innerWidth < 960) n.scrollIntoView({ behavior: "smooth", block: "center" });
      };
    });
    $$(".es-note", root).forEach(function (li) {
      li.onclick = function (ev) { if (ev.target.closest("button")) return; var si = li.getAttribute("data-s"); flash(si); var sp = $('.es-s[data-s="' + si + '"]', root); if (sp) sp.scrollIntoView({ behavior: "smooth", block: "center" }); };
    });
  }

  /* ---------------- 선생님 화면 ---------------- */
  // 과제 현황 표의 첨삭 칸
  E.teacherCell = function (a, s, uid) {
    if (!s || !s.done) return "–";
    var f = s.feedback, rw = s.rewrite && (!f || !f.returnedAt || s.rewrite.at > f.returnedAt);
    if (!f) return '<button class="btn small primary" data-grade="' + uid + '">첨삭하기</button>';
    if (f.returned === false) return '<button class="btn small" data-grade="' + uid + '">이어서 첨삭</button> <span class="small muted">메모 ' + (f.marks || []).length + '</span>';
    return '<b>' + esc(f.score) + '점</b> <button class="btn small ghost" data-grade="' + uid + '">' + (rw ? "고쳐 쓴 답안 보기" : "다시 보기") + '</button>' + (rw ? ' <span class="pill progress">고쳐 씀</span>' : '');
  };
  // 첨삭을 기다리는 답안 수 (오늘 탭)
  E.waiting = function (s) { return !!(s && s.done && s.essay && (!s.feedback || s.feedback.returned === false)); };

  var QUICK = ["논제가 요구한 두 가지 중 하나만 답했어요. 논제를 문장 단위로 나눠 체크하세요.", "제시문의 말을 옮기지 말고 내 말로 바꿔 쓰세요.", "주장은 좋은데 근거가 제시문에서 나오지 않았어요.", "문단 첫 문장만 읽어도 흐름이 보이도록 써 보세요."];

  /* box 안에 첨삭 화면을 그린다. o.name 학생 이름, o.save(s) 저장, o.after() 저장 뒤 할 일 */
  E.openGrade = function (box, a, s, o) {
    var f = s.feedback ? JSON.parse(JSON.stringify(s.feedback)) : { marks: [], rubric: null, score: "", comment: "", returned: false };
    f.marks = f.marks || [];
    if (!f.rubric || !f.rubric.length) f.rubric = E.rubricOf(a).map(function (r) { return { name: r.name, pts: r.pts, got: "" }; });
    var sel = null, editIdx = null, txt = s.essay ? s.essay.text : "", sents = E.sentences(txt);
    function total() { var any = false, t = 0; f.rubric.forEach(function (r) { if (r.got !== "" && r.got != null) { any = true; t += +r.got || 0; } }); return any ? Math.round(t * 10) / 10 : ""; }
    function sentText(i) { for (var k = 0; k < sents.length; k++) if (sents[k].s === i) return sents[k].text.trim(); return ""; }
    function editorHtml() {
      if (sel == null) return '<div class="es-editor idle"><b>문장을 누르면 빨간펜 메모를 달 수 있어요.</b><p class="small muted">잘 쓴 문장에도 표시해 주면 학생이 무엇을 지켜야 할지 알아요.</p></div>';
      var m = editIdx != null ? f.marks[editIdx] : { kind: "logic", note: "", fix: "" };
      return '<div class="es-editor"><q>' + esc(sentText(sel)) + '</q>' +
        '<div class="es-kinds" role="radiogroup" aria-label="메모 종류">' + E.KINDS.map(function (k) { return '<button type="button" class="es-kbtn es-k-' + k.id + '" data-k="' + k.id + '" aria-pressed="' + (m.kind === k.id) + '">' + k.label + '</button>'; }).join("") + '</div>' +
        '<div class="field"><label for="es-note">메모</label><textarea id="es-note" rows="3" placeholder="무엇이 문제인지, 왜 그런지">' + esc(m.note) + '</textarea></div>' +
        '<div class="es-quick">' + QUICK.map(function (q, i) { return '<button type="button" class="chip" data-q="' + i + '">' + esc(q.slice(0, 16)) + '…</button>'; }).join("") + '</div>' +
        '<div class="field"><label for="es-fixin">이렇게 고쳐 보기 <span class="small muted">(선택)</span></label><textarea id="es-fixin" rows="2" placeholder="고쳐 쓴 문장 예시">' + esc(m.fix) + '</textarea></div>' +
        '<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary small" id="es-madd">' + (editIdx != null ? "메모 고치기" : "메모 달기") + '</button>' +
        (editIdx != null ? '<button class="btn danger small" id="es-mdel">지우기</button>' : '') + '<button class="btn ghost small" id="es-mcancel">취소</button></p></div>';
    }
    function draw() {
      var tot = f.rubric.reduce(function (x, r) { return x + (+r.pts || 0); }, 0);
      var h = '<div class="card es-grade"><div class="es-ghead"><div><span class="tag">논술 첨삭</span><h3>' + esc(o.name) + ' · ' + esc(a.title) + '</h3>' +
        '<p class="small muted">' + (s.essay ? s.essay.chars : 0) + '자' + (E.rangeText(a) ? ' (' + E.rangeText(a) + ')' : '') + ' · ' + U.fmtDate(s.doneAt, true) + ' 제출' +
        (E.returned(s) ? ' · <b>' + U.fmtDate(s.feedback.returnedAt || s.feedback.at, true) + ' 돌려줌</b>' : '') + '</p></div>' +
        '<button class="btn small ghost" id="es-close">닫기</button></div>';
      if (a.prompt) h += '<details class="es-pass"><summary><b>논제 보기</b></summary><div class="es-ptext"><p>' + esc(a.prompt) + '</p></div></details>';
      h += '<div class="es-review"><div>' + E.paperHtml(txt, f.marks, { pick: true, sel: sel }) + '</div><div class="es-side">' + editorHtml() +
        E.notesHtml(f.marks, { edit: true }) + '</div></div>';
      if (s.rewrite) h += '<details class="es-pass" open><summary><b>고쳐 쓴 답안</b> <span class="small muted">' + s.rewrite.chars + '자 · ' + U.fmtDate(s.rewrite.at, true) + '</span></summary>' + E.paperHtml(s.rewrite.text, []) + '</details>';
      h += '<h4 class="es-h4">항목별 점수</h4><div class="es-rin">' + f.rubric.map(function (r, i) {
        return '<label class="es-ritem"><span>' + esc(r.name) + '</span><input type="number" inputmode="decimal" min="0" max="' + r.pts + '" step="0.5" data-r="' + i + '" value="' + esc(r.got) + '"><small>/ ' + r.pts + '</small></label>';
      }).join("") + '<div class="es-ritem es-rsum"><span>합계</span><b id="es-sum">' + (total() === "" ? "–" : total()) + '</b><small>/ ' + tot + '</small></div></div>' +
        '<div class="field"><label for="es-com">총평 <span class="small muted">학생이 가장 먼저 읽어요</span></label><textarea id="es-com" rows="4" placeholder="잘한 점 하나, 다음 답안에서 고칠 점 하나">' + esc(f.comment) + '</textarea></div>' +
        '<div class="es-gact"><button class="btn" id="es-gsave">임시 저장</button><button class="btn primary" id="es-gret">' + (E.returned(s) ? "고친 첨삭 다시 보내기" : "학생에게 돌려주기") + '</button>' +
        '<span class="small muted">' + (E.returned(s) ? "학생 화면에 보이고 있어요" : "돌려주기 전에는 학생에게 보이지 않아요") + '</span></div></div>';
      box.innerHTML = h;
      bind();
    }
    function readInputs() {
      $$("[data-r]", box).forEach(function (inp) { var i = +inp.getAttribute("data-r"); f.rubric[i].got = inp.value === "" ? "" : Math.max(0, Math.min(f.rubric[i].pts, +inp.value)); });
      var c = $("#es-com", box); if (c) f.comment = c.value;
      f.score = total();
    }
    function bind() {
      $("#es-close", box).onclick = function () { box.innerHTML = ""; };
      $$(".es-paper.pick .es-s", box).forEach(function (sp) {
        var pick = function () {
          readInputs(); sel = +sp.getAttribute("data-s"); editIdx = null;
          for (var i = 0; i < f.marks.length; i++) if (f.marks[i].s === sel) { editIdx = i; break; }
          draw(); var nt = $("#es-note", box); if (nt) nt.focus();
        };
        sp.onclick = pick; sp.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
      });
      $$(".es-kbtn", box).forEach(function (b) { b.onclick = function () { $$(".es-kbtn", box).forEach(function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); }; });
      $$("[data-q]", box).forEach(function (b) { b.onclick = function () { var nt = $("#es-note", box); nt.value = (nt.value ? nt.value + " " : "") + QUICK[+b.getAttribute("data-q")]; nt.focus(); }; });
      var add = $("#es-madd", box);
      if (add) add.onclick = function () {
        var kb = $('.es-kbtn[aria-pressed="true"]', box), m = { s: sel, q: sentText(sel), kind: kb ? kb.getAttribute("data-k") : "logic", note: $("#es-note", box).value.trim(), fix: $("#es-fixin", box).value.trim() };
        if (!m.note && !m.fix && m.kind !== "good") return U.toast("메모를 써 주세요");
        readInputs();
        if (editIdx != null) f.marks[editIdx] = m; else f.marks.push(m);
        sel = null; editIdx = null; draw();
      };
      var del = $("#es-mdel", box); if (del) del.onclick = function () { readInputs(); f.marks.splice(editIdx, 1); sel = null; editIdx = null; draw(); };
      var can = $("#es-mcancel", box); if (can) can.onclick = function () { readInputs(); sel = null; editIdx = null; draw(); };
      $$("[data-edit]", box).forEach(function (b) { b.onclick = function () { readInputs(); editIdx = +b.getAttribute("data-edit"); sel = f.marks[editIdx].s; draw(); }; });
      $$("[data-r]", box).forEach(function (inp) { inp.oninput = function () { readInputs(); $("#es-sum", box).textContent = f.score === "" ? "–" : f.score; }; });
      $("#es-gsave", box).onclick = function () { save(false); };
      $("#es-gret", box).onclick = function () {
        readInputs();
        if (f.score === "") return U.toast("항목별 점수를 넣어 주세요");
        if (!f.comment.trim()) return U.toast("총평을 써 주세요");
        save(true);
      };
    }
    function save(ret) {
      readInputs();
      var keep = s.feedback && s.feedback.returned !== false; // 이미 돌려준 첨삭은 임시 저장해도 학생에게 계속 보인다
      f.at = new Date().toISOString();
      f.returned = ret || keep;
      if (ret) f.returnedAt = f.at;
      s.feedback = JSON.parse(JSON.stringify(f));
      o.save(s).then(function () { U.toast(ret ? "학생에게 돌려줬어요" : "임시 저장했어요"); if (ret && o.after) o.after(); else draw(); }, function (e) { U.toast("저장 실패: " + e.message); });
    }
    draw();
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* 과제 만들기 칸: 제시문 글 → [{label,text}]  "(가)"처럼 줄 맨 앞에 표시하면 나뉜다 */
  E.parsePassages = function (raw) {
    var out = [], curP = null;
    String(raw || "").replace(/\r/g, "").split("\n").forEach(function (line) {
      var m = line.match(/^\s*(\[[^\]]{1,6}\]|\([가-힣A-Za-z0-9]{1,3}\)|<[^>]{1,6}>)\s*(.*)$/);
      if (m) { curP = { label: "제시문 " + m[1], text: m[2] }; out.push(curP); return; }
      if (!curP) { if (!line.trim()) return; curP = { label: "제시문", text: "" }; out.push(curP); }
      curP.text += (curP.text ? "\n" : "") + line;
    });
    out.forEach(function (p) { p.text = p.text.replace(/\n{2,}/g, "\n").trim(); });
    return out.filter(function (p) { return p.text; });
  };
  E.passagesText = function (ps) { return (ps || []).map(function (p) { return p.label.replace(/^제시문\s*/, "") + " " + p.text; }).join("\n\n"); };
  E.parseRubric = function (raw) {
    var out = [];
    String(raw || "").split("\n").forEach(function (l) { var m = l.trim().match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*점?$/); if (m) out.push({ name: m[1].trim(), pts: +m[2] }); });
    return out;
  };
  E.rubricText = function (r) { return (r || E.DEFAULT_RUBRIC).map(function (x) { return x.name + " " + x.pts; }).join("\n"); };

  K.essay = E;
})();
