# Changelog

## `0.1.2` — 2026-12-31

Patch release tightening step-budget accounting in `blood_redos` 3-state product cycle-bridge BFS, adding dead-end fan-out regression coverage, and refreshing measured `v0.1.2` artifacts across docs:

- `pkg/redos` (`blood_redos`): Accounted for and enforced `step_cap` identically at the start of all three nested loops (`e1`/`dp`, `e2`/`dq`, and `e3`/`db`) inside `bfs_product_cycle_bridge` before `!reach_p[vp]` / `!reach_q[vq]` / `!reach_q[vb]` skips, eliminating uncounted dead-end edge scans. Added `redos_product_bridge_dead_end_fanout_bounded` in `pkg/redos/redos_tests.blood` (`47 / 47` tests passing) covering the discriminating pattern `^(?:[ab]{3})+(?:a{0,25})z(?:[ab]{4})+(?:a{0,25})?$` (bounded `inconclusive` under both `analyze_patterns` and `analyze_json`) and the matching-period control `^(?:[ab]{3})+(?:a{0,30})z(?:[ab]{3})+(?:a{0,30})?$` (`safe`).
- `wasm` (`blood_dev_engines_wasm`): Freestanding `0`-import WASM module measured on `Windows x64` is `356,613 B` raw / `146,102 B` gzip / `117,294 B` (`114.5 KiB`) Brotli (`576` functions, `341,255 B` code section, `11` exports, `17` initial memory pages, self-audit grade `B` / risk `10`), passing `85 / 85` checks. CI `Linux x64` Brotli size may differ slightly (~0.3 KiB).
- All packages (`pkg/*`, `wasm`, `examples`), CLI usage banner (`examples/main.blood`), and studio logos bumped from `0.1.1` to `0.1.2`.

## `0.1.1` — 2026-12-31

Patch release adding 3-state product cycle-bridge detection in `blood_redos` Section 2b, expanding WASM and unit regression coverage, and synchronizing measured `v0.1.1` artifacts across docs:

- `pkg/redos` (`blood_redos`): Added byte-grouped, parent-pointer `bfs_product_cycle_bridge` (`MAX_PRODUCT_QUEUE = 1024`, `MAX_PRODUCT_STEPS = 16,384`/pair, `MAX_TOTAL_PRODUCT_STEPS = 65,536` global, no length cap) over `(u_p, u_q, u_b)` starting at `(p, q, p)` to detect multi-symbol cycle-bridged IDA pairs (`^.*(?:-|ab)(?:[ab][ab])+$`, `^.*(?:-|ab)(?:[ab]{2})+$`, `^.*(?:x|ab)(?:[ab]{3})+$`, `^.*(?:x|ab)(?:a[ab])+$`, `^.*(?:x|ab)(?:[ab]b)+$`, `^(?:ab)+(?:-|ab)(?:ab)+$`, `(abcdefgh)+.*(abcdefgh)+`, and `(abcdefghijklm)+.*(abcdefghijklm)+`), while keeping phase-locked unambiguous patterns (`^.*(?:x|ab)(?:[ab]a)+$`, `^.*(?:x|ab)(?:b[ab])+$`, `^.*-(?:[ab][ab])+$`, `^(?:aaa)+b(?:aaaaa)+$`, `^(?:\d{4})+-(?:\d{5})+$`) `safe`. Also broke immediately on `MAX_EDA_QUEUE` inside Section 1 EDA BFS to prevent queue-draining stalls on large cyclic quantifiers (`(a{0,50}z{25})*x(a{0,50}z{25})*` fails safely to `inconclusive` in `< 200 ms`).
- `wasm` (`blood_dev_engines_wasm`): Freestanding `0`-import WASM module now measures `356,430 B` raw / `146,028 B` gzip / `116,999 B` (`114.3 KiB`) Brotli (`576` functions, `341,072 B` code section, `11` exports, `17` initial memory pages, self-audit grade `B` / risk `10`), passing `85 / 85` checks.
- All packages (`pkg/*`, `wasm`, `examples`) and studio logos bumped from `0.1.0` to `0.1.1`.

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
