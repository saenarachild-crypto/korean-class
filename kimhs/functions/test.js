/* 알림 서버 점검: 가짜 데이터베이스로 자동 알림·보내기를 돌려 본다. (node test.js) */
"use strict";
const Module = require("module");
const assert = require("assert");

/* ---------- 가짜 Firestore·메시징 ---------- */
const store = {};
function col(name) { return (store[name] = store[name] || {}); }
function snapOf(name, id) { const d = col(name)[id]; return { id, exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined), ref: docRef(name, id) }; }
function docRef(name, id) {
  return {
    get: async () => snapOf(name, id),
    set: async (o, opt) => { col(name)[id] = opt && opt.merge ? Object.assign({}, col(name)[id] || {}, o) : JSON.parse(JSON.stringify(o)); },
    update: async (o) => { Object.assign(col(name)[id], o); },
    create: async (o) => { if (col(name)[id]) { const e = new Error("already exists"); e.code = 6; throw e; } col(name)[id] = o; },
    delete: async () => { delete col(name)[id]; }
  };
}
function query(name, filters) {
  return {
    where: (f, op, v) => query(name, filters.concat([[f, op, v]])),
    get: async () => {
      const docs = Object.keys(col(name)).filter((id) => filters.every(([f, op, v]) => {
        const x = col(name)[id][f];
        if (op === "==") return x === v;
        if (op === ">") return x != null && x > v;
        if (op === ">=") return x != null && x >= v;
        if (op === "<") return x != null && x < v;
        if (op === "<=") return x != null && x <= v;
        if (op === "in") return v.indexOf(x) >= 0;
        if (op === "array-contains-any") return (x || []).some((y) => v.indexOf(y) >= 0);
        throw new Error(op);
      })).map((id) => snapOf(name, id));
      return { docs, forEach: (fn) => docs.forEach(fn) };
    }
  };
}
let addN = 0;
const fakeDb = {
  collection: (name) => Object.assign(query(name, []), {
    doc: (id) => docRef(name, id),
    add: async (o) => { const id = "auto" + (++addN); col(name)[id] = o; return docRef(name, id); }
  })
};
const sentLog = [];
const fakeAdmin = {
  initializeApp: () => {},
  firestore: () => fakeDb,
  messaging: () => ({
    sendEachForMulticast: async (m) => {
      sentLog.push(m);
      return { responses: m.tokens.map((t) => (t === "dead" ? { success: false, error: { code: "messaging/registration-token-not-registered" } } : { success: true })) };
    }
  })
};
const handlers = {};
const origLoad = Module._load;
Module._load = function (req) {
  if (req === "firebase-admin") return fakeAdmin;
  if (req === "firebase-functions/logger") return { info: () => {}, warn: () => {}, error: (...a) => console.error(...a) };
  if (req === "firebase-functions/v2/firestore") return { onDocumentCreated: (o, fn) => (handlers.created = fn) };
  if (req === "firebase-functions/v2/scheduler") return { onSchedule: (o, fn) => (handlers.schedule = fn) };
  return origLoad.apply(this, arguments);
};
const F = require("./index.js");
const T = F._test;

/* ---------- 시간 계산 ---------- */
const H = 3600000;
// 2027-01-05 00:00 KST = 2027-01-04 15:00Z
assert.strictEqual(T.kstMidnight(Date.parse("2027-01-04T15:30:00Z"), 0), Date.parse("2027-01-04T15:00:00Z"));
assert.strictEqual(T.kstMidnight(Date.parse("2027-01-04T15:30:00Z"), 1), Date.parse("2027-01-05T15:00:00Z"));
assert.strictEqual(T.ymdKst(Date.parse("2027-01-04T15:30:00Z")), "20270105");
assert.strictEqual(T.quiet(Date.parse("2027-01-04T15:00:00Z")), true);   // 0시
assert.strictEqual(T.quiet(Date.parse("2027-01-04T22:29:00Z")), true);   // 7시 29분
assert.strictEqual(T.quiet(Date.parse("2027-01-04T22:30:00Z")), false);  // 7시 30분
assert.strictEqual(T.quiet(Date.parse("2027-01-04T14:00:00Z")), true);   // 밤 11시
assert.strictEqual(T.hhmm("2027-01-08T14:00:00.000Z"), "오후 11시");
assert.strictEqual(T.safeUrl("app.html?l=abc_1"), "https://saenarachild-crypto.github.io/korean-class/kimhs/app.html?l=abc_1");
assert.strictEqual(T.safeUrl("https://evil.example"), "https://saenarachild-crypto.github.io/korean-class/kimhs/app.html");

