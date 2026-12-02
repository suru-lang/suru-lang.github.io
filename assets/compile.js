// する (suru) — compile in the browser: the page side.
// assets/compile-worker.js compiles to a WASI executable (.wasm); assets/compile-run-worker.js runs it.
(function () {
  "use strict";

  var ja = document.documentElement.lang === "ja";
  var base = ja ? "../assets/" : "assets/";
  var T = ja ? {
    idle: "「コンパイルして実行」を押してください",
    compiled: function (kb, s) { return "できました(" + kb + " KB、" + s + " 秒)。実行しています…"; },
    finished: function (kb, s) { return "終わりました(.wasm " + kb + " KB、コンパイル " + s + " 秒)"; },
    failedCompile: "コンパイルできませんでした",
    failedRun: function (code) { return "エラーで止まりました(終了コード " + code + ")"; },
    stopped: "止めました",
    exitCode: function (code) { return "(終了コード " + code + ")"; },
    copied: "リンクをコピーしました",
    copyFailed: "アドレス欄のリンクをコピーしてください",
    replace: "編集したプログラムを、選んだ例に入れ替えますか? 編集した内容は消えます。",
    truncated: "\n…(出力が長いので、ここから先は省きました)\n",
    crashed: "WebAssembly が止まりました: ",
  } : {
    idle: "Press Compile and run",
    compiled: function (kb, s) { return "Compiled (" + kb + " KB, " + s + " s). Running…"; },
    finished: function (kb, s) { return "Finished (.wasm " + kb + " KB, compiled in " + s + " s)"; },
    failedCompile: "Could not compile",
    failedRun: function (code) { return "Stopped with an error (exit code " + code + ")"; },
    stopped: "Stopped",
    exitCode: function (code) { return "(exit code " + code + ")"; },
    copied: "Link copied",
    copyFailed: "Copy the link from the address bar",
    replace: "Replace your edited program with the example you chose? Your changes will be lost.",
    truncated: "\n… (output too long, the rest is not shown)\n",
    crashed: "WebAssembly stopped: ",
  };

  // On the English page, note(line, text, col) adds “# text” after the line at column col.
  function width(s) { var n = 0; for (var i = 0; i < s.length; i++) n += s.charCodeAt(i) > 0x2e7f ? 2 : 1; return n; }
  function note(line, text, col) {
    return ja ? line : line + new Array(Math.max(2, col - width(line)) + 1).join(" ") + "# " + text;
  }

  var SAMPLES = [
    { en: "Recursion: factorial", ja: "再帰: 階乗", name: "kaijou", code:
      note("n を 階乗する とは", "階乗する = take the factorial of", 24) + "\n" +
      note("  もし n が 0 ならば 1", "もし = if", 24) + "\n" +
      "  そうでなければ n * （n - 1 を 階乗する） です\n\n" +
      "10 を 階乗する\n" +
      "20 を 階乗する" },
    { en: "Reading input", ja: "入力を読む", name: "aisatsu", input: "太郎", code:
      note("挨拶する は 無 を 返す 入出力動作", "挨拶する = greet", 0) + "\n" +
      "挨拶する とは 以下の手順です\n" +
      "  名前 とは 「お名前は? 」 を 入力した 結果\n" +
      "  「こんにちは、」 + 名前 + 「さん」 を 表示する\n" +
      "  以上です\n\n" +
      "挨拶する" },
    { en: "Dates and the Japanese calendar", ja: "日付と和暦", name: "hizuke", code:
      note("「時間」 を 読み込んで 使う", "時間 = time", 0) + "\n\n" +
      note("誕生日 とは （2026 と 12 と 24） を 日付作成する", "誕生日 = birthday", 0) + "\n" +
      note("誕生日 を 曜日にする", "曜日 = day of the week", 30) + "\n" +
      note("誕生日 を 和暦にする", "和暦 = the Japanese era", 30) + "\n" +
      "誕生日 を 「%Y年%m月%d日（%a）」 で 書式にする" },
    { en: "Success or failure", ja: "成功と失敗", name: "seihi", code:
      note("a を b で 割り算する とは", "割り算する = divide", 0) + "\n" +
      note("  もし b が 0 ならば 「0 では割れません」 の 失敗", "失敗 = failure", 0) + "\n" +
      note("  そうでなければ （a / b） の 成功", "成功 = success", 0) + "\n\n" +
      note("r を 説明する とは", "説明する = explain", 0) + "\n" +
      "  もし r が\n" +
      "    v の 成功 ならば 「答えは 」 + （v を 文字列化する）\n" +
      "    e の 失敗 ならば 「だめでした: 」 + e\n\n" +
      "（10 を 2 で 割り算する） を 説明して 表示する\n" +
      "（10 を 0 で 割り算する） を 説明して 表示する" },
    { en: "A runtime error", ja: "実行中のエラー", name: "error", code:
      "「はじめ」 を 表示する\n" +
      note("x を 十割する とは 10 / x です", "十割する = divide 10 by it", 0) + "\n" +
      "（0 を 十割する） を 表示する" },
  ];

  var $ = function (id) { return document.getElementById(id); };
  var editor = $("pg-code"), hl = $("pg-hl"), input = $("pg-input"), output = $("pg-output");
  var runBtn = $("pg-run"), stopBtn = $("pg-stop"), shareBtn = $("pg-share"), status = $("pg-status");
  var select = $("pg-samples"), nameBox = $("cp-name"), download = $("cp-download");

  // ---------- editor ----------
  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function paint() {
    var lines = editor.value.split("\n");
    var html = window.suru ? lines.map(function (l) {
      try { return window.suru.highlightLine(l); } catch (e) { return esc(l); }
    }).join("\n") : esc(editor.value);
    hl.innerHTML = html + "\n";
    syncScroll();
  }
  function syncScroll() { hl.scrollTop = editor.scrollTop; hl.scrollLeft = editor.scrollLeft; }
  editor.addEventListener("input", paint);
  editor.addEventListener("scroll", syncScroll);
  editor.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      compile();
    } else if (e.key === "Tab" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      document.execCommand("insertText", false, "  ");
    }
  });

  // ---------- samples and the URL ----------
  SAMPLES.forEach(function (s, i) {
    var o = document.createElement("option");
    o.value = String(i);
    o.textContent = ja ? s.ja : s.en;
    select.appendChild(o);
  });
  var loaded = "", current = "";
  select.addEventListener("change", function () {
    var s = SAMPLES[+select.value];
    if (!s) { select.value = current; return; }
    if (editor.value !== loaded && editor.value.trim() !== "" && !window.confirm(T.replace)) {
      select.value = current;
      return;
    }
    current = select.value;
    load(s.code, s.input || "", s.name);
    history.replaceState(null, "", location.pathname);
    editor.focus();
  });
  function load(code, inp, name) {
    editor.value = code;
    input.value = inp;
    if (name) nameBox.value = name;
    loaded = code;
    output.textContent = "";
    paint();
  }
  function fromHash() {
    var m = /^#code=([A-Za-z0-9_-]*)(?:&input=([A-Za-z0-9_-]*))?/.exec(location.hash);
    if (!m) return false;
    try {
      load(window.suru.decodeCode(m[1]), m[2] ? window.suru.decodeCode(m[2]) : "", "program");
      select.value = current = "";
      return true;
    } catch (e) {
      return false;
    }
  }
  if (!fromHash()) {
    select.value = current = "0";
    load(SAMPLES[0].code, "", SAMPLES[0].name);
  }
  window.addEventListener("hashchange", fromHash);

  shareBtn.addEventListener("click", function () {
    var hash = "#code=" + window.suru.encodeCode(editor.value);
    if (input.value) hash += "&input=" + window.suru.encodeCode(input.value);
    history.replaceState(null, "", location.pathname + hash);
    var url = location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { setStatus(T.copied); }, function () { setStatus(T.copyFailed); });
    } else {
      setStatus(T.copyFailed);
    }
  });

  // ---------- output ----------
  var LIMIT = 200000, shown = 0;
  function setStatus(text, cls) { status.textContent = text; status.className = "pg-status" + (cls ? " " + cls : ""); }
  function show(text, cls) {
    if (shown > LIMIT) return;
    shown += text.length;
    if (shown > LIMIT) text = text.slice(0, Math.max(0, text.length - (shown - LIMIT))) + T.truncated;
    var span = document.createElement("span");
    if (cls) span.className = cls;
    span.textContent = text;
    output.appendChild(span);
    output.scrollTop = output.scrollHeight;
  }
  function fileName() {
    var n = nameBox.value.trim().replace(/\.(suru|wasm)$/, "").replace(/[\\/:*?"<>|]/g, "_");
    return n || "program";
  }

  // ---------- compiling and running ----------
  var compiler = new Worker(base + "compile-worker.js");
  var runner = null, busy = false, started = 0, compileSecs = "0", wasmKB = 0;
  setStatus(T.idle);

  function setBusy(b) {
    busy = b;
    runBtn.disabled = b;
  }
  function compile() {
    if (busy) return;
    stopRun();
    setBusy(true);
    output.textContent = "";
    shown = 0;
    download.hidden = true;
    started = performance.now();
    compiler.postMessage({ source: editor.value, name: fileName() + ".suru", lang: ja ? "ja" : "en" });
  }
  compiler.onmessage = function (ev) {
    var m = ev.data;
    if (m.type === "progress") { setStatus(m.text, "busy"); return; }
    if (m.type === "error") {
      setBusy(false);
      setStatus(T.failedCompile, "bad");
      show(m.message + "\n", "pg-err");
      return;
    }
    compileSecs = ((performance.now() - started) / 1000).toFixed(1);
    wasmKB = Math.round(m.wasm.length / 1024);
    if (download.href) URL.revokeObjectURL(download.href);
    download.href = URL.createObjectURL(new Blob([m.wasm], { type: "application/wasm" }));
    download.download = fileName() + ".wasm";
    download.hidden = false;
    setStatus(T.compiled(wasmKB, compileSecs), "busy");
    run(m.wasm);
  };
  compiler.onerror = function (e) {
    setBusy(false);
    setStatus(T.failedCompile, "bad");
    show(String(e.message || e) + "\n", "pg-err");
  };

  function run(wasm) {
    runner = new Worker(base + "compile-run-worker.js");
    stopBtn.disabled = false;
    runner.onmessage = function (ev) {
      var m = ev.data;
      if (m.type === "text") { show(m.text, m.stream === "err" ? "pg-err" : ""); return; }
      if (m.type === "exit") {
        if (m.code) {
          show("\n" + T.exitCode(m.code) + "\n", "pg-note");
          setStatus(T.failedRun(m.code), "bad");
        } else {
          setStatus(T.finished(wasmKB, compileSecs));
        }
      } else {
        show("\n" + T.crashed + m.message + "\n", "pg-err");
        setStatus(T.failedRun("-"), "bad");
      }
      stopRun();
      setBusy(false);
    };
    runner.postMessage({ wasm: wasm, input: input.value ? input.value.replace(/\n?$/, "\n") : "", name: fileName() + ".wasm" });
  }
  function stopRun() {
    if (runner) { runner.terminate(); runner = null; }
    stopBtn.disabled = true;
  }
  runBtn.addEventListener("click", compile);
  stopBtn.addEventListener("click", function () {
    if (!runner) return;
    stopRun();
    setBusy(false);
    setStatus(T.stopped);
  });
})();
