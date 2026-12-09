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
      if (m) { var t = parseTime(m[1]); if (t != null) out.push({ t: t, title: m[2].trim() }); }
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

  KHS.player = { load: load, create: create, videoId: videoId, parseTime: parseTime, fmtTime: fmtTime, parseChapters: parseChapters };
})();
