const ENGINES = {
  dagre: {
    exportName: "dagre_layout",
    title: "Sugiyama Hierarchical DAG Layout",
    desc: "DFS cycle breaking, longest-path layering with dummy vertices, 8-sweep barycenter crossing minimization, overlap-free TB/LR coordinates, and XML-escaped SVG output.",
    presets: [
      {
        label: "Pipeline + Cycle",
        value: JSON.stringify(
          {
            direction: "TB",
            nodeSep: 36,
            rankSep: 54,
            nodes: [
              { id: "parse", label: "Parse" },
              { id: "check", label: "Type Check" },
              { id: "lint", label: "Lint" },
              { id: "ir", label: "Optimize IR" },
              { id: "wasm", label: "Emit WASM" },
              { id: "verify", label: "Verify" },
            ],
            edges: [
              { from: "parse", to: "check" },
              { from: "parse", to: "lint" },
              { from: "check", to: "ir" },
              { from: "lint", to: "ir" },
              { from: "ir", to: "wasm" },
              { from: "ir", to: "verify" },
              { from: "parse", to: "verify", label: "span" },
              { from: "verify", to: "check", label: "retry" },
            ],
          },
          null,
          2
        ),
      },
      {
        label: "LR Microservices",
        value: JSON.stringify(
          {
            direction: "LR",
            nodes: [
              { id: "edge", label: "Edge Gateway" },
              { id: "auth", label: "Auth" },
              { id: "api", label: "Core API" },
              { id: "audit", label: "Audit Log" },
            ],
            edges: [
              { from: "edge", to: "auth" },
              { from: "edge", to: "api" },
              { from: "auth", to: "api" },
              { from: "api", to: "audit" },
            ],
          },
          null,
          2
        ),
      },
    ],
  },
  gha: {
    exportName: "gha_audit",
    title: "GitHub Actions Workflow Security (SARIF 2.1.0)",
    desc: "Detects untrusted ${{ }} shell interpolation, pull_request_target PR-head checkouts, unpinned action refs, write-all/missing permissions, and debug/cache hazards.",
    presets: [
      {
        label: "Vulnerable Workflow",
        value: [
          "name: Issue Triage",
          "on: pull_request_target",
          "permissions: write-all",
          "env:",
          "  ACTIONS_STEP_DEBUG: true",
          "jobs:",
          "  triage:",
          "    runs-on: ubuntu-latest",
          "    steps:",
          "      - name: Checkout PR",
          "        uses: actions/checkout@v4",
          "        with:",
          "          ref: ${{ github.event.pull_request.head.sha }}",
          "      - name: Comment",
          '        run: echo "${{ github.event.issue.title }}"',
        ].join("\n"),
      },
      {
        label: "Hardened SHA-Pinned",
        value: [
          "name: CI",
          "on:",
          "  push:",
          "    branches: [main]",
          "permissions:",
          "  contents: read",
          "jobs:",
          "  test:",
          "    runs-on: ubuntu-latest",
          "    steps:",
          "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7",
          "        with:",
          "          persist-credentials: false",
          "      - env:",
          "          TITLE: ${{ github.event.issue.title }}",
          '        run: echo "$TITLE"',
        ].join("\n"),
      },
    ],
  },
  redos: {
    exportName: "redos_analyze",
    title: "ReDoS Ambiguity & DFA Equivalence Analyzer",
    desc: "Compiles bounded ASCII regexes into Thompson NFAs, detects EDA (exponential) and IDA (polynomial) ambiguity with synthesized exploit witnesses, and checks R1 vs R2 language equivalence.",
    presets: [
      {
        label: "EDA (a+)+$",
        value: JSON.stringify({ pattern: "(a+)+$" }, null, 2),
      },
      {
        label: "IDA a+a+$",
        value: JSON.stringify({ pattern: "a+a+$" }, null, 2),
      },
      {
        label: "Safe Email Subset",
        value: JSON.stringify({ pattern: "^[a-z0-9]+@[a-z0-9]+\\.[a-z]{2,4}$" }, null, 2),
      },
      {
        label: "Equivalence Check",
        value: JSON.stringify({ pattern: "(a|b)*", compareTo: "[ab]*" }, null, 2),
      },
    ],
  },
  pubgrub: {
    exportName: "pubgrub_solve",
    title: "PubGrub CDCL Dependency Solver",
    desc: "SemVer interval-algebra PubGrub CDCL resolver parameterized over the pure RegistryCap algebraic effect, with post-solve verification and minimal contradiction derivation trees.",
    presets: [
      {
        label: "Backjump Diamond",
        value: JSON.stringify(
          {
            root: "app",
            rootVersion: "1.0.0",
            packages: {
              app: { "1.0.0": { foo: "^1.0.0", bar: "^1.0.0" } },
              foo: { "1.0.0": { baz: "^1.0.0" }, "1.2.0": { baz: "^2.0.0" } },
              bar: { "1.0.0": { baz: "^1.0.0" } },
              baz: { "1.0.0": {}, "1.1.0": {}, "2.0.0": {} },
            },
          },
          null,
          2
        ),
      },
      {
        label: "Unsatisfiable Conflict",
        value: JSON.stringify(
          {
            root: "app",
            rootVersion: "1.0.0",
            packages: {
              app: { "1.0.0": { a: "^1.0.0", b: "^1.0.0" } },
              a: { "1.0.0": { c: "^1.0.0" } },
              b: { "1.0.0": { c: "^2.0.0" } },
              c: { "1.0.0": {}, "2.0.0": {} },
            },
          },
          null,
          2
        ),
      },
    ],
  },
  wasm_audit: {
    exportName: "wasm_audit_module",
    title: "WebAssembly Binary & Capability Auditor",
    desc: "Bounds-checked LEB128 & section 0-12 parser, WASI/host import capability grader, linear memory risk check, and top-10 function byte-bloat attribution. Drop any local .wasm binary or pass hex/base64 JSON.",
    presets: [
      {
        label: "0-Import Minimal",
        value: JSON.stringify(
          { hex: "0061736d0100000001040160000003020100070701036e6f7000000a040102000b" },
          null,
          2
        ),
      },
      {
        label: "Truncated (Safe Err)",
        value: JSON.stringify({ hex: "0061736d01" }, null, 2),
      },
    ],
  },
  doctor: {
    exportName: "doctor_audit",
    title: "Blood Workspace & HOL Hygiene Auditor",
    desc: "Audits missing caps declarations, std.os.Libc bypasses, wildcard FFI symbols, toolchain mismatches, unpinned workflow tags, committed .wasm/.blood-db artifacts, and HOL Blood Scanner readiness.",
    presets: [
      {
        label: "HOL-Ready Workspace",
        value: JSON.stringify(
          {
            workspace: 'Workspace {\n  members: ["pkg/*", "examples"]\n  toolchain: "0.0.28"\n}\n',
            packages: [
              {
                path: "pkg/core/package.blood",
                content:
                  'Package {\n  name: "core"\n  caps: []\n  test_deps: [Dep { name: "verify", source: .Blood }]\n}\n',
              },
            ],
            workflows: [
              {
                path: ".github/workflows/blood-scan.yml",
                content: "steps:\n  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\n",
              },
            ],
            files: ["LICENSE", "SECURITY.md", ".github/workflows/blood-scan.yml"],
          },
          null,
          2
        ),
      },
      {
        label: "Policy Violations",
        value: JSON.stringify(
          {
            workspace: 'Workspace {\n  members: ["pkg/*"]\n  toolchain: "0.0.25"\n}\n',
            packages: [{ path: "pkg/bad/package.blood", content: 'Package {\n  name: "bad"\n  allow_ffi: true\n}\n' }],
            workflows: [{ path: ".github/workflows/ci.yml", content: "steps:\n  - uses: actions/checkout@v4\n" }],
            sources: [{ path: "pkg/bad/lib.blood", content: 'std.os.print("hi")\n' }],
            files: ["docs/app.wasm", ".blood-db/cache"],
          },
          null,
          2
        ),
      },
    ],
  },
};

