## Summary

- What changed and why?
- Which workspace package(s) (`pkg/dagre`, `pkg/gha`, `pkg/redos`, `pkg/pubgrub`, `pkg/wasm_audit`, `pkg/doctor`, `wasm`, `examples`) are affected?

## Verification Checklist

- [ ] `blood check --all-errors` passes
- [ ] `blood lint` passes with zero warnings/errors
- [ ] `blood test --release` passes (including `pkg/verify` property checks)
- [ ] Zero `caps` added to `pkg/*` or `wasm/package.blood` (`caps: []`)
- [ ] Zero `std.os.Libc` / `std.os.print` / `std.os.eprint` / `std.os.exit` usage
- [ ] Zero `.wasm`, `.blood-db/`, or compiled binaries staged
- [ ] If WASM exports changed, `node bench/verify_wasm.mjs` passes with `imports.length === 0`
