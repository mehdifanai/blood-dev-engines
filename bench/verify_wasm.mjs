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
const ghaSafeDash = callJson(
  "gha_audit",
  [
    "name: SafeDash",
    "on: push",
    "permissions:",
    "  contents: read",
    "jobs:",
    "  t:",
    "    steps:",
    "      - run: |",
    '          echo "$TITLE"',
    "        env:",
    "          TITLE: ${{ github.event.issue.title }}",
  ].join("\n")
);
const ghaFlowWith = callJson(
  "gha_audit",
  [
    "name: FlowWith",
    "on: pull_request_target",
    "permissions:",
    "  contents: read",
    "jobs:",
    "  t:",
    "    steps:",
    "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    '        with: { ref: "${{ github.event.pull_request.head.sha }}", persist-credentials: false }',
  ].join("\n")
);
const ghaFlowEscaped = callJson(
  "gha_audit",
  [
    "name: FlowWithEsc",
    "on: pull_request_target",
    "permissions:",
    "  contents: read",
    "jobs:",
    "  t:",
    "    steps:",
    "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    '        with: { label: "a\\"b,c # not comment", ref: "${{ github.event.pull_request.head.sha }}", persist-credentials: false }',
  ].join("\n")
);
const ghaEmpty = callJson("gha_audit", "");

