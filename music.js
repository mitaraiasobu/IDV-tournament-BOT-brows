/* ブラウザ音楽（BGM）：配信用の画面（live.html）・トーナメント表（index.html）・ルールのページで、共通に使う。
   音源は、YouTube（{kind:"youtube", id, start}）か、音声ファイルのURL（{kind:"audio", url, start}）。start は、再生を始める位置（秒）。繰り返すときは、その位置に戻る（loop:"zero" のときだけ、00:00 に戻る）。
   音量：音声ファイルは、聞こえる大きさ（ラウドネス）を測って -15 LUFS にそろえる（YouTube は、そのまま）。
   使い方：MusicPlayer.init({ ui: true|false, volume: 0〜1 }) → MusicPlayer.set(音源 or null)（音源が同じなら、何もしない）。
   ui:true（公開のページ）…… 左下に、音量のバーを出す。開くたびに、小さめ（volume）から始まる。バーで大きくできる。🔇にしたら、次回以降も🔇（この端末に覚える）。
   ui:false（OBSの配信用の画面）…… 音量は、そのまま（OBSの側で調整する）。
   ブラウザは、人が何も操作していないページで、音を鳴らすのを止めることがある。そのときは、画面を1回タップ（クリック）すると、鳴りはじめる。 */
(function () {
  var TRIM = Math.pow(10, -7.5 / 20);                                                         // 全体の音量を、7.5dB下げる（大きすぎるため。YouTubeも、音声ファイルも）
  function userDb(src) { var d = Number(src && src.db); return isFinite(d) && d < 0 ? Math.pow(10, Math.max(-30, d) / 20) : 1; }       // 大会設定の「音量の調整（dB）」：曲ごとに、小さくする（YouTubeは、大きくできない）
  var cfg = { ui: false, volume: 1 };
  var master = 1, cur = null, bar = null, hint = null, gestureBound = false, started = false, rate = 1, held = false, leaving = null;   // held＝一時停止中（その場で止めて、続きから流す）

  function key(src) { return src ? (src.kind || "") + "|" + (src.id || src.url || "") + "|" + (parseInt(src.start, 10) || 0) + "|" + (src.loop === "zero" ? "z" : "") : ""; }

  // ── 音量をそろえる（ラウドネス）：音声ファイルの「聞こえる大きさ」を測って、TARGET_LUFS（-15 LUFS）にそろえる ──
  //   指標は、放送・配信と同じ「ラウドネス（LUFS。ITU-R BS.1770：K特性で重みづけして、静かな部分を除いた平均）」。最大値・平均のdBより、人の耳の感じ方に近い。
  //   1回測ったら、この端末に覚える（次からは、すぐその音量で流す）。測れないとき（ほかのサイトが読ませない など）は、そのままの音量。
  //   YouTube は、中の音を測れない（YouTube 自身が、大きすぎる曲を小さくしている）ので、そのまま。
  var TARGET_LUFS = -15, MAX_BOOST_DB = 12, LUFS_KEY = "idv_music_lufs:", ANALYZE_SEC = 300;
  var actx = null;
  function audioCtx() { if (!actx) { var C = window.AudioContext || window.webkitAudioContext; actx = C ? new C() : null; } return actx; }
  function cachedLufs(url) { try { var v = localStorage.getItem(LUFS_KEY + url); return v === null ? undefined : (v === "x" ? null : Number(v)); } catch (e) { return undefined; } }
  function saveLufs(url, v) { try { localStorage.setItem(LUFS_KEY + url, v === null ? "x" : String(Math.round(v * 10) / 10)); } catch (e) { /* 覚えられなくても、そのまま */ } }
  function gainFor(lufs) { if (lufs === null || lufs === undefined || !isFinite(lufs)) return 1; return Math.pow(10, Math.min(MAX_BOOST_DB, TARGET_LUFS - lufs) / 20); }
  function measureLufs(url) {                                                                   // → Promise<LUFS（測れなければ null）>
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Off || !window.fetch) return Promise.resolve(null);
    return fetch(url, { mode: "cors" }).then(function (r) { if (!r.ok) throw new Error("http"); return r.arrayBuffer(); }).then(function (buf) {
      return new Promise(function (res, rej) { var d = new Off(1, 1, 44100); var p = d.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
    }).then(function (ab) {
      var sr = ab.sampleRate, ch = Math.min(2, ab.numberOfChannels), len = Math.min(ab.length, Math.floor(sr * ANALYZE_SEC));
      var off = new Off(ch, len, sr), src = off.createBufferSource();
      var cut = off.createBuffer(ch, len, sr);
      for (var c = 0; c < ch; c++) cut.copyToChannel(ab.getChannelData(c).subarray(0, len), c);
      src.buffer = cut;
      var shelf = off.createBiquadFilter(); shelf.type = "highshelf"; shelf.frequency.value = 1681.97; shelf.gain.value = 4;      // K特性（1段目：高い音を少し強く）
      var hp = off.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 38.13; hp.Q.value = 0.5;                     // K特性（2段目：とても低い音を弱く）
      src.connect(shelf); shelf.connect(hp); hp.connect(off.destination); src.start(0);
      return off.startRendering();
    }).then(function (kb) {
      var sr = kb.sampleRate, ch = kb.numberOfChannels, n = kb.length, blk = Math.floor(sr * 0.4), hop = Math.floor(sr * 0.1), data = [], c, i, j;
      for (c = 0; c < ch; c++) data.push(kb.getChannelData(c));
      var pw = [];                                                                                // 400msごと（75%重ねる）の、平均の二乗
      for (i = 0; i + blk <= n; i += hop) {
        var z = 0;
        for (c = 0; c < ch; c++) { var d = data[c], sum = 0; for (j = i; j < i + blk; j++) sum += d[j] * d[j]; z += sum / blk; }
        pw.push(z);
      }
      function lufsOf(arr) { var t = 0; arr.forEach(function (v) { t += v; }); return arr.length ? -0.691 + 10 * Math.log10(t / arr.length) : -Infinity; }
      var abs = pw.filter(function (v) { return -0.691 + 10 * Math.log10(v) > -70; });          // 無音に近い部分を除く（-70 LUFS）
      if (!abs.length) return null;
      var rel = lufsOf(abs) - 10;
      var gated = abs.filter(function (v) { return -0.691 + 10 * Math.log10(v) > rel; });       // 静かな部分を除く（全体より10下）
      var L = lufsOf(gated.length ? gated : abs);
      return isFinite(L) ? L : null;
    }).catch(function () { return null; });
  }

  // ── 音声ファイル ──
  function audioCtl(src, onBlocked) {
    var S = Math.max(0, parseInt(src.start, 10) || 0), L = src.loop === "zero" ? 0 : S, a = new Audio(), dead = false;
    var vol = master, norm = 1, gnode = null, want = false, ready = false, known = cachedLufs(src.url), DBF = userDb(src);
    function setup(lufs) {                                                                       // 測り終えたら（または覚えていたら）、音量をそろえて鳴らす準備
      if (dead || ready) return;
      ready = true;
      norm = gainFor(lufs);
      if (norm > 1 && norm < 1.06) norm = 1;                                                      // 0.5dBより小さい差は、そのまま（Web Audio を使わない）
      var ctx = lufs !== null && lufs !== undefined ? audioCtx() : null;
      if (ctx && norm > 1) {                                                                    // 小さい曲を大きくする：Web Audio で（読み込みが許されているときだけ）
        a.crossOrigin = "anonymous";
        try { var node = ctx.createMediaElementSource(a); gnode = ctx.createGain(); gnode.gain.value = norm; node.connect(gnode); gnode.connect(ctx.destination); } catch (e) { gnode = null; norm = 1; }
      }
      a.preload = "auto"; a.src = src.url; a.playbackRate = rate; apply1();
      a.addEventListener("loadedmetadata", function () { if (S) { try { a.currentTime = S; } catch (e) { /* 無視 */ } } });
      a.addEventListener("ended", function () { if (dead) return; try { a.currentTime = L; a.play().catch(function () { /* 無視 */ }); } catch (e) { /* 無視 */ } });
      if (want) play();
    }
    function apply1() { a.volume = Math.max(0, Math.min(1, vol * TRIM * DBF * (gnode ? 1 : norm))); }        // 大きい曲は、音量を下げてそろえる（Web Audio を使うときは、そちらで）
    function play() {
      want = true;
      if (!ready) return;
      var ctx = gnode ? audioCtx() : null;
      if (ctx && ctx.state === "suspended") { try { ctx.resume(); } catch (e) { /* 無視 */ } }
      a.play().then(function () { onBlocked(!!(ctx && ctx.state === "suspended")); }).catch(function () { if (!dead) onBlocked(true); });
    }
    if (known !== undefined) setup(known);
    else measureLufs(src.url).then(function (v) { saveLufs(src.url, v); setup(v); });
    return {
      play: play,
      pause: function () { want = false; try { a.pause(); } catch (e) { /* 無視 */ } },
      setVolume: function (v) { vol = Math.max(0, Math.min(1, v)); apply1(); },
      setRate: function (r) { try { a.playbackRate = r; } catch (e) { /* 無視 */ } },
      destroy: function () { dead = true; try { a.pause(); a.removeAttribute("src"); a.load(); } catch (e) { /* 無視 */ } try { if (gnode) gnode.disconnect(); } catch (e) { /* 無視 */ } }
    };
  }

  // ── YouTube（IFrame Player API。見えない場所に置いて、音だけ流す） ──
  var ytLoading = null;
  function loadYT() {
    if (ytLoading) return ytLoading;
    ytLoading = new Promise(function (resolve) {
      if (window.YT && window.YT.Player) { resolve(); return; }
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); resolve(); };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        var s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(s);
      }
    });
    return ytLoading;
  }
  function youtubeCtl(src, onBlocked) {
    var S = Math.max(0, parseInt(src.start, 10) || 0), L = src.loop === "zero" ? 0 : S, dead = false, ready = false, player = null, want = false, check = null, DBF = userDb(src);
    var box = document.createElement("div");
    box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:fixed;left:-9999px;top:0;width:220px;height:140px;overflow:hidden;pointer-events:none;opacity:0";
    var host = document.createElement("div");
    box.appendChild(host);
    document.body.appendChild(box);
    loadYT().then(function () {
      if (dead) return;
      /* eslint-disable-next-line no-new */
      player = new YT.Player(host, {
        videoId: src.id, width: "220", height: "140",
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, rel: 0, playsinline: 1, start: S, origin: location.origin },
        events: {
          onReady: function (e) { ready = true; try { e.target.setVolume(Math.round(master * TRIM * DBF * 100)); if (rate !== 1) e.target.setPlaybackRate(rate); } catch (x) { /* 無視 */ } if (want) tryPlay(); else try { e.target.pauseVideo(); } catch (x) { /* 無視 */ } },
          onAutoplayBlocked: function () { if (!dead) onBlocked(true); },
          onStateChange: function (e) {
            if (dead) return;
            if (e.data === 1) { onBlocked(false); if (!want) try { e.target.pauseVideo(); } catch (x) { /* 無視 */ } }   // 再生中
            else if (e.data === 0) { try { e.target.seekTo(L, true); e.target.playVideo(); } catch (x) { /* 無視 */ } }   // 終わったら、開始位置から繰り返す
          }
        }
      });
    });
    function tryPlay() {
      try { player.setVolume(Math.round(master * TRIM * DBF * 100)); player.playVideo(); } catch (e) { /* 無視 */ }
      clearTimeout(check);
      check = setTimeout(function () {                                                               // しばらくたっても、再生中にならない：人の操作を待っている
        try { if (!dead && player.getPlayerState() !== 1 && player.getPlayerState() !== 3) onBlocked(true); } catch (e) { /* 無視 */ }
      }, 2500);
    }
    return {
      play: function () { want = true; if (ready) tryPlay(); },
      pause: function () { want = false; clearTimeout(check); try { if (player && ready) player.pauseVideo(); } catch (e) { /* 無視 */ } },
      setVolume: function (v) { try { if (player && ready) player.setVolume(Math.round(Math.max(0, Math.min(1, v)) * TRIM * DBF * 100)); } catch (e) { /* 無視 */ } },
      setRate: function (r) { try { if (player && ready) player.setPlaybackRate(r); } catch (e) { /* 無視 */ } },
      destroy: function () { dead = true; clearTimeout(check); try { if (player) player.destroy(); } catch (e) { /* 無視 */ } box.remove(); }
    };
  }

  // ── 音量のバー（公開のページだけ） ──
  function buildBar() {
    if (bar || !cfg.ui) return;
    var st = document.createElement("style");
    st.textContent =
      ".mp-bar{position:fixed;left:12px;bottom:12px;z-index:9999;display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;" +
      "background:rgba(10,12,18,.82);color:#eceff6;font:600 13px/1 system-ui,sans-serif;border:1px solid rgba(255,255,255,.25);backdrop-filter:blur(4px)}" +
      ".mp-bar[hidden]{display:none}.mp-bar input{width:110px;accent-color:#ffb020}.mp-bar .mp-hint{color:#ffb020}" +
      ".mp-bar button{all:unset;cursor:pointer;font-size:16px}";
    document.head.appendChild(st);
    bar = document.createElement("div");
    bar.className = "mp-bar";
    bar.hidden = true;
    var btn = document.createElement("button");
    btn.type = "button"; btn.title = "音を消す／出す"; btn.textContent = "🔊";
    var range = document.createElement("input");
    range.type = "range"; range.min = "0"; range.max = "100"; range.value = String(Math.round(master * 100)); range.setAttribute("aria-label", "音楽の音量");
    hint = document.createElement("span");
    hint.className = "mp-hint"; hint.hidden = true; hint.textContent = "タップして再生";
    var last = master > 0 ? master : cfg.volume || 0.2;
    btn.textContent = master === 0 ? "🔇" : "🔊";
    range.addEventListener("input", function () { master = range.value / 100; apply(); btn.textContent = master === 0 ? "🔇" : "🔊"; if (master > 0) last = master; saveMuted(master === 0); });
    btn.addEventListener("click", function () {
      if (master > 0) { last = master; master = 0; } else { master = last || 0.2; }
      range.value = String(Math.round(master * 100)); btn.textContent = master === 0 ? "🔇" : "🔊"; apply(); saveMuted(master === 0);
    });
    bar.appendChild(btn); bar.appendChild(range); bar.appendChild(hint);
    document.body.appendChild(bar);
  }
  // 🔇にしたら、次回以降も🔇のまま（この端末の、ブラウザに覚える）。🔊に戻したら、また小さめの音量から始まる
  var MUTE_KEY = "idv_music_muted";
  function savedMuted() { try { return localStorage.getItem(MUTE_KEY) === "1"; } catch (e) { return false; } }
  function saveMuted(m) { try { if (m) localStorage.setItem(MUTE_KEY, "1"); else localStorage.removeItem(MUTE_KEY); } catch (e) { /* 覚えられなくても、このまま鳴らす */ } }
  function apply() { if (cur) cur.ctl.setVolume(master * cur.gain); }
  // 音量を、ms ミリ秒かけて from → to に変える（切り替えのフェード用）
  function ramp(entry, from, to, ms, done) {
    var t0 = Date.now();
    (function step() {
      if (entry.dead) return;
      var k = Math.min(1, (Date.now() - t0) / ms);
      entry.gain = from + (to - from) * k;
      entry.ctl.setVolume(master * entry.gain);
      if (k < 1) setTimeout(step, 100); else if (done) done();
    })();
  }
  function kill(entry) { entry.dead = true; entry.ctl.destroy(); }

  // ── 人の操作を待つ（ブラウザが、操作の前の再生を止めたとき） ──
  function onBlocked(flag) {
    if (hint) hint.hidden = !flag;
    if (!flag) { started = true; return; }
    if (gestureBound) return;
    gestureBound = true;
    var go = function () {
      document.removeEventListener("pointerdown", go, true); document.removeEventListener("keydown", go, true);
      gestureBound = false;
      if (cur && !held) cur.ctl.play();
    };
    document.addEventListener("pointerdown", go, true);
    document.addEventListener("keydown", go, true);
  }

  window.MusicPlayer = {
    init: function (opts) {
      cfg.ui = !!(opts && opts.ui);
      cfg.volume = opts && typeof opts.volume === "number" ? Math.max(0, Math.min(1, opts.volume)) : 1;
      master = cfg.ui && savedMuted() ? 0 : cfg.volume;
    },
    // opts.fade：切り替えるとき、いまの音楽を小さくしながら、新しい音楽を大きくする時間（ミリ秒）
    set: function (src, opts) {
      var k = key(src), fade = !held && opts && opts.fade > 0 ? opts.fade : 0;
      if (cur && cur.key === k) return;
      var old = cur;
      cur = null;
      if (old) {
        if (fade && src) { leaving = old; ramp(old, old.gain, 0, fade, function () { kill(old); }); }
        else kill(old);
      }
      if (!src || !k) { if (bar) bar.hidden = true; return; }
      var ok = (src.kind === "youtube" && /^[A-Za-z0-9_-]{11}$/.test(src.id || "")) || (src.kind === "audio" && /^https:\/\//.test(src.url || ""));
      if (!ok) { if (bar) bar.hidden = true; return; }
      buildBar();
      if (bar) bar.hidden = false;
      var ctl = src.kind === "youtube" ? youtubeCtl(src, onBlocked) : audioCtl(src, onBlocked);
      cur = { key: k, ctl: ctl, gain: old && fade ? 0 : 1, dead: false };
      ctl.setVolume(master * cur.gain);
      if (!held) ctl.play();
      if (old && fade) ramp(cur, 0, 1, fade);
    },
    // 一時停止（on=true）：いまの位置で止める。on=false：続きから流す。止めている間に曲が変わったら、新しい曲は、止めたまま待つ
    hold: function (on) {
      on = !!on;
      if (on === held) return;
      held = on;
      if (on && leaving && !leaving.dead) kill(leaving);
      if (cur) { if (on) cur.ctl.pause(); else cur.ctl.play(); }
    },
    volume: function () { return master; },
    lufs: function (url) { return measureLufs(url); },                                        // 確かめる用：その音声ファイルのラウドネス（LUFS）と、そろえる倍率
    gainFor: function (lufs) { return gainFor(lufs); },
    // 再生の速さ（1＝ふつう。BAN/PICKで、制限時間が近いときは 1.5）。あとから流す音楽にも、同じ速さを使う
    setRate: function (r) { r = r > 0 ? r : 1; if (r === rate) return; rate = r; if (cur && cur.ctl.setRate) cur.ctl.setRate(rate); }
  };
})();
