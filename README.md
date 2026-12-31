<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.svg" />
  <img src="docs/assets/logo-dark.svg" alt="blood-dev-engines" width="420" />
</picture>

A pure-[Blood](https://blood-lang.org) (`v0.0.28`) multi-package developer-tooling workspace containing **six zero-capability (`caps: []`) engines** — Sugiyama DAG layout (`blood_dagre`), GitHub Actions SARIF security auditing (`blood_gha`), NFA/DFA ReDoS analysis (`blood_redos`), PubGrub CDCL dependency solving (`blood_pubgrub`), WebAssembly binary auditing (`blood_wasm_audit`), and workspace hygiene auditing (`blood_doctor`) — compiled into a single **`0`-import freestanding WebAssembly module (`114.5 KiB` Brotli)**.

[Live Browser Studio](https://mehdifanai.github.io/blood-dev-engines/) · [Packages](#packages) · [Benchmarks](#benchmarks) · [Architecture](docs/ARCHITECTURE.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

<p>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/Release-v0.1.2-c81634" alt="Release v0.1.2" /></a>
  <a href="https://blood-lang.org"><img src="https://img.shields.io/badge/Blood-0.0.28-c81634" alt="Blood 0.0.28" /></a>
  <a href="https://github.com/mehdifanai/blood-dev-engines/actions/workflows/blood-scan.yml"><img src="https://github.com/mehdifanai/blood-dev-engines/actions/workflows/blood-scan.yml/badge.svg?branch=main" alt="Blood Scan" /></a>
  <a href="https://github.com/mehdifanai/blood-dev-engines/actions/workflows/ci.yml"><img src="https://github.com/mehdifanai/blood-dev-engines/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="docs/ARCHITECTURE.md"><img src="https://img.shields.io/badge/WASM-0_host_imports-141312?labelColor=c81634" alt="Zero-import WASM" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-141312" alt="MIT License" /></a>
</p>

</div>

> [!NOTE]
> Pre-1.0 (`v0.1.2`) targeting pre-alpha Blood `v0.0.28`. Compiled `.wasm` artifacts and `.blood-db/` stores are never committed to Git; CI and GitHub Pages build fresh zero-import WebAssembly directly from source.

---

## Packages

Every package under `pkg/*` declares `caps: []` with zero `ffi` and zero `allow_ffi`, plus `pkg/verify` property tests:

| Package | Blood Name | What It Does | Install Command |
| --- | --- | --- | --- |
| `pkg/dagre` | `blood_dagre` | Sugiyama hierarchical DAG layout: DFS cycle breaking, longest-path layering with dummy vertices, 8-sweep barycenter crossing minimization, overlap-free TB/LR coordinates, orthogonal/polyline edge routing, XML-escaped SVG + JSON, invariant verifier | `blood pkg add github:mehdifanai/blood-dev-engines@v0.1.2 --path pkg/dagre` |
| `pkg/gha` | `blood_gha` | GitHub Actions workflow security analyzer emitting SARIF 2.1.0 (`GHA001`–`GHA007`): `${{ }}` expression injection in `run:`, `pull_request_target` head checkout, unpinned action tags, `write-all` / missing permissions, `ACTIONS_STEP_DEBUG` / cache hazard, `persist-credentials` | `blood pkg add github:mehdifanai/blood-dev-engines@v0.1.2 --path pkg/gha` |
| `pkg/redos` | `blood_redos` | PCRE/ECMA subset regex parser, Thompson NFA, DFS-multiplicity product-graph EDA/IDA detector synthesizing minimal exploit witnesses verified by NFA path counting, plus bounded ASCII DFA subset/equivalence checker | `blood pkg add github:mehdifanai/blood-dev-engines@v0.1.2 --path pkg/redos` |
| `pkg/pubgrub` | `blood_pubgrub` | PubGrub CDCL dependency version solver parameterized over pure `RegistryCap` algebraic effect, SemVer + caret/tilde/wildcard/range interval algebra, derivation trees for unsatisfiable graphs, post-solve soundness proof | `blood pkg add github:mehdifanai/blood-dev-engines@v0.1.2 --path pkg/pubgrub` |
| `pkg/wasm_audit` | `blood_wasm_audit` | Bounds-checked WebAssembly v1 binary parser (LEB128 u32, sections `0`–`12`, canonical ordering, import/WASI capability grading, linear memory & table checks, top-10 function byte-bloat attribution, raw binary / hex / base64 input) | `blood pkg add github:mehdifanai/blood-dev-engines@v0.1.2 --path pkg/wasm_audit` |
| `pkg/doctor` | `blood_doctor` | Zero-capability Blood workspace & HOL Blood Scanner hygiene auditor (`DOC001`–`DOC008`): missing `caps:`, `std.os.Libc` bypasses, FFI wildcards, toolchain mismatches, unpinned GHA refs, committed `.wasm` / `.blood-db/`, missing workflows/docs | `blood pkg add github:mehdifanai/blood-dev-engines@v0.1.2 --path pkg/doctor` |

Additional workspace members:
- `wasm` (`blood_dev_engines_wasm`, `caps: []`): exports `dagre_layout`, `gha_audit`, `redos_analyze`, `pubgrub_solve`, `wasm_audit_module`, and `doctor_audit` with `0` host imports.
- `examples` (`dev_engines_cli`, `caps: [.Stdio, .Fs, .Env]`, zero `std.os.Libc`): native CLI wrapper supporting stdin and file inputs.

---

## Benchmarks

Measured locally on `Windows x64` (`blood 0.0.28`, `node v24.24.0`, `python 3.15.3`). Full methodology and peer scope caveats are in [bench/README.md](bench/README.md).

**Freestanding WASM size (all 6 engines combined, `--opt z --lto full`):** `356,613 B` raw · `146,102 B` gzip · **`117,294 B` (`114.5 KiB`) Brotli** · `0` host imports. (CI `Linux x64` Brotli size may differ slightly, ~0.3 KiB.)

| Engine (WASM C-ABI) | Median Latency | Throughput | Native CLI Spawn (10 runs) |
| --- | ---: | ---: | ---: |
| `wasm_audit_module` | `1.7 µs` | `588,235 ops/s` | `5.89 ms` |
| `doctor_audit` | `7.2 µs` | `138,889 ops/s` | `6.24 ms` |
| `gha_audit` (SARIF 2.1.0) | `13.3 µs` | `75,188 ops/s` | `5.87 ms` |
| `dagre_layout` (incl. SVG) | `28.4 µs` | `35,211 ops/s` | `6.26 ms` |
| `redos_analyze` (EDA + witness) | `26.0 µs` | `38,462 ops/s` | `6.02 ms` |
| `pubgrub_solve` (incl. verify) | `114.3 µs` | `8,749 ops/s` | `6.00 ms` |

Lighter peer micro-benchmarks (`bench_suite.mjs` & `peer_py.py`): Node.js `v24.24.0` regex/header scans (`dagre_mini_js` `5.7 µs`, `gha_regex_js` `1.4 µs`, `wasm_header_js` `0.4 µs`) and Python `3.15.3` (`gha_regex_py` `5.2 µs`, `wasm_header_py` `1.3 µs`) omit full Sugiyama routing/SVG, YAML block parsing/SARIF, and import/bloat grading.

---

## Quick Start

```bash
# Check, lint, and run all 47 unit + randomized pkg/verify property tests
blood --db .blood-db check --all-errors
blood --db .blood-db lint
blood --db .blood-db test --release

# Build and verify zero-import freestanding WebAssembly (all 6 engines)
blood --db .blood-db build blood_dev_engines_wasm --opt z --lto full --target wasm32-unknown-unknown --emit cdylib -o .blood-db/blood_dev_engines.wasm
node bench/verify_wasm.mjs .blood-db/blood_dev_engines.wasm

# Build and smoke-test native CLI (no std.os.Libc)
blood --db .blood-db build dev_engines_cli.main --release --opt 3 --lto full -o .blood-db/dev_engines_cli
node bench/smoke_cli.mjs .blood-db/dev_engines_cli
```

---

## Blood Ecosystem

- [blood-acp](https://github.com/mehdifanai/blood-acp) — Agent Client Protocol (ACP v1) SDK
- [blood-a2a](https://github.com/mehdifanai/blood-a2a) — Agent-to-Agent (A2A) protocol library
- [blood-lsp](https://github.com/mehdifanai/blood-lsp) — Language Server Protocol (LSP) engine
- [blood-policy](https://github.com/mehdifanai/blood-policy) — Pure capability & policy evaluator
- [blood-fhir](https://github.com/mehdifanai/blood-fhir) — HL7 FHIR R4 validator & HIPAA Safe Harbor de-identifier
- [blood-edf](https://github.com/mehdifanai/blood-edf) — European Data Format (EDF/EDF+) biosignal reader
- [blood-agent-suite](https://github.com/mehdifanai/blood-agent-suite) — Six zero-capability agent, capability, statechart & supply-chain libraries
- **blood-dev-engines** (this workspace) — Developer tooling, static security, ReDoS, PubGrub, WASM audit & hygiene engines
- [blood-biosignals](https://github.com/mehdifanai/blood-biosignals) — Six zero-capability biosignal, neuroimaging, motion-capture, biostatistics & disclosure-control packages
- [blood-science-kit](https://github.com/mehdifanai/blood-science-kit) — Six zero-capability cheminformatics, genomics, clinical trial, citation, MAVLink & clinical-math libraries

## License

MIT License &copy; 2026 Mehdi Fanai. See [LICENSE](LICENSE).
