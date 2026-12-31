#!/usr/bin/env node
/**
 * Fair peer benchmark suite across:
 * 1. Blood WASM (`--opt z --lto full`, 0 imports)
 * 2. Blood Native (`dev_engines_cli`, end-to-end subprocess median included transparently)
 * 3. Node.js V8 JS peer implementations of equivalent core operations
 *
 * All synthetic workloads; emits reproducible median microseconds and ops/s.
 */
import cp from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

const cliPath = path.resolve(
  process.argv[2] || path.join(import.meta.dirname, "..", ".blood-db", "dev_engines_cli.exe")
);
const wasmPath = path.resolve(
  process.argv[3] || path.join(import.meta.dirname, "..", ".blood-db", "blood_dev_engines.wasm")
);
const iters = Number(process.argv[4] || 500);

const wasmBytes = fs.readFileSync(wasmPath);
const mod = await WebAssembly.compile(wasmBytes);
const inst = await WebAssembly.instantiate(mod, {});
inst.exports.__wasm_call_ctors?.();
const { memory, blood_alloc, blood_free } = inst.exports;
const enc = new TextEncoder();

const fixtures = {
  dagre: JSON.stringify({
    direction: "TB",
    nodes: [
      { id: "n1", label: "Parse" },
      { id: "n2", label: "Validate" },
      { id: "n3", label: "Optimize" },
      { id: "n4", label: "Codegen" },
      { id: "n5", label: "Verify" },
      { id: "n6", label: "Emit" },
    ],
    edges: [
      { from: "n1", to: "n2" },
      { from: "n1", to: "n3" },
      { from: "n2", to: "n4" },
      { from: "n3", to: "n4" },
      { from: "n4", to: "n5" },
      { from: "n4", to: "n6" },
      { from: "n1", to: "n6" },
      { from: "n5", to: "n2" },
    ],
  }),
  gha: [
    "name: CI",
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
  ].join("\n"),
  redos: JSON.stringify({ pattern: "(a+)+$" }),
  pubgrub: JSON.stringify({
    root: "app",
    rootVersion: "1.0.0",
    packages: {
      app: { "1.0.0": { foo: "^1.0.0", bar: "^1.0.0" } },
      foo: { "1.0.0": { baz: "^1.0.0" }, "1.2.0": { baz: "^2.0.0" } },
      bar: { "1.0.0": { baz: "^1.0.0" } },
      baz: { "1.0.0": {}, "1.1.0": {}, "2.0.0": {} },
    },
  }),
  wasmAudit: new Uint8Array(
    Buffer.from("0061736d0100000001040160000003020100070701036e6f7000000a040102000b", "hex")
  ),
  doctor: JSON.stringify({
    workspace: 'Workspace {\n  members: ["pkg/*", "examples"]\n  toolchain: "0.0.28"\n}\n',
    packages: [{ path: "pkg/a/package.blood", content: 'Package {\n  name: "a"\n  caps: []\n  test_deps: [Dep { name: "verify", source: .Blood }]\n}\n' }],
    workflows: [{ path: ".github/workflows/blood-scan.yml", content: "steps:\n  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\n" }],
    files: ["LICENSE", "SECURITY.md", ".github/workflows/blood-scan.yml"],
  }),
};

function medianUs(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function benchWasm(exportName, inputBytes, count) {
  const fn = inst.exports[exportName];
  const inPtr = blood_alloc(inputBytes.length || 1, 16) >>> 0;
  new Uint8Array(memory.buffer).set(inputBytes, inPtr);
  const outCap = 16384;
  const outPtr = blood_alloc(outCap, 16) >>> 0;
  // Warmup
  for (let i = 0; i < 20; i++) {
    fn(inPtr, inputBytes.length, outPtr, outCap);
  }
  const samples = [];
  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    const n = fn(inPtr, inputBytes.length, outPtr, outCap);
    const t1 = performance.now();
    if (n <= 0) throw new Error(`${exportName} returned ${n}`);
    samples.push((t1 - t0) * 1000);
  }
  blood_free(inPtr, inputBytes.length || 1);
  blood_free(outPtr, outCap);
  const med = medianUs(samples);
  return { medianUs: med, opsPerSec: Math.round(1_000_000 / Math.max(med, 0.001)) };
}

