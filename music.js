/* ブラウザ音楽（BGM）：配信用の画面（live.html）・トーナメント表（index.html）・ルールのページで、共通に使う。
   音源は、YouTube（{kind:"youtube", id, start}）か、音声ファイルのURL（{kind:"audio", url, start}）。start は、再生を始める位置（秒）。繰り返すときは、その位置に戻る（loop:"zero" のときだけ、00:00 に戻る）。
   音量：音声ファイルは、聞こえる大きさ（ラウドネス）を測って -15 LUFS にそろえる（YouTube は、そのまま）。
   使い方：MusicPlayer.init({ ui: true|false, volume: 0〜1 }) → MusicPlayer.set(音源 or null)（音源が同じなら、何もしない）。
   ui:true（公開のページ）…… 左下に、音量のバーを出す。開くたびに、小さめ（volume）から始まる。バーで大きくできる。🔇にしたら、次回以降も🔇（この端末に覚える）。
   ui:false（OBSの配信用の画面）…… 音量は、そのまま（OBSの側で調整する）。
   raw:true（配信用の画面）…… 全体の下げ（7.5dB）は、しない。ラウドネスをそろえるのは、元の音量の70%〜130%の範囲だけ。上げるのは、音が割れない（最大値が0dBを超えない）ところまで。大会設定の「音量の調整」は、効く。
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
  var RAW_MIN = 0.7, RAW_MAX = 1.3, PEAK_KEY = "idv_music_peak:", peaks = {};                  // 配信用の画面：そろえる幅
  function peakOf(url) { if (peaks[url] !== undefined) return peaks[url]; try { var v = localStorage.getItem(PEAK_KEY + url); return v === null ? undefined : Number(v); } catch (e) { return undefined; } }
  function savePeak(url, v) { peaks[url] = v; try { localStorage.setItem(PEAK_KEY + url, String(Math.ceil(v * 10000) / 10000)); } catch (e) { /* 覚えられなくても、そのまま */ } }
  function rawGain(lufs, peak) {                                                                 // 下げるのは70%まで。上げるのは130%まで、かつ、最大値が0dBを超えないところまで（最大値が分からなければ、上げない）
    var g = Math.max(RAW_MIN, Math.min(RAW_MAX, gainFor(lufs)));
    if (g > 1) g = peak > 0 ? Math.max(1, Math.min(g, 1 / peak)) : 1;
    return g;
  }
  function measureLufs(url, from) {                                                             // → Promise<LUFS（測れなければ null）>。最大値も覚える。from＝先読みした中身
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Off || !window.fetch) return Promise.resolve(null);
    return fetch(from || url, { mode: "cors" }).then(function (r) { if (!r.ok) throw new Error("http"); return r.arrayBuffer(); }).then(function (buf) {
      return new Promise(function (res, rej) { var d = new Off(1, 1, 44100); var p = d.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
    }).then(function (ab) {
      var sr = ab.sampleRate, ch = Math.min(2, ab.numberOfChannels), len = Math.min(ab.length, Math.floor(sr * ANALYZE_SEC));
      var top = 0;
      for (var n0 = 0; n0 < ab.numberOfChannels; n0++) { var d0 = ab.getChannelData(n0); for (var k0 = 0; k0 < d0.length; k0++) { var x0 = Math.abs(d0[k0]); if (x0 > top) top = x0; } }
      if (top > 0) savePeak(url, top);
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

  // ── 「流れる時と流れない時がある」を防ぐ：どこかで1回失敗しても、鳴らし直す ──
  var MEASURE_WAIT_MS = 2500;             // 音量を測るのを、待つ時間。過ぎたら、そのままの音量で先に鳴らす
  var CTX_WAIT_MS = 600;                  // Web Audio が動き出すのを、待つ時間。動かないときは、使わない（無音になるため）
  var WATCH_MS = 3000;                    // 鳴っているかを、確かめる間隔
  var STALL_COUNT = 4;                    // この回数つづけて進まないときは、読み込み直す
  function whenRunning(ctx, done) {
    var over = false, t = null;
    function end() { if (over) return; over = true; clearTimeout(t); done(ctx.state === "running"); }
    if (ctx.state === "running") { end(); return; }
    t = setTimeout(end, CTX_WAIT_MS);
    try { var p = ctx.resume(); if (p && p.then) p.then(end, end); } catch (e) { end(); }
  }

  // ── 先読み：配信用の画面は、音声ファイルを、はじめに全部読み込んでおく。BAN/PICKの画面は短いので、出てから読み込むと、間に合わない・失敗することがある ──
  var blobs = {}, preQueue = Promise.resolve();                                                 // url → 読み込んだ中身のURL（読み込み中は ""）
  function preload(list) {                                                                      // 1曲ずつ、順番に読み込む。失敗した曲は、次に呼ばれたとき、もう一度
    if (!window.fetch || !window.URL || !URL.createObjectURL) return;
    (list || []).forEach(function (src) {
      if (!src || src.kind !== "audio" || !/^https:\/\//.test(src.url || "") || blobs[src.url] !== undefined) return;
      var url = src.url;
      blobs[url] = "";
      preQueue = preQueue.then(function () {
        return fetch(url, { mode: "cors" }).then(function (r) { if (!r.ok) throw new Error("http"); return r.blob(); })
          .then(function (b) {
            blobs[url] = URL.createObjectURL(b);
            if (!cfg.raw || (cachedLufs(url) !== undefined && peakOf(url) !== undefined)) return;        // 配信用の画面：音量も、先に測っておく（曲が始まってからでは、上げられない）
            return measureLufs(url, blobs[url]).then(function (v) { if (v !== null) saveLufs(url, v); });
          })
          .catch(function () { delete blobs[url]; });
      });
    });
  }

  // ── 配信用の画面は、音の部品（Audio）を作り直さず、使い回す。曲が変わるたびに新しく作ると、OBSに音が届かないことがある疑い（ふつうは1つ。フェードの間だけ2つ） ──
  var pool = [];
  function takeAudio() {
    if (!cfg.raw) return new Audio();
    for (var i = 0; i < pool.length; i++) if (!pool[i].busy) { pool[i].busy = true; return pool[i].el; }
    var one = { el: new Audio(), busy: true };
    pool.push(one);
    return one.el;
  }
  function giveBack(el) { for (var i = 0; i < pool.length; i++) if (pool[i].el === el) pool[i].busy = false; }

  // ── 配信用の画面は、曲が無いときも、音の流れを止めない ──
  //   OBSの「音の遅延」は、ページから音が届いている間しか、ためた音を出せない。BAN/PICKのあとは試合中で無音になるため、2分遅れのBAN/PICKの曲が、出なかった。
  //   聞こえないくらい小さい音（16bitの16目盛り。約-66dB）を、ずっと流しておく（まったくの無音だと、ブラウザが音の出力を止めることがある）。
  var keeper = null, keeperWatch = null, KEEP_LEVEL = 16;
  function quietWav() {
    var rate = 8000, n = rate * 2, b = new DataView(new ArrayBuffer(44 + n * 2)), i, seed = 7;
    function text(at, s) { for (var k = 0; k < s.length; k++) b.setUint8(at + k, s.charCodeAt(k)); }
    text(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); text(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); text(36, "data"); b.setUint32(40, n * 2, true);
    for (i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; b.setInt16(44 + i * 2, seed % 2 ? KEEP_LEVEL : -KEEP_LEVEL, true); }
    return new Blob([b.buffer], { type: "audio/wav" });
  }
  function keepStream() {
    if (keeper) return;
    try {
      var el = document.createElement("audio");                                              // 画面には置かない（一時停止で、止められないように）
      el.loop = true; el.src = URL.createObjectURL(quietWav());
      keeper = el;
      var go = function () { if (!keeper.paused) return; var q = keeper.play(); if (q && q.catch) q.catch(function () { /* 次の見回りで、もう一度 */ }); };
      go();
      keeperWatch = setInterval(go, 3000);
    } catch (e) { keeper = null; }
  }

  // ── 音を遅らせる（配信用の画面だけ。URLの &otodelay=秒）：映像はOBSで遅らせて、音は、このページの中で、同じ秒数だけ後から鳴らす（OBSの音の遅延は使わない） ──
  var late = 0, waiting = [], askedKey = "", askedHeld = false, askedRate = 1;
  function later(fn) {
    if (!late) { fn(); return; }
    var item = { fn: fn, t: null };
    item.t = setTimeout(function () { waiting.splice(waiting.indexOf(item), 1); fn(); }, late * 1000);
    waiting.push(item);
  }
  // 読み込み直しても、音が続くように：曲の予定（いつ何をするか）を、このブラウザに覚えておく。映像は、OBSの遅延が前の画面をためているので、続く
  var ops = [], beat = null, ALIVE_MS = 5000;
  function store() { var t = /[?&]t=([^&]*)/.exec((window.location && location.search) || ""); return "idv_oto_plan:" + (t ? t[1] : ""); }
  function save() {
    var now = Date.now(), from = 0, i;
    for (i = 0; i < ops.length; i++) if (ops[i].op === "set" && ops[i].at <= now) from = i;          // いまの曲より前は、忘れる（一時停止と速さは残す）
    ops = ops.filter(function (o, k) { return k >= from || o.op === "hold" || o.op === "rate"; }).slice(-60);
    try { localStorage.setItem(store(), JSON.stringify({ alive: now, ops: ops })); } catch (e) { /* 覚えられなくても、そのまま */ }
  }
  function run(o) {
    if (o.op === "set") player.set(o.a, o.o); else if (o.op === "hold") player.hold(o.a); else if (o.op === "restart") player.restart(); else player.setRate(o.a);
  }
  function plan(op, a, o) {
    if (!late) { run({ op: op, a: a, o: o }); return; }
    var item = { at: Date.now() + late * 1000, op: op, a: a, o: o };
    ops.push(item); save();
    later(function () { run(item); });
  }
  function restore() {                                                                         // 読み込み直す前の予定を、引きつぐ（長く閉じていたものは、使わない）
    var d = null;
    try { d = JSON.parse(localStorage.getItem(store()) || "null"); } catch (e) { d = null; }
    var now = Date.now();
    if (!d || !d.ops || !(now - d.alive < (late + 60) * 1000)) return;
    var song = null, since = 0, stop = false, speed = 1;
    ops = d.ops;
    ops.forEach(function (o) {
      if (o.op === "set") { askedKey = key(o.a); } else if (o.op === "hold") askedHeld = o.a;
      if (o.at > now) { waitFor(o); return; }
      if (o.op === "set") { song = o.a; since = o.at; } else if (o.op === "restart") since = o.at; else if (o.op === "hold") stop = o.a; else speed = o.a;
    });
    if (speed !== 1) player.setRate(speed);
    if (stop) player.hold(true);
    if (song) player.set(song, { since: since });                                              // いま鳴っているはずの曲を、その位置から
  }
  function waitFor(o) {
    var item = { fn: function () { run(o); }, t: null };
    item.t = setTimeout(function () { waiting.splice(waiting.indexOf(item), 1); item.fn(); }, o.at - Date.now());
    waiting.push(item);
  }
  function setDelay(sec) {                                                                     // 0にしたら、待っているものは、すぐに順番どおり行う
    sec = cfg.raw ? Math.max(0, Math.min(180, Number(sec) || 0)) : 0;
    if (sec === late) return;
    var first = !late;
    late = sec;
    if (sec) { if (first) { restore(); beat = setInterval(save, ALIVE_MS); } return; }
    var q = waiting; waiting = []; q.forEach(function (i) { clearTimeout(i.t); i.fn(); });
    clearInterval(beat); ops = [];
    try { localStorage.removeItem(store()); } catch (e) { /* 無視 */ }
  }

  // ── 確かめる表示（&oto=1）用：ページが再生している曲の信号の大きさ。再生の道すじは変えない（写しを測るだけ） ──
  function meterOf(a) {
    var an = null, node = null;
    return {
      text: function () {
        try {
          if (!an) {
            var ctx = a.captureStream && a.readyState >= 2 ? audioCtx() : null;
            if (!ctx) return "";
            var st = a.captureStream();
            if (!st.getAudioTracks().length) return "";
            if (ctx.state === "suspended") ctx.resume();
            node = ctx.createMediaStreamSource(st); an = ctx.createAnalyser(); an.fftSize = 2048; node.connect(an);
          }
          var buf = new Float32Array(an.fftSize), sum = 0;
          an.getFloatTimeDomainData(buf);
          for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
          var db = 10 * Math.log10(sum / buf.length + 1e-12);
          return db < -90 ? "／曲の信号なし" : "／曲の信号" + Math.round(db) + "dB";
        } catch (e) { return "／曲の信号は測れない"; }
      },
      close: function () { try { if (node) node.disconnect(); } catch (e) { /* 無視 */ } an = node = null; }
    };
  }

  // ── 音声ファイル ──
  function audioCtl(src, onBlocked, since) {                                                  // since＝この曲が始まったはずの時刻（読み込み直したとき、その位置から）
    var S = Math.max(0, parseInt(src.start, 10) || 0), L = src.loop === "zero" ? 0 : S, a = takeAudio(), dead = false, heard = [], meter = meterOf(a);
    var vol = master, norm = 1, gnode = null, want = false, ready = false, loaded = false, known = cfg.raw && peakOf(src.url) === undefined ? undefined : cachedLufs(src.url), DBF = userDb(src);
    var wait = null, watch = null, retry = null, lastT = -1, stall = 0, resumeAt = S, why = "";                 // why＝最後に再生できなかった理由（確かめる用）
    function setup(lufs) {                                                                       // 測り終えたら（または覚えていたら）、音量をそろえて鳴らす準備
      if (dead || ready) return;
      ready = true;
      norm = cfg.raw ? rawGain(lufs, peakOf(src.url)) : gainFor(lufs);
      if (norm > 1 && norm < 1.06) norm = 1;                                                      // 0.5dBより小さい差は、そのまま（Web Audio を使わない）
      if (a.mpGain) { gnode = a.mpGain; gnode.gain.value = norm; load(); return; }                 // 一度 Web Audio につないだ部品は、ずっとそこから音が出る
      var ctx = norm > 1 ? audioCtx() : null;
      if (!ctx) { if (norm > 1) norm = 1; load(); return; }
      whenRunning(ctx, function (ok) {                                                          // 小さい曲を大きくする：Web Audio で（動いているときだけ。止まったままつなぐと、無音になる）
        if (dead) return;
        if (ok) {
          a.crossOrigin = "anonymous";
          try { var node = ctx.createMediaElementSource(a); gnode = ctx.createGain(); gnode.gain.value = norm; node.connect(gnode); gnode.connect(ctx.destination); a.mpGain = gnode; } catch (e) { gnode = null; norm = 1; }
        } else norm = 1;
        load();
      });
    }
    function listen(name, fn) { heard.push([name, fn]); a.addEventListener(name, fn); }
    function load() {
      loaded = true;
      a.preload = "auto"; a.src = blobs[src.url] || src.url; a.playbackRate = rate; apply1();
      listen("loadedmetadata", function () { if (since) { var at = S + (Date.now() - since) / 1000, len = a.duration; if (len > L && at >= len) at = L + (at - len) % (len - L); resumeAt = at; since = 0; } if (resumeAt) { try { a.currentTime = resumeAt; } catch (e) { /* 無視 */ } } });
      listen("ended", function () { if (dead) return; try { a.currentTime = L; a.play().catch(function () { /* 無視 */ }); } catch (e) { /* 無視 */ } });
      listen("error", function () { reload(2000); });                                              // 通信の失敗など：少し待って、読み込み直す
      if (want) play();
    }
    function reload(ms) {
      if (dead || retry) return;
      retry = setTimeout(function () {
        retry = null;
        if (dead) return;
        if (a.currentTime > S) resumeAt = a.currentTime;                                           // 続きから
        try { if (blobs[src.url] && a.src !== blobs[src.url]) a.src = blobs[src.url]; a.load(); a.playbackRate = rate; } catch (e) { /* 無視 */ }     // 先読みができていれば、そちらに切り替える
        if (want) play();
      }, ms);
    }
    function look() {                                                                              // 鳴っているはずなのに止まっている・進まない：鳴らし直す
      if (dead || !want || !loaded) return;
      if (a.paused) { stall = 0; play(); return; }
      if (a.currentTime === lastT) { if (++stall >= STALL_COUNT) { stall = 0; reload(0); } }
      else stall = 0;
      lastT = a.currentTime;
    }
    function apply1() { a.volume = Math.max(0, Math.min(1, vol * TRIM * DBF * (gnode ? 1 : norm))); }        // 大きい曲は、音量を下げてそろえる（Web Audio を使うときは、そちらで）
    function play() {
      want = true;
      if (!watch) watch = setInterval(look, WATCH_MS);
      if (!loaded) return;
      var ctx = gnode ? audioCtx() : null;
      if (ctx && ctx.state === "suspended") { try { ctx.resume(); } catch (e) { /* 無視 */ } }
      a.play().then(function () { why = ""; onBlocked(!!(ctx && ctx.state === "suspended")); }).catch(function (err) {
        if (dead) return;
        why = (err && err.name) || "?";
        if (!err || err.name === "NotAllowedError") onBlocked(true);                              // 人の操作を待つ（見回りでも、鳴らし直す）
        else if (err.name !== "AbortError") reload(2000);
      });
    }
    if (known !== undefined) setup(known);
    else {
      wait = setTimeout(function () { setup(null); }, MEASURE_WAIT_MS);                           // 大きいファイルは、測るのに時間がかかる：先に鳴らす
      measureLufs(src.url, blobs[src.url]).then(function (v) {
        if (v !== null) saveLufs(src.url, v);                                                     // 測れなかったときは、覚えない（次に、もう一度測る）
        clearTimeout(wait);
        if (!ready) setup(v);
        else if (!dead && !gnode) { var g = cfg.raw ? rawGain(v, peakOf(src.url)) : gainFor(v); if (g < 1) { norm = g; apply1(); } }     // 先に鳴らした曲が大きすぎたら、下げる
      });
    }
    return {
      info: function () {
        return (a.paused ? "止まっている" : "再生中") + " " + Math.floor(a.currentTime || 0) + "秒／音量" + Math.round(a.volume * 100) + "％" + (a.muted ? "／ミュート" : "") +
          "／読込" + a.readyState + (a.error ? "／エラー" + a.error.code : "") + (why ? "／" + why : "") + (gnode ? "／WebAudio " + audioCtx().state : "") + (blobs[src.url] ? "／先読み済み" : "") + (gnode ? "" : meter.text());
      },
      play: play,
      pause: function () { want = false; try { a.pause(); } catch (e) { /* 無視 */ } },
      setVolume: function (v) { vol = Math.max(0, Math.min(1, v)); apply1(); },
      setRate: function (r) { try { a.playbackRate = r; } catch (e) { /* 無視 */ } },
      destroy: function () {
        dead = true; clearTimeout(wait); clearTimeout(retry); clearInterval(watch); meter.close();
        heard.forEach(function (h) { if (a.removeEventListener) a.removeEventListener(h[0], h[1]); });     // 使い回すので、前の曲の見張りは外す
        heard = [];
        try { a.pause(); a.removeAttribute("src"); a.load(); } catch (e) { /* 無視 */ }
        try { if (gnode && !(cfg.raw && a.mpGain)) gnode.disconnect(); } catch (e) { /* 無視 */ }      // 使い回す部品は、つないだままにする
        giveBack(a);
      }
    };
  }

  // ── YouTube（IFrame Player API。見えない場所に置いて、音だけ流す） ──
  var ytLoading = null;
  function loadYT() {
    if (ytLoading) return ytLoading;
    ytLoading = new Promise(function (resolve) {
      if (window.YT && window.YT.Player) { resolve(); return; }
      var done = false, look = null, tries = 0;
      function ok() { if (done) return; done = true; clearInterval(look); resolve(); }
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); ok(); };
      function add() {
        var s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        s.onerror = function () { s.remove(); if (!done && ++tries < 20) setTimeout(add, 3000); };      // 読み込めなかったら、もう一度
        document.head.appendChild(s);
      }
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) add();
      look = setInterval(function () { if (window.YT && window.YT.Player) ok(); }, 500);                // 合図を取りこぼしても、気づく
    });
    return ytLoading;
  }
  function youtubeCtl(src, onBlocked) {
    var S = Math.max(0, parseInt(src.start, 10) || 0), L = src.loop === "zero" ? 0 : S, dead = false, ready = false, player = null, want = false, check = null, DBF = userDb(src);
    var watch = null, retry = null, stall = 0, errors = 0;
    function again(ms) {                                                                            // 読み込み直して、鳴らし直す
      if (dead || retry) return;
      retry = setTimeout(function () {
        retry = null;
        if (dead || !ready) return;
        try { if (want) player.loadVideoById({ videoId: src.id, startSeconds: S }); else player.cueVideoById({ videoId: src.id, startSeconds: S }); } catch (e) { /* 無視 */ }
      }, ms);
    }
    function look() {
      if (dead || !want || !ready) return;
      var s; try { s = player.getPlayerState(); } catch (e) { return; }
      if (s === 1) { stall = 0; return; }
      if (++stall >= STALL_COUNT) { stall = 0; again(0); } else if (s !== 3) tryPlay();
    }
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
          onError: function () { if (!dead && ++errors <= 5) again(3000); },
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
      play: function () { want = true; if (!watch) watch = setInterval(look, WATCH_MS); if (ready) tryPlay(); },
      pause: function () { want = false; clearTimeout(check); try { if (player && ready) player.pauseVideo(); } catch (e) { /* 無視 */ } },
      setVolume: function (v) { try { if (player && ready) player.setVolume(Math.round(Math.max(0, Math.min(1, v)) * TRIM * DBF * 100)); } catch (e) { /* 無視 */ } },
      setRate: function (r) { try { if (player && ready) player.setPlaybackRate(r); } catch (e) { /* 無視 */ } },
      destroy: function () { dead = true; clearTimeout(check); clearTimeout(retry); clearInterval(watch); try { if (player) player.destroy(); } catch (e) { /* 無視 */ } box.remove(); }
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

  var player = {
    init: function (opts) {
      cfg.ui = !!(opts && opts.ui);
      cfg.volume = opts && typeof opts.volume === "number" ? Math.max(0, Math.min(1, opts.volume)) : 1;
      cfg.raw = !!(opts && opts.raw);
      if (cfg.raw) { TRIM = 1; keepStream(); }                                                // 配信用の画面：全体の下げはしない・音の流れを止めない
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
      var ctl = src.kind === "youtube" ? youtubeCtl(src, onBlocked) : audioCtl(src, onBlocked, opts && opts.since);
      cur = { key: k, src: src, ctl: ctl, gain: old && fade ? 0 : 1, dead: false };
      ctl.setVolume(master * cur.gain);
      if (!held) ctl.play();
      if (old && fade) ramp(cur, 0, 1, fade);
    },
    // いまの曲を、いったん止めて、はじめから鳴らし直す
    restart: function () { if (!cur || held) return; var s = cur.src; player.set(null); player.set(s); },
    // 一時停止（on=true）：いまの位置で止める。on=false：続きから流す。止めている間に曲が変わったら、新しい曲は、止めたまま待つ
    hold: function (on) {
      on = !!on;
      if (on === held) return;
      held = on;
      if (on && leaving && !leaving.dead) kill(leaving);
      if (cur) { if (on) cur.ctl.pause(); else cur.ctl.play(); }
    },
    preload: preload,
    status: function () {                                                                     // いま鳴らしている曲の様子（配信用の画面の URL に &oto=1 を付けたときの表示）
      var kept = keeper ? (keeper.paused ? "\n音の流れ：止まっている" : "\n音の流れ：維持中") : "";
      if (late) kept += "\n音の遅れ：" + late + "秒。待っている操作" + waiting.length + "件";
      if (!cur) return "曲なし" + kept;
      var part = cur.key.split("|"), name = part[1].split("/").pop();
      try { name = decodeURIComponent(name); } catch (e) { /* そのまま */ }
      return name + "\n" + (held ? "一時停止中／" : "") + (cur.ctl.info ? cur.ctl.info() : "YouTube") + kept;
    },
    volume: function () { return master; },
    lufs: function (url) { return measureLufs(url); },                                        // 確かめる用：その音声ファイルのラウドネス（LUFS）と、そろえる倍率
    gainFor: function (lufs) { return gainFor(lufs); },
    rawGain: rawGain,
    // 再生の速さ（1＝ふつう。BAN/PICKで、制限時間が近いときは 1.5）。あとから流す音楽にも、同じ速さを使う
    setRate: function (r) { r = r > 0 ? r : 1; if (r === rate) return; rate = r; if (cur && cur.ctl.setRate) cur.ctl.setRate(rate); }
  };

  // 外から使う形：曲の切り替え・一時停止・鳴らし直しは、音を遅らせているとき、その秒数だけ後に行う
  window.MusicPlayer = {
    init: player.init, preload: player.preload, status: player.status, volume: player.volume, lufs: player.lufs, gainFor: player.gainFor, rawGain: player.rawGain,
    delay: setDelay, later: later,
    set: function (src, opts) { var k = key(src); if (late && k === askedKey) return false; askedKey = k; plan("set", src, opts); return true; },     // false＝もう予定にある曲
    hold: function (on) { on = !!on; if (late && on === askedHeld) return; askedHeld = on; plan("hold", on); },
    restart: function () { plan("restart"); },
    setRate: function (r) { if (late && r === askedRate) return; askedRate = r; plan("rate", r); }
  };
})();
