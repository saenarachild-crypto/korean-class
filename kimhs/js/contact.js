/* 선생님 화면 · 연락: 밀린 과제, 리포트, 상담, 공지를 학생이나 부모님께 골라 보낸다
   - 밀린 학생을 세는 방식은 학생 한눈에 보기(js/roster.js)의 것을 그대로 쓴다(KHS.roster.api).
   - 기록과 설정은 lessons 문서에 둔다(선생님만 읽고 쓰는 곳이라 보안 규칙을 바꾸지 않는다). kind: contactlog, contactset, contactjob
   - 연동(한 번에 보내기)은 선생님 계정의 구글 스크립트가 한다. 이 파일에는 열쇠가 없다. 번호도 스크립트가 학생 기록에서 직접 찾는다. */
(function () {
  var KHS = window.KHS, U = KHS.u, S = KHS.store, $ = U.$, esc = U.esc, DAY = 86400000, C = KHS.contact = {};
  var X = null, A = null, page = "send", kind = "late", to = null, cls = "", minDay = 1, area = "", onlyNew = false;
  var picks = {}, drafts = {}, go = null, weekOf = {}, noteId = "", talk = { day: "", time: "", how: "전화 통화 15분" }, tel = "", edit = "", roomKind = "late", repWk = "", warnOk = {};
  var WD = ["일", "월", "화", "수", "목", "금", "토"], KIND = [["late", "밀린 과제"], ["report", "주간 리포트"], ["talk", "상담 안내"], ["notice", "공지글"]], WHO = { s: "학생", p: "부모님" };
  var DEF = { late: { s: 1 }, report: { p: 1 }, talk: { p: 1 }, notice: { s: 1 } };
  function kname(k) { for (var i = 0; i < KIND.length; i++) if (KIND[i][0] === k) return KIND[i][1]; return k; }
  function mobile() { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || "")); }
  function shareable() { return mobile() && !!navigator.share; }
  function digits(v) { return String(v || "").replace(/\D/g, ""); }
  function telOk(v) { return /^01[016789]\d{7,8}$/.test(digits(v)); }
  function when(iso) { // 1월 13일(수) 밤 11시
    var d = new Date(iso), h = d.getHours(), m = d.getMinutes(), t = h < 6 ? "새벽 " + (h || 12) : h < 12 ? "오전 " + h : h === 12 ? "낮 12" : h < 18 ? "오후 " + (h - 12) : h < 21 ? "저녁 " + (h - 12) : "밤 " + (h - 12);
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일(" + WD[d.getDay()] + ") " + t + "시" + (m ? " " + m + "분" : "");
  }
  function info(uid) { return X.infos[uid] || {}; }
  function phone(st, r) { return r === "p" ? st.parentPhone || "" : info(st.uid).phone || ""; }
  function subOf(aid, uid) { for (var i = 0; i < X.subs.length; i++) if (X.subs[i].aid === aid && X.subs[i].uid === uid) return X.subs[i]; return null; }
  function students() { return A.active().filter(function (s) { return !cls || s.classIds.indexOf(cls) >= 0; }); }
  function classesOn() { return X.classes.filter(function (c) { return A.active().some(function (s) { return s.classIds.indexOf(c.id) >= 0; }); }); }

  /* ---------- 저장해 둔 것 ---------- */
  function doc(id) { for (var i = 0; i < X.contact.length; i++) if (X.contact[i].id === id) return X.contact[i]; return null; }
  function setting() { return doc("contact-set") || {}; }
  function auto() { var s = setting(); return !!(s.on && s.url); }
  function log(uid) { var d = doc("contact-" + uid); return d && d.log || []; }
  function addLog(uid, e) { // e: { at, what, to, how, ref }
    var d = doc("contact-" + uid); if (!d) { d = { id: "contact-" + uid, kind: "contactlog", uid: uid, log: [] }; X.contact.push(d); }
    d.log.push(e); d.log = d.log.slice(-80); return S.saveLesson(d);
  }
  function dropLog(uid, at) { var d = doc("contact-" + uid); if (!d) return Promise.resolve(); d.log = d.log.filter(function (e) { return e.at !== at; }); return S.saveLesson(d); }
  // 겹쳐 보내지 않게: 밀린 과제는 이틀, 리포트·공지는 같은 글이면 계속, 상담 안내는 그날
  function before(uid, k, r, ref) {
    var l = log(uid).filter(function (e) { return e.what === k && e.to === r && (k === "report" || k === "notice" ? e.ref === ref : Date.now() - new Date(e.at) < (k === "late" ? 2 : 1) * DAY); });
    return l.length ? l[l.length - 1].at : "";
  }
  function oldContact(st) { return st.contactAt && Date.now() - new Date(st.contactAt) < 2 * DAY ? st.contactAt : ""; } // 「오늘」 화면에서 보낸 것

  /* ---------- 밀린 내용 ---------- */
  function lateOf(st) {
    var r = A.status(st, cls && st.classIds.indexOf(cls) >= 0 ? cls : ""), w = r.w, o = { r: r, sets: [], left: [], lec: 0, due: "" };
    if (w) w.days.forEach(function (d) { d.sets.forEach(function (x) { if (A.setState(st, w, d, x).late) { o.sets.push({ n: d.n, area: x.area, a: x.a }); if (!o.due || x.a.due > o.due) o.due = x.a.due; } }); });
    o.left = A.overdue(st, w).filter(function (a) { return U.subState(a, subOf(a.id, st.uid)) === "none"; });
    r.why.forEach(function (y) { var m = /마감 지난 강의 (\d+)편/.exec(y); if (m) o.lec = +m[1]; });
    if (!o.lec) X.watchList().forEach(function (y) { if (y.st.uid === st.uid) y.why.forEach(function (z) { var m = /마감 지난 강의 (\d+)편/.exec(z); if (m) o.lec = +m[1]; }); });
    o.n = o.sets.length + o.left.length; o.behind = r.behind; o.any = !!(o.n || o.lec);
    o.what = [o.sets.length ? (r.behind + "일 치 · " + w.label + " 과제 " + o.sets.length + "개") : "", o.left.length ? (w ? "지난주" : "마감 지난") + " 과제 " + o.left.length + "개" : "", o.lec ? "마감 지난 강의 " + o.lec + "편" : ""].filter(Boolean).join(" · ");
    return o;
  }
  function first(o) { var x = o.sets[0]; return x ? o.r.w.label + " " + x.n + "일차 " + x.area : o.left.length ? "「" + o.left[0].title + "」" : ""; }
  function dueLine(o) { return o.due && new Date(o.due) > new Date() ? when(o.due) : ""; }
  function lateText(st, r, o) {
    var n = U.callName(st.name), due = dueLine(o), link = "\n" + U.appUrl(o.sets[0] ? "a=" + o.sets[0].a.id : o.left[0] ? "a=" + o.left[0].id : "");
    if (r === "s") {
      if (o.sets.length) { var t = A.nudge(st, o.r), i = t.lastIndexOf("\n"); return due && i > 0 ? t.slice(0, i) + "\n마감은 " + due + "야." + t.slice(i) : t; }
      if (o.left.length) return n + ", " + first(o) + (o.left.length > 1 ? "부터 과제 " + o.left.length + "개가" : " 과제가") + " 아직 남아 있더라. 마감은 지났지만 지금 풀어도 채점돼. 오늘 하나만 먼저 끝내 보자. 막히는 데 있으면 질문 남겨 줘." + link;
      return n + ", 마감 지난 강의 " + o.lec + "편이 아직 남아 있더라. 오늘 한 편만 먼저 보자. 막히는 데 있으면 질문 남겨 줘.\n" + U.appUrl();
    }
    var p = [];
    if (o.sets.length) p.push("· " + o.r.w.label + " 과제: " + o.sets.length + "개 남음 (" + o.sets[0].n + "일차 " + o.sets[0].area + "부터)" + (due ? "\n· 마감: " + due : ""));
    if (o.left.length) p.push("· 마감이 지난 과제: " + o.left.length + "개");
    if (o.lec) p.push("· 아직 안 본 강의: " + o.lec + "편");
    return "[김현석 국어] 과제 안내\n" + st.name + " 학생이 아직 마치지 않은 과제가 있어 알려 드립니다.\n\n" + p.join("\n") + "\n\n앞 일차부터 한 지문씩 이어서 풀면 됩니다. 학교 일정 때문에 어려우면 편하게 말씀해 주세요.";
  }

  /* ---------- 상담 · 공지 ---------- */
  function asked(uid) { var l = X.messages.filter(function (m) { return m.uid === uid && m.kind === "request"; }); return l[l.length - 1] || null; }
  function openTalk(uid) { return X.threads.some(function (t) { return t.uid === uid && t.open; }); }
  function talkText(st, r) {
    var q = openTalk(st.uid) && asked(st.uid), d = talk.day ? when(talk.day + "T" + (talk.time || "00:00")).replace(/ (새벽 12)시$/, "") : "";
    if (talk.day && !talk.time) d = d.replace(/\).*/, ")");
    var l = "· 날짜: " + (d || "(날짜와 시간)") + "\n· 방법: " + (talk.how || "(방법)");
    return r === "s" ? U.callName(st.name) + ", 상담 시간을 이렇게 잡았어.\n" + l + (q && q.topic ? "\n· 주제: " + q.topic : "") + "\n시간이 안 맞으면 답장 줘."
      : "[김현석 국어] 상담 안내\n" + st.name + " 학생 상담을 아래와 같이 잡았습니다.\n" + l + "\n시간이 맞지 않으면 편하게 답장 주세요."; // 학생이 쓴 상담 내용은 부모님 글에 넣지 않는다
  }
  function ad(n) { return n.kind && n.kind !== "공지"; }
  function noticesOn() { return X.notices.slice().sort(function (a, b) { return (a.start || "") < (b.start || "") ? 1 : -1; }).slice(0, 12); }
  function notice() { var l = noticesOn().filter(function (n) { return !ad(n); }); return l.filter(function (n) { return n.id === noteId; })[0] || l[0] || null; }
  function noticeText(n, r) { return "[김현석 국어] " + (n.kind ? n.kind + " · " : "") + n.title + (n.body ? "\n\n" + n.body : "") + (r === "p" ? "" : "\n" + U.appUrl("n=" + n.id)); }

  /* ---------- 카카오가 미리 심사하는 글(알림톡). 심사에 낸 글과 글자까지 같아야 간다 ---------- */
  C.TPL = {
    late_s: "[김현석 국어] 과제 안내\n#{이름} 학생, 아직 제출하지 않은 과제가 있습니다.\n\n· 남은 과제: #{남은과제}\n· 먼저 풀 과제: #{첫과제}\n· 마감: #{마감}\n\n학생 앱의 과제에서 풀고 채점할 수 있습니다.",
    late_p: "[김현석 국어] 과제 미제출 안내\n#{이름} 학생이 아직 제출하지 않은 과제가 있어 알려 드립니다.\n\n· 남은 과제: #{남은과제}\n· 먼저 풀 과제: #{첫과제}\n· 마감: #{마감}\n\n본 안내는 수강 중인 학생의 과제 제출 현황에 따라 발송됩니다.",
    report_p: "[김현석 국어] 주간 학습 리포트\n#{이름} 학생 · #{반} · #{주차}\n\n· 공부한 날: #{공부한날}\n· 강의 시청: #{강의시청}\n· 과제 완료: #{과제완료}\n· 최근 점수: #{최근점수}\n· 보완할 영역: #{보완영역}\n\n본 안내는 수강 중인 학생의 보호자께 매주 발송됩니다.",
    talk_s: "[김현석 국어] 상담 일정 안내\n#{이름} 학생의 상담 일정이 정해졌습니다.\n\n· 일시: #{일시}\n· 방법: #{방법}\n\n일정을 바꾸려면 선생님께 알려 주시기 바랍니다.",
    talk_p: "[김현석 국어] 상담 일정 안내\n#{이름} 학생 보호자님, 상담 일정이 정해졌습니다.\n\n· 일시: #{일시}\n· 방법: #{방법}\n\n일정을 바꾸려면 선생님께 알려 주시기 바랍니다."
  };
  function fill(t, v) { return t.replace(/#\{([^}]+)\}/g, function (m, k) { return v[k] == null ? m : v[k]; }); }
  function hasTpl(k, r) { var s = setting(); return !!(C.TPL[k + "_" + r] && s.tpl && s.tpl.indexOf(k + "_" + r) >= 0); }

  /* ---------- 받는 사람 목록 ---------- */
  function openWeeks() { // 이미 열린 주차, 최근 것부터
    var now = new Date(), m = {}; X.assignments.forEach(function (a) { if (!a.week || (a.openAt && new Date(a.openAt) > now) || (cls && a.classIds.indexOf(cls) < 0)) return; if (!m[a.week] || a.due > m[a.week]) m[a.week] = a.due; });
    return Object.keys(m).sort(function (a, b) { return m[a] < m[b] ? 1 : -1; }).slice(0, 5);
  }
  function weekEnd(w) { var m = ""; X.assignments.forEach(function (a) { if (a.week === w && (!cls || a.classIds.indexOf(cls) >= 0) && a.due > m) m = a.due; }); return m; }
  function theWeek() { var l = openWeeks(), done = l.filter(function (w) { return new Date(weekEnd(w)) < new Date(); }); return l.indexOf(repWk) >= 0 ? repWk : done[0] || l[0] || ""; } // 처음에는 끝난 주 가운데 가장 최근 것
  function rep(st) {
    var c = cls && st.classIds.indexOf(cls) >= 0 ? cls : st.classIds[0], w = theWeek(); if (!c || !w) return null;
    if (weekOf[c + w] === undefined) { var R = X.report(c, w); weekOf[c + w] = R && R.week === w ? R : null; } return weekOf[c + w];
  }
  function build() {
    var out = [], rs = Object.keys(to).filter(function (r) { return to[r]; }).sort().reverse(), dup = dups();
    students().forEach(function (st) {
      var o = null, why = "", ref = "", vars = null, base = true, R = null, n = null, txt = {};
      if (kind === "late") {
        o = lateOf(st); if (!o.any) return;
        if (o.behind < minDay && minDay > 1) return;
        if (area === "강의" ? !o.lec : area ? !o.sets.some(function (x) { return x.area === area; }) && !o.left.some(function (a) { return A.areaOf(a) === area; }) : false) return;
        why = o.what; ref = o.r.w ? o.r.w.label : ""; txt = { s: lateText(st, "s", o), p: lateText(st, "p", o) };
        vars = { "이름": st.name, "남은과제": [o.sets.length ? o.r.w.label + " " + o.sets.length + "개" : "", o.left.length ? "마감 지난 과제 " + o.left.length + "개" : ""].filter(Boolean).join(", ") || "마감 지난 강의 " + o.lec + "편", "첫과제": first(o).replace(/[「」]/g, "") || "강의", "마감": o.due ? when(o.due) + (new Date(o.due) < new Date() ? " (지남)" : "") : "지남" };
      } else if (kind === "report") {
        R = rep(st); if (!R) return; var t = R.text(st, ""), z = R.stats(st), dn = R.list.filter(function (a) { return U.subState(a, subOf(a.id, st.uid)) === "done"; }).length;
        why = R.week + " · 과제 " + dn + "/" + R.list.length; ref = R.week; txt = { s: t, p: t };
        vars = { "이름": st.name, "반": R.cls, "주차": R.week, "공부한날": z.days + "일", "강의시청": z.mins + "분", "과제완료": dn + "/" + R.list.length, "최근점수": z.trend.length ? z.trend.join(" → ") : "아직 없음", "보완영역": z.weak && z.weak[1] < 100 ? z.weak[0] + " " + z.weak[1] + "%" : "아직 없음" };
      } else if (kind === "talk") {
        base = openTalk(st.uid); var q = asked(st.uid); why = base ? "상담을 신청했어요" + (q && q.slots ? " · 희망 " + q.slots : "") : ""; txt = { s: talkText(st, "s"), p: talkText(st, "p") };
        vars = { "이름": st.name, "일시": talk.day ? when(talk.day + "T" + (talk.time || "00:00")) : "", "방법": talk.how };
      } else {
        n = notice(); if (!n || (n.classIds && n.classIds.length && !n.classIds.some(function (c) { return st.classIds.indexOf(c) >= 0; }))) return;
        ref = n.id; txt = { s: noticeText(n, "s"), p: noticeText(n, "p") };
      }
      rs.forEach(function (r) {
        var ph = phone(st, r), at = before(st.uid, kind, r, ref) || (kind === "late" && r === "s" ? oldContact(st) : ""), flag = "", off = !base || !!at;
        // 부모님 번호를 상담·공지에도 쓴다는 안내는 2027년 1월 8일 처리방침부터다. 그 안내에 동의하기 전이면 빼 둔다
        if (r === "p" && (kind === "talk" || kind === "notice") && !info(st.uid).agreedAt) { flag = "새 개인정보 안내에 아직 동의하기 전이에요"; off = true; }
        if (ph && !telOk(ph)) flag = "번호가 이상해요"; else if (ph && dup[digits(ph)] && dup[digits(ph)].length > 1) flag = "같은 번호: " + dup[digits(ph)].filter(function (x) { return x !== st.name + " " + WHO[r]; }).join(", ");
        out.push({ key: st.uid + "|" + r, st: st, r: r, why: why, ref: ref, phone: ph, at: at, flag: flag, off: off, text: txt[r], vars: vars, o: o, R: R });
      });
    });
    return out;
  }
  function dups() { var m = {}; A.active().forEach(function (s) { ["s", "p"].forEach(function (r) { var d = digits(phone(s, r)); if (d) (m[d] = m[d] || []).push(s.name + " " + WHO[r]); }); }); return m; }
  function on(x) { var k = kind + x.key; return picks[k] == null ? !x.off : picks[k]; }
  function dkey(x) { return kind + "|" + x.ref + "|" + x.key; }
  function textOf(x, viaAuto) { var d = drafts[dkey(x)]; if (d != null) return d; return viaAuto && hasTpl(kind, x.r) ? fill(C.TPL[kind + "_" + x.r], x.vars) : x.text; }
  function bytes(t) { var n = 0; for (var i = 0; i < t.length; i++) n += t.charCodeAt(i) > 127 ? 2 : 1; return n; }
  function way(x) { if (drafts[dkey(x)] == null && hasTpl(kind, x.r)) return "ata"; return bytes(textOf(x, true)) <= 90 ? "sms" : "lms"; }
  var WAY = { ata: ["알림톡", 13], sms: ["짧은 문자", 18], lms: ["긴 문자", 45] };
  // 한 학생의 글이 다른 집으로 가지 않게: 글에 다른 학생 이름이 있거나, 부모님께 가는 글에 그 학생 이름이 없으면 막는다
  function wrong(x, t) {
    var other = A.active().filter(function (s) { return s.uid !== x.st.uid && s.name.length >= 3 && s.name !== x.st.name && t.indexOf(s.name) >= 0; }).map(function (s) { return s.name; });
    if (other.length) return "글에 다른 학생 이름(" + other.join(", ") + ")이 들어 있어요";
    if (x.r === "p" && kind !== "notice" && t.indexOf(x.st.name) < 0) return "글에 " + x.st.name + " 학생 이름이 없어요";
    if (/\((날짜와 시간|방법)\)/.test(t) || (kind === "talk" && !talk.day && drafts[dkey(x)] == null)) return "상담 날짜와 방법을 먼저 적어 주세요";
    return "";
  }

  /* ---------- 그리기 ---------- */
  function pills(name, list, cur, label) { return '<div class="rs-pick" role="group" aria-label="' + label + '">' + list.map(function (x) { var p = typeof cur === "function" ? cur(x[0]) : cur === x[0]; return '<button data-' + name + '="' + esc(x[0]) + '" aria-pressed="' + !!p + '">' + esc(x[1]) + '</button>'; }).join("") + '</div>'; }
  function head() { return '<div class="ct-nav" role="tablist">' + [["send", "골라 보내기"], ["room", "단톡방"], ["tel", "연락처"], ["log", "보낸 기록"]].map(function (x) { return '<button role="tab" data-ctp="' + x[0] + '" aria-selected="' + (page === x[0]) + '">' + x[1] + '</button>'; }).join("") + '</div>'; }
  function line(t, inner) { return '<div class="ct-line"><span>' + t + '</span>' + inner + '</div>'; }
  C.open = function (o) { page = o && o.page || "send"; if (o && o.kind) { kind = o.kind; roomKind = o.kind === "notice" ? "notice" : "late"; to = null; } if (o && o.cls != null) cls = o.cls; go = null; };
  C.render = function (ctx) {
    X = ctx; A = KHS.roster.api; A.use(ctx); weekOf = {}; to = to || copy(DEF[kind]);
    if (cls && !classesOn().some(function (c) { return c.id === cls; })) cls = "";
    draw();
  };
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function draw(keep) {
    var y = window.pageYOffset, act = document.activeElement, id = keep && act && act.id;
    X.frame('<div class="ct">' + head() + (page === "room" ? roomHtml() : page === "tel" ? telHtml() : page === "log" ? logHtml() : go ? goHtml() : sendHtml()) + '</div>');
    bind(); if (keep) window.scrollTo(0, y); if (id && document.getElementById(id)) document.getElementById(id).focus({ preventScroll: true });
  }
  function reload() { return X.reload(); }

  function sendHtml() {
    var list = build(), sel = list.filter(on), cs = classesOn();
    var h = '<section class="ct-box">' + line("무엇을", pills("ctk", KIND, kind, "보낼 것")) + line("누구에게", pills("ctr", [["s", "학생"], ["p", "부모님"]], function (r) { return to[r]; }, "받는 사람, 둘 다 고를 수 있어요"));
    if (cs.length > 1) h += line("반", pills("ctc", [["", "전체"]].concat(cs.map(function (c) { return [c.id, c.name]; })), cls, "반"));
    if (kind === "late") h += line("며칠 치", pills("ctd", [["1", "모두"], ["2", "2일 치 이상"], ["3", "3일 치 이상"]], String(minDay), "며칠 밀렸는지")) + line("남은 것", pills("cta", [["", "모두"], ["독서", "독서"], ["문학", "문학"], ["강의", "강의"]], area, "무엇을 안 했는지"));
    if (kind === "report" && openWeeks().length > 1) h += line("주차", pills("ctw", openWeeks().map(function (w) { return [w, w]; }), theWeek(), "리포트 주차"));
    if (kind === "talk") h += line("언제", '<div class="ct-form"><label><span class="rs-sr">상담 날짜</span><input type="date" id="ct-day" value="' + esc(talk.day) + '"></label><label><span class="rs-sr">상담 시간</span><input type="time" id="ct-time" step="600" value="' + esc(talk.time) + '"></label></div>') + line("방법", '<div class="ct-form"><label class="w"><span class="rs-sr">상담 방법</span><input type="text" id="ct-how" maxlength="40" value="' + esc(talk.how) + '"></label></div>');
    if (kind === "notice") h += line("공지", noticesOn().length ? '<div class="ct-notes">' + noticesOn().map(function (n) { var a = ad(n), cur = notice() && notice().id === n.id; return '<button data-ctn="' + esc(n.id) + '" aria-pressed="' + !!cur + '"' + (a ? " disabled" : "") + '><b>' + esc(n.title) + '</b><small>' + esc(n.week || "") + (a ? " · " + esc(n.kind) + " 글은 광고라서 따로 동의를 받은 분께만 보낼 수 있어요" : "") + '</small></button>'; }).join("") + '</div>' : '<p class="small muted">아직 쓴 공지가 없어요. 더보기 → 공지에서 먼저 써 주세요.</p>');
    h += '</section>';
    if (kind === "report" && theWeek() && new Date(weekEnd(theWeek())) > new Date()) h += '<p class="warn ct-how">' + esc(theWeek()) + '는 아직 끝나지 않았어요. 마감이 남은 과제와 시험도 리포트에 「미완료」로 나오니, 마지막 마감인 ' + when(weekEnd(theWeek())) + ' 뒤에 보내는 게 좋아요.</p>';
    var rest = kind === "late" ? A.active().filter(function (s) { return (!cls || s.classIds.indexOf(cls) >= 0) && /care|slow/.test(A.status(s).lv) && !lateOf(s).any; }).length : 0;
    h += '<div class="rs-h"><h2>받는 사람 ' + list.length + '명</h2>' + (list.length ? '<button class="btn small" id="ct-all">' + (sel.length === list.length ? "모두 빼기" : "모두 고르기") + '</button>' : "") + '</div>';
    if (!list.length) h += '<div class="empty">' + (!to.s && !to.p ? "학생이나 부모님 가운데 하나를 골라 주세요." : kind === "late" ? "밀린 학생이 없어요." : kind === "notice" && !notice() ? "보낼 공지를 골라 주세요." : "이 조건에 맞는 학생이 없어요.") + '</div>';
    else h += '<div class="ct-list">' + list.map(function (x) {
      var c = on(x), id = "ck-" + x.st.uid + x.r;
      return '<label class="ct-row' + (c ? " on" : "") + '" for="' + id + '"><input type="checkbox" id="' + id + '" data-ck="' + esc(x.key) + '"' + (c ? " checked" : "") + '><span class="n"><b>' + esc(x.st.name) + '</b><i class="' + x.r + '">' + WHO[x.r] + '</i><small>' + esc([x.why, x.st.classIds.map(function (k) { return X.cls(k).name; }).join(", ")].filter(Boolean).join(" · ")) + '</small>' +
        (x.at ? '<em>' + esc(U.fmtDate(x.at, true)) + '에 이미 보냈어요</em>' : "") + (x.flag ? '<em>' + esc(x.flag) + '</em>' : "") + '</span><span class="p' + (x.phone ? "" : " none") + '">' + esc(x.phone || "번호 없음") + '</span></label>';
    }).join("") + '</div>';
    if (rest) h += '<p class="small muted ct-foot">점수가 내려갔거나 보충이 남은 학생 ' + rest + '명은 밀린 과제가 없어서 여기 넣지 않았어요. 「오늘」에서 볼 수 있어요.</p>';
    return h + '<div class="ct-bar"><span><b>' + sel.length + '명</b> 골랐어요</span><button class="btn primary" id="ct-go"' + (sel.length ? "" : " disabled") + '>보낼 글 확인하기</button></div>';
  }

  /* ---------- 확인하고 보내기 ---------- */
  function goItems() { var m = {}; build().forEach(function (x) { m[x.key] = x; }); return go.keys.map(function (k) { return m[k]; }).filter(Boolean); }
  function goHtml() {
    var L = goItems(), left = L.filter(function (x) { return !go.done[x.key]; }), cur = left.filter(function (x) { return x.key === go.cur; })[0] || left[0], a = go.auto, sh = shareable();
    if (cur) go.cur = cur.key;
    var h = '<p class="ct-back"><button class="btn small" id="ct-back">‹ 다시 고르기</button></p><div class="rs-h ct-t"><h2>' + esc(kname(kind)) + ' · ' + L.length + '명</h2></div>';
    if (go.res) return h + resHtml(L);
    if (auto()) h += '<div class="rs-pick ct-mode" role="group" aria-label="보내는 방법"><button data-ctm="1" aria-pressed="' + !!a + '">한 번에 보내기</button><button data-ctm="" aria-pressed="' + !a + '">카톡으로 한 명씩</button></div>';
    if (a) {
      var ok = L.filter(function (x) { return !blocked(x); }), bad = L.length - ok.length, won = ok.reduce(function (n, x) { return n + WAY[way(x)][1]; }, 0), ways = {};
      ok.forEach(function (x) { var k = WAY[way(x)][0]; ways[k] = (ways[k] || 0) + 1; });
      h += '<div class="ct-sum"><p><b>' + ok.length + '명에게 지금 보내요</b><span>' + (Object.keys(ways).map(function (k) { return k + " " + ways[k] + "건"; }).join(", ") || "보낼 수 있는 사람이 없어요") + (ok.length ? " · 약 " + Math.round(won * 1.1).toLocaleString() + "원" : "") + '</span></p>' + (bad ? '<p class="warn">' + bad + '명은 아래에 적힌 까닭으로 빠져요.</p>' : "") +
        '<label class="ct-sure"><input type="checkbox" id="ct-sure"' + (go.sure ? " checked" : "") + '> 받는 사람과 글을 확인했어요</label><button class="btn primary" id="ct-fire"' + (go.sure && ok.length && !go.busy ? "" : " disabled") + '>' + (go.busy ? "보내는 중…" : ok.length + "명에게 보내기") + '</button></div>';
    } else h += '<p class="small muted ct-how">' + (left.length ? (sh ? "단추를 누르면 공유 창이 열려요. 카카오톡에서 아래 이름과 같은 사람을 골라 보내면 다음 사람으로 넘어가요." : "단추를 누르면 글이 복사돼요. 카카오톡에서 아래 이름과 같은 사람의 대화창에 붙여 넣어 주세요.") : "") + '</p>';
    if (!a && !left.length) h += '<div class="empty">' + Object.keys(go.done).filter(function (k) { return go.done[k] !== "skip"; }).length + '명에게 보낸 것으로 적었어요.</div>';
    return h + '<div class="ct-cards">' + L.map(function (x, i) { return card(x, i, !a && cur && x.key === cur.key, a); }).join("") + '</div>';
  }
  function blocked(x) { if (!x.phone) return "번호가 없어요"; if (!telOk(x.phone)) return "번호가 이상해요"; if (/^같은 번호/.test(x.flag) && !warnOk[x.key]) return x.flag; var t = textOf(x, true), w = wrong(x, t); if (w) return w; return bytes(t) > 2000 ? "글이 너무 길어요(한글 1,000자까지)" : ""; }
  function card(x, i, cur, a) {
    var t = textOf(x, a), st = go.done[x.key], big = a ? !!go.open[x.key] : cur, id = "ct-tx-" + x.st.uid + x.r, w = a ? blocked(x) : wrong(x, t), sh = shareable();
    var h = '<article class="ct-card' + (cur ? " cur" : "") + (st ? " past" : "") + '" id="card-' + x.st.uid + x.r + '"><header><b>' + esc(x.st.name) + '</b><i class="' + x.r + '">' + WHO[x.r] + '</i><span>' + esc(x.phone || "번호 없음") + '</span>' +
      (a ? '<button class="btn small" data-ctopen="' + esc(x.key) + '" aria-expanded="' + big + '">' + (big ? "접기" : "글 보기") + '</button>' : st ? '<span class="ok">' + (st === "skip" ? "건너뜀" : "보냄") + '</span><button class="btn small" data-ctundo="' + esc(x.key) + '">' + (st === "skip" ? "다시" : "안 보냈어요") + '</button>' : cur ? '<span class="ok">' + (i + 1) + " / " + go.keys.length + '</span>' : '<button class="btn small" data-ctjump="' + esc(x.key) + '">먼저 보내기</button>') + '</header>';
    if (w) h += '<p class="warn">' + esc(w) + (a && /^같은 번호/.test(w) ? ' <button class="btn small" data-ctok="' + esc(x.key) + '">형제자매라 맞아요</button>' : "") + '</p>'; else if (x.flag && !a) h += '<p class="warn">' + esc(x.flag) + '</p>';
    if (a) h += '<p class="small muted">' + (w ? "빠짐" : WAY[way(x)][0]) + '</p>';
    if (big) {
      h += '<label class="rs-sr" for="' + id + '">' + esc(x.st.name + " " + WHO[x.r] + "께 보낼 글") + '</label><textarea id="' + id + '" data-ctx="' + esc(x.key) + '" rows="' + Math.min(16, t.split("\n").length + 2) + '">' + esc(t) + '</textarea>';
      if (a && hasTpl(kind, x.r)) h += '<p class="small muted">글을 고치면 알림톡이 아니라 문자로 가요. 알림톡은 카카오가 미리 심사한 글만 보낼 수 있어요.</p>';
      h += '<div class="rs-acts">' + (a ? "" : go.copied === x.key ? '<button class="btn primary" data-ctsent="' + esc(x.key) + '">붙여 넣었어요, 다음 사람 글 복사</button><button class="btn" data-ctsend="' + esc(x.key) + '">다시 복사</button>' : '<button class="btn primary" data-ctsend="' + esc(x.key) + '">' + (sh ? "카카오톡으로 보내기" : "글 복사하기") + '</button>') +
        (!a && mobile() && telOk(x.phone) ? '<button class="btn" data-ctsms="' + esc(x.key) + '">문자로 쓰기</button>' : "") + (a ? "" : '<button class="btn" data-ctskip="' + esc(x.key) + '">건너뛰기</button>') +
        (kind === "report" && !(drafts[dkey(x)] || "").match(/선생님 한마디:/) ? '<button class="btn" data-ctcmt="' + esc(x.key) + '">한마디 초안 붙이기</button>' : "") + '</div>';
    } else if (!st) h += '<p class="pre">' + esc(t.replace(/\s+/g, " ").slice(0, 70)) + '…</p>';
    return h + '</article>';
  }
  function resHtml(L) {
    var R = go.res, bad = L.filter(function (x) { var r = R.rows[x.key]; return !r || !r.ok; });
    return '<div class="ct-sum"><p><b>' + (R.practice ? "연습으로 돌려 봤어요. 아무에게도 안 갔어요." : R.me ? "선생님 번호로만 보냈어요. 학생과 부모님께는 안 갔어요." : (L.length - bad.length) + "명에게 보내기를 맡겼어요") + '</b><span>' + (R.practice ? "진짜였다면 " + (L.length - bad.length) + "명에게 갔을 거예요." : "전화기에 닿았는지는 발송 회사 화면의 발송 내역에서 볼 수 있어요.") + '</span></p></div>' +
      (bad.length ? '<h2 class="sec-title">못 보낸 사람 ' + bad.length + '명</h2><div class="ct-cards">' + bad.map(function (x) { var r = R.rows[x.key]; return '<article class="ct-card"><header><b>' + esc(x.st.name) + '</b><i class="' + x.r + '">' + WHO[x.r] + '</i><span>' + esc(x.phone || "번호 없음") + '</span></header><p class="warn">' + esc(r && r.why || "보내지 않았어요") + '</p></article>'; }).join("") + '</div>' : "");
  }
  function mark(x, how) {
    var at = new Date().toISOString(), jobs = [addLog(x.st.uid, { at: at, what: kind, to: x.r, how: how, ref: x.ref })]; go.at[x.key] = at;
    if (kind === "late" && x.r === "s") { go.prev[x.key] = x.st.contactAt || ""; x.st.contactAt = at; jobs.push(S.saveUser(S.mode === "firebase" ? { uid: x.st.uid, contactAt: at } : bare(x.st))); } // 「오늘」 화면의 연락한 학생과 맞춘다
    return Promise.all(jobs).catch(function (e) { U.toast("보낸 기록을 저장하지 못했어요: " + e.message); });
  }
  function bare(st) { return copy(st); }
  function next(x, how) { go.done[x.key] = how; go.copied = ""; if (how !== "skip") mark(x, how); go.cur = ""; draw(true); var c = $(".ct-card.cur"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "center", behavior: "smooth" }); }
  function item(k) { return goItems().filter(function (x) { return x.key === k; })[0]; }
  function guard(x) { var w = wrong(x, textOf(x)); if (w) U.toast(w + ". 글을 고친 뒤 보내 주세요"); return !w; }
  function send(k) {
    var x = item(k), t = textOf(x); if (!t.trim()) return U.toast("내용을 써 주세요"); if (!guard(x)) return;
    if (shareable()) return navigator.share({ text: t }).then(function () { next(x, "kakao"); }, function (e) { if (!e || e.name !== "AbortError") copyCard(x, t); });
    return copyCard(x, t);
  }
  function copyCard(x, t) { return U.copy(t).then(function (ok) { if (!ok) return U.toast("복사하지 못했어요. 글을 길게 눌러 복사해 주세요"); go.copied = x.key; draw(true); U.toast(x.st.name + " " + WHO[x.r] + " 글을 복사했어요"); var b = $("[data-ctsent]"); if (b) b.focus({ preventScroll: true }); }); }

  /* ---------- 한 번에 보내기(연동) ---------- */
  // 화면은 「누구에게 어떤 글」만 적어 두고 스크립트를 부른다. 전화번호는 스크립트가 학생 기록에서 다시 찾아 끝 네 자리를 견준다
  C.sms = function (u) { location.href = u; }; // 휴대폰의 문자 쓰기 창. 보내기는 선생님이 누른다
  C.call = function (url, body) { return fetch(url, { method: "POST", body: JSON.stringify(body) }).then(function (r) { return r.json(); }); };
  C.token = function () { return window.firebase && firebase.auth && firebase.auth().currentUser ? firebase.auth().currentUser.getIdToken() : Promise.resolve(""); };
  function fire() {
    var L = goItems().filter(function (x) { return !blocked(x); }), at = new Date().toISOString(), id = "contactjob-" + at.replace(/\D/g, "") + "-" + Math.random().toString(36).slice(2, 7);
    var job = { id: id, kind: "contactjob", state: "ready", at: at, what: kind, rows: JSON.stringify(L.map(function (x) { var w = way(x); return { key: x.key, uid: x.st.uid, to: x.r, name: x.st.name, tail: digits(x.phone).slice(-4), text: textOf(x, true), tpl: w === "ata" ? kind + "_" + x.r : "", vars: w === "ata" ? x.vars : null, sib: !!warnOk[x.key] }; })) };
    go.busy = true; draw(true);
    S.saveLesson(job).then(C.token).then(function (tok) { return C.call(setting().url, { job: id, token: tok }); }).then(function (r) {
      if (!r || r.error) throw new Error(r && r.error || "답이 없어요");
      var m = {}; r.rows.forEach(function (y) { m[y.key] = y; }); go.res = { rows: m, practice: r.practice, me: r.me }; go.busy = false;
      var p = Promise.resolve(); if (!r.practice && !r.me) L.forEach(function (x) { if (m[x.key] && m[x.key].ok) p = p.then(function () { return mark(x, m[x.key].way || "auto"); }); });
      draw(); return p;
    }).catch(function (e) { go.busy = false; go.sure = false; draw(true); U.toast("보냈는지 확인하지 못했어요. 다시 누르지 말고 발송 회사의 발송 내역을 먼저 봐 주세요 (" + e.message + ")"); });
  }

  /* ---------- 단톡방 ---------- */
  function roomText(c) {
    if (roomKind === "notice") { var n = notice(); return n ? noticeText(n, "s") : ""; }
    var w = A.weekOf(c.id); if (!w || w.today < 1) return "";
    var due = "", lit = 0; w.days.forEach(function (d) { d.sets.forEach(function (x) { lit++; if (!due || x.a.due > due) due = x.a.due; }); });
    var open = new Date(due) > new Date(), ld = ""; X.lectures.forEach(function (l) { if (l.dueAt && l.classIds.indexOf(c.id) >= 0 && w.days.some(function (d) { return d.sets.some(function (x) { return x.l && x.l.id === l.id; }); }) && l.dueAt > ld) ld = l.dueAt; });
    return "[김현석 국어] " + w.label + " 과제 안내\n" + (open ? (w.today <= w.days.length ? "오늘은 " + w.today + "일차예요. 아직 안 푼 지문이 있으면 앞 일차부터 한 지문씩 채워 주세요." : "아직 안 푼 지문이 있으면 오늘 마저 풀고 채점해 주세요.") + "\n\n· 과제 마감: " + when(due) + (ld && new Date(ld) > new Date() ? "\n· 강의 마감: " + when(ld) : "")
      : "마감은 " + when(due) + "에 지났어요. 아직 안 푼 지문이 있으면 지금 풀어도 채점돼요. 다음 수업 전까지 마저 풀어 주세요.") + "\n\n막히는 곳은 앱의 질문에 남겨 주세요.\n" + U.appUrl();
  }
  function names(t) { return A.active().filter(function (s) { return s.name.length >= 2 && t.indexOf(s.name) >= 0; }).map(function (s) { return s.name; }); }
  function rooms() { return classesOn().filter(function (c) { var n = notice(); return roomKind !== "notice" || !n || !n.classIds || !n.classIds.length || n.classIds.indexOf(c.id) >= 0; }); }
  function roomHtml() {
    var h = '<section class="ct-box">' + line("무엇을", pills("ctg", [["late", "과제 안내"], ["notice", "공지글"]], roomKind, "단톡방에 올릴 것")) + (roomKind === "notice" ? line("공지", '<div class="ct-notes">' + noticesOn().filter(function (n) { return !ad(n); }).map(function (n) { return '<button data-ctn="' + esc(n.id) + '" aria-pressed="' + (notice().id === n.id) + '"><b>' + esc(n.title) + '</b><small>' + esc(n.week || "") + '</small></button>'; }).join("") + '</div>') : "") + '</section>' +
      '<p class="small muted ct-how">단톡방은 모두가 보는 곳이라 밀린 학생 이름을 넣지 않았어요. 리포트와 상담은 한 학생의 내용이라 「골라 보내기」로 보내 주세요.</p>';
    var rs = rooms(); if (!rs.length) return h + '<div class="empty">수강 중인 학생이 있는 반이 없어요.</div>';
    return h + '<div class="ct-cards">' + rs.map(function (c) {
      var k = "room" + roomKind + c.id + (roomKind === "notice" && notice() ? notice().id : ""), t = drafts[k] != null ? drafts[k] : roomText(c), nm = names(t), l = log("room-" + c.id).filter(function (e) { return e.what === roomKind; }).slice(-1)[0];
      var late = roomKind === "late" ? A.active().filter(function (s) { return s.classIds.indexOf(c.id) >= 0 && A.status(s, c.id).behind; }).length : 0;
      return '<article class="ct-card cur"><header><b>' + esc(c.name) + '</b><span>' + (late ? "밀린 학생 " + late + "명(글에는 안 나와요)" : "") + '</span></header>' + (!t && drafts[k] == null ? '<p class="small muted">' + (roomKind === "notice" ? "보낼 공지를 골라 주세요." : "아직 시작한 과제가 없어요.") + '</p>' :
        '<label class="rs-sr" for="rm-' + c.id + '">' + esc(c.name) + ' 단톡방에 올릴 글</label><textarea id="rm-' + c.id + '" data-room-tx="' + esc(k) + '" rows="' + Math.min(14, t.split("\n").length + 2) + '">' + esc(t) + '</textarea><p class="warn" data-room-warn' + (nm.length ? "" : " hidden") + '>' + roomWarn(nm) + '</p>' +
        '<div class="rs-acts"><button class="btn primary" data-room-go="' + esc(c.id) + '" data-k="' + esc(k) + '">' + (shareable() ? "카카오톡으로 올리기" : "글 복사하기") + '</button>' + (l ? '<span class="small muted">마지막으로 올린 때 ' + U.fmtDate(l.at, true) + '</span>' : "") + '</div>') + '</article>';
    }).join("") + '</div>';
  }
  function roomWarn(nm) { return nm.length ? "학생 이름(" + esc(nm.join(", ")) + ")이 들어 있어요. 방에 있는 모두가 누가 밀렸는지 보게 돼요." : ""; }

  /* ---------- 연락처 ---------- */
  function telHtml() {
    var all = A.active(), dup = dups(), F = [["", "전체"], ["s", "학생 번호 없음"], ["p", "부모님 번호 없음"], ["x", "확인할 번호"]];
    function odd(s) { var a = digits(phone(s, "s")), b = digits(phone(s, "p")); return [a && !telOk(a) ? "학생 번호가 이상해요" : "", b && !telOk(b) ? "부모님 번호가 이상해요" : "", a && a === b ? "학생과 부모님 번호가 같아요" : a && dup[a].length > 1 || b && dup[b].length > 1 ? "다른 학생과 번호가 같아요" : ""].filter(Boolean).join(" · "); }
    function hit(s, f) { return f === "s" || f === "p" ? !phone(s, f) : f === "x" ? !!odd(s) : true; }
    var base = all.filter(function (s) { return !cls || s.classIds.indexOf(cls) >= 0; }), list = base.filter(function (s) { return hit(s, tel); }), cs = classesOn();
    var h = '<section class="ct-box">' + (cs.length > 1 ? line("반", pills("ctc", [["", "전체"]].concat(cs.map(function (c) { return [c.id, c.name]; })), cls, "반")) : "") + line("보기", pills("ctf", F.map(function (f) { return [f[0], f[1] + " " + base.filter(function (s) { return hit(s, f[0]); }).length]; }), tel, "번호 상태")) + '</section>';
    var miss = base.filter(function (s) { return !phone(s, "s") || !phone(s, "p"); });
    h += '<div class="rs-acts ct-tools">' + (miss.length ? '<button class="btn small" id="ct-ask">번호 적어 달라는 글 복사</button>' : "") + (list.length ? '<button class="btn small" id="ct-vcf">휴대폰 연락처 파일 만들기</button>' : "") + '</div>' + (list.length ? '<p class="small muted ct-how">연락처 파일을 휴대폰에서 열면 「강가온 부모님 · 금」처럼 이름이 붙어 저장돼요. 카카오톡에서 사람을 고를 때 헷갈리지 않아요.</p>' : "");
    if (!list.length) return h + '<div class="empty">' + (tel ? "여기에 들어가는 학생이 없어요." : "수강 중인 학생이 없어요.") + '</div>';
    return h + (cls ? cs.filter(function (c) { return c.id === cls; }) : cs).map(function (c) {
      var l = list.filter(function (s) { return s.classIds.indexOf(c.id) >= 0; }); if (!l.length) return "";
      return '<section><div class="rs-h"><h2>' + esc(c.name) + '</h2></div><div class="ct-tel"><div class="ct-tr hd" aria-hidden="true"><span>이름</span><span>학생 번호</span><span>부모님 번호</span><span></span></div>' + l.map(function (s) {
        var o = odd(s), e = edit === s.uid + c.id;
        function cell(r) { var v = phone(s, r); return e ? '<label><small>' + WHO[r] + '</small><input type="tel" inputmode="numeric" maxlength="13" id="tl-' + r + '" aria-label="' + esc(s.name + " " + WHO[r]) + ' 번호" value="' + esc(v) + '" placeholder="010-0000-0000"></label>' : '<span class="' + (v ? "" : "none") + '"><small>' + WHO[r] + '</small>' + esc(v || "없음") + '</span>'; }
        return '<div class="ct-tr"><b>' + esc(s.name) + '</b>' + cell("s") + cell("p") + '<span class="b">' + (e ? '<button class="btn small primary" data-tlsave="' + esc(s.uid) + '">저장</button><button class="btn small" data-tledit="">취소</button>' : '<button class="btn small" data-tledit="' + esc(s.uid + c.id) + '" aria-label="' + esc(s.name) + ' 번호 고치기">고치기</button>') + '</span>' + (o ? '<em>' + esc(o) + '</em>' : "") + '</div>';
      }).join("") + '</div></section>';
    }).join("");
  }
  function saveTel(uid) {
    var SU = KHS.signup, st = X.stu(uid), s = SU.tel($("#tl-s").value.trim()), p = SU.tel($("#tl-p").value.trim()), jobs = [];
    if (s && !telOk(s) || p && !telOk(p)) return U.toast("010으로 시작하는 휴대폰 번호를 끝까지 써 주세요"); if (s && s === p) return U.toast("학생과 부모님 번호가 같아요");
    if (p !== (st.parentPhone || "")) { st.parentPhone = p; jobs.push(S.saveUser(S.mode === "firebase" ? { uid: uid, parentPhone: p } : bare(st))); }
    if (s !== (info(uid).phone || "")) { var v = SU.values(st, X.infos[uid]); v.phone = s; var d = SU.toDoc(v, X.infos[uid], uid, "teacher", false); X.infos[uid] = d; jobs.push(S.saveView(d)); }
    edit = ""; Promise.all(jobs).then(function () { if (jobs.length) U.toast(st.name + " 학생 번호를 저장했어요"); draw(true); }, function (e) { U.toast("저장하지 못했어요: " + e.message); });
  }
  C.save = function (name, t) { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "text/vcard" })); a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a); U.toast("연락처 파일을 만들었어요. 다른 사람에게는 보내지 마세요"); };
  C.vcf = function (list) { // 휴대폰 연락처 파일(vCard 3.0)
    return list.map(function (s) { var c = s.classIds.map(function (k) { var n = X.cls(k).name, m = /\(([^)]+)\)/.exec(n); return m ? m[1] : n; }).join(","); return ["s", "p"].map(function (r) { var v = digits(phone(s, r)); return telOk(v) ? "BEGIN:VCARD\r\nVERSION:3.0\r\nN:;" + s.name + " " + WHO[r] + " · " + c.replace(/[,;]/g, " ") + ";;;\r\nFN:" + s.name + " " + WHO[r] + " · " + c.replace(/[,;]/g, " ") + "\r\nORG:김현석 국어\r\nTEL;TYPE=CELL:" + v + "\r\nEND:VCARD\r\n" : ""; }).join(""); }).join("");
  };

  /* ---------- 보낸 기록 ---------- */
  var HOW = { kakao: "카톡", copy: "복사", sms: "문자 창", ata: "알림톡", lms: "문자", auto: "한 번에" };
  function logHtml() {
    var l = []; X.contact.forEach(function (d) { if (d.kind !== "contactlog") return; d.log.forEach(function (e) { l.push({ e: e, uid: d.uid }); }); }); l.sort(function (a, b) { return a.e.at < b.e.at ? 1 : -1; });
    if (!l.length) return '<div class="empty">아직 보낸 기록이 없어요.</div>';
    var day = "", h = '<p class="small muted ct-how">카카오톡에서 정말 보냈는지는 앱이 알 수 없어요. 공유 창에서 넘겼거나 「붙여 넣었어요」를 누른 때를 적어 둔 기록이에요.</p>';
    l.slice(0, 200).forEach(function (x) {
      var d = U.fmtDate(x.e.at), room = /^room-/.test(x.uid), who = room ? X.cls(x.uid.slice(5)).name + " 단톡방" : X.stu(x.uid).name + " " + WHO[x.e.to]; if (d !== day) { h += (day ? "</div>" : "") + '<h2 class="sec-title">' + d + '</h2><div class="ct-log">'; day = d; }
      h += '<p><b>' + esc(who) + '</b><span>' + esc(room && x.e.what === "late" ? "과제 안내" : kname(x.e.what)) + (x.e.ref && x.e.what !== "notice" ? " · " + esc(x.e.ref) : "") + '</span><small>' + (HOW[x.e.how] || "") + " · " + esc(U.fmtDate(x.e.at, true).replace(d, "").trim()) + '</small></p>';
    });
    return h + '</div>';
  }

  /* ---------- 누르기 ---------- */
  function each(sel, f) { U.$$(sel, $("#root")).forEach(f); }
  function hook(name, f) { each("[data-" + name + "]", function (b) { b.onclick = function () { f(b.getAttribute("data-" + name), b); }; }); }
  function bind() {
    hook("ctp", function (v) { page = v; go = null; edit = ""; draw(); });
    hook("ctk", function (v) { kind = v; to = copy(DEF[v]); draw(true); });
    hook("ctr", function (v) { to[v] = to[v] ? 0 : 1; draw(true); });
    hook("ctc", function (v) { cls = v; edit = ""; draw(true); }); hook("ctd", function (v) { minDay = +v; draw(true); }); hook("cta", function (v) { area = v; draw(true); }); hook("ctn", function (v) { noteId = v; draw(true); });
    hook("ctw", function (v) { repWk = v; draw(true); });
    hook("ctg", function (v) { roomKind = v; draw(true); }); hook("ctf", function (v) { tel = v; edit = ""; draw(true); });
    if ($("#ct-day")) { $("#ct-day").onchange = function () { talk.day = this.value; }; $("#ct-time").onchange = function () { talk.time = this.value; }; $("#ct-how").oninput = function () { talk.how = this.value.trim(); }; }
    each("[data-ck]", function (b) { b.onchange = function () { picks[kind + b.getAttribute("data-ck")] = b.checked; draw(true); }; });
    if ($("#ct-all")) $("#ct-all").onclick = function () { var l = build(), all = l.every(on); l.forEach(function (x) { picks[kind + x.key] = !all; }); draw(true); };
    if ($("#ct-go")) $("#ct-go").onclick = function () {
      if (kind === "talk" && (!talk.day || !talk.time || !talk.how)) { U.toast("상담 날짜, 시간, 방법을 먼저 적어 주세요"); $(talk.day ? talk.time ? "#ct-how" : "#ct-time" : "#ct-day").focus(); return; }
      go = { keys: build().filter(on).map(function (x) { return x.key; }), done: {}, at: {}, prev: {}, open: {}, cur: "", auto: auto(), copied: "", sure: false }; draw(); window.scrollTo(0, 0);
    };
    if ($("#ct-back")) $("#ct-back").onclick = function () { go = null; picks = {}; draw(); };
    each("[data-ctx]", function (t) { t.oninput = function () { drafts[dkey(item(t.getAttribute("data-ctx")))] = t.value; go.copied = ""; go.sure = false; if ($("#ct-sure")) $("#ct-sure").checked = false; if ($("#ct-fire")) $("#ct-fire").disabled = true; }; t.onchange = function () { if (go && go.auto) draw(true); }; });
    hook("ctm", function (v) { go.auto = !!v; draw(); }); hook("ctopen", function (v) { go.open[v] = !go.open[v]; draw(true); }); hook("ctok", function (v) { warnOk[v] = 1; draw(true); }); hook("ctjump", function (v) { go.cur = v; go.copied = ""; draw(true); });
    hook("ctsend", send); hook("ctskip", function (v) { next(item(v), "skip"); });
    hook("ctsent", function (v) { var x = item(v); next(x, "copy"); if (go.cur) send(go.cur); });
    hook("ctsms", function (v) { var x = item(v), t = textOf(x); if (!guard(x)) return; C.sms("sms:" + digits(x.phone) + "?&body=" + encodeURIComponent(t)); next(x, "sms"); });
    hook("ctundo", function (v) { var x = item(v), at = go.at[v]; delete go.done[v]; go.cur = v; if (at) { delete go.at[v]; dropLog(x.st.uid, at); if (v in go.prev) { x.st.contactAt = go.prev[v]; S.saveUser(S.mode === "firebase" ? { uid: x.st.uid, contactAt: go.prev[v] } : bare(x.st)); } } draw(true); });
    hook("ctcmt", function (v) { var x = item(v); drafts[dkey(x)] = textOf(x).replace(/\s*$/, "") + "\n\n선생님 한마디: " + x.R.draft(x.st) + "\n"; draw(true); });
    if ($("#ct-sure")) $("#ct-sure").onchange = function () { go.sure = this.checked; draw(true); };
    if ($("#ct-fire")) $("#ct-fire").onclick = fire;
    each("[data-room-tx]", function (t) { t.oninput = function () { drafts[t.getAttribute("data-room-tx")] = t.value; var w = t.parentNode.querySelector("[data-room-warn]"), nm = names(t.value); w.hidden = !nm.length; w.innerHTML = roomWarn(nm); }; });
    hook("room-go", function (id) {
      var t = document.getElementById("rm-" + id).value.trim(); if (!t) return U.toast("내용을 써 주세요");
      function ok(how) { addLog("room-" + id, { at: new Date().toISOString(), what: roomKind, to: "", how: how, ref: "" }).then(function () { draw(true); }, function (e) { U.toast("기록을 저장하지 못했어요: " + e.message); }); }
      function cp() { U.copy(t).then(function (y) { U.toast(y ? "복사했어요. 단톡방에 붙여 넣으세요" : "복사하지 못했어요. 글을 길게 눌러 복사해 주세요"); if (y) ok("copy"); }); }
      if (shareable()) navigator.share({ text: t }).then(function () { ok("kakao"); }, function (e) { if (!e || e.name !== "AbortError") cp(); }); else cp();
    });
    hook("tledit", function (v) { edit = v; draw(true); if (v && $("#tl-s")) $("#tl-s").focus({ preventScroll: true }); }); hook("tlsave", saveTel);
    if ($("#ct-ask")) $("#ct-ask").onclick = function () { U.copy(KHS.signup.askText(U.appUrl())).then(function (ok) { U.toast(ok ? "글을 복사했어요. 카톡에 붙여 넣으세요" : "복사하지 못했어요"); }); };
    if ($("#ct-vcf")) $("#ct-vcf").onclick = function () { var l = A.active().filter(function (s) { return !cls || s.classIds.indexOf(cls) >= 0; }), t = C.vcf(l); if (!t) return U.toast("저장할 번호가 없어요"); C.save("김현석국어_연락처.vcf", t); };
  }
})();
