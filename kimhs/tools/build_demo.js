/* 카톡 과제 기록(과제 관리 페이지)에 남은 실제 과제를 korean-class 저장소의 원본 OMR에서 읽어
   데모용 js/demo-data.js를 만든다. 학생 이름·답안은 모두 가상이다(공개 데모이므로).
   사용: node tools/build_demo.js <korean-class 폴더> */
var fs = require("fs"), vm = require("vm"), path = require("path");
var ROOT = process.argv[2] || "/home/claude/korean-class";
var HERE = path.join(__dirname, "..");
var BASE = "https://saenarachild-crypto.github.io/korean-class/";
var ctx = { document: { createElement: function () { return {}; }, addEventListener: function () {}, querySelector: function () { return null; } },
  navigator: { userAgent: "" }, location: { href: "https://x/kimhs/app.html" }, console: console };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(HERE, "js/common.js"), "utf8"), ctx);
var U = ctx.KHS.u;

// 반: A=1618, R=러셀 분당, N=네스, Y=약술 논술 (카톡 과제 기록의 반 구성)
var CLS = { A: "c1618", R: "crussel", N: "cnes", Y: "cyak" };
// [원본 파일, 제목, 실제 마감(가장 이른 반 기준), 반]
var LIST = [
  ["omr-2026-10-05-weekly-oct1.html", "주간과제 10월 1주차", "2026-10-09T23:00", "AN"],
  ["omr-2026-10-12-weekly-oct2.html", "주간과제 10월 2주차", "2026-10-16T23:00", "ANR"],
  ["omr-2026-10-19-weekly-oct3.html", "주간과제 10월 3주차", "2026-10-23T23:00", "ANR"],
  ["memory-drill-12.html", "수특완 단기 암기 12회", "2026-10-09T23:00", "AY", "drill"],
  ["memory-drill-13.html", "수특완 단기 암기 13회", "2026-10-16T23:00", "ARNY", "drill"],
  ["memory-drill-14.html", "수특완 단기 암기 14회", "2026-10-23T23:00", "ARNY", "drill"],
  ["memory-drill-15.html", "수특완 단기 암기 15회", "2026-10-30T23:00", "ARNY", "drill"],
  ["memory-drill-16.html", "수특완 단기 암기 16회", "2026-11-06T23:00", "ARNY", "drill"],
  ["self-simul14.html", "마침내 시뮬 14회", "2026-10-13T23:00", "AR"],
  ["self-simul16.html", "마침내 시뮬 16회", "2026-10-11T23:00", "ANR"],
  ["self-simul17.html", "마침내 시뮬 17회", "2026-10-13T23:00", "ANR"],
  ["self-simul18.html", "마침내 시뮬 18회", "2026-10-19T23:00", "ANR"],
  ["self-simul19.html", "마침내 시뮬 19회", "2026-10-20T23:00", "ANR"],
  ["self-simul20.html", "마침내 시뮬 20회", "2026-11-01T23:00", "ANR"],
  ["self-simul21.html", "마침내 시뮬 21회", "2026-11-01T23:00", "ANR"],
  ["self-simul22.html", "마침내 시뮬 22회", "2026-11-08T23:00", "A"],
  ["self-simul23.html", "마침내 시뮬 23회", "2026-11-08T23:00", "A"],
  ["yaksul/yaksul6_OMR.html", "약술 논술 6회", "2026-10-28T23:00", "Y"],
  ["yaksul/yaksul16_OMR.html", "약술 논술 16회", "2026-11-02T23:00", "Y"],
  ["yaksul/yaksul17_OMR.html", "약술 논술 17회", "2026-11-02T23:00", "Y"],
  ["yaksul/yaksul_gram1_OMR.html", "약술 논술 문법 1회", "2026-11-02T23:00", "Y"],
  ["yaksul/yaksul_gram2_OMR.html", "약술 논술 문법 2회", "2026-11-02T23:00", "Y"],
  ["yaksul/yaksul18_OMR.html", "약술 논술 18회", "2026-11-04T23:00", "Y"],
  ["yaksul/yaksul19_OMR.html", "약술 논술 19회", "2026-11-05T23:00", "Y"],
  ["yaksul/yaksul_gram3_OMR.html", "약술 논술 문법 3회", "2026-11-05T23:00", "Y"],
  ["yaksul/yaksul20_OMR.html", "약술 논술 20회", "2026-11-06T23:00", "Y"],
  ["yaksul/yaksul11_OMR.html", "약술 논술 11회", "2026-11-07T23:00", "Y"],
  ["yaksul/yaksul_gram4_OMR.html", "약술 논술 문법 4회", "2026-11-09T23:00", "Y"],
  ["yaksul/yaksul_gram5_OMR.html", "약술 논술 문법 5회", "2026-11-12T23:00", "Y"],
  ["omr-kkut1.html", "마침내 모의고사-끝판 1회", "2026-11-15T23:00", "A"],
  ["omr-kkut2.html", "마침내 모의고사-끝판 2회", "2026-11-15T23:00", "A"],
  ["omr-final-d3.html", "마침내 모의고사-끝판왕 D-3", "2026-11-16T09:40", "ARN"],
  ["omr-final-d2.html", "마침내 모의고사-끝판왕 D-2", "2026-11-17T09:40", "ARN"]
];
var MINI = [["10-26", "10월 4주차", ["10-26", "10-27", "10-28", "10-29", "10-30"], ["ARNY", "ARNY", "ARNY", "ARNY", "ARNY"]],
  ["11-02", "11월 1주차", ["11-02", "11-03", "11-04", "11-05", "11-06"], ["ARNY", "ARNY", "ARNY", "ARNY", "ARNY"]],
  ["11-09", "11월 2주차", ["11-09", "11-10", "11-11", "11-12", "11-13"], ["ARN", "ARN", "ARN", "A", "A"]]];
