// する (suru) — compile in the browser: the worker that runs a compiled .wasm (a WASI executable).
// It is a worker of its own, so Stop can end the program without throwing away the compiler and clang.
"use strict";

const SHIM = "@bjorn3/browser_wasi_shim@0.4.2/dist/index.js";
const CDNS = ["https://cdn.jsdelivr.net/npm/", "https://unpkg.com/"];

async function loadShim() {
  let last = null;
  for (const cdn of CDNS) {
    try { return await import(cdn + SHIM); } catch (e) { last = e; }
  }
  throw last;
}

onmessage = async (ev) => {
  const { wasm, input, name } = ev.data;
  try {
    const { WASI, File, OpenFile, ConsoleStdout, PreopenDirectory } = await loadShim();
    // Send text as it comes (a prompt without a newline shows at once)
    const out = (stream) => {
      const dec = new TextDecoder("utf-8", { fatal: false });
      return new ConsoleStdout((bytes) => postMessage({ type: "text", stream, text: dec.decode(bytes, { stream: true }) }));
    };
    const fds = [
      new OpenFile(new File(new TextEncoder().encode(input || ""))),
      out("out"),
      out("err"),
      new PreopenDirectory(".", new Map()),
    ];
    const wasi = new WASI([name], [], fds, { debug: false });
    const { instance } = await WebAssembly.instantiate(wasm, { wasi_snapshot_preview1: wasi.wasiImport });
    const code = wasi.start(instance);
    postMessage({ type: "exit", code });
  } catch (e) {
    postMessage({ type: "crash", message: (e && e.message) || String(e) });
  }
};
