/* AI 도우미 · 선생님 화면 (ES5). teacher.js의 「더보기」에 붙는다.
   c = { frame, classes, messages, threads, stu, clsName, openTalk(uid), current() } */
(function () {
  "use strict";
  var KHS = window.KHS, H = KHS.helper, B = KHS.brain, U = KHS.u, T = KHS.helperTeacher = {};
  var esc = U.esc, $ = U.$, cfg = null, inq = [], ready = false;
  function blank() { return { on: false, classIds: [], kinds: {}, know: null, ai: { on: false, url: "" } }; }
  function fresh() { return Promise.all([H.load(), H.listInquiries()]).then(function (r) { cfg = r[0] || blank(); inq = r[1].sort(function (a, b) { return a.at < b.at ? 1 : -1; }); ready = true; }); }
  T.reset = function () { ready = false; };
  T.render = function (c) {
    if (!ready) { c.frame('<p class="small muted">불러오는 중…</p>'); return fresh().then(function () { if (c.current()) T.render(c); }); }
    var topics = B.KINDS.map(function (k) { return k.t; }), open = {}; c.threads.forEach(function (t) { open[t.uid] = !!t.open; });
    var req = c.messages.filter(function (m) { return m.from === "student" && m.kind === "request" && (m.via === "helper" || topics.indexOf(m.topic) >= 0); }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    var wait = req.filter(function (m) { return open[m.uid]; }), old = req.filter(function (m) { return !open[m.uid]; }), iq = inq.filter(function (v) { return !v.done; });
    function row(m) { var s = c.stu(m.uid); return '<div class="card hp-req"><div class="small muted">' + esc(s.classIds.map(c.clsName).join(", ")) + ' · ' + U.fmtDate(m.at, true) + '</div><b>' + esc(s.name) + ' · ' + esc(m.topic) + (m.slots ? ' <span class="small muted">편한 시간 ' + esc(m.slots) + '</span>' : '') + '</b><p>' + esc(m.text) + '</p><div class="hp-row"><button class="btn small primary" data-hp-talk="' + esc(m.uid) + '">답장하기</button></div></div>'; }
    var h = '<h2 class="sec-title" style="margin-top:4px">들어온 신청 ' + wait.length + '건</h2>' + (wait.length ? '<div class="list">' + wait.map(row).join("") + '</div>' : '<div class="empty">기다리는 신청이 없어요. 학생이 도우미에서 신청하면 여기와 「상담」에 함께 보여요.</div>');
    if (iq.length) h += '<h2 class="sec-title">홈페이지 수강 문의 ' + iq.length + '건</h2><div class="list">' + iq.map(function (v) { return '<div class="card hp-req"><div class="small muted">' + U.fmtDate(v.at, true) + '</div><b>' + esc(v.name || "이름 안 씀") + ' · ' + esc(v.contact) + '</b><p>' + esc(v.text) + '</p><div class="hp-row"><button class="btn small" data-hp-iq="' + esc(v.id) + '">답했어요</button></div></div>'; }).join("") + '</div>';
    if (old.length) h += '<details class="wnmore" style="margin:14px 0"><summary class="btn small">끝낸 신청 ' + old.length + '건</summary><div class="list" style="margin-top:12px">' + old.slice(0, 50).map(row).join("") + '</div></details>';
    h += '<h2 class="sec-title">도우미 켜기</h2><div class="card hp-set"><b>도우미가 보일 반</b><div class="checks" style="margin-top:8px">' + c.classes.map(function (k) { return '<label><input type="checkbox" class="hp-cls" value="' + esc(k.id) + '"' + (cfg.on && cfg.classIds.indexOf(k.id) >= 0 ? " checked" : "") + '> ' + esc(k.name) + '</label>'; }).join("") + '</div>' +
      '<b style="display:block;margin-top:16px">받을 신청</b><div class="checks" style="margin-top:8px">' + B.KINDS.map(function (k) { return '<label><input type="checkbox" class="hp-kind" value="' + k.k + '"' + (cfg.kinds[k.k] === false ? "" : " checked") + '> ' + esc(k.t) + '</label>'; }).join("") + '</div>' +
      '<button class="btn primary" id="hp-save" style="margin-top:14px">저장</button></div>';
    var kn = cfg.know;
    h += '<h2 class="sec-title">주간 안내</h2><div class="card"><p>' + (kn ? '<b>' + Object.keys(kn.weeks).map(function (w) { return w + "주차"; }).join(", ") + '</b> 안내가 들어 있어요. <span class="small muted">' + esc(kn.made || "") + '에 만듦</span>' : '아직 안내 파일이 없어요. 없어도 앱에 올라온 과제와 강의로 오늘 할 공부는 알려 줘요.') + '</p><p class="small muted" style="margin-top:6px">교재 쪽수, 이번 주 암기, 현장 강의 시간처럼 매뉴얼에 있는 것을 도우미가 읽는 파일이에요.</p><label class="btn small" style="margin-top:12px;display:inline-flex">안내 파일 바꾸기<input type="file" id="hp-file" accept=".json,application/json" hidden></label></div>';
    var ai = cfg.ai || {};
    h += '<h2 class="sec-title">AI 연결</h2><div class="card"><p>' + (ai.on && ai.url ? '<span class="pill done">연결됨</span> 정해 둔 답에 없는 질문만 AI가 답해요.' : '<span class="pill none">연결 안 함</span> 지금은 정해 둔 답만 해요. 모르는 질문은 지어내지 않고 선생님께 전할지 물어봐요.') + '</p></div>';
    c.frame(h);
    U.$$("[data-hp-talk]").forEach(function (b) { b.onclick = function () { c.openTalk(b.getAttribute("data-hp-talk")); }; });
    U.$$("[data-hp-iq]").forEach(function (b) { b.onclick = function () { H.closeInquiry(b.getAttribute("data-hp-iq")).then(fresh).then(function () { T.render(c); }); }; });
    $("#hp-save").onclick = function () {
      cfg.classIds = U.$$(".hp-cls").filter(function (i) { return i.checked; }).map(function (i) { return i.value; }); cfg.on = cfg.classIds.length > 0;
      U.$$(".hp-kind").forEach(function (i) { cfg.kinds[i.value] = i.checked; }); store("저장했어요");
    };
    $("#hp-file").onchange = function () {
      var f = this.files[0]; if (!f) return; var r = new FileReader();
      r.onload = function () { var k; try { k = JSON.parse(r.result); } catch (e) { k = null; } if (!k || !k.weeks || !k.classes) return U.toast("주간 안내 파일이 아니에요"); cfg.know = k; if (!cfg.classIds.length && !c.classes.some(function (x) { return x.helper; })) { U.toast("안내를 읽었어요. 반을 고르고 저장하면 함께 저장돼요"); return T.render(c); } store("안내를 바꿨어요"); }; r.readAsText(f);
    };
    function store(t) { H.save(cfg, c.classes).then(function () { U.toast(t); T.render(c); }, function (e) { U.toast("저장 실패: " + e.message); }); }
  };
})();
