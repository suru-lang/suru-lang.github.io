English | [日本語](README_jp.md)

# suru-lang.github.io

The website of the する (suru) programming language: https://suru-lang.github.io/

Plain HTML and CSS, no build step. GitHub Pages serves the `main` branch as it is.

| Path | Page |
|---|---|
| `index.html` | Landing page (English, the source of truth) |
| `tutorial.html` | Tutorial (English) |
| `cheatsheet.html` | Cheat sheet: the whole language on one page (English) |
| `testing.html` | Testing: examples, test blocks, the 試験/ folder, `kumu 試験` and CI (English) |
| `finance.html` | Money and accounting: decimals, rounding, yen and tax, interest, business days, transfer names, check digits, audit log (English) |
| `browser.html` | In the browser: WebAssembly with kumu, model/update/draw, 【画面】, testing and publishing (English) |
| `examples.html` | Example programs (English) |
| `ohanashi/index.html` | Ohanashi (ohanashi-ollama): what the chat web app written in する can do, with screenshots (English) |
| `ohanashi.html` | How to use Ohanashi (ohanashi-ollama), the chat web app written in する (English) |
| `playground.html` | Playground: write and run する in the browser (English) |
| `compile.html` | Compile in the browser: make する into a WASI `.wasm`, run it and download it (English) |
| `ja/index.html`, `ja/tutorial.html`, `ja/cheatsheet.html`, `ja/testing.html`, `ja/finance.html`, `ja/browser.html`, `ja/examples.html`, `ja/ohanashi/index.html`, `ja/ohanashi.html`, `ja/playground.html`, `ja/compile.html` | Japanese translations |
| `apps/soroban/` | The soroban practice app: `soroban.wasm` built with `suruc --対象 browser` from `examples/ブラウザ/そろばん.suru` of the language repository, its loader `suru-browser.js` and the page |
| `assets/style.css` | Styles for every page |
| `assets/icon.svg`, `assets/apple-touch-icon.png` | Favicon and home-screen icon: the mascot するぞう (Suruzou) |
| `assets/ohanashi/` | Screenshots of Ohanashi for its page |
| `assets/suruzou.svg` | The mascot in the header |
| `assets/suruzou-body.svg` | The mascot's whole body, at the end of the landing page |
| `assets/site.js` | Syntax highlighting for `<pre class="suru">`, the “Try it” links to the playground, and the tutorial’s table of contents |
| `assets/playground.js`, `assets/playground-worker.js` | The playground: the page, and the worker that runs する |
| `assets/compile.js`, `assets/compile-worker.js`, `assets/compile-run-worker.js`, `assets/compile/` | Compile in the browser: the page, the worker that compiles, the worker that runs, and the compiler (`suru.wasm`, `wasm_exec.js`) |

English pages are the source of truth. When you change one, change its Japanese page in `ja/` the same way. The language switch in the top right links each page to its counterpart.

## Preview

```sh
python3 -m http.server 8000   # then open http://localhost:8000/
```

## Playground

`playground.html` runs the Python interpreter of する in the browser with [Pyodide](https://pyodide.org/), in a Web Worker, so the Stop button can end any program. The worker loads Pyodide from jsDelivr and installs the latest `suru-lang` from PyPI with micropip, so a new release of する reaches the playground without changing this site. Nothing runs on a server.

The C standard library is part of Pyodide, so 外部の「c」 and 「m」 (算術, 乱数, 時間, files in a temporary in-page file system) work. Processes, threads, signals, sockets and other C libraries do not. The samples in the menu are in `assets/playground.js`; a code window on the other pages gets a “Try it” link that opens its program in the playground (`#code=` and the program as UTF-8 in base64url), except blocks marked `data-check="no"`.

## Compile in the browser

`compile.html` compiles a する program to a WASI executable inside the browser. `assets/compile/suru.wasm` is the Go compiler of する built as WebAssembly; it makes LLVM IR. clang and wasm-ld for WebAssembly ([@yowasp/clang](https://www.npmjs.com/package/@yowasp/clang), from jsDelivr or unpkg) make the IR and the runtime library into a `.wasm`. The result runs in another worker with [browser_wasi_shim](https://github.com/bjorn3/browser_wasi_shim), so Stop does not throw away clang. The rules are in “Compiling inside the browser” of the language README.

After a release of する, rebuild the compiler in the language repository and copy it here (Go 1.24 or later; older Go has `wasm_exec.js` in `misc/wasm/`):

```sh
GOOS=js GOARCH=wasm go build -ldflags="-s -w" -o ../suru-lang.github.io/assets/compile/suru.wasm ./cmd/suru-wasm
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../suru-lang.github.io/assets/compile/
```

## Apps

`apps/` holds pages built from する programs with WebAssembly. To rebuild the soroban app after its source changes, run in the language repository (wasi-sdk is needed, see `browser.html`):

```sh
cp examples/ブラウザ/そろばん.suru /tmp/soroban.suru
suruc --対象 browser /tmp/soroban.suru     # makes soroban.wasm and suru-browser.js next to it
cp /tmp/soroban.wasm /tmp/suru-browser.js ../suru-lang.github.io/apps/soroban/
```

## Code examples

Every `<pre class="suru">` block followed by `<pre class="out">` should be the real output of the program. Check them against the language repository with:

```sh
python3 tools/check_examples.py --suru ../suru/suru.py
```

A block written as `<pre class="suru" data-check="no">` is skipped, for programs that need a library or a server that the check cannot provide (the chat example needs suru-lang/http and Ollama). Check those by hand.
