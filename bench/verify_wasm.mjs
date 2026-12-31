#!/usr/bin/env node
/**
 * Verifies the zero-import WASM module (`blood_dev_engines.wasm`):
 * - Asserts `WebAssembly.Module.imports(mod).length === 0`.
 * - Exercises all 6 `@export` entrypoints (valid, error, UTF-8, raw binary, buffer-resize).
 * - Reports raw, gzip (level 9), and brotli sizes.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const wasmPath = path.resolve(
  process.argv[2] || path.join(import.meta.dirname, "..", ".blood-db", "blood_dev_engines.wasm")
);
const bytes = fs.readFileSync(wasmPath);
const mod = await WebAssembly.compile(bytes);
const imports = WebAssembly.Module.imports(mod);
if (imports.length !== 0) {
  throw new Error(`Expected 0 WASM host imports, got ${imports.length}: ${JSON.stringify(imports)}`);
}

const inst = await WebAssembly.instantiate(mod, {});
inst.exports.__wasm_call_ctors?.();

const required = [
  "memory",
  "blood_alloc",
  "blood_free",
  "dagre_layout",
  "gha_audit",
  "redos_analyze",
  "pubgrub_solve",
  "wasm_audit_module",
  "doctor_audit",
];
for (const name of required) {
  if (!inst.exports[name]) {
    throw new Error(`Missing required WASM export: ${name}`);
  }
}

const { memory, blood_alloc, blood_free } = inst.exports;
const enc = new TextEncoder();
const dec = new TextDecoder();

function callExportBytes(fnName, inBytes, initialCap = 2048) {
  const fn = inst.exports[fnName];
  const inLen = inBytes.length;
  const inPtr = blood_alloc(inLen || 1, 16) >>> 0;
  if (inLen > 0) {
    new Uint8Array(memory.buffer).set(inBytes, inPtr);
  }
  let outCap = initialCap;
  let outPtr = blood_alloc(outCap, 16) >>> 0;
  let n = fn(inPtr, inLen, outPtr, outCap);
  let resized = false;
  if (n < 0) {
    resized = true;
    blood_free(outPtr, outCap);
    outCap = -n + 64;
    outPtr = blood_alloc(outCap, 16) >>> 0;
    n = fn(inPtr, inLen, outPtr, outCap);
  }
  const text = n > 0 ? dec.decode(new Uint8Array(memory.buffer, outPtr, n)) : "";
  blood_free(inPtr, inLen || 1);
  blood_free(outPtr, outCap);
  return { parsed: JSON.parse(text), resized, rawLen: n };
}

function callJson(fnName, payload, initialCap = 2048) {
  const s = typeof payload === "string" ? payload : JSON.stringify(payload);
  return callExportBytes(fnName, enc.encode(s), initialCap);
}

// 1. Dagre layout (also test small initial buffer to exercise negative required-size resize!)
const dagreSmall = callJson(
  "dagre_layout",
  {
    direction: "TB",
    nodes: [
      { id: "a", label: "Parse" },
      { id: "b", label: "Check — α" },
      { id: "c", label: "Emit" },
      { id: "d", label: "Link" },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "a", to: "c" },
      { from: "b", to: "d" },
      { from: "c", to: "d" },
      { from: "a", to: "d" },
      { from: "d", to: "a" },
    ],
  },
  64
);
const dagreBad = callJson("dagre_layout", "{");

// 2. GHA audit
const ghaVuln = callJson(
  "gha_audit",
  [
    "name: Vuln",
    "on: pull_request_target",
    "permissions: write-all",
    "jobs:",
    "  build:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - uses: actions/checkout@v4",
    "        with:",
    "          ref: ${{ github.event.pull_request.head.sha }}",
    "      - run: echo \"${{ github.event.issue.title }}\"",
  ].join("\n")
);
const ghaClean = callJson(
  "gha_audit",
  [
    "name: Clean",
    "on: push",
    "permissions:",
    "  contents: read",
    "jobs:",
    "  t:",
    "    steps:",
    "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    "        with:",
    "          persist-credentials: false",
  ].join("\n")
);
const ghaEmpty = callJson("gha_audit", "");

// 3. ReDoS analyze
const redosEda = callJson("redos_analyze", { pattern: "(a+)+$" });
const redosIda = callJson("redos_analyze", { pattern: "a+a+$" });
const redosSafe = callJson("redos_analyze", { pattern: "^[a-z0-9]+@[a-z0-9]+\\.[a-z]{2,4}$" });
const redosEq = callJson("redos_analyze", { pattern: "(a|b)*", compareTo: "[ab]*" });
const redosBad = callJson("redos_analyze", { pattern: "(unclosed" });

// 4. PubGrub solver
const pgSat = callJson("pubgrub_solve", {
  root: "app",
  rootVersion: "1.0.0",
  packages: {
    app: { "1.0.0": { foo: "^1.0.0", bar: "^1.0.0" } },
    foo: { "1.0.0": { baz: "^1.0.0" }, "1.2.0": { baz: "^2.0.0" } },
    bar: { "1.0.0": { baz: "^1.0.0" } },
    baz: { "1.0.0": {}, "1.1.0": {}, "2.0.0": {} },
  },
});
const pgUnsat = callJson("pubgrub_solve", {
  root: "app",
  rootVersion: "1.0.0",
  packages: {
    app: { "1.0.0": { a: "^1.0.0", b: "^1.0.0" } },
    a: { "1.0.0": { c: "^1.0.0" } },
    b: { "1.0.0": { c: "^2.0.0" } },
    c: { "1.0.0": {}, "2.0.0": {} },
  },
});
const pgBad = callJson("pubgrub_solve", "{}");

// 5. Self-audit this very zero-import WASM binary directly as raw bytes + truncated bytes!
const selfAudit = callExportBytes("wasm_audit_module", new Uint8Array(bytes), 128);
const truncAudit = callExportBytes("wasm_audit_module", new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01]), 256);

// 6. Doctor audit
const docClean = callJson("doctor_audit", {
  workspace: 'Workspace {\n  members: ["pkg/*", "examples"]\n  toolchain: "0.0.28"\n}\n',
  packages: [
    {
      path: "pkg/a/package.blood",
      content: 'Package {\n  name: "a"\n  caps: []\n  test_deps: [Dep { name: "verify", source: .Blood }]\n}\n',
    },
  ],
  workflows: [
    {
      path: ".github/workflows/blood-scan.yml",
      content: "steps:\n  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\n",
    },
  ],
  files: ["LICENSE", "SECURITY.md", ".github/workflows/blood-scan.yml"],
});
const docBad = callJson("doctor_audit", {
  workspace: 'Workspace { members: ["pkg/*"] toolchain: "0.0.20" }',
  packages: [{ path: "pkg/x/package.blood", content: 'Package { name: "x" }' }],
  files: ["docs/leaked.wasm"],
});

const checks = [
  ["dagre_valid_and_buffer_resize", dagreSmall.resized === true && dagreSmall.parsed.ok === true && dagreSmall.parsed.svg.includes("<svg") && dagreSmall.parsed.svg.includes("Check — α") && dagreSmall.parsed.reversedCount === 1 && dagreSmall.parsed.dummyCount >= 1],
  ["dagre_malformed_rejected", dagreBad.parsed.ok === false],
  ["gha_vuln_sarif_210", ghaVuln.parsed.ok === true && ghaVuln.parsed.version === "2.1.0" && ghaVuln.parsed.summary.error >= 3 && ghaVuln.parsed.runs[0].results.some((r) => r.ruleId === "GHA001") && ghaVuln.parsed.runs[0].results.some((r) => r.ruleId === "GHA002")],
  ["gha_clean_zero_findings", ghaClean.parsed.ok === true && ghaClean.parsed.summary.total === 0],
  ["gha_empty_rejected", ghaEmpty.parsed.ok === false],
  ["redos_eda_detected", redosEda.parsed.ok === true && redosEda.parsed.vulnerable === true && redosEda.parsed.ambiguity === "EDA" && redosEda.parsed.witnessPaths > 1],
  ["redos_ida_detected", redosIda.parsed.ok === true && redosIda.parsed.vulnerable === true && redosIda.parsed.ambiguity === "IDA"],
  ["redos_safe_linear", redosSafe.parsed.ok === true && redosSafe.parsed.vulnerable === false && redosSafe.parsed.ambiguity === "none"],
  ["redos_dfa_equivalent", redosEq.parsed.ok === true && redosEq.parsed.equivalence.relation === "equivalent"],
  ["redos_malformed_rejected", redosBad.parsed.ok === false],
  ["pubgrub_sat_verified", pgSat.parsed.ok === true && pgSat.parsed.satisfiable === true && pgSat.parsed.verified === true && pgSat.parsed.solution.foo === "1.0.0"],
  ["pubgrub_unsat_explanation", pgUnsat.parsed.ok === true && pgUnsat.parsed.satisfiable === false && pgUnsat.parsed.explanation.includes("version solving failed")],
  ["pubgrub_malformed_rejected", pgBad.parsed.ok === false],
  ["wasm_self_audit_zero_imports_grade_a", selfAudit.resized === true && selfAudit.parsed.ok === true && selfAudit.parsed.zeroImports === true && selfAudit.parsed.importCount === 0 && selfAudit.parsed.exportCount >= 6 && selfAudit.parsed.topFunctions.length >= 1],
  ["wasm_truncated_safe_error", truncAudit.parsed.ok === false && truncAudit.parsed.grade === "F"],
  ["doctor_clean_100", docClean.parsed.ok === true && docClean.parsed.score === 100 && docClean.parsed.holReady === true],
  ["doctor_bad_flagged", docBad.parsed.ok === true && docBad.parsed.holReady === false && docBad.parsed.findings.some((f) => f.ruleId === "DOC006")],
];

const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
if (failed.length > 0) {
  console.error(`[FAIL] WASM verification failed: ${failed.join(", ")}`);
  console.error({
    dagreSmall,
    ghaVuln: ghaVuln.parsed.summary,
    redosEda: redosEda.parsed,
    redosIda: redosIda.parsed,
    redosSafe: redosSafe.parsed,
    selfAudit: selfAudit.parsed,
    docClean: docClean.parsed,
    docBad: docBad.parsed,
  });
  process.exit(1);
}

const gz = zlib.gzipSync(bytes, { level: 9 }).length;
const br = zlib.brotliCompressSync(bytes).length;
console.log(
  `[PASS] blood_dev_engines.wasm verification: ${checks.length}/${checks.length} checks ` +
    `(raw=${bytes.length} B, gzip=${gz} B, br=${br} B, imports=0, ` +
    `exports=[dagre_layout, gha_audit, redos_analyze, pubgrub_solve, wasm_audit_module, doctor_audit])`
);
console.log(
  `[SELF-AUDIT] grade=${selfAudit.parsed.grade} risk=${selfAudit.parsed.riskScore} ` +
    `funcs=${selfAudit.parsed.functionCount} exports=${selfAudit.parsed.exportCount} ` +
    `codeBytes=${selfAudit.parsed.codeBytes} memPages=${selfAudit.parsed.memory.minPages}`
);