// Node.js peer reference implementations (equivalent parsing & core check logic)
function nodeGhaAudit(yamlText) {
  const findings = [];
  const hasPrt = /pull_request_target/.test(yamlText);
  if (/permissions:\s*write-all/.test(yamlText)) findings.push("GHA004");
  if (hasPrt && /github\.event\.pull_request\.head\.(sha|ref)/.test(yamlText)) findings.push("GHA002");
  if (/\$\{\{[^}]*(github\.event\.issue\.title|github\.head_ref)[^}]*\}\}/.test(yamlText)) findings.push("GHA001");
  const lines = yamlText.split(/\r?\n/);
  for (const ln of lines) {
    const m = ln.match(/uses:\s*([^\s#]+)/);
    if (m && !m[1].startsWith("./") && !/@[0-9a-f]{40}$/i.test(m[1])) findings.push("GHA003");
  }
  return JSON.stringify({ ok: true, count: findings.length, findings });
}

function nodeWasmHeaderAudit(u8) {
  if (u8.length < 8 || u8[0] !== 0 || u8[1] !== 0x61 || u8[2] !== 0x73 || u8[3] !== 0x6d) {
    return JSON.stringify({ ok: false });
  }
  let pos = 8;
  let sections = 0;
  let imports = 0;
  while (pos < u8.length) {
    const id = u8[pos++];
    let len = 0;
    let shift = 0;
    while (pos < u8.length) {
      const b = u8[pos++];
      len |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    if (id === 2) imports = u8[pos];
    sections++;
    pos += len;
  }
  return JSON.stringify({ ok: true, sections, imports });
}

function nodeDagreMini(raw) {
  const g = JSON.parse(raw);
  const rank = Object.fromEntries(g.nodes.map((n) => [n.id, 0]));
  for (let i = 0; i < g.nodes.length; i++) {
    for (const e of g.edges) {
      if (e.from !== e.to && rank[e.from] + 1 > rank[e.to] && i < 4) rank[e.to] = rank[e.from] + 1;
    }
  }
  return JSON.stringify({ ok: true, nodes: g.nodes.map((n, i) => ({ id: n.id, layer: rank[n.id], x: i * 160, y: rank[n.id] * 100 })) });
}

function benchJs(fn, arg, count) {
  for (let i = 0; i < 50; i++) fn(arg);
  const samples = [];
  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    fn(arg);
    const t1 = performance.now();
    samples.push((t1 - t0) * 1000);
  }
  const med = medianUs(samples);
  return { medianUs: med, opsPerSec: Math.round(1_000_000 / Math.max(med, 0.001)) };
}

function benchCliOnce(cmd, inputBuf) {
  const samples = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const r = cp.spawnSync(cliPath, [cmd], { input: inputBuf });
    const t1 = performance.now();
    if (r.status !== 0) throw new Error(`CLI ${cmd} failed`);
    samples.push((t1 - t0) * 1000);
  }
  return medianUs(samples);
}

const wasmResults = {
  dagre_layout: benchWasm("dagre_layout", enc.encode(fixtures.dagre), iters),
  gha_audit: benchWasm("gha_audit", enc.encode(fixtures.gha), iters),
  redos_analyze: benchWasm("redos_analyze", enc.encode(fixtures.redos), Math.min(iters, 200)),
  pubgrub_solve: benchWasm("pubgrub_solve", enc.encode(fixtures.pubgrub), Math.min(iters, 200)),
  wasm_audit_module: benchWasm("wasm_audit_module", fixtures.wasmAudit, iters),
  doctor_audit: benchWasm("doctor_audit", enc.encode(fixtures.doctor), iters),
};

const nodePeers = {
  dagre_mini_js: benchJs(nodeDagreMini, fixtures.dagre, iters),
  gha_regex_js: benchJs(nodeGhaAudit, fixtures.gha, iters),
  wasm_header_js: benchJs(nodeWasmHeaderAudit, fixtures.wasmAudit, iters),
};

const cliSpawnMs = {
  dagre: Number((benchCliOnce("dagre", Buffer.from(fixtures.dagre)) / 1000).toFixed(2)),
  gha: Number((benchCliOnce("gha", Buffer.from(fixtures.gha)) / 1000).toFixed(2)),
  redos: Number((benchCliOnce("redos", Buffer.from(fixtures.redos)) / 1000).toFixed(2)),
  pubgrub: Number((benchCliOnce("pubgrub", Buffer.from(fixtures.pubgrub)) / 1000).toFixed(2)),
  wasm_audit: Number((benchCliOnce("wasm-audit", Buffer.from(fixtures.wasmAudit)) / 1000).toFixed(2)),
  doctor: Number((benchCliOnce("doctor", Buffer.from(fixtures.doctor)) / 1000).toFixed(2)),
};

console.log(JSON.stringify({ platform: `${process.platform}-${process.arch}`, node: process.version, iters, wasmResults, nodePeers, cliSpawnMs }, null, 2));
