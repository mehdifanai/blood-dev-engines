# Architecture

`blood-dev-engines` is structured as an 8-member Blood `v0.0.28` workspace:

```text
workspace.blood (toolchain: "0.0.28")
├── pkg/dagre         blood_dagre         caps: []   Sugiyama DAG layout + SVG
├── pkg/gha           blood_gha           caps: []   GHA workflow analyzer -> SARIF 2.1.0
├── pkg/redos         blood_redos         caps: []   NFA ReDoS EDA/IDA + DFA equivalence
├── pkg/pubgrub       blood_pubgrub       caps: []   PubGrub CDCL over RegistryCap
├── pkg/wasm_audit    blood_wasm_audit    caps: []   WASM binary parser & capability grader
├── pkg/doctor        blood_doctor        caps: []   Blood workspace / HOL hygiene auditor
├── wasm              blood_dev_engines_wasm  caps: []   6 @export C-ABI symbols (0 imports)
└── examples          dev_engines_cli     caps: [.Stdio, .Fs, .Env]  CLI wrapper (no Libc)
```

## Compile-Time Capability Boundary

Every library package under `pkg/*` declares `caps: []` with zero `ffi` and zero `allow_ffi`. The Blood compiler enforces that none of the six engines can access filesystems, networks, processes, environment variables, clocks, or standard I/O. Only `examples/package.blood` requests `.Stdio`, `.Fs`, and `.Env` (`.Env` is required by `std.os.args()` in Blood `v0.0.28`).

## Zero-Import WASM C-ABI Protocol

`wasm/lib.blood` exports six functions with identical buffer-negotiation semantics:

```blood
@export("<name>")
pub fn <name>(input: [u8], mut out: [u8]) -> i32
```

In `wasm32-unknown-unknown`, each slice lowers to `(ptr: i32, len: i32)`:
- Callers allocate scratch input/output buffers using `blood_alloc(size, 16) >>> 0`.
- If the UTF-8 JSON output fits in `out`, the function copies it into `out` and returns the byte length `>= 0`.
- If `out` is too small for the `n`-byte result, the function returns `-(n)` so the caller reallocates and retries once.
- Callers release scratch buffers via `blood_free(ptr, size)`.
- `wasm_audit_module` accepts raw `.wasm` binary bytes directly (`\0asm` magic) as well as `{ "hex": "..." }` or `{ "base64": "..." }` JSON wrappers.

## Zero Committed Binaries

Neither `.wasm` artifacts nor `.blood-db/` caches are committed to Git. Both `.github/workflows/ci.yml` and `.github/workflows/pages.yml` compile `blood_dev_engines_wasm` fresh from source on Linux LLVM `wasm32` and verify `imports.length === 0` with `bench/verify_wasm.mjs`.

## Self-Audit Finding

When `wasm_audit_module` audits the freshly built `blood_dev_engines.wasm` module itself, it reports:
- `grade: "B"`, `riskScore: 10`, `zeroImports: true`, `importCount: 0`, `exportCount: 11`, `functionCount: 576`, `codeBytes: 341072`, `memory.minPages: 17`.
- The single 10-point finding (`WASM002`) reflects that the LLVM `wasm32-unknown-unknown` linker emits linear memory without a declared `max` page bound.

## Engine Notes & Known Scope Bounds

- **`blood_dagre`**: Uses Kahn topological sort after DFS back-edge reversal, longest-path layering, dummy vertices for multi-rank edges, 8 alternating barycenter sweeps, overlap-free layer-centered coordinates, orthogonal/polyline edge bends, and XML-escaped SVG. All real-node pairwise non-overlap and monotonic layer-ordering invariants are verified by `pkg/verify`.
- **`blood_gha`**: Line/indentation YAML parser targeting GitHub Actions workflow constructs (`on`, `permissions`, `env`, `jobs`, `steps`, `uses`, `with`, `run` block scalars). Not a full YAML 1.2 anchor/alias parser.
- **`blood_redos`**: Bounded ASCII (`0..127`) Thompson NFA (`<= 512` states) with DFS-colored epsilon-path multiplicity for EDA (`MAX_EDA_PRODUCT = 131072`, allowing exact EDA up to `256` states; `257`–`512` cyclic states report `inconclusive`, and queue overflow breaks immediately at `MAX_EDA_QUEUE = 2048`) and loop-bridged / shared-alphabet / cycle-multiple / byte-grouped 3-state product cycle-bridge (`MAX_PRODUCT_QUEUE = 1024`, `MAX_PRODUCT_STEPS = 16,384`/pair, `MAX_TOTAL_PRODUCT_STEPS = 65,536` global, no length cap, parent-pointer word reconstruction) overlap verification for IDA (fast single-cycle search checks `cycle length <= 6`, while product cycle bridging resolves arbitrarily long cycles inside queue/step budgets and cleanly reports `inconclusive` when exhausted), plus bounded product subset construction (`<= 256` DFA states) for equivalence checks (reporting `unknown_limit` whenever truncated before proving incomparability). Backreferences and lookarounds are outside regular-language scope.
- **`blood_pubgrub`**: Implements PubGrub CDCL with interval `VersionSet` algebra and pure `RegistryCap` handler; step budget is capped at `512` iterations to guarantee termination on adversarial registries.
- **`blood_wasm_audit`**: Bounds-checked WebAssembly v1 binary parser across sections `0`–`12`, rejecting malformed magic/version, >5-byte u32 LEB128 overflows, and truncated payloads without trapping.
- **`blood_doctor`**: Textual manifest/workflow/source/file-list analyzer aligned with Blood `v0.0.28` `caps: []` hygiene and HOL Blood Scanner rules.
