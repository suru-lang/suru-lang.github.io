// する (suru) — compile in the browser: the worker that compiles.
// 1. The Go compiler of する, built as WebAssembly (compile/suru.wasm), makes LLVM IR.
// 2. clang and wasm-ld built as WebAssembly (@yowasp/clang) make the IR and the runtime library
//    (suru_rt.c, carried inside suru.wasm) into a WASI executable (.wasm).
// The compiler is rebuilt from suru-lang/suru with: GOOS=js GOARCH=wasm go build -o suru.wasm ./cmd/suru-wasm
"use strict";

const CLANG = "@yowasp/clang@22.0.0-git20695-13/gen/bundle.js";
const CDNS = ["https://cdn.jsdelivr.net/npm/", "https://unpkg.com/"];
// setjmp/longjmp (試行する) use the new form of WebAssembly exceptions, the same as wasmtime and browsers read
const FLAGS = ["--target=wasm32-wasip1", "-O2", "-w", "-mllvm", "-wasm-enable-sjlj", "-mllvm", "-wasm-use-legacy-eh=false"];
const LINK = ["-lwasi-emulated-signal", "-lsetjmp", "-Wl,-z,stack-size=16777216", "-Wl,--strip-debug"];

let lang = "en";
const T = {
  en: {
    compiler: "Loading the compiler…",
    clang: "Loading clang (about 30 MB, the first time only)…",
    runtime: "Compiling the runtime library (the first time only)…",
    ir: "Making LLVM IR…",
    link: "Making WebAssembly with clang…",
    missing: (names) => "This program uses C functions that WASI (browsers and wasmtime) does not have: " + names.join(", ") +
      "\nProcesses, signals, dynamic linking and networking cannot be used in WebAssembly yet.",
    cstruct: "Programs that pass C structs by value cannot be compiled in the browser yet.",
    clangFailed: "Could not load clang. Check your network and try again.",
  },
  ja: {
    compiler: "コンパイラを読み込んでいます…",
    clang: "clang(約 30MB、初めの1回だけ)を読み込んでいます…",
    runtime: "実行時ライブラリをコンパイルしています(初めの1回だけ)…",
    ir: "LLVM IR にしています…",
    link: "clang で WebAssembly にしています…",
    missing: (names) => "WASI(ブラウザや wasmtime)には無い C の関数を使っています: " + names.join("・") +
      "\nプロセス・シグナル・動的リンク・通信は、WebAssembly ではまだ使えません。",
    cstruct: "C構造体を値で渡すプログラムは、まだブラウザの中ではコンパイルできません。",
    clangFailed: "clang を読み込めませんでした。ネットワークを確かめて、もう一度試してください。",
  },
};
const t = () => T[lang];
const say = (text) => postMessage({ type: "progress", text });

let compiler = null;
async function loadCompiler() {
  importScripts("compile/wasm_exec.js");
  const go = new self.Go();
  const resp = await fetch("compile/suru.wasm");
  const { instance } = await WebAssembly.instantiate(await resp.arrayBuffer(), go.importObject);
  go.run(instance);
}

// clang and its runtime-library object, kept for the next compile
let runClang = null, runtimeObject = null;
async function clang(args, files) {
  let err = "";
  const dec = new TextDecoder();
  try {
    return await runClang(["clang", ...args], files, { stderr: (b) => { if (b) err += dec.decode(b, { stream: true }); } });
  } catch (e) {
    const text = (err || (e && e.message) || String(e)).trim();
    const missing = [...new Set([...text.matchAll(/undefined symbol: (\S+)/g)].map((m) => m[1]))];
    throw new Error(missing.length ? t().missing(missing) : text);
  }
}
async function prepareClang() {
  if (runtimeObject) return;
  let last = null;
  for (const cdn of CDNS) {
    try {
      say(t().clang);
      runClang = (await import(cdn + CLANG)).runClang;
      say(t().runtime);
      const out = await clang([...FLAGS, "-D_WASI_EMULATED_SIGNAL", "-D_WASI_EMULATED_PTHREAD", "-c", "suru_rt.c", "-o", "rt.o"],
        { "suru_rt.c": self.suruRuntimeSource });
      runtimeObject = out["rt.o"];
      return;
    } catch (e) {
      last = e;
      runClang = null;
    }
  }
  throw new Error(t().clangFailed + (last ? "\n" + (last.message || last) : ""));
}

onmessage = async (ev) => {
  const { source, name } = ev.data;
  lang = ev.data.lang === "ja" ? "ja" : "en";
  try {
    if (!compiler) { say(t().compiler); compiler = loadCompiler(); }
    await compiler;
    say(t().ir);
    const t0 = performance.now();
    const r = self.suruCompile(source, name);
    if (r.error) { postMessage({ type: "error", message: r.error, json: r.json }); return; }
    if (r.cshim) { postMessage({ type: "error", message: t().cstruct }); return; }
    await prepareClang();
    say(t().link);
    const out = await clang([...FLAGS, "prog.ll", "rt.o", "-o", "prog.wasm", ...LINK], { "prog.ll": r.ir, "rt.o": runtimeObject });
    const wasm = out["prog.wasm"];
    postMessage({ type: "done", wasm, ms: performance.now() - t0 }, [wasm.buffer]);
  } catch (e) {
    postMessage({ type: "error", message: (e && e.message) || String(e) });
  }
};
