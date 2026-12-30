/* 김현석 국어 · 공지/홍보 애니메이션
   - KHS.notices.play(list, start, opts): 전체 화면 스토리(자동 넘김, 탭으로 앞뒤, 누르고 있으면 멈춤)
   - KHS.notices.ticker(el, list): 홈페이지 흐르는 띠
   - KHS.notices.rings(el, list, seen): 학생 화면 원형 버튼
   ES5만 사용. */
(function () {
  "use strict";
  var KHS = window.KHS = window.KHS || {};
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 게시 기간 안의 것만, 고정 순서 → 최신 순
  function active(list) {
    var t = today();
    return (list || []).filter(function (n) { return (!n.start || n.start <= t) && (!n.end || n.end >= t); })
      .sort(function (a, b) { return (a.order || 99) - (b.order || 99) || (a.at < b.at ? 1 : -1); });
  }
  var KIND = { "공지": "NOTICE", "홍보": "NEWS", "이벤트": "EVENT", "개강": "OPEN" };

  function slideHtml(n) {
    var words = String(n.title || "").split(/\s+/).filter(Boolean);
    var lines = String(n.body || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    var d = 0.35;
    var h = '<div class="ns-orbs" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="ns-in"><div class="ns-meta" style="animation-delay:.1s"><span class="ns-kind">' + esc(n.kind || "공지") + '</span><span class="ns-en">' + (KIND[n.kind] || "NOTICE") + '</span>' + (n.week ? '<span class="ns-week">' + esc(n.week) + '</span>' : "") + '</div>' +
      '<h2 class="ns-title">';
    words.forEach(function (w) { h += '<span class="w" style="animation-delay:' + d.toFixed(2) + 's">' + esc(w) + '</span> '; d += 0.09; });
    h += '</h2>';
    d += 0.25;
    if (lines.length) {
      h += '<div class="ns-body">';
      lines.forEach(function (l) { h += '<p style="animation-delay:' + d.toFixed(2) + 's">' + esc(l) + '</p>'; d += 0.32; });
      h += '</div>';
    }
    if (n.cta && n.cta.url) h += '<a class="ns-cta" style="animation-delay:' + (d + 0.1).toFixed(2) + 's" href="' + esc(n.cta.url) + '"' + (/^https?:/.test(n.cta.url) ? ' target="_blank" rel="noopener"' : "") + '>' + esc(n.cta.label || "자세히 보기") + ' →</a>';
    h += '</div>';
    return { html: h, dur: Math.max(5500, (d + 2.6) * 1000) };
  }

  var cur = null;
  function play(list, start, opts) {
    opts = opts || {};
    if (!list || !list.length) return;
    close();
    var ov = document.createElement("div");
    ov.className = "ns-ov" + (reduce ? " ns-still" : "");
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "이번 주 소식");
    ov.innerHTML = '<div class="ns-bars">' + list.map(function () { return '<span><i></i></span>'; }).join("") + '</div>' +
      '<div class="ns-top"><b>김현석 국어</b><span class="ns-count"></span><button class="ns-x" aria-label="닫기">×</button></div>' +
      '<div class="ns-stage"></div><button class="ns-nav ns-prev" aria-label="이전"></button><button class="ns-nav ns-next" aria-label="다음"></button>' +
      '<p class="ns-hint">누르고 있으면 멈춰요</p>';
    document.body.appendChild(ov);
    document.documentElement.style.overflow = "hidden";
    var st = { i: start || 0, t0: 0, left: 0, dur: 6000, paused: false, raf: 0, ov: ov, opts: opts, list: list };
    cur = st;
    function show(i) {
      if (i < 0) i = 0;
      if (i >= list.length) return close();
      st.i = i;
      var s = slideHtml(list[i]);
      var stage = ov.querySelector(".ns-stage");
      stage.className = "ns-stage t-" + (list[i].theme || "dark");
      ov.className = "ns-ov t-" + (list[i].theme || "dark") + (reduce ? " ns-still" : "");
      stage.innerHTML = s.html;
      st.dur = s.dur; st.left = s.dur; st.t0 = Date.now();
      ov.querySelector(".ns-count").textContent = (i + 1) + " / " + list.length;
      var bars = ov.querySelectorAll(".ns-bars i");
      for (var k = 0; k < bars.length; k++) bars[k].style.width = k < i ? "100%" : "0%";
      if (opts.onSeen) opts.onSeen(list[i]);
      var cta = stage.querySelector(".ns-cta");
      if (cta) cta.addEventListener("click", function (e) { e.stopPropagation(); });
    }
    function tick() {
      if (cur !== st) return;
      if (!st.paused) {
        var el = Date.now() - st.t0, p = Math.min(1, el / st.dur);
        var bar = ov.querySelectorAll(".ns-bars i")[st.i];
        if (bar) bar.style.width = (p * 100).toFixed(1) + "%";
        if (p >= 1) show(st.i + 1);
      }
      st.raf = window.requestAnimationFrame(tick);
    }
    function pause(on) {
      if (on === st.paused) return;
      if (on) { st.left = st.dur - (Date.now() - st.t0); st.paused = true; ov.className += " ns-paused"; }
      else { st.t0 = Date.now() - (st.dur - st.left); st.paused = false; ov.className = ov.className.replace(/ ns-paused/g, ""); }
    }
    st.pause = pause;
    var downAt = 0, holdTimer = null;
    function down() { downAt = Date.now(); holdTimer = setTimeout(function () { pause(true); }, 220); }
    function up(dir) { clearTimeout(holdTimer); var held = Date.now() - downAt > 220; if (held) pause(false); else show(st.i + dir); }
    var prev = ov.querySelector(".ns-prev"), next = ov.querySelector(".ns-next");
    [[prev, -1], [next, 1]].forEach(function (pair) {
      var b = pair[0], dir = pair[1];
      b.addEventListener("mousedown", down); b.addEventListener("touchstart", down, { passive: true });
      b.addEventListener("mouseup", function () { up(dir); });
      b.addEventListener("touchend", function (e) { e.preventDefault(); up(dir); });
      b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(st.i + dir); } });
    });
    ov.querySelector(".ns-x").onclick = close;
    st.key = function (e) {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") show(st.i + 1);
      else if (e.key === "ArrowLeft") show(st.i - 1);
      else if (e.key === " ") { e.preventDefault(); pause(!st.paused); }
    };
    document.addEventListener("keydown", st.key);
    st.vis = function () { if (document.hidden) pause(true); };
    document.addEventListener("visibilitychange", st.vis);
    show(st.i);
    st.raf = window.requestAnimationFrame(tick);
    setTimeout(function () { var x = ov.querySelector(".ns-x"); if (x && x.focus) x.focus(); }, 50);
  }
  function close() {
    if (!cur) return;
    var st = cur; cur = null;
    window.cancelAnimationFrame(st.raf);
    document.removeEventListener("keydown", st.key);
    document.removeEventListener("visibilitychange", st.vis);
    document.documentElement.style.overflow = "";
    if (st.ov.parentNode) st.ov.parentNode.removeChild(st.ov);
    if (st.opts.onClose) st.opts.onClose();
  }

  function ticker(el, list) {
    if (!el) return;
    if (!list.length) { el.hidden = true; return; }
    var item = list.map(function (n, i) {
      return '<button type="button" data-ns="' + i + '"><span class="tk-kind">' + esc(n.kind || "공지") + '</span>' + (n.week && String(n.title).indexOf(n.week) < 0 ? esc(n.week) + ' · ' : "") + esc(n.title) + '</button><i aria-hidden="true">●</i>';
    }).join("");
    el.hidden = false;
    el.innerHTML = '<span class="tk-label">이번 주 소식</span><div class="tk-viewport"><div class="tk-track">' + item + '<span aria-hidden="true" class="tk-copy">' + item.replace(/data-ns=/g, "tabindex=\"-1\" data-ns=") + '</span></div></div>';
    var btns = el.querySelectorAll("[data-ns]");
    for (var i = 0; i < btns.length; i++) btns[i].onclick = function () { play(list, +this.getAttribute("data-ns")); };
    // 글 길이에 맞춰 흐르는 속도
    var track = el.querySelector(".tk-track");
    setTimeout(function () { track.style.animationDuration = Math.max(18, track.scrollWidth / 2 / 60) + "s"; }, 60);
  }

  function capOf(n) { // 동그라미 밑 글: 공지 제목 앞부분(주차는 빼고)
    var t = String(n.title || "").replace(n.week || "\u0000", "").replace(/^[\s·:\-]+/, "").trim();
    return t || n.week || n.kind || "";
  }
  function rings(el, list, seen, onOpen) {
    if (!el) return;
    if (!list.length) { el.innerHTML = ""; return; }
    el.innerHTML = '<p class="ns-head">공지 <span>누르면 내용이 열려요</span></p><div class="ns-rings">' + list.map(function (n, i) {
      var isNew = !seen[n.id];
      return '<button type="button" class="ns-ring' + (isNew ? " new" : "") + '" data-nr="' + i + '"><span class="ring"><span class="dot">' + esc(n.kind || "공지") + '</span></span><span class="cap">' + esc(capOf(n)) + '</span></button>';
    }).join("") + '</div>';
    var bs = el.querySelectorAll("[data-nr]");
    for (var i = 0; i < bs.length; i++) bs[i].onclick = function () { if (onOpen) onOpen(+this.getAttribute("data-nr")); };
  }

  KHS.notices = { active: active, play: play, close: close, ticker: ticker, rings: rings, isOpen: function () { return !!cur; } };
})();
