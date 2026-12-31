# Changelog

## `0.1.0` — 2026-12-31

Initial multi-package Blood `v0.0.28` workspace release containing six zero-capability (`caps: []`) developer engines, a freestanding `0`-import WebAssembly module (`112.4 KiB` Brotli), a native `std.sys`-only CLI, SHA-pinned CI/Pages/Release/Blood-Scan workflows, and an anti-slop browser WASM Studio:

- `pkg/dagre` (`blood_dagre`): Sugiyama hierarchical DAG layout (DFS cycle breaking, longest-path layering, dummy vertices, 8-sweep barycenter crossing minimization, overlap-free TB/LR coordinate assignment, orthogonal/polyline edge routing, XML-escaped deterministic SVG + JSON output, and geometric invariant verifier).
- `pkg/gha` (`blood_gha`): GitHub Actions workflow security analyzer emitting SARIF 2.1.0 (`GHA001`–`GHA007`: `${{ }}` expression injection in `run:`, `pull_request_target` head checkout, unpinned tags, `write-all` / missing permissions, `ACTIONS_STEP_DEBUG` / cache hazard, `persist-credentials`).
- `pkg/redos` (`blood_redos`): Regex AST parser, Thompson NFA builder, DFS-multiplicity product-graph EDA/IDA detector with minimal exploit witness synthesis and NFA path-count verification, plus bounded ASCII DFA subset/equivalence checker.
- `pkg/pubgrub` (`blood_pubgrub`): SemVer & interval-algebra PubGrub CDCL dependency resolver parameterized over pure `RegistryCap` algebraic effect, with incompatibility derivation trees and post-solve soundness verifier.
- `pkg/wasm_audit` (`blood_wasm_audit`): Bounds-checked WebAssembly binary parser (LEB128 u32, sections 0–12, canonical order check, import/WASI capability grading, linear memory & table checks, top-10 function byte-bloat attribution, raw binary / hex / base64 wrapper).
- `pkg/doctor` (`blood_doctor`): Zero-capability Blood workspace & HOL Blood Scanner hygiene auditor (`DOC001`–`DOC008`).
- `wasm` (`blood_dev_engines_wasm`): Freestanding `0`-import C-ABI WASM bridge exporting all six entrypoints (`350,122 B` raw / `143,520 B` gzip / `115,126 B` Brotli).
- `examples` (`dev_engines_cli`): Native CLI wrapper (`caps: [.Stdio, .Fs, .Env]`, no `std.os.Libc`) supporting stdin and file paths.
