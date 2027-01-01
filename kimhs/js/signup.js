/* 가입 정보: 처음 가입할 때 적는 칸, 동의 안내, 선생님 화면의 「학생 정보」
   - 이름과 부모님 번호는 users 문서(원래 있던 칸), 나머지는 views/info_join_학생 문서에 둔다. 그 문서는 본인과 선생님만 읽는다(보안 규칙은 그대로).
   - START 전에는 예전 가입 화면 그대로이고, 첫 화면에 「처리방침이 바뀌어요」만 알린다. START부터 새 가입 화면이 저절로 켜진다. */
(function () {
  var KHS = window.KHS, U = KHS.u, esc = U.esc, SU = KHS.signup = {};
  SU.START = "2027-01-08";  // 새 처리방침 시행일. privacy.html의 시행일과 같아야 한다
  SU.MUST = "";             // 이미 가입한 학생도 적어야만 앱을 쓰게 하려면 그 날짜("2027-01-15"). 비워 두면 막지 않는다
  function reached(day) { return !!day && Date.now() >= new Date(day + "T00:00:00+09:00").getTime(); }
  function md(day) { var p = day.split("-"); return +p[1] + "월 " + +p[2] + "일"; }
  SU.on = function () { return reached(SU.START); };
  SU.needs = function (info) { return SU.on() && !(info && info.agreedAt); };
  SU.must = function (info) { return SU.needs(info) && reached(SU.MUST); };

  /* ---------- 칸 ---------- */
  var GR = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return [String(n), n + "등급"]; }).concat([["0", "안 봤어요"]]);
  SU.SECS = ["기본 정보", "국어와 수학", "국어 공부"];
  SU.F = [
    { k: "name", s: 0, t: "이름", hint: "출석부에 이 이름으로 보여요", ph: "예: 홍길동", ac: "name", max: 40 },
    { k: "school", s: 0, t: "학교", hint: "졸업했으면 학교 이름 뒤에 「졸업」을 붙여요", ph: "예: ○○고등학교", max: 40 },
    { k: "major", s: 0, t: "희망 학과", hint: "아직 못 정했으면 「미정」이라고 써요", ph: "예: 경영학과", max: 60 },
    { k: "phone", s: 0, t: "본인 전화번호", tel: 1, ac: "tel", hint: "수업과 과제 안내, 학습 리포트, 상담 안내, 수업 공지를 이 번호로 보내요" },
    { k: "parentPhone", s: 0, t: "부모님 전화번호", tel: 1, hint: "주간 학습 리포트, 과제 미제출 안내, 상담 안내, 수업 공지를 이 번호로 보내요. 부모님께 미리 말씀드려 주세요" },
    { k: "korGrade", s: 1, t: "국어 등급", sel: GR, half: 1 },
    { k: "mathGrade", s: 1, t: "수학 등급", sel: GR, half: 1 },
    { k: "exam", s: 1, t: "어느 시험 등급인가요?", hint: "가장 최근에 본 모의고사나 수능이요", ph: "예: 2027학년도 수능, 10월 고2 모의고사", max: 60 },
    { k: "history", s: 2, t: "국어를 어떻게 공부해 왔나요?", hint: "선생님이 알 수 있게 최대한 상세하게 써 주세요.", area: 1, max: 1000, ph: "예: 고1 때는 학원에서 문학을 배웠고, 고2부터는 혼자 기출을 풀었어요." },
    { k: "help", s: 2, t: "어떤 부분에 도움이 필요한가요?", hint: "선생님이 알 수 있게 최대한 상세하게 써 주세요.", area: 1, max: 1000, ph: "예: 독서 지문이 길면 시간이 모자라요. 고전시가가 어려워요." }
  ];
  function fld(k) { for (var i = 0; i < SU.F.length; i++) if (SU.F[i].k === k) return SU.F[i]; }
  SU.show = function (k, o) {
    var v = o ? o[k] : "", f = fld(k), list = f && (f.opt || f.sel); if (v == null || v === "") return "";
    if (list) for (var i = 0; i < list.length; i++) if (list[i][0] === String(v)) return list[i][1];
    return String(v);
  };
  SU.tel = function (v) { var d = String(v || "").replace(/\D/g, "").slice(0, 11); if (d.length < 4) return d; if (d.length < 8) return d.slice(0, 3) + "-" + d.slice(3); return d.slice(0, 3) + "-" + d.slice(3, d.length - 4) + "-" + d.slice(-4); };
  function telBad(v) { var d = v.replace(/\D/g, ""); return !/^01[016789]\d{7,8}$/.test(d) || /^(\d)\1+$/.test(d.slice(3)); }
  // 빠졌거나 이상한 칸 → { 칸: 안내 }. 선생님이 고칠 때(loose)는 빈칸을 허락한다
  SU.check = function (v, loose) {
    var e = {};
    if (!/^[가-힣]{2,10}$/.test(v.name) && !/^[A-Za-z][A-Za-z .'-]{2,38}$/.test(v.name)) e.name = "실명을 띄어쓰기 없이 써 주세요";
    if (!/[가-힣A-Za-z]{2}/.test(v.school)) e.school = "학교 이름을 써 주세요";
    if (!/[가-힣A-Za-z]{2}/.test(v.major)) e.major = "희망 학과를 써 주세요. 못 정했으면 「미정」이라고 써요";
    if (telBad(v.phone)) e.phone = "010으로 시작하는 휴대폰 번호를 끝까지 써 주세요";
    if (telBad(v.parentPhone)) e.parentPhone = "010으로 시작하는 휴대폰 번호를 끝까지 써 주세요";
    else if (v.phone === v.parentPhone) e.parentPhone = "본인 번호와 같아요. 부모님 번호를 써 주세요";
    if (v.korGrade === "") e.korGrade = "등급을 골라 주세요";
    if (v.mathGrade === "") e.mathGrade = "등급을 골라 주세요";
    if (v.exam.length < 2 && !(v.korGrade === "0" && v.mathGrade === "0")) e.exam = "시험 이름을 써 주세요";
    if (v.history.replace(/\s/g, "").length < 10) e.history = "선생님이 알 수 있게 최대한 상세하게 써 주세요.";
    if (v.help.replace(/\s/g, "").length < 10) e.help = "선생님이 알 수 있게 최대한 상세하게 써 주세요.";
    if (loose) Object.keys(e).forEach(function (k) { if (k !== "name" && !(fld(k).tel && v[k])) delete e[k]; });
    return e;
  };
  SU.values = function (me, info) {
    var v = {}; SU.F.forEach(function (f) { v[f.k] = info && info[f.k] != null ? String(info[f.k]) : ""; });
    v.name = me && me.name || ""; v.parentPhone = me && me.parentPhone || ""; return v;
  };
  // 저장할 문서. 이름과 부모님 번호는 users에 있으니 여기 겹쳐 적지 않는다
  SU.toDoc = function (v, old, uid, by, agreed) {
    var now = new Date().toISOString(), o = { id: "info_join_" + uid, kind: "info", ref: "join", uid: uid, first: old && old.first || now, last: now, by: by };
    SU.F.forEach(function (f) { if (f.k === "name" || f.k === "parentPhone") return; o[f.k] = f.sel ? (v[f.k] === "" ? null : +v[f.k]) : v[f.k]; });
    if (agreed) { o.agreedAt = now; o.noticeV = SU.START; } else if (old && old.agreedAt) { o.agreedAt = old.agreedAt; o.noticeV = old.noticeV || ""; }
    return o;
  };

  /* ---------- 적는 화면 ---------- */
  function fieldHtml(f, v, p) {
    var id = p + f.k, h, val = v[f.k] || "", d = (f.hint ? id + "-h " : "") + id + "-e", a = ' aria-describedby="' + d + '"';
    var hint = f.hint ? '<span class="hint" id="' + id + '-h">' + f.hint + '</span>' : "";
    if (f.opt) h = '<div class="su-opts" role="radiogroup" aria-labelledby="' + id + '-t"' + a + '>' + f.opt.map(function (o) {
      return '<label><input type="radio" name="' + id + '" value="' + esc(o[0]) + '"' + (val === o[0] ? " checked" : "") + '><span>' + o[1] + '</span></label>'; }).join("") + '</div>';
    else if (f.sel) h = '<select id="' + id + '"' + a + '><option value="">고르기</option>' + f.sel.map(function (o) { return '<option value="' + o[0] + '"' + (val === o[0] ? " selected" : "") + '>' + o[1] + '</option>'; }).join("") + '</select>';
    else if (f.area) h = '<textarea id="' + id + '" rows="4" maxlength="' + f.max + '" placeholder="' + esc(f.ph) + '"' + a + '>' + esc(val) + '</textarea>';
    else h = '<input type="' + (f.tel ? "tel" : "text") + '" id="' + id + '" value="' + esc(val) + '" maxlength="' + (f.tel ? 13 : f.max) + '" placeholder="' + (f.tel ? "010-0000-0000" : esc(f.ph)) + '"' + (f.ac ? ' autocomplete="' + f.ac + '"' : ' autocomplete="off"') + (f.tel ? ' inputmode="numeric"' : "") + a + '>';
    return '<div class="field su-f" data-suf="' + f.k + '">' + (f.opt ? '<span class="su-lb" id="' + id + '-t">' + f.t + '</span>' : '<label for="' + id + '">' + f.t + '</label>') + hint + h + '<span class="su-err" id="' + id + '-e" role="alert"></span></div>';
  }
  SU.formHtml = function (v, p) {
    return SU.SECS.map(function (t, i) {
      var h = "", two = ""; // 반 칸짜리(half) 둘은 나란히
      SU.F.forEach(function (f) { if (f.s !== i) return; if (f.half) { two += fieldHtml(f, v, p); return; } if (two) { h += '<div class="su-two">' + two + '</div>'; two = ""; } h += fieldHtml(f, v, p); });
      return '<div class="su-sec" role="group" aria-labelledby="' + p + 's' + i + '"><h2 id="' + p + 's' + i + '">' + t + '</h2>' + h + (two ? '<div class="su-two">' + two + '</div>' : "") + '</div>';
    }).join("");
  };
  function read(box, p) {
    var v = {}; SU.F.forEach(function (f) {
      var el = f.opt ? box.querySelector('input[name="' + p + f.k + '"]:checked') : box.querySelector("#" + p + f.k);
      v[f.k] = el ? el.value.trim() : ""; if (f.tel) v[f.k] = SU.tel(v[f.k]); if (f.k === "name" && /^[가-힣\s]+$/.test(v.name)) v.name = v.name.replace(/\s/g, "");
    }); return v;
  }
  function mark(box, e) {
    var first = null;
    U.$$("[data-suf]", box).forEach(function (el) {
      var k = el.getAttribute("data-suf"), m = e[k] || "", c = el.querySelector("input,select,textarea");
      el.classList.toggle("bad", !!m); el.querySelector(".su-err").textContent = m;
      if (c) { if (m) c.setAttribute("aria-invalid", "true"); else c.removeAttribute("aria-invalid"); }
      if (m && !first) first = el;
    });
    if (first) { if (first.scrollIntoView) first.scrollIntoView({ block: "center", behavior: "smooth" }); var c = first.querySelector("input,select,textarea"); if (c) c.focus({ preventScroll: true }); }
    return !first;
  }
  function live(box, p, onInput) { // 전화번호 줄표 넣기, 고친 칸의 빨간 안내 지우기
    function clear(ev) { var el = ev.target.closest && ev.target.closest("[data-suf]"); if (!el) return; el.classList.remove("bad"); el.querySelector(".su-err").textContent = ""; ev.target.removeAttribute("aria-invalid"); if (onInput) onInput(read(box, p)); }
    box.addEventListener("input", function (ev) { var t = ev.target; if (t.type === "tel" && t.selectionStart === t.value.length) { var n = SU.tel(t.value); if (n !== t.value) t.value = n; } clear(ev); });
    box.addEventListener("change", clear);
  }

  /* ---------- 동의 안내 ---------- */
  SU.consentHtml = function () {
    return '<div class="su-sec" role="group" aria-labelledby="su-agree-t"><h2 id="su-agree-t">개인정보 안내</h2><dl class="su-dl">' +
      '<dt>모으는 것</dt><dd>위에 적은 정보와 구글 계정 이메일, 과제·채점·강의 시청·현장 수업 출석·질문·상담 기록</dd>' +
      '<dt>쓰는 곳</dt><dd>수강생과 출석 확인, 수업과 상담 준비, 학생과 부모님께 연락(학생: 수업과 과제 안내, 학습 리포트, 상담 안내, 수업 공지, 급한 연락 / 부모님: 주간 학습 리포트, 과제 미제출 안내, 상담 안내, 수업 공지)</dd>' +
      '<dt>보관</dt><dd>수강하는 동안과 그만둔 뒤 1년. 요청하면 바로 지워요</dd>' +
      '<dt>보는 사람</dt><dd>본인과 김현석 선생님. 다른 학생에게는 보이지 않아요</dd></dl>' +
      '<p class="small muted">동의하지 않을 수 있어요. 그러면 앱으로 수업을 들을 수 없으니 선생님께 말씀해 주세요. 만 14세가 안 됐으면 부모님 동의를 먼저 받아야 해요. <a href="privacy.html" target="_blank" rel="noopener">처리방침 전문</a></p>' +
      '<label class="su-agree" id="su-agree-l"><input type="checkbox" id="su-agree"><span>위 내용을 읽었고, 개인정보를 모아 쓰는 데 동의해요</span></label><span class="su-err" id="su-agree-e" role="alert"></span></div>';
  };

  /* ---------- 학생: 처음 가입(join), 승인받고 처음(gate), 이미 다니던 학생(later), 고치기(edit) ----------
     o: { mode, me, info, code, submit(v, agreed, code) → Promise, back, out } */
  function dkey(uid) { return "khs-info-draft-" + uid; }
  SU.clearDraft = function (uid) { try { sessionStorage.removeItem(dkey(uid)); } catch (e) { /* 무시 */ } };
  SU.page = function (root, o) {
    var P = "su-", me = o.me, agreed = !!(o.info && o.info.agreedAt), v = SU.values(me, o.info), saved = null;
    if (o.mode === "join" && !/^[가-힣]{2,5}$/.test(v.name)) v.name = ""; // 구글 이름이 영어·별명이면 비워 두고 실명을 쓰게 한다
    try { saved = JSON.parse(sessionStorage.getItem(dkey(me.uid)) || "null"); } catch (e) { /* 무시 */ } // 쓰다가 새로 고쳐도 남게
    if (saved) SU.F.forEach(function (f) { if (saved[f.k]) v[f.k] = String(saved[f.k]); });
    var join = o.mode === "join", first = join || o.mode === "gate", hasCode = join && o.code, btn = first ? "동의하고 시작하기" : agreed ? "저장" : "동의하고 저장";
    var codeField = '<div class="field"><label for="su-code">초대 코드</label><input type="text" id="su-code" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="예: KA27" value="' + (hasCode ? "" : esc(o.code || "")) + '" class="su-code"></div>';
    root.innerHTML = '<div class="login su">' + (U.homeLogo ? U.homeLogo("big") : "") + U.compo() + '<h1>' + (first ? "반가워요" : "내 정보") + '</h1><p class="lead">' + (first ? "선생님이 수업을 맞춰 준비할 수 있게 정확히 적어 주세요." : agreed ? "바뀐 것이 있으면 고쳐 주세요." : "선생님이 수업과 상담을 맞춰 준비할 수 있게 적어 주세요.") + '</p>' +
      '<form class="card" id="su-form" novalidate>' + (hasCode ? '<p class="small muted" id="su-codeline">초대 코드 <b>' + esc(o.code) + '</b> · <a href="#" id="su-chcode">다른 코드</a></p>' : join ? codeField : "") +
      SU.formHtml(v, P) + (agreed ? "" : SU.consentHtml()) +
      '<button type="submit" class="btn primary su-go" id="su-go">' + btn + '</button>' + (o.back ? '<button type="button" class="btn su-back" id="su-back">' + (agreed ? "돌아가기" : "나중에 적을게요") + '</button>' : "") + '</form>' +
      '<p class="small muted su-foot">적기 어려운 칸이 있으면 선생님께 카톡으로 말씀해 주세요.' + (o.out ? '<br>' + esc(me.email || "") + ' · <a href="#" id="su-out">다른 계정으로</a>' : "") + '</p></div>';
    var box = root.querySelector("#su-form"), code = hasCode ? o.code : null;
    live(box, P, function (x) { try { sessionStorage.setItem(dkey(me.uid), JSON.stringify(x)); } catch (e) { /* 무시 */ } });
    if (root.querySelector("#su-chcode")) root.querySelector("#su-chcode").onclick = function (e) { e.preventDefault(); code = null; root.querySelector("#su-codeline").outerHTML = codeField; root.querySelector("#su-code").focus(); };
    if (root.querySelector("#su-out")) root.querySelector("#su-out").onclick = function (e) { e.preventDefault(); SU.clearDraft(me.uid); o.out(); };
    if (o.back) root.querySelector("#su-back").onclick = function () { if (agreed) SU.clearDraft(me.uid); o.back(); };
    var ag = root.querySelector("#su-agree"); if (ag) ag.onchange = function () { root.querySelector("#su-agree-e").textContent = ""; };
    box.onsubmit = function (e) {
      e.preventDefault(); var x = read(box, P), c = code, go = root.querySelector("#su-go"); if (go.disabled) return;
      if (join && !c) { c = root.querySelector("#su-code").value.replace(/\s/g, "").toUpperCase(); if (c.length < 4) { root.querySelector("#su-code").focus(); return U.toast("초대 코드를 넣어 주세요"); } }
      var er = SU.check(x), n = Object.keys(er).length; if (!mark(box, er)) return U.toast(n + "칸을 확인해 주세요");
      if (ag && !ag.checked) { root.querySelector("#su-agree-e").textContent = "읽고 체크해 주세요"; ag.focus(); return U.toast("개인정보 안내를 읽고 체크해 주세요"); }
      go.disabled = true; go.textContent = "저장 중…";
      o.submit(x, !!ag, c).then(null, function (err) { go.disabled = false; go.textContent = btn; var m = String(err && err.message || err); U.toast(/permission|offline|network|unavailable/i.test(m) ? "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요" : m); });
    };
    window.scrollTo(0, 0);
  };

  /* ---------- 학생 첫 화면·내 기록 카드 ---------- */
  function seenKey(uid) { return "khs-policy-" + SU.START + "-" + uid; }
  SU.homeCard = function (me, info) {
    if (me.preview) return "";
    if (!SU.on()) { // 처리방침 약속: 시행 전에 앱에서 알린다
      try { if (localStorage.getItem(seenKey(me.uid))) return ""; } catch (e) { /* 무시 */ }
      return '<section class="card su-card"><b>개인정보 처리방침이 ' + md(SU.START) + '부터 바뀌어요</b><p class="small">그날부터 학교, 희망 학과, 전화번호, 등급, 국어 공부 이야기를 앱에 적게 되고, 현장 수업 출석도 앱으로 확인해요.</p><div class="su-btns"><a class="btn small" href="privacy.html" target="_blank" rel="noopener">바뀌는 점 보기</a><button class="btn small" data-su-seen>확인했어요</button></div></section>';
    }
    if (!SU.needs(info)) return "";
    return '<section class="card su-card"><b>내 정보를 적어 주세요</b><p class="small">학교와 연락처, 최근 등급, 어려운 부분을 알려 주면 선생님이 수업과 상담을 맞춰 준비해요.</p><button class="btn primary su-go" data-su-open>지금 적기</button></section>';
  };
  SU.recordCard = function (me, info) {
    if (SU.needs(info)) return SU.homeCard(me, info);
    return '<section class="card su-card"><b>내 정보</b><p class="small">' + esc([info.school, "희망 " + info.major, "국어 " + SU.show("korGrade", info), "수학 " + SU.show("mathGrade", info)].join(" · ")) + '<br>본인 ' + esc(info.phone) + '<br>부모님 ' + esc(me.parentPhone || "없음") + '</p><button class="btn small" data-su-open>보기·고치기</button></section>';
  };
  SU.bindCards = function (me, open, rerender) {
    U.$$("[data-su-open]").forEach(function (b) { b.onclick = open; });
    U.$$("[data-su-seen]").forEach(function (b) { b.onclick = function () { try { localStorage.setItem(seenKey(me.uid), "1"); } catch (e) { /* 무시 */ } rerender(); }; });
  };

  /* ---------- 선생님: 학생 탭의 「학생 정보」 ----------
     o: { students, infos, classes, clsName(id), appUrl, save(student, doc) → Promise, rerender } */
  var tc = "", editUid = "";
  function active(o) { return o.students.filter(function (s) { return s.status === "active" && (!tc || s.classIds.indexOf(tc) >= 0); }); }
  function a(tel) { return tel ? '<a href="tel:' + esc(tel.replace(/[^\d]/g, "")) + '">' + esc(tel) + '</a>' : '<span class="muted">없음</span>'; }
  SU.askText = function (url) { return "[김현석 국어] 앱에 내 정보를 적어 주세요.\n첫 화면의 「내 정보를 적어 주세요」를 누르면 돼요.\n학교, 연락처, 최근 등급, 어려운 부분을 알려 주면 수업과 상담을 맞춰 준비할게요.\n" + url; };
  SU.teacherHtml = function (o) {
    var list = active(o), miss = list.filter(function (s) { var i = o.infos[s.uid]; return !(i && i.agreedAt); });
    var h = '<section id="su-t"><h2 class="sec-title">학생 정보</h2>' + (SU.on() ? "" : '<p class="small muted">' + md(SU.START) + '부터 학생이 가입할 때 적어요. 이미 가입한 학생은 그날부터 첫 화면에 적어 달라는 카드가 떠요.</p>') +
      '<div class="su-bar"><select id="su-tc" aria-label="반 고르기"><option value="">모든 반</option>' + o.classes.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === tc ? " selected" : "") + '>' + esc(c.name) + '</option>'; }).join("") + '</select>' +
      '<span class="small">' + list.length + '명 가운데 <b>' + (list.length - miss.length) + '명</b>이 적었어요</span></div>';
    if (miss.length && SU.on()) h += '<div class="card su-miss"><p><b>아직 안 적은 학생 ' + miss.length + '명</b><br><span class="small">' + miss.map(function (s) { return esc(s.name); }).join(", ") + '</span></p><button class="btn small" id="su-ask">카톡 문구 복사</button></div>';
    return h + '<div class="su-list">' + list.map(function (s) { return cardHtml(s, o.infos[s.uid], o); }).join("") + '</div></section>';
  };
  function cardHtml(s, i, o) {
    var top = '<div class="su-top"><b>' + esc(s.name) + '</b><span class="small muted">' + esc(s.classIds.map(o.clsName).join(", ")) + '</span>';
    if (editUid === s.uid) return '<form class="card su-one su-edit" data-suid="' + esc(s.uid) + '" novalidate>' + top + '</div>' + SU.formHtml(SU.values(s, i), "st-") + '<div class="su-btns"><button type="submit" class="btn primary small">저장</button><button type="button" class="btn small" data-su-cancel>그만두기</button></div></form>';
    top += '<button class="btn small" data-su-edit aria-label="' + esc(s.name) + ' 정보 ' + (i ? "고치기" : "대신 적기") + '">' + (i ? "고치기" : "대신 적기") + '</button></div>';
    if (!i) return '<div class="card su-one" data-suid="' + esc(s.uid) + '">' + top + '<p class="small muted">아직 적지 않았어요.' + (s.parentPhone ? ' 부모님 ' + a(s.parentPhone) : "") + '</p></div>';
    function g(t, k) { return '<span class="su-g">' + t + ' <b>' + (i[k] ? i[k] : "–") + '</b>' + (i[k] ? "등급" : "") + '</span>'; }
    return '<div class="card su-one" data-suid="' + esc(s.uid) + '">' + top + '<p class="su-sch">' + esc([i.school, i.major ? "희망 " + i.major : ""].filter(Boolean).join(" · ")) + '</p>' +
      '<div class="su-gs">' + g("국어", "korGrade") + g("수학", "mathGrade") + '<span class="small muted">' + esc(i.exam || "") + '</span></div>' +
      '<p class="su-tel"><span>본인 ' + a(i.phone) + '</span><span>부모님 ' + a(s.parentPhone) + '</span></p>' +
      '<dl class="su-dl"><dt>공부한 내력</dt><dd>' + esc(i.history || "없음") + '</dd><dt>도움이 필요한 부분</dt><dd>' + esc(i.help || "없음") + '</dd></dl>' +
      '<p class="small muted">' + U.fmtDate(i.last) + (i.by === "teacher" ? "에 선생님이 고침" : "에 학생이 적음") + (i.agreedAt ? "" : " · 학생 동의 전") + '</p></div>';
  }
  SU.teacherBind = function (o) {
    var box = document.getElementById("su-t"); if (!box) return;
    box.querySelector("#su-tc").onchange = function () { tc = this.value; editUid = ""; draw(); };
    if (box.querySelector("#su-ask")) box.querySelector("#su-ask").onclick = function () { U.copy(SU.askText(o.appUrl)).then(function (ok) { U.toast(ok ? "카톡 문구를 복사했어요" : "복사하지 못했어요"); }); };
    U.$$("[data-su-edit]", box).forEach(function (b) { b.onclick = function () { editUid = b.closest("[data-suid]").getAttribute("data-suid"); draw(); var f = document.querySelector(".su-edit"); if (f && f.scrollIntoView) f.scrollIntoView({ block: "start" }); }; });
    U.$$("[data-su-cancel]", box).forEach(function (b) { b.onclick = function () { editUid = ""; draw(); }; });
    var form = box.querySelector(".su-edit"); if (!form) return;
    live(form, "st-");
    form.onsubmit = function (e) {
      e.preventDefault(); var x = read(form, "st-"), s = null; if (!mark(form, SU.check(x, true))) return;
      o.students.forEach(function (t) { if (t.uid === editUid) s = t; }); if (!s) return;
      var go = form.querySelector("[type=submit]"); go.disabled = true;
      o.save({ uid: s.uid, name: x.name, parentPhone: x.parentPhone }, SU.toDoc(x, o.infos[s.uid], s.uid, "teacher", false)).then(function () { editUid = ""; U.toast("저장했어요"); o.rerender(); }, function (er) { go.disabled = false; U.toast("저장 실패: " + er.message); });
    };
    function draw() { box.outerHTML = SU.teacherHtml(o); SU.teacherBind(o); }
  };
})();
