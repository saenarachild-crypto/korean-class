/* 김현석 국어 · 알림 서버 (Cloud Functions 2세대, 서울 리전)
   1) sendPush: 선생님이 pushes 문서를 만들면(공지·직접·시험) 그 반 학생 기기로 보낸다.
   2) autoPush: 5분마다 돌며
      - 새 강의가 열리면 (밤 11시~아침 7시 30분 사이에 열린 것은 아침 7시 30분 이후 첫 회차에)
      - 과제 마감 전날 밤(설정한 시각), 아직 안 낸 학생에게만
      - 모의고사(제한 시간이 있는 과제) 열리기 약 10분 전
      알림을 보낸다. settings/push의 '알림 켠 반'에만 보낸다.
   보낸 기록은 pushes에, 같은 알림을 두 번 보내지 않게 pushLog에 남긴다. */
"use strict";
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const REGION = "asia-northeast3";
const SITE = "https://saenarachild-crypto.github.io/korean-class/kimhs/";
const ICON = SITE + "icon-192.png";
const HOUR = 3600000, KST = 9 * HOUR;

/* ---------- 시간 (한국 시각) ---------- */
function kstParts(ms) { const d = new Date(ms + KST); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() }; }
function kstMidnight(ms, plusDays) { const p = kstParts(ms); return Date.UTC(p.y, p.m - 1, p.d + (plusDays || 0)) - KST; }
function ymdKst(ms) { const p = kstParts(ms); return p.y + String(p.m).padStart(2, "0") + String(p.d).padStart(2, "0"); }
function hhmm(iso) { const p = kstParts(new Date(iso).getTime()); return (p.h < 12 ? "오전 " : "오후 ") + (p.h % 12 || 12) + "시" + (p.min ? " " + p.min + "분" : ""); }
// 밤 11시부터 아침 7시 30분까지는 강의 알림을 미룬다
function quiet(ms) { const p = kstParts(ms), t = p.h * 60 + p.min; return t >= 23 * 60 || t < 7 * 60 + 30; }

/* ---------- 받을 사람 ---------- */
function chunks(a, n) { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; }
function intersect(a, b) { return (a || []).filter((x) => (b || []).indexOf(x) >= 0); }
async function studentsIn(classIds) {
  const seen = {}, out = [];
  for (const ch of chunks(classIds, 30)) {
    const snap = await db.collection("users").where("classIds", "array-contains-any", ch).get();
    snap.forEach((d) => { const u = d.data(); u.uid = d.id; if (u.role === "student" && u.status === "active" && !seen[u.uid]) { seen[u.uid] = 1; out.push(u); } });
  }
  return out;
}
async function tokensOf(uids) {
  const out = [];
  for (const ch of chunks(uids, 30)) {
    const snap = await db.collection("pushTokens").where("uid", "in", ch).get();
    snap.forEach((d) => { const t = d.data(); if (t.token) out.push({ token: t.token, uid: t.uid, id: d.id }); });
  }
  return out;
}
function safeUrl(u) { return /^app\.html(\?[alnm]=[A-Za-z0-9_-]{1,80})?$/.test(u || "") ? SITE + u : SITE + "app.html"; }
const BAD = ["messaging/registration-token-not-registered", "messaging/invalid-registration-token", "messaging/invalid-argument"];
// uids의 모든 기기로 보낸다. 없어진 기기 주소는 지운다
async function sendTo(uids, msg) {
  const toks = await tokensOf(uids);
  let sent = 0, failed = 0; const reached = {};
  for (const ch of chunks(toks, 500)) {
    const res = await admin.messaging().sendEachForMulticast({
      tokens: ch.map((t) => t.token),
      notification: { title: String(msg.title).slice(0, 60), body: String(msg.body || "").slice(0, 180) },
      webpush: { notification: { icon: ICON, badge: ICON, lang: "ko" }, fcmOptions: { link: safeUrl(msg.url) } },
      data: { url: safeUrl(msg.url), kind: msg.kind || "" }
    });
    const dels = [];
    res.responses.forEach((r, i) => {
      if (r.success) { sent++; reached[ch[i].uid] = 1; return; }
      failed++;
      const code = r.error && r.error.code;
      if (BAD.indexOf(code) >= 0) dels.push(db.collection("pushTokens").doc(ch[i].id).delete().catch(() => null));
      else logger.warn("push fail", code);
    });
    await Promise.all(dels);
  }
  return { sent, failed, devices: toks.length, students: Object.keys(reached).length };
}
// 같은 알림을 두 번 보내지 않게 먼저 자리를 잡는다(이미 있으면 false)
async function claim(id, extra) {
  try { await db.collection("pushLog").doc(id).create(Object.assign({ at: new Date().toISOString() }, extra || {})); return true; }
  catch (e) { if (e.code === 6 || /already exists/i.test(e.message || "")) return false; throw e; }
}
async function record(kind, msg, classIds, r) {
  await db.collection("pushes").add({ kind, title: msg.title, body: msg.body || "", url: msg.url || "app.html", classIds, status: "sent", auto: true,
    sent: r.sent, failed: r.failed, devices: r.devices, students: r.students, at: new Date().toISOString() });
}
// 학생마다 묶인 항목을 같은 묶음끼리 모아 한 번씩 보낸다
async function sendGrouped(byUid, build, kind) {
  const groups = {};
  Object.keys(byUid).forEach((uid) => {
    const items = byUid[uid].sort((a, b) => (a.id < b.id ? -1 : 1));
    const key = items.map((x) => x.id).join("|");
    (groups[key] = groups[key] || { items, uids: [], classIds: {} }).uids.push(uid);
    items.forEach((x) => (x.cls || []).forEach((c) => { groups[key].classIds[c] = 1; }));
  });
  let total = 0;
  for (const k of Object.keys(groups)) {
    const g = groups[k], msg = build(g.items);
    msg.kind = kind;
    const r = await sendTo(g.uids, msg);
    total += r.sent;
    await record(kind, msg, Object.keys(g.classIds), r);
  }
  return total;
}