// 3. ReDoS analyze
const redosEda = callJson("redos_analyze", { pattern: "(a+)+$" });
const redosIda = callJson("redos_analyze", { pattern: "a+a+$" });
const redosSafe = callJson("redos_analyze", { pattern: "^[a-z0-9]+@[a-z0-9]+\\.[a-z]{2,4}$" });
const redosEq = callJson("redos_analyze", { pattern: "(a|b)*", compareTo: "[ab]*" });
const redos40_50 = callJson("redos_analyze", { pattern: "a{1,40}", compareTo: "a{1,50}" });
const redos33_35 = callJson("redos_analyze", { pattern: "a{33,35}" });
const redosAlt7 = callJson("redos_analyze", { pattern: "^(abcdefg|abcdefg)+$" });
const redosIda4 = callJson("redos_analyze", { pattern: "(abcd)+.*(abcd)+" });
const redosLin7 = callJson("redos_analyze", { pattern: "^(abcdefg)+$" });
const redosIda8 = callJson("redos_analyze", { pattern: "(abcdefgh)+.*(abcdefgh)+" });
const redosIda13 = callJson("redos_analyze", { pattern: "(abcdefghijklm)+.*(abcdefghijklm)+" });
const redosPref65 = callJson("redos_analyze", { pattern: "x{65}(a+)+$" });
const redosInconc = callJson("redos_analyze", { pattern: "^(abcdefghijklmnopqrstuvwxyz|abcdefghijklmnopqrstuvwxyz)+$" });
const redosWordB = callJson("redos_analyze", { pattern: "\\bfoo\\b" });
const redosBad = callJson("redos_analyze", { pattern: "(unclosed" });
const redosSafeDashD = callJson("redos_analyze", { pattern: "^.*-\\d+$" });
const redosSafeDotAz = callJson("redos_analyze", { pattern: "^.*\\.[a-z]+$" });
const redosSafeSlash = callJson("redos_analyze", { pattern: "^.*/[^/]+$" });
const redosSafeDomain = callJson("redos_analyze", { pattern: "^[\\w.-]+\\.[a-z]{2,}$" });
const redosSafeEmailDot = callJson("redos_analyze", { pattern: "^[a-z0-9.]+@[a-z0-9.]+\\.[a-z]+$" });
const redosHiddenIda1 = callJson("redos_analyze", { pattern: "^.*-\\d+x\\d+\\d+$" });
const redosHiddenIda2 = callJson("redos_analyze", { pattern: "^.*-\\d+(ab)+(ab)+$" });
const redosEqDashD = callJson("redos_analyze", { pattern: "^.*-\\d+$", compareTo: "^.*$" });
const redosEqTrunc = callJson("redos_analyze", { pattern: "a|(b|c)*b(b|c){8}d", compareTo: "a|e|(b|c)*b(b|c){8}" });
const redosCyc12 = callJson("redos_analyze", { pattern: "a+(aa)+$" });
const redosCyc23 = callJson("redos_analyze", { pattern: "^(aa)+(aaa)+$" });
const redosNonOverCyc = callJson("redos_analyze", { pattern: "^.*-(aa)+$" });
const redosBridge3Aa = callJson("redos_analyze", { pattern: "^(aa)+aa(aa)+$" });
const redosBridge3Ab = callJson("redos_analyze", { pattern: "^(ab)+ab(ab)+$" });
const redosBridge5Ab = callJson("redos_analyze", { pattern: "^(ab)+ababab(ab)+$" });
const redosTabCyc = callJson("redos_analyze", { pattern: "^\\t+(\\t\\t)+$" });
const redosTab23Cyc = callJson("redos_analyze", { pattern: "^(\\t\\t)+(\\t\\t\\t)+$" });
const redosWsCyc = callJson("redos_analyze", { pattern: "^\\s+(\\s\\s)+$" });
const redosEda256 = callJson("redos_analyze", { pattern: "a".repeat(120) + "(a+)+$" });
const redosCyc272 = callJson("redos_analyze", { pattern: "a".repeat(130) + "(ab)+$" });
const redosMcAbC = callJson("redos_analyze", { pattern: "^.*ab.*c$" });
const redosMcFooBar = callJson("redos_analyze", { pattern: "^.*foo.*bar$" });
const redosMcId = callJson("redos_analyze", { pattern: "^.*id=.*;$" });
const redosMcAngle = callJson("redos_analyze", { pattern: "^.*<a.*>$" });
const redosMcComma = callJson("redos_analyze", { pattern: "^.*, .*x$" });
const redosMcAbAb = callJson("redos_analyze", { pattern: "^.*ab.*ab.*$" });
const redosSharedBridgeAb = callJson("redos_analyze", { pattern: "^.*(?:-|ab)[ab]+$" });
const redosSharedBridgeA = callJson("redos_analyze", { pattern: "^.*(?:-|a)a+$" });
const redosAltBridgeAbc = callJson("redos_analyze", { pattern: "^.*(?:-|abc)(?:a|b|c)+$" });
const redosAltBridgeBc = callJson("redos_analyze", { pattern: "^.*(?:-|bc)(?:a|b|c)+$" });
const redosAltBridgeA1 = callJson("redos_analyze", { pattern: "^.*(?:-|a1)(?:[a-z]|[0-9])+$" });
const redosAltBridgeAUnderB = callJson("redos_analyze", { pattern: "^.*(?:-|a_b)(?:[a-z]|_)+$" });
const redosAltBothSides = callJson("redos_analyze", { pattern: "^(?:a|b)+(?:-|ab)(?:a|b)+$" });
const redosAltSafeDash = callJson("redos_analyze", { pattern: "^.*-(?:\\d|[a-z])+$" });
const redosAltSafeA1Under = callJson("redos_analyze", { pattern: "^.*(?:-|a1)(?:[a-z]|_)+$" });
const prodBridgeVulnPats = [
  ["redos_prod_bridge_dash_ab_abab", "^.*(?:-|ab)(?:[ab][ab])+$"],
  ["redos_prod_bridge_dash_ab_ab2", "^.*(?:-|ab)(?:[ab]{2})+$"],
  ["redos_prod_bridge_x_ab_ab3", "^.*(?:x|ab)(?:[ab]{3})+$"],
  ["redos_prod_bridge_x_ab_a_ab", "^.*(?:x|ab)(?:a[ab])+$"],
  ["redos_prod_bridge_x_ab_ab_b", "^.*(?:x|ab)(?:[ab]b)+$"],
  ["redos_prod_bridge_ab_dash_ab_ab", "^(?:ab)+(?:-|ab)(?:ab)+$"],
];
const prodBridgeVulnResults = prodBridgeVulnPats.map(([name, pat]) => [name, pat, callJson("redos_analyze", { pattern: pat })]);
const redosProdSafeA = callJson("redos_analyze", { pattern: "^.*(?:x|ab)(?:[ab]a)+$" });
const redosProdSafeB = callJson("redos_analyze", { pattern: "^.*(?:x|ab)(?:b[ab])+$" });
const redosProdSafeDash = callJson("redos_analyze", { pattern: "^.*-(?:[ab][ab])+$" });
const redosProdSafe35 = callJson("redos_analyze", { pattern: "^(?:aaa)+b(?:aaaaa)+$" });
const redosProdSafe45 = callJson("redos_analyze", { pattern: "^(?:\\d{4})+-(?:\\d{5})+$" });
const redosDosMaxMs = Number(process.env.REDOS_DOS_MAX_MS || 1000);
const _capT0 = performance.now();
const redosProdCap = callJson("redos_analyze", { pattern: "(a{0,50}z{25})*x(a{0,50}z{25})*" });
const redosProdCapMs = performance.now() - _capT0;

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
const pgPreBound = callJson("pubgrub_solve", {
  root: "app",
  rootVersion: "1.0.0",
  packages: {
    app: { "1.0.0": { foo: "^1.0.0" } },
    foo: { "1.0.0": {}, "2.0.0-beta.1": {} },
  },
});
const pgCaret0 = callJson("pubgrub_solve", {
  root: "app",
  rootVersion: "1.0.0",
  packages: {
    app: { "1.0.0": { foo: "^0" } },
    foo: { "0.3.0": {}, "1.0.0-beta.1": {} },
  },
});
const pgOverflow = callJson("pubgrub_solve", {
  root: "app",
  rootVersion: "1.0.0",
  packages: {
    app: { "1.0.0": { foo: "^18446744073709551615.0.0" } },
    foo: { "1.0.0": {} },
  },
});
const pgLeadingZeroEq = callJson("pubgrub_solve", {
  root: "app",
  rootVersion: "1.0.0",
  packages: {
    app: { "1.0.0": { foo: "=1.0.0-01" } },
    foo: { "1.0.0-1": {} },
  },
});
const pgLeadingZeroGt = callJson("pubgrub_solve", {
  root: "app",
  rootVersion: "1.0.0",
  packages: {
    app: { "1.0.0": { foo: ">1.0.0-1" } },
    foo: { "1.0.0-01": {} },
  },
});
const pg515Pkgs = { app: { "1.0.0": {} } };
for (let i = 0; i < 515; i++) {
  pg515Pkgs.app["1.0.0"][`p${i}`] = "^1.0.0";
  pg515Pkgs[`p${i}`] = { "1.0.0": {} };
}
const pgLimit = callJson("pubgrub_solve", { root: "app", rootVersion: "1.0.0", packages: pg515Pkgs }, 4096);
const pgBad = callJson("pubgrub_solve", "{}");