MINI.forEach(function (w) { for (var i = 1; i <= 5; i++) LIST.push(["omr-2026-" + w[0] + "-mini" + i + ".html", "미니모의고사 " + w[1] + " " + i + "회", "2026-" + w[2][i - 1] + "T23:00", w[3][i - 1]]); });

// 결정적 난수
var seedN = 20261211; function rnd() { seedN = (seedN * 1103515245 + 12345) % 2147483648; return seedN / 2147483648; }
function pick(a) { return a[Math.floor(rnd() * a.length)]; }

var assignments = [];
LIST.forEach(function (row) {
  var file = row[0], p = path.join(ROOT, file), html = fs.readFileSync(p, "utf8"), a;
  if (row[4] === "drill") {
    a = { id: file.replace(/\.html$/, ""), type: "material", title: row[1], files: [{ name: "암기 훈련 열기", url: BASE + file }], items: [],
      note: "암기 훈련을 끝까지 하고 '다 했어요'를 누르세요.", maxAttempts: 0, cooldownMin: 0 };
  } else {
    try { a = U.parseOmrHtml(html, BASE + file); } catch (e) { console.log("건너뜀", file, e.message); return; }
    a.type = a.type || "omr"; a.title = row[1];
    if (/self-simul/.test(file)) a.selfRequired = true;
  }
  // 영역이 '공통'인 문항은 지문 목록(1~6번 · 문학 …)으로 독서/문학을 나눈다
  (a.readings || []).forEach(function (r) {
    var m = String(r.qRange).match(/(\d+)\s*~\s*(\d+)/); if (!m || /^(독서|문학) /.test(r.qRange)) return;
    var ar = /문학|소설|시가|현대시|고전시|수필|극|판소리|갈래|시조|가사/.test(r.title) ? "문학" : "독서";
    (a.items || []).forEach(function (it) { var n = it.ln || it.n; if (it.area === "공통" && n >= +m[1] && n <= +m[2]) it.area = ar; });
  });
  a.realDue = row[2]; a.cls = row[3].split("").map(function (k) { return CLS[k]; });
  a.videoUrl = ""; a.src = BASE + file;
  assignments.push(a);
});
assignments.sort(function (x, y) { return x.realDue < y.realDue ? -1 : 1; });

