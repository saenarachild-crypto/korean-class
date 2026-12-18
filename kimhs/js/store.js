/* 데이터 계층: Firebase(실제) 또는 브라우저 저장(데모).
   화면 코드는 KHS.store의 함수만 부르고, 어느 쪽인지 신경 쓰지 않습니다. */
(function () {
  var cfg = window.KHS_CONFIG || {};
  var fb = cfg.firebase || {};
  var S = {};
  S.mode = fb.apiKey && fb.projectId ? "firebase" : "demo";

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nowIso() { return new Date().toISOString(); }
  function isTeacherEmail(email) {
    var list = cfg.teacherEmails || [];
    for (var i = 0; i < list.length; i++) if (list[i].toLowerCase() === String(email || "").toLowerCase()) return true;
    return false;
  }

  /* ---------------- 데모 모드 ---------------- */
  var DEMO_KEY = "khs-demo-v13";
  var mem = null;
  // 데모 데이터(실제 과제 + 가상 학생)는 데모일 때만 불러온다
  function loadDemoData() {
    if (window.KHS_DEMO_DATA && window.KHS_DEMO_LEC) return Promise.resolve();
    var v = (document.querySelector('script[src*="store.js"]') || {}).src || "", q = v.indexOf("?") >= 0 ? v.slice(v.indexOf("?")) : "";
    function one(src) {
      return new Promise(function (res) {
        var el = document.createElement("script"); el.src = src + q;
        el.onload = el.onerror = function () { res(); };
        document.head.appendChild(el);
      });
    }
    return Promise.all([window.KHS_DEMO_DATA ? null : one("js/demo-data.js"), window.KHS_DEMO_LEC ? null : one("js/demo-lec.js")]);
  }
  function weekLabel(iso) { var d = new Date(iso), m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return (m.getMonth() + 1) + "월 " + Math.ceil(m.getDate() / 7) + "주차"; }
  function seed() {
    var day = 24 * 3600 * 1000;
    var base = Date.now();
    function iso(offsetDays, h) { var d = new Date(base + offsetDays * day); d.setHours(h || 23, 0, 0, 0); return d.toISOString(); }
    var classes = [
      { id: "c1618", name: "1618 수능 국어반", academy: "", schedule: "온라인", order: 1, code: "KA27" },
      { id: "crussel", name: "분당 수능 국어반", academy: "", schedule: "온라인", order: 2, code: "KB27" },
      { id: "cnes", name: "네스 수능 국어반", academy: "", schedule: "온라인", order: 3, code: "KN27" },
      { id: "cyak", name: "약술 논술반", academy: "", schedule: "온라인", order: 4, code: "YS27" }
    ];
    var DD = window.KHS_DEMO_DATA || { assignments: [], submissions: [], students: [] };
    var users = [{ uid: "t1", name: "김현석", email: "teacher@demo", role: "teacher", status: "active", classIds: [] }];
    DD.students.forEach(function (st, i) { users.push({ uid: st.uid, name: st.name, role: "student", status: "active", classIds: st.classIds.slice(), parentPhone: i === 0 ? "010-0000-0001" : "", joinedAt: iso(-75, 20), consentAt: iso(-75, 20) }); });
    users.push({ uid: "s9", name: "문태오", email: "taeo@demo", role: "student", status: "pending", classIds: [], parentPhone: "", requestClass: "c1618" });
    users.push({ uid: "s10", name: "한지우", email: "jiwoo@demo", role: "student", status: "pending", classIds: [], parentPhone: "" });
    function relIso(r) { return new Date(new Date(new Date().setHours(12, 0, 0, 0)).getTime() + r * day).toISOString(); }
    // 실제 과제의 마감 시각(시·분)을 살리고 날짜만 오늘 기준으로 옮긴다
    var assignments = DD.assignments.map(function (a) {
      var o = JSON.parse(JSON.stringify(a)); o.due = relIso(a.due); o.week = weekLabel(o.due); return o;
    });
    var submissions = DD.submissions.map(function (x) {
      var o = JSON.parse(JSON.stringify(x)); o.id = o.aid + "_" + o.uid;
      o.attempts.forEach(function (t) { t.at = relIso(t.atRel); delete t.atRel; });
      if (o.doneRel != null) { o.doneAt = relIso(o.doneRel); delete o.doneRel; }
      if (o.attempts.length) o.updatedAt = o.attempts[o.attempts.length - 1].at;
      return o;
    });
    var W3 = "omr-2026-10-19-weekly-oct3";
    assignments.forEach(function (a) { if (a.id === W3) a.sol = { lid: "l4", times: { 1: 60, 2: 140, 3: 220, 4: 300, 5: 380, 6: 460, 7: 600, 8: 680, 9: 760, 10: 840 } }; });
    var A = ["c1618", "crussel", "cnes"], N = ["cyak"], ALL = ["c1618", "crussel", "cnes", "cyak"];
    var lectures = [
      { id: "l1", series: "개념 강의", order: 1, title: "1강 · 현대시 개념어 (화자·정서·태도)", classIds: A, videoUrl: "", minutes: 38, files: [{ name: "필기본 PDF", url: "#" }], note: "강의를 보며 필기본 빈칸을 채우세요.", at: iso(-6, 10),
        chapters: "00:00 도입 · 이번 강의 목표\n03:20 화자: 드러난 화자와 숨은 화자\n12:45 정서와 태도 구별\n24:10 관조·달관·체념\n31:30 기출 선지 적용" },
      { id: "l2", series: "개념 강의", order: 2, title: "2강 · 고전시가 개념어 (시상 전개)", classIds: A, videoUrl: "", minutes: 41, files: [{ name: "필기본 PDF", url: "#" }], note: "", at: iso(-3, 10) },
      { id: "l3", series: "개념 강의", order: 3, title: "3강 · 독서 지문 구조 읽기", classIds: A, videoUrl: "", minutes: 45, files: [], note: "", at: iso(-1, 10) },
      { id: "l4", series: "주간과제 해설", order: 1, title: "주간과제 10월 3주차 해설", classIds: A, videoUrl: "", minutes: 25, files: [], note: "채점을 끝낸 뒤에 보세요.", at: iso(-1, 12),
        chapters: "00:00 총평\n01:30 독서 1~5번\n09:40 문학 6~10번" },
      { id: "l5", series: "논술 기본 원리", order: 1, title: "1강 · 요약은 '주장+근거'만 남기기", classIds: N, videoUrl: "", minutes: 33, files: [{ name: "제시문 PDF", url: "#" }], note: "", at: iso(-4, 10) }
    ];
    var materials = [
      { id: "m1", kind: "교재", order: 1, title: "2027 수능 국어 개념 교재 1권", classIds: A, url: "#", note: "구글 드라이브 PDF", at: iso(-7, 10) },
      { id: "m2", kind: "교재", order: 2, title: "간쓸개 1권 (주간과제 지문)", classIds: A, url: "#", note: "", at: iso(-7, 10) },
      { id: "m3", kind: "양식", order: 1, title: "셀프해설지 양식", classIds: ALL, url: "#", note: "인쇄해서 써도 돼요.", at: iso(-7, 10), public: true },
      { id: "m6", kind: "양식", order: 2, title: "OMR 답안지 (인쇄용)", classIds: ALL, url: "#", note: "주간과제를 종이로 풀 때 쓰세요.", at: iso(-12, 10), public: true },
      { id: "m7", kind: "참고 자료", order: 2, title: "오답 선지의 6대 트릭 정리표", classIds: ALL, url: "#", note: "위치 왜곡 · 단정적 부정 · 귀속식 대립 왜곡 · 인과 조작 · 확인 불가 · 논리성 결함", at: iso(-20, 10), public: true },
      { id: "m4", kind: "교재", order: 1, title: "인문 논술 기본 원리 교재", classIds: N, url: "#", note: "", at: iso(-7, 10) },
      { id: "m5", kind: "참고 자료", order: 1, title: "2028 수능 국어 출제 범위 정리", classIds: ALL, url: "#", note: "화법과 작문 · 언어와 매체 선택 과목 범위와 EBS 연계 교재 목록", at: iso(-2, 10), public: true }
    ];
    var views = [
      { id: "lec_l1_s1", kind: "lec", ref: "l1", uid: "s1", count: 2, first: iso(-5, 20), last: iso(-4, 21), done: true, doneAt: iso(-4, 21), pct: 96, secs: 2210, pos: 2250, dur: 2280, days: (function () { var o = {}; o[iso(-4, 21).slice(0, 10)] = 1400; o[iso(-5, 20).slice(0, 10)] = 810; return o; })(),
        notes: [{ t: 780, text: "정서 = 감정, 태도 = 대상을 대하는 자세. 선지에서 섞어 냄", at: iso(-4, 21) }] },
      { id: "lec_l2_s1", kind: "lec", ref: "l2", uid: "s1", count: 1, first: iso(-2, 20), last: iso(-2, 20), done: false, pct: 41, secs: 1010, pos: 1012, dur: 2460, days: (function () { var o = {}; o[iso(-2, 20).slice(0, 10)] = 1010; return o; })() },
      { id: "lec_l1_s3", kind: "lec", ref: "l1", uid: "s3", count: 1, first: iso(-5, 22), last: iso(-5, 22), done: true, doneAt: iso(-5, 22) },
      { id: "mat_m1_s1", kind: "mat", ref: "m1", uid: "s1", count: 3, first: iso(-6, 19), last: iso(-1, 19) }
    ];
    // 문법 1강: 영상 파일 + 영상 속 문제 + 확인 문제. 가상 학생들의 시청 기록을 만든다(첫 학생은 직접 체험하도록 비워 둠)
    var LG = window.KHS_DEMO_LEC;
    if (LG) {
      var lg = JSON.parse(JSON.stringify(LG)); lg.id = "lg1"; lg.classIds = A; lg.at = iso(-5, 10); lg.order = 1;
      lectures.unshift(lg);
      var stus = users.filter(function (u) { return u.role === "student" && u.status === "active" && u.classIds.some(function (c) { return A.indexOf(c) >= 0; }); });
      stus.forEach(function (u, i) {
        if (i === 0 || i % 7 === 6) return;
        var kind = i % 5, D = 675, ck = {}, vq = null, vr = null;
        var hard = { 3: 1, 4: 1 }; // 구개음화·비음화가 어려운 반
        lg.checks.forEach(function (k, j) {
          if (kind === 2 && j > 2) return;
          var ok = kind === 1 ? (j % 3 === 0) : kind === 2 ? (j === 1) : !(hard[k.n] && (i + j) % 2 === 0);
          ck[k.n] = { pick: ok ? k.answer : (k.answer % 5) + 1, ok: ok, at: iso(-4 + (i % 3), 21), revealed: true };
        });
        var done = kind !== 2;
        if (done && kind !== 3) {
          var wrong = kind === 1 ? ["k1", "k2", "k3", "k4"] : kind === 4 ? [] : (i % 2 ? ["k1"] : ["k1", "k2"]);
          var picks = {}; lg.quiz.forEach(function (k) { picks[k.id] = wrong.indexOf(k.id) >= 0 ? (k.answer % 5) + 1 : k.answer; });
          vq = { picks: picks, score: lg.quiz.length - wrong.length, wrong: wrong, at: iso(kind === 1 ? -1 : -4, 22) };
          if (kind === 0 && wrong.length) { var rp = {}; wrong.forEach(function (w) { lg.quiz.forEach(function (k) { if (k.id === w) rp[w] = k.answer; }); }); vr = { picks: rp, score: wrong.length, wrong: [], at: iso(-1, 21) }; }
        }
        var pct = done ? 100 - (i % 4) : 45, secs = Math.round(D * pct / 100 * (kind === 2 ? 0.6 : 1.05));
        var dd = {}; dd[iso(-4 + (i % 3), 21).slice(0, 10)] = secs;
        views.push({ id: "lec_lg1_" + u.uid, kind: "lec", ref: "lg1", uid: u.uid, count: kind === 0 ? 2 : 1, first: iso(-4 + (i % 3), 20), last: iso(-4 + (i % 3), 21),
          done: done, doneAt: done ? iso(kind === 3 ? -5 : -4 + (i % 3), 21) : undefined, pct: pct, secs: secs, pos: done ? 0 : Math.round(D * 0.45), dur: D, max: done ? D : Math.round(D * 0.45), days: dd,
          checks: ck, quiz: vq || undefined, review: vr || undefined, rmax: kind === 2 ? 2 : kind === 1 ? 1 : 1.25,
          blocked: kind === 2 ? 9 : kind === 1 ? 2 : 0, away: kind === 2 ? 6 : i % 3,
          stuck: kind === 1 ? [{ t: 362, at: iso(-1, 21) }, { t: 401, at: iso(-1, 21) }, { t: 470, at: iso(-1, 21) }] : kind === 0 ? [{ t: 365, at: iso(-3, 21) }] : i % 4 === 1 ? [{ t: 470, at: iso(-2, 21) }] : [] });
      });
    }
    // 미니4회 고전시가: 예습 → 영상(판서 빈칸) → 정리·한 줄 쓰기·확인 문제. 첫 학생은 직접 체험하도록 비워 둔다
    var LG2 = window.KHS_DEMO_LEC2;
    if (LG2) {
      var m4 = JSON.parse(JSON.stringify(LG2)); m4.id = "lm4"; m4.slug = "mini4-lit2"; m4.classIds = A; m4.at = iso(-2, 18); m4.order = 2;
      lectures.unshift(m4);
      var WR = ["귀양객은 외딴섬에서 아는 사람 없이 괄시를 받고, 주인은 관가 때문에 억지로 귀양객을 맡아 신세를 한탄한다.",
                "귀양객은 외롭고 주인은 귀찮아한다.", "둘 다 불쌍하다.", "귀양객은 고립되어 괴롭고, 주인은 가난한데 손님을 떠맡아 억울해한다."];
      var stus2 = users.filter(function (u) { return u.role === "student" && u.status === "active" && u.classIds.some(function (c) { return A.indexOf(c) >= 0; }); });
      // 학생 유형: 0 성실(상) · 1 찍기·보충 안 함(하, 선생님 확인) · 2 힌트로 해결(중) · 3 보는 중 · 4 하였다가 보충 끝
      function ckrec(c, how, rush) {
        var wrongA = c.type === "blank" ? "모르겠음" : (c.answer % 4) + 1, tr = [];
        if (how === "first") tr = [{ a: c.type === "blank" ? c.answer : c.answer, ok: true, ms: 6000 }];
        else if (how === "hint") tr = [{ a: wrongA, ok: false, ms: rush ? 900 : 5000 }, { a: c.answer, ok: true, ms: 7000 }];
        else if (how === "rewind") tr = [{ a: wrongA, ok: false, ms: 4000 }, { a: "", ok: false, ms: 3000 }, { a: c.answer, ok: true, ms: 6000 }];
        else tr = [{ a: wrongA, ok: false, ms: rush ? 800 : 4000 }, { a: "", ok: false, ms: 1500 }, { a: "", ok: false, ms: 1200 }];
        return { tries: tr, solved: how, ok: tr[0].ok, rush: rush ? 1 : 0, rewound: how === "rewind" || how === "shown", revealed: true, at: iso(-3, 21) };
      }
      stus2.forEach(function (u, i) {
        if (i === 0 || i % 6 === 5) return;
        var kind = i % 5, D = 290, picks = {}, ck = {};
        m4.pre.items.forEach(function (it, j) { var ok = kind === 0 ? true : kind === 1 || kind === 4 ? j === 0 : kind === 2 ? j !== 1 : j === 2; picks[it.n] = ok ? it.answer : (it.answer % 5) + 1; });
        var pscore = m4.pre.items.filter(function (it) { return picks[it.n] === it.answer; }).length;
        var done = kind !== 3;
        var HOW = [["first", "first", "first", "first"], ["shown", "hint", "shown", "shown"], ["first", "hint", "rewind", "first"], ["first", "hint"], ["hint", "shown", "shown", "first"]][kind];
        m4.checks.forEach(function (c, j) { if (HOW[j]) ck[c.n] = ckrec(c, HOW[j], kind === 1 && j !== 1); });
        var vq = null, wr = null, fix;
        if (done) {
          var wrong = kind === 0 ? [] : kind === 1 ? ["k1", "k3", "k5"] : kind === 4 ? ["k2", "k5"] : ["k5"];
          var qp = {}; m4.quiz.forEach(function (k) { qp[k.id] = wrong.indexOf(k.id) >= 0 ? (k.answer % 5) + 1 : k.answer; });
          vq = { picks: qp, score: m4.quiz.length - wrong.length, wrong: wrong, at: iso(-3, 22) };
          var wt = kind === 0 ? WR[0] : kind === 1 ? WR[2] : kind === 2 ? WR[3] : WR[1];
          wr = { text: wt, at: iso(-3, 22), auto: KHS.lecGrade.writeCheck(m4.write, wt) };
          if (kind === 2) { wr.redo = true; wr.first = "귀양객은 외롭다."; }
          if (kind === 4) fix = { items: {}, done: true, at: iso(-2, 20), wrong: 0 };
        }
        var dd = {}; dd[iso(-3, 21).slice(0, 10)] = done ? 300 : 120;
        var vv = { id: "lec_lm4_" + u.uid, kind: "lec", ref: "lm4", uid: u.uid, count: 1, first: iso(-3, 20), last: iso(-3, 22),
          pre: { picks: picks, score: pscore, at: iso(-3, 20), secs: kind === 1 ? 25 : 140 }, done: done, doneAt: done ? iso(-3, 21) : undefined, pct: done ? 100 : 40, secs: done ? 300 : 120,
          pos: done ? 0 : 116, dur: D, max: done ? D : 116, days: dd, checks: ck, quiz: vq || undefined, write: wr || undefined,
          rmax: kind === 1 ? 2 : 1, blocked: kind === 1 ? 6 : 0, away: kind === 1 ? 5 : kind === 3 ? 4 : 0, stuck: kind === 2 ? [{ t: 175, at: iso(-3, 21) }] : [] };
        if (fix) { KHS.lecGrade.fixItems(m4, vv).forEach(function (it) { fix.items[it.key] = { watched: true, done: true, ok: true, tries: 1 }; }); vv.fix = fix; }
        views.push(vv);
      });
    }
    var questions = [
      { id: "q1", uid: "s1", name: "김하늘", classId: "c1618", refType: "assignment", refId: "omr-2026-10-19-weekly-oct3", refTitle: "주간과제 10월 3주차", qnum: "4", text: "4번에서 ③이 왜 틀린지 모르겠어요. 지문 3문단이랑 같은 말 아닌가요?", link: "", at: iso(-1, 22), status: "open" },
      { id: "q2", uid: "s3", name: "박서연", classId: "c1618", refType: "lecture", refId: "l1", refTitle: "1강 · 현대시 개념어 (화자·정서·태도)", qnum: "", text: "'관조적 태도'와 '달관적 태도'는 어떻게 구별하나요?", link: "", at: iso(-3, 21), status: "answered",
        answer: { text: "관조는 거리를 두고 바라보는 것, 달관은 거기서 더 나아가 세속의 일에 초연한 경지까지 간 것이에요. 선지에서 '달관'이 나오면 초월·체념의 근거가 시에 있는지 확인하세요.", tag: "개념", at: iso(-2, 9) }, faqId: "f1" }
    ];
    var faq = [
      { id: "f1", classIds: A, refTitle: "1강 · 현대시 개념어", q: "'관조적 태도'와 '달관적 태도'는 어떻게 구별하나요?", a: "관조는 거리를 두고 바라보는 것, 달관은 거기서 더 나아가 세속의 일에 초연한 경지까지 간 것이에요. 선지에서 '달관'이 나오면 초월·체념의 근거가 시에 있는지 확인하세요.", tag: "개념", at: iso(-2, 9) }
    ];
    var messages = [
      { id: "msg1", uid: "s2", from: "student", kind: "request", topic: "학습 방법", slots: "토요일 오후, 일요일 오전", text: "독서 지문을 읽는 데 시간이 너무 오래 걸려요. 상담 받고 싶어요.", at: iso(-2, 21) },
      { id: "msg2", uid: "s2", from: "teacher", kind: "msg", text: "도윤아, 토요일 오후 3시에 15분 통화하자. 지난주 주간과제 독서 파트 풀 때 걸린 시간을 문항별로 적어 와라.", at: iso(-1, 9) },
      { id: "msg3", uid: "s1", from: "student", kind: "msg", text: "선생님, 다음 주 과제 마감을 하루만 미룰 수 있을까요? 학교 시험이 있어요.", at: iso(0, 7) }
    ];
    var threads = [
      { uid: "s2", name: "이도윤", lastAt: iso(-1, 9), lastFrom: "teacher", teacherReadAt: iso(-1, 9), studentReadAt: iso(-2, 21), open: true },
      { uid: "s1", name: "김하늘", lastAt: iso(0, 7), lastFrom: "student", teacherReadAt: "", studentReadAt: iso(0, 7), open: false }
    ];
    var notes = [{ uid: "s2", text: "독서 1지문 평균 9분. 문단 요약 없이 선지부터 보는 습관. 2주 동안 문단 옆 한 줄 요약 숙제.", at: iso(-1, 9) }];
    function ymd(off) { var d = new Date(base + off * day); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    var notices = [
      { id: "n1", kind: "공지", week: "이번 주", title: "끝판왕 D-3 · D-2, 마지막 점검", body: "끝판 1·2회는 토요일 밤 11시까지\n끝판왕은 시험 보듯 60분 재고 풀기\n모르는 건 강의 안에서 바로 질문하기", cta: { label: "강의 보러 가기", url: "app.html" },
        theme: "dark", public: true, classIds: ALL, popup: true, start: ymd(-1), end: ymd(14), order: 1, at: iso(-1, 9) },
      { id: "n2", kind: "홍보", week: "겨울방학", title: "겨울방학 틀잡이, 지금 시작해요", body: "문학 개념어 · 독서 지문 읽기 · 문법 기초\n초대 코드를 받은 학생은 지금 가입하세요", cta: { label: "수강생 로그인", url: "app.html" },
        theme: "chrome", public: true, classIds: ALL, popup: false, start: ymd(-3), end: ymd(60), order: 2, at: iso(-3, 9) },
      { id: "n3", kind: "이벤트", week: "4주 챌린지", title: "셀프해설지 4주 챌린지", body: "4주 연속 셀프해설지를 빠짐없이 내면\n선생님이 만든 시크릿북을 드려요", cta: null,
        theme: "light", public: false, classIds: A, popup: false, start: ymd(-1), end: ymd(28), order: 3, at: iso(-1, 10) }
    ];
    [["n4", -7, "", "미니모의고사 매일 1회, 30분 재고 풀기", "월~금 하루 1회씩 30분 재고 풀기\n채점은 3번까지, 셀프해설지는 틀린 문항만\n금요일 밤 11시 마감"],
     ["n5", -14, "", "약술 논술 문법 특강 시작", "약술 논술반은 문법 1~5회를 이번 주 안에\n대학별 맞춤 회차는 토요일 수업 때 나눠 줘요"],
     ["n6", -21, "", "마침내 시뮬 20·21회는 실전처럼 80분", "두 회차 모두 실전처럼 80분\n선택 과목은 본인 과목만 채점"]].forEach(function (r, i) {
      notices.push({ id: r[0], kind: "공지", week: weekLabel(iso(r[1], 9)), title: r[3], body: r[4], cta: null, theme: "light", public: true, classIds: ALL, popup: false, start: ymd(r[1]), end: ymd(r[1] + 6), order: 10 + i, at: iso(r[1], 9) });
    });
    // 오프라인 반·수업 일지 (선생님만 봄)
    var offline = [
      { id: "o1618", name: "1618 화·일반", place: "1618학원", days: [2, 0], time: "19:00-22:00", linked: "c1618", order: 1, memo: "약 30명 · 주 2회 모두 수강" },
      { id: "orussel", name: "분당 수능 국어반", place: "분당 학원", days: [], time: "", linked: "crussel", order: 2, memo: "" },
      { id: "onesK", name: "네스 수능 국어반", place: "네스 학원", days: [], time: "", linked: "cnes", order: 3, memo: "1618 교재를 같이 쓰고 주요 지문만 수업" },
      { id: "oyak", name: "네스 약술 논술반", place: "네스 학원", days: [6], time: "18:00-21:00", linked: "cyak", order: 4, memo: "토요일 저녁" }
    ];
    var lessons = [
      { id: "ls1", oid: "o1618", date: iso(-2, 19).slice(0, 10), topic: "현대시 개념어 · 화자와 정서", homework: "미니모의고사 11월 2주차 1회", aid: "omr-2026-11-09-mini1", memo: "정예린 결석 · 다음 시간 보충", at: iso(-2, 22) },
      { id: "ls2", oid: "o1618", date: iso(-6, 19).slice(0, 10), topic: "고전시가 시상 전개", homework: "마침내 시뮬 23회", aid: "self-simul23", memo: "", at: iso(-6, 22) }
    ];
    // 논술 답안 과제 2개: 쓰기 → 제출 → 문장별 빨간펜 첨삭 → 돌려주기. 학생 답안은 모두 가상
    (function () {
      var P1 = [{ label: "제시문 (가)", text: "어떤 사람이 높은 성과를 냈다면 그것은 그가 노력했기 때문이라고 흔히 말한다. 그러나 노력할 수 있는 성실함과 집중력조차 타고난 기질과 자라난 환경에서 온다. 좋은 선생님을 만난 것, 공부에 방해받지 않는 방이 있었던 것은 본인이 고른 것이 아니다.\n그렇다면 성과의 상당 부분은 운에 빚지고 있으며, 그 보상을 온전히 개인의 몫으로 돌리는 것은 정당하지 않다." },
        { label: "제시문 (나)", text: "운이 작용한다는 사실이 노력의 가치를 없애지는 않는다. 같은 조건에서도 더 오래 버틴 사람이 더 멀리 간다. 사회가 노력에 보상하지 않는다면 사람들은 애쓸 이유를 잃고, 결국 모두가 나눌 몫도 줄어든다.\n보상은 노력을 이끌어 내는 장치이며, 장치로서의 정당성은 그것이 만들어 내는 결과에서 나온다." },
        { label: "제시문 (다)", text: "한 마을은 해마다 가장 많은 고기를 잡은 어부에게 가장 좋은 자리를 주었다. 몇 해가 지나자 좋은 자리를 받은 어부가 계속 가장 많이 잡았고, 다른 어부들은 더 이상 경쟁하지 않았다." }];
      var E1 = { id: "essay-demo-1", type: "essay", title: "인문 논술 1회 · 노력과 운", classIds: N, week: "", due: iso(3, 23), files: [], note: "제시문을 다 읽고 개요를 먼저 짠 뒤 쓰세요. 40분 안에 쓰는 연습입니다.",
        prompt: "제시문 (가)와 (나)의 관점을 비교하고, 이를 바탕으로 제시문 (다)의 마을이 겪은 문제를 평가하시오.", passages: P1, minChars: 600, maxChars: 800,
        rubric: [{ name: "논제 파악", pts: 30 }, { name: "제시문 이해·활용", pts: 30 }, { name: "논리 전개", pts: 25 }, { name: "표현·어법", pts: 15 }] };
      var E2 = { id: "essay-demo-0", type: "essay", title: "인문 논술 기본 · 요약 연습", classIds: N, week: "", due: iso(-4, 23), files: [], note: "",
        prompt: "제시문 (가)를 200자 안팎으로 요약하시오.", passages: [P1[0]], minChars: 150, maxChars: 250, rubric: [{ name: "핵심 주장", pts: 50 }, { name: "근거 정리", pts: 30 }, { name: "표현", pts: 20 }] };
      assignments.push(E1, E2);
      function sb(a, uid, o) { o.aid = a.id; o.uid = uid; o.id = a.id + "_" + uid; o.attempts = []; o.updatedAt = o.doneAt || o.draftAt; submissions.push(o); }
      var T7 = "제시문 (가)와 (나)는 모두 성과에 운이 작용한다는 점을 인정한다. 그러나 (가)는 그렇기 때문에 보상을 개인의 몫으로만 돌릴 수 없다고 보고, (나)는 운이 있더라도 보상이 노력을 이끌어 내므로 정당하다고 본다.\n즉 (가)는 보상의 근거를 원인에서 찾고 (나)는 결과에서 찾는다. 노력은 중요하다. 그래서 (나)가 더 옳다고 생각한다.\n(다)의 마을은 가장 많이 잡은 어부에게 좋은 자리를 주었다. 처음에는 노력에 대한 보상이었지만, 좋은 자리라는 운이 다음 해 성과를 결정하게 되었다. 이것은 (가)가 말한 운이 보상을 통해 커진 것이다. 또 다른 어부들이 경쟁을 멈춘 것은 (나)가 기대한 노력 유도 효과마저 사라진 것이다.\n따라서 (다)의 마을은 (가)의 관점에서도 (나)의 관점에서도 실패했다. 보상은 한 번 이긴 사람에게 쌓이지 않도록 해마다 자리를 다시 나누는 방식이어야 한다.";
      sb(E1, "s7", { done: true, doneAt: iso(-1, 22), essay: { text: T7, chars: T7.replace(/\n/g, "").length, at: iso(-1, 22) } });
      var T17 = "(가)는 성과가 운에서 온다고 하였고 (나)는 노력에서 온다고 하였다. 나는 (가)에 동의한다. 왜냐하면 환경은 스스로 고를 수 없기 때문이다. (다)의 마을은 좋은 자리를 준 것이 문제이다. 좋은 자리를 받은 어부가 계속 이겼기 때문이다. 그래서 다른 어부들이 경쟁을 안 했다. 마을은 자리를 추첨으로 정해야 한다. 그러면 모두가 공정하게 경쟁할 수 있다.\n결론적으로 운을 인정하는 사회가 필요하다. 운을 인정해야 진짜 공정이 이루어지기 때문이다. 노력만 강조하는 사회는 문제가 많다.";
      sb(E1, "s17", { done: true, doneAt: iso(0, 1), essay: { text: T17, chars: T17.replace(/\n/g, "").length, at: iso(0, 1) } });
      sb(E1, "s18", { done: false, draft: "제시문 (가)는 노력조차 기질과 환경에서 온다고 보며, ", draftAt: iso(-1, 21) });
      var T1 = "제시문 (가)는 성과가 노력의 결과라는 통념을 비판한다. 노력할 수 있는 성실함과 환경도 본인이 고른 것이 아니므로 성과에는 운이 많이 들어 있다. 그러니 보상을 개인이 다 가져야 한다는 생각은 옳지 않다. 결국 성과는 운이다.";
      sb(E2, "s1", { done: true, doneAt: iso(-5, 21), essay: { text: T1, chars: T1.length, at: iso(-5, 21) },
        feedback: { returned: true, at: iso(-3, 10), returnedAt: iso(-3, 10), score: 74, comment: "통념 → 반박 → 결론의 순서를 잘 잡았어요. 다만 마지막 문장이 원문보다 세게 나갔어요. 요약에서는 글쓴이가 한 말보다 넘치지도 모자라지도 않게 쓰는 게 핵심이에요.",
          rubric: [{ name: "핵심 주장", pts: 50, got: 38 }, { name: "근거 정리", pts: 30, got: 24 }, { name: "표현", pts: 20, got: 12 }],
          marks: [{ s: 0, q: "제시문 (가)는 성과가 노력의 결과라는 통념을 비판한다.", kind: "good", note: "글 전체의 틀(통념 비판)을 첫 문장에 잡았어요. 요약의 첫 문장은 늘 이렇게 시작하세요.", fix: "" },
            { s: 2, q: "그러니 보상을 개인이 다 가져야 한다는 생각은 옳지 않다.", kind: "expr", note: "'옳지 않다'는 내 판단처럼 읽혀요. 원문 말 그대로 '정당하지 않다'를 살리세요.", fix: "따라서 그 보상을 온전히 개인의 몫으로 돌리는 것은 정당하지 않다." },
            { s: 3, q: "결국 성과는 운이다.", kind: "logic", note: "원문은 '상당 부분'이 운에 빚지고 있다고 했어요. 전부 운이라고 하면 글쓴이의 주장을 넘어서요.", fix: "" }] } });
      sb(E2, "s7", { done: true, doneAt: iso(-5, 20), essay: { text: "성과에는 노력뿐 아니라 운이 작용한다. 성실함이나 환경도 개인이 고른 것이 아니기 때문이다. 따라서 성과에 대한 보상을 전부 개인의 몫으로 돌리는 것은 정당하지 않다.", chars: 88, at: iso(-5, 20) },
        feedback: { returned: true, at: iso(-3, 10), returnedAt: iso(-3, 10), score: 81, comment: "짧지만 정확해요. 150자 이상 써야 하니 '좋은 선생님·방해받지 않는 방' 같은 예를 한 줄로 묶어 넣어 보세요.", rubric: [{ name: "핵심 주장", pts: 50, got: 45 }, { name: "근거 정리", pts: 30, got: 20 }, { name: "표현", pts: 20, got: 16 }], marks: [] } });
      var T18 = "사람들은 높은 성과를 노력 덕분이라고 말한다. 하지만 노력할 수 있는 기질과 환경 역시 타고난 것이다. 그래서 성과의 상당 부분은 운 덕분이고 보상을 모두 개인이 갖는 것은 정당하지 않다.";
      sb(E2, "s18", { done: true, doneAt: iso(-4, 22), essay: { text: T18, chars: T18.length, at: iso(-4, 22) }, feedback: { returned: false, at: iso(-1, 9), score: "", comment: "", rubric: null,
        marks: [{ s: 1, q: "하지만 노력할 수 있는 기질과 환경 역시 타고난 것이다.", kind: "ground", note: "환경은 '타고난' 것이 아니라 '본인이 고르지 않은' 것이에요. 원문의 구분을 살리세요.", fix: "" }] } });
    })();
    return { offline: offline, lessons: lessons, notices: notices, classes: classes, users: users, assignments: assignments, submissions: submissions, lectures: lectures, materials: materials,
      views: views, questions: questions, faq: faq, messages: messages, threads: threads, notes: notes, session: null };
  }
  function load() { // 매번 저장소에서 다시 읽어 다른 탭의 변경을 덮어쓰지 않게 한다
    try { var raw = window.localStorage.getItem(DEMO_KEY); if (raw) mem = JSON.parse(raw); } catch (e) { /* 저장 불가: 메모리 사용 */ }
    if (!mem) { mem = seed(); persist(); }
    return mem;
  }
  function persist() { try { window.localStorage.setItem(DEMO_KEY, JSON.stringify(mem)); } catch (e) { /* 저장 불가: 메모리에만 */ } }
  function find(arr, k, v) { for (var i = 0; i < arr.length; i++) if (arr[i][k] === v) return arr[i]; return null; }
  function upsert(arr, k, obj) {
    for (var i = 0; i < arr.length; i++) if (arr[i][k] === obj[k]) { arr[i] = obj; return; }
    arr.push(obj);
  }
  var demoListeners = [];
  var demo = {
    init: function () { return loadDemoData().then(load); },
    initPublic: function () { return loadDemoData().then(load); },
    mediaUrl: function (path) { return Promise.resolve(path); },
    uploadMedia: function (file, onProg) { if (onProg) onProg(100); return Promise.resolve(URL.createObjectURL(file)); },
    onAuth: function (cb) { demoListeners.push(cb); var d = load(), q = /[?&]demo=([\w-]+)/.exec(location.search); // 데모: ?demo=학생uid 로 바로 들어가기
      if (q && find(d.users, "uid", q[1])) { d.session = q[1]; persist(); }
      cb(d.session ? clone(find(d.users, "uid", d.session)) : null); },
    demoLogin: function (uid) { var d = load(); d.session = uid; persist(); var u = clone(find(d.users, "uid", uid)); demoListeners.forEach(function (f) { f(u); }); return Promise.resolve(u); },
    signIn: function () { return Promise.reject(new Error("데모 모드에서는 아래에서 학생을 골라 들어가세요.")); },
    signOut: function () { var d = load(); d.session = null; persist(); demoListeners.forEach(function (f) { f(null); }); return Promise.resolve(); },
    resetDemo: function () { mem = seed(); persist(); return Promise.resolve(); },
    listClasses: function () { return Promise.resolve(clone(load().classes).sort(function (a, b) { return a.order - b.order; })); },
    saveClass: function (c) { upsert(load().classes, "id", clone(c)); persist(); return Promise.resolve(); },
    listUsers: function () { return Promise.resolve(clone(load().users.filter(function (u) { return u.role === "student"; }))); },
    saveUser: function (u) { upsert(load().users, "uid", clone(u)); persist(); return Promise.resolve(); },
    listAssignments: function (classIds) {
      var a = load().assignments.filter(function (x) {
        if (!classIds) return true;
        for (var i = 0; i < x.classIds.length; i++) if (classIds.indexOf(x.classIds[i]) >= 0) return true;
        return false;
      });
      return Promise.resolve(clone(a));
    },
    saveAssignment: function (a) { if (!a.id) a.id = "a" + Date.now(); upsert(load().assignments, "id", clone(a)); persist(); return Promise.resolve(a); },
    deleteAssignment: function (id) { var d = load(); d.assignments = d.assignments.filter(function (x) { return x.id !== id; }); persist(); return Promise.resolve(); },
    getSubmission: function (aid, uid) { return Promise.resolve(clone(find(load().submissions, "id", aid + "_" + uid))); },
    listSubmissionsFor: function (aid) { return Promise.resolve(clone(load().submissions.filter(function (s) { return s.aid === aid; }))); },
    listAllSubmissions: function () { return Promise.resolve(clone(load().submissions)); },
    listMySubmissions: function (uid) { return Promise.resolve(clone(load().submissions.filter(function (s) { return s.uid === uid; }))); },
    saveSubmission: function (s) { s.id = s.aid + "_" + s.uid; s.updatedAt = nowIso(); upsert(load().submissions, "id", clone(s)); persist(); return Promise.resolve(s); },
    updateMe: function (uid, fields) { var u = find(load().users, "uid", uid); for (var k in fields) u[k] = fields[k]; persist(); return Promise.resolve(); },
    // 초대 코드 → 반 (데모는 반 정보에서 바로 찾는다)
    getJoin: function (code) { var c = null; load().classes.forEach(function (x) { if ((x.code || "").toUpperCase() === code) c = x; }); return Promise.resolve(c ? { classId: c.id, name: c.name } : null); },
    saveJoin: function () { return Promise.resolve(); },
    deleteJoin: function () { return Promise.resolve(); },
    // 데모: 막 가입한 새 학생으로 들어가 보기
    demoNewStudent: function () { var d = load(), uid = "new" + Date.now(); d.users.push({ uid: uid, name: "", email: "new@demo", role: "student", status: "pending", classIds: [], parentPhone: "" }); persist(); return demo.demoLogin(uid); }
  };
  // 강의·자료·질문·상담: 같은 모양의 함수들
  function dList(name, pred) { return Promise.resolve(clone((load()[name] || []).filter(pred || function () { return true; }))); }
  function dSave(name, key, prefix) { return function (o) { if (!o[key]) o[key] = prefix + Date.now() + Math.floor(Math.random() * 1000); var d = load(); d[name] = d[name] || []; upsert(d[name], key, clone(o)); persist(); return Promise.resolve(o); }; }
  function dDel(name) { return function (id) { var d = load(); d[name] = d[name].filter(function (x) { return x.id !== id; }); persist(); return Promise.resolve(); }; }
  function inClasses(ids) { return function (x) { if (!ids) return true; for (var i = 0; i < x.classIds.length; i++) if (ids.indexOf(x.classIds[i]) >= 0) return true; return false; }; }
  function byUid(uid) { return function (x) { return x.uid === uid; }; }
  demo.listLectures = function (ids) { return dList("lectures", inClasses(ids)); };
  demo.saveLecture = dSave("lectures", "id", "l");
  demo.deleteLecture = dDel("lectures");
  demo.listMaterials = function (ids) { return dList("materials", inClasses(ids)); };
  demo.listHistory = function () { return dList("history"); };
  demo.saveHistory = function (list) { var d = load(); d.history = d.history || []; list.forEach(function (r) { upsert(d.history, "id", clone(r)); }); persist(); return Promise.resolve(); };
  demo.listOffline = function () { return dList("offline"); };
  demo.saveOffline = dSave("offline", "id", "o");
  demo.deleteOffline = dDel("offline");
  demo.listLessons = function () { return dList("lessons"); };
  demo.saveLesson = dSave("lessons", "id", "ls");
  demo.deleteLesson = dDel("lessons");
  demo.saveMaterial = dSave("materials", "id", "m");
  demo.deleteMaterial = dDel("materials");
  demo.saveView = function (v) { v.id = v.kind + "_" + v.ref + "_" + v.uid; return dSave("views", "id", "v")(v); };
  demo.saveWriteFeedback = function (v, fb) { v.write = v.write || {}; v.write.fb = fb; return demo.saveView(v); };
  demo.listMyViews = function (uid) { return dList("views", byUid(uid)); };
  demo.listAllViews = function () { return dList("views"); };
  demo.saveQuestion = dSave("questions", "id", "q");
  demo.listMyQuestions = function (uid) { return dList("questions", byUid(uid)); };
  demo.listAllQuestions = function () { return dList("questions"); };
  demo.listFaq = function (ids) { return dList("faq", inClasses(ids)); };
  demo.saveFaq = dSave("faq", "id", "f");
  demo.deleteFaq = dDel("faq");
  demo.sendMessage = dSave("messages", "id", "msg");
  demo.listMessages = function (uid) { return dList("messages", byUid(uid)); };
  demo.listAllMessages = function () { return dList("messages"); };
  demo.getThread = function (uid) { return dList("threads", byUid(uid)).then(function (a) { return a[0] || null; }); };
  demo.listThreads = function () { return dList("threads"); };
  demo.saveThread = function (t) { var d = load(); var cur = find(d.threads, "uid", t.uid) || {}; for (var k in t) cur[k] = t[k]; upsert(d.threads, "uid", clone(cur)); persist(); return Promise.resolve(cur); };
  demo.getNote = function (uid) { return dList("notes", byUid(uid)).then(function (a) { return a[0] || null; }); };
  demo.saveNote = dSave("notes", "uid", "n");
  demo.listPublicNotices = function () { return dList("notices", function (n) { return n.public; }); };
  demo.listPublicMaterials = function () { return dList("materials", function (m) { return m.public; }); };
  demo.listNotices = function (ids) { return dList("notices", function (n) { return n.public || inClasses(ids)(n); }); };
  demo.listAllNotices = function () { return dList("notices"); };
  demo.saveNotice = dSave("notices", "id", "n");
  demo.deleteNotice = dDel("notices");

  /* ---------------- Firebase 모드 ---------------- */
  var fire = (function () {
    var app, auth, db;
    function loadScript(src) {
      return new Promise(function (res, rej) {
        var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("Firebase를 불러오지 못했어요: " + src)); };
        document.head.appendChild(s);
      });
    }
    var V = "10.12.5";
    function col(name) { return db.collection(name); }
    function byClasses(name, ids) {
      if (!ids) return docs(col(name));
      if (!ids.length) return Promise.resolve([]);
      return docs(col(name).where("classIds", "array-contains-any", ids.slice(0, 10)));
    }
    function saveAuto(name, o) { var ref = o.id ? col(name).doc(o.id) : col(name).doc(); o.id = ref.id; return ref.set(o).then(function () { return o; }); }
    function docs(q) { return q.get().then(function (snap) { var out = []; snap.forEach(function (d) { var o = d.data(); o.id = o.id || d.id; out.push(o); }); return out; }); }
    return {
      // 강의 영상: 저장소 경로(lectures/…)면 로그인한 수강생 권한으로 재생 주소를 받아 온다. 이미 주소면 그대로.
      mediaUrl: function (path) {
        if (!path || /^(https?:|data:|blob:)/.test(path) || !/^(lectures\/|gs:\/\/)/.test(path)) return Promise.resolve(path);
        var base = "https://www.gstatic.com/firebasejs/" + V + "/";
        return (firebase.storage ? Promise.resolve() : loadScript(base + "firebase-storage-compat.js"))
          .then(function () { var st = firebase.storage(); return (/^gs:/.test(path) ? st.refFromURL(path) : st.ref(path)).getDownloadURL(); });
      },
      // 선생님이 강의 영상을 저장소(lectures/)에 올린다. 진행률(0~100)을 알려 주고, 저장소 경로를 돌려준다
      uploadMedia: function (file, onProg) {
        var base = "https://www.gstatic.com/firebasejs/" + V + "/";
        return (firebase.storage ? Promise.resolve() : loadScript(base + "firebase-storage-compat.js")).then(function () {
          var d = new Date(), stamp = d.getFullYear() + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2) + "-" + ("0" + d.getHours()).slice(-2) + ("0" + d.getMinutes()).slice(-2);
          var name = file.name.replace(/[^0-9A-Za-z가-힣._-]+/g, "_");
          var path = "lectures/" + stamp + "-" + name;
          return new Promise(function (res, rej) {
            var task = firebase.storage().ref(path).put(file, { contentType: "video/mp4", cacheControl: "private, max-age=86400" });
            task.on("state_changed", function (s) { if (onProg && s.totalBytes) onProg(Math.floor(s.bytesTransferred / s.totalBytes * 100)); }, rej, function () { res(path); });
          });
        });
      },
      initPublic: function () { // 홈페이지: 로그인 없이 공개 공지만 읽는다
        var base = "https://www.gstatic.com/firebasejs/" + V + "/";
        return loadScript(base + "firebase-app-compat.js")
          .then(function () { return loadScript(base + "firebase-firestore-compat.js"); })
          .then(function () { app = firebase.apps.length ? firebase.app() : firebase.initializeApp(fb); db = firebase.firestore(); });
      },
      init: function () {
        var base = "https://www.gstatic.com/firebasejs/" + V + "/";
        return loadScript(base + "firebase-app-compat.js")
          .then(function () { return loadScript(base + "firebase-auth-compat.js"); })
          .then(function () { return loadScript(base + "firebase-firestore-compat.js"); })
          .then(function () { app = firebase.initializeApp(fb); auth = firebase.auth(); db = firebase.firestore(); });
      },
      onAuth: function (cb) {
        auth.onAuthStateChanged(function (fu) {
          if (!fu) { cb(null); return; }
          var ref = col("users").doc(fu.uid);
          ref.get().then(function (snap) {
            if (snap.exists) { var u = snap.data(); u.uid = fu.uid; cb(u); return; }
            var teacher = isTeacherEmail(fu.email);
            var nu = { uid: fu.uid, name: fu.displayName || "", email: fu.email || "", role: teacher ? "teacher" : "student",
              status: teacher ? "active" : "pending", classIds: [], parentPhone: "", createdAt: nowIso() };
            return ref.set(nu).then(function () { cb(nu); });
          }).catch(function (e) { cb({ uid: fu.uid, error: String(e.message || e) }); });
        });
      },
      signIn: function () {
        var p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
        return auth.signInWithPopup(p).catch(function (e) {
          var c = e && e.code || "";
          if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return null;
          if (c === "auth/popup-blocked") throw new Error("로그인 창이 막혔어요. 브라우저에서 팝업을 허용한 뒤 다시 눌러 주세요.");
          if (c === "auth/operation-not-supported-in-this-environment" || c === "auth/web-storage-unsupported") throw new Error("이 브라우저에서는 구글 로그인이 안 돼요. 사파리나 크롬으로 열어 주세요.");
          throw new Error("로그인하지 못했어요 (" + (c || e.message) + ")");
        });
      },
      signOut: function () { return auth.signOut(); },
      demoLogin: function () { return Promise.reject(new Error("실제 모드입니다.")); },
      resetDemo: function () { return Promise.resolve(); },
      listClasses: function () { return docs(col("classes")).then(function (a) { return a.sort(function (x, y) { return (x.order || 0) - (y.order || 0); }); }); },
      saveClass: function (c) { return col("classes").doc(c.id).set(c); },
      listUsers: function () { return docs(col("users").where("role", "==", "student")); },
      saveUser: function (u) { return col("users").doc(u.uid).set(u, { merge: true }); },
      listAssignments: function (classIds) {
        if (!classIds) return docs(col("assignments"));
        if (!classIds.length) return Promise.resolve([]);
        return docs(col("assignments").where("classIds", "array-contains-any", classIds.slice(0, 10)));
      },
      saveAssignment: function (a) { var ref = a.id ? col("assignments").doc(a.id) : col("assignments").doc(); a.id = ref.id; return ref.set(a).then(function () { return a; }); },
      deleteAssignment: function (id) { return col("assignments").doc(id).delete(); },
      getSubmission: function (aid, uid) { return col("submissions").doc(aid + "_" + uid).get().then(function (s) { return s.exists ? s.data() : null; }); },
      listSubmissionsFor: function (aid) { return docs(col("submissions").where("aid", "==", aid)); },
      listAllSubmissions: function () { return docs(col("submissions")); },
      listMySubmissions: function (uid) { return docs(col("submissions").where("uid", "==", uid)); },
      saveSubmission: function (s) { s.id = s.aid + "_" + s.uid; s.updatedAt = nowIso(); return col("submissions").doc(s.id).set(s).then(function () { return s; }); },
      updateMe: function (uid, fields) { return col("users").doc(uid).set(fields, { merge: true }); },
      getJoin: function (code) { return col("joins").doc(code).get().then(function (d) { return d.exists ? d.data() : null; }, function () { return null; }); },
      saveJoin: function (code, o) { return col("joins").doc(code).set(o); },
      deleteJoin: function (code) { return col("joins").doc(code).delete(); },
      listLectures: function (ids) { return byClasses("lectures", ids); },
      saveLecture: function (o) { return saveAuto("lectures", o); },
      deleteLecture: function (id) { return col("lectures").doc(id).delete(); },
      listMaterials: function (ids) { return byClasses("materials", ids); },
      listHistory: function () { return docs(col("history")); },
      saveHistory: function (list) { // 400건씩 나눠 한 번에 저장
        var chunks = []; for (var i = 0; i < list.length; i += 400) chunks.push(list.slice(i, i + 400));
        return chunks.reduce(function (p, ch) { return p.then(function () { var b = db.batch(); ch.forEach(function (r) { b.set(col("history").doc(r.id), r); }); return b.commit(); }); }, Promise.resolve());
      },
      listOffline: function () { return docs(col("offline")); },
      saveOffline: function (o) { return saveAuto("offline", o); },
      deleteOffline: function (id) { return col("offline").doc(id).delete(); },
      listLessons: function () { return docs(col("lessons")); },
      saveLesson: function (o) { return saveAuto("lessons", o); },
      deleteLesson: function (id) { return col("lessons").doc(id).delete(); },
      saveMaterial: function (o) { return saveAuto("materials", o); },
      deleteMaterial: function (id) { return col("materials").doc(id).delete(); },
      // 선생님 한마디(write.fb)는 학생 쪽에서 보내지 않고 합쳐 쓰기로 저장 (선생님이 그 사이 남긴 한마디를 지우지 않게)
      saveView: function (v) {
        v.id = v.kind + "_" + v.ref + "_" + v.uid;
        var out = {}; Object.keys(v).forEach(function (k) { if (v[k] !== undefined) out[k] = v[k]; });
        if (out.write) { var w = {}; Object.keys(out.write).forEach(function (k) { if (k !== "fb") w[k] = out.write[k]; }); out.write = w; }
        return col("views").doc(v.id).set(out, { merge: true }).then(function () { return v; });
      },
      // 선생님 한마디만 덧붙인다(학생이 그 사이 저장한 시청 기록을 덮지 않게)
      saveWriteFeedback: function (v, fb) { v.write = v.write || {}; v.write.fb = fb; return col("views").doc(v.id || (v.kind + "_" + v.ref + "_" + v.uid)).update({ "write.fb": fb }).then(function () { return v; }); },
      listMyViews: function (uid) { return docs(col("views").where("uid", "==", uid)); },
      listAllViews: function () { return docs(col("views")); },
      saveQuestion: function (o) { return saveAuto("questions", o); },
      listMyQuestions: function (uid) { return docs(col("questions").where("uid", "==", uid)); },
      listAllQuestions: function () { return docs(col("questions")); },
      listFaq: function (ids) { return byClasses("faq", ids); },
      saveFaq: function (o) { return saveAuto("faq", o); },
      deleteFaq: function (id) { return col("faq").doc(id).delete(); },
      sendMessage: function (o) { return saveAuto("messages", o); },
      listMessages: function (uid) { return docs(col("messages").where("uid", "==", uid)); },
      listAllMessages: function () { return docs(col("messages")); },
      getThread: function (uid) { return col("threads").doc(uid).get().then(function (d) { return d.exists ? d.data() : null; }); },
      listThreads: function () { return docs(col("threads")); },
      saveThread: function (t) { return col("threads").doc(t.uid).set(t, { merge: true }).then(function () { return t; }); },
      getNote: function (uid) { return col("notes").doc(uid).get().then(function (d) { return d.exists ? d.data() : null; }); },
      saveNote: function (n) { return col("notes").doc(n.uid).set(n).then(function () { return n; }); },
      listPublicNotices: function () { return docs(col("notices").where("public", "==", true)); },
      listPublicMaterials: function () { return docs(col("materials").where("public", "==", true)); },
      listNotices: function (ids) {
        return Promise.all([docs(col("notices").where("public", "==", true)), byClasses("notices", ids)]).then(function (r) {
          var seen = {}, out = []; r[0].concat(r[1]).forEach(function (n) { if (!seen[n.id]) { seen[n.id] = 1; out.push(n); } }); return out;
        });
      },
      listAllNotices: function () { return docs(col("notices")); },
      saveNotice: function (o) { return saveAuto("notices", o); },
      deleteNotice: function (id) { return col("notices").doc(id).delete(); }
    };
  })();

  var impl = S.mode === "firebase" ? fire : demo;
  for (var k in impl) if (impl.hasOwnProperty(k)) S[k] = impl[k];
  window.KHS = window.KHS || {};
  window.KHS.store = S;
})();
