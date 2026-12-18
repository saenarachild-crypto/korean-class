/* 논술 쓰기 · 첨삭 (학생 화면과 선생님 화면이 함께 씀, ES5)
   과제 a      type "essay" · form(대학별 틀 id) · timeMin · passages[{label,text}] · rubric[{name,pts}]
               문항이 하나면 prompt · minChars · maxChars, 여럿이면 questions[{prompt,min,max,pts}]
   제출 s      drafts[] · draftAt · essay{answers[{text,chars}],text,chars,at} · rewrite(같은 꼴) · done · doneAt   (학생이 씀)
   첨삭 s.feedback  marks[{a,s,q,kind,note,fix}] · rubric[{name,pts,got}] · adj[{id,name,min,max,got,auto}] · score · comment · returned · at · returnedAt   (선생님만 씀)
   returned가 false면 선생님이 쓰는 중이라 학생 화면에 보이지 않는다. 예전 꼴(draft 한 칸, essay.text만, 메모에 a 없음)도 그대로 읽는다. */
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

  /* 대학별 틀. 형식(시간·문항·분량·감점)은 대학이 밝힌 것을 따르고,
     한양대 채점 항목은 대학 공식 배점이 아니라 출제 구조에 맞춘 연습용 항목이다. */
  E.FORMS = [
    { id: "basic", name: "기본", short: "문항·분량을 직접 정해요", time: 0,
      questions: [{ prompt: "", min: 600, max: 800, pts: 100 }], rubric: E.DEFAULT_RUBRIC, adjust: [] },
    { id: "hanyang", name: "한양대 인문", short: "90분 · 1문항 · 1,200자 안팎 · 제시문 3개쯤", time: 90,
      guide: "한 문항 안에서 세 가지를 차례로 답해요. ① 제시문을 종합해 개념을 세우고 ② 그 기준으로 사례(인물·상황)를 분석·평가한 뒤 ③ 사회적 함의나 해결 방안까지 써요.",
      rule: "실제 시험: A3 답안지 한 장, 검은 펜만, 이름 등 신원을 드러내면 0점.",
      questions: [{ prompt: "", min: 1100, max: 1300, target: 1200, pts: 100 }],
      rubric: [{ name: "제시문 종합·개념 정리", pts: 30 }, { name: "사례 분석·평가", pts: 30 }, { name: "사회적 함의·해결 방안", pts: 25 }, { name: "구성·표현", pts: 15 }],
      rubricNote: "연습용 채점 항목이에요(대학 공식 배점 아님).", adjust: [] },
    { id: "cau", name: "중앙대 인문 (일반형)", short: "120분 · 3문항 · 550~570 / 550~570 / 330~350자", time: 120,
      guide: "문항마다 답안을 따로 써요. 정해진 글자 수를 벗어나면 감점이에요(1~25자 −1점, 26자 이상 −2점). 제시문 문장을 그대로 옮겨도 감점돼요.",
      rule: "실제 시험은 원고지 답안이라 칸 수가 이 화면의 글자 수와 조금 다를 수 있어요.",
      questions: [{ prompt: "", min: 550, max: 570, pts: 40 }, { prompt: "", min: 550, max: 570, pts: 40 }, { prompt: "", min: 330, max: 350, pts: 20 }],
      rubric: [{ name: "1번 문항", pts: 40 }, { name: "2번 문항", pts: 40 }, { name: "3번 문항", pts: 20 }],
      adjust: [{ id: "len", name: "분량", auto: true }, { id: "spell", name: "맞춤법·원고지", min: -3, max: 0 }, { id: "copy", name: "제시문 그대로 옮김", min: -5, max: 0 }, { id: "logic", name: "논리 더하기·빼기", min: -5, max: 5 }] }
  ];
  E.formOf = function (a) { var id = (a && a.form) || "basic"; for (var i = 0; i < E.FORMS.length; i++) if (E.FORMS[i].id === id) return E.FORMS[i]; return E.FORMS[0]; };
  // 문항 목록 (예전 한 칸짜리 과제도 문항 하나로 읽는다)
  E.qs = function (a) {
    if (a.questions && a.questions.length) return a.questions;
    return [{ prompt: a.prompt || "", min: a.minChars || 0, max: a.maxChars || 0, target: a.target || 0, pts: 0 }];
  };
  E.multi = function (a) { return E.qs(a).length > 1; };
  // 답안 목록
  E.answers = function (x) { if (!x) return []; return x.answers && x.answers.length ? x.answers : [{ text: x.text || "", chars: x.chars || 0 }]; };

  function kindLabel(id) { for (var i = 0; i < E.KINDS.length; i++) if (E.KINDS[i].id === id) return E.KINDS[i].label; return "메모"; }
  E.rubricOf = function (a) { return a.rubric && a.rubric.length ? a.rubric : E.formOf(a).rubric; };
  E.returned = function (s) { return !!(s && s.feedback && s.feedback.returned !== false); };
  // 글자 수: 띄어쓰기 포함, 줄바꿈은 세지 않음
  E.count = function (t) { return String(t || "").replace(/\r?\n/g, "").length; };
  function n0(x) { return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  E.rangeText = function (q) {
    var min = q.min != null ? q.min : q.minChars, max = q.max != null ? q.max : q.maxChars;
    if (q.target) return n0(q.target) + "자 안팎";
    if (min && max) return n0(min) + "~" + n0(max) + "자";
    if (max) return n0(max) + "자 이내";
    if (min) return n0(min) + "자 이상";
    return "";
  };
  // 정해진 글자 수를 벗어난 정도 (중앙대: 1~25자 −1, 26자 이상 −2)
  E.lenOff = function (q, n) { if (q.max && n > q.max) return n - q.max; if (q.min && n < q.min) return -(q.min - n); return 0; };
  E.lenPenalty = function (q, n) { var d = Math.abs(E.lenOff(q, n)); return d === 0 ? 0 : d <= 25 ? -1 : -2; };
  function qLabel(a, i) { return E.multi(a) ? (i + 1) + "번 문항" : "답안"; }
  function key(ai, si) { return (ai || 0) + "-" + si; }
  function mkey(m) { return key(m.a, m.s); }

  /* 문장 나누기: 마침표·물음표·느낌표 뒤 띄어쓰기, 또는 줄바꿈에서 끊는다.
     같은 글이면 언제나 같은 번호가 나오므로 메모는 (답안 번호, 문장 번호)로 붙인다. */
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

  function numbered(marks) {
    return (marks || []).map(function (m, i) { var o = JSON.parse(JSON.stringify(m)); o.a = o.a || 0; o.idx = i; return o; })
      .sort(function (x, y) { return x.a - y.a || x.s - y.s || x.idx - y.idx; })
      .map(function (m, i) { m.no = i + 1; return m; });
  }
  /* 빨간펜이 그어진 답안 한 칸. opt.ai 답안 번호, opt.pick이면 문장을 눌러 고를 수 있다, opt.sel 고른 문장 key */
  E.paperHtml = function (text, marks, opt) {
    opt = opt || {};
    var ai = opt.ai || 0, by = {};
    numbered(marks).forEach(function (m) { if (m.a === ai) (by[m.s] = by[m.s] || []).push(m); });
    var h = '<div class="es-paper' + (opt.pick ? " pick" : "") + '"><p>';
    E.split(text).forEach(function (x) {
      if (x.br) { h += '</p><p>'; return; }
      if (x.gap != null) { h += esc(x.gap); return; }
      var ms = by[x.s] || [], cls = "es-s", k = key(ai, x.s);
      if (ms.length) cls += " es-m es-k-" + ms[0].kind;
      if (opt.sel === k) cls += " on";
      h += '<span class="' + cls + '" data-s="' + k + '"' + (opt.pick ? ' role="button" tabindex="0"' : '') + '>' + esc(x.text) + '</span>' +
        ms.map(function (m) { return '<sup class="es-n es-k-' + m.kind + '" data-n="' + m.no + '">' + m.no + '</sup>'; }).join("");
    });
    return h + '</p></div>';
  };
  E.notesHtml = function (marks, opt) {
    opt = opt || {};
    var list = numbered(marks);
    if (!list.length) return opt.empty ? '<p class="small muted es-empty">' + opt.empty + '</p>' : "";
    return '<ol class="es-notes">' + list.map(function (m) {
      return '<li class="es-note es-k-' + m.kind + '" data-s="' + mkey(m) + '" data-i="' + m.idx + '"><span class="es-no">' + m.no + '</span><div>' +
        '<span class="es-kind">' + esc(kindLabel(m.kind)) + (opt.multi ? ' · ' + (m.a + 1) + '번' : '') + '</span>' +
        '<q>' + esc(m.q) + '</q>' +
        (m.note ? '<p>' + esc(m.note) + '</p>' : '') +
        (m.fix ? '<p class="es-fix"><b>이렇게 고쳐 보기</b> ' + esc(m.fix) + '</p>' : '') +
        (opt.edit ? '<p class="es-noteact"><button class="btn small ghost" data-edit="' + m.idx + '">고치기</button></p>' : '') +
        '</div></li>';
    }).join("") + '</ol>';
  };
  // 문항별 답안 여러 칸을 빨간펜과 함께
  function papersHtml(a, answers, marks, opt) {
    opt = opt || {};
    var qs = E.qs(a);
    return answers.map(function (x, i) {
      var q = qs[i] || {}, off = E.lenOff(q, x.chars);
      return (E.multi(a) ? '<div class="es-qhead"><b>' + (i + 1) + '번</b><span class="small muted">' + x.chars + '자 / ' + E.rangeText(q) +
        (off ? ' · <span class="' + (off > 0 ? "late" : "soon") + '">' + Math.abs(off) + '자 ' + (off > 0 ? "넘음" : "모자람") + '</span>' : '') + '</span></div>' : '') +
        E.paperHtml(x.text, marks, { ai: i, pick: opt.pick, sel: opt.sel });
    }).join("");
  }

  /* 논제·제시문 */
  E.formBadge = function (a) { var f = E.formOf(a); return f.id === "basic" ? "" : '<span class="es-form">' + esc(f.name) + ' 유형</span>'; };
  E.promptHtml = function (a) {
    var f = E.formOf(a), qs = E.qs(a), h = "";
    if (f.id !== "basic") h += '<section class="es-fguide">' + E.formBadge(a) + '<p class="small">' + esc(f.guide) + '</p>' + (f.rule ? '<p class="small muted">' + esc(f.rule) + '</p>' : '') + '</section>';
    if (E.multi(a)) {
      h += '<section class="es-prompt"><span class="es-eye">논제</span><ol class="es-qlist">' + qs.map(function (q, i) {
        return '<li><p>' + esc(q.prompt) + '</p><span class="es-cond">' + E.rangeText(q) + (q.pts ? ' · ' + q.pts + '점' : '') + '</span></li>';
      }).join("") + '</ol></section>';
    } else if (qs[0].prompt) {
      h += '<section class="es-prompt"><span class="es-eye">논제</span><p>' + esc(qs[0].prompt) + '</p>' +
        (E.rangeText(qs[0]) ? '<span class="es-cond">분량 ' + E.rangeText(qs[0]) + (qs[0].target && qs[0].min ? ' (' + n0(qs[0].min) + '~' + n0(qs[0].max) + '자)' : '') + ' · 띄어쓰기 포함</span>' : '') + '</section>';
    }
    var ps = a.passages || [];
    ps.forEach(function (p, i) {
      h += '<details class="es-pass"' + (i < 3 || ps.length <= 4 ? " open" : "") + '><summary><b>' + esc(p.label || "제시문") + '</b></summary><div class="es-ptext">' +
        String(p.text || "").split(/\n+/).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join("") + '</div></details>';
    });
    return h;
  };

  /* ---------------- 학생 화면 ---------------- */
  var timers = [];
  function clearTimers() { timers.forEach(function (t) { clearTimeout(t); clearInterval(t); }); timers = []; }
  function localKey(a, s) { return "khs-essay-" + a.id + "-" + (s.uid || "me"); }
  function readLocal(a, s) { try { var o = JSON.parse(localStorage.getItem(localKey(a, s)) || "null"); if (o && !o.texts && o.text != null) o.texts = [o.text]; return o; } catch (e) { return null; } }
  function writeLocal(a, s, texts) { try { localStorage.setItem(localKey(a, s), JSON.stringify({ texts: texts, at: new Date().toISOString() })); } catch (e) { /* 무시 */ } }
  function dropLocal(a, s) { try { localStorage.removeItem(localKey(a, s)); localStorage.removeItem(localKey(a, s) + "-t"); } catch (e) { /* 무시 */ } }
  function hm(iso) { var d = new Date(iso); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  E.timeOf = function (a) { return a.timeMin != null && a.timeMin !== "" ? +a.timeMin : E.formOf(a).time; };

  function meterHtml(q, id) {
    var max = q.max || 0, min = q.min || 0, top = max ? max * 1.1 : 0;
    return '<div class="es-meter" id="' + id + '">' +
      (top && min ? '<b class="es-tick" style="left:' + Math.round(min / top * 100) + '%"></b>' : '') +
      (top ? '<b class="es-tick" style="left:' + Math.round(max / top * 100) + '%"></b>' : '') + '<i></i></div>';
  }
  function updMeter(q, n, cntEl, meterEl) {
    var max = q.max || 0, min = q.min || 0, st = "", top = max ? max * 1.1 : (min || 800) * 1.2;
    if (max && n > max) st = "over"; else if (min && n < min) st = "under"; else if (n) st = "ok";
    cntEl.innerHTML = '<b>' + n0(n) + '</b>자' + (E.rangeText(q) ? ' <span class="muted">/ ' + E.rangeText(q) + '</span>' : '') +
      (st === "over" ? ' <span class="late">' + (n - max) + '자 넘음</span>' : st === "under" ? ' <span class="soon">' + (min - n) + '자 더</span>' : st === "ok" && max ? ' <span class="okc">알맞아요</span>' : "");
    if (meterEl) {
      meterEl.querySelector("i").style.width = Math.min(100, n / top * 100) + "%";
      meterEl.className = "es-meter " + st;
    }
  }
  function draftsOf(a, s) {
    var qs = E.qs(a), d = s.drafts || (s.draft != null ? [s.draft] : []), loc = readLocal(a, s);
    if (loc && loc.texts && (!s.draftAt || loc.at > s.draftAt)) d = loc.texts;
    return qs.map(function (q, i) { return d[i] || ""; });
  }
  function timerHtml(a) {
    var m = E.timeOf(a);
    if (!m) return "";
    return '<div class="es-timer" id="es-timer"><span id="es-tleft">실전처럼 ' + m + '분 안에 써 보세요</span> <button class="btn small" id="es-tgo">시간 재기</button></div>';
  }

  E.studentHtml = function (a, s) {
    var left = '<div class="es-left">' + E.promptHtml(a) + '</div>', qs = E.qs(a);
    if (!s.done) {
      var texts = draftsOf(a, s);
      return '<div class="es-grid">' + left + '<div class="es-right">' + timerHtml(a) +
        qs.map(function (q, i) {
          return '<div class="es-qbox"><div class="es-head"><span class="es-eye">' + qLabel(a, i) + (q.pts && E.multi(a) ? ' · ' + q.pts + '점' : '') + '</span><span class="es-cnt" id="es-cnt' + i + '"></span></div>' + meterHtml(q, "es-meter" + i) +
            '<textarea id="es-text' + i + '" data-qi="' + i + '" class="es-area' + (E.multi(a) && q.max && q.max < 600 ? " short" : "") + '" spellcheck="false" placeholder="' + (E.multi(a) ? (i + 1) + "번 답안을 쓰세요." : "여기에 답안을 쓰세요. 문단은 줄을 바꿔 나누세요.") + '">' + esc(texts[i]) + '</textarea></div>';
        }).join("") +
        '<p class="small muted" id="es-saved">' + (s.draftAt ? "임시 저장 " + U.fmtDate(s.draftAt, true) : "쓰는 동안 이 기기에 자동으로 저장돼요.") + '</p>' +
        '</div></div>' +
        '<div class="stickybar"><button class="btn" id="es-draft">임시 저장</button><button class="btn primary" id="es-send">제출하기</button></div>';
    }
    var ans = E.answers(s.essay), chars = s.essay ? s.essay.chars : 0;
    if (!E.returned(s)) {
      return '<div class="result es-wait"><b>제출했어요</b> · ' + U.fmtDate(s.doneAt, true) + ' · ' + n0(chars) + '자<p class="small muted" style="margin-top:4px">선생님이 첨삭을 마치면 빨간펜과 점수가 여기에 보여요.</p></div>' +
        '<div class="es-grid">' + left + '<div class="es-right"><div class="es-head"><span class="es-eye">제출한 답안</span></div>' + papersHtml(a, ans, []) + '</div></div>';
    }
    var f = s.feedback, h = scoreHtml(a, f);
    if (f.comment) h += '<section class="es-comment"><span class="es-eye">선생님 총평</span><p>' + esc(f.comment) + '</p></section>';
    h += '<div class="es-review"><div><div class="es-head"><span class="es-eye">빨간펜</span><span class="small muted">' + n0(chars) + '자 · ' + U.fmtDate(s.doneAt, true) + ' 제출</span></div>' + papersHtml(a, ans, f.marks) + '</div>' +
      '<div class="es-side">' + E.notesHtml(f.marks, { empty: "문장 메모가 없는 첨삭이에요.", multi: E.multi(a) }) + '</div></div>';
    h += '<details class="es-pass es-again"><summary><b>논제·제시문 다시 보기</b></summary><div class="es-ptext">' + E.promptHtml(a) + '</div></details>';
    h += rewriteHtml(a, s);
    return h;
  };
  function sgn(x) { return x > 0 ? "+" + x : x < 0 ? "−" + Math.abs(x) : "0"; }
  function scoreHtml(a, f) {
    var rub = f.rubric && f.rubric.length ? f.rubric : null, tot = rub ? rub.reduce(function (x, r) { return x + (+r.pts || 0); }, 0) : 100;
    var adj = (f.adj || []).filter(function (x) { return +x.got; });
    return '<section class="es-score"><div class="es-total"><b>' + esc(f.score === "" || f.score == null ? "–" : f.score) + '</b><span>/ ' + tot + '점</span></div>' +
      '<div class="es-rub">' + (rub ? rub.map(function (r) {
        var p = r.pts ? Math.round((+r.got || 0) / r.pts * 100) : 0;
        return '<div class="es-rrow"><span>' + esc(r.name) + '</span><div class="bar"><i style="width:' + p + '%"></i></div><b>' + (r.got === "" || r.got == null ? "–" : esc(r.got)) + '<small>/' + r.pts + '</small></b></div>';
      }).join("") : '') + adj.map(function (x) {
        return '<div class="es-rrow es-adj"><span>' + esc(x.name) + '</span><span class="small muted">' + esc(x.why || "") + '</span><b class="' + (+x.got < 0 ? "late" : "") + '">' + sgn(+x.got) + '</b></div>';
      }).join("") + '</div></section>';
  }
  function rewriteHtml(a, s) {
    if (s.rewrite) return '<section class="es-rw"><div class="es-head"><span class="es-eye">고쳐 쓴 답안</span><span class="small muted">' + n0(s.rewrite.chars) + '자 · ' + U.fmtDate(s.rewrite.at, true) + '</span></div>' + papersHtml(a, E.answers(s.rewrite), []) +
      '<p class="small muted" style="margin-top:8px">선생님이 고쳐 쓴 답안도 볼 수 있어요.</p></section>';
    return '<section class="es-rw" id="es-rw"><div class="es-head"><span class="es-eye">고쳐 쓰기</span></div><p class="small muted">빨간펜을 보고 한 번 더 써 보면 같은 실수가 줄어요. 고쳐 쓴 답안은 선생님께 보내져요.</p>' +
      '<p style="margin-top:10px"><button class="btn" id="es-rwopen">고쳐 쓰기 시작</button></p></section>';
  }
  function pack(a, areas) {
    var answers = areas.map(function (t) { return { text: t.value, chars: E.count(t.value) }; });
    return { answers: answers, text: answers.map(function (x) { return x.text; }).join("\n\n"), chars: answers.reduce(function (x, y) { return x + y.chars; }, 0), at: new Date().toISOString() };
  }
  function bindTimer(a, s) {
    var go = $("#es-tgo"), left = $("#es-tleft"), k = localKey(a, s) + "-t", m = E.timeOf(a);
    if (!go) return;
    var iv = null;
    function tick() {
      var st = null; try { st = localStorage.getItem(k); } catch (e) { /* 무시 */ }
      if (!st) { left.textContent = "실전처럼 " + m + "분 안에 써 보세요"; go.textContent = "시간 재기"; $("#es-timer").className = "es-timer"; return; }
      var rest = Math.round((new Date(st).getTime() + m * 60000 - Date.now()) / 1000);
      go.textContent = "멈추기";
      if (rest <= 0) { left.innerHTML = '<b>시간이 끝났어요</b> · 그래도 마저 쓰고 제출할 수 있어요'; $("#es-timer").className = "es-timer end"; return; }
      left.innerHTML = '남은 시간 <b>' + Math.floor(rest / 60) + ':' + ("0" + rest % 60).slice(-2) + '</b>';
      $("#es-timer").className = "es-timer run" + (rest <= 600 ? " soon" : "");
    }
    go.onclick = function () {
      try { if (localStorage.getItem(k)) localStorage.removeItem(k); else localStorage.setItem(k, new Date().toISOString()); } catch (e) { /* 무시 */ }
      tick();
    };
    tick(); iv = setInterval(function () { if (document.body.contains(go)) tick(); }, 1000); timers.push(iv);
  }

  E.bindStudent = function (a, s, o) {
    clearTimers();
    var qs = E.qs(a), areas = $$("textarea.es-area[data-qi]");
    if (areas.length) {
      var saved = $("#es-saved"), dirty = false, sent = false, lt = null;
      var upd = function (i) { updMeter(qs[i], E.count(areas[i].value), $("#es-cnt" + i), $("#es-meter" + i)); };
      var vals = function () { return areas.map(function (t) { return t.value; }); };
      areas.forEach(function (t, i) {
        upd(i);
        t.oninput = function () {
          upd(i); dirty = true;
          clearTimeout(lt); lt = setTimeout(function () { writeLocal(a, s, vals()); saved.textContent = "이 기기에 저장 " + hm(new Date().toISOString()); }, 500);
          timers.push(lt);
        };
      });
      var saveServer = function (quiet) {
        s.drafts = vals(); delete s.draft; s.draftAt = new Date().toISOString(); dirty = false;
        return o.save(s).then(function () { saved.textContent = "임시 저장 " + hm(s.draftAt); if (!quiet) U.toast("임시 저장했어요"); }, function (e) { if (!quiet) U.toast("저장 실패: " + e.message); });
      };
      timers.push(setInterval(function () { if (dirty && document.body.contains(areas[0])) saveServer(true); }, 45000));
      $("#es-draft").onclick = function () { saveServer(false); };
      bindTimer(a, s);
      var send = $("#es-send");
      send.onclick = function () {
        var emptyQ = -1, shortQ = -1, over = [];
        areas.forEach(function (t, i) {
          var n = E.count(t.value), q = qs[i];
          if (!t.value.trim() && emptyQ < 0) emptyQ = i;
          else if (q.min && n < q.min && !q.target && shortQ < 0) shortQ = i;
          if (E.lenOff(q, n)) over.push(i);
        });
        if (emptyQ >= 0) return U.toast((E.multi(a) ? (emptyQ + 1) + "번 " : "") + "답안을 써 주세요");
        if (shortQ >= 0 && !E.multi(a)) return U.toast(qs[shortQ].min + "자 이상 써야 제출할 수 있어요 (지금 " + E.count(areas[shortQ].value) + "자)");
        if (!sent) {
          sent = true;
          send.textContent = (over.length ? (E.multi(a) ? over.map(function (i) { return (i + 1) + "번"; }).join("·") + " 분량이 벗어났어요. 그래도 " : "분량이 벗어났어요. 그래도 ") : "") + "제출할까요? 한 번 더 누르세요";
          setTimeout(function () { sent = false; if (document.body.contains(send)) send.textContent = "제출하기"; }, 4000); return;
        }
        send.disabled = true;
        s.essay = pack(a, areas); s.done = true; s.doneAt = s.essay.at; delete s.draft; delete s.drafts; delete s.draftAt;
        o.save(s).then(function () { dropLocal(a, s); U.toast("제출했어요"); o.rerender(); window.scrollTo(0, 0); }, function (e) { send.disabled = false; U.toast("저장 실패: " + e.message); });
      };
    }
    bindLinks();
    var ro = $("#es-rwopen");
    if (ro) ro.onclick = function () {
      var box = $("#es-rw"), orig = E.answers(s.essay);
      box.innerHTML = '<div class="es-head"><span class="es-eye">고쳐 쓰기</span></div>' + qs.map(function (q, i) {
        return '<div class="es-qbox"><div class="es-head"><span class="es-eye">' + qLabel(a, i) + '</span><span class="es-cnt" id="es-rcnt' + i + '"></span></div>' + meterHtml(q, "es-rmeter" + i) +
          '<textarea class="es-area es-rarea' + (E.multi(a) && q.max && q.max < 600 ? " short" : "") + '" data-r="' + i + '" spellcheck="false">' + esc(orig[i] ? orig[i].text : "") + '</textarea></div>';
      }).join("") +
        '<p style="margin-top:10px;display:flex;gap:8px"><button class="btn primary" id="es-rwsend">고쳐 쓴 답안 보내기</button><button class="btn ghost" id="es-rwcancel">닫기</button></p>';
      var ras = $$(".es-rarea", box);
      ras.forEach(function (t, i) { var u = function () { updMeter(qs[i], E.count(t.value), $("#es-rcnt" + i), $("#es-rmeter" + i)); }; t.oninput = u; u(); });
      ras[0].focus();
      $("#es-rwcancel").onclick = function () { o.rerender(); };
      $("#es-rwsend").onclick = function () {
        var same = ras.every(function (t, i) { return t.value.trim() === (orig[i] ? orig[i].text : "").trim(); });
        if (same) return U.toast("고친 곳이 없어요");
        s.rewrite = pack(a, ras);
        o.save(s).then(function () { U.toast("고쳐 쓴 답안을 보냈어요"); o.rerender(); });
      };
    };
  };
  // 답안의 번호 ↔ 메모를 서로 짚어 준다
  function bindLinks(root) {
    root = root || document;
    function flash(k) {
      $$(".es-s.on, .es-note.on", root).forEach(function (x) { x.classList.remove("on"); });
      $$('.es-s[data-s="' + k + '"], .es-note[data-s="' + k + '"]', root).forEach(function (x) { x.classList.add("on"); });
    }
    $$(".es-paper:not(.pick) .es-m, .es-paper:not(.pick) .es-n", root).forEach(function (el) {
      el.onclick = function () {
        var sp = el.classList.contains("es-n") ? el.previousElementSibling : el; while (sp && !sp.classList.contains("es-s")) sp = sp.previousElementSibling;
        if (!sp) return; var k = sp.getAttribute("data-s"); flash(k);
        var n = $('.es-note[data-s="' + k + '"]', root); if (n && window.innerWidth < 960) n.scrollIntoView({ behavior: "smooth", block: "center" });
      };
    });
    $$(".es-note", root).forEach(function (li) {
      li.onclick = function (ev) { if (ev.target.closest("button")) return; var k = li.getAttribute("data-s"); flash(k); var sp = $('.es-s[data-s="' + k + '"]', root); if (sp) sp.scrollIntoView({ behavior: "smooth", block: "center" }); };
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
  E.charsCell = function (a, s) {
    if (!s || !s.essay) return "–";
    if (!E.multi(a)) return n0(s.essay.chars) + "자";
    var qs = E.qs(a);
    return E.answers(s.essay).map(function (x, i) { return '<span class="' + (E.lenOff(qs[i] || {}, x.chars) ? "late" : "") + '">' + x.chars + '</span>'; }).join(" · ");
  };

  var QUICK = ["논제가 요구한 두 가지 중 하나만 답했어요. 논제를 문장 단위로 나눠 체크하세요.", "제시문의 말을 옮기지 말고 내 말로 바꿔 쓰세요.", "주장은 좋은데 근거가 제시문에서 나오지 않았어요.", "문단 첫 문장만 읽어도 흐름이 보이도록 써 보세요."];

  // 분량 자동 감점 (문항마다 따로 계산해 더한다)
  function autoLen(a, answers) {
    var qs = E.qs(a), got = 0, why = [];
    answers.forEach(function (x, i) { var q = qs[i] || {}, p = E.lenPenalty(q, x.chars), off = E.lenOff(q, x.chars); if (p) { got += p; why.push((E.multi(a) ? (i + 1) + "번 " : "") + Math.abs(off) + "자 " + (off > 0 ? "넘음" : "모자람")); } });
    return { got: got, why: why.join(", ") };
  }

  /* box 안에 첨삭 화면을 그린다. o.name 학생 이름, o.save(s) 저장, o.after() 저장 뒤 할 일 */
  E.openGrade = function (box, a, s, o) {
    var form = E.formOf(a), multi = E.multi(a), answers = E.answers(s.essay);
    var f = s.feedback ? JSON.parse(JSON.stringify(s.feedback)) : { marks: [], rubric: null, score: "", comment: "", returned: false };
    f.marks = f.marks || [];
    if (!f.rubric || !f.rubric.length) f.rubric = E.rubricOf(a).map(function (r) { return { name: r.name, pts: r.pts, got: "" }; });
    if (!f.adj) f.adj = (form.adjust || []).map(function (x) { return { id: x.id, name: x.name, min: x.min, max: x.max, auto: !!x.auto, got: x.auto ? 0 : "" }; });
    var len = autoLen(a, answers);
    f.adj.forEach(function (x) { if (x.auto) { x.got = len.got; x.why = len.why; } });
    var sel = null, editIdx = null;
    var sents = answers.map(function (x) { return E.sentences(x.text); });
    var totPts = f.rubric.reduce(function (x, r) { return x + (+r.pts || 0); }, 0);
    function total() {
      var any = false, t = 0;
      f.rubric.forEach(function (r) { if (r.got !== "" && r.got != null) { any = true; t += +r.got || 0; } });
      if (!any) return "";
      f.adj.forEach(function (x) { t += +x.got || 0; });
      return Math.max(0, Math.min(totPts, Math.round(t * 10) / 10));
    }
    function parseKey(k) { var p = String(k).split("-"); return { a: +p[0], s: +p[1] }; }
    function sentText(k) { var p = parseKey(k), ss = sents[p.a] || []; for (var i = 0; i < ss.length; i++) if (ss[i].s === p.s) return ss[i].text.trim(); return ""; }
    function editorHtml() {
      if (sel == null) return '<div class="es-editor idle"><b>문장을 누르면 빨간펜 메모를 달 수 있어요.</b><p class="small muted">잘 쓴 문장에도 표시해 주면 학생이 무엇을 지켜야 할지 알아요.</p></div>';
      var m = editIdx != null ? f.marks[editIdx] : { kind: "logic", note: "", fix: "" };
      return '<div class="es-editor">' + (multi ? '<span class="small muted">' + (parseKey(sel).a + 1) + '번 문항</span>' : '') + '<q>' + esc(sentText(sel)) + '</q>' +
        '<div class="es-kinds" role="radiogroup" aria-label="메모 종류">' + E.KINDS.map(function (k) { return '<button type="button" class="es-kbtn es-k-' + k.id + '" data-k="' + k.id + '" aria-pressed="' + (m.kind === k.id) + '">' + k.label + '</button>'; }).join("") + '</div>' +
        '<div class="field"><label for="es-note">메모</label><textarea id="es-note" rows="3" placeholder="무엇이 문제인지, 왜 그런지">' + esc(m.note) + '</textarea></div>' +
        '<div class="es-quick">' + QUICK.map(function (q, i) { return '<button type="button" class="chip" data-q="' + i + '">' + esc(q.slice(0, 16)) + '…</button>'; }).join("") + '</div>' +
        '<div class="field"><label for="es-fixin">이렇게 고쳐 보기 <span class="small muted">(선택)</span></label><textarea id="es-fixin" rows="2" placeholder="고쳐 쓴 문장 예시">' + esc(m.fix) + '</textarea></div>' +
        '<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary small" id="es-madd">' + (editIdx != null ? "메모 고치기" : "메모 달기") + '</button>' +
        (editIdx != null ? '<button class="btn danger small" id="es-mdel">지우기</button>' : '') + '<button class="btn ghost small" id="es-mcancel">취소</button></p></div>';
    }
    function draw() {
      var h = '<div class="card es-grade"><div class="es-ghead"><div><span class="tag">논술 첨삭</span>' + E.formBadge(a) + '<h3>' + esc(o.name) + ' · ' + esc(a.title) + '</h3>' +
        '<p class="small muted">' + n0(s.essay ? s.essay.chars : 0) + '자' + (!multi && E.rangeText(E.qs(a)[0]) ? ' (' + E.rangeText(E.qs(a)[0]) + ')' : '') + ' · ' + U.fmtDate(s.doneAt, true) + ' 제출' +
        (E.returned(s) ? ' · <b>' + U.fmtDate(s.feedback.returnedAt || s.feedback.at, true) + ' 돌려줌</b>' : '') + '</p></div>' +
        '<button class="btn small ghost" id="es-close">닫기</button></div>';
      h += '<details class="es-pass"><summary><b>논제 보기</b></summary><div class="es-ptext">' + E.qs(a).map(function (q, i) { return q.prompt ? '<p>' + (multi ? '<b>' + (i + 1) + '번</b> ' : '') + esc(q.prompt) + '</p>' : ''; }).join("") + '</div></details>';
      h += '<div class="es-review"><div>' + papersHtml(a, answers, f.marks, { pick: true, sel: sel }) + '</div><div class="es-side">' + editorHtml() +
        E.notesHtml(f.marks, { edit: true, multi: multi }) + '</div></div>';
      if (s.rewrite) h += '<details class="es-pass" open><summary><b>고쳐 쓴 답안</b> <span class="small muted">' + n0(s.rewrite.chars) + '자 · ' + U.fmtDate(s.rewrite.at, true) + '</span></summary>' + papersHtml(a, E.answers(s.rewrite), []) + '</details>';
      h += '<h4 class="es-h4">항목별 점수' + (form.rubricNote && !a.rubric ? ' <span class="small muted">' + esc(form.rubricNote) + '</span>' : '') + '</h4><div class="es-rin">' + f.rubric.map(function (r, i) {
        return '<label class="es-ritem"><span>' + esc(r.name) + '</span><input type="number" inputmode="decimal" min="0" max="' + r.pts + '" step="0.5" data-r="' + i + '" value="' + esc(r.got) + '"><small>/ ' + r.pts + '</small></label>';
      }).join("") + '</div>';
      if (f.adj.length) h += '<h4 class="es-h4">감점·가점</h4><div class="es-rin">' + f.adj.map(function (x, i) {
        if (x.auto) return '<div class="es-ritem es-auto"><span>' + esc(x.name) + ' <small class="muted">자동</small></span><b class="' + (x.got < 0 ? "late" : "") + '">' + sgn(x.got) + '</b><small>' + esc(x.why || "알맞음") + '</small></div>';
        return '<label class="es-ritem"><span>' + esc(x.name) + '</span><input type="number" inputmode="decimal" min="' + x.min + '" max="' + x.max + '" step="1" data-j="' + i + '" value="' + esc(x.got) + '"><small>' + (x.min < 0 && x.max > 0 ? "−" + Math.abs(x.min) + "~+" + x.max : "최대 −" + Math.abs(x.min)) + '</small></label>';
      }).join("") + '</div>';
      h += '<div class="es-rin"><div class="es-ritem es-rsum"><span>합계</span><b id="es-sum">' + (total() === "" ? "–" : total()) + '</b><small>/ ' + totPts + '</small></div></div>' +
        '<div class="field"><label for="es-com">총평 <span class="small muted">학생이 가장 먼저 읽어요</span></label><textarea id="es-com" rows="4" placeholder="잘한 점 하나, 다음 답안에서 고칠 점 하나">' + esc(f.comment) + '</textarea></div>' +
        '<div class="es-gact"><button class="btn" id="es-gsave">임시 저장</button><button class="btn primary" id="es-gret">' + (E.returned(s) ? "고친 첨삭 다시 보내기" : "학생에게 돌려주기") + '</button>' +
        '<span class="small muted">' + (E.returned(s) ? "학생 화면에 보이고 있어요" : "돌려주기 전에는 학생에게 보이지 않아요") + '</span></div></div>';
      box.innerHTML = h;
      bind();
    }
    function readInputs() {
      $$("[data-r]", box).forEach(function (inp) { var i = +inp.getAttribute("data-r"); f.rubric[i].got = inp.value === "" ? "" : Math.max(0, Math.min(f.rubric[i].pts, +inp.value)); });
      $$("[data-j]", box).forEach(function (inp) { var x = f.adj[+inp.getAttribute("data-j")]; x.got = inp.value === "" ? "" : Math.max(x.min, Math.min(x.max, +inp.value)); });
      var c = $("#es-com", box); if (c) f.comment = c.value;
      f.score = total();
    }
    function bind() {
      $("#es-close", box).onclick = function () { box.innerHTML = ""; };
      $$(".es-paper.pick .es-s", box).forEach(function (sp) {
        var pick = function () {
          readInputs(); sel = sp.getAttribute("data-s"); editIdx = null;
          for (var i = 0; i < f.marks.length; i++) if (mkey(f.marks[i]) === sel) { editIdx = i; break; }
          draw(); var nt = $("#es-note", box); if (nt) nt.focus();
        };
        sp.onclick = pick; sp.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
      });
      $$(".es-kbtn", box).forEach(function (b) { b.onclick = function () { $$(".es-kbtn", box).forEach(function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); }; });
      $$("[data-q]", box).forEach(function (b) { b.onclick = function () { var nt = $("#es-note", box); nt.value = (nt.value ? nt.value + " " : "") + QUICK[+b.getAttribute("data-q")]; nt.focus(); }; });
      var add = $("#es-madd", box);
      if (add) add.onclick = function () {
        var kb = $('.es-kbtn[aria-pressed="true"]', box), p = parseKey(sel);
        var m = { a: p.a, s: p.s, q: sentText(sel), kind: kb ? kb.getAttribute("data-k") : "logic", note: $("#es-note", box).value.trim(), fix: $("#es-fixin", box).value.trim() };
        if (!m.note && !m.fix && m.kind !== "good") return U.toast("메모를 써 주세요");
        readInputs();
        if (editIdx != null) f.marks[editIdx] = m; else f.marks.push(m);
        sel = null; editIdx = null; draw();
      };
      var del = $("#es-mdel", box); if (del) del.onclick = function () { readInputs(); f.marks.splice(editIdx, 1); sel = null; editIdx = null; draw(); };
      var can = $("#es-mcancel", box); if (can) can.onclick = function () { readInputs(); sel = null; editIdx = null; draw(); };
      $$("[data-edit]", box).forEach(function (b) { b.onclick = function () { readInputs(); editIdx = +b.getAttribute("data-edit"); sel = mkey(f.marks[editIdx]); draw(); }; });
      $$("[data-r], [data-j]", box).forEach(function (inp) { inp.oninput = function () { readInputs(); $("#es-sum", box).textContent = f.score === "" ? "–" : f.score; }; });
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

  /* ---------------- 과제 만들기 칸 (선생님) ---------------- */
  function qRowHtml(q, i, multi) {
    return '<div class="es-qrow" data-qrow="' + i + '"><div class="field"><label for="f-qp' + i + '">' + (multi ? (i + 1) + "번 문항 논제" : "논제") + '</label>' +
      (i === 0 ? '<span class="hint">학생 화면 맨 위에 보여요</span>' : '') +
      '<textarea id="f-qp' + i + '" rows="3" placeholder="예: 제시문 (가)의 관점에서 (나)의 주장을 비판하시오.">' + esc(q.prompt || "") + '</textarea></div>' +
      '<div class="grid3"><div class="field"><label for="f-qmin' + i + '">최소 글자</label><input type="number" min="0" id="f-qmin' + i + '" value="' + (q.min || 0) + '"></div>' +
      '<div class="field"><label for="f-qmax' + i + '">최대 글자</label><input type="number" min="0" id="f-qmax' + i + '" value="' + (q.max || "") + '"></div>' +
      '<div class="field"><label for="f-qpts' + i + '">배점</label><input type="number" min="0" id="f-qpts' + i + '" value="' + (q.pts || "") + '"></div></div></div>';
  }
  E.formHtml = function (a) {
    var form = E.formOf(a), fresh = !a.questions && !a.prompt && !a.minChars && !a.maxChars;
    var qs = fresh ? form.questions : E.qs(a), multi = qs.length > 1;
    return '<div class="field"><label for="f-form">대학별 틀</label><span class="hint">고르면 문항 수·글자 수·채점 항목·시간이 그 대학 형식으로 바뀌어요</span>' +
      '<select id="f-form">' + E.FORMS.map(function (x) { return '<option value="' + x.id + '"' + (x.id === form.id ? " selected" : "") + '>' + x.name + '</option>'; }).join("") + '</select>' +
      '<p class="small muted" id="f-formhint" style="margin-top:4px">' + esc(form.short) + '</p></div>' +
      '<div id="f-qs">' + qs.map(function (q, i) { return qRowHtml(q, i, multi); }).join("") + '</div>' +
      '<p style="display:flex;gap:8px;margin:-4px 0 12px"><button type="button" class="btn small ghost" id="f-qadd">문항 더하기</button><button type="button" class="btn small ghost" id="f-qdel"' + (multi ? "" : " hidden") + '>마지막 문항 빼기</button></p>' +
      '<div class="field"><label for="f-pass">제시문</label><span class="hint">줄 맨 앞에 (가), (나)처럼 표시하면 제시문이 나뉘어요. 교사용 해설은 넣지 마세요.</span><textarea id="f-pass" rows="8" placeholder="(가) 첫 번째 제시문&#10;&#10;(나) 두 번째 제시문">' + esc(E.passagesText(a.passages)) + '</textarea></div>' +
      '<div class="grid2"><div class="field"><label for="f-time">시간 재기(분)</label><span class="hint">0이면 시간 재기 단추가 없어요</span><input type="number" min="0" max="240" id="f-time" value="' + E.timeOf(a) + '"></div></div>' +
      '<div class="field"><label for="f-rub">채점 항목</label><span class="hint">한 줄에 하나: 항목 이름 배점' + (form.adjust.length ? ' · 감점 항목은 틀에 들어 있어요' : '') + '</span><textarea id="f-rub" rows="4">' + esc(E.rubricText(E.rubricOf(a))) + '</textarea></div>';
  };
  function curQs(root) {
    return $$(".es-qrow", root).map(function (r, i) {
      return { prompt: $("#f-qp" + i, root).value, min: +$("#f-qmin" + i, root).value || 0, max: +$("#f-qmax" + i, root).value || 0, pts: +$("#f-qpts" + i, root).value || 0 };
    });
  }
  function drawQs(root, qs) {
    $("#f-qs", root).innerHTML = qs.map(function (q, i) { return qRowHtml(q, i, qs.length > 1); }).join("");
    $("#f-qdel", root).hidden = qs.length < 2;
  }
  E.bindForm = function (root) {
    root = root || document;
    var sel = $("#f-form", root);
    if (!sel) return;
    sel.onchange = function () {
      var form = E.formOf({ form: sel.value }), old = curQs(root);
      drawQs(root, form.questions.map(function (q, i) { var x = JSON.parse(JSON.stringify(q)); x.prompt = old[i] ? old[i].prompt : ""; return x; }));
      $("#f-rub", root).value = E.rubricText(form.rubric);
      $("#f-time", root).value = form.time;
      $("#f-formhint", root).textContent = form.short + (form.guide ? " · " + form.guide : "");
    };
    $("#f-qadd", root).onclick = function () { var qs = curQs(root); if (qs.length >= 6) return U.toast("문항은 6개까지예요"); qs.push({ prompt: "", min: 0, max: 0, pts: 0 }); drawQs(root, qs); };
    $("#f-qdel", root).onclick = function () { var qs = curQs(root); if (qs.length > 1) qs.pop(); drawQs(root, qs); };
  };
  // 저장할 값. 잘못된 칸이 있으면 안내 문장을 돌려준다
  E.readForm = function (root) {
    root = root || document;
    var form = E.formOf({ form: $("#f-form", root).value }), qs = curQs(root), bad = "";
    qs.forEach(function (q, i) { q.prompt = q.prompt.trim(); if (q.max && q.min > q.max && !bad) bad = (qs.length > 1 ? (i + 1) + "번 문항: " : "") + "최소 글자 수가 최대보다 커요"; });
    if (bad) return bad;
    var rubric = E.parseRubric($("#f-rub", root).value);
    if (!rubric.length) return "채점 항목을 '항목 이름 배점' 꼴로 써 주세요";
    var out = { form: form.id, timeMin: Math.max(0, +$("#f-time", root).value || 0), passages: E.parsePassages($("#f-pass", root).value), rubric: rubric };
    if (qs.length > 1) { out.questions = qs; out.prompt = ""; out.minChars = 0; out.maxChars = 0; out.target = 0; }
    else {
      out.questions = null; out.prompt = qs[0].prompt; out.minChars = qs[0].min; out.maxChars = qs[0].max;
      var ft = form.questions.length === 1 && form.questions[0].target; // 한양대처럼 '1,200자 안팎'인 틀
      out.target = ft && qs[0].min <= ft && ft <= (qs[0].max || ft) ? ft : 0;
    }
    return out;
  };

  /* 제시문 글 → [{label,text}]  "(가)"처럼 줄 맨 앞에 표시하면 나뉜다 */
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
