# Benchmarks

All measurements below were collected locally on `Windows x64` using Blood `0.0.28`, Node.js `v24.24.0`, and Python `3.15.3`. No personal hardware identifiers are recorded.

## Artifact Sizes (`blood_dev_engines.wasm`, all 6 engines combined)

Built with:

```bash
blood build blood_dev_engines_wasm --opt z --lto full --target wasm32-unknown-unknown --emit cdylib -o .blood-db/blood_dev_engines.wasm
node bench/verify_wasm.mjs .blood-db/blood_dev_engines.wasm
```

| Metric | Value |
| --- | ---: |
| Raw `.wasm` | `356,430 B` (`348.1 KiB`) |
| Gzip (`level 9`) | `146,028 B` (`142.6 KiB`) |
| Brotli | `116,999 B` (`114.3 KiB`) |
| Host imports | `0` |
| Exports | `11` (`6` engine entrypoints + `memory`, `blood_alloc`, `blood_free`, runtime metadata) |
| Defined functions | `576` (`341,072 B` code section) |
| Initial linear memory | `17` pages (`1.06 MiB`, no declared max — self-audit grade `B`, risk `10`) |

## Execution Medians (`bench_suite.mjs`, `iters=500`, `200` for ReDoS/PubGrub)

| Engine / Runtime | Median Latency | Throughput | Notes |
| --- | ---: | ---: | --- |
| Blood WASM `wasm_audit_module` | `1.6 µs` | `625,000 ops/s` | Full LEB128 + sections + capability grade + bloat JSON |
| Blood WASM `doctor_audit` | `6.8 µs` | `147,059 ops/s` | Workspace + manifest + workflow + file hygiene rules |
| Blood WASM `gha_audit` | `12.2 µs` | `81,967 ops/s` | Two-pass YAML parser + SARIF 2.1.0 serializer |
| Blood WASM `dagre_layout` | `26.6 µs` | `37,594 ops/s` | Cycle break + dummies + barycenter + coords + SVG |
| Blood WASM `redos_analyze` | `23.0 µs` | `43,478 ops/s` | Regex AST + Thompson NFA + EDA product graph + witness count |
| Blood WASM `pubgrub_solve` | `111.6 µs` | `8,961 ops/s` | SemVer interval algebra + CDCL + post-solve verifier |

### End-to-End Native CLI Subprocess Median (`dev_engines_cli`, 10 spawns incl. OS process creation)

| Subcommand | Median (ms) |
| --- | ---: |
| `wasm-audit` | `4.50 ms` |
| `redos` | `4.94 ms` |
| `doctor` | `5.06 ms` |
| `gha` | `5.14 ms` |
| `pubgrub` | `5.24 ms` |
| `dagre` | `5.49 ms` |

### Peer Micro-Benchmarks (Scope Difference Disclosed)

| Peer Implementation | Median Latency | Throughput | Scope Difference vs. Blood WASM |
| --- | ---: | ---: | --- |
| Node.js `v24.24.0` `wasm_header_js` | `0.4 µs` | `2,500,000 ops/s` | Header/section walk only; no import grading or bloat attribution |
| Node.js `v24.24.0` `gha_regex_js` | `1.2 µs` | `833,333 ops/s` | Flat regex scan only; no YAML indentation/block parsing or SARIF 2.1.0 |
| Node.js `v24.24.0` `dagre_mini_js` | `5.4 µs` | `185,185 ops/s` | Naive rank pass only; no cycle breaking, dummies, crossing min, or SVG |
| Python `3.15.3` `wasm_header_py` | `1.3 µs` | `769,231 ops/s` | Header/section walk only; no import grading or bloat attribution |
| Python `3.15.3` `gha_regex_py` | `5.2 µs` | `192,308 ops/s` | Flat regex scan only; no YAML indentation/block parsing or SARIF 2.1.0 |

## Reproduce

```bash
node bench/verify_wasm.mjs .blood-db/blood_dev_engines.wasm
node bench/smoke_cli.mjs .blood-db/dev_engines_cli.exe
node bench/bench_suite.mjs .blood-db/dev_engines_cli.exe .blood-db/blood_dev_engines.wasm 500
python bench/peer_py.py
```
