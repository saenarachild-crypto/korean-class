/* 화면 공통 도우미 (ES5) */
(function () {
  var U = {};
  U.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  U.fmtDate = function (iso, withTime) {
    if (!iso) return "";
    var d = new Date(iso);
    var s = (d.getMonth() + 1) + "/" + d.getDate() + "(" + WD[d.getDay()] + ")";
    if (withTime) s += " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    return s;
  };
  U.dday = function (iso) {
    var due = new Date(iso), now = new Date();
    var ms = due - now;
    if (ms < 0) return { label: "마감 지남", cls: "late" };
    var h = Math.floor(ms / 3600000);
    if (h < 24) return { label: h + "시간 남음", cls: "soon" };
    return { label: "D-" + Math.ceil(ms / 86400000), cls: "" };
  };
  // 성을 뺀 이름 + 아/야 (받침 있으면 아)
  U.callName = function (full) {
    var n = String(full || "").trim();
    var given = n.length >= 3 ? n.slice(1) : n;
    var last = given.charCodeAt(given.length - 1);
    var batchim = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;
    return given + (batchim ? "아" : "야");
  };
  U.copy = function (text) {
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px"; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta); return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  };
  U.toast = function (msg) {
    var t = U.$("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.className = "show";
    clearTimeout(U._tt); U._tt = setTimeout(function () { t.className = ""; }, 2400);
  };
  U.typeLabel = { omr: "OMR", video: "영상 강의", essay: "논술 답안", material: "자료" };
  // 채점: 정답 개수와 틀린 번호
  U.grade = function (a, answers) {
    var wrong = [];
    for (var i = 0; i < a.items.length; i++) if (answers[i] !== a.items[i].answer) wrong.push(a.items[i].n);
    return { wrong: wrong, score: Math.round((a.items.length - wrong.length) / a.items.length * 100) };
  };
  // 제출 상태: 'none' | 'progress' | 'done'
  U.subState = function (a, s) {
    if (!s) return "none";
    if (s.done) return "done";
    if ((s.attempts && s.attempts.length) || s.essay || s.watched) return "progress";
    return "none";
  };
  U.firstScore = function (s) { return s && s.attempts && s.attempts.length ? s.attempts[0].score : null; };
  U.lastScore = function (s) { return s && s.attempts && s.attempts.length ? s.attempts[s.attempts.length - 1].score : null; };
  U.youtubeEmbed = function (url) {
    if (!url) return "";
    var m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
    return m ? "https://www.youtube-nocookie.com/embed/" + m[1] + "?rel=0" : "";
  };
  // 로고: 파란 원 + 빨간 점 + 먹선
  U.mark = function () { return ''; };
  // 과제 종류별 도형: OMR 원, 영상 삼각형, 논술 사각형, 자료 반원
  U.shape = function (type, done) {
    var c = done ? "#e9ecff" : { omr: "#5b86ff", video: "#ff5b4f", essay: "#ffcf4a", material: "#e9ecff" }[type] || "#e9ecff";
    var f = done ? "none" : c, st = done ? ' stroke="#e9ecff" stroke-width="2"' : "";
    if (type === "video") return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21 L12 3 L21 21z" fill="' + f + '"' + st + '/></svg>';
    if (type === "essay") return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" fill="' + f + '"' + st + '/></svg>';
    if (type === "material") return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 18 A10 10 0 0 1 22 18z" fill="' + f + '"' + st + '/></svg>';
    return '<svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="' + f + '"' + st + '/></svg>';
  };
  // 로그인 화면 구성: 원·선·삼각형
  U.compo = function () {
    return '<div class="eyebrow"><i></i><span class="mono muted">2027 수능 국어 · 인문 논술 · 약술 논술</span></div>';
  };
  // 카카오톡·인스타그램 등 앱 안 브라우저: 구글 로그인이 막힘 → 외부 브라우저로 열기 안내
  U.inApp = function () { return /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(navigator.userAgent || ""); };
  U.inAppNotice = function () {
    if (!U.inApp()) return "";
    var url = location.href, kakao = /KAKAOTALK/i.test(navigator.userAgent);
    var ext = kakao ? "kakaotalk://web/openExternal?url=" + encodeURIComponent(url) : "";
    return '<div class="card" style="margin-top:16px;border-color:var(--tertiary)"><b>앱 안 브라우저에서는 구글 로그인이 안 돼요</b>' +
      '<p class="small muted" style="margin-top:6px">사파리나 크롬으로 열어 주세요. 카카오톡이면 오른쪽 아래 ⋯ 메뉴 → \'다른 브라우저로 열기\'를 누르면 돼요.</p>' +
      (ext ? '<a class="btn primary" style="width:100%;margin-top:10px" href="' + ext + '">사파리·크롬으로 열기</a>' : "") + '</div>';
  };
  window.onerror = function (msg) {
    var b = document.getElementById("errbar");
    if (b) { b.textContent = "화면에 오류가 생겼어요. 새로 고침해도 안 되면 선생님께 이 문구를 캡처해 보내 주세요: " + msg; b.hidden = false; }
  };
  window.KHS = window.KHS || {};
  window.KHS.u = U;
})();
