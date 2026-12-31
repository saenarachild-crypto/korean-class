/* 「이번 주 올리기」 화면. 맥의 도우미(server.py)가 녹음·영상·묶음을 준비하면, 반별 날짜를 보여 주고 확인 한 번으로 올린다.
   올리기는 선생님 구글 로그인으로만 한다(저장 규칙 그대로). 올린 뒤에는 서버에서 다시 읽어 빠진 것이 없는지 견준다. */
(function () {
  var S = KHS.store, P = KHS.plan, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  function dstr(ymd) { var p = ymd.split("-"); return +p[1] + "월 " + +p[2] + "일(" + WD[P.weekday(ymd)] + ")"; }
  function kd(iso) { return P.kst(iso).slice(0, 10); }
  function kh(iso) { return P.kst(iso).slice(11); }
  function today() { return P.kst(new Date().toISOString()).slice(0, 10); }
  function mb(n) { return Math.max(1, Math.round(n / 1048576)) + "MB"; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- 맥의 도우미와 이야기하기 ---------- */
  var h = new URLSearchParams(location.hash.slice(1)), port = h.get("p"), token = h.get("t");
  try { if (token) { sessionStorage.setItem("khs-auto", JSON.stringify([port, token])); history.replaceState(null, "", location.pathname); } else { var sv = JSON.parse(sessionStorage.getItem("khs-auto") || "[]"); port = sv[0]; token = sv[1]; } } catch (e) { /* 그대로 */ }
  var BASE = "http://localhost:" + (/^\d{2,5}$/.test(port || "") ? port : "8765"), LOCAL = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  function call(path, body, raw) {
    return fetch(BASE + path, { method: body ? "POST" : "GET", headers: Object.assign({ "X-KHS": token || "" }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined, cache: "no-store" })
      .then(function (r) {
        if (raw && r.ok) return r.blob();
        return r.json().then(function (j) { if (!r.ok) throw Object.assign(new Error(j.error || "도우미 오류"), { known: 1 }); return j; });
      });
  }

  var hello = null, wk = null, weekN = null, me = null, classes = null, conf = null, site = null;
  var pk = null;      // { n, bundle, videos, notes, deadLinks, soonLinks, paths }
  var have = null, sel = {}, plan = null, busy = false, result = null, err = "", down = 0;

  function html(id, s) { var el = $("#" + id); if (el._h !== s) { el._h = s; el.innerHTML = s; return true; } return false; }

  /* ---------- 맨 위: 연결·로그인 ---------- */
  function drawTop() {
    var s = "";
    if (stale) s = '<div class="card"><h2>이 창은 예전 것이에요</h2><p>이 창은 닫고 「이번주_올리기」를 다시 더블클릭해 주세요.</p></div>';
    else if (!token) s = '<div class="card"><h2>맥에서 열어 주세요</h2><p>이 화면은 맥의 「이번주_올리기」를 더블클릭하면 저절로 열려요. 주소만 열면 쓸 수 없어요.</p></div>';
    else if (!hello) s = '<div class="card"><h2>' + (down > 2 ? "맥의 도우미와 연결되지 않았어요" : "연결하는 중이에요") + '</h2>' + (down > 2 ? '<p>두 가지를 봐 주세요.</p><ol><li>검은 창(터미널)이 열려 있나요? 닫혔으면 「이번주_올리기」를 다시 더블클릭하세요.</li><li>크롬이 「이 기기의 다른 앱에 접근」을 물었다면 <b>허용</b>을 눌러 주세요. 지나쳤다면 주소창 왼쪽 단추 › 사이트 설정에서 허용으로 바꿔요.</li></ol>' : '<p class="sub">크롬이 이 기기의 앱에 접근해도 되는지 물으면 「허용」을 눌러 주세요.</p>') + '</div>';
    else if (hello.api !== 1) s = '<div class="warn">맥의 도구와 이 화면의 버전이 달라요. Claude에게 새 꾸러미를 받아 주세요.</div>';
    else {
      if (hello.error) s += '<div class="warn"><b>확인이 필요해요.</b> ' + esc(hello.error) + '</div>';
      if (!LOCAL && me === false) s += '<div class="card"><h2>로그인이 필요해요</h2><p>선생님 화면에서 쓰는 구글 계정으로 로그인해 주세요. 한 번 하면 다음부터는 묻지 않아요.</p><button class="btn pri" id="login">구글로 로그인</button></div>';
      if (!LOCAL && me && me.role !== "teacher") s += '<div class="card"><h2>선생님 계정이 아니에요</h2><p>' + esc(me.error || (me.email || "") + " 계정으로 들어와 있어요. 선생님 계정으로 다시 로그인해 주세요.") + '</p><button class="btn" id="logout">다른 계정으로</button></div>';
    }
    if (html("top", s)) {
      if ($("#login")) $("#login").onclick = function () { S.signIn().catch(function (e) { err = e.message; drawUp(); }); };
      if ($("#logout")) $("#logout").onclick = function () { S.signOut(); };
    }
    $("#who").textContent = me && me.role === "teacher" ? (me.name || "선생님") + " 로그인됨" : "";
  }

  /* ---------- 사이트 파일 ---------- */
  // 이번 주 올리기와 한 번에 올릴 수 있는 사이트 파일이 있는지(확인은 한 번만)
  function together() { return !!(!LOCAL && site && site.files && site.files.length && site.ok && site.key && pk && plan && chosen().length && wk && wk.ready && !result && !err); }
  function pushSite() {
    if (!together()) return Promise.resolve();
    var m = {}; site.files.forEach(function (f) { m[f.path] = f.sha; }); siteDone = false; prog("사이트 파일 " + site.files.length + "개 올리는 중", 0);
    return call("/api/site/push", { head: site.head, files: m }).then(function wait() {
      return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return call("/api/hello"); }).then(function (x) {
        if (x.site.state === "error") throw new Error(x.site.error);
        if (x.site.state === "pushing") return wait();
        pk.soonLinks = []; hello = x; drawSite();
      });
    });
  }
  function drawSite() {
    var st = hello && hello.site || { state: "idle" }, s = "";
    if (/^(live|slow)$/.test(st.state) && siteDone && site && (site.files || []).length) st = { state: "idle" };   // 지난번에 다 올린 뒤 새 꾸러미가 들어왔으면 새로 올릴 것을 보여 준다
    if (st.state === "pushing") s = '<div class="card"><h2>사이트에 올리는 중이에요</h2></div>';
    else if (st.state === "waiting") s = '<div class="card"><h2>올렸어요. 새 화면이 뜨기를 기다리는 중이에요</h2><p class="sub">GitHub이 사이트를 새로 만드는 데 몇 분 걸려요. 다 뜨면 여기서 알려 드려요. 아직 ' + (st.left || []).length + '개 남았어요.</p></div>';
    else if (st.state === "slow") s = '<div class="card"><h2>올라갔는데 새 화면이 아직 안 떠요</h2><p>파일은 GitHub에 잘 들어갔어요. GitHub이 늦을 때가 있으니 잠시 뒤 다시 봐 주세요. 다시 올릴 필요는 없어요.</p></div>';
    else if (st.state === "live") s = '<div class="card"><h2>사이트가 새 파일로 바뀌었어요</h2><ul class="oks"><li>GitHub에 올린 파일 ' + (st.files || []).length + '개를 다시 읽어 확인했어요</li><li>학생이 보는 주소에도 새 파일이 떴어요</li></ul>' + (LOCAL ? '<p style="margin-top:12px">이제 「이번주_올리기」를 다시 더블클릭하면 로그인된 화면이 열려요.</p>' : '') + '</div>';
    else if (st.state === "error") s = '<div class="card"><h2>사이트에 올리지 못했어요</h2><p>' + esc(st.error) + '</p><button class="btn" id="sre">다시 확인</button></div>';
    if (st.state === "idle" || st.state === "error") {
      if (site && site.files && site.files.length) {
        s += '<div class="card"><h2>사이트에 올릴 파일이 ' + site.files.length + '개 있어요</h2><p class="sub">' + esc(site.titles.join(" · ")) + '</p><ul class="files">' + site.files.map(function (f) {
          return '<li><b>' + esc(f.path) + '</b><span>' + (f.why ? esc(f.why) : f.new ? "새 파일 · " + mb(f.size) : f.add == null ? "바뀜" : "바뀐 줄 +" + f.add + " −" + f.del) + '</span></li>'; }).join("") + '</ul>' +
          (site.problems.length ? '<div class="warn"><b>확인할 것이 있어서 올리지 않아요.</b> 이 화면을 Claude에게 보여 주세요.<ul>' + site.problems.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + '</ul></div>' : '') +
          (site.warn && site.warn.length ? '<div class="warn"><ul>' + site.warn.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + '</ul></div>' : '') +
          (site.files.some(function (f) { return f.diff; }) ? '<details><summary>바뀐 줄 보기</summary><pre>' + esc(site.files.filter(function (f) { return f.diff; }).map(function (f) { return "■ " + f.path + "\n" + f.diff; }).join("\n\n")) + '</pre></details>' : '') +
          (together() ? '<p class="sub" style="margin-top:12px">아래에서 「올리기」를 누르면 함께 올라가요. 누구나 볼 수 있는 사이트에 올라가요.</p>' : site.key ? '<div class="row"><button class="btn pri" id="spush"' + (site.problems.length ? " disabled" : "") + '>확인했어요, 사이트에 올리기</button><span class="sub">누구나 볼 수 있는 사이트에 올라가요</span></div>'
            : '<div class="warn">이 맥이 아직 GitHub에 등록되지 않았어요. 「처음_한번」을 먼저 열어 주세요.</div>') + '</div>';
      } else if (site && site.problems && site.problems.length) s += '<div class="warn">' + esc(site.problems[0]) + '</div>';
    }
    if (html("site", s)) {
      if ($("#spush")) $("#spush").onclick = function () { this.disabled = true; var m = {}; site.files.forEach(function (f) { m[f.path] = f.sha; }); siteDone = false; call("/api/site/push", { head: site.head, files: m }).then(tick, function (e) { hello.site = { state: "error", error: e.message }; drawSite(); }); };
      if ($("#sre")) $("#sre").onclick = function () { loadSite(true); };
    }
  }
  function loadSite(force) { if (site && !force) return; site = site || {}; call("/api/site").then(function (r) { site = r; if (force && hello) hello.site = { state: "idle" }; drawSite(); }, function (e) { site = { files: [], titles: [], problems: ["사이트 상태를 보지 못했어요: " + e.message] }; drawSite(); }); }

  /* ---------- 녹음과 영상 ---------- */
  var ST = { done: ["완성", "done"], norec: ["녹음 기다림", ""], missing: ["빠진 줄 있음", "bad"], todo: ["영상 만들 차례", ""], failed: ["만들지 못함", "bad"] };
  function drawRec() {
    var s = "";
    if (hello && wk) {
      var L = wk.lectures, nd = L.filter(function (l) { return l.state === "done"; }).length, nr = L.filter(function (l) { return l.parts || l.state === "done"; }).length, miss = L.filter(function (l) { return l.state === "missing"; }), fail = L.filter(function (l) { return l.state === "failed"; }), j = wk.job;
      s = '<div class="card"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><h2 style="margin:0">' + (wk.ready ? weekN + '주차 영상 ' + L.length + '편이 다 됐어요' : j ? '영상을 만들고 있어요 · ' + j.i + '/' + j.of : nr < L.length ? '녹음 ' + nr + '/' + L.length + '편 들어왔어요' : '녹음이 다 모였어요') + '</h2>' +
        (hello.weeks.length > 1 ? '<select id="wsel" aria-label="주차" style="margin-left:auto">' + hello.weeks.map(function (n) { return '<option value="' + n + '"' + (n === weekN ? " selected" : "") + '>' + n + '주차</option>'; }).join("") + '</select>' : '') + '</div>' +
        '<p class="sub" style="margin-top:6px">' + (wk.ready ? '아래에서 날짜를 확인하고 올리면 돼요.' : j ? '편마다 몇 분씩 걸려요. 이 창과 검은 창을 열어 두면 저절로 이어져요.' : nr < L.length ? '녹음 파일을 ' + wk.sources.map(function (x) { return "「" + esc(x === "Downloads" ? "다운로드" : x) + "」"; }).join("나 ") + ' 폴더에 넣으면 저절로 가져와요. 다 모이면 영상도 저절로 만들어요.' : '곧 영상을 만들기 시작해요.') + '</p>' +
        (nd < L.length ? '<div class="bar" role="progressbar" aria-label="완성한 영상" aria-valuemin="0" aria-valuemax="' + L.length + '" aria-valuenow="' + nd + '"><i style="width:' + nd / L.length * 100 + '%"></i></div>' : '') +
        (wk.ready ? '<details><summary>영상 목록 보기</summary>' : '') + '<ul class="recs">' + L.map(function (l) {
          var a = j && j.id === l.id ? ["만드는 중", ""] : ST[l.state] || ["", ""];
          return '<li class="' + a[1] + '"><b>' + esc(l.title.replace(/^\d+주차 (\d+)일(?:차)? (문학|독서).*$/, "$1일차 $2")) + '</b><span class="st">' + (l.state === "missing" ? l.missing + "줄 빠짐" : a[0]) + '</span></li>'; }).join("") + '</ul>' + (wk.ready ? '</details>' : '') +
        (miss.length ? '<div class="warn"><b>빠진 줄이 있는 녹음이 있어요.</b><ul>' + miss.map(function (l) { return "<li>" + esc(l.title) + " · " + l.missing + "줄</li>"; }).join("") + '</ul><p style="margin:8px 0 0">그 줄만 이어서 녹음해 넣거나, 빠진 채로 만들 수 있어요.</p><div class="row"><button class="btn s" id="missok">빠진 채로 만들기</button></div></div>' : '') +
        (fail.length ? '<div class="warn"><b>두 번 해 봤지만 만들지 못한 영상이 있어요.</b><ul>' + fail.map(function (l) { return "<li>" + esc(l.title) + " · " + esc(l.why) + "</li>"; }).join("") + '</ul><div class="row"><button class="btn s" id="refail">다시 해 보기</button><span>또 안 되면 이 화면을 Claude에게 보여 주세요.</span></div></div>' : '') +
        (hello.waiting.length ? '<details><summary>기다리는 파일 ' + hello.waiting.length + '개</summary><pre>' + esc(hello.waiting.join("\n")) + '</pre></details>' : '') + '</div>';
    } else if (hello && !hello.weeks.length) s = '<div class="card"><h2>아직 주차 꾸러미가 없어요</h2><p>Claude가 드린 「N주차_꾸러미.zip」을 다운로드 폴더에 받아 두면 저절로 가져와요.</p></div>';
    if (html("rec", s)) {
      if ($("#wsel")) $("#wsel").onchange = function () { weekN = +this.value; weekPicked = true; wk = pk = plan = result = null; have = null; sel = {}; err = ""; drawUp(); tick(); };
      if ($("#missok")) $("#missok").onclick = function () { this.disabled = true; call("/api/build", { n: weekN, missingOk: miss.map(function (l) { return l.id; }) }).then(tick); };
      if ($("#refail")) $("#refail").onclick = function () { this.disabled = true; call("/api/build", { n: weekN, ids: fail.map(function (l) { return l.id; }) }).then(tick); };
    }
    html("log", hello && hello.log.length ? '<details><summary>진행 기록</summary><pre>' + esc(hello.log.slice(-40).join("\n")) + '</pre></details>' : '');
  }
  var weekPicked = false, stale = "";

  /* ---------- 서버에서 지금 있는 것 읽기 ---------- */
  function db() { return firebase.firestore(); }
  function limit(p, sec, what) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error(what + " 응답이 없어요. 인터넷 연결을 확인하고 다시 눌러 주세요")); }, sec * 1000); })]); }
  function readAll() {
    var out = {}, cols = ["lectures", "assignments", "notices", "materials"];
    return limit(Promise.all(cols.map(function (c) { return db().collection(c).get({ source: "server" }).then(function (q) { out[c] = []; q.forEach(function (d) { var o = d.data(); o.id = o.id || d.id; out[c].push(o); }); }); })
      .concat([db().collection("lessons").where("kind", "==", "livekey").get({ source: "server" }).then(function (q) { out.lessons = []; q.forEach(function (d) { out.lessons.push(d.data()); }); })])), 60, "서버").then(function () { return out; });
  }
  function hex(b64) { return atob(b64).split("").map(function (c) { return ("0" + c.charCodeAt(0).toString(16)).slice(-2); }).join(""); }
  function storage() { return firebase.storage ? Promise.resolve() : new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "https://www.gstatic.com/firebasejs/" + firebase.SDK_VERSION + "/firebase-storage-compat.js"; s.onload = ok; s.onerror = function () { no(new Error("영상 저장소를 열지 못했어요")); }; document.head.appendChild(s); }); }
  function chain(list, f) { var out = []; return list.reduce(function (p, x) { return p.then(function () { return f(x); }).then(function (r) { out.push(r); }); }, Promise.resolve()).then(function () { return out; }); }
  function meta(path) { return limit(firebase.storage().ref(path).getMetadata().then(function (m) { return m; }, function (e) { if (e && e.code === "storage/object-not-found") return null; throw e; }), 90, "영상 저장소"); }
  // 영상마다 이미 올라간 것이 있으면 그것을 쓴다(내용이 똑같은지 md5로 확인). 반마다 다시 올리지 않는다
  function findVideos(videos, H) {
    return storage().then(function () {
      var st = firebase.storage(), sec = window.KHS_RETRY || 60; st.setMaxUploadRetryTime(sec * 1000); st.setMaxOperationRetryTime(sec * 1000); // 인터넷이 끊기면 1분 만에 알려 준다(기본은 10분)
      return chain(videos, function (v) {
        var want = "lectures/" + v.id + "-" + hex(v.md5).slice(0, 10) + ".mp4", cand = [want];
        H.lectures.forEach(function (l) { if ((l.base === v.id || l.id === v.id || l.slug === v.id) && /^lectures\//.test(l.videoFile || "") && cand.indexOf(l.videoFile) < 0) cand.push(l.videoFile); });
        return chain(cand, function (p) { return meta(p).then(function (m) { return m && m.md5Hash === v.md5 ? p : null; }); }).then(function (r) { r = r.filter(Boolean); v.path = r[0] || want; v.up = !!r[0]; });
      });
    });
  }

  /* ---------- 확인 ---------- */
  var DEF = null;
  function defaultLesson(c) {
    var L = (have.assignments || []).filter(function (a) { return a.type === "live" && a.classIds.length === 1 && a.classIds[0] === c.id && /^\d{4}-\d\d-\d\d$/.test(a.date || ""); }).map(function (a) { return { n: parseInt(a.week, 10), d: a.date }; }).filter(function (x) { return x.n > 0 && x.n <= weekN; }).sort(function (a, b) { return b.n - a.n; });
    var cf = conf.classes[c.id], m = /\((일|월|화|수|목|금|토)\)|(일|월|화|수|목|금|토)요일/.exec(c.name || ""), def = m && DEF[WD.indexOf(m[1] || m[2])];
    if (L.length && (cf || def)) return P.addYmd(L[0].d, 7 * (weekN - L[0].n));     // 지난주 수업 날에서 한 주 뒤(쉰 주가 있어도 맞게)
    var f = cf ? cf.first : def; return f ? P.addYmd(f, 7 * (weekN - 1)) : null;
  }
  function chosen() { return classes.filter(function (c) { return sel[c.id] && sel[c.id].on && sel[c.id].lesson; }).map(function (c) { return { id: c.id, name: c.name, lesson: sel[c.id].lesson }; }); }
  function prepare() { // 묶음과 서버 상태를 읽어 확인 화면을 만든다
    var n = weekN; busy = true; err = ""; drawUp();
    return Promise.all([call("/api/bundle?n=" + n), S.listClasses(), readAll(), call("/api/config")]).then(function (r) {
      var e = P.check(r[0].bundle); if (r[0].bundle.live && KHS.live) e = e.concat(KHS.live.check(r[0].bundle.live));
      if (e.length) throw new Error("묶음을 고쳐야 해요: " + e[0]);
      classes = r[1]; have = r[2]; conf = r[3]; DEF = conf["처음수업"] || {}; pk = r[0]; pk.n = n;
      return findVideos(pk.videos, have);
    }).then(function () {
      if (n !== weekN) { busy = false; return; }
      classes.forEach(function (c) { if (!sel[c.id]) { var d = defaultLesson(c); sel[c.id] = { on: !!d, lesson: d || "" }; } });
      replan(); busy = false; drawUp();
    }).catch(function (e) { busy = false; if (n !== weekN) return; pk = null; err = e.message; drawUp(); });
  }
  function filled() { var b = clone(pk.bundle); b.lectures.forEach(function (l) { pk.videos.forEach(function (v) { if (v.id === l.id) l.videoFile = v.path; }); }); return b; }
  function replan() { plan = P.build(filled(), chosen(), have); }
  function count(docs, s) { return docs.filter(function (d) { return d.state === s; }).length; }
  function dayRows(c, docs) {
    var by = {}, rows = [], lesson = c.lesson;
    function add(ymd, hm, t) { (by[ymd] = by[ymd] || []).push([hm, t]); }
    docs.forEach(function (d) {
      var x = d.data;
      if (x.type === "live") add(x.date, x.time || "", "현장 강의" + (x.time ? " " + x.time : "") + " · 학생 앱에 「오늘 수업」이 떠요");
      else if (d.col === "assignments" && x.timeLimit) add(kd(x.openAt), kh(x.openAt), (x.type === "drill" ? "암기 쪽지" : "실전 모의고사") + " " + kh(x.openAt) + "~" + kh(x.due));
    });
    var op = {}; docs.forEach(function (d) { var a = d.col === "assignments" && d.data.sol; if ((a || d.col === "lectures") && d.data.openAt) { var o = op[d.data.openAt] = op[d.data.openAt] || [0, 0]; o[a ? 0 : 1]++; } });
    Object.keys(op).forEach(function (x) { add(kd(x), kh(x), "과제 " + op[x][0] + "개와 강의 " + op[x][1] + "편이 " + kh(x) + "에 열려요"); });
    var due = {}; docs.forEach(function (d) { if (d.col === "assignments" && d.data.sol && d.data.due) due[d.data.due + "|과제 마감 "] = 1; if (d.col === "lectures") due[d.data.dueAt + "|강의 볼 마감 "] = 1; });
    Object.keys(due).forEach(function (x) { x = x.split("|"); add(kd(x[0]), kh(x[0]), x[1] + kh(x[0])); });
    Object.keys(by).sort().forEach(function (y) { var k = Math.round((new Date(y) - new Date(lesson)) / 86400000); rows.push('<li><b>' + (k === 0 ? "수업 날" : k > 0 ? k + "일차" : "수업 전") + '</b><span>' + dstr(y) + '</span><em>' + by[y].sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).map(function (z) { return esc(z[1]); }).join("<br>") + '</em></li>'); });
    return rows.join("");
  }
  function drawUp() {
    var s = "";
    if (LOCAL || !me || me.role !== "teacher") { html("up", LOCAL && wk && wk.ready ? '<div class="card"><h2>올리기 화면이 아직 사이트에 없어요</h2><p>위의 「사이트에 올리기」를 먼저 하고 「이번주_올리기」를 다시 열어 주세요.</p></div>' : err ? '<div class="warn">' + esc(err) + '</div>' : ""); return; }
    if (result) s = drawResult();
    else if (busy === true) s = '<div class="card"><h2>올릴 것을 살펴보는 중이에요</h2></div>';
    else if (err) s = '<div class="card"><h2>아직 올릴 수 없어요</h2><p>' + esc(err) + '</p><button class="btn" id="again">다시 살펴보기</button></div>';
    else if (pk && plan && wk && wk.ready) {
      var cs = chosen(), diff = plan.docs.filter(function (d) { return d.state !== "same"; }), nv = pk.videos.filter(function (v) { return !v.up; }), T = today();
      s = '<div class="card"><h2>' + weekN + '주차를 이렇게 올려요</h2><p class="sub">수업 날만 확인해 주세요. 과제 1일차는 수업 다음 날이에요. 쉬는 주가 있으면 날짜를 바꾸면 돼요.</p>';
      classes.forEach(function (c) {
        var x = sel[c.id], on = x.on && x.lesson, docs = on ? plan.docs.filter(function (d) { return d.cls === c.id; }) : [], ch = docs.filter(function (d) { return d.state === "changed"; }), old = on ? plan.warn.filter(function (w) { return w.cls === c.id; }) : [];
        s += '<section class="cls"><div class="hd"><label><input type="checkbox" data-on="' + esc(c.id) + '"' + (x.on ? " checked" : "") + '> ' + esc(c.name) + '</label><div class="dt"><label for="d-' + esc(c.id) + '">수업 날</label><input type="date" id="d-' + esc(c.id) + '" data-day="' + esc(c.id) + '" value="' + esc(x.lesson) + '"></div></div>';
        if (x.on && !x.lesson) s += '<p class="sub" style="margin:10px 0 0">수업 날을 골라 주세요.</p>';
        if (on) {
          s += '<ul class="days">' + dayRows({ lesson: x.lesson }, docs) + '</ul><p class="sub" style="margin:10px 0 0">자료 ' + docs.filter(function (d) { return d.col === "materials"; }).length + '개 · 공지 ' + docs.filter(function (d) { return d.col === "notices"; }).length + '개도 함께 올라가요. ' + [["new", "새로 "], ["changed", "고칠 것 "], ["same", "이미 같은 것 "]].filter(function (k) { return count(docs, k[0]); }).map(function (k) { return k[1] + count(docs, k[0]) + "개"; }).join(" · ") + '</p>';
          if (x.lesson < T) s += '<div class="warn">수업 날이 이미 지난 날짜예요. 맞는지 봐 주세요.</div>';
          if (x.lesson >= "2027-02-06" && x.lesson <= "2027-02-09") s += '<div class="warn">설 연휴예요. 수업을 옮기면 날짜를 바꿔 주세요.</div>';
          if (ch.length) s += '<details><summary>이미 있는 것 가운데 바뀌는 ' + ch.length + '개</summary><pre>' + esc(ch.map(chLine).join("\n")) + '</pre></details>';
          if (old.length) s += '<div class="warn"><b>같은 주차의 예전 것이 ' + old.length + '개 남아 있어요.</b> 지우지 않고 그대로 둬요. 학생에게 두 번 보일 수 있으니 필요 없으면 선생님 화면에서 지워 주세요.<ul>' + old.slice(0, 8).map(function (w) { return "<li>" + esc(w.title) + (w.shared ? " (여러 반이 함께 쓰는 것)" : "") + "</li>"; }).join("") + (old.length > 8 ? "<li>그 밖에 " + (old.length - 8) + "개</li>" : "") + '</ul></div>';
        }
        s += '</section>';
      });
      if ((pk.bundle.notices || []).length) s += '<details><summary>함께 올라가는 공지 읽어 보기</summary><pre>' + esc(pk.bundle.notices.map(function (n) { return n.title + "\n" + n.body; }).join("\n\n")) + '</pre></details>';
      var soon = together() ? [] : pk.soonLinks;
      if (pk.notes.length || pk.deadLinks.length || soon.length) s += '<div class="warn"><b>알아 두세요.</b><ul>' + pk.notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") +
        soon.map(function (u) { return "<li>먼저 위에서 새 파일을 사이트에 올려야 하는 자료: " + esc(decodeURIComponent(u.split("/").pop())) + "</li>"; }).join("") + pk.deadLinks.map(function (u) { return "<li>지금 열리지 않는 자료 주소: " + esc(decodeURIComponent(u.split("/").pop())) + "</li>"; }).join("") + '</ul></div>';
      s += '<div class="row">' + (!cs.length ? '<span class="sub">올릴 반을 골라 주세요.</span>' : !diff.length && !nv.length && !together() ? '<b>이미 모두 올라가 있어요.</b> <button class="btn" id="go">다시 읽어 확인하기</button>' :
        '<button class="btn pri" id="go"' + (pk.soonLinks.length && !together() ? " disabled" : "") + '>확인했어요, 올리기</button><span class="sub">' + esc(cs.map(function (c) { return c.name; }).join(", ")) + (together() ? " · 사이트 파일 " + site.files.length + "개" : "") + (nv.length ? " · 영상 " + nv.length + "개 " + mb(nv.reduce(function (a, v) { return a + v.size; }, 0)) + "는 한 번만 올려요" : " · 영상은 이미 올라가 있어요") + '</span>') + '</div><div id="prog" aria-live="polite"></div></div>';
    }
    if (html("up", s)) bindUp(); if (hello) drawSite();
  }
  function chLine(d) {
    var o = d.old, n = d.data, t = [];
    function f(k, name) { if ((o[k] || "") !== (n[k] || "")) t.push(name + " " + (/^\d{4}-\d\d-\d\dT/.test(o[k] || "") ? P.kst(o[k]) : o[k] || "없음") + " → " + (/^\d{4}-\d\d-\d\dT/.test(n[k] || "") ? P.kst(n[k]) : n[k] || "없음")); }
    f("openAt", "여는 때"); f("due", "마감"); f("dueAt", "볼 마감"); f("date", "수업 날"); f("title", "이름");
    return d.label + ": " + (t.join(", ") || "내용");
  }
  function bindUp() {
    if ($("#again")) $("#again").onclick = prepare;
    $$("[data-on]").forEach(function (e) { e.onchange = function () { sel[e.getAttribute("data-on")].on = e.checked; replan(); drawUp(); }; });
    $$("[data-day]").forEach(function (e) { e.onchange = function () { var x = sel[e.getAttribute("data-day")]; x.lesson = e.value; if (e.value) x.on = true; replan(); drawUp(); }; });
    if ($("#go")) $("#go").onclick = go;
    if ($("#back")) $("#back").onclick = function () { result = null; have = null; pk = null; prepare(); };
  }

  /* ---------- 올리기 ---------- */
  function prog(t, r) { var el = $("#prog"); if (el) el.innerHTML = '<div class="bar"><i style="width:' + Math.round(r * 100) + '%"></i></div><p class="sub">' + esc(t) + '</p>'; }
  function again(f, n) { return f().catch(function (e) { if (n <= 1 || (e && /permission-denied|unauthorized|unauthenticated/.test(e.code || ""))) throw e; return new Promise(function (r) { setTimeout(r, 2500); }).then(function () { return again(f, n - 1); }); }); }
  function putVideo(v, i, all) {
    return call("/video?n=" + weekN + "&id=" + v.id, null, true).then(function (blob) {
      if (blob.size !== v.size) throw new Error(v.name + "을 맥에서 끝까지 읽지 못했어요");
      return new Promise(function (ok, no) {
        var t = firebase.storage().ref(v.path).put(blob, { contentType: "video/mp4", cacheControl: "private, max-age=86400" });
        t.on("state_changed", function (s) { prog("영상 올리는 중 " + (i + 1) + "/" + all.length + " · " + Math.floor(s.bytesTransferred / s.totalBytes * 100) + "%", (i + s.bytesTransferred / s.totalBytes) / all.length * .85); }, no, ok);
      });
    }).then(function () { return meta(v.path); }).then(function (m) { if (!m || m.md5Hash !== v.md5) throw new Error(v.name + "이 올라가다 깨졌어요"); v.up = true; });
  }
  function readBack(docs) {
    var got = {}; return Promise.all(docs.map(function (d) { return db().collection(d.col).doc(d.id).get({ source: "server" }).then(function (s) { if (s.exists) got[d.col + "/" + d.id] = s.data(); }); })).then(function () { return got; });
  }
  function go() {
    var cs = chosen(), before = P.stable(plan.docs.map(function (d) { return [d.col, d.id, d.state]; })), log = { "주차": weekN + "주차", "반": cs, "시작": new Date().toISOString() }, docs, wrote = 0;
    busy = "up"; $$("#up input,#up button").forEach(function (e) { e.disabled = true; });
    prog("서버를 다시 살펴보는 중", 0);
    readAll().then(function (H) { // 화면을 보는 사이에 서버가 바뀌었으면 멈추고 다시 보여 준다
      have = H; return findVideos(pk.videos, H);
    }).then(function () {
      replan(); docs = plan.docs;
      if (P.stable(docs.map(function (d) { return [d.col, d.id, d.state]; })) !== before) throw Object.assign(new Error("화면을 보시는 사이에 서버의 과제나 강의가 바뀌었어요. 달라진 내용을 다시 확인하고 눌러 주세요"), { redraw: 1 });
      var nv = pk.videos.filter(function (v) { return !v.up; });
      return nv.reduce(function (p, v, i) { return p.then(function () { return again(function () { return putVideo(v, i, nv); }, 2); }); }, Promise.resolve());
    }).then(pushSite).then(function () {
      // 반 하나의 과제·강의·자료·현장 강의를 한 덩어리로 저장한다: 다 들어가거나 하나도 안 들어가거나
      var now = new Date().toISOString(), groups = [""].concat(cs.map(function (c) { return c.id; }));
      return groups.reduce(function (p, g, i) {
        return p.then(function () {
          var L = P.order(docs.filter(function (d) { return d.cls === g && d.state !== "same"; })); if (!L.length) return;
          prog("과제와 강의 저장 중 " + Math.max(1, i) + "/" + cs.length, .86 + .08 * i / groups.length);
          return again(function () { var b = db().batch(); L.forEach(function (d) { d.data.at = now; b.set(db().collection(d.col).doc(d.id), d.data); }); return limit(b.commit(), 90, "저장"); }, 2).then(function () { wrote += L.length; });
        });
      }, Promise.resolve());
    }).then(function () { prog("빠진 것이 없는지 다시 읽는 중", .96); return Promise.all([limit(readBack(docs), 90, "확인"), chain(pk.videos, function (v) { return meta(v.path).then(function (m) { return !!m && m.md5Hash === v.md5; }); })]); })
      .then(function (r) {
        var bad = P.verify(docs, r[0]), nv = r[1].filter(Boolean).length;
        result = { bad: bad, videos: nv, allVideos: pk.videos.length, wrote: wrote, rows: cs.map(function (c) {
          var L = docs.filter(function (d) { return d.cls === c.id; }), B = bad.filter(function (x) { return x.doc.cls === c.id; });
          function n(f) { return L.filter(f).length; }
          return { c: c, bad: B, lec: n(function (d) { return d.col === "lectures"; }), asg: n(function (d) { return d.col === "assignments" && d.data.type !== "live"; }), live: n(function (d) { return d.data.type === "live"; }), etc: n(function (d) { return d.col === "materials" || d.col === "notices"; }) }; }) };
        result.ok = !bad.length && nv === pk.videos.length;
        log["결과"] = result.ok ? "모두 확인됨" : "빠진 것 있음"; log["다름"] = bad.map(function (x) { return x.doc.id + ": " + x.why; }); log["문서"] = docs.map(function (d) { return [d.col, d.id, d.state]; }); log["영상"] = pk.videos.map(function (v) { return [v.id, v.path]; }); log["끝"] = new Date().toISOString();
        var cl = {}; Object.keys(conf.classes).forEach(function (k) { cl[k] = conf.classes[k]; }); cs.forEach(function (c) { if (defaultLesson(c)) cl[c.id] = { name: c.name, first: P.addYmd(c.lesson, -7 * (weekN - 1)) }; });
        call("/api/record", { n: weekN, log: log }).catch(function () { }); call("/api/config", { classes: cl }).catch(function () { });
        busy = false; drawUp();
      }).catch(function (e) {
        var m = /permission-denied|unauthorized/.test((e && e.code) || "") ? "저장 권한이 없어요. 선생님 계정으로 로그인했는지 봐 주세요." : /^storage\/|unavailable/.test((e && e.code) || "") ? "영상을 올리다 인터넷이 끊겼어요." : (e && e.message) || "연결이 끊겼어요";
        log["결과"] = "멈춤: " + m; call("/api/record", { n: weekN, log: log }).catch(function () { });
        busy = false; $("#up")._h = null; drawUp();
        var el = $("#prog"); if (el) { el.innerHTML = '<div class="warn"><b>' + (e && e.redraw ? "다시 확인해 주세요." : "중간에 멈췄어요.") + '</b> ' + esc(m) + (e && e.redraw ? "" : " 다시 누르면 올라간 것은 건너뛰고 이어서 올려요.") + '</div>'; }
      });
  }
  function drawResult() {
    var r = result;
    return '<div class="card"><h2>' + (r.ok ? weekN + "주차를 모두 올렸어요" : "올렸는데 빠진 것이 있어요") + '</h2><p class="sub">서버에서 다시 읽어 하나하나 견준 결과예요.</p><ul class="oks"><li class="' + (r.videos === r.allVideos ? "" : "no") + '">영상 ' + r.videos + '/' + r.allVideos + '개가 온전해요</li>' +
      r.rows.map(function (x) { return '<li class="' + (x.bad.length ? "no" : "") + '"><b>' + esc(x.c.name) + '</b> · 수업 ' + dstr(x.c.lesson) + ', 1일차 ' + dstr(P.addYmd(x.c.lesson, 1)) + ' · 강의 ' + x.lec + '편, 과제 ' + x.asg + '개, 현장 강의 ' + x.live + '개, 자료·공지 ' + x.etc + '개</li>'; }).join("") + '</ul>' +
      (r.bad.length ? '<div class="warn"><b>빠지거나 다른 것</b><ul>' + r.bad.map(function (x) { return "<li>" + esc(x.doc.label) + ": " + esc(x.why) + "</li>"; }).join("") + '</ul></div>' : '') +
      '<div class="row"><button class="btn" id="back">' + (r.ok ? "처음 화면으로" : "다시 살펴보고 올리기") + '</button></div></div>';
  }

  /* ---------- 돌리기 ---------- */
  var ticking = false;
  function tick() {
    if (!token || ticking) return; ticking = true;
    return call("/api/hello").then(function (r) {
      if (kits !== null && r.kits !== kits && busy !== "up") { site = null; siteDone = false; if (!result) pk = null; }          // 꾸러미가 새로 들어옴
      kits = r.kits; hello = r; down = 0; if (!weekPicked && r.current) { if (weekN !== r.current && busy !== "up") { weekN = r.current; wk = pk = plan = have = result = null; sel = {}; err = ""; } }
      return weekN && r.weeks.indexOf(weekN) >= 0 ? call("/api/week?n=" + weekN).then(function (w) { wk = w; }) : null;
    }).then(function () {
      loadSite(); drawTop(); drawSite(); drawRec();
      if (/^(live|slow)$/.test(hello.site.state) && site && site.files && site.files.length && !siteDone) { siteDone = true; var st = hello.site; call("/api/site").then(function (x) { site = x; hello.site = st; if (!busy && !result) { pk = null; } }); }
      if (!LOCAL && me && me.role === "teacher" && wk && wk.ready && !pk && !busy && !err && !result) prepare(); else if (!busy) drawUp();
    }).catch(function (e) { if (e && e.known && !hello) { stale = e.message; token = ""; drawTop(); return; } if (e && e.known) { hello.error = e.message; drawTop(); return; } down++; if (down > 2 && busy !== "up") { hello = null; drawTop(); } }).then(function () { ticking = false; });
  }
  var siteDone = false, kits = null;
  setInterval(tick, 3000);
  window.addEventListener("beforeunload", function (e) { if (busy === "up") { e.preventDefault(); e.returnValue = ""; } });
  drawTop(); tick();
  if (!LOCAL && token) S.init().then(function () { S.onAuth(function (u) { me = u || false; drawTop(); drawUp(); tick(); }); }, function (e) { err = "로그인 준비를 하지 못했어요: " + e.message; drawUp(); });
})();
