#!/usr/bin/env node
/**
 * Smoke-tests all 6 subcommands of the native `dev_engines_cli` binary via stdin and file input.
 */
import cp from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const binPath = path.resolve(
  process.argv[2] || path.join(import.meta.dirname, "..", ".blood-db", "dev_engines_cli.exe")
);

function run(cmd, inputBuf) {
  const res = cp.spawnSync(binPath, [cmd], { input: inputBuf, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  if (res.status !== 0) {
    throw new Error(`${cmd} exited ${res.status}: ${res.stderr}`);
  }
  return JSON.parse(res.stdout);
}

const dagre = run(
  "dagre",
  Buffer.from(
    JSON.stringify({
      direction: "LR",
      nodes: [{ id: "a" }, { id: "b" }],
      edges: [{ from: "a", to: "b" }],
    })
  )
);
const gha = run(
  "gha",
  Buffer.from("name: t\non: push\npermissions:\n  contents: read\njobs:\n  j:\n    steps:\n      - uses: actions/checkout@v4\n")
);
const redos = run("redos", Buffer.from(JSON.stringify({ pattern: "(a+)+$" })));
const pubgrub = run(
  "pubgrub",
  Buffer.from(
    JSON.stringify({
      root: "app",
      rootVersion: "1.0.0",
      packages: { app: { "1.0.0": { lib: "^1.0.0" } }, lib: { "1.2.0": {} } },
    })
  )
);
const wasmHex = Buffer.from("0061736d0100000001040160000003020100070701036e6f7000000a040102000b", "hex");
const tmpWasm = path.join(os.tmpdir(), "blood_dev_engines_smoke.wasm");
fs.writeFileSync(tmpWasm, wasmHex);
const wasmFileRes = cp.spawnSync(binPath, ["wasm-audit", tmpWasm], { encoding: "utf8" });
fs.unlinkSync(tmpWasm);
if (wasmFileRes.status !== 0) {
  throw new Error(`wasm-audit file exited ${wasmFileRes.status}: ${wasmFileRes.stderr}`);
}
const wasmAudit = JSON.parse(wasmFileRes.stdout);

const doctor = run("doctor", Buffer.from('Package { name: "demo" caps: [] }'));
const helpRes = cp.spawnSync(binPath, ["--help"], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 2000 });
const shortHelpRes = cp.spawnSync(binPath, ["-h"], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 2000 });
const badCmdRes = cp.spawnSync(binPath, ["no-such-cmd"], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 2000 });

const checks = [
  ["dagre_ok", dagre.ok === true && dagre.direction === "LR"],
  ["gha_ok", Object.keys(gha).sort().join(",") === "$schema,properties,runs,version" && gha.properties.ok === true && gha.properties.summary.warning >= 1],
  ["redos_ok", redos.ok === true && redos.ambiguity === "EDA"],
  ["pubgrub_ok", pubgrub.ok === true && pubgrub.satisfiable === true && pubgrub.solution.lib === "1.2.0"],
  ["wasm_audit_file_ok", wasmAudit.ok === true && wasmAudit.grade === "A" && wasmAudit.zeroImports === true],
  ["doctor_ok", doctor.ok === true && doctor.score >= 90],
  ["help_no_hang", helpRes.status === 0 && helpRes.stderr.includes("Usage:")],
  ["short_help_no_hang", shortHelpRes.status === 0 && shortHelpRes.stderr.includes("Usage:")],
  ["unknown_cmd_no_hang", badCmdRes.status === 2 && badCmdRes.stderr.includes("Usage:")],
];

const failed = checks.filter(([, ok]) => !ok).map(([n]) => n);
if (failed.length > 0) {
  console.error(`[FAIL] CLI smoke failed: ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`[PASS] dev_engines_cli smoke: ${checks.length}/${checks.length} subcommands OK`);