// 4b. Dagre 5,000-node deep chain
const chainNodes = [];
const chainEdges = [];
for (let i = 0; i < 5000; i++) {
  chainNodes.push({ id: `n${i}`, width: 60, height: 24 });
  if (i > 0) chainEdges.push({ from: `n${i - 1}`, to: `n${i}` });
}
const dagreChain = callJson("dagre_layout", { direction: "TB", nodes: chainNodes, edges: chainEdges }, 65536);

// 5. Self-audit this very zero-import WASM binary directly as raw bytes + truncated bytes!
const selfAudit = callExportBytes("wasm_audit_module", new Uint8Array(bytes), 128);
const truncAudit = callExportBytes("wasm_audit_module", new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01]), 256);

// 6. Doctor audit
const docClean = callJson("doctor_audit", {
  workspace: 'Workspace {\n  members: ["pkg/*", "examples"],\n  toolchain: "0.0.28", // pinned\n}\n',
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
const docDashRunUses = callJson("doctor_audit", {
  workspace: 'Workspace {\n  members: ["pkg/*", "examples"],\n  toolchain: "0.0.28",\n}\n',
  packages: [],
  workflows: [
    {
      path: ".github/workflows/ci.yml",
      content: "name: CI\non: push\npermissions:\n  contents: read\njobs:\n  t:\n    steps:\n      - run: |\n          echo ok\n        uses: actions/checkout@v4\n",
    },
  ],
  files: [],
});
const docBad = callJson("doctor_audit", {
  workspace: 'Workspace { members: ["pkg/*"] toolchain: "0.0.20" }',
  packages: [{ path: "pkg/x/package.blood", content: 'Package { name: "x" }' }],
  files: ["docs/leaked.wasm"],
});

const ghaRootKeys = (obj) => Object.keys(obj).sort().join(",");
const checks = [
  ["dagre_valid_and_buffer_resize", dagreSmall.resized === true && dagreSmall.parsed.ok === true && dagreSmall.parsed.svg.includes("<svg") && dagreSmall.parsed.svg.includes("Check — α") && dagreSmall.parsed.reversedCount === 1 && dagreSmall.parsed.dummyCount >= 1],
  ["dagre_5000_chain_no_overflow", dagreChain.parsed.ok === true && dagreChain.parsed.layers === 5000 && dagreChain.parsed.nodes.length === 5000],
  ["dagre_malformed_rejected", dagreBad.parsed.ok === false],
  ["gha_vuln_sarif_210_strict_root", ghaRootKeys(ghaVuln.parsed) === "$schema,properties,runs,version" && ghaVuln.parsed.properties.ok === true && ghaVuln.parsed.version === "2.1.0" && ghaVuln.parsed.properties.summary.error >= 3 && ghaVuln.parsed.runs[0].results.some((r) => r.ruleId === "GHA001") && ghaVuln.parsed.runs[0].results.some((r) => r.ruleId === "GHA002")],
  ["gha_clean_zero_findings", ghaRootKeys(ghaClean.parsed) === "$schema,properties,runs,version" && ghaClean.parsed.properties.ok === true && ghaClean.parsed.properties.summary.total === 0],
  ["gha_dash_run_safe_env_zero_findings", ghaSafeDash.parsed.properties.ok === true && ghaSafeDash.parsed.properties.summary.total === 0],
  ["gha_flow_with_ref_flagged", ghaFlowWith.parsed.properties.ok === true && ghaFlowWith.parsed.runs[0].results.some((r) => r.ruleId === "GHA002") && !ghaFlowWith.parsed.runs[0].results.some((r) => r.ruleId === "GHA007")],
  ["gha_flow_with_escaped_quote_flagged", ghaFlowEscaped.parsed.properties.ok === true && ghaFlowEscaped.parsed.runs[0].results.some((r) => r.ruleId === "GHA002") && !ghaFlowEscaped.parsed.runs[0].results.some((r) => r.ruleId === "GHA007")],
  ["gha_empty_rejected", ghaEmpty.parsed.ok === false],
  ["redos_eda_detected", redosEda.parsed.ok === true && redosEda.parsed.vulnerable === true && redosEda.parsed.ambiguity === "EDA" && redosEda.parsed.witnessPaths > 1],
  ["redos_ida_detected", redosIda.parsed.ok === true && redosIda.parsed.vulnerable === true && redosIda.parsed.ambiguity === "IDA"],
  ["redos_safe_linear", redosSafe.parsed.ok === true && redosSafe.parsed.vulnerable === false && redosSafe.parsed.ambiguity === "none" && redosSafe.parsed.status === "safe"],
  ["redos_dfa_equivalent", redosEq.parsed.ok === true && redosEq.parsed.equivalence.relation === "equivalent"],
  ["redos_bounds_40_vs_50_not_clamped", redos40_50.parsed.ok === true && redos40_50.parsed.equivalence.relation === "subset" && redos40_50.parsed.equivalence.diffBMinusA.length === 41],
  ["redos_bounds_33_35_accepted", redos33_35.parsed.ok === true && redos33_35.parsed.status === "safe"],
  ["redos_alt7_eda_detected", redosAlt7.parsed.ok === true && redosAlt7.parsed.vulnerable === true && redosAlt7.parsed.ambiguity === "EDA" && redosAlt7.parsed.witnessPaths >= 2],
  ["redos_ida4_detected", redosIda4.parsed.ok === true && redosIda4.parsed.vulnerable === true && redosIda4.parsed.ambiguity === "IDA" && redosIda4.parsed.witnessPaths >= 2],
  ["redos_lin7_stays_safe", redosLin7.parsed.ok === true && redosLin7.parsed.vulnerable === false && redosLin7.parsed.inconclusive === false && redosLin7.parsed.status === "safe"],
  ["redos_ida8_detected", redosIda8.parsed.ok === true && redosIda8.parsed.vulnerable === true && redosIda8.parsed.inconclusive === false && redosIda8.parsed.status === "vulnerable" && redosIda8.parsed.ambiguity === "IDA" && redosIda8.parsed.witnessPaths >= 2],
  ["redos_ida13_detected", redosIda13.parsed.ok === true && redosIda13.parsed.vulnerable === true && redosIda13.parsed.inconclusive === false && redosIda13.parsed.status === "vulnerable" && redosIda13.parsed.ambiguity === "IDA" && redosIda13.parsed.witnessPaths >= 2],
  ["redos_prefix65_eda_witness", redosPref65.parsed.ok === true && redosPref65.parsed.vulnerable === true && redosPref65.parsed.witness.prefix.startsWith("x".repeat(65)) && redosPref65.parsed.witnessPaths >= 2],
  ["redos_long_cycle_inconclusive", redosInconc.parsed.ok === true && redosInconc.parsed.vulnerable === false && redosInconc.parsed.inconclusive === true && redosInconc.parsed.status === "inconclusive"],
  ["redos_unsupported_escape_b_rejected", redosWordB.parsed.ok === false],
  ["redos_malformed_rejected", redosBad.parsed.ok === false],
  ["redos_safe_dash_d", redosSafeDashD.parsed.ok === true && redosSafeDashD.parsed.status === "safe" && redosSafeDashD.parsed.vulnerable === false],
  ["redos_safe_dot_az", redosSafeDotAz.parsed.ok === true && redosSafeDotAz.parsed.status === "safe" && redosSafeDotAz.parsed.vulnerable === false],
  ["redos_safe_slash", redosSafeSlash.parsed.ok === true && redosSafeSlash.parsed.status === "safe" && redosSafeSlash.parsed.vulnerable === false],
  ["redos_safe_domain", redosSafeDomain.parsed.ok === true && redosSafeDomain.parsed.status === "safe" && redosSafeDomain.parsed.vulnerable === false],
  ["redos_safe_email_dot", redosSafeEmailDot.parsed.ok === true && redosSafeEmailDot.parsed.status === "safe" && redosSafeEmailDot.parsed.vulnerable === false],
  ["redos_hidden_ida_dxd", redosHiddenIda1.parsed.ok === true && redosHiddenIda1.parsed.vulnerable === true && redosHiddenIda1.parsed.ambiguity === "IDA" && redosHiddenIda1.parsed.witnessPaths >= 2],
  ["redos_hidden_ida_abab", redosHiddenIda2.parsed.ok === true && redosHiddenIda2.parsed.vulnerable === true && redosHiddenIda2.parsed.ambiguity === "IDA" && redosHiddenIda2.parsed.witnessPaths >= 2],
  ["redos_eq_dash_d_subset", redosEqDashD.parsed.ok === true && redosEqDashD.parsed.status === "safe" && redosEqDashD.parsed.equivalence.relation === "subset"],
  ["redos_eq_truncated_unknown_limit", redosEqTrunc.parsed.ok === true && redosEqTrunc.parsed.equivalence.relation === "unknown_limit"],
  ["redos_cycle_1_2_ida", redosCyc12.parsed.ok === true && redosCyc12.parsed.vulnerable === true && redosCyc12.parsed.ambiguity === "IDA" && redosCyc12.parsed.witnessPaths >= 2],
  ["redos_cycle_2_3_ida", redosCyc23.parsed.ok === true && redosCyc23.parsed.vulnerable === true && redosCyc23.parsed.ambiguity === "IDA" && redosCyc23.parsed.witnessPaths >= 2],
  ["redos_non_overlapping_cycle_safe", redosNonOverCyc.parsed.ok === true && redosNonOverCyc.parsed.status === "safe" && redosNonOverCyc.parsed.vulnerable === false],
  ["redos_bridge_3rep_aa_ida", redosBridge3Aa.parsed.ok === true && redosBridge3Aa.parsed.vulnerable === true && redosBridge3Aa.parsed.ambiguity === "IDA" && redosBridge3Aa.parsed.witnessPaths >= 2],
  ["redos_bridge_3rep_ab_ida", redosBridge3Ab.parsed.ok === true && redosBridge3Ab.parsed.vulnerable === true && redosBridge3Ab.parsed.ambiguity === "IDA" && redosBridge3Ab.parsed.witnessPaths >= 2],
  ["redos_bridge_5rep_ab_ida", redosBridge5Ab.parsed.ok === true && redosBridge5Ab.parsed.vulnerable === true && redosBridge5Ab.parsed.ambiguity === "IDA" && redosBridge5Ab.parsed.witnessPaths >= 2],
  ["redos_tab_cycle_1_2_ida", redosTabCyc.parsed.ok === true && redosTabCyc.parsed.vulnerable === true && redosTabCyc.parsed.ambiguity === "IDA" && redosTabCyc.parsed.witnessPaths >= 2],
  ["redos_tab_cycle_2_3_ida", redosTab23Cyc.parsed.ok === true && redosTab23Cyc.parsed.vulnerable === true && redosTab23Cyc.parsed.ambiguity === "IDA" && redosTab23Cyc.parsed.witnessPaths >= 2],
  ["redos_ws_cycle_1_2_ida", redosWsCyc.parsed.ok === true && redosWsCyc.parsed.vulnerable === true && redosWsCyc.parsed.ambiguity === "IDA" && redosWsCyc.parsed.witnessPaths >= 2],
  ["redos_eda_256_states_exact", redosEda256.parsed.ok === true && redosEda256.parsed.nfaStates === 256 && redosEda256.parsed.vulnerable === true && redosEda256.parsed.ambiguity === "EDA"],
  ["redos_cyc_272_states_inconclusive", redosCyc272.parsed.ok === true && redosCyc272.parsed.nfaStates === 272 && redosCyc272.parsed.status === "inconclusive" && redosCyc272.parsed.inconclusive === true],
  ["redos_mc_bridge_ab_c_ida", redosMcAbC.parsed.ok === true && redosMcAbC.parsed.vulnerable === true && redosMcAbC.parsed.ambiguity === "IDA" && redosMcAbC.parsed.witnessPaths >= 2],
  ["redos_mc_bridge_foo_bar_ida", redosMcFooBar.parsed.ok === true && redosMcFooBar.parsed.vulnerable === true && redosMcFooBar.parsed.ambiguity === "IDA" && redosMcFooBar.parsed.witnessPaths >= 2],
  ["redos_mc_bridge_id_semi_ida", redosMcId.parsed.ok === true && redosMcId.parsed.vulnerable === true && redosMcId.parsed.ambiguity === "IDA" && redosMcId.parsed.witnessPaths >= 2],
  ["redos_mc_bridge_angle_ida", redosMcAngle.parsed.ok === true && redosMcAngle.parsed.vulnerable === true && redosMcAngle.parsed.ambiguity === "IDA" && redosMcAngle.parsed.witnessPaths >= 2],
  ["redos_mc_bridge_comma_space_ida", redosMcComma.parsed.ok === true && redosMcComma.parsed.vulnerable === true && redosMcComma.parsed.ambiguity === "IDA" && redosMcComma.parsed.witnessPaths >= 2],
  ["redos_mc_bridge_ab_ab_ida", redosMcAbAb.parsed.ok === true && redosMcAbAb.parsed.vulnerable === true && redosMcAbAb.parsed.ambiguity === "IDA" && redosMcAbAb.parsed.witnessPaths >= 2],
  ["redos_shared_bridge_ab_ida", redosSharedBridgeAb.parsed.ok === true && redosSharedBridgeAb.parsed.vulnerable === true && redosSharedBridgeAb.parsed.ambiguity === "IDA" && redosSharedBridgeAb.parsed.witnessPaths >= 2],
  ["redos_shared_bridge_a_ida", redosSharedBridgeA.parsed.ok === true && redosSharedBridgeA.parsed.vulnerable === true && redosSharedBridgeA.parsed.ambiguity === "IDA" && redosSharedBridgeA.parsed.witnessPaths >= 2],
  ["redos_alt_bridge_abc_ida", redosAltBridgeAbc.parsed.ok === true && redosAltBridgeAbc.parsed.vulnerable === true && redosAltBridgeAbc.parsed.ambiguity === "IDA" && redosAltBridgeAbc.parsed.witnessPaths >= 2],
  ["redos_alt_bridge_bc_ida", redosAltBridgeBc.parsed.ok === true && redosAltBridgeBc.parsed.vulnerable === true && redosAltBridgeBc.parsed.ambiguity === "IDA" && redosAltBridgeBc.parsed.witnessPaths >= 2],
  ["redos_alt_bridge_a1_ida", redosAltBridgeA1.parsed.ok === true && redosAltBridgeA1.parsed.vulnerable === true && redosAltBridgeA1.parsed.ambiguity === "IDA" && redosAltBridgeA1.parsed.witnessPaths >= 2],
  ["redos_alt_bridge_a_under_b_ida", redosAltBridgeAUnderB.parsed.ok === true && redosAltBridgeAUnderB.parsed.vulnerable === true && redosAltBridgeAUnderB.parsed.ambiguity === "IDA" && redosAltBridgeAUnderB.parsed.witnessPaths >= 2],
  ["redos_alt_both_sides_ida", redosAltBothSides.parsed.ok === true && redosAltBothSides.parsed.vulnerable === true && redosAltBothSides.parsed.ambiguity === "IDA" && redosAltBothSides.parsed.witnessPaths >= 2],
  ["redos_alt_safe_dash", redosAltSafeDash.parsed.ok === true && redosAltSafeDash.parsed.status === "safe" && redosAltSafeDash.parsed.vulnerable === false && redosAltSafeDash.parsed.inconclusive === false],
  ["redos_alt_safe_a1_under", redosAltSafeA1Under.parsed.ok === true && redosAltSafeA1Under.parsed.status === "safe" && redosAltSafeA1Under.parsed.vulnerable === false && redosAltSafeA1Under.parsed.inconclusive === false],
  ...prodBridgeVulnResults.map(([name, pat, res]) => [
    name,
    res.parsed.ok === true &&
      res.parsed.status === "vulnerable" &&
      res.parsed.vulnerable === true &&
      res.parsed.ambiguity === "IDA" &&
      res.parsed.witnessPaths >= 2 &&
      new RegExp(pat).test(res.parsed.witness.example) === false,
  ]),
  ["redos_prod_safe_ab_a", redosProdSafeA.parsed.ok === true && redosProdSafeA.parsed.status === "safe" && redosProdSafeA.parsed.vulnerable === false && redosProdSafeA.parsed.inconclusive === false],
  ["redos_prod_safe_b_ab", redosProdSafeB.parsed.ok === true && redosProdSafeB.parsed.status === "safe" && redosProdSafeB.parsed.vulnerable === false && redosProdSafeB.parsed.inconclusive === false],
  ["redos_prod_safe_dash_abab", redosProdSafeDash.parsed.ok === true && redosProdSafeDash.parsed.status === "safe" && redosProdSafeDash.parsed.vulnerable === false && redosProdSafeDash.parsed.inconclusive === false],
  ["redos_prod_safe_periodic_3_5", redosProdSafe35.parsed.ok === true && redosProdSafe35.parsed.status === "safe" && redosProdSafe35.parsed.vulnerable === false && redosProdSafe35.parsed.inconclusive === false],
  ["redos_prod_safe_periodic_4_5", redosProdSafe45.parsed.ok === true && redosProdSafe45.parsed.status === "safe" && redosProdSafe45.parsed.vulnerable === false && redosProdSafe45.parsed.inconclusive === false],
  ["redos_prod_cap_inconclusive_bounded", redosProdCap.parsed.ok === true && redosProdCap.parsed.vulnerable === false && redosProdCap.parsed.inconclusive === true && redosProdCap.parsed.status === "inconclusive" && redosProdCapMs < redosDosMaxMs],
  ["pubgrub_sat_verified", pgSat.parsed.ok === true && pgSat.parsed.satisfiable === true && pgSat.parsed.verified === true && pgSat.parsed.solution.foo === "1.0.0"],
  ["pubgrub_unsat_explanation", pgUnsat.parsed.ok === true && pgUnsat.parsed.satisfiable === false && pgUnsat.parsed.status === "unsatisfiable" && pgUnsat.parsed.explanation.includes("version solving failed")],
  ["pubgrub_caret_excludes_next_major_pre", pgPreBound.parsed.ok === true && pgPreBound.parsed.satisfiable === true && pgPreBound.parsed.solution.foo === "1.0.0"],
  ["pubgrub_caret_zero_accepts_0_3_0", pgCaret0.parsed.ok === true && pgCaret0.parsed.satisfiable === true && pgCaret0.parsed.solution.foo === "0.3.0"],
  ["pubgrub_u64_max_no_trap", pgOverflow.parsed.ok === false],
  ["pubgrub_leading_zero_pre_eq", pgLeadingZeroEq.parsed.ok === true && pgLeadingZeroEq.parsed.satisfiable === true],
  ["pubgrub_leading_zero_pre_gt_unsat", pgLeadingZeroGt.parsed.ok === true && pgLeadingZeroGt.parsed.status === "unsatisfiable"],
  ["pubgrub_515_deps_limit_exceeded", pgLimit.parsed.ok === false && pgLimit.parsed.status === "limit_exceeded" && pgLimit.parsed.satisfiable === false],
  ["pubgrub_malformed_rejected", pgBad.parsed.ok === false],
  ["wasm_self_audit_zero_imports_grade_a", selfAudit.resized === true && selfAudit.parsed.ok === true && selfAudit.parsed.zeroImports === true && selfAudit.parsed.importCount === 0 && selfAudit.parsed.exportCount >= 6 && selfAudit.parsed.topFunctions.length >= 1],
  ["wasm_truncated_safe_error", truncAudit.parsed.ok === false && truncAudit.parsed.grade === "F"],
  ["doctor_clean_100_trailing_comma_comment", docClean.parsed.ok === true && docClean.parsed.score === 100 && docClean.parsed.holReady === true],
  ["doctor_dash_run_sibling_uses_flagged", docDashRunUses.parsed.ok === true && docDashRunUses.parsed.findings.some((f) => f.ruleId === "DOC005")],
  ["doctor_bad_flagged", docBad.parsed.ok === true && docBad.parsed.holReady === false && docBad.parsed.findings.some((f) => f.ruleId === "DOC006")],
];

const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
if (failed.length > 0) {
  console.error(`[FAIL] WASM verification failed: ${failed.join(", ")}`);
  console.error({
    dagreSmall,
    dagreChainOk: dagreChain.parsed.ok,
    dagreChainLayers: dagreChain.parsed.layers,
    ghaVuln: ghaVuln.parsed.properties?.summary,
    ghaSafeDash: ghaSafeDash.parsed.properties?.summary,
    ghaFlowWith: ghaFlowWith.parsed.runs?.[0]?.results,
    redos40_50: redos40_50.parsed,
    redos33_35: redos33_35.parsed,
    redosAlt7: redosAlt7.parsed,
    redosPref65: redosPref65.parsed,
    redosInconc: redosInconc.parsed,
    redosWordB: redosWordB.parsed,
    redosSafeDashD: redosSafeDashD.parsed,
    redosSafeDotAz: redosSafeDotAz.parsed,
    redosSafeSlash: redosSafeSlash.parsed,
    redosSafeDomain: redosSafeDomain.parsed,
    redosSafeEmailDot: redosSafeEmailDot.parsed,
    redosHiddenIda1: redosHiddenIda1.parsed,
    redosHiddenIda2: redosHiddenIda2.parsed,
    redosEqDashD: redosEqDashD.parsed,
    redosEqTrunc: redosEqTrunc.parsed,
    redosCyc12: redosCyc12.parsed,
    redosCyc23: redosCyc23.parsed,
    redosNonOverCyc: redosNonOverCyc.parsed,
    redosBridge3Aa: redosBridge3Aa.parsed,
    redosBridge3Ab: redosBridge3Ab.parsed,
    redosBridge5Ab: redosBridge5Ab.parsed,
    redosTabCyc: redosTabCyc.parsed,
    redosTab23Cyc: redosTab23Cyc.parsed,
    redosWsCyc: redosWsCyc.parsed,
    redosEda256: redosEda256.parsed,
    redosCyc272: redosCyc272.parsed,
    redosMcAbC: redosMcAbC.parsed,
    redosMcFooBar: redosMcFooBar.parsed,
    redosMcId: redosMcId.parsed,
    redosMcAngle: redosMcAngle.parsed,
    redosMcComma: redosMcComma.parsed,
    redosMcAbAb: redosMcAbAb.parsed,
    redosSharedBridgeAb: redosSharedBridgeAb.parsed,
    redosSharedBridgeA: redosSharedBridgeA.parsed,
    redosAltBridgeAbc: redosAltBridgeAbc.parsed,
    redosAltBridgeBc: redosAltBridgeBc.parsed,
    redosAltBridgeA1: redosAltBridgeA1.parsed,
    redosAltBridgeAUnderB: redosAltBridgeAUnderB.parsed,
    redosAltBothSides: redosAltBothSides.parsed,
    redosAltSafeDash: redosAltSafeDash.parsed,
    redosAltSafeA1Under: redosAltSafeA1Under.parsed,
    redosIda8: redosIda8.parsed,
    redosIda13: redosIda13.parsed,
    prodBridgeVulnResults: prodBridgeVulnResults.map(([n, , r]) => [n, r.parsed]),
    redosProdSafeA: redosProdSafeA.parsed,
    redosProdSafeB: redosProdSafeB.parsed,
    redosProdSafeDash: redosProdSafeDash.parsed,
    redosProdSafe35: redosProdSafe35.parsed,
    redosProdSafe45: redosProdSafe45.parsed,
    redosProdCap: redosProdCap.parsed,
    redosProdCapMs,
    pgPreBound: pgPreBound.parsed,
    pgCaret0: pgCaret0.parsed,
    pgOverflow: pgOverflow.parsed,
    pgLimit: pgLimit.parsed,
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