/* ---------- 1) 선생님이 보내는 알림 ---------- */
exports.sendPush = onDocumentCreated({ document: "pushes/{id}", region: REGION }, async (event) => {
  const snap = event.data; if (!snap) return;
  const p = snap.data();
  if (p.status !== "queued") return; // 자동 알림 기록은 건너뜀
  try {
    const by = p.by ? await db.collection("users").doc(p.by).get() : null;
    if (!by || !by.exists || by.data().role !== "teacher") throw new Error("선생님 계정이 아니에요");
    if (!p.title) throw new Error("제목이 없어요");
    let uids;
    if (p.kind === "test") uids = [p.by];
    else {
      if (!p.classIds || !p.classIds.length) throw new Error("받을 반이 없어요");
      uids = (await studentsIn(p.classIds)).map((u) => u.uid);
    }
    const r = await sendTo(uids, { title: p.title, body: p.body, url: p.url, kind: p.kind });
    await snap.ref.update({ status: "sent", sent: r.sent, failed: r.failed, devices: r.devices, students: r.students, sentAt: new Date().toISOString() });
  } catch (e) {
    logger.error("sendPush", e);
    await snap.ref.update({ status: "error", error: String(e.message || e).slice(0, 200) });
  }
});

/* ---------- 2) 자동 알림 ---------- */
async function lectureJob(now, st, since) {
  const nowIso = new Date(now).toISOString(), from = new Date(Math.max(since, now - 12 * HOUR)).toISOString();
  const [a, b] = await Promise.all([
    db.collection("lectures").where("openAt", ">", from).where("openAt", "<=", nowIso).get(),
    db.collection("lectures").where("at", ">", from).where("at", "<=", nowIso).get()
  ]);
  const list = {}, add = (d) => { const l = d.data(); l.id = d.id; list[l.id] = l; };
  a.forEach(add); b.forEach((d) => { if (!d.data().openAt) add(d); });
  const byUid = {};
  for (const l of Object.values(list)) {
    const cls = intersect(l.classIds, st.classIds); if (!cls.length) continue;
    if (!(await claim("lec_" + l.id, { ref: l.id }))) continue;
    (await studentsIn(cls)).forEach((u) => { (byUid[u.uid] = byUid[u.uid] || []).push({ id: l.id, title: l.title, cls: intersect(u.classIds, cls) }); });
  }
  return sendGrouped(byUid, (items) => items.length === 1
    ? { title: "새 강의가 열렸어요", body: items[0].title, url: "app.html?l=" + items[0].id }
    : { title: "새 강의 " + items.length + "개가 열렸어요", body: items[0].title + " 외 " + (items.length - 1) + "개", url: "app.html" }, "lecture");
}
async function mockJob(now, st) {
  const snap = await db.collection("assignments").where("openAt", ">", new Date(now).toISOString()).where("openAt", "<=", new Date(now + 12 * 60000).toISOString()).get();
  const byUid = {};
  for (const d of snap.docs) {
    const x = d.data(); x.id = d.id;
    if (!(x.timeLimit > 0)) continue;
    const cls = intersect(x.classIds, st.classIds); if (!cls.length) continue;
    if (!(await claim("mock_" + x.id + "_" + x.openAt, { ref: x.id }))) continue;
    (await studentsIn(cls)).forEach((u) => { (byUid[u.uid] = byUid[u.uid] || []).push({ id: x.id, title: x.title, openAt: x.openAt, timeLimit: x.timeLimit, cls: intersect(u.classIds, cls) }); });
  }
  return sendGrouped(byUid, (items) => ({ title: "곧 모의고사가 열려요", body: items[0].title + " · " + hhmm(items[0].openAt) + " 시작 · " + items[0].timeLimit + "분", url: "app.html?a=" + items[0].id }), "mock");
}
async function dueJob(now, st) {
  const p = kstParts(now), hour = st.dueHour == null ? 21 : st.dueHour;
  if (p.h < hour || p.h >= 23) return 0;
  if (!(await claim("due_" + ymdKst(now)))) return 0;
  const a = new Date(kstMidnight(now, 1)).toISOString(), b = new Date(kstMidnight(now, 2)).toISOString(), nowIso = new Date(now).toISOString();
  const snap = await db.collection("assignments").where("due", ">=", a).where("due", "<", b).get();
  const byUid = {};
  for (const d of snap.docs) {
    const x = d.data(); x.id = d.id;
    if (x.openAt && x.openAt > nowIso) continue; // 아직 안 열린 과제
    const cls = intersect(x.classIds, st.classIds); if (!cls.length) continue;
    const studs = await studentsIn(cls);
    const subs = await Promise.all(studs.map((u) => db.collection("submissions").doc(x.id + "_" + u.uid).get()));
    studs.forEach((u, i) => {
      const s = subs[i].exists ? subs[i].data() : null;
      if (s && s.done) return;
      (byUid[u.uid] = byUid[u.uid] || []).push({ id: x.id, title: x.title, due: x.due, cls: intersect(u.classIds, cls) });
    });
  }
  return sendGrouped(byUid, (items) => items.length === 1
    ? { title: "내일 마감이에요", body: items[0].title + " · 내일 " + hhmm(items[0].due) + "까지", url: "app.html?a=" + items[0].id }
    : { title: "내일 마감 과제 " + items.length + "개", body: items.map((x) => x.title).join(", "), url: "app.html" }, "due");
}