const SAFE_SVG_TAGS = new Set(["svg", "defs", "marker", "path", "rect", "text", "g", "polyline", "line"]);
const SAFE_SVG_ATTRS = new Set([
  "xmlns",
  "viewbox",
  "width",
  "height",
  "x",
  "y",
  "rx",
  "ry",
  "d",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "marker-end",
  "id",
  "refx",
  "refy",
  "markerwidth",
  "markerheight",
  "orient",
  "text-anchor",
  "font-family",
  "font-size",
  "points",
]);

function collectLocalMarkerIds(root) {
  const ids = new Set();
  for (const marker of root.querySelectorAll("defs > marker[id]")) {
    const id = marker.getAttribute("id") || "";
    if (/^[A-Za-z0-9_-]+$/.test(id)) ids.add(id);
  }
  return ids;
}

function sanitizeSvgNode(node, allowedMarkers) {
  if (node.nodeType === Node.TEXT_NODE) {
    return document.createTextNode(node.nodeValue || "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const tag = node.tagName.toLowerCase();
  if (!SAFE_SVG_TAGS.has(tag)) return null;
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const attr of node.attributes) {
    const k = attr.name.toLowerCase();
    if (!SAFE_SVG_ATTRS.has(k)) continue;
    const v = attr.value.trim();
    if (/javascript:|data:/i.test(v)) continue;
    if (k === "marker-end") {
      const m = /^url\(#([A-Za-z0-9_-]+)\)$/.exec(v);
      if (!m || !allowedMarkers.has(m[1])) continue;
    } else if (/url\s*\(/i.test(v)) {
      continue;
    }
    el.setAttribute(attr.name, v);
  }
  for (const child of node.childNodes) {
    const clean = sanitizeSvgNode(child, allowedMarkers);
    if (clean) el.appendChild(clean);
  }
  return el;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

const elStatus = document.getElementById("wasm-status");
const elTitle = document.getElementById("engine-title");
const elDesc = document.getElementById("engine-desc");
const elPresets = document.getElementById("preset-bar");
const elDropZone = document.getElementById("drop-zone");
const elFileInput = document.getElementById("wasm-file-input");
const elSelfAudit = document.getElementById("self-audit-btn");
const elInput = document.getElementById("input-area");
const elInputMeta = document.getElementById("input-meta");
const elRunBtn = document.getElementById("run-btn");
const elClearBtn = document.getElementById("clear-btn");
const elRunTiming = document.getElementById("run-timing");
const elBadge = document.getElementById("result-badge");
const elCopyBtn = document.getElementById("copy-btn");
const elSvgPreview = document.getElementById("svg-preview");
const elOutput = document.getElementById("output-area");
const elThemeToggle = document.getElementById("theme-toggle");
const elBrandLogo = document.getElementById("brand-logo");

let wasmInst = null;
let wasmBytesRaw = null;
let loadedBinaryBytes = null;
let activeEngine = "dagre";
let lastOutputJson = "";

function setStatus(el, text, cls = "") {
  el.textContent = text;
  el.className = cls ? `status-pill ${cls}` : "status-pill";
}

function updateInputMeta() {
  const bytes = enc.encode(elInput.value).length;
  elInputMeta.textContent = `${bytes.toLocaleString()} B`;
}

function invokeWasm(exportName, inputBytes) {
  if (!wasmInst) throw new Error("WASM module is still loading.");
  const { memory, blood_alloc, blood_free } = wasmInst.exports;
  const fn = wasmInst.exports[exportName];
  const inLen = inputBytes.length;
  const inPtr = blood_alloc(inLen || 1, 16) >>> 0;
  if (inLen > 0) {
    new Uint8Array(memory.buffer).set(inputBytes, inPtr);
  }
  let outCap = Math.max(4096, inLen * 2);
  let outPtr = blood_alloc(outCap, 16) >>> 0;
  const t0 = performance.now();
  let n = fn(inPtr, inLen, outPtr, outCap);
  if (n < 0) {
    blood_free(outPtr, outCap);
    outCap = -n + 64;
    outPtr = blood_alloc(outCap, 16) >>> 0;
    n = fn(inPtr, inLen, outPtr, outCap);
  }
  const dtUs = (performance.now() - t0) * 1000;
  const text = n > 0 ? dec.decode(new Uint8Array(memory.buffer, outPtr, n)) : "";
  blood_free(inPtr, inLen || 1);
  blood_free(outPtr, outCap);
  if (!text) {
    throw new Error(`WASM export ${exportName} returned empty output (code ${n}).`);
  }
  return { parsed: JSON.parse(text), dtUs };
}

function renderResult(engineKey, parsed, dtUs) {
  lastOutputJson = JSON.stringify(parsed, null, 2);
  elOutput.textContent = lastOutputJson;
  elRunTiming.textContent = `${dtUs.toFixed(1)} µs`;

  if (engineKey === "dagre" && parsed.ok && typeof parsed.svg === "string") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(parsed.svg, "image/svg+xml");
    const root = doc.documentElement;
    if (root && root.tagName.toLowerCase() === "svg") {
      const allowedMarkers = collectLocalMarkerIds(root);
      const cleanSvg = sanitizeSvgNode(root, allowedMarkers);
      if (cleanSvg) {
        elSvgPreview.replaceChildren(cleanSvg);
        elSvgPreview.hidden = false;
      } else {
        elSvgPreview.hidden = true;
      }
    } else {
      elSvgPreview.hidden = true;
    }
  } else {
    elSvgPreview.replaceChildren();
    elSvgPreview.hidden = true;
  }

  const isOk = engineKey === "gha" ? Boolean(parsed.properties?.ok) : Boolean(parsed.ok);
  if (!isOk) {
    const label = engineKey === "pubgrub" && parsed.status === "limit_exceeded" ? "Limit exceeded" : "Error";
    setStatus(elBadge, label, "err");
  } else if (engineKey === "gha") {
    const summary = parsed.properties?.summary || {};
    const errN = summary.error || 0;
    const warnN = summary.warning || 0;
    setStatus(elBadge, errN > 0 ? `${errN} errors` : warnN > 0 ? `${warnN} warnings` : "Clean", errN > 0 ? "err" : warnN > 0 ? "warn" : "ok");
  } else if (engineKey === "redos") {
    if (parsed.inconclusive || parsed.status === "inconclusive") {
      setStatus(elBadge, "Inconclusive", "warn");
    } else {
      setStatus(elBadge, parsed.vulnerable ? parsed.ambiguity : "Linear O(n)", parsed.vulnerable ? "err" : "ok");
    }
  } else if (engineKey === "pubgrub") {
    setStatus(elBadge, parsed.satisfiable ? "Satisfiable" : "Unsatisfiable", parsed.satisfiable ? "ok" : "warn");
  } else if (engineKey === "wasm_audit") {
    setStatus(elBadge, `Grade ${parsed.grade}`, parsed.grade === "A" ? "ok" : parsed.grade === "B" ? "warn" : "err");
  } else if (engineKey === "doctor") {
    setStatus(elBadge, `Score ${parsed.score}/100`, parsed.holReady ? "ok" : "err");
  } else {
    setStatus(elBadge, `${parsed.layers} layers`, "ok");
  }
}

function runRawBytes(rawBytes) {
  const cfg = ENGINES[activeEngine];
  try {
    const { parsed, dtUs } = invokeWasm(cfg.exportName, rawBytes);
    renderResult(activeEngine, parsed, dtUs);
  } catch (err) {
    setStatus(elBadge, "Failed", "err");
    elOutput.textContent = String(err.message || err);
    elSvgPreview.hidden = true;
  }
}

function runCurrent() {
  if (activeEngine === "wasm_audit" && loadedBinaryBytes) {
    runRawBytes(loadedBinaryBytes);
    return;
  }
  runRawBytes(enc.encode(elInput.value));
}

function selectEngine(key) {
  activeEngine = key;
  loadedBinaryBytes = null;
  const cfg = ENGINES[key];
  const elPanel = document.getElementById("engine-panel");
  for (const btn of document.querySelectorAll(".tab")) {
    const isAct = btn.dataset.engine === key;
    btn.classList.toggle("active", isAct);
    btn.setAttribute("aria-selected", isAct ? "true" : "false");
    btn.setAttribute("tabindex", isAct ? "0" : "-1");
    if (isAct && elPanel) {
      elPanel.setAttribute("aria-labelledby", btn.id);
    }
  }
  elTitle.textContent = cfg.title;
  elDesc.textContent = cfg.desc;
  elDropZone.hidden = key !== "wasm_audit";

  elPresets.replaceChildren();
  for (const preset of cfg.presets) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-secondary";
    b.textContent = preset.label;
    b.addEventListener("click", () => {
      loadedBinaryBytes = null;
      elInput.value = preset.value;
      updateInputMeta();
      if (wasmInst) runCurrent();
    });
    elPresets.appendChild(b);
  }

  elInput.value = cfg.presets[0].value;
  updateInputMeta();
  if (wasmInst) runCurrent();
}

const tabButtons = [...document.querySelectorAll(".tab")];
for (let i = 0; i < tabButtons.length; i++) {
  const btn = tabButtons[i];
  btn.addEventListener("click", () => selectEngine(btn.dataset.engine));
  btn.addEventListener("keydown", (ev) => {
    let targetIdx = -1;
    if (ev.key === "ArrowRight") targetIdx = (i + 1) % tabButtons.length;
    else if (ev.key === "ArrowLeft") targetIdx = (i - 1 + tabButtons.length) % tabButtons.length;
    else if (ev.key === "Home") targetIdx = 0;
    else if (ev.key === "End") targetIdx = tabButtons.length - 1;
    if (targetIdx >= 0) {
      ev.preventDefault();
      tabButtons[targetIdx].focus();
      selectEngine(tabButtons[targetIdx].dataset.engine);
    }
  });
}

elInput.addEventListener("input", () => {
  loadedBinaryBytes = null;
  updateInputMeta();
});
elRunBtn.addEventListener("click", runCurrent);
elClearBtn.addEventListener("click", () => {
  loadedBinaryBytes = null;
  elInput.value = "";
  updateInputMeta();
  elOutput.textContent = "";
  elSvgPreview.replaceChildren();
  elSvgPreview.hidden = true;
  setStatus(elBadge, "Cleared", "");
});

elCopyBtn.addEventListener("click", async () => {
  if (!lastOutputJson) return;
  try {
    await navigator.clipboard.writeText(lastOutputJson);
    elCopyBtn.textContent = "Copied";
    setTimeout(() => {
      elCopyBtn.textContent = "Copy JSON";
    }, 1200);
  } catch {
    elCopyBtn.textContent = "Select & Copy";
  }
});

elThemeToggle.addEventListener("click", () => {
  const root = document.documentElement;
  const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
  root.setAttribute("data-theme", next);
  elThemeToggle.textContent = next === "dark" ? "Light mode" : "Dark mode";
  elBrandLogo.src = next === "dark" ? "assets/logo-dark.svg" : "assets/logo-light.svg";
});

elSelfAudit.addEventListener("click", () => {
  if (wasmBytesRaw) {
    loadedBinaryBytes = wasmBytesRaw;
    elInput.value = `(Auditing live ./blood_dev_engines.wasm — ${wasmBytesRaw.length.toLocaleString()} raw bytes)`;
    elInputMeta.textContent = `${wasmBytesRaw.length.toLocaleString()} B`;
    runRawBytes(wasmBytesRaw);
  }
});

elFileInput.addEventListener("change", async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  const buf = new Uint8Array(await file.arrayBuffer());
  loadedBinaryBytes = buf;
  elInput.value = `(Loaded local binary: ${file.name} — ${buf.length.toLocaleString()} bytes)`;
  elInputMeta.textContent = `${buf.length.toLocaleString()} B`;
  runRawBytes(buf);
});

elDropZone.addEventListener("dragover", (ev) => {
  ev.preventDefault();
  elDropZone.classList.add("drag-over");
});
elDropZone.addEventListener("dragleave", () => {
  elDropZone.classList.remove("drag-over");
});
elDropZone.addEventListener("drop", async (ev) => {
  ev.preventDefault();
  elDropZone.classList.remove("drag-over");
  const file = ev.dataTransfer?.files?.[0];
  if (!file) return;
  const buf = new Uint8Array(await file.arrayBuffer());
  loadedBinaryBytes = buf;
  elInput.value = `(Dropped binary: ${file.name} — ${buf.length.toLocaleString()} bytes)`;
  elInputMeta.textContent = `${buf.length.toLocaleString()} B`;
  runRawBytes(buf);
});

async function boot() {
  selectEngine("dagre");
  try {
    const resp = await fetch("./blood_dev_engines.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ./blood_dev_engines.wasm`);
    wasmBytesRaw = new Uint8Array(await resp.arrayBuffer());
    const mod = await WebAssembly.compile(wasmBytesRaw);
    const imports = WebAssembly.Module.imports(mod);
    if (imports.length !== 0) {
      throw new Error(`Expected 0 imports, found ${imports.length}`);
    }
    wasmInst = await WebAssembly.instantiate(mod, {});
    wasmInst.exports.__wasm_call_ctors?.();
    setStatus(elStatus, `WASM Ready · 0 imports`, "ok");
    runCurrent();
  } catch (err) {
    setStatus(elStatus, "WASM Unavailable", "warn");
    elOutput.textContent = `Could not load ./blood_dev_engines.wasm (${err.message}). Build fresh in CI/Pages or serve from a local server after copying .blood-db/blood_dev_engines.wasm into _site/.`;
  }
}

boot();