(async () => {
  /* ---------- 데이터 ---------- */
  const users = col("users");
  users.t1 = { role: "teacher", status: "active", classIds: [] };
  users.s1 = { role: "student", status: "active", classIds: ["pilot"] };
  users.s2 = { role: "student", status: "active", classIds: ["pilot"] };
  users.s3 = { role: "student", status: "active", classIds: ["other"] };
  users.s4 = { role: "student", status: "pending", classIds: ["pilot"] };
  col("pushTokens").tA = { uid: "s1", token: "tA" };
  col("pushTokens").tB = { uid: "s2", token: "tB" };
  col("pushTokens").dead = { uid: "s2", token: "dead" };
  col("pushTokens").tC = { uid: "s3", token: "tC" };
  col("pushTokens").tT = { uid: "t1", token: "tT" };
  col("settings").push = { vapidKey: "x", classIds: ["pilot"], auto: { lecture: true, due: true, mock: true }, dueHour: 21 };

  /* 선생님 직접 보내기 */
  col("pushes").p1 = { kind: "manual", title: "공지", body: "내용", classIds: ["pilot"], url: "app.html", by: "t1", status: "queued" };
  await handlers.created({ data: snapOf("pushes", "p1") });
  assert.strictEqual(col("pushes").p1.status, "sent");
  assert.strictEqual(col("pushes").p1.sent, 2);     // s1, s2 (pending s4는 빠짐)
  assert.strictEqual(col("pushes").p1.failed, 1);   // dead
  assert.ok(!col("pushTokens").dead, "없어진 기기 주소는 지운다");
  /* 시험 보내기: 선생님 기기만 */
  sentLog.length = 0;
  col("pushes").p2 = { kind: "test", title: "시험", body: "", classIds: [], url: "app.html", by: "t1", status: "queued" };
  await handlers.created({ data: snapOf("pushes", "p2") });
  assert.deepStrictEqual(sentLog[0].tokens, ["tT"]);
  /* 학생이 쓴 pushes는 거절 */
  col("pushes").p3 = { kind: "manual", title: "x", classIds: ["pilot"], by: "s1", status: "queued" };
  await handlers.created({ data: snapOf("pushes", "p3") });
  assert.strictEqual(col("pushes").p3.status, "error");

  /* ---------- 자동 알림 ---------- */
  const realNow = Date.now;
  const at = (iso) => { Date.now = () => Date.parse(iso); };
  // 첫 회차: 2027-01-04 20:00 KST (11:00Z). 서버를 올리기 전에 열린 강의는 알리지 않는다
  col("lectures").old = { title: "예전 강의", classIds: ["pilot"], openAt: "2027-01-04T09:00:00.000Z" };
  at("2027-01-04T11:00:00Z"); sentLog.length = 0;
  await handlers.schedule();
  assert.strictEqual(sentLog.length, 0, "예전 강의는 안 보냄");
  // 밤 0시에 열린 강의 → 0시 5분엔 안 보내고, 아침 7시 30분에 보낸다
  col("lectures").l1 = { title: "1강", classIds: ["pilot", "other"], openAt: "2027-01-04T15:00:00.000Z" };
  at("2027-01-04T15:05:00Z"); sentLog.length = 0;
  await handlers.schedule();
  assert.strictEqual(sentLog.filter((m) => /강의/.test(m.notification.title)).length, 0, "밤에는 미룸");
  at("2027-01-04T22:30:00Z"); sentLog.length = 0;
  await handlers.schedule();
  const lec = sentLog.filter((m) => /강의/.test(m.notification.title));
  assert.strictEqual(lec.length, 1);
  assert.deepStrictEqual(lec[0].tokens.sort(), ["tA", "tB"], "알림 켠 반(pilot)만");
  assert.strictEqual(lec[0].webpush.fcmOptions.link, "https://saenarachild-crypto.github.io/korean-class/kimhs/app.html?l=l1");
  at("2027-01-04T22:35:00Z"); sentLog.length = 0;
  await handlers.schedule();
  assert.strictEqual(sentLog.length, 0, "같은 강의는 한 번만");
  // 바로 공개한 강의(openAt 없음, at으로)
  col("lectures").l2 = { title: "2강", classIds: ["pilot"], at: "2027-01-04T22:36:00.000Z" };
  col("lectures").l3 = { title: "3강", classIds: ["pilot"], at: "2027-01-04T22:37:00.000Z" };
  at("2027-01-04T22:40:00Z"); sentLog.length = 0;
  await handlers.schedule();
  assert.strictEqual(sentLog.length, 1);
  assert.strictEqual(sentLog[0].notification.title, "새 강의 2개가 열렸어요");

  // 모의고사: 1/5 20:00 KST(11:00Z) 시작, 제한 80분 → 19:50 근처에 한 번
  col("assignments").m1 = { title: "미니모의고사 1회", classIds: ["pilot"], openAt: "2027-01-05T11:00:00.000Z", due: "2027-01-05T14:00:00.000Z", timeLimit: 80 };
  col("assignments").w1 = { title: "주간 과제", classIds: ["pilot"], openAt: "2027-01-05T11:00:00.000Z", due: "2027-01-08T14:00:00.000Z" };
  at("2027-01-05T10:40:00Z"); sentLog.length = 0; await handlers.schedule();
  assert.strictEqual(sentLog.length, 0, "20분 전은 아직");
  at("2027-01-05T10:50:00Z"); sentLog.length = 0; await handlers.schedule();
  assert.strictEqual(sentLog.length, 1);
  assert.ok(/미니모의고사 1회 · 오후 8시 시작 · 80분/.test(sentLog[0].notification.body), sentLog[0].notification.body);
  at("2027-01-05T10:55:00Z"); sentLog.length = 0; await handlers.schedule();
  assert.strictEqual(sentLog.length, 0, "모의고사는 한 번만");

  // 마감 전날: 1/7 21:00 KST(12:00Z). w1 마감 1/8 23:00 KST. s1은 이미 냄
  col("submissions").w1_s1 = { aid: "w1", uid: "s1", done: true };
  at("2027-01-07T11:55:00Z"); sentLog.length = 0; await handlers.schedule();
  assert.strictEqual(sentLog.length, 0, "20시 55분은 아직");
  at("2027-01-07T12:00:00Z"); sentLog.length = 0; await handlers.schedule();
  assert.strictEqual(sentLog.length, 1);
  assert.deepStrictEqual(sentLog[0].tokens, ["tB"], "안 낸 s2만");
  assert.strictEqual(sentLog[0].notification.body, "주간 과제 · 내일 오후 11시까지");
  at("2027-01-07T12:05:00Z"); sentLog.length = 0; await handlers.schedule();
  assert.strictEqual(sentLog.length, 0, "하루 한 번");
  // 알림 켠 반이 없으면 아무것도 안 보냄
  col("settings").push.classIds = [];
  col("lectures").l9 = { title: "9강", classIds: ["pilot"], at: "2027-01-07T12:06:00.000Z" };
  at("2027-01-07T12:10:00Z"); sentLog.length = 0; await handlers.schedule();
  assert.strictEqual(sentLog.length, 0);
  assert.ok(col("settings").pushServer.lastRun, "서버 상태 기록");
  // 자동 알림 기록이 pushes에 남고, 그 기록으로 sendPush가 다시 돌지 않는다
  const autos = Object.values(col("pushes")).filter((x) => x.auto);
  assert.ok(autos.length >= 3);
  Date.now = realNow;
  console.log("알림 서버 점검 통과");
})().catch((e) => { console.error(e); process.exit(1); });