// 가상 학생 (이름·실력 모두 가상)
var STUD = [
  ["s1", "김하늘", "AY", .80, .99, 1.05, .95], ["s2", "이도윤", "A", .62, .80, .9, 1.0], ["s3", "박서연", "A", .88, .97, 1, 1.02],
  ["s4", "최준호", "A", .70, .75, 1.02, .95], ["s5", "정예린", "A", .58, .35, .95, 1.05], ["s11", "강민서", "A", .76, .9, 1, 1],
  ["s6", "오민재", "R", .72, .88, .95, 1.05], ["s7", "윤채원", "RY", .66, .55, 1.05, .9], ["s12", "장서우", "R", .84, .93, 1, 1], ["s13", "임하준", "R", .60, .7, .9, 1.05],
  ["s8", "서지안", "N", .78, .92, 1, 1], ["s14", "한유나", "N", .69, .85, 1.05, .95], ["s15", "조은우", "N", .55, .6, .95, 1], ["s16", "배지호", "N", .82, .9, 1, 1.02],
  ["s17", "신예준", "Y", .74, .9, 1, 1], ["s18", "홍다인", "Y", .63, .8, 1, 1]
];
var REF = new Date("2026-11-14T12:00:00+09:00"); // 데모의 '오늘'에 해당하는 실제 날짜
function rel(iso) { return (new Date(iso + "+09:00") - REF) / 86400000; } // 오늘 기준 며칠 뒤(음수=지난날)
var WHY = ["2문단 근거 문장을 확인하지 않고 선지 단어만 보고 골랐다", "〈보기〉의 조건을 작품에 그대로 대입하지 않았다", "시간에 쫓겨 마지막 두 선지를 비교하지 못했다",
  "지문의 인과 관계를 거꾸로 읽었다", "화자의 태도를 정서와 헷갈렸다", "'항상', '모두' 같은 극단 표현을 놓쳤다"];
var TRAP = ["선지의 앞부분만 맞고 뒷부분이 틀린 반반 선지", "지문에 있는 단어를 그대로 쓴 오답 선지", "주체를 바꿔 놓은 선지", "범위를 넓혀 놓은 선지"];
var PLAN = ["틀린 지문을 문단 요약부터 다시 하기", "〈보기〉 문항은 조건을 표로 정리하고 풀기", "독서 1지문 8분 안에 끊는 연습", "선지 판단 근거에 밑줄 치기"];

