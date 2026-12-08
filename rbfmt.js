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
  // ───── 表彰台（1位にスポットライト）と、MVP ─────
  var LOGOS = {};                                                                        // 置き場所の12文字 -> 画像を読み込む約束
  function podiumCss() {
    if (document.getElementById("rbf-podium-css")) return;
    var st = document.createElement("style"); st.id = "rbf-podium-css";
    st.textContent = [
      ".pd{--pd-gold:#ffe3a1;position:relative;margin:0 0 12px;padding:18px 0 14px;color:var(--text);text-align:center}",   // 枠・背景は付けない（後ろが透ける）
      ":root[data-theme=light] .pd{--pd-gold:#8a6200}",
      ".pd-h{position:relative;z-index:2;font-weight:900;letter-spacing:.2em;font-size:13px;color:var(--pd-gold);margin:0 0 10px}",
      ".pd-light{position:absolute;left:50%;top:-30px;width:300px;height:340px;margin-left:-150px;pointer-events:none;background:linear-gradient(180deg,rgba(255,244,200,.55),rgba(255,226,140,.14) 70%,rgba(255,226,140,0));clip-path:polygon(43% 0,57% 0,100% 100%,0 100%);filter:blur(6px);animation:pdglow 3.2s ease-in-out infinite}",
      ".pd-first{position:relative;z-index:1;max-width:340px;margin:0 auto}",
      ".pd-row{position:relative;z-index:1;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px;align-items:end;margin-top:12px}",
      ".pd-team{min-width:0;display:flex;flex-direction:column;align-items:center}",
      ".pd-logo{width:62px;height:62px;border-radius:50%;object-fit:contain;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px;flex:none}",
      ".pd-logo.pd-img{border-radius:0;background:none}",                                       // ロゴの画像は、切り抜かない・縁取りもしない
      ".pd-logo img{width:100%;height:100%;object-fit:contain}",
      ".pd-first .pd-logo{width:112px;height:112px;font-size:44px}",
      ".pd-name{font-weight:900;font-size:13px;line-height:1.35;margin:6px 0 2px;overflow-wrap:anywhere}",
      ".pd-first .pd-name{font-size:21px;color:var(--pd-gold);text-shadow:0 0 18px rgba(255,210,74,.5)}",
      ".pd-mem{font-size:11px;line-height:1.55;color:var(--sub);overflow-wrap:anywhere;margin:0 0 6px}",
      ".pd-first .pd-mem{font-size:13px;color:var(--text)}",
      ".pd-mem span{display:inline-block;margin:0 4px}",
      ".pd-step{align-self:stretch;margin-top:auto;border-radius:8px 8px 0 0;font-weight:900;display:flex;align-items:center;justify-content:center;color:var(--text);border-top:2px solid}",
      ".pd-r1 .pd-step{height:58px;font-size:24px;border-color:rgba(255,214,90,.95);background:linear-gradient(180deg,rgba(255,210,74,.5),rgba(255,210,74,.04))}",
      ".pd-r2 .pd-step{height:44px;font-size:18px;border-color:rgba(190,200,225,.9);background:linear-gradient(180deg,rgba(180,192,222,.42),rgba(180,192,222,.03))}",
      ".pd-r3 .pd-step{height:30px;font-size:15px;border-color:rgba(232,158,102,.9);background:linear-gradient(180deg,rgba(232,148,86,.42),rgba(232,148,86,.03))}",
      ".pd-mvp{position:relative;z-index:1;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px}",
      ".pd-card{flex:1 1 220px;max-width:360px;min-width:0;display:flex;gap:10px;align-items:center;text-align:left;border-radius:12px;padding:10px 12px;background:rgba(255,210,74,.1)}",
      ".pd-card b{display:block;font-size:11px;letter-spacing:.25em;color:var(--pd-gold)}",
      "@keyframes pdglow{0%,100%{opacity:.75}50%{opacity:1}}",
      "@media (prefers-reduced-motion:reduce){.pd-light{animation:none}}"].join("\n");
    document.head.appendChild(st);
  }
  function podium(data) {
    podiumCss();
    function d(cls, text) { var x = document.createElement("div"); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
    function A(x) { return Array.isArray(x) ? x : []; }
    var key = /^[A-Za-z0-9]{12}$/.test((data || {}).lkey || "") ? data.lkey : "", base = window.TOURNAMENT_DATA_BASE || "";
    if (key && base && !LOGOS[key]) LOGOS[key] = fetch(base + key + ".json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (x) { return (x && x.logos) || {}; }).catch(function () { delete LOGOS[key]; return {}; });
    function logo(t) {                                                                     // ロゴ。無ければ、頭文字
      var c = d("pd-logo", Array.from(String(t.name || "？"))[0]);
      if (/^#[0-9a-fA-F]{6}$/.test(t.color || "")) c.style.background = t.color;
      if (t.logo && LOGOS[key]) LOGOS[key].then(function (m) {
        var src = m[String(t.id)];
        if (typeof src === "string" && src.indexOf("data:image/") === 0) { var im = document.createElement("img"); im.alt = t.name + "のロゴ"; im.src = src; c.textContent = ""; c.className = "pd-logo pd-img"; c.style.background = "none"; c.appendChild(im); }
      });
      return c;
    }
    function team(t, rank) {
      var w = d("pd-team pd-r" + rank); w.appendChild(logo(t)); w.appendChild(d("pd-name", t.name));
      var m = d("pd-mem"); A(t.players).forEach(function (n) { var s = document.createElement("span"); s.textContent = n; m.appendChild(s); }); w.appendChild(m);
      w.appendChild(d("pd-step", rank === 1 ? "👑 優勝" : rank === 2 ? "2位" : "3位")); return w;
    }
    var box = d("pd"), places = A((data || {}).places);
    if (places.length) {
      box.appendChild(d("pd-light")); box.appendChild(d("pd-h", "RESULT ／ 表彰"));
      var first = d("pd-first"), row = d("pd-row");
      places.forEach(function (p) { A(p.teams).forEach(function (t) { (p.rank === 1 ? first : row).appendChild(team(t, p.rank)); }); });
      box.appendChild(first); if (row.firstChild) box.appendChild(row);
    }
    var mvps = A((data || {}).mvps);
    if (mvps.length) {
      var mw = d("pd-mvp");
      mvps.forEach(function (m) {
        var c = d("pd-card"); if (m.team) c.appendChild(logo(m.team));
        var t = d(); t.style.minWidth = "0"; t.style.overflowWrap = "anywhere";
        var h = document.createElement("b"); h.textContent = "🏆 MVP"; t.appendChild(h);
        var n = d("", m.name); n.style.cssText = "font-weight:900;font-size:18px;color:var(--pd-gold)"; t.appendChild(n);
        var sm = d("", m.kind === "team" ? A(m.team && m.team.players).join("・") : (m.team ? m.team.name : "")); sm.style.cssText = "font-size:12px;color:var(--sub)"; t.appendChild(sm);
        if (m.reason) { var rs = d("", m.reason); rs.style.cssText = "font-size:12px;margin-top:4px;white-space:pre-wrap"; t.appendChild(rs); }
        c.appendChild(t); mw.appendChild(c);
      });
      box.appendChild(mw);
    }
    return box;
  }

  var STATS_TAB = "", STATS_OPEN = {}, STATS_SORT = {}, STATS_DRAW = {}, STATS_PICK = {};                                                   // 描き直しても、選んだタブ・開いた欄はそのまま
  function statsView(pub, mine) {
    function e(tag, text, st) { var x = document.createElement(tag); if (text != null) x.textContent = text; if (st) x.style.cssText = st; return x; }
    function A(x) { return Array.isArray(x) ? x : []; }
    function N(a) { a = A(a); return (a[0] || 0) + (a[1] || 0) + (a[2] || 0); }
    function pct(n, g) { return g ? Math.round(n / g * 100) + "%" : "—"; }
    function wr(a, inc) { a = A(a); return pct((a[0] || 0) + (inc === false ? 0 : a[1] || 0), N(a)); }   // 勝率（inc：引き分けを勝ちに含むか。ふつうは含む）
    var CUR = "";                                                                         // いま出しているタブ
    function incOf(key, def) { return STATS_DRAW[key] === undefined ? def !== false : STATS_DRAW[key]; }
    function drawBar(box, key, def) {                                                    // 項目ごとの切り替え：引き分けを、勝ちに含む／含まない
      var on = incOf(key, def), bar = e("div", null, "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:4px 0 6px;font-size:12px;color:var(--sub)");
      bar.appendChild(e("span", "引き分けを勝ちに"));
      [[true, "含む"], [false, "含まない"]].forEach(function (x) {
        var b = e("button", x[1], "font:inherit;font-weight:700;padding:3px 10px;border-radius:999px;cursor:pointer;color:" + (on === x[0] ? "var(--text)" : "var(--sub)") + ";background:" + (on === x[0] ? "var(--panel2, transparent)" : "transparent") + ";border:2px solid " + (on === x[0] ? "var(--accent)" : "var(--line)"));
        b.type = "button"; b.setAttribute("aria-pressed", on === x[0] ? "true" : "false"); b.addEventListener("click", function () { STATS_DRAW[key] = x[0]; show(CUR); }); bar.appendChild(b);
      });
      box.appendChild(bar); return on;
    }
    function rec(a) { a = A(a); return (a[0] || 0) + "勝" + (a[1] || 0) + "分" + (a[2] || 0) + "敗"; }
    function wdl(r) { return [r.w || 0, r.d || 0, r.l || 0]; }
    function avg(h) { var g = 0, s = 0; A(h).forEach(function (c, i) { g += c; s += c * i; }); return g ? (s / g).toFixed(2) : "—"; }
    function byHang(rows, val) { return A(rows).slice().sort(function (a, b) { return val(b) - val(a); }); }   // 平均吊りが高い順（同じなら、元の順）
    function hangAvg(r) { var v = Number(avg(r.hangs)); return isNaN(v) ? -1 : v; }                          // 試合の無いマップは、最後
    function avgOf(r) { return Number(r.avg) || 0; }
    var SIDE = { survivor: "サバイバー", hunter: "ハンター" }, RES = { win: "勝ち", loss: "負け", draw: "引き分け" };
    var card = "background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:0 0 12px";
    var NONE = "color:var(--sub);font-size:13px", p = pub || {};
    function sec(to, title, note) { var b = e("div", null, card); b.appendChild(e("div", title, "font-weight:800;margin:0 0 6px")); if (note) b.appendChild(e("div", note, "font-size:12px;color:var(--sub);margin:0 0 6px")); to.appendChild(b); return b; }
    var FACES_OF = {}; A(p.faces).forEach(function (x) { FACES_OF[x.name] = x.img; });
    function chip(name) {                                                                // 顔＋名前（顔の無いもの（マップなど）は、名前だけ）
      var c = e("span", null, "display:inline-flex;align-items:center;gap:5px;white-space:nowrap;vertical-align:middle");
      if (FACES_OF[name]) c.appendChild(faceIcon(name, FACES_OF[name], 30));
      c.appendChild(e("span", String(name))); return c;
    }
    function lineup(box, label, names, steps, who) {                                                 // PICK・BANの並び：順番どおりに、必ず1行（顔の下に名前。数が多いときは、小さくなる）
      box.appendChild(e("div", label, "font-size:12px;color:var(--sub);margin:10px 0 4px"));
      if (!A(names).length) { box.appendChild(e("div", "—", "font-size:13px")); return; }
      var row = e("div", null, "display:flex;flex-wrap:nowrap;gap:4px;align-items:flex-start");
      A(names).forEach(function (n, i) {
        var c = e("div", null, "flex:1 1 0;min-width:0;max-width:72px;display:flex;flex-direction:column;align-items:center;gap:3px");
        var f = faceIcon(n, FACES_OF[n], 48); f.style.width = "100%"; f.style.maxWidth = "48px"; f.style.height = "auto"; f.style.aspectRatio = "1";
        var fw = e("div", null, "position:relative;width:100%;max-width:48px;margin-top:4px"), no = A(steps)[i]; fw.appendChild(f);
        if (no) fw.appendChild(e("span", String(no), "position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;padding:0 3px;box-sizing:border-box;border-radius:9px;background:var(--text,#fff);color:var(--panel,#000);font-size:11px;font-weight:800;line-height:17px;text-align:center"));   // 何番目の手順か
        c.appendChild(fw); c.appendChild(e("div", n, "font-size:11px;line-height:1.3;text-align:center;overflow-wrap:anywhere"));
        if (A(who)[i]) c.appendChild(e("div", A(who)[i], "font-size:11px;font-weight:700;line-height:1.3;text-align:center;overflow-wrap:anywhere;border-top:1px solid var(--line);width:100%;padding-top:2px"));   // 使った選手
        row.appendChild(c);
      });
      box.appendChild(row);
    }
    function mark(el, st) {                                                               // 並び替えの印：▼大きい順／▲小さい順（薄い▼は、押すと並び替え）
      var m = el.querySelector("[data-mark]"); if (!m) { m = e("span", "", "font-size:9px;margin-left:2px"); m.setAttribute("data-mark", "1"); el.appendChild(m); }
      m.textContent = st && st.dir > 0 ? "▲" : "▼"; m.style.opacity = st ? "1" : "0.35"; m.style.color = st ? "var(--accent)" : "inherit";
    }
    function pressable(el, fn) { el.style.cursor = "pointer"; el.style.userSelect = "none"; el.setAttribute("role", "button"); el.tabIndex = 0; el.addEventListener("click", fn); el.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); fn(); } }); }
    function next(cur, i) { return { i: i, dir: cur && cur.i === i ? -cur.dir : -1 }; }         // はじめは大きい順。同じところをもう一度押すと、逆
    function sortVal(c) {
      var t = c && c.nodeType ? (c.lastChild || c).textContent : String(c), m = t.match(/^(\d+)勝(\d+)分(\d+)敗/);
      if (m) return m[1] * 1e6 + m[2] * 1e3 - m[3];                                        // 戦績：勝ち → 引き分け → 負けの少なさ
      var n = t.match(/^\d+(\.\d+)?/); return n ? Number(n[0]) : t === "—" ? null : t;
    }
    function compare(a, b, dir) {                                                        // 「—」は、いつも最後
      if (a === null || b === null) return (a === null) - (b === null);
      if (typeof a === "number" && typeof b === "number") return (a - b) * dir;
      return String(a).localeCompare(String(b), "ja") * dir;
    }
    function table(box, heads, rows, sort) {                                              // sort：{ key: 覚えておく名前, i: はじめに並んでいる列（大きい順） }
      if (!rows.length) { box.appendChild(e("div", "まだ、ありません。", NONE)); return; }
      var w = e("div", null, "overflow-x:auto"), n = heads.length, t = e("table", null, "width:100%;min-width:" + n * 76 + "px;table-layout:fixed;border-collapse:collapse;font-size:13px"), h = e("tr");     // 列が多い表は、横にずらして見る
      var cg = e("colgroup"), first = n > 4 ? 22 : n < 4 ? 40 : 34;
      var wt = heads.map(function (x) { return x === "戦績" ? 1.4 : x === "勝率" ? 0.8 : 1; }), sum = wt.slice(1).reduce(function (a, b) { return a + b; }, 0);                    // 列の幅は固定：上下に並ぶ表で、列の位置がそろうように
      heads.forEach(function (x, i) { var c = e("col"); c.style.width = (i ? (100 - first) * wt[i] / sum : first) + "%"; cg.appendChild(c); }); t.appendChild(cg);
      var ths = [];
      heads.forEach(function (x, i) { var th = e("th", x, "text-align:" + (i ? "right" : "left") + ";padding:4px 6px;color:var(--sub);font-weight:600;border-bottom:1px solid var(--line)"); ths.push(th); h.appendChild(th); }); t.appendChild(h);
      rows.forEach(function (r) { var tr = e("tr"); r.forEach(function (c, i) { var td = e("td", c && c.nodeType ? null : c, "text-align:" + (i ? "right" : "left") + ";padding:5px 6px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums;overflow-wrap:anywhere"); if (c && c.nodeType) td.appendChild(c); tr.appendChild(td); }); t.appendChild(tr); });
      if (sort) {
        var trs = Array.prototype.slice.call(t.querySelectorAll("tr"), 1), vals = rows.map(function (r) { return r.map(sortVal); });
        var apply = function () {
          var st = STATS_SORT[sort.key] || (sort.i != null ? { i: sort.i, dir: -1 } : null);
          ths.forEach(function (th, i) { mark(th, st && st.i === i ? st : null); });
          if (!STATS_SORT[sort.key]) return;                                                // 押すまでは、元の順
          trs.map(function (tr, n) { return n; }).sort(function (a, b) { return compare(vals[a][st.i], vals[b][st.i], st.dir) || a - b; }).forEach(function (n) { t.appendChild(trs[n]); });
        };
        ths.forEach(function (th, i) { pressable(th, function () { STATS_SORT[sort.key] = next(STATS_SORT[sort.key] || (sort.i != null ? { i: sort.i, dir: -1 } : null), i); apply(); }); });
        apply();
      }
      w.appendChild(t); box.appendChild(w);
    }
    function fold(to, key, title) {                                                       // 押すと開く欄
      var d = e("details", null, card); d.open = !!STATS_OPEN[key]; d.appendChild(e("summary", title, "cursor:pointer;font-weight:800"));
      d.addEventListener("toggle", function () { STATS_OPEN[key] = d.open; }); to.appendChild(d); return d;
    }
    function foldSec(to, key, title, note) {                                              // 長い欄は、たたんでおく（押すと開く）
      var d = fold(to, key, title); d.appendChild(e("div", note || "", "font-size:12px;color:var(--sub);margin:6px 0")); return d;
    }
    function scroller(box) { var x = e("div", null, "max-height:60vh;overflow-y:auto;overscroll-behavior:contain"); box.appendChild(x); return x; }   // 長い一覧は、この中でスクロール
    function pair(box) {                                                                  // 幅の要らない表は、左右に並べる（狭い画面では、上下）
      var g = e("div", null, "display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:0 24px;align-items:start"), a = e("div", null, "min-width:0"), b = e("div", null, "min-width:0");
      g.appendChild(a); g.appendChild(b); box.appendChild(g); return [a, b];
    }
    function sub(box, title) { box.appendChild(e("div", title, "font-weight:700;font-size:13px;margin:12px 0 4px")); return box; }
    function hangTable(box, hs, hh) {                                                     // 吊り人数の内訳：サバイバー側のとき（吊られた）／ハンター側のとき（吊った）
      var gs = A(hs).reduce(function (a, b) { return a + b; }, 0), gh = A(hh).reduce(function (a, b) { return a + b; }, 0);
      table(box, ["吊り人数", "サバイバー側", "ハンター側"], [0, 1, 2, 3, 4].map(function (i) { return [i + "吊", (A(hs)[i] || 0) + "（" + pct(A(hs)[i] || 0, gs) + "）", (A(hh)[i] || 0) + "（" + pct(A(hh)[i] || 0, gh) + "）"]; }).concat([["平均", avg(hs), avg(hh)]]));
    }
    function wdlTable(box, head, rows, label, hangHead, sort) {
      var inc = drawBar(box, sort.key, true);
      table(box, [head, "勝率", "戦績"].concat(hangHead ? [hangHead] : []), A(rows).map(function (r) { return [label ? label(r.name) : String(r.name), wr(r.wdl, inc), rec(r.wdl)].concat(hangHead ? [Number(r.avg).toFixed(2)] : []); }), sort);
    }
    function gameTable(box, games) {
      table(box, ["試合", "相手", "マップ", "結果"], games.map(function (g) { return [(g.round ? g.round + "回戦 " : "") + g.slot + "・" + SIDE[g.side], g.opp, g.map || "—", RES[g.res] + "（" + g.hangs + "吊）"]; }));
    }

    function drawMine(to) {
      if (!mine) { sec(to, "自チーム").appendChild(e("div", NOT_MINE, NONE)); return; }
      var m = mine, all = wdl(m.all || {}), games = A(m.games);
      var b0 = sec(to, "🔒 " + m.team, "このチームの選手・マネージャーだけが見られます。1戦＝前半戦または後半戦。");
      var incT = drawBar(b0, "t-side", true);
      b0.appendChild(e("div", N(all) ? "勝率 " + wr(all, incT) + "（" + rec(all) + "）" : "まだ、結果の入った試合がありません。", "font-size:20px;font-weight:800"));
      var two0 = pair(b0);
      table(sub(two0[0], "陣営別"), ["陣営", "勝率", "戦績"], [["サバイバー側", wr(m.survivor, incT), rec(m.survivor)], ["ハンター側", wr(m.hunter, incT), rec(m.hunter)]]);
      hangTable(sub(two0[1], "吊り人数"), m.hang_s, m.hang_h);
      wdlTable(foldSec(to, "t-maps", "チーム：マップ別"), "マップ", byHang(m.maps, avgOf), null, "平均吊り", { key: "t-maps", i: 3 });
      wdlTable(sec(to, "チーム：相手別"), "相手", m.opps, null, "平均吊り", { key: "t-opps" });
      wdlTable(sec(to, "チーム：回戦別"), "回戦", m.rounds, function (n) { return n ? n + "回戦" : "その他"; }, "平均吊り", { key: "t-rounds" });
      wdlTable(scroller(foldSec(to, "t-hunters", "チーム：使ったハンター")), "キャラ", m.hunters, chip, "平均吊り", { key: "t-hunters" });
      wdlTable(scroller(foldSec(to, "t-picks", "チーム：PICKしたサバイバー")), "キャラ", m.picks, chip, "平均吊られ", { key: "t-picks" });
      var bb = sec(to, "チーム：BAN");
      var any = false;                                                                     // 上下：陣営（サバイバー・ハンター・マップ）。左：自分たちがBAN／右：相手がBAN
      [["survivor", "サバイバー"], ["hunter", "ハンター"], ["map", "マップ"]].forEach(function (k) {
        var cols = [["bans_us", "自分たちがBAN"], ["bans_them", "相手がBAN"]].map(function (c) { return { title: c[1], rows: A(m[c[0]]).filter(function (r) { return r.kind === k[0]; }) }; });
        if (!cols[0].rows.length && !cols[1].rows.length) return;
        any = true; sub(bb, k[1]);
        var g = e("div", null, "display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 14px;align-items:start");
        cols.forEach(function (c) {
          var col = e("div"), head = e("div", c.title, "font-size:12px;font-weight:600;color:var(--sub);padding:4px 0;border-bottom:1px solid var(--line)"), skey = "ban-" + k[0] + "-" + c.title, made = [];
          col.appendChild(head);
          if (!c.rows.length) col.appendChild(e("div", "—", "font-size:13px;padding:5px 0"));
          c.rows.forEach(function (r) {
            var row = e("div", null, "display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 0;border-bottom:1px solid var(--line);font-size:13px"), name = e("div", null, "min-width:0;overflow-wrap:anywhere");
            name.appendChild(chip(r.name)); row.appendChild(name); row.appendChild(e("div", r.n + "回", "white-space:nowrap;font-variant-numeric:tabular-nums")); col.appendChild(row);
            made.push({ el: row, n: r.n });
          });
          var order = function () {                                                       // 回数の多い順／少ない順
            var st = STATS_SORT[skey]; mark(head, st || { dir: -1 });
            if (st) made.slice().sort(function (x, y) { return (x.n - y.n) * st.dir; }).forEach(function (x) { col.appendChild(x.el); });
          };
          pressable(head, function () { STATS_SORT[skey] = next(STATS_SORT[skey] || { i: 0, dir: -1 }, 0); order(); }); order();
          g.appendChild(col);
        });
        bb.appendChild(g);
      });
      if (!any) bb.appendChild(e("div", "まだ、ありません。", NONE));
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
        var at = g.at || {}, hs = [g.hunter_step];
        d.appendChild(e("div", "右上の数字は、BAN/PICKの何番目の手順かです。", "font-size:12px;color:var(--sub);margin:8px 0 0"));
        if (g.side === "hunter") { lineup(d, "使ったハンター", g.hunter ? [g.hunter] : [], hs, [g.hunter_who]); lineup(d, "相手のサバイバー（PICK順）", g.opp_picks, at.opp_picks); }
        else { lineup(d, "PICKしたサバイバー（PICK順）", g.picks, at.picks, at.who); lineup(d, "相手のハンター", g.opp_hunter ? [g.opp_hunter] : [], hs); }
        lineup(d, "自分たちのBAN（順番どおり）", g.bans_us, at.bans_us);
        lineup(d, "相手のBAN（順番どおり）", g.bans_them, at.bans_them);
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
        var a = wdl(r), incP = incOf("p-side-" + r.name, true), d = fold(to, key, r.name + (r.me ? "（あなた）" : "") + "　" + (N(a) ? "勝率 " + wr(a, incP) + "（" + rec(a) + "）" : "まだ出場なし"));
        drawBar(d, "p-side-" + r.name, true);
        if (!N(a)) return;
        table(sub(d, "陣営別"), ["陣営", "勝率", "戦績", "平均吊り"], [["サバイバー", wr(r.s, incP), rec(r.s), avg(r.hang_s)], ["ハンター", wr(r.h, incP), rec(r.h), avg(r.hang_h)]]);
        hangTable(sub(d, "吊り人数"), r.hang_s, r.hang_h);
        wdlTable(sub(d, "マップ別"), "マップ", byHang(r.maps, avgOf), null, "平均吊り", { key: "p-maps-" + r.name, i: 3 });
        if (A(r.chars).length) wdlTable(sub(d, "使ったハンター"), "キャラ", r.chars, chip, "平均吊り", { key: "p-chars-" + r.name });
        gameTable(sub(d, "出場した試合"), A(r.games).map(function (n) { return games[n]; }).filter(Boolean));
      });
      to.appendChild(e("div", "サバイバーのキャラは、「傾向」の「自チームの選手」で見られます（BAN/PICKのブラウザで割り当てが記録された分）。", "font-size:12px;color:var(--sub);margin:0 0 12px"));
    }

    function drawAwards(to, a) {                                                          // 優勝チームとMVPを短く書いて、そのあと優勝チームの成績（チーム全体の数字だけ）
      var c = a.champion, box = sec(to, "🏆 優勝チーム・MVP");
      if (c) box.appendChild(e("div", "優勝：" + c.team, "font-weight:800;font-size:18px;overflow-wrap:anywhere"));
      A(a.mvps).forEach(function (m) { box.appendChild(e("div", "MVP：" + m.name + (m.team ? "（" + m.team + "）" : ""), "font-weight:700;overflow-wrap:anywhere")); });
      if (!c || !N(c.wdl)) return;
      var b = sec(to, "🏆 " + c.team + "の成績", "1戦＝前半戦または後半戦。"), inc = drawBar(b, "a-champ", true);
      b.appendChild(e("div", "勝率 " + wr(c.wdl, inc) + "（" + rec(c.wdl) + "）", "font-weight:800;font-size:18px;margin:4px 0"));
      var two = pair(b);
      table(sub(two[0], "陣営別"), ["陣営", "勝率", "戦績"], [["サバイバー側", wr(c.s, inc), rec(c.s)], ["ハンター側", wr(c.h, inc), rec(c.h)]]);
      hangTable(sub(two[1], "吊り人数"), c.hang_s, c.hang_h);
      if (A(c.maps).length) table(sub(b, "マップ別"), ["マップ", "勝率", "戦績", "平均吊り"], byHang(c.maps, avgOf).map(function (r) { return [String(r.name), wr(r.wdl, inc), rec(r.wdl), Number(r.avg).toFixed(2)]; }), { key: "a-champ-maps", i: 3 });
    }
    function drawAll(to) {
      var n = p.min_games || 2;
      if (p.awards) drawAwards(to, p.awards);
      var tt = sec(to, "🏅 チームの勝率 Top3", n + "戦以上のチームが対象です（4位以下の勝率は出しません。前半戦・後半戦をひとつと数えます。順位は、引き分けを勝ちに含めて決めています）。"), incTT = drawBar(tt, "a-topt", true);
      table(tt, ["チーム", "勝率", "戦績"], A(p.top_teams).map(function (r) { return [r.name, wr(wdl(r), incTT), rec(wdl(r))]; }));
      var tp = sec(to, "🏅 選手の勝率 Top3", n + "戦以上の選手が対象です（4位以下の勝率は出しません。順位は、引き分けを勝ちに含めて決めています）。"), incTP = drawBar(tp, "a-topp", true);
      table(tp, ["選手", "勝率", "戦績"], A(p.top_players).map(function (r) { return [r.name + (r.team ? "（" + r.team + "）" : ""), wr(wdl(r), incTP), rec(wdl(r))]; }));
      var sd = A(p.side), g = N(sd), ob = sec(to, "大会全体", "結果が入った半戦（前半戦・後半戦）：" + (p.with_result || 0));
      if (!g) { ob.appendChild(e("div", "まだ、結果の入った試合がありません。", NONE)); return; }
      var two = pair(ob);
      table(sub(two[0], "勝敗"), ["結果", "数", "割合"], [["サバイバー勝利", String(sd[0]), pct(sd[0], g)], ["ハンター勝利", String(sd[1]), pct(sd[1], g)], ["引き分け", String(sd[2]), pct(sd[2], g)]]);
      table(sub(two[1], "吊り人数"), ["吊り人数", "数", "割合"], A(p.hangs).map(function (c, i) { return [i + "吊（" + (4 - i) + "逃げ）", String(c), pct(c, g)]; }).concat([["平均", avg(p.hangs), ""]]));
      function sideRows(list, label, inc) { return A(list).map(function (r) { var d = inc ? r.draw : 0; return [label(r), String(r.games), pct(r.survivor + d, r.games), pct(r.hunter + d, r.games), pct(r.draw, r.games), avg(r.hangs)]; }); }
      var HEAD = ["試合数", "サバ勝率", "ハンター勝率", "引分", "平均吊り"];
      var maps = byHang(p.maps, hangAvg), mb = foldSec(to, "a-maps", "マップ別の勝率", "はじめは平均吊りが高い順です。見出しの▼を押すと並び替えます。サバ勝率・ハンター勝率は、勝った半戦の割合です。");
      var incM = drawBar(mb, "a-maps", false);
      table(mb, ["マップ"].concat(HEAD), sideRows(maps.filter(function (r) { return r.games; }), function (r) { return r.name; }, incM), { key: "a-maps", i: 5 });
      table(sub(mb, "マップのPICKとBAN"), ["マップ", "PICK", "BAN"], maps.map(function (r) { return [r.name, String(r.picks), String(r.bans)]; }), { key: "a-mappb" });
      table(sub(mb, "マップ別の吊り人数"), ["マップ", "0吊", "1吊", "2吊", "3吊", "4吊"], maps.filter(function (r) { return r.games; }).map(function (r) { return [r.name].concat([0, 1, 2, 3, 4].map(function (i) { return String(A(r.hangs)[i] || 0); })); }), { key: "a-maphang" });
      var rb = sec(to, "回戦ごと"), incR = drawBar(rb, "a-rounds", false);
      table(rb, ["回戦"].concat(HEAD), sideRows(p.rounds, function (r) { return r.round ? r.round + "回戦" : "その他"; }, incR), { key: "a-rounds" });
      [["hunters", "ハンター"], ["survivors", "サバイバー"]].forEach(function (k) {
        var box = foldSec(to, "a-" + k[0], k[1] + "のキャラ", "勝率は、そのキャラをPICKしたチームの成績です。");
        var grid = e("div", null, "display:flex;flex-direction:column;gap:8px");
        if (!A(p[k[0]]).length) box.appendChild(e("div", "まだ、ありません。", NONE));
        var incC = A(p[k[0]]).length ? drawBar(box, "a-" + k[0], true) : true;
        var cards = A(p[k[0]]).map(function (r) {
          var a = wdl(r), g = N(a), won = a[0] + (incC ? a[1] : 0), c = e("div", null, "display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:8px;min-width:0");
          c.appendChild(faceIcon(r.name, r.img));
          var t = e("div", null, "flex:1;min-width:0;font-variant-numeric:tabular-nums"); c.appendChild(t);
          t.appendChild(e("div", r.name, "font-weight:800;font-size:14px;overflow-wrap:anywhere"));
          t.appendChild(e("div", "勝率 " + wr(a, incC) + "（" + rec(a) + "）", "font-size:12px"));
          var bar = e("div", null, "height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:4px 0"); bar.appendChild(e("div", null, "height:100%;background:var(--accent);width:" + (g ? won / g * 100 : 0) + "%")); t.appendChild(bar);
          t.appendChild(e("div", "PICK " + r.picks + "・BAN " + r.bans + (k[0] === "hunters" && g ? "・平均" + avg(r.hangs) + "吊" : ""), "font-size:12px;color:var(--sub)"));
          grid.appendChild(c);
          var hg = Number(avg(r.hangs));
          return { el: c, v: [r.picks, g ? won / g : null, r.bans, g && !isNaN(hg) ? hg : null] };
        });
        var keys = ["PICK", "勝率", "BAN"].concat(k[0] === "hunters" ? ["平均吊り"] : []), skey = "a-" + k[0];
        var bar = e("div", null, "display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px"), tabs = [];
        var apply = function () {
          var st = STATS_SORT[skey] || { i: 0, dir: -1 };
          tabs.forEach(function (b, i) { mark(b, st.i === i ? st : null); });
          if (!STATS_SORT[skey]) return;
          cards.map(function (x, n) { return n; }).sort(function (x, y) { return compare(cards[x].v[st.i], cards[y].v[st.i], st.dir) || x - y; }).forEach(function (n) { grid.appendChild(cards[n].el); });
        };
        keys.forEach(function (name, i) {
          var b = e("span", name, "font-size:12px;font-weight:700;border:1px solid var(--line);border-radius:999px;padding:4px 10px;white-space:nowrap");
          pressable(b, function () { STATS_SORT[skey] = next(STATS_SORT[skey] || { i: 0, dir: -1 }, i); apply(); }); tabs.push(b); bar.appendChild(b);
        });
        if (cards.length) { box.appendChild(bar); apply(); }
        scroller(box).appendChild(grid);
      });
    }

    // ───── 傾向（何が読み取れるか） ─────
    var MIN_N = 3, T = p.trend || {};
    function G(a) { return N(a); }
    function rate(a, inc) { a = A(a); var g = N(a); return g ? ((a[0] || 0) + (inc ? a[1] || 0 : 0)) / g : 0; }
    function biased(row, inc) {                                                          // 1つのチームだけの結果か。理由の文（無ければ、空）。どのチームかは、データにも無い
      var w = A(row.wdl), tm = A(row.tm), om = A(row.om), out = [];
      if (tm[0] === 1) return ["この条件で試合をしたのは、ある1つのチームのみです。"];
      if ((w[0] || 0) + (inc ? w[1] || 0 : 0) >= 2 && tm[inc ? 2 : 1] === 1) out.push("勝ったのは、ある1つのチームのみです。");
      if ((w[2] || 0) >= 2 && om[1] === 1) out.push("相手の側で勝ったのは、ある1つのチームのみです。");
      return out;
    }
    function oneTeam(r, row, inc) {                                                      // 行の下の「! 特定チームのみ」。押すと、説明が開く（列の幅は変えない）
      var why = biased(row, inc); if (!why.length) return;
      var w = e("div", null, "grid-column:1 / -1;margin-top:3px;min-width:0");
      var b = e("button", "! 特定チームのみ", "font:inherit;font-size:11px;font-weight:700;cursor:pointer;color:var(--warn, #e0a83c);background:transparent;border:1px solid var(--warn, #e0a83c);border-radius:999px;padding:1px 8px");
      var t = e("div", why.join("") + "1つのチームの作戦がはまっただけ、ということもあります。どのチームかは、公開しません。", "font-size:12px;color:var(--sub);margin-top:3px;overflow-wrap:anywhere");
      t.hidden = true; b.type = "button"; b.setAttribute("aria-expanded", "false");
      b.addEventListener("click", function () { t.hidden = !t.hidden; b.setAttribute("aria-expanded", t.hidden ? "false" : "true"); });
      w.appendChild(b); w.appendChild(t); r.appendChild(w);
    }
    function barRow(box, name, row, inc) {                                              // 名前｜棒｜割合｜試合数｜参考：列の幅は固定（桁が違っても、ずれない）
      var wdlv = row.wdl, g = G(wdlv), q = rate(wdlv, inc), few = g < MIN_N;
      var r = e("div", null, "display:grid;grid-template-columns:minmax(0,5fr) minmax(0,4fr) 3.2em 3em 2.8em;column-gap:6px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line);font-size:13px;font-variant-numeric:tabular-nums");
      var n = e("div", null, "min-width:0;overflow-wrap:anywhere"); n.appendChild(typeof name === "string" ? chip(name) : name); r.appendChild(n);
      var track = e("div", null, "height:10px;border-radius:5px;background:var(--line);overflow:hidden");
      track.appendChild(e("div", null, "height:100%;width:" + Math.round(q * 100) + "%;background:" + (few ? "var(--sub)" : q >= 0.6 ? "var(--ok, #45c07c)" : q <= 0.4 ? "var(--ng, #ff7070)" : "var(--accent)"))); r.appendChild(track);
      r.appendChild(e("div", Math.round(q * 100) + "%", "text-align:right;font-weight:700;white-space:nowrap"));
      r.appendChild(e("div", g + "戦", "text-align:right;white-space:nowrap"));
      var tag = e("div", null, "text-align:center"); if (few) tag.appendChild(e("span", "参考", "font-size:11px;color:var(--sub);border:1px solid var(--line);border-radius:4px;padding:0 3px;white-space:nowrap")); r.appendChild(tag);
      oneTeam(r, row, inc);
      box.appendChild(r);
    }
    function ranked(list, inc) {                                                         // 3戦以上を、勝率の高い順。そのあとに「参考」（試合数の多い順）
      return A(list).slice().sort(function (a, b) {
        var x = G(a.wdl) >= MIN_N, y = G(b.wdl) >= MIN_N;
        if (x !== y) return x ? -1 : 1;
        return (x ? rate(b.wdl, inc) - rate(a.wdl, inc) : 0) || G(b.wdl) - G(a.wdl);
      });
    }
    function bars(box, title, list, inc) {
      sub(box, title);
      if (!A(list).length) { box.appendChild(e("div", "まだ、ありません。", NONE)); return; }
      var s = scroller(box); ranked(list, inc).forEach(function (r) { barRow(s, r.name, r, inc); });
    }
    function pickList(box, key, names) {                                                  // 顔を押して選ぶ
      if (!names.length) { box.appendChild(e("div", "まだ、ありません。", NONE)); return null; }
      var cur = names.indexOf(STATS_PICK[key]) >= 0 ? STATS_PICK[key] : names[0];
      var w = e("div", null, "display:flex;flex-wrap:wrap;gap:6px;max-height:190px;overflow-y:auto;margin:4px 0 8px;padding:2px");
      names.forEach(function (n) {
        var on = n === cur, face = FACES_OF[n];
        var b = e("button", null, "font:inherit;cursor:pointer;color:var(--text);background:transparent;border-radius:10px;border:2px solid " + (on ? "var(--accent)" : "var(--line)") + ";padding:4px;" + (face ? "width:62px;display:flex;flex-direction:column;align-items:center;gap:2px" : "padding:6px 10px"));
        b.type = "button"; b.setAttribute("aria-pressed", on ? "true" : "false");
        if (face) b.appendChild(faceIcon(n, face, 40));
        b.appendChild(e("span", n, "font-size:11px;line-height:1.3;overflow-wrap:anywhere"));
        b.addEventListener("click", function () { STATS_PICK[key] = n; show(CUR); }); w.appendChild(b);
      });
      box.appendChild(w); return cur;
    }
    function pairs(inc) {                                                                 // サバイバーの2人組（同じ組を、2回数えない）
      var out = [];
      A(T.survivors).forEach(function (s) { A(s.mate).forEach(function (m) { if (s.name < m.name) out.push({ a: s.name, b: m.name, wdl: m.wdl, tm: m.tm, om: m.om }); }); });
      return out;
    }
    function pairName(r) { var w = e("div", null, "display:flex;flex-wrap:wrap;gap:2px 6px;align-items:center"); w.appendChild(chip(r.a)); w.appendChild(chip(r.b)); return w; }
    var ONE = "は、ある1つのチームのみです";                                                  // 1チームの作戦が刺さっているだけ、ということが多いので、注意書きする
    function pc(n, of) { return Math.round(n / of * 100) + "%"; }
    function bpCards() {                                                                 // BAN・PICKから読めるもの（「警戒されている」で、弱いとは限らない）
      var B = p.bp || {}, out = [];
      function card(kind, x, text, label, who, note, map) {
        out.push({ kind: kind, text: text, label: label, q: x.n / x.of, g: x.of, count: "（" + x.of + "回中" + x.n + "回）", note: note || "", map: map || "",
          warn: x.t === 1 && who ? "※" + who + ONE : "", score: x.n / x.of });
      }
      function usual(x, name, lead) { var b = A(x.base); return b[1] ? name + "は、" + lead + pc(b[0], b[1]) + "（" + b[1] + "回中" + b[0] + "回）" : ""; }
      A(B.map_pick).forEach(function (x) { card("map_pick_" + x.side, x, x.map + "では、" + x.name + "がよく出る", x.map + "で使われた割合", "そのマップで使ったの", usual(x, x.name, "全マップでは"), x.map); });
      A(B.map_ban).forEach(function (x) { card("map_ban_" + x.side, x, x.map + "では、" + x.name + "がよくBANされる", x.map + "でBANされた割合", "そのマップでBANしたの", usual(x, x.name, "全マップでは"), x.map); });
      A(B.hunter_map_bans).forEach(function (x) { card("hunter_map", x, x.name + "を使う側は、" + x.other + "を避けている", x.other + "をBANした割合", "そうBANしたの", "", x.other); });
      A(B.hunter_bans).forEach(function (x) { card("ban_hunter", x, x.name + "を使う側は、" + x.other + "を警戒している", x.other + "をBANした割合", "そうBANしたの", usual(x, x.other, "全体では")); });
      A(B.reaction).forEach(function (x) { card("reaction", x, x.name + "がPICKされると、" + x.other + "が警戒される", "そのあと" + x.other + "がBANされた割合", "そうBANしたの", usual(x, x.other, "全体では")); });
      A(B.first_ban).forEach(function (x) { card("first_ban", x, x.name + "は、真っ先にBANされやすい", "最初のBANで選ばれた割合", "最初にBANしたの"); });
      A(B.first_pick).forEach(function (x) { card("first_pick", x, x.name + "は、真っ先にPICKされやすい", "最初のPICKで選ばれた割合", "最初にPICKしたの"); });
      return out;
    }
    function tipGrid(box, tips) {
      var grid = e("div", null, "display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px");
      tips.forEach(function (x) {
        var c = e("div", null, "border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0");
        c.appendChild(e("div", x.text, "font-weight:800;font-size:14px;overflow-wrap:anywhere"));
        c.appendChild(e("div", x.label, "font-size:12px;color:var(--sub);margin-top:6px;overflow-wrap:anywhere"));
        var big = e("div", Math.round(x.q * 100) + "%", "font-size:26px;font-weight:800;font-variant-numeric:tabular-nums");
        big.appendChild(e("span", x.count || "（" + x.g + "戦）", "font-size:13px;font-weight:700")); c.appendChild(big);
        if (x.note) c.appendChild(e("div", x.note, "font-size:12px;color:var(--sub)"));
        if (x.warn) c.appendChild(e("div", x.warn, "font-size:12px;margin-top:6px;color:var(--warn, #e0a83c);overflow-wrap:anywhere"));
        grid.appendChild(c);
      });
      box.appendChild(grid);
    }
    function insights(inc) {                                                             // 気づき：3戦以上で、ふだんの勝率との差が大きいもの（種類ごとに3つまで）
      var list = [];
      function find(kind, owner, others, make) {
        A(others).forEach(function (o) {
          var map = /マップ$/.test(kind), tm = A(o.tm), om = A(o.om);
          function warn(up) {
            if (up) return tm[inc ? 2 : 1] === 1 ? "※" + (map ? o.name + "で" + owner.name + "を使って" : owner.name + "で" + o.name + "に") + "勝利したの" + ONE : "";
            if (tm[0] === 1) return "※" + (map ? o.name + "で" + owner.name + "を使ったの" : o.name + "を相手に" + owner.name + "を使ったの") + ONE;
            return om[1] === 1 ? "※" + (map ? o.name + "で" : o.name + "がいる試合で") + owner.name + "に勝ったの" + ONE : "";
          }
          var g = G(o.wdl), q = rate(o.wdl, inc), base = rate(owner.wdl, inc), diff = q - base;
          if (g >= MIN_N && G(owner.wdl) > g && Math.abs(diff) >= 0.2) list.push({ kind: kind, text: make(owner.name, o.name, diff > 0), q: q, g: g, note: "全体では" + Math.round(base * 100) + "%（" + G(owner.wdl) + "戦）", up: diff > 0, label: owner.name + "の勝率", warn: warn(diff > 0), score: Math.abs(diff) * Math.sqrt(g) });
        });
      }
      A(T.hunters).forEach(function (h) {
        find("ハンター × マップ", h, h.maps, function (n, o, up) { return n + "は、" + o + (up ? "で強い" : "が苦手"); });
        find("ハンター × サバイバー", h, h.vs, function (n, o, up) { return n + "は、" + o + (up ? "に強い" : "が苦手"); });
      });
      A(T.survivors).forEach(function (s) {
        find("サバイバー × マップ", s, s.maps, function (n, o, up) { return n + "は、" + o + (up ? "で強い" : "が苦手"); });
        find("サバイバー × ハンター", s, s.vs, function (n, o, up) { return n + "は、" + o + (up ? "に強い" : "が苦手"); });
      });
      pairs(inc).forEach(function (r) {
        var g = G(r.wdl), q = rate(r.wdl, inc);
        if (g >= MIN_N && q >= 0.65) list.push({ kind: "組み合わせ", text: r.a + "と" + r.b + "は、好相性", q: q, g: g, note: "", up: true, label: "組み合わせた時の勝率", warn: A(r.tm)[inc ? 2 : 1] === 1 ? "※" + r.a + "と" + r.b + "を組み合わせて勝利したの" + ONE : "", score: (q - 0.4) * Math.sqrt(g) });
      });
      list = list.concat(bpCards());
      var count = {};
      return list.sort(function (a, b) { return b.g - a.g || b.score - a.score; })   // 試合数が多い（信用できる）ものから。同じなら、差が大きいものから
        .filter(function (x) { count[x.kind] = (count[x.kind] || 0) + 1; return count[x.kind] <= 3; });
    }
    function drawTrend(to) {
      var box = sec(to, "傾向", "このキャラはどのマップ・相手に強いか。" + MIN_N + "戦より少ないものは「参考」です（試合数が少ないので、目安にしてください）。");
      var views = [["tips", "気づき"], ["map", "マップから"], ["hunter", "ハンターから"], ["survivor", "サバイバーから"], ["pair", "組み合わせ"]];
      if (mine) views.push(["player", "自チームの選手"]);
      var view = views.some(function (v) { return v[0] === STATS_PICK.view; }) ? STATS_PICK.view : "tips";
      var nav = e("div", null, "display:flex;flex-wrap:wrap;gap:6px;margin:8px 0");
      views.forEach(function (v) {
        var b = e("button", v[1], "font:inherit;font-weight:800;font-size:13px;padding:6px 12px;border-radius:999px;cursor:pointer;color:var(--text);background:transparent;border:2px solid " + (v[0] === view ? "var(--accent)" : "var(--line)"));
        b.type = "button"; b.setAttribute("aria-pressed", v[0] === view ? "true" : "false"); b.addEventListener("click", function () { STATS_PICK.view = v[0]; show(CUR); }); nav.appendChild(b);
      });
      box.appendChild(nav);
      var inc = drawBar(box, "trend", true), body = sec(to, views.filter(function (v) { return v[0] === view; })[0][1]);
      if (view === "tips") {
        var tips = insights(inc);
        if (!tips.length) { body.appendChild(e("div", "まだ、はっきりした傾向はありません（" + MIN_N + "戦以上の組み合わせが増えると、出てきます）。", NONE)); return; }
        tipGrid(body, tips);
        body.appendChild(e("div", "BANの数は「警戒されている」という意味で、そのキャラが強い・弱いとは限りません。", NONE)); return;
      }
      if (view === "map") {
        var maps = []; A(T.hunters).concat(A(T.survivors)).forEach(function (c) { A(c.maps).forEach(function (m) { if (maps.indexOf(m.name) < 0) maps.push(m.name); }); });
        var mp = pickList(body, "map", maps); if (!mp) return;
        var here = bpCards().filter(function (x) { return x.map === mp; });
        if (here.length) { sub(body, "このマップのBAN・PICK"); tipGrid(body, here); }
        [["hunters", "このマップのハンターの勝率"], ["survivors", "このマップのサバイバーの勝率"]].forEach(function (k) {
          bars(body, k[1], A(T[k[0]]).map(function (c) { var m = A(c.maps).filter(function (x) { return x.name === mp; })[0]; return m ? { name: c.name, wdl: m.wdl, tm: m.tm, om: m.om } : null; }).filter(Boolean), inc);
        });
        return;
      }
      if (view === "hunter" || view === "survivor") {
        var all = A(T[view + "s"]), name = pickList(body, view, all.map(function (c) { return c.name; })); if (!name) return;
        var c = all.filter(function (x) { return x.name === name; })[0];
        body.appendChild(e("div", name + "：全体の勝率 " + wr(c.wdl, inc) + "（" + rec(c.wdl) + "）", "font-weight:800;margin:6px 0"));
        bars(body, "マップ別の勝率", c.maps, inc);
        bars(body, view === "hunter" ? "相手のサバイバーごとの勝率（" + name + "の側）" : "相手のハンターごとの勝率（" + name + "の側）", c.vs, inc);
        if (view === "survivor") bars(body, "一緒に出た味方ごとの勝率", c.mate, inc);
        return;
      }
      if (view === "pair") {
        var list = ranked(pairs(inc), inc);
        if (!list.length) { body.appendChild(e("div", "まだ、ありません。", NONE)); return; }
        var sc = scroller(body); list.forEach(function (r) { barRow(sc, pairName(r), r, inc); }); return;
      }
      A(mine.members).slice().sort(function (a, b) { return (b.me ? 1 : 0) - (a.me ? 1 : 0); }).forEach(function (r) {
        var d = fold(body, "tr-" + r.name, r.name + (r.me ? "（あなた）" : "")); if (!A(r.chars).length && !A(r.schars).length) { d.appendChild(e("div", "まだ、キャラの記録がありません。", NONE)); return; }
        if (A(r.schars).length) bars(d, "サバイバーのキャラごとの勝率", r.schars, inc);
        if (A(r.chars).length) bars(d, "ハンターのキャラごとの勝率", r.chars, inc);
      });
    }

    var root = e("div"), bar = e("div", null, "display:flex;gap:5px;margin:0 0 12px"), body = e("div"), buttons = {};
    function show(k) {
      CUR = k; body.textContent = "";
      Object.keys(buttons).forEach(function (x) { var on = x === k; buttons[x].style.cssText = "flex:1;font:inherit;font-weight:800;font-size:13px;white-space:nowrap;min-width:0;padding:8px 2px;border-radius:999px;cursor:pointer;border:2px solid " + (on ? "var(--accent)" : "var(--line)") + ";background:" + (on ? "var(--panel)" : "transparent") + ";color:inherit;opacity:" + (on ? "1" : ".65"); buttons[x].setAttribute("aria-pressed", on ? "true" : "false"); });
      ({ mine: drawMine, players: drawPlayers, games: drawGames, all: drawAll, trend: drawTrend })[k](body);
    }
    [["mine", "自チーム"], ["players", "自選手"], ["games", "試合ごと"], ["all", "大会全体"], ["trend", "傾向"]].forEach(function (x) { var b = e("button", x[1]); b.type = "button"; b.addEventListener("click", function () { STATS_TAB = x[0]; show(x[0]); }); buttons[x[0]] = b; bar.appendChild(b); });
    root.appendChild(bar); root.appendChild(body);
    var up = e("button", null, "position:fixed;right:calc(14px + env(safe-area-inset-right, 0px));bottom:calc(14px + env(safe-area-inset-bottom, 0px));z-index:30;width:48px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:50%;border:2px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer");   // いつも右下に浮かせる
    var sv = "http://www.w3.org/2000/svg", ic = document.createElementNS(sv, "svg"), ln = document.createElementNS(sv, "path");     // 矢印は、絵で描く（文字だと、円の中心からずれる）
    ic.setAttribute("viewBox", "0 0 24 24"); ic.setAttribute("width", "24"); ic.setAttribute("height", "24"); ic.setAttribute("aria-hidden", "true");
    ln.setAttribute("d", "M12 20V4M5 11l7-7 7 7"); ln.setAttribute("fill", "none"); ln.setAttribute("stroke", "currentColor"); ln.setAttribute("stroke-width", "2.6"); ln.setAttribute("stroke-linecap", "round"); ln.setAttribute("stroke-linejoin", "round");
    ic.appendChild(ln); up.appendChild(ic);
    up.type = "button"; up.title = "トップに戻る"; up.setAttribute("aria-label", "トップに戻る");
    up.addEventListener("click", function () { for (var x = root.parentNode; x && x.nodeType === 1; x = x.parentNode) x.scrollTop = 0; window.scrollTo(0, 0); });
    root.appendChild(up); root.style.paddingBottom = "64px";
    show(STATS_TAB || (mine ? "mine" : "all"));
    return root;
  }

  window.RBF = { statsView: statsView, podium: podium, render: render, serialize: serialize, editor: editor, theme: theme, applyTheme: applyTheme, COLORS: COLORS, isRead: isRead, setRead: setRead, progress: progress,
                  markChanges: markChanges, changeFor: changeFor, seenId: seenId, setSeen: setSeen, kindChanges: kindChanges, attention: attention,
                  quizList: quizList, quizDone: quizDone, quizBox: function (pub, doc, onPass) { css(); return quizBox(pub, doc, onPass); }, quizReview: function (doc) { css(); return quizReview(doc); }, markAll: markAll, normAns: normAns };
})();
