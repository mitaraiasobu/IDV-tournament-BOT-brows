/* 大会ルールの本文：書き方（記号）⇔ 見た目、見たままの編集欄（装飾ボタン）、ページの色。
   大会ルールのページ（rulebook.html）と、大会設定ブラウザ（editor.html）で共通。HTMLは使わない（記号から、安全に組み立てる）。

   書き方（保存される形）
     # 大きい見出し / ## 中くらいの見出し / ### 小さい見出し
     **太字**  *斜体*  __下線__  ~~取り消し線~~  {color:#ff5a5a}文字色{/color}  [リンクの文字](https://…)
     - 箇条書き（行の頭に空白2つで、一段下）  > 引用   [[タブの名前]]＝そのタブへのリンク（ページだけ）
   装飾は入れ子にできる（例：**{color:#ff5a5a}赤い太字{/color}**）。内側に文字を書き足しても、装飾はそのまま。 */
(function () {
  "use strict";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ───── 読んだ印（この端末に。大会ルールのページと、エントリーのページで共通。中身が変わったら、もう一度未読） ─────
  var MEM = {};
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function readId(pub, s) { return "rb_read:" + pub + ":" + hash((s.title || "") + "\n" + (s.body || "")); }
  function keysOf(pub, s) {                                                           // この文の読んだ印。投稿しないで消した変更の前の文（s.same）を読んでいれば、読んだまま（変わったことは、お知らせしていないので）
    var ks = [readId(pub, s)]; (s.same || []).forEach(function (b) { ks.push(readId(pub, { title: s.title, body: b })); }); return ks;
  }
  function isRead(pub, s) { return keysOf(pub, s).some(function (k) { if (MEM[k]) return true; try { return localStorage.getItem(k) === "1"; } catch (e) { return false; } }); }
  function setRead(pub, s, v) { keysOf(pub, s).forEach(function (k, i) { if (v) { if (i === 0) { MEM[k] = 1; try { localStorage.setItem(k, "1"); } catch (e) { /* そのまま */ } } } else { delete MEM[k]; try { localStorage.removeItem(k); } catch (e) { /* そのまま */ } } }); }
  function progress(pub, doc) {                                                       // 全部のタブの、セクションの数と、読んだ数（BAN/PICK・トーナメント表のタブは、数えない）
    var n = 0, r = 0;
    ((doc && doc.tabs) || []).forEach(function (t) { (t.sections || []).forEach(function (s) { n++; if (isRead(pub, s)) r++; }); });
    return { read: r, total: n };
  }
  // ───── 大会ルールの確認テスト：全部読んだあと（「✅ 全て読んだ」でも）、最後に答える。合格の印は、読んだ印と同じ置き場（"q"＋問題の印。アカウントにも覚えてもらえる） ─────
  function quizList(doc) { return (doc && Array.isArray(doc.quiz)) ? doc.quiz : []; }
  function quizKey(pub, doc) { return "rb_read:" + pub + ":q" + hash(JSON.stringify(quizList(doc))).slice(0, 8); }
  function quizDone(pub, doc) { if (!quizList(doc).length) return true; var k = quizKey(pub, doc); if (MEM[k]) return true; try { return localStorage.getItem(k) === "1"; } catch (e) { return false; } }
  function markAll(pub, doc) { ((doc && doc.tabs) || []).forEach(function (t) { (t.sections || []).forEach(function (s) { setRead(pub, s, true); }); }); }
  function normAns(k, v) {                                                             // 全角・「16時」「16：00」なども、同じ答えにする
    var s = String(v == null ? "" : v).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[：時]/g, ":").replace(/\s/g, "");
    if (k === "t") { var m = /^(\d{1,2})(?::(\d{1,2}))?:?$/.exec(s.replace(/分$/, "")); return m ? (+m[1]) + ":" + ("0" + (+(m[2] || 0))).slice(-2) : s; }
    if (k === "n") { var n = /^(\d+)/.exec(s); return n ? String(+n[1]) : s; }
    return s;
  }
  function quizReview(doc) {                                                          // 合格したあとの、テストの控え（問題と、正しい答え）
    var box = el("div", "rbquiz"); box.appendChild(el("h3", "", "📝 確認テストの控え"));
    quizList(doc).forEach(function (q, i) {
      var it = el("div", "qi"); it.appendChild(el("div", "qq", "Q" + (i + 1) + ". " + q.q));
      it.appendChild(el("div", "qans", "答え：" + (q.k === "c" ? (q.o || [])[q.a] : q.k === "t" ? normAns("t", q.a) : String(q.a))));
      box.appendChild(it);
    });
    return box;
  }
  function quizBox(pub, doc, onPass) {
    var qs = quizList(doc), box = el("div", "rbquiz"), ans = {};
    box.appendChild(el("h3", "", "📝 ルールの確認テスト"));
    box.appendChild(el("div", "qlead", "最後に、大事なところの確認です。全部正解すると、エントリーできる状態になります。"));
    var items = [];
    qs.forEach(function (q, i) {
      var it = el("div", "qi"); it.appendChild(el("div", "qq", "Q" + (i + 1) + ". " + q.q));
      if (q.k === "c") {
        (q.o || []).forEach(function (o, j) {
          var lb = el("label", "qo"), r = el("input"); r.type = "radio"; r.name = "rbq" + i; r.value = String(j);
          r.addEventListener("change", function () { ans[i] = j; it.classList.remove("ng"); });
          lb.appendChild(r); lb.appendChild(el("span", "", o)); it.appendChild(lb);
        });
      } else if (q.k === "t") {                                                          // 時刻：「：」は自動で入る（時と分を、数字だけで入れる）
        var tw = el("div", "qtime"), hh = el("input", "qin qhm"), mm = el("input", "qin qhm");
        [hh, mm].forEach(function (x, j) { x.type = "text"; x.inputMode = "numeric"; x.maxLength = 2; x.placeholder = j ? "00" : "16"; x.setAttribute("aria-label", j ? "分" : "時"); });
        var upd = function () {
          hh.value = hh.value.replace(/[^0-9０-９]/g, ""); mm.value = mm.value.replace(/[^0-9０-９]/g, "");
          ans[i] = hh.value ? hh.value + ":" + (mm.value || "00") : ""; it.classList.remove("ng");
        };
        hh.addEventListener("input", function () { upd(); if (hh.value.length >= 2) mm.focus(); });    // 2けた入れたら、分へ
        mm.addEventListener("input", upd);
        tw.appendChild(hh); tw.appendChild(el("span", "qcolon", ":")); tw.appendChild(mm); tw.appendChild(el("span", "qunit", "（時：分）"));
        it.appendChild(tw);
      } else {
        var inp = el("input", "qin"); inp.type = "text"; inp.inputMode = "numeric"; inp.placeholder = "数字";
        inp.addEventListener("input", function () { ans[i] = inp.value; it.classList.remove("ng"); }); it.appendChild(inp);
      }
      items.push(it); box.appendChild(it);
    });
    var res = el("div", "qres"), go = el("button", "go", "答え合わせ"); go.type = "button";
    go.addEventListener("click", function () {
      var bad = 0;
      qs.forEach(function (q, i) {
        var ok = q.k === "c" ? ans[i] === q.a : normAns(q.k, ans[i]) === normAns(q.k, q.a);
        items[i].classList.toggle("ng", !ok); if (!ok) bad++;
      });
      if (bad) { res.className = "qres ng"; res.textContent = "まちがいが " + bad + " 問あります（赤い問題）。ルールを見直して、もう一度答えてください。"; return; }
      var k = quizKey(pub, doc); MEM[k] = 1; try { localStorage.setItem(k, "1"); } catch (e) { /* そのまま */ }
      res.className = "qres ok"; res.textContent = "🎉 全問正解です！";
      if (onPass) onPass();
    });
    box.appendChild(go); box.appendChild(res);
    return box;
  }
  // ───── 変更前と変更後を比べて、変わったところに {chg}…{/chg} をつける（行ごとに比べて、変わった行は、前後で同じ頭と尻尾を除いた真ん中だけ） ─────
  var LINE_PREFIX = /^(\s*(?:#{1,3}\s+|[-・*]\s+|>\s?)?)/;
  function markLine(line, old) {
    var pre = LINE_PREFIX.exec(line)[1], body = line.slice(pre.length);
    if (!body.trim()) return line;
    if (old == null) return pre + "{chg}" + body + "{/chg}";
    var ob = old.slice(LINE_PREFIX.exec(old)[1].length), p = 0, q = 0, n = body.length, on = ob.length;
    while (p < n && p < on && body[p] === ob[p]) p++;
    while (q < n - p && q < on - p && body[n - 1 - q] === ob[on - 1 - q]) q++;
    while (p > 0 && "*_~[]{}".indexOf(body[p - 1]) >= 0) p--;                          // 記号（太字など）を、途中で切らない
    while (q > 0 && "*_~[]{}".indexOf(body[n - q]) >= 0) q--;
    var mid = body.slice(p, n - q);
    if (!mid.trim()) return line;                                                     // 消えただけ（足された文字が無い）
    return pre + body.slice(0, p) + "{chg}" + mid + "{/chg}" + body.slice(n - q);
  }
  function markChanges(before, after) {
    var A = String(before || "").split("\n"), B = String(after || "").split("\n"), n = A.length, m = B.length, i, j;
    if (n * m > 60000) return B.map(function (l) { return markLine(l, null); }).join("\n");
    var dp = []; for (i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    var out = [], gapA = [], gapB = [];
    function flush() {                                                                 // 同じ行のあいだの、変わった行：前の文と後の文を、順に組にする（組が無い行は、行ぜんぶ）
      for (var k = 0; k < gapB.length; k++) out.push(gapB[k].trim() ? markLine(gapB[k], k < gapA.length ? gapA[k] : null) : gapB[k]);
      gapA = []; gapB = [];
    }
    i = 0; j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && A[i] === B[j]) { flush(); out.push(B[j]); i++; j++; }
      else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) { gapB.push(B[j]); j++; }
      else { gapA.push(A[i]); i++; }
    }
    flush();
    return out.join("\n");
  }
  function norm(t) { return String(t || "").replace(/\r\n/g, "\n").trim(); }
  function changeFor(doc, tab, sec) {                                                  // この見出しの、いまの文に合う、いちばん新しい変更（古い変更は、出さない）
    var best = null, label = tab.builtin === "entry" ? sec.title : tab.title + "｜" + sec.title;
    ((doc && doc.changes) || []).forEach(function (c) {
      if (c.kind === (tab.builtin === "entry" ? "entry" : "rulebook") && c.label === label && norm(c.after) === norm(sec.body) && (!best || c.id > best.id)) best = c;
    });
    return best;
  }
  function seenId(pub, kind) { try { return parseInt(localStorage.getItem("rb_seen:" + pub + ":" + kind) || "0", 10) || 0; } catch (e) { return MEM["seen:" + kind] || 0; } }
  function setSeen(pub, kind, id) { MEM["seen:" + kind] = id; try { localStorage.setItem("rb_seen:" + pub + ":" + kind, String(id)); } catch (e) { /* そのまま */ } }
  function kindChanges(doc, kind) { return ((doc && doc.changes) || []).filter(function (c) { return c.kind === kind; }); }
  function attention(pub, doc) {                                                       // ！を付ける数：まだ読んでいない（変わったところも）セクション・まだ見ていない BAN/PICK・トーナメント表の変更
    var p = progress(pub, doc), kinds = {};
    ["bp", "bracket"].forEach(function (k) { var seen = seenId(pub, k), n = kindChanges(doc, k).filter(function (c) { return c.id > seen; }).length; if (n) kinds[k] = n; });
    return { unread: p.total - p.read, kinds: kinds, any: (p.total - p.read) > 0 || Object.keys(kinds).length > 0 };
  }
  function logoBox() {                                                                // ロゴのテンプレート画像と、ダウンロードボタン
    var w = el("div", "logo-tpl"); w.style.cssText = "text-align:center;margin:10px 0";
    if (!window.LOGO_TEMPLATE) return w;
    var i = el("img"); i.src = window.LOGO_TEMPLATE; i.alt = "ロゴのテンプレート"; i.style.cssText = "width:160px;height:160px;background:#000;border-radius:10px;display:block;margin:0 auto 8px"; w.appendChild(i);
    var a = el("a", "", "⬇ テンプレート画像をダウンロード"); a.href = window.LOGO_TEMPLATE; a.download = "logo_template.png";
    a.style.cssText = "display:inline-block;padding:10px 16px;border-radius:8px;background:var(--accent,#6f95ff);color:var(--on-accent,#fff);text-decoration:none;font-weight:800"; w.appendChild(a);
    return w;
  }

  // ───── 記号 → 見た目 ─────
  function rx(re, build, pageOnly) {                                                  // 正規表現で見つける
    return { page: !!pageOnly, find: function (s) { var m = re.exec(s); return m ? { i: m.index, n: m[0].length, m: m, build: build } : null; } };
  }
  function wrapTag(tag, g) { return function (m, o) { var e = el(tag); inline(m[g], e, o); return e; }; }
  var COLOR_OPEN = /\{color:(#[0-9a-fA-F]{6})\}/g;
  var PATS = [
    rx(/\*\*\*([\s\S]+?)\*\*\*/, function (m, o) { var b = el("b"), i = el("i"); b.appendChild(i); inline(m[1], i, o); return b; }),
    rx(/\*\*([\s\S]+?)\*\*(?!\*)/, wrapTag("b", 1)),
    rx(/__([\s\S]+?)__/, wrapTag("u", 1)),
    { page: false, find: function (s) { var m = /~~([\s\S]+?)~~/.exec(s); return m ? { i: m.index, n: m[0].length, m: m, build: function (mm, o) { var e = el(o.edit ? "strike" : "s"); inline(mm[1], e, o); return e; } } : null; } },
    rx(/\*([^*\s][^*]*?)\*/, wrapTag("i", 1)),
    { page: false, find: function (s) {                                               // 文字色：入れ子にできるよう、対応する {/color} を数えて探す
      COLOR_OPEN.lastIndex = 0; var m = COLOR_OPEN.exec(s); if (!m) return null;
      var depth = 1, pos = m.index + m[0].length, re = /\{color:#[0-9a-fA-F]{6}\}|\{\/color\}/g; re.lastIndex = pos; var t;
      while ((t = re.exec(s))) { if (t[0] === "{/color}") { depth--; if (!depth) break; } else depth++; }
      if (!t || depth) return null;
      var inner = s.slice(pos, t.index);
      return { i: m.index, n: t.index + t[0].length - m.index, m: [null, m[1], inner], build: function (mm, o) {
        var e; if (o.edit) { e = el("font"); e.setAttribute("color", mm[1].toLowerCase()); } else { e = el("span"); e.style.color = mm[1]; }
        inline(mm[2], e, o); return e; } };
    } },
    rx(/\[([^\[\]]+)\]\((https?:\/\/[^)\s]+)\)/, function (m, o) { var a = el("a"); a.href = m[2]; if (!o.edit) { a.target = "_blank"; a.rel = "noopener noreferrer"; } inline(m[1], a, o); return a; }),
    rx(/\{chg\}([\s\S]*?)\{\/chg\}/, function (m, o) {                                  // 変わったところ：赤い下線
      var e = el("span", "chg"); e.style.cssText = "text-decoration:underline;text-decoration-color:#ff4d4d;text-decoration-thickness:2px;text-underline-offset:3px;background:rgba(255,77,77,.12);border-radius:3px";
      inline(m[1], e, o); return e;
    }, true),
    rx(/\[\[([^\]]+)\]\]/, function (m, o) { var a = el("a", "", "「" + m[1] + "」"); a.href = "#"; a.addEventListener("click", function (e) { e.preventDefault(); if (o.tabLink) o.tabLink(m[1]); }); return a; }, true),
    rx(/https?:\/\/[^\s　）)」]+/, function (m) { var a = el("a", "", m[0]); a.href = m[0]; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; }, true)
  ];
  function inline(text, parent, o) {
    var s = String(text);
    while (s) {
      var best = null;
      for (var k = 0; k < PATS.length; k++) {
        if (PATS[k].page && o.edit) continue;                                         // 編集欄では、[[ ]]・URLは、文字のまま
        var f = PATS[k].find(s);
        if (f && (best === null || f.i < best.i)) best = f;
      }
      if (!best) { parent.appendChild(document.createTextNode(s)); return; }
      if (best.i > 0) parent.appendChild(document.createTextNode(s.slice(0, best.i)));
      parent.appendChild(best.build(best.m, o));
      s = s.slice(best.i + best.n);
    }
  }
  function render(text, opts) {                                                       // 本文 → 見た目。opts.edit＝編集欄に入れる形（断片を返す）。opts.tabLink＝[[タブ名]]を押したとき
    var o = opts || {}, frag = document.createDocumentFragment();
    String(text || "").split("\n").forEach(function (line) {
      if (!o.edit && line.trim() === "{{logo_template}}") { frag.appendChild(logoBox()); return; }       // ロゴのテンプレート画像とダウンロードボタン
      var m = /^(#{1,3})\s+(.*)$/.exec(line), node;
      if (m) { node = el(m[1].length === 1 ? "h3" : m[1].length === 2 ? "h4" : "h5"); line = m[2]; }
      else if (/^\s{2,}[-・*]\s+/.test(line)) { node = el("div", o.edit ? "" : "li2"); line = (o.edit ? "  ・ " : "・") + line.replace(/^\s*[-・*]\s+/, ""); }
      else if (/^\s*[-・*]\s+/.test(line)) { node = el("div", o.edit ? "" : "li"); line = (o.edit ? "・ " : "・") + line.replace(/^\s*[-・*]\s+/, ""); }
      else if (/^>\s?/.test(line) && !o.edit) { node = el("div", "bq"); line = line.replace(/^>\s?/, ""); }
      else { node = el("div"); if (!line.trim() && !o.edit) node.style.height = ".6em"; }
      inline(line, node, o);
      if (o.edit && !node.childNodes.length) node.appendChild(el("br"));
      frag.appendChild(node);
    });
    if (o.edit) return frag;
    var box = el("div", "md"); box.appendChild(frag); return box;
  }

  // ───── 見た目（編集欄の中身）→ 記号 ─────
  function hexOf(c) {
    c = String(c || "").trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(c)) return c;
    if (/^#[0-9a-f]{3}$/.test(c)) return "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    var m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
    if (m) return "#" + [m[1], m[2], m[3]].map(function (x) { return ("0" + (+x).toString(16)).slice(-2); }).join("");
    return null;
  }
  var BLOCK = /^(div|p|h[1-6]|li|ul|ol|blockquote|section|article)$/;
  function mark(open, close, s) {                                                     // 行ごとに、前後の空白は外に出して、装飾の記号で包む（中身が無ければ、書かない）
    return s.split("\n").map(function (ln) {
      var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(ln);
      return m[2] ? m[1] + open + m[2] + close + m[3] : ln;
    }).join("\n");
  }
  function inl(n) {                                                                   // 1つの要素の中身を、記号つきの文字に（改行は \n）
    if (n.nodeType === 3) return n.nodeValue.replace(/ /g, " ").replace(/​/g, "").replace(/\r\n?/g, "\n");          // 編集欄の中の改行（貼りつけ・スマホの改行など）は、改行のまま（空白にすると、行がつながってしまう）
    if (n.nodeType !== 1) return "";
    var tg = n.tagName.toLowerCase();
    if (tg === "br") return "\n";
    var s = ""; for (var c = n.firstChild; c; c = c.nextSibling) s += inl(c);
    var st = n.style || {}, td = (st.textDecoration || "") + " " + (st.textDecorationLine || "");
    var href = tg === "a" ? (n.getAttribute("href") || "") : "";
    var col = hexOf(tg === "font" ? n.getAttribute("color") : st.color);
    if (/^https?:\/\/\S+$/.test(href)) s = mark("[", "](" + href.replace(/[()\s]/g, encodeURIComponent) + ")", s);
    if (col) s = mark("{color:" + col + "}", "{/color}", s);
    if (tg === "s" || tg === "strike" || tg === "del" || /line-through/.test(td)) s = mark("~~", "~~", s);
    if (tg === "u" || /underline/.test(td)) s = mark("__", "__", s);
    if (tg === "i" || tg === "em" || st.fontStyle === "italic") s = mark("*", "*", s);
    if (tg === "b" || tg === "strong" || /^(bold|[6-9]00)$/.test(st.fontWeight || "")) s = mark("**", "**", s);
    return s;
  }
  function linesOf(root) {                                                            // ブロック（行のまとまり）→ 行の配列
    var out = [], buf = "", had = false;
    function endBuf() {
      if (!had) return;
      var parts = buf.split("\n"); if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
      parts.forEach(function (p) { out.push(p); }); buf = ""; had = false;
    }
    for (var c = root.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1 && BLOCK.test(c.tagName.toLowerCase())) {
        endBuf();
        var tg = c.tagName.toLowerCase(), pre = /^h[12]$/.test(tg) || tg === "h3" ? "# " : tg === "h4" ? "## " : /^h[56]$/.test(tg) ? "### " : "";
        var sub = linesOf(c); if (!sub.length) sub = [""];
        sub.forEach(function (ln) { out.push(pre + ln); });
      } else { buf += inl(c); had = true; }
    }
    endBuf();
    return out;
  }
  function serialize(root) {
    var lines = linesOf(root).map(function (ln) {
      return ln.replace(/^(#{1,3} )?\s{2,}・\s?/, function (m0, h) { return (h || "") + "  - "; }).replace(/^(#{1,3} )?・\s?/, function (m0, h) { return (h || "") + "- "; });
    });
    return lines.join("\n").replace(/\s+$/, "");
  }

  // ───── ページの色（背景色・装飾色から、パネルや文字の色を決める） ─────
  function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return "#" + x.map(function (v, i) { return ("0" + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2); }).join(""); }
  function contrast(a, b) { var l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  var HEX = /^#[0-9a-fA-F]{6}$/;
  function theme(th) {                                                                // 無ければ null（いつもの色）
    th = th || {};
    if (!HEX.test(th.bg || "") && !HEX.test(th.accent || "") && !HEX.test(th.link || "")) return null;
    var bg = HEX.test(th.bg || "") ? th.bg.toLowerCase() : "#12141b", ac = HEX.test(th.accent || "") ? th.accent.toLowerCase() : "#6f95ff";
    var dark = lum(bg) < 0.4, toward = dark ? "#ffffff" : "#000000", text = dark ? "#e8eaf2" : "#1d2130";
    return { dark: dark, vars: { "--bg": bg, "--panel": mix(bg, toward, 0.06), "--panel2": mix(bg, toward, 0.11), "--line": mix(bg, toward, 0.2),
      "--text": text, "--sub": mix(text, bg, 0.35), "--accent": ac, "--link": HEX.test(th.link || "") ? th.link.toLowerCase() : (contrast(ac, bg) >= 3 ? ac : (dark ? "#ffd54a" : "#1a56c4")),
      "--on-accent": lum(ac) > 0.45 ? "#111111" : "#ffffff" } };
  }
  var VARS = ["--bg", "--panel", "--panel2", "--line", "--text", "--sub", "--accent", "--link", "--on-accent"];
  function applyTheme(target, th) {                                                   // target の style に、色の変数を入れる（無ければ外す）。戻り値：使った色（無ければ null）
    VARS.forEach(function (n) { target.style.removeProperty(n); });
    var t = theme(th); if (!t) return null;
    VARS.forEach(function (n) { target.style.setProperty(n, t.vars[n]); });
    return t;
  }

  // ───── 見たままの編集欄（装飾ボタンつき） ─────
  var COLORS = [["赤", "#ff5a5a"], ["橙", "#ffa040"], ["黄", "#ffd54a"], ["緑", "#45c07c"], ["水色", "#4fc3f7"], ["青", "#6f95ff"], ["紫", "#b388ff"], ["桃", "#ff80ab"], ["白", "#ffffff"], ["灰", "#9aa1b5"], ["黒", "#222222"]];
  function css() {
    if (document.getElementById("rbf-css")) return;
    var s = el("style"); s.id = "rbf-css";
    s.textContent = ".rte{border:1px solid var(--rte-line,#3a4157);border-radius:10px;margin:8px 0;position:relative;background:var(--rte-bg,transparent)}" +
      ".rte .tbar{position:sticky;top:0;z-index:6;display:flex;flex-wrap:wrap;gap:6px;padding:8px;border-bottom:1px solid var(--rte-line,#3a4157);background:var(--rte-bar,#232838);border-radius:10px 10px 0 0}" +
      ".rte .tbar button{min-width:40px;min-height:40px;padding:6px 10px;font-size:15px;line-height:1.2;border-radius:8px;cursor:pointer;touch-action:manipulation}" +
      ".rte .tbar button.on{outline:2px solid var(--rte-ac,#6f95ff);background:var(--rte-ac,#6f95ff)!important;color:var(--rte-on,#fff)!important}" +
      ".rte .tbar .sep{width:1px;background:var(--rte-line,#3a4157);margin:0 2px}" +
      ".rte .tbar .grow{flex:1}" +
      ".rte .area{min-height:240px;padding:14px 16px;line-height:1.85;font-size:16px;outline:none;border-radius:0 0 10px 10px;white-space:pre-wrap;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text}" +
      ".rte .area h3{font-size:21px;margin:8px 0 3px}.rte .area h4{font-size:18px;margin:6px 0 3px}.rte .area h5{font-size:16px;margin:4px 0}" +
      ".rte .area:empty:before{content:attr(data-ph);opacity:.5}.rte .area a{color:var(--rte-link,#ffd54a);text-decoration:underline}" +
      ".rte .pal{position:fixed;z-index:1100;background:var(--rte-bar,#232838);border:1px solid var(--rte-line,#3a4157);border-radius:10px;padding:10px;display:flex;flex-wrap:wrap;gap:8px;max-width:320px;box-shadow:0 6px 20px rgba(0,0,0,.4)}" +
      ".rte .pal .sw{width:36px;height:36px;min-width:0;min-height:0;padding:0;border-radius:50%;border:2px solid rgba(128,128,128,.6);cursor:pointer}" +
      ".rte .pal .row2{display:flex;gap:8px;align-items:center;flex-wrap:wrap;width:100%;font-size:13px;color:var(--rte-tx,#e8eaf2)}" +
      ".rte .ttl{display:none;align-self:center;font-weight:800;margin-right:6px;max-width:40vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".rte.full{position:fixed;left:0;top:0;right:0;bottom:0;height:100vh;height:100dvh;z-index:1000;margin:0;border-radius:0;border:0;display:flex;flex-direction:column}" +
      ".rte.full .ttl{display:block}" +
      ".rte.full .tbar{position:static;border-radius:0;flex:none;flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch}" +
      ".rte.full .tbar button{flex:none;white-space:nowrap}" +
      ".rte.full .area{flex:1;min-height:0;overflow-y:auto;border-radius:0;font-size:17px;padding:16px 18px 40vh}" +
      "@media (pointer:coarse){.rte .tbar button{min-width:44px;min-height:44px}.rte .pal .sw{width:42px;height:42px}}" +
      "@media (max-width:640px){.rte .area{min-height:300px}.rte .tbar{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding:6px 8px}.rte .tbar button{flex:none;white-space:nowrap}}";
    s.textContent += ".rbquiz{margin:18px 0;padding:16px;border:2px solid var(--accent,#6f95ff);border-radius:12px;background:var(--panel,rgba(0,0,0,.2))}" +
      ".rbquiz h3{margin:0 0 6px;font-size:20px}.rbquiz .qlead{opacity:.85;margin-bottom:10px}" +
      ".rbquiz .qi{padding:10px 12px;margin:8px 0;border-radius:10px;border:1px solid var(--line,#3a4157)}.rbquiz .qi.ng{border:2px solid #ff3b52;background:rgba(255,59,82,.1)}" +
      ".rbquiz .qq{font-weight:800;margin-bottom:6px}.rbquiz .qo{display:flex;gap:8px;align-items:center;padding:4px 0;cursor:pointer}" +
      ".rbquiz .qin{font:inherit;font-size:18px;padding:6px 10px;width:10em;border-radius:8px}" +
      ".rbquiz .qtime{display:flex;align-items:center;gap:6px}.rbquiz .qhm{width:3.2em;text-align:center}.rbquiz .qcolon{font-size:22px;font-weight:900}.rbquiz .qunit{opacity:.7;font-size:14px}" +
      ".rbquiz .qans{font-weight:800;color:#3ad38a}" +
      ".rbquiz .go{margin-top:8px;font-size:17px;padding:10px 26px}.rbquiz .qres{margin-top:8px;font-weight:800}.rbquiz .qres.ng{color:#ff6b7d}.rbquiz .qres.ok{color:#3ad38a}";
    document.head.appendChild(s);
  }
  function editor(value, onChange, opts) {
    css(); var o = opts || {};
    var wrap = el("div", "rte"), bar = el("div", "tbar"), area = el("div", "area");
    area.contentEditable = "true"; area.spellcheck = false; area.setAttribute("data-ph", o.placeholder || "本文");
    area.appendChild(render(value, { edit: true }));
    if (String(value || "") === "") area.textContent = "";
    var saved = null, pal = null, btns = {}, full = false;
    function place() { bar.style.top = ((o.stickyTop ? o.stickyTop() : 0) || 0) + "px"; }                // 上に固定の見出しがあれば、その下に（長い文章をスクロールしても、ボタンが見える）
    place(); window.addEventListener("resize", place); window.addEventListener("orientationchange", place);
    function keep() { var s = window.getSelection(); if (s.rangeCount && area.contains(s.getRangeAt(0).commonAncestorContainer)) saved = s.getRangeAt(0).cloneRange(); }
    function back() { area.focus(); if (saved) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(saved); } }
    function changed() { onChange(serialize(area)); refresh(); }
    function cmd(c, v) { back(); try { document.execCommand("styleWithCSS", false, false); } catch (e) { /* そのまま */ } document.execCommand(c, false, v == null ? null : v); keep(); changed(); }
    function bt(key, label, title, fn, style) {
      var b = el("button", "", label); b.type = "button"; b.title = title; if (style) b.style.cssText = style;
      b.addEventListener("mousedown", function (e) { e.preventDefault(); keep(); });
      b.addEventListener("click", function (e) { e.preventDefault(); fn(b); });
      bar.appendChild(b); if (key) btns[key] = b; return b;
    }
    function sep() { bar.appendChild(el("span", "sep")); }
    if (o.title) { var ttl = el("span", "ttl", "✏ " + o.title); bar.appendChild(ttl); }
    function setFull(on) {                                                            // 画面いっぱいに広げる（スマホで書きやすい）。広げている間は、ページの動きを止める
      full = on; wrap.classList.toggle("full", on); btns.full.textContent = on ? "✕ 閉じる" : "⤢ 広げる";
      try { document.documentElement.style.overflow = on ? "hidden" : ""; } catch (e) { /* そのまま */ }
      if (on) { bar.scrollLeft = 0; area.focus(); } else { try { wrap.scrollIntoView({ block: "nearest" }); } catch (e) { /* そのまま */ } }
    }
    var fb0 = bt("full", "⤢ 広げる", "画面いっぱいに広げて書く（もう一度押すと、もどる）", function () { setFull(!full); }, "font-weight:800");
    function block(tag) { back(); var cur = String(document.queryCommandValue("formatBlock") || "").toLowerCase(); cmd("formatBlock", cur === tag ? "<div>" : "<" + tag + ">"); }
    bt("h3", "大", "大きい見出し（もう一度押すと、ふつうの文字）", function () { block("h3"); }, "font-weight:800;font-size:15px");
    bt("h4", "中", "中くらいの見出し", function () { block("h4"); }, "font-weight:800");
    bt("h5", "小", "小さい見出し", function () { block("h5"); }, "font-weight:800;font-size:12px");
    sep();
    bt("bold", "B", "太字（押してから打つと太字。もう一度押すと終わり。選んでから押すと、その文字が太字に）", function () { cmd("bold"); }, "font-weight:900");
    bt("italic", "I", "斜体", function () { cmd("italic"); }, "font-style:italic;font-family:serif");
    bt("underline", "U", "下線", function () { cmd("underline"); }, "text-decoration:underline");
    bt("strikeThrough", "S", "取り消し線", function () { cmd("strikeThrough"); }, "text-decoration:line-through");
    sep();
    function colorAncestor(node) { while (node && node !== area) { if (node.nodeType === 1 && ((node.tagName === "FONT" && node.getAttribute("color")) || (node.style && node.style.color))) return node; node = node.parentNode; } return null; }
    function closePal() { if (pal) { pal.remove(); pal = null; } }
    function noColor() {                                                              // 色をやめる：選んでいれば、その部分の色を外す。選んでいなければ、ここから先は、色なし
      back(); var s = window.getSelection(); if (!s.rangeCount) return;
      var r = s.getRangeAt(0);
      if (r.collapsed) {
        var fa = colorAncestor(r.startContainer); if (!fa) return;
        var z = document.createTextNode("​"); fa.parentNode.insertBefore(z, fa.nextSibling);
        var nr = document.createRange(); nr.setStart(z, 1); nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
      } else {
        var list = [].slice.call(area.querySelectorAll("font[color],span")).filter(function (f) { return r.intersectsNode(f) && (f.tagName === "FONT" || (f.style && f.style.color)); });
        list.forEach(function (f) { if (f.tagName === "SPAN") { f.style.color = ""; return; } while (f.firstChild) f.parentNode.insertBefore(f.firstChild, f); f.remove(); });
      }
      keep(); changed();
    }
    var cb = bt("color", "A", "文字の色（押してから打つと、その色。選んでから押すと、その文字がその色に）", function () {
      if (pal) { closePal(); return; }
      pal = el("div", "pal"); var br = bar.getBoundingClientRect(), cr = cb.getBoundingClientRect();           // 画面に固定（ツールバーが横にスクロールしても、切れない）
      pal.style.top = Math.round(br.bottom + 2) + "px"; pal.style.left = Math.max(8, Math.min(Math.round(cr.left - 40), innerWidth - 336)) + "px";
      COLORS.forEach(function (c) {
        var sw = el("button", "sw"); sw.type = "button"; sw.title = c[0]; sw.style.background = c[1];
        sw.addEventListener("mousedown", function (e) { e.preventDefault(); });
        sw.addEventListener("click", function () { closePal(); cmd("foreColor", c[1]); });
        pal.appendChild(sw);
      });
      var r2 = el("div", "row2"), ci = el("input"); ci.type = "color"; ci.value = "#ff5a5a";
      ci.addEventListener("change", function () { closePal(); cmd("foreColor", ci.value); });
      r2.appendChild(el("span", "", "ほかの色：")); r2.appendChild(ci);
      var nc = el("button", "", "色をやめる"); nc.type = "button"; nc.addEventListener("mousedown", function (e) { e.preventDefault(); });
      nc.addEventListener("click", function () { closePal(); noColor(); });
      r2.appendChild(nc); pal.appendChild(r2); wrap.appendChild(pal);
    }, "font-weight:900");
    bt("link", "🔗", "リンク（文字を選んでから押すと、その文字がリンクに）", function () {
      back(); var s = window.getSelection(), has = s.rangeCount && !s.getRangeAt(0).collapsed;
      var url = prompt("リンク先のURL（https://…）", "https://"); if (!url) return; url = url.trim();
      if (!/^https?:\/\/\S+$/.test(url)) { alert("https:// で始まるURLを入れてください。"); return; }
      if (has) { cmd("createLink", url); return; }
      var t = prompt("リンクにする文字", url); if (!t) return;
      back(); var r = s.getRangeAt(0), a = el("a", "", t); a.href = url; r.insertNode(a);
      var nr = document.createRange(); nr.setStartAfter(a); nr.collapse(true); s.removeAllRanges(); s.addRange(nr); keep(); changed();
    });
    bt("", "・", "箇条書き（行の頭に「・」）", function () { cmd("insertText", "・ "); });
    bt("", "⌫ 装飾をはずす", "選んだところの装飾を、全部はずす", function () { cmd("removeFormat"); cmd("unlink"); });
    function refresh() {
      var s = window.getSelection(); if (!s.rangeCount || !area.contains(s.anchorNode)) return;
      ["bold", "italic", "underline", "strikeThrough"].forEach(function (c) { var on = false; try { on = document.queryCommandState(c); } catch (e) { on = false; } btns[c].classList.toggle("on", !!on); });
      var fb = String(document.queryCommandValue("formatBlock") || "").toLowerCase();
      ["h3", "h4", "h5"].forEach(function (h) { btns[h].classList.toggle("on", fb === h); });
      var ca = colorAncestor(s.anchorNode), cc = ca ? hexOf(ca.getAttribute("color") || ca.style.color) : null; btns.color.style.borderBottom = cc ? "4px solid " + cc : "";
      var a = s.anchorNode; while (a && a !== area && a.nodeName !== "A") a = a.parentNode; btns.link.classList.toggle("on", !!(a && a !== area));
    }
    area.addEventListener("input", changed);
    area.addEventListener("keyup", function () { keep(); refresh(); });
    area.addEventListener("mouseup", function () { keep(); refresh(); });
    area.addEventListener("focus", refresh);
    area.addEventListener("paste", function (e) {                                       // 貼りつけは、文字だけ（よそのページの見た目は、持ちこまない）
      e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData("text/plain") || ""; document.execCommand("insertText", false, t);
    });
    area.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a")) e.preventDefault(); });
    document.addEventListener("selectionchange", function () { if (document.activeElement === area) refresh(); });
    document.addEventListener("mousedown", function (e) { if (pal && !pal.contains(e.target) && e.target !== cb) closePal(); });
    document.addEventListener("keydown", function (e) { if (full && e.key === "Escape") setFull(false); });
    wrap.appendChild(bar); wrap.appendChild(area);
    wrap.setColors = function (th) {                                                    // 編集欄も、ページと同じ色で（無ければ、いつもの色）
      var t = theme(th) || theme({ bg: "#12141b", accent: "#6f95ff" });
      area.style.background = t.vars["--bg"]; area.style.color = t.vars["--text"]; wrap.style.setProperty("--rte-bg", t.vars["--bg"]);
      wrap.style.setProperty("--rte-bar", t.vars["--panel2"]); wrap.style.setProperty("--rte-line", t.vars["--line"]); wrap.style.setProperty("--rte-tx", t.vars["--text"]);
      wrap.style.setProperty("--rte-ac", t.vars["--accent"]); wrap.style.setProperty("--rte-on", t.vars["--on-accent"]);
      [].slice.call(bar.querySelectorAll("button")).forEach(function (b) { b.style.background = t.vars["--panel"]; b.style.color = t.vars["--text"]; b.style.border = "1px solid " + t.vars["--line"]; });
      wrap.style.setProperty("--rte-link", t.vars["--link"]);
    };
    wrap.setColors(o.theme);
    return wrap;
  }


  // ── 📊 集計の見せ方（大会ルールのページ・メンバー募集のページで共通）。「自チーム」「自選手」「試合ごと」「大会全体」のタブ。
  //    pub＝公開の集計（大会全体の数字とTop3だけ）／mine＝自分のチームの集計（本人の鍵で開いたものだけ。無ければ、大会全体のほかのタブには説明だけ）──
  var FACE_POS = null;                                                                  // 顔の位置のデータ（配信の画面・大会ルールと同じ）
  function facePos() {
    function get(u) { return fetch(u, { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    if (!FACE_POS) FACE_POS = Promise.all([get("face_positions.json"), get("assets/face_positions.json")]).then(function (r) { return (r[0] && r[0].faces) || (r[1] && r[1].faces) || {}; });
    return FACE_POS;
  }
  function faceIcon(name, img, size) {                                                  // キャラの丸い顔アイコン（画像が無ければ、名前の1文字目）
    var px = size || 52;
    var f = document.createElement("div"); f.style.cssText = "position:relative;flex:none;width:" + px + "px;height:" + px + "px;border-radius:50%;overflow:hidden;border:2px solid var(--line);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:" + Math.round(px * 0.4) + "px";
    function letter() { f.textContent = String(name || "?").slice(0, 1); }
    if (!img) { letter(); return f; }
    var im = new Image(); im.alt = ""; im.draggable = false;                              // 名前は、となりに文字で出す
    im.style.cssText = "position:absolute;height:100%;left:50%;top:0;transform:translateX(-50%)";
    im.onload = function () {
      facePos().then(function (F) {
        var d = F[img]; if (!d || !(d.r > 0) || !im.naturalHeight) return;
        var hf = 0.9 / (2 * d.r), wf = hf * im.naturalWidth / im.naturalHeight;
        im.style.cssText = "position:absolute;max-width:none;height:" + (hf * 100) + "%;width:" + (wf * 100) + "%;left:" + ((0.5 - d.cx * wf) * 100) + "%;top:" + ((0.5 - d.cy * hf) * 100) + "%";
      });
    };
    im.onerror = function () { im.remove(); letter(); };
    im.src = String(img).split("/").map(encodeURIComponent).join("/"); f.appendChild(im); return f;
  }
  var STATS_TAB = "", STATS_OPEN = {};                                                   // 描き直しても、選んだタブ・開いた欄はそのまま
  function statsView(pub, mine) {
    function e(tag, text, st) { var x = document.createElement(tag); if (text != null) x.textContent = text; if (st) x.style.cssText = st; return x; }
    function A(x) { return Array.isArray(x) ? x : []; }
    function N(a) { a = A(a); return (a[0] || 0) + (a[1] || 0) + (a[2] || 0); }
    function pct(n, g) { return g ? Math.round(n / g * 100) + "%" : "—"; }
    function wr(a) { a = A(a); return pct((a[0] || 0) + (a[1] || 0), N(a)); }                  // 勝率（引き分けは勝ちに含む）
    function rec(a) { a = A(a); return (a[0] || 0) + "勝" + (a[1] || 0) + "分" + (a[2] || 0) + "敗"; }
    function wdl(r) { return [r.w || 0, r.d || 0, r.l || 0]; }
    function avg(h) { var g = 0, s = 0; A(h).forEach(function (c, i) { g += c; s += c * i; }); return g ? (s / g).toFixed(2) : "—"; }
    var SIDE = { survivor: "サバイバー", hunter: "ハンター" }, RES = { win: "勝ち", loss: "負け", draw: "引き分け" }, KIND = { survivor: "サバイバー", hunter: "ハンター", map: "マップ" };
    var card = "background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:0 0 12px";
    var NONE = "color:var(--sub);font-size:13px", p = pub || {};
    function sec(to, title, note) { var b = e("div", null, card); b.appendChild(e("div", title, "font-weight:800;margin:0 0 6px")); if (note) b.appendChild(e("div", note, "font-size:12px;color:var(--sub);margin:0 0 6px")); to.appendChild(b); return b; }
    var FACES_OF = {}; A(p.faces).forEach(function (x) { FACES_OF[x.name] = x.img; });
    function chip(name) {                                                                // 顔＋名前（顔の無いもの（マップなど）は、名前だけ）
      var c = e("span", null, "display:inline-flex;align-items:center;gap:5px;white-space:nowrap;vertical-align:middle");
      if (FACES_OF[name]) c.appendChild(faceIcon(name, FACES_OF[name], 30));
      c.appendChild(e("span", String(name))); return c;
    }
    function lineup(box, label, names) {                                                 // PICK・BANの並び：順番どおりに、必ず1行（顔の下に名前。数が多いときは、小さくなる）
      box.appendChild(e("div", label, "font-size:12px;color:var(--sub);margin:10px 0 4px"));
      if (!A(names).length) { box.appendChild(e("div", "—", "font-size:13px")); return; }
      var row = e("div", null, "display:flex;flex-wrap:nowrap;gap:4px;align-items:flex-start");
      A(names).forEach(function (n) {
        var c = e("div", null, "flex:1 1 0;min-width:0;max-width:72px;display:flex;flex-direction:column;align-items:center;gap:3px");
        var f = faceIcon(n, FACES_OF[n], 48); f.style.width = "100%"; f.style.maxWidth = "48px"; f.style.height = "auto"; f.style.aspectRatio = "1";
        c.appendChild(f); c.appendChild(e("div", n, "font-size:11px;line-height:1.3;text-align:center;overflow-wrap:anywhere")); row.appendChild(c);
      });
      box.appendChild(row);
    }
    function table(box, heads, rows) {
      if (!rows.length) { box.appendChild(e("div", "まだ、ありません。", NONE)); return; }
      var w = e("div", null, "overflow-x:auto"), t = e("table", null, "width:100%;border-collapse:collapse;font-size:13px"), h = e("tr");     // 列が多い表は、横にずらして見る
      heads.forEach(function (x, i) { h.appendChild(e("th", x, "text-align:" + (i ? "right" : "left") + ";padding:4px 6px;color:var(--sub);font-weight:600;border-bottom:1px solid var(--line);white-space:nowrap")); }); t.appendChild(h);
      rows.forEach(function (r) { var tr = e("tr"); r.forEach(function (c, i) { var td = e("td", c && c.nodeType ? null : c, "text-align:" + (i ? "right" : "left") + ";padding:5px 6px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums" + (i ? ";white-space:nowrap" : "")); if (c && c.nodeType) td.appendChild(c); tr.appendChild(td); }); t.appendChild(tr); });
      w.appendChild(t); box.appendChild(w);
    }
    function fold(to, key, title) {                                                       // 押すと開く欄
      var d = e("details", null, card); d.open = !!STATS_OPEN[key]; d.appendChild(e("summary", title, "cursor:pointer;font-weight:800"));
      d.addEventListener("toggle", function () { STATS_OPEN[key] = d.open; }); to.appendChild(d); return d;
    }
    function sub(box, title) { box.appendChild(e("div", title, "font-weight:700;font-size:13px;margin:12px 0 4px")); return box; }
    function hangTable(box, hs, hh) {                                                     // 吊り人数の内訳：サバイバー側のとき（吊られた）／ハンター側のとき（吊った）
      var gs = A(hs).reduce(function (a, b) { return a + b; }, 0), gh = A(hh).reduce(function (a, b) { return a + b; }, 0);
      table(box, ["吊り人数", "サバイバー側のとき", "ハンター側のとき"], [0, 1, 2, 3, 4].map(function (i) { return [i + "吊", (A(hs)[i] || 0) + "（" + pct(A(hs)[i] || 0, gs) + "）", (A(hh)[i] || 0) + "（" + pct(A(hh)[i] || 0, gh) + "）"]; }).concat([["平均", avg(hs), avg(hh)]]));
    }
    function wdlTable(box, head, rows, label, hangHead) {
      table(box, [head, "勝率", "戦績"].concat(hangHead ? [hangHead] : []), A(rows).map(function (r) { return [label ? label(r.name) : String(r.name), wr(r.wdl), rec(r.wdl)].concat(hangHead ? [Number(r.avg).toFixed(2)] : []); }));
    }
    function gameTable(box, games) {
      table(box, ["試合", "相手", "マップ", "結果"], games.map(function (g) { return [(g.round ? g.round + "回戦 " : "") + g.slot + "・" + SIDE[g.side], g.opp, g.map || "—", RES[g.res] + "（" + g.hangs + "吊）"]; }));
    }

    function drawMine(to) {
      if (!mine) { sec(to, "自チーム").appendChild(e("div", NOT_MINE, NONE)); return; }
      var m = mine, all = wdl(m.all || {}), games = A(m.games);
      var b0 = sec(to, "🔒 " + m.team, "このチームの選手・マネージャーだけが見られます。1戦＝前半戦または後半戦。勝率は、引き分けも勝ちに含みます。");
      b0.appendChild(e("div", N(all) ? "勝率 " + wr(all) + "（" + rec(all) + "）" : "まだ、結果の入った試合がありません。", "font-size:20px;font-weight:800"));
      table(b0, ["陣営", "勝率", "戦績"], [["サバイバー側", wr(m.survivor), rec(m.survivor)], ["ハンター側", wr(m.hunter), rec(m.hunter)]]);
      hangTable(sub(b0, "吊り人数"), m.hang_s, m.hang_h);
      wdlTable(sec(to, "チーム：マップ別"), "マップ", m.maps, null, "平均吊り");
      wdlTable(sec(to, "チーム：相手別"), "相手", m.opps, null, "平均吊り");
      wdlTable(sec(to, "チーム：回戦別"), "回戦", m.rounds, function (n) { return n ? n + "回戦" : "その他"; }, "平均吊り");
      wdlTable(sec(to, "チーム：使ったハンター"), "キャラ", m.hunters, chip, "平均吊り");
      wdlTable(sec(to, "チーム：PICKしたサバイバー"), "キャラ", m.picks, chip, "平均吊られ");
      var bb = sec(to, "チーム：BAN");
      [["bans_us", "自分たちがBANしたもの"], ["bans_them", "相手にBANされたもの"]].forEach(function (k) { table(sub(bb, k[1]), ["名前", "種類", "回数"], A(m[k[0]]).map(function (r) { return [chip(r.name), KIND[r.kind] || r.kind, String(r.n)]; })); });
    }

    function drawGames(to) {                                                             // 自チームの試合ごと
      if (!mine) { sec(to, "試合ごと").appendChild(e("div", NOT_MINE, NONE)); return; }
      var games = A(mine.games);
      to.appendChild(e("div", "🔒 " + mine.team + " の試合（押すと開きます）", "font-weight:800;margin:4px 0 8px"));
      if (!games.length) to.appendChild(e("div", "まだ、ありません。", NONE));
      games.forEach(function (g, i) {
        var d = fold(to, "g" + i, (g.round ? g.round + "回戦 " : "") + g.slot + "　vs " + g.opp + "　" + RES[g.res] + "（" + g.hangs + "吊）");
        table(d, ["項目", "内容"], [["陣営", SIDE[g.side]], ["マップ", g.map || "—"], ["出場", A(g.players).join("、") || "—"]]);
        [].slice.call(d.querySelectorAll("td:last-child")).forEach(function (td) { td.style.whiteSpace = "normal"; });
        if (g.side === "hunter") { lineup(d, "使ったハンター", g.hunter ? [g.hunter] : []); lineup(d, "相手のサバイバー", g.opp_picks); }
        else { lineup(d, "PICKしたサバイバー", g.picks); lineup(d, "相手のハンター", g.opp_hunter ? [g.opp_hunter] : []); }
        lineup(d, "自分たちのBAN（順番どおり）", g.bans_us);
        lineup(d, "相手のBAN（順番どおり）", g.bans_them);
      });
    }

    var NOT_MINE = "自分のチームの集計は、この大会の選手・マネージャーだけが見られます。Discordの「大会結果・集計」ボタンから開いてください。";
    function drawPlayers(to) {                                                           // 自チームの選手ごと（自分がいちばん上で、最初から開く）
      if (!mine) { sec(to, "自選手").appendChild(e("div", NOT_MINE, NONE)); return; }
      var games = A(mine.games), list = A(mine.members).slice().sort(function (a, b) { return (b.me ? 1 : 0) - (a.me ? 1 : 0); });
      to.appendChild(e("div", "🔒 " + mine.team + " の選手（名前を押すと開きます）", "font-weight:800;margin:4px 0 8px"));
      if (!list.length) to.appendChild(e("div", "まだ、ありません。", NONE));
      list.forEach(function (r) {
        var key = "p:" + r.name;
        if (r.me && !(key in STATS_OPEN)) STATS_OPEN[key] = true;
        var a = wdl(r), d = fold(to, key, r.name + (r.me ? "（あなた）" : "") + "　" + (N(a) ? "勝率 " + wr(a) + "（" + rec(a) + "）" : "まだ出場なし"));
        if (!N(a)) return;
        table(sub(d, "陣営別"), ["陣営", "勝率", "戦績", "平均吊り"], [["サバイバー", wr(r.s), rec(r.s), avg(r.hang_s)], ["ハンター", wr(r.h), rec(r.h), avg(r.hang_h)]]);
        hangTable(sub(d, "吊り人数"), r.hang_s, r.hang_h);
        wdlTable(sub(d, "マップ別"), "マップ", r.maps, null, "平均吊り");
        if (A(r.chars).length) wdlTable(sub(d, "使ったハンター"), "キャラ", r.chars, chip, "平均吊り");
        gameTable(sub(d, "出場した試合"), A(r.games).map(function (n) { return games[n]; }).filter(Boolean));
      });
      to.appendChild(e("div", "サバイバーのキャラは、だれが使ったかを記録していないため、「自チーム」にチームの分だけを出しています。", "font-size:12px;color:var(--sub);margin:0 0 12px"));
    }

    function drawAll(to) {
      var n = p.min_games || 2;
      table(sec(to, "🏅 チームの勝率 Top3", n + "戦以上のチームが対象です（4位以下の勝率は出しません。前半戦・後半戦をひとつと数え、引き分けは勝ちに含みます）。"), ["チーム", "勝率", "戦績"], A(p.top_teams).map(function (r) { return [r.name, wr(wdl(r)), rec(wdl(r))]; }));
      table(sec(to, "🏅 選手の勝率 Top3", n + "戦以上の選手が対象です（4位以下の勝率は出しません）。"), ["選手", "勝率", "戦績"], A(p.top_players).map(function (r) { return [r.name + (r.team ? "（" + r.team + "）" : ""), wr(wdl(r)), rec(wdl(r))]; }));
      var sd = A(p.side), g = N(sd), ob = sec(to, "大会全体", "結果が入った半戦（前半戦・後半戦）：" + (p.with_result || 0));
      if (!g) { ob.appendChild(e("div", "まだ、結果の入った試合がありません。", NONE)); return; }
      table(ob, ["結果", "数", "割合"], [["サバイバー側の勝ち", String(sd[0]), pct(sd[0], g)], ["ハンター側の勝ち", String(sd[1]), pct(sd[1], g)], ["引き分け", String(sd[2]), pct(sd[2], g)]]);
      table(sub(ob, "吊り人数"), ["吊り人数", "数", "割合"], A(p.hangs).map(function (c, i) { return [i + "吊（" + (4 - i) + "逃げ）", String(c), pct(c, g)]; }).concat([["平均", avg(p.hangs), ""]]));
      function sideRows(list, label) { return A(list).map(function (r) { return [label(r), String(r.games), pct(r.survivor, r.games), pct(r.hunter, r.games), pct(r.draw, r.games), avg(r.hangs)]; }); }
      var HEAD = ["試合数", "サバ勝率", "ハンター勝率", "引分", "平均吊り"];
      var mb = sec(to, "マップ別の勝率", "サバ勝率・ハンター勝率は、勝った半戦の割合です（引き分けは、別の列）。");
      table(mb, ["マップ"].concat(HEAD), sideRows(A(p.maps).filter(function (r) { return r.games; }), function (r) { return r.name; }));
      table(sub(mb, "マップのPICKとBAN"), ["マップ", "PICK", "BAN"], A(p.maps).map(function (r) { return [r.name, String(r.picks), String(r.bans)]; }));
      table(sub(mb, "マップ別の吊り人数"), ["マップ", "0吊", "1吊", "2吊", "3吊", "4吊"], A(p.maps).filter(function (r) { return r.games; }).map(function (r) { return [r.name].concat([0, 1, 2, 3, 4].map(function (i) { return String(A(r.hangs)[i] || 0); })); }));
      table(sec(to, "回戦ごと"), ["回戦"].concat(HEAD), sideRows(p.rounds, function (r) { return r.round ? r.round + "回戦" : "その他"; }));
      [["hunters", "ハンター"], ["survivors", "サバイバー"]].forEach(function (k) {
        var box = sec(to, k[1] + "のキャラ（PICKが多い順）", "勝率は、そのキャラをPICKしたチームの成績です。");
        var grid = e("div", null, "display:flex;flex-direction:column;gap:8px");
        if (!A(p[k[0]]).length) box.appendChild(e("div", "まだ、ありません。", NONE));
        A(p[k[0]]).forEach(function (r) {
          var a = wdl(r), g = N(a), c = e("div", null, "display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:8px;min-width:0");
          c.appendChild(faceIcon(r.name, r.img));
          var t = e("div", null, "flex:1;min-width:0;font-variant-numeric:tabular-nums"); c.appendChild(t);
          t.appendChild(e("div", r.name, "font-weight:800;font-size:14px;overflow-wrap:anywhere"));
          t.appendChild(e("div", "勝率 " + wr(a) + "（" + rec(a) + "）", "font-size:12px"));
          var bar = e("div", null, "height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:4px 0"); bar.appendChild(e("div", null, "height:100%;background:var(--accent);width:" + (g ? (a[0] + a[1]) / g * 100 : 0) + "%")); t.appendChild(bar);
          t.appendChild(e("div", "PICK " + r.picks + "・BAN " + r.bans + (k[0] === "hunters" && g ? "・平均" + avg(r.hangs) + "吊" : ""), "font-size:12px;color:var(--sub)"));
          grid.appendChild(c);
        });
        box.appendChild(grid);
      });
    }

    var root = e("div"), bar = e("div", null, "display:flex;gap:5px;margin:0 0 12px"), body = e("div"), buttons = {};
    function show(k) {
      body.textContent = "";
      Object.keys(buttons).forEach(function (x) { var on = x === k; buttons[x].style.cssText = "flex:1;font:inherit;font-weight:800;font-size:13px;white-space:nowrap;min-width:0;padding:8px 2px;border-radius:999px;cursor:pointer;border:2px solid " + (on ? "var(--accent)" : "var(--line)") + ";background:" + (on ? "var(--panel)" : "transparent") + ";color:inherit;opacity:" + (on ? "1" : ".65"); buttons[x].setAttribute("aria-pressed", on ? "true" : "false"); });
      ({ mine: drawMine, players: drawPlayers, games: drawGames, all: drawAll })[k](body);
    }
    [["mine", "自チーム"], ["players", "自選手"], ["games", "試合ごと"], ["all", "大会全体"]].forEach(function (x) { var b = e("button", x[1]); b.type = "button"; b.addEventListener("click", function () { STATS_TAB = x[0]; show(x[0]); }); buttons[x[0]] = b; bar.appendChild(b); });
    root.appendChild(bar); root.appendChild(body);
    show(STATS_TAB || (mine ? "mine" : "all"));
    return root;
  }

  window.RBF = { statsView: statsView, render: render, serialize: serialize, editor: editor, theme: theme, applyTheme: applyTheme, COLORS: COLORS, isRead: isRead, setRead: setRead, progress: progress,
                  markChanges: markChanges, changeFor: changeFor, seenId: seenId, setSeen: setSeen, kindChanges: kindChanges, attention: attention,
                  quizList: quizList, quizDone: quizDone, quizBox: function (pub, doc, onPass) { css(); return quizBox(pub, doc, onPass); }, quizReview: function (doc) { css(); return quizReview(doc); }, markAll: markAll, normAns: normAns };
})();