var subs = [];
assignments.forEach(function (a) {
  var due = rel(a.realDue);
  STUD.forEach(function (st) {
    var mine = st[2].split("").map(function (k) { return CLS[k]; });
    if (!a.cls.some(function (c) { return mine.indexOf(c) >= 0; })) return;
    var ability = st[3], dil = st[4];
    var future = due > 0.2;
    if (future && rnd() > 0.35) return;          // 아직 마감 전: 일부만 미리 함
    if (!future && rnd() > dil) return;          // 안 냄
    var late = !future && rnd() < 0.08;
    // 제출 시각: 마감 0~2일 전(늦으면 하루 뒤) 저녁 6시~11시 반
    var dayIdx = Math.round(due) - (late ? -1 : Math.floor(rnd() * 3)), H = 18 + rnd() * 5.5;
    var t0 = dayIdx + (H - 12) / 24; if (t0 > due) t0 = due - 0.05; if (t0 > -0.15) t0 = Math.floor(-0.15) - 1 + (H - 12) / 24;
    var recent = due > -3;
    var s = { aid: a.id, uid: st[0], attempts: [], done: false, _t: [] };
    if (a.type === "material") { s.watched = true; s.done = true; s._done = t0; subs.push(s); return; }
    if (a.type === "yaksul") {
      var slots = [], ans = [];
      a.yitems.forEach(function (it) { it.blanks.forEach(function (b) { slots.push(b); }); });
      slots.forEach(function (b) { if (b.essay) { ans.push(""); return; } var acc = [].concat(b.accept || []); ans.push(rnd() < ability ? String(acc[0] || "") : (rnd() < .5 ? "" : pick(["모름", "비유", "대조", "인과"]))); });
      var tries = Math.min(a.maxAttempts || 3, 1 + (rnd() < .5 ? 1 : 0));
      for (var k = 0; k < tries; k++) {
        if (k) ans = ans.map(function (v, i) { var b = slots[i]; return b.essay ? v : (rnd() < .5 ? String([].concat(b.accept || [])[0] || v) : v); });
        var r = U.yGrade(a.yitems, ans), auto = U.yAutoMax(a);
        s.attempts.push({ _t: t0 + k * 0.01, answers: ans.slice(), pts: r.pts, correct: r.correct, graded: r.graded, wrongs: r.wrongs, partials: r.partials, wrong: [], score: auto ? Math.round(r.pts / auto * 100) : 0 });
      }
      s.done = rnd() < .85; if (s.done) s._done = t0 + 0.02;
      subs.push(s); return;
    }
    // OMR
    var items = U.itemsOf(a, ""), opt = "";
    if (a.opt && a.opt.sets) { opt = pick(Object.keys(a.opt.sets)); items = U.itemsOf(a, opt); s.opt = opt; }
    var ans2 = [], conf = [];
    items.forEach(function (it) {
      var p = ability * (it.area === "독서" ? st[5] : it.area === "문학" ? st[6] : 1); p = Math.min(.98, p);
      var ok = rnd() < p; ans2.push(ok ? it.answer : ((it.answer - 1 + 1 + Math.floor(rnd() * 4)) % 5) + 1);
      conf.push(ok ? (rnd() < .75 ? "o" : rnd() < .8 ? "t" : "x") : (rnd() < .3 ? "o" : rnd() < .6 ? "t" : "x"));
    });
    var max = a.maxAttempts || 3, cur = ans2.slice();
    for (var t = 0; t < max; t++) {
      if (t) cur = cur.map(function (v, i) { return v !== items[i].answer && rnd() < .6 ? items[i].answer : v; });
      var g = U.grade(a, cur, items);
      var at = { _t: t0 + t * 0.012, answers: cur.slice(), wrong: g.wrong, score: g.score };
      if (t === 0) at.conf = conf.slice();
      s.attempts.push(at);
      if (g.score === 100 || rnd() < .3) break;
    }
    if (a.timeLimit) s.secs = Math.round(a.timeLimit * 60 * (0.75 + rnd() * 0.4));
    var fin = s.attempts[s.attempts.length - 1].score === 100 || s.attempts.length >= max || !recent || rnd() < .6;
    if (a.selfRequired) {
      if (fin && rnd() < (recent ? .6 : .9)) {
        var why = {}, trap = {}, plan = {}, ty = {};
        s.attempts[0].wrong.forEach(function (n) { why[n] = pick(WHY); trap[n] = pick(TRAP); plan[n] = pick(PLAN); ty[n] = pick(["사실 확인", "추론", "〈보기〉 적용", "표현상 특징", "어휘"]); });
        s.self = { pa: {}, ptime: {}, ty: ty, why: why, trap: trap, plan: plan, g: { "g-one": pick(["독서는 시간 안에 풀었지만 문학 〈보기〉 문항에서 흔들렸다", "첫 지문에서 시간을 너무 써서 뒤가 급했다", "선지 근거를 지문에서 찾는 습관이 조금 잡혔다"]), "a-day": pick(PLAN) },
          summary: "", items: why };
        s.self.summary = s.self.g["g-one"]; s.done = true; s._done = t0 + 0.05;
      }
    } else if (fin) { s.done = true; s._done = t0 + 0.03; }
    subs.push(s);
  });
});

// 데모의 문항별 해설 강의: 주간과제 10월 3주차에만 연결(예시)
var out = { ref: REF.toISOString(), assignments: assignments.map(function (a) {
  var o = JSON.parse(JSON.stringify(a)); o.due = rel(a.realDue); o.classIds = a.cls; delete o.cls; delete o.realDue; return o; }),
  submissions: subs.map(function (s) {
    s.attempts.forEach(function (t) { t.atRel = t._t; delete t._t; });
    if (s._done != null) s.doneRel = s._done; delete s._done; delete s._t; return s; }),
  students: STUD.map(function (s) { return { uid: s[0], name: s[1], classIds: s[2].split("").map(function (k) { return CLS[k]; }) }; }) };
var js = "/* 자동 생성: tools/build_demo.js · 실제 과제(카톡 과제 기록 기준) + 가상 학생 */\nwindow.KHS_DEMO_DATA = " + JSON.stringify(out) + ";\n";
fs.writeFileSync(path.join(HERE, "js/demo-data.js"), js);
console.log("과제", assignments.length, "제출", subs.length, "크기", Math.round(js.length / 1024) + "KB");
var types = {}; assignments.forEach(function (a) { types[a.type] = (types[a.type] || 0) + 1; }); console.log(types);
