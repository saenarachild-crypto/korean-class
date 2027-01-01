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
  var DEMO_KEY = "khs-demo-v14";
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

      // 대학별 틀 연습 과제 (한양대형 · 중앙대형). 제시문·답안은 형식 연습용으로 새로 쓴 글
      var HYP = [{"label":"제시문 (가)","text":"경쟁이 공정하려면 모두가 같은 규칙을 따르는 것만으로는 부족하다. 출발선이 다르면 같은 규칙은 오히려 앞선 사람의 이익을 굳힌다. 그래서 공정한 경쟁은 규칙의 평등과 함께 기회의 평등을 요구한다.\n기회의 평등이란 누구든 노력하면 닿을 수 있는 거리에 목표가 놓여 있는 상태를 말한다."},{"label":"제시문 (나)","text":"어떤 사회도 모든 사람의 출발선을 똑같이 맞출 수는 없다. 출발선을 맞추겠다며 결과를 조정하기 시작하면, 경쟁은 더 이상 실력을 가리는 장치가 아니라 나눠 주기의 절차가 된다.\n공정은 결과가 아니라 절차에 있다. 누구에게나 같은 규칙이 적용되고, 그 규칙이 미리 알려져 있으며, 심판이 어느 편도 들지 않는다면 그 경쟁은 공정하다."},{"label":"제시문 (다)","text":"어느 고등학교 육상부의 한 코치는 대회 선발전을 앞두고, 학원 훈련을 받을 수 없는 학생들을 위해 두 달 동안 방과 후 무료 훈련을 열었다. 그리고 선발은 선발전 기록 하나로만 했다.\n같은 학교의 윤 코치는 따로 훈련을 열지 않는 대신, 선발전 기록에 '가정 형편 점수'를 더해 주었다. 이렇게 뽑힌 학생 가운데 한 명은 \"내 기록으로 뽑힌 게 아니라서 대회에 나가는 게 부끄럽다\"고 말했다."}];
      var EH = { id: "essay-demo-hy", type: "essay", form: "hanyang", timeMin: 90, title: "한양대형 1회 · 공정한 경쟁", classIds: N, week: "", due: iso(5, 23), files: [], note: "실전처럼 90분을 재고 쓰세요. 개념 → 사례 평가 → 사회적 시사점 순서를 지키세요.",
        prompt: "(가)와 (나)를 종합하여 '공정한 경쟁'이 갖춰야 할 조건을 밝히고, 그 기준으로 (다)의 두 코치의 선택을 평가하시오. 이어서 이러한 논의가 우리 사회의 입시나 채용 제도에 주는 시사점을 논술하시오.",
        passages: HYP, minChars: 1100, maxChars: 1300, target: 1200,
        rubric: [{ name: "제시문 종합·개념 정리", pts: 30 }, { name: "사례 분석·평가", pts: 30 }, { name: "사회적 함의·해결 방안", pts: 25 }, { name: "구성·표현", pts: 15 }] };
      var CAP = [{"label":"제시문 (가)","text":"기술은 도구일 뿐이다. 칼이 요리에 쓰이든 사람을 해치는 데 쓰이든 그것은 칼의 책임이 아니다. 기술을 둘러싼 문제는 언제나 그것을 쓰는 사람의 문제이다."},{"label":"제시문 (나)","text":"도구는 쓰는 사람의 손을 바꾼다. 계산기를 오래 쓴 사람은 암산을 덜 하게 되고, 지도 앱에 익숙한 사람은 길을 외우지 않는다. 기술은 우리가 무엇을 할 수 있는지만이 아니라 무엇을 하지 않게 되는지도 정한다."},{"label":"제시문 (다)","text":"마을에 처음 시계탑이 세워지자 사람들은 해를 보고 일하던 습관을 버렸다. 종이 울리면 일하고 종이 울리면 쉬었다. 사람들은 더 부지런해졌다고 말했지만, 언제 쉴지를 스스로 정하는 일은 사라졌다."},{"label":"제시문 (라)","text":"판단을 기계에 맡기는 일이 늘수록 우리는 그 판단의 근거를 묻지 않게 된다. 책임은 판단한 자에게 있어야 하는데, 근거를 모르는 사람은 판단의 주인이 될 수 없다."},{"label":"제시문 (마)","text":"한 병원은 진료 순서를 정하는 프로그램을 들였다. 프로그램은 대기 시간을 줄였고 환자들의 불만도 줄었다. 그러나 왜 어떤 환자가 먼저 불렸는지 묻자, 직원들은 \"프로그램이 그렇게 정했다\"고만 답했다."},{"label":"제시문 (바)","text":"옛 장인은 도구를 고칠 줄 알았다. 고칠 줄 안다는 것은 도구가 어떻게 움직이는지 안다는 뜻이고, 그래서 장인은 도구에 끌려가지 않았다."}];
      var EC = { id: "essay-demo-cau", type: "essay", form: "cau", timeMin: 120, title: "중앙대형 1회 · 기술과 판단", classIds: N, week: "", due: iso(-2, 23), files: [], note: "문항마다 정해진 글자 수를 꼭 지키세요. 제시문 문장을 그대로 옮기지 마세요.",
        passages: CAP, questions: [
          { prompt: "(가)~(다)를 기술을 바라보는 관점에 따라 두 입장으로 나누어 설명하시오.", min: 550, max: 570, pts: 40 },
          { prompt: "(라)의 관점에서 (마)의 병원이 맞은 문제를 평가하고, (나)를 활용하여 그 원인을 설명하시오.", min: 550, max: 570, pts: 40 },
          { prompt: "(바)와 (라)의 공통점과 차이점을 밝히고, 이를 바탕으로 (마)의 직원에게 필요한 태도를 제시하시오.", min: 330, max: 350, pts: 20 }],
        rubric: [{ name: "1번 문항", pts: 40 }, { name: "2번 문항", pts: 40 }, { name: "3번 문항", pts: 20 }] };
      assignments.push(EH, EC);
      var HY17 = "(가)와 (나)는 공정한 경쟁의 조건을 서로 다른 곳에서 찾는다. (가)는 출발선이 다르면 같은 규칙이 앞선 사람의 이익을 굳힌다고 보고, 규칙의 평등에 더해 기회의 평등을 요구한다. 반면 (나)는 출발선을 완전히 맞출 수 없다는 현실을 들어, 결과를 조정하는 순간 경쟁이 나눠 주기의 절차로 바뀐다고 경계한다. 두 입장을 종합하면 공정한 경쟁은 두 가지 조건을 함께 갖춰야 한다. 첫째, 경쟁에 들어서기 전에 누구나 노력으로 닿을 수 있도록 준비의 기회가 열려 있어야 한다. 둘째, 경쟁이 시작된 뒤에는 미리 알려진 같은 규칙으로 결과를 가려야 한다. 두 조건은 서로를 보완한다. 기회의 평등이 없는 절차는 형식에 그치고, 절차의 공정이 없는 기회 보장은 결과의 나눠 주기로 흐른다. 즉 공정은 출발 이전의 기회에서는 (가)를, 경쟁 안의 절차에서는 (나)를 따를 때 이루어진다.\n이 기준으로 보면 한 코치의 선택은 공정한 경쟁에 가깝다. 한 코치는 학원 훈련을 받을 수 없는 학생들에게 두 달 동안 무료 훈련을 열어 준비의 기회를 넓혔고, 선발은 기록 하나로만 했다. 기회는 출발 전에 보완하고 결과는 같은 규칙으로 가렸으므로 두 조건을 모두 충족한다. 반면 윤 코치는 준비의 기회는 그대로 둔 채 선발 기록에 가정 형편 점수를 더했다. 이는 (가)가 말한 기회의 평등을 실현한 것이 아니라 (나)가 경계한 결과의 조정에 해당한다. 그 결과 선발된 학생조차 자신의 실력으로 뽑히지 않았다며 부끄러워했다. 경쟁의 결과가 실력을 보여 주지 못하면 승자도 자신의 자리를 떳떳하게 여기지 못하는 것이다. 더구나 윤 코치의 방식은 훈련 기회를 얻지 못한 학생들의 실력을 끌어올리지 못했으므로, 대회에서 그 학생들이 겪을 어려움도 그대로 남는다. 결국 윤 코치의 선택은 격차를 줄인 것이 아니라 격차를 보이지 않게 가린 것에 가깝다.\n이러한 논의는 우리 사회의 입시와 채용 제도에도 시사점을 준다. 지역이나 가정 형편에 따른 격차를 줄이려는 제도는 필요하지만, 그것이 시험 점수에 가산점을 더하는 방식에 머물면 윤 코치의 경우처럼 결과에 대한 신뢰를 잃게 된다. 따라서 격차를 줄이는 노력은 무료 강좌나 학습 지원처럼 경쟁 이전의 준비 단계에 집중해야 하고, 선발의 기준은 누구에게나 같고 미리 알려진 것이어야 한다. 공정한 경쟁은 모두를 같은 자리에 세우는 것이 아니라, 누구나 그 자리까지 걸어갈 수 있게 하는 데서 시작된다.";
      sb(EH, "s17", { done: true, doneAt: iso(0, 0), essay: { answers: [{ text: HY17, chars: HY17.replace(/\n/g, "").length }], text: HY17, chars: HY17.replace(/\n/g, "").length, at: iso(0, 0) } });
      sb(EH, "s7", { done: false, drafts: ["(가)와 (나)는 모두 공정한 경쟁을 말하지만, (가)는 출발선의 차이를, (나)는 절차의 동일성을 더 중요하게 본다. "], draftAt: iso(-1, 23) });
      var C1 = {"answers":[{"text":"(가)~(다)는 기술을 바라보는 관점에 따라 크게 두 입장으로 나뉜다. (가)는 기술을 가치 중립적인 도구로 보는 입장이다. (가)에 따르면 칼이 요리에 쓰이든 해치는 데 쓰이든 칼의 책임이 아니듯, 기술로 생기는 문제는 언제나 그것을 쓰는 사람의 문제이다. 이 입장에서 기술은 사람의 의도를 실현하는 수단일 뿐 사람을 바꾸지 않는다. 반면 (나)와 (다)는 기술이 쓰는 사람을 바꾼다는 입장이다. (나)는 계산기를 오래 쓴 사람이 암산을 덜 하고 지도 앱에 익숙한 사람이 길을 외우지 않는 예를 들어, 기술이 우리가 무엇을 하지 않게 되는지까지 정한다고 본다. (다)는 시계탑이 세워진 뒤 마을 사람들이 종소리에 맞춰 일하고 쉬게 되면서 언제 쉴지를 스스로 정하는 일이 사라진 모습을 보여 준다. 시계탑은 누구의 의도와도 상관없이 모든 사람의 하루를 같은 틀에 맞추었다. 이는 기술이 개인의 능력뿐 아니라 공동체의 생활 방식과 시간 감각까지 바꾼 사례이다. 따라서 (가)는 기술의 책임을 사용자에게 두는 도구적 관점이고, (나)와 (다)는 기술이 사용자의 행동과 판단을 형성한다는 관점이다.","chars":555},{"text":"(라)는 판단을 기계에 맡길수록 사람들이 판단의 근거를 묻지 않게 되고, 근거를 모르는 사람은 판단의 주인이 될 수 없다고 본다. 이 관점에서 (마)의 병원은 대기 시간이라는 효율을 얻었지만 판단의 주인을 잃었다. 프로그램을 들인 뒤 대기 시간과 불만은 줄었다. 그러나 왜 어떤 환자가 먼저 불렸는지 묻자 직원들은 프로그램이 그렇게 정했다고만 답했다. 진료 순서는 환자의 건강과 직결되는 판단이므로 그 책임은 병원에 있어야 하는데, 직원들은 근거를 설명하지 못하므로 책임을 제대로 질 수도 없다. 이런 문제가 생긴 원인은 (나)로 설명할 수 있다. (나)는 기술이 우리가 무엇을 하지 않게 되는지도 정한다고 했다. 계산기가 암산을 덜 하게 만들듯, 순서를 정하는 프로그램은 직원들이 환자의 상태를 비교하고 순서를 따져 보는 일을 하지 않게 만들었다. 직원들에게서 판단하는 습관이 사라지자 판단의 근거를 묻는 능력도 함께 사라진 것이다. 결국 (마)의 문제는 프로그램의 성능이 아니라, 기술에 기대면서 사람이 해야 할 판단을 멈춘 데 있다. 병원은 프로그램의 결과를 받아들이기 전에 그 근거를 확인하는 절차를 반드시 갖춰야 한다.","chars":575},{"text":"(바)와 (라)는 모두 도구가 어떻게 움직이는지 아는 것이 도구를 부리는 조건이라고 본다는 점에서 같다. 그러나 (바)는 장인이 도구를 고칠 줄 알았기에 도구에 끌려가지 않았다는 긍정적 사례를 들고, (라)는 판단을 기계에 맡기면서 근거를 묻지 않게 되는 위험을 경고한다는 점에서 다르다. 이를 바탕으로 보면 (마)의 직원에게는 프로그램이 내린 순서를 그대로 따르기보다, 그 기준이 무엇인지 알고 필요할 때 직접 바로잡을 수 있는 장인의 태도가 필요하다. 장인이 원리를 알았기에 도구를 고쳐 쓸 수 있었듯, 직원도 프로그램이 어떤 기준으로 순서를 정하는지 알아야 환자에게 그 근거를 분명히 설명할 수 있다.","chars":339}],"text":"(가)~(다)는 기술을 바라보는 관점에 따라 크게 두 입장으로 나뉜다. (가)는 기술을 가치 중립적인 도구로 보는 입장이다. (가)에 따르면 칼이 요리에 쓰이든 해치는 데 쓰이든 칼의 책임이 아니듯, 기술로 생기는 문제는 언제나 그것을 쓰는 사람의 문제이다. 이 입장에서 기술은 사람의 의도를 실현하는 수단일 뿐 사람을 바꾸지 않는다. 반면 (나)와 (다)는 기술이 쓰는 사람을 바꾼다는 입장이다. (나)는 계산기를 오래 쓴 사람이 암산을 덜 하고 지도 앱에 익숙한 사람이 길을 외우지 않는 예를 들어, 기술이 우리가 무엇을 하지 않게 되는지까지 정한다고 본다. (다)는 시계탑이 세워진 뒤 마을 사람들이 종소리에 맞춰 일하고 쉬게 되면서 언제 쉴지를 스스로 정하는 일이 사라진 모습을 보여 준다. 시계탑은 누구의 의도와도 상관없이 모든 사람의 하루를 같은 틀에 맞추었다. 이는 기술이 개인의 능력뿐 아니라 공동체의 생활 방식과 시간 감각까지 바꾼 사례이다. 따라서 (가)는 기술의 책임을 사용자에게 두는 도구적 관점이고, (나)와 (다)는 기술이 사용자의 행동과 판단을 형성한다는 관점이다.\n\n(라)는 판단을 기계에 맡길수록 사람들이 판단의 근거를 묻지 않게 되고, 근거를 모르는 사람은 판단의 주인이 될 수 없다고 본다. 이 관점에서 (마)의 병원은 대기 시간이라는 효율을 얻었지만 판단의 주인을 잃었다. 프로그램을 들인 뒤 대기 시간과 불만은 줄었다. 그러나 왜 어떤 환자가 먼저 불렸는지 묻자 직원들은 프로그램이 그렇게 정했다고만 답했다. 진료 순서는 환자의 건강과 직결되는 판단이므로 그 책임은 병원에 있어야 하는데, 직원들은 근거를 설명하지 못하므로 책임을 제대로 질 수도 없다. 이런 문제가 생긴 원인은 (나)로 설명할 수 있다. (나)는 기술이 우리가 무엇을 하지 않게 되는지도 정한다고 했다. 계산기가 암산을 덜 하게 만들듯, 순서를 정하는 프로그램은 직원들이 환자의 상태를 비교하고 순서를 따져 보는 일을 하지 않게 만들었다. 직원들에게서 판단하는 습관이 사라지자 판단의 근거를 묻는 능력도 함께 사라진 것이다. 결국 (마)의 문제는 프로그램의 성능이 아니라, 기술에 기대면서 사람이 해야 할 판단을 멈춘 데 있다. 병원은 프로그램의 결과를 받아들이기 전에 그 근거를 확인하는 절차를 반드시 갖춰야 한다.\n\n(바)와 (라)는 모두 도구가 어떻게 움직이는지 아는 것이 도구를 부리는 조건이라고 본다는 점에서 같다. 그러나 (바)는 장인이 도구를 고칠 줄 알았기에 도구에 끌려가지 않았다는 긍정적 사례를 들고, (라)는 판단을 기계에 맡기면서 근거를 묻지 않게 되는 위험을 경고한다는 점에서 다르다. 이를 바탕으로 보면 (마)의 직원에게는 프로그램이 내린 순서를 그대로 따르기보다, 그 기준이 무엇인지 알고 필요할 때 직접 바로잡을 수 있는 장인의 태도가 필요하다. 장인이 원리를 알았기에 도구를 고쳐 쓸 수 있었듯, 직원도 프로그램이 어떤 기준으로 순서를 정하는지 알아야 환자에게 그 근거를 분명히 설명할 수 있다.","chars":1469}; C1.at = iso(-3, 21);
      sb(EC, "s1", { done: true, doneAt: C1.at, essay: C1,
        feedback: { returned: true, at: iso(-1, 10), returnedAt: iso(-1, 10), score: 77,
          comment: "1번은 분류 기준을 첫 문장에 세운 덕분에 채점자가 바로 따라올 수 있어요. 2번은 5자를 넘어 1점이 깎였는데, 효율 이야기를 두 번 한 문장만 빼면 해결돼요. 3번은 차이를 말할 때 '무엇을 기준으로' 다른지 먼저 쓰세요.",
          rubric: [{ name: "1번 문항", pts: 40, got: 34 }, { name: "2번 문항", pts: 40, got: 31 }, { name: "3번 문항", pts: 20, got: 14 }],
          adj: [{ id: "len", name: "분량", auto: true, got: -1, why: "2번 5자 넘음" }, { id: "spell", name: "맞춤법·원고지", min: -3, max: 0, got: -1 }, { id: "copy", name: "제시문 그대로 옮김", min: -5, max: 0, got: 0 }, { id: "logic", name: "논리 더하기·빼기", min: -5, max: 5, got: 0 }],
          marks: [
            { a: 0, s: 0, q: "(가)~(다)는 기술을 바라보는 관점에 따라 크게 두 입장으로 나뉜다.", kind: "good", note: "분류 기준(기술을 바라보는 관점)과 '두 입장'을 첫 문장에 밝혔어요. 1번 같은 분류 문항은 이 문장이 답안의 뼈대예요.", fix: "" },
            { a: 0, s: 7, q: "시계탑은 누구의 의도와도 상관없이 모든 사람의 하루를 같은 틀에 맞추었다.", kind: "ground", note: "'누구의 의도와도 상관없이'는 (다)에 없는 말이에요. 제시문이 말한 것까지만 쓰세요.", fix: "시계탑은 마을 사람들의 일과를 같은 시간표에 맞추었다." },
            { a: 1, s: 2, q: "프로그램을 들인 뒤 대기 시간과 불만은 줄었다.", kind: "logic", note: "바로 앞 문장(효율을 얻었다)을 되풀이해요. 이 문장을 빼면 570자 안에 들어와 분량 감점도 피할 수 있어요.", fix: "" },
            { a: 1, s: 7, q: "계산기가 암산을 덜 하게 만들듯, 순서를 정하는 프로그램은 직원들이 환자의 상태를 비교하고 순서를 따져 보는 일을 하지 않게 만들었다.", kind: "good", note: "(나)의 원리를 (마)에 그대로 대입했어요. '원인을 설명하라'는 요구에 정확히 답한 문장이에요.", fix: "" },
            { a: 2, s: 1, q: "그러나 (바)는 장인이 도구를 고칠 줄 알았기에 도구에 끌려가지 않았다는 긍정적 사례를 들고, (라)는 판단을 기계에 맡기면서 근거를 묻지 않게 되는 위험을 경고한다는 점에서 다르다.", kind: "expr", note: "무엇을 기준으로 다른지가 안 보여요. 차이의 기준을 먼저 세우고 두 제시문을 나란히 놓으세요.", fix: "다만 (바)는 도구를 아는 사람의 모습을 보여 주고, (라)는 모를 때의 위험을 경고한다는 점에서 서술 방향이 다르다." }] } });
      var C7 = {"answers":[{"text":"(가)~(다)는 기술이 사람에게 어떤 영향을 미치는가에 따라 크게 두 입장으로 나눌 수 있다. 첫째 입장은 (가)로, 기술을 가치 중립적인 도구로 본다. 칼이 요리에 쓰이는지 사람을 해치는 데 쓰이는지는 칼이 아니라 쓰는 사람이 정한다. 그러므로 기술을 둘러싼 문제의 원인과 책임은 사용자에게 있다. 둘째 입장은 (나)와 (다)로, 기술이 사용자를 변화시킨다고 본다. (나)에서 계산기와 지도 앱은 사람이 암산하거나 길을 외우는 능력을 쓰지 않게 만든다. 기술은 할 수 있는 일을 늘리는 동시에 하지 않게 되는 일을 만든다. (다)에서 시계탑은 마을 사람들의 일과를 종소리에 맞추게 하였다. 사람들은 더 부지런해졌다고 여겼지만 쉴 때를 스스로 정하는 자율성은 오히려 잃었다. 이처럼 (나)가 개인의 능력 변화를 보여 준다면, (다)는 공동체의 생활 질서 변화를 보여 준다. 결국 두 입장의 차이는 기술을 바라보는 시선의 넓이, 곧 기술의 영향이 어디까지 미치는가에 있다. (가)는 기술이 사람의 의도 밖으로 나가지 않는다고 보지만, (나)와 (다)는 기술이 사람의 습관과 선택의 범위를 바꾼다고 본다.","chars":560},{"text":"(라)의 관점에서 보면 (마)의 병원은 판단의 책임을 잃는 문제를 겪었다. (라)는 판단을 기계에 맡길수록 그 근거를 묻지 않게 되고, 근거를 모르는 사람은 판단의 주인이 될 수 없다고 하였다. (마)의 병원은 진료 순서 프로그램으로 대기 시간과 불만을 줄였다. 하지만 정작 병원 직원들은 어떤 환자가 왜 먼저 불렸는지 설명하지 못하고 프로그램이 정했다고만 답했다. 순서를 정하는 일은 환자에게 매우 중요한 판단인데 그 판단의 근거를 아는 사람이 병원 안에 없는 것이다. 이 문제의 원인은 (나)를 통해 설명할 수 있다. (나)에 따르면 기술은 우리가 무엇을 하지 않게 되는지도 정한다. 프로그램이 진료 순서를 대신 정해 주자 직원들은 환자의 상태를 직접 살피고 비교하는 일을 하지 않게 되었다. 그 결과 판단에 필요한 생각이 직원들에게서 빠져나갔고, 근거를 물어도 답할 수 없게 되었다. 따라서 병원의 문제는 효율을 얻는 대가로 판단의 주인 자리를 기계에 넘긴 데 있다. 병원은 효율만 볼 것이 아니라 직원이 그 판단의 근거를 이해하고 설명할 수 있는지도 함께 살펴야 한다.","chars":546},{"text":"(바)와 (라)는 도구를 다루는 사람이 그 작동 원리를 알아야 도구에 휘둘리지 않는다고 본다는 점에서 공통된다. 두 글의 차이는 이를 보여 주는 서술 방식에 있다. (바)는 도구를 고칠 줄 알았던 장인의 모습을 통해 사람과 도구의 바람직한 관계를 보여 주고, (라)는 판단을 기계에 맡길 때 생기는 위험을 지적한다. 이를 바탕으로 (마)의 직원은 프로그램의 결과를 환자에게 그대로 전달하는 데 그치지 말고, 순서를 정하는 기준을 이해하고 환자에게 그 근거를 설명할 수 있어야 한다. 장인이 도구를 고칠 줄 알았기에 도구에 끌려가지 않았듯, 직원도 기준을 알아야 프로그램의 판단을 점검하고 판단의 주인이 될 수 있다.","chars":344}],"text":"(가)~(다)는 기술이 사람에게 어떤 영향을 미치는가에 따라 크게 두 입장으로 나눌 수 있다. 첫째 입장은 (가)로, 기술을 가치 중립적인 도구로 본다. 칼이 요리에 쓰이는지 사람을 해치는 데 쓰이는지는 칼이 아니라 쓰는 사람이 정한다. 그러므로 기술을 둘러싼 문제의 원인과 책임은 사용자에게 있다. 둘째 입장은 (나)와 (다)로, 기술이 사용자를 변화시킨다고 본다. (나)에서 계산기와 지도 앱은 사람이 암산하거나 길을 외우는 능력을 쓰지 않게 만든다. 기술은 할 수 있는 일을 늘리는 동시에 하지 않게 되는 일을 만든다. (다)에서 시계탑은 마을 사람들의 일과를 종소리에 맞추게 하였다. 사람들은 더 부지런해졌다고 여겼지만 쉴 때를 스스로 정하는 자율성은 오히려 잃었다. 이처럼 (나)가 개인의 능력 변화를 보여 준다면, (다)는 공동체의 생활 질서 변화를 보여 준다. 결국 두 입장의 차이는 기술을 바라보는 시선의 넓이, 곧 기술의 영향이 어디까지 미치는가에 있다. (가)는 기술이 사람의 의도 밖으로 나가지 않는다고 보지만, (나)와 (다)는 기술이 사람의 습관과 선택의 범위를 바꾼다고 본다.\n\n(라)의 관점에서 보면 (마)의 병원은 판단의 책임을 잃는 문제를 겪었다. (라)는 판단을 기계에 맡길수록 그 근거를 묻지 않게 되고, 근거를 모르는 사람은 판단의 주인이 될 수 없다고 하였다. (마)의 병원은 진료 순서 프로그램으로 대기 시간과 불만을 줄였다. 하지만 정작 병원 직원들은 어떤 환자가 왜 먼저 불렸는지 설명하지 못하고 프로그램이 정했다고만 답했다. 순서를 정하는 일은 환자에게 매우 중요한 판단인데 그 판단의 근거를 아는 사람이 병원 안에 없는 것이다. 이 문제의 원인은 (나)를 통해 설명할 수 있다. (나)에 따르면 기술은 우리가 무엇을 하지 않게 되는지도 정한다. 프로그램이 진료 순서를 대신 정해 주자 직원들은 환자의 상태를 직접 살피고 비교하는 일을 하지 않게 되었다. 그 결과 판단에 필요한 생각이 직원들에게서 빠져나갔고, 근거를 물어도 답할 수 없게 되었다. 따라서 병원의 문제는 효율을 얻는 대가로 판단의 주인 자리를 기계에 넘긴 데 있다. 병원은 효율만 볼 것이 아니라 직원이 그 판단의 근거를 이해하고 설명할 수 있는지도 함께 살펴야 한다.\n\n(바)와 (라)는 도구를 다루는 사람이 그 작동 원리를 알아야 도구에 휘둘리지 않는다고 본다는 점에서 공통된다. 두 글의 차이는 이를 보여 주는 서술 방식에 있다. (바)는 도구를 고칠 줄 알았던 장인의 모습을 통해 사람과 도구의 바람직한 관계를 보여 주고, (라)는 판단을 기계에 맡길 때 생기는 위험을 지적한다. 이를 바탕으로 (마)의 직원은 프로그램의 결과를 환자에게 그대로 전달하는 데 그치지 말고, 순서를 정하는 기준을 이해하고 환자에게 그 근거를 설명할 수 있어야 한다. 장인이 도구를 고칠 줄 알았기에 도구에 끌려가지 않았듯, 직원도 기준을 알아야 프로그램의 판단을 점검하고 판단의 주인이 될 수 있다.","chars":1450}; C7.at = iso(-2, 22);
      sb(EC, "s7", { done: true, doneAt: C7.at, essay: C7 });
      sb(EC, "s18", { done: false, drafts: ["(가)~(다)는 기술이 사람을 바꾸는가에 따라 두 입장으로 나뉜다. (가)는 기술을 도구로만 본다. ", "", ""], draftAt: iso(-1, 20) });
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
    demoNewStudent: function (name) { var d = load(), uid = "new" + Date.now(); d.users.push({ uid: uid, name: name || "", email: "new@demo", role: "student", status: "pending", classIds: [], parentPhone: "" }); persist(); return demo.demoLogin(uid); }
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
  // 현장 강의(오늘 수업): 칸 하나만 덧붙여 저장하고, 바뀌면 바로 알려 준다 (데모는 1초마다 확인)
  function dMerge(o, f) { Object.keys(f).forEach(function (k) { if (f[k] === null) delete o[k]; else if (typeof f[k] === "object" && !Array.isArray(f[k])) o[k] = dMerge(o[k] || {}, f[k]); else o[k] = f[k]; }); return o; }
  function dWatch(read, cb) { var last = ""; function look() { var v = read(), j = JSON.stringify(v); if (j !== last) { last = j; cb(clone(v)); } } var t = setInterval(look, 1000); look(); return function () { clearInterval(t); }; }
  demo.saveLive = function (aid, uid, sid, rec) { var d = load(), s = find(d.submissions, "id", aid + "_" + uid) || { id: aid + "_" + uid, aid: aid, uid: uid, live: {} }; s.live[sid] = clone(rec); s.updatedAt = nowIso(); upsert(d.submissions, "id", s); persist(); return Promise.resolve(); };
  demo.saveAttend = function (aid, uid, mark) { var d = load(), s = find(d.submissions, "id", aid + "_" + uid) || { id: aid + "_" + uid, aid: aid, uid: uid, live: {} }; s.live._t = 1; s.feedback = s.feedback || {}; if (mark) s.feedback.att = clone(mark); else delete s.feedback.att; upsert(d.submissions, "id", s); persist(); return Promise.resolve(); };
  demo.mergeAssignment = function (id, f) { var a = find(load().assignments, "id", id); if (a) { dMerge(a, clone(f)); persist(); } return Promise.resolve(); };
  demo.watchAssignment = function (id, cb) { return dWatch(function () { return find(load().assignments, "id", id); }, cb); };
  demo.watchSubmissionsFor = function (aid, cb) { return dWatch(function () { return load().submissions.filter(function (s) { return s.aid === aid; }); }, cb); };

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
      // 현장 강의(오늘 수업): 보낸 칸 하나만 덧붙인다. 다른 칸이나 다른 기기에서 보낸 답을 덮지 않는다
      saveLive: function (aid, uid, sid, rec) { var live = {}; live[sid] = rec; return col("submissions").doc(aid + "_" + uid).set({ id: aid + "_" + uid, aid: aid, uid: uid, live: live, updatedAt: nowIso() }, { merge: true }); },
      // 현장 출석: 선생님이 적은 것(null이면 지움). 학생이 낸 답은 그대로 둔다
      saveAttend: function (aid, uid, mark) { return col("submissions").doc(aid + "_" + uid).set({ id: aid + "_" + uid, aid: aid, uid: uid, live: { _t: 1 }, feedback: { att: mark || firebase.firestore.FieldValue.delete() } }, { merge: true }); },
      // 넣은 칸만 고친다. null을 넣은 칸은 비운다
      mergeAssignment: function (id, f) {
        function conv(o) { var r = {}; Object.keys(o).forEach(function (k) { r[k] = o[k] === null ? firebase.firestore.FieldValue.delete() : typeof o[k] === "object" && !Array.isArray(o[k]) ? conv(o[k]) : o[k]; }); return r; }
        return col("assignments").doc(id).set(conv(f), { merge: true });
      },
      watchAssignment: function (id, cb, err) { return col("assignments").doc(id).onSnapshot(function (d) { cb(d.exists ? d.data() : null); }, err || function () { /* 다음에 다시 */ }); },
      watchSubmissionsFor: function (aid, cb, err) { return col("submissions").where("aid", "==", aid).onSnapshot(function (q) { var out = []; q.forEach(function (d) { out.push(d.data()); }); cb(out); }, err || function () { /* 다음에 다시 */ }); },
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
