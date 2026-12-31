# Security Policy

## Architecture & Compile-Time Isolation

`blood-dev-engines` enforces strict least-privilege isolation at compile time on Blood `v0.0.28`:

- **Zero host capabilities on all six core packages (`caps: []`):** `pkg/dagre`, `pkg/gha`, `pkg/redos`, `pkg/pubgrub`, `pkg/wasm_audit`, and `pkg/doctor` declare `caps: []`, zero `ffi`, and zero `allow_ffi`. The Blood compiler rejects any reference to `std.sys.Fs`, `std.sys.Net`, `std.sys.Process`, `std.sys.Env`, `std.sys.Clock`, `std.sys.Stdio`, or `std.os.Libc`.
- **Freestanding zero-import WebAssembly (`wasm/`):** `blood_dev_engines_wasm` declares `caps: []` and exports only six C-ABI functions (`dagre_layout`, `gha_audit`, `redos_analyze`, `pubgrub_solve`, `wasm_audit_module`, `doctor_audit`) with **`0` host imports** and **`0` native C FFI imports**.
- **Isolated CLI wrapper (`examples/`):** `dev_engines_cli` is a separate workspace member (`caps: [.Stdio, .Fs, .Env]`, no `std.os.Libc`) reading inputs via `std.sys.Stdio` / `std.sys.Fs`.
- **Pre-alpha runtime note:** Blood `v0.0.28` is pre-1.0 software. All analyzers should be treated as assistive developer tooling, not sole security gates for high-assurance environments.

## Supported Versions

| Version | Supported |
| --- | --- |
| `0.1.x` | Yes |

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities (such as a ReDoS false negative, GHA bypass, WASM parser panic/OOB, or SVG escaping bug). Instead, report privately via **GitHub Security Advisories** (`https://github.com/mehdifanai/blood-dev-engines/security/advisories/new`) using synthetic minimal reproduction inputs.
