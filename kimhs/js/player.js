/* 김현석 국어 · 강의 플레이어
   유튜브 IFrame Player API로 재생 위치·시청 구간·배속을 다룬다.
   API를 불러오지 못하면(차단·오프라인) ok:false를 돌려주고, 화면은 기존 임베드로 돌아간다.
   ES5만 사용 (구형 아이패드 사파리). */
(function () {
  "use strict";
  var KHS = window.KHS = window.KHS || {};
  var loading = null;

  function load(timeoutMs) {
    if (window.YT && window.YT.Player) return Promise.resolve(true);
    if (loading) return loading;
    loading = new Promise(function (resolve) {
      var done = false;
      function finish(ok) { if (!done) { done = true; resolve(ok); } }
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) try { prev(); } catch (e) { /* 무시 */ } finish(true); };
      var s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = function () { finish(false); };
      document.head.appendChild(s);
      setTimeout(function () { finish(!!(window.YT && window.YT.Player)); }, timeoutMs || 6000);
    });
    loading.then(function (ok) { if (!ok) loading = null; });
    return loading;
  }

  function videoId(url) {
    if (!url) return "";
    var m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }

  // "1:02:03" / "12:40" / "740" → 초
  function parseTime(s) {
    s = String(s || "").trim();
    if (/^\d+$/.test(s)) return +s;
    var p = s.split(":").map(Number);
    if (p.some(isNaN)) return null;
    return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : null;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  // 목차: 한 줄에 "05:30 화자와 정서"
  function parseChapters(text) {
    var out = [];
    String(text || "").split("\n").forEach(function (line) {
      var m = line.trim().match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-·|]?\s*(.+)$/);
      // "05:30 제목 || 설명 요약" — || 뒤는 그 구간에서 무엇을 설명하는지 한두 줄
      if (m) { var t = parseTime(m[1]); if (t != null) { var pr = m[2].split("||"); out.push({ t: t, title: pr[0].trim(), sum: pr.slice(1).join("||").trim() }); } }
    });
    return out.sort(function (a, b) { return a.t - b.t; });
  }

  /* 플레이어 하나를 만든다.
     opts: { start, rate, onReady(p), onTick(t, dur, playing), onEnded(), onState(state) }
     돌려주는 객체: time(), dur(), seek(t), setRate(r), rate(), play(), pause(), destroy() */
  function create(elId, vid, opts) {
    opts = opts || {};
    var api = null, timer = null, ready = false, dead = false;
    var wrap = {
      time: function () { try { return api && ready ? api.getCurrentTime() || 0 : 0; } catch (e) { return 0; } },
      dur: function () { try { return api && ready ? api.getDuration() || 0 : 0; } catch (e) { return 0; } },
      seek: function (t) { if (api && ready) { api.seekTo(Math.max(0, t), true); try { api.playVideo(); } catch (e) { /* 무시 */ } } },
      setRate: function (r) { if (api && ready) try { api.setPlaybackRate(r); } catch (e) { /* 무시 */ } },
      rate: function () { try { return api && ready ? api.getPlaybackRate() || 1 : 1; } catch (e) { return 1; } },
      rates: function () { try { return api && ready ? api.getAvailablePlaybackRates() || [1] : [1]; } catch (e) { return [1]; } },
      playing: function () { try { return api && ready && api.getPlayerState() === 1; } catch (e) { return false; } },
      play: function () { if (api && ready) try { api.playVideo(); } catch (e) { /* 무시 */ } },
      pause: function () { if (api && ready) try { api.pauseVideo(); } catch (e) { /* 무시 */ } },
      destroy: function () { dead = true; if (timer) clearInterval(timer); timer = null; try { if (api) api.destroy(); } catch (e) { /* 무시 */ } api = null; }
    };
    api = new window.YT.Player(elId, {
      videoId: vid,
      playerVars: { rel: 0, playsinline: 1, modestbranding: 1, start: Math.floor(opts.start || 0) },
      events: {
        onReady: function () {
          if (dead) return;
          ready = true;
          if (opts.rate && opts.rate !== 1) wrap.setRate(opts.rate);
          timer = setInterval(function () {
            if (dead) return;
            var st = -1; try { st = api.getPlayerState(); } catch (e) { /* 무시 */ }
            if (opts.onTick) opts.onTick(wrap.time(), wrap.dur(), st === 1);
          }, 1000);
          if (opts.onReady) opts.onReady(wrap);
        },
        onStateChange: function (e) {
          if (dead) return;
          if (opts.onState) opts.onState(e.data);
          if (e.data === 0 && opts.onEnded) opts.onEnded();
        }
      }
    });
    return wrap;
  }

  /* 영상 파일(mp4)을 브라우저 기본 플레이어로 재생한다. create()와 같은 모양의 객체를 돌려준다.
     opts 추가: captions(vtt 주소), canSeekTo(t) → 허용할 위치(건너뛰기 제한), onSeekBlocked(),
               onHidden() 탭을 벗어나 멈췄을 때 */
  function createVideo(box, src, opts) {
    opts = opts || {};
    var dead = false, timer = null, lastOk = opts.start || 0;
    var v = document.createElement("video");
    v.setAttribute("controls", ""); v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
    v.setAttribute("preload", "metadata"); v.setAttribute("controlsList", "nodownload");
    v.oncontextmenu = function (e) { e.preventDefault(); };
    v.src = src;
    if (opts.captions) {
      var tr = document.createElement("track");
      tr.kind = "subtitles"; tr.srclang = "ko"; tr.label = "한국어 자막"; tr.src = opts.captions; tr["default"] = true;
      v.appendChild(tr);
    }
    box.innerHTML = ""; box.appendChild(v);
    var wrap = {
      el: v,
      time: function () { return v.currentTime || 0; },
      dur: function () { return isFinite(v.duration) ? v.duration : 0; },
      seek: function (t, noPlay) { var ok = opts.canSeekTo ? opts.canSeekTo(t) : t; lastOk = ok; v.currentTime = Math.max(0, ok); if (ok < t && opts.onSeekBlocked) opts.onSeekBlocked(); if (!noPlay) wrap.play(); },
      setRate: function (r) { v.playbackRate = r; },
      rate: function () { return v.playbackRate || 1; },
      rates: function () { return [0.75, 1, 1.25, 1.5, 1.75, 2]; },
      playing: function () { return !v.paused && !v.ended; },
      play: function () { var p = v.play(); if (p && p["catch"]) p["catch"](function () { /* 자동 재생 막힘: 학생이 누르면 됨 */ }); },
      pause: function () { v.pause(); },
      exitFull: function () {
        try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) { /* 무시 */ }
        try { if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen(); } catch (e) { /* 무시 */ }
        try { if (v.webkitDisplayingFullscreen && v.webkitExitFullscreen) v.webkitExitFullscreen(); } catch (e) { /* 무시 */ }
      },
      destroy: function () { dead = true; if (timer) clearInterval(timer); timer = null; document.removeEventListener("visibilitychange", onVis); try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) { /* 무시 */ } }
    };
    // 건너뛰기 제한: 허용 범위 밖으로 옮기면 되돌린다
    v.addEventListener("seeking", function () {
      if (!opts.canSeekTo) return;
      var want = v.currentTime, ok = opts.canSeekTo(want);
      if (ok + 0.5 < want) { v.currentTime = ok; if (opts.onSeekBlocked) opts.onSeekBlocked(); }
    });
    v.addEventListener("timeupdate", function () { if (!v.seeking) lastOk = v.currentTime; });
    v.addEventListener("ratechange", function () { if (opts.onRate) opts.onRate(v.playbackRate); });
    v.addEventListener("ended", function () { if (!dead && opts.onEnded) opts.onEnded(); });
    v.addEventListener("play", function () { if (opts.onState) opts.onState(1); });
    v.addEventListener("pause", function () { if (opts.onState) opts.onState(2); });
    v.addEventListener("error", function () { if (opts.onError) opts.onError(); });
    function onVis() { if (document.hidden && !v.paused) { v.pause(); if (opts.onHidden) opts.onHidden(); } }
    document.addEventListener("visibilitychange", onVis);
    v.addEventListener("loadedmetadata", function () {
      if (dead) return;
      if (opts.start) v.currentTime = opts.start;
      if (opts.rate && opts.rate !== 1) v.playbackRate = opts.rate;
      if (opts.onReady) opts.onReady(wrap);
    });
    // 0.25초마다 확인(확인 문제 지점을 놓치지 않게), 시청 기록은 1초 단위로
    var acc = 0;
    timer = setInterval(function () {
      if (dead) return;
      var playing = !v.paused && !v.ended;
      if (opts.onFast) opts.onFast(v.currentTime, playing);
      acc += 250; if (acc >= 1000) { acc = 0; if (opts.onTick) opts.onTick(v.currentTime, wrap.dur(), playing); }
    }, 250);
    return wrap;
  }

  KHS.player = { load: load, create: create, createVideo: createVideo, videoId: videoId, parseTime: parseTime, fmtTime: fmtTime, parseChapters: parseChapters };
})();
