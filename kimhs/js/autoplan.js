/* 주간 묶음 하나를 반마다의 날짜로 풀어 「저장할 문서 목록」을 만든다. 화면·서버를 건드리지 않는 계산만 한다.
   모양은 선생님 화면의 「이번 주 한꺼번에 올리기」(teacher.js)와 현장 강의(live.js)가 저장하는 것과 같다.
   - 현장 강의 날 = D, 과제 1일차 = D+1 (한국 시각)
   - 강의와 과제는 일주일치가 한꺼번에 열린다. 여는 때는 묶음의 openDay·openTime을 따른다(지금은 수업 날 밤 11시 = openDay 0, 23:00)
   - 반마다 문서가 따로다: 이름 뒤에 반을 붙이고(w2-d1-lit-c1618) 원래 이름은 base에 적는다. teacher.js와 같은 규칙
   - 그 반에 이미 있는 같은 문서(예: 시범반의 w1-d1-lit)는 새로 만들지 않고 그 문서를 고쳐 쓴다(학생 기록이 이어짐) */
(function (root) {
  var DAY = 86400000, KST = 9 * 3600000, TAIL = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function parts(ymd) { var p = String(ymd).split("-"); return Date.UTC(+p[0], p[1] - 1, +p[2]); }
  function addYmd(ymd, n) { return new Date(parts(ymd) + n * DAY).toISOString().slice(0, 10); }
  function weekday(ymd) { return new Date(parts(ymd)).getUTCDay(); }
  // 한국 시각 day일차 hm → 저장하는 시각(UTC). 맥의 시간대가 달라도 같다
  function at(first, day, hm) { var h = String(hm || "00:00").split(":"); return new Date(parts(first) + (day - 1) * DAY + (+h[0] || 0) * 3600000 + (+h[1] || 0) * 60000 - KST).toISOString(); }
  function kst(iso) { return new Date(new Date(iso).getTime() + KST).toISOString().slice(0, 16).replace("T", " "); }
  function stable(o) {
    if (Array.isArray(o)) return "[" + o.map(stable).join(",") + "]";
    if (o && typeof o === "object") return "{" + Object.keys(o).sort().filter(function (k) { return o[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ":" + stable(o[k]); }).join(",") + "}";
    return JSON.stringify(o === undefined ? null : o);
  }
  // 저장할 수 없는 모양(목록 속 목록, 빈 값)이면 까닭
  function badShape(o, path) {
    if (o === undefined || (typeof o === "number" && !isFinite(o))) return path + " 값이 비어 있어요";
    if (!o || typeof o !== "object") return "";
    var ks = Object.keys(o);
    for (var i = 0; i < ks.length; i++) {
      if (Array.isArray(o) && Array.isArray(o[ks[i]])) return path + " 목록 안에 목록이 있어요";
      var r = badShape(o[ks[i]], path + "." + ks[i]); if (r) return r;
    }
    return "";
  }

  // 묶음이 온전한지: 강의마다 과제가 있고, 서로 가리키는 이름이 맞는지. 오늘처럼 과제가 통째로 빠진 묶음을 여기서 막는다
  function check(b) {
    var err = [], as = {}, ls = {};
    if (!b || b.kind !== "khs-week") return ["주간 묶음이 아니에요"];
    (b.assignments || []).forEach(function (a) { if (as[a.id]) err.push("과제 이름이 겹쳐요: " + a.id); as[a.id] = a; });
    (b.lectures || []).forEach(function (l) { if (ls[l.id]) err.push("강의 이름이 겹쳐요: " + l.id); ls[l.id] = l; });
    if (!(b.lectures || []).length) err.push("강의가 하나도 없어요");
    (b.lectures || []).forEach(function (l) {
      var na = l.needAssign;
      if (!na || !as[na.id]) err.push(l.title + ": 먼저 풀 과제가 묶음에 없어요");
      if (!(l.checks || []).length || !(l.quiz || []).length) err.push(l.title + ": 영상 속 문제나 확인 문제가 없어요");
      if (!(l.day >= 1 && l.day <= 7)) err.push(l.title + ": 일차가 이상해요");
    });
    (b.assignments || []).forEach(function (a) {
      if (a.type === "omr" && !(a.items || []).length) err.push(a.title + ": 문항이 없어요");
      if (a.sol && a.sol.lid && !ls[a.sol.lid]) err.push(a.title + ": 해설 강의가 묶음에 없어요");
    });
    var w = badShape(b, "묶음"); if (w && !/목록 안에 목록/.test(w)) err.push(w);
    return err;
  }

  // classes: [{ id, name, lesson: "2027-01-15"(현장 강의 날) }], have: { lectures, assignments, notices, materials, lessons } 지금 서버에 있는 것
  function build(b, classes, have) {
    var docs = [], warn = [], used = {}, last = Math.max.apply(null, b.lectures.map(function (l) { return l.day || 1; }));
    function mine(d, cid) { return (d.classIds || []).length === 1 && d.classIds[0] === cid; }
    function plain(t) { return String(t || "").replace(/\s*\([^)]*\)/g, "").trim(); }
    function resolve(col, base, title, c, url) {
      var want = base + "-" + c.id, L = have[col] || [];
      var hit = L.filter(function (d) { return mine(d, c.id) && (d.id === want || d.base === base || d.id === base || TAIL.some(function (t) { return d.id === base + "-" + t; })); });
      hit.sort(function (x, y) { return (y.id === want) - (x.id === want); });
      // 이름은 다르지만 그 반에 이미 있는 같은 것(예전에 손으로 올린 모의고사·공지·교재): 제목(괄호 빼고)이나 주소로 알아본다
      if (!hit.length && title) hit = L.filter(function (d) { return mine(d, c.id) && !used[col + "/" + d.id] && (col === "notices" ? d.title === title : (d.week || d.group || "") === b.week && ((url && d.url === url) || plain(d.title) === plain(title))); });
      if (hit.length) { used[col + "/" + hit[0].id] = 1; return hit[0]; }
      return { id: want, _new: true };
    }
    function put(col, id, data, old, c, label) {
      data.id = id;
      var bad = badShape(data, label); if (bad) throw new Error(bad);
      var a = clone(data), o = old && clone(old); delete a.at; if (o) delete o.at;
      var state = !old ? "new" : stable(a) === stable(o) ? "same" : "changed";
      if (state === "same") data.at = old.at;
      docs.push({ col: col, id: id, data: data, cls: c.id, label: label, state: state, old: old || null });
    }
    classes.forEach(function (c) {
      var first = addYmd(c.lesson, 1), map = {};
      function doc(col, base, title, url) { var r = resolve(col, base, title, c, url); map[base] = r.id; return r._new ? null : r; }
      var oldL = {}, oldA = {};
      b.lectures.forEach(function (l) { oldL[l.id] = doc("lectures", l.id, l.title); });
      b.assignments.forEach(function (a) { oldA[a.id] = doc("assignments", a.id, a.title); });
      b.lectures.forEach(function (l) {
        var n = clone(l); delete n.video; delete n.day;
        n.base = l.id; n.videoFile = l.videoFile || ""; n.classIds = [c.id];
        n.openAt = at(first, l.openDay != null ? l.openDay : 1, l.openTime); n.dueAt = at(first, l.dueDay != null ? l.dueDay : last + 1, l.dueTime || "07:00");
        ["openDay", "openTime", "dueDay", "dueTime"].forEach(function (k) { delete n[k]; });
        if (n.firstLock !== false) n.firstLock = true;
        n.needAssign = clone(l.needAssign); n.needAssign.id = map[l.needAssign.id];
        put("lectures", map[l.id], n, oldL[l.id], c, l.title);
      });
      b.assignments.forEach(function (x) {
        var n = clone(x); n.base = x.id; n.classIds = [c.id];
        n.due = at(first, x.dueDay || 5, x.dueTime || "23:00"); n.openAt = x.openDay != null ? at(first, x.openDay, x.openTime) : null;
        ["dueDay", "dueTime", "openDay", "openTime"].forEach(function (k) { delete n[k]; });
        if (n.sol && n.sol.lid) n.sol.lid = map[n.sol.lid];
        put("assignments", map[x.id], n, oldA[x.id], c, x.title);
      });
      (b.notices || []).forEach(function (x) {
        var n = clone(x), o = doc("notices", x.id, x.title); n.base = x.id; n.classIds = [c.id];
        n.start = x.start || addYmd(first, -1); n.end = x.end || addYmd(first, 5);
        put("notices", map[x.id], n, o, c, x.title);
      });
      (b.materials || []).forEach(function (x) {
        var n = clone(x), o = doc("materials", x.id, x.title, x.url); n.base = x.id; n.classIds = [c.id];
        n.openAt = x.openDay != null ? at(first, x.openDay, x.openTime) : (x.openAt || null); delete n.openDay; delete n.openTime;
        put("materials", map[x.id], n, o, c, x.title);
      });
      if (b.live) {
        var lv = b.live, id = lv.id + "-" + c.id, old = (have.assignments || []).filter(function (d) { return d.id === id; })[0] || null, shown = {};
        used["assignments/" + id] = 1;
        if (old) Object.keys(old.shown || {}).forEach(function (s) { if (lv.key[s]) shown[s] = clone(lv.key[s]); });
        put("assignments", id, { type: "live", live: lv.id, week: lv.week, title: lv.title, classIds: [c.id], date: c.lesson, time: c.time || lv.time || "", sends: clone(lv.sends), shown: shown, timer: (old && old.timer) || {} }, old, c, "현장 강의 「오늘 수업」 · " + lv.title);
      }
      // 같은 주차인데 이번 묶음에 없는 예전 것: 지우지 않고 알려만 준다
      var pre = new RegExp("^" + b.id + "(-|$)");
      ["lectures", "assignments", "notices", "materials"].forEach(function (col) {
        (have[col] || []).forEach(function (d) {
          if ((d.classIds || []).indexOf(c.id) < 0 || used[col + "/" + d.id] || !(pre.test(d.id) || d.week === b.week || d.group === b.week)) return;
          warn.push({ cls: c.id, kind: "old", col: col, id: d.id, title: d.title || d.id, shared: d.classIds.length > 1 });
        });
      });
    });
    if (b.live) {
      var kid = "livekey-" + b.live.id, ok = (have.lessons || []).filter(function (d) { return d.id === kid; })[0] || null;
      put("lessons", kid, { kind: "livekey", live: b.live.id, week: b.live.week, key: clone(b.live.key) }, ok, { id: "" }, "현장 강의 정답(선생님만 봄)");
    }
    return { docs: docs, warn: warn };
  }

  // 올린 뒤 다시 읽은 것과 견준다. 빠졌거나 다른 문서의 이름을 돌려준다
  function verify(docs, got) {
    var out = [];
    docs.forEach(function (d) {
      var g = got[d.col + "/" + d.id];
      if (!g) return out.push({ doc: d, why: "서버에 없어요" });
      var a = clone(d.data), c = clone(g); delete a.at; delete c.at;
      if (d.data.type === "live") { delete a.shown; delete c.shown; delete a.timer; delete c.timer; } // 수업 중에 바뀔 수 있는 칸
      if (stable(a) !== stable(c)) out.push({ doc: d, why: "올린 것과 내용이 달라요" });
    });
    return out;
  }
  // 올리는 차례: 과제 → 강의 → 자료·현장 강의 → 공지. 중간에 끊겨도 '과제 없는 강의'가 남지 않게
  function order(docs) { var r = { lessons: 0, assignments: 1, lectures: 2, materials: 3, notices: 4 }; return docs.slice().sort(function (a, b) { return r[a.col] - r[b.col]; }); }

  var P = { check: check, build: build, verify: verify, order: order, addYmd: addYmd, weekday: weekday, kst: kst, stable: stable, TAIL: TAIL };
  if (typeof module !== "undefined" && module.exports) module.exports = P;
  else { root.KHS = root.KHS || {}; root.KHS.plan = P; }
})(typeof window === "undefined" ? this : window);