exports.autoPush = onSchedule({ schedule: "every 5 minutes", timeZone: "Asia/Seoul", region: REGION, maxInstances: 1, retryCount: 0 }, async () => {
  const now = Date.now();
  const srvRef = db.collection("settings").doc("pushServer");
  const srv = await srvRef.get();
  const firstRun = srv.exists && srv.data().firstRun ? new Date(srv.data().firstRun).getTime() : now; // 서버를 처음 올리기 전에 열린 강의는 알리지 않는다
  await srvRef.set({ lastRun: new Date(now).toISOString(), firstRun: new Date(firstRun).toISOString() }, { merge: true });
  const sd = await db.collection("settings").doc("push").get();
  const st = sd.exists ? sd.data() : null;
  if (!st || !st.classIds || !st.classIds.length) return;
  const auto = st.auto || {};
  const out = {};
  try { if (auto.mock !== false) out.mock = await mockJob(now, st); } catch (e) { logger.error("mock", e); }
  try { if (auto.lecture !== false && !quiet(now)) out.lecture = await lectureJob(now, st, firstRun); } catch (e) { logger.error("lecture", e); }
  try { if (auto.due !== false) out.due = await dueJob(now, st); } catch (e) { logger.error("due", e); }
  if (Object.keys(out).some((k) => out[k])) logger.info("autoPush", out);
});

exports._test = { kstParts, kstMidnight, ymdKst, hhmm, quiet, safeUrl, intersect, chunks };
