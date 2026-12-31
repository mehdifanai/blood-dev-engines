# Contributing to `blood-dev-engines`

Thank you for contributing to `blood-dev-engines`.

## Core Invariants

1. **Zero capabilities on core packages (`caps: []`):** Every `pkg/<name>/package.blood` and `wasm/package.blood` must keep `caps: []`. All `pkg/*` members must keep zero `ffi` and zero `allow_ffi`.
2. **No `std.os.Libc`:** Never use `std.os.Libc`, `std.os.print`, `std.os.eprint`, or `std.os.exit` anywhere in the workspace.
3. **Never commit binaries or stores:** Never commit `.wasm`, `.blood-db/`, `_site/`, or native executables. CI and GitHub Pages compile WebAssembly freshly from source.
4. **Synthetic fixtures only:** All tests, benchmarks, and docs must use synthetic public inputs (no credentials, tokens, hostnames, or personal data).
5. **SHA-pinned workflows:** Every third-party GitHub Action in `.github/workflows/*.yml` must remain pinned to a full 40-character commit SHA.

## Local Verification

```bash
blood check --all-errors
blood lint
blood test --release
blood build blood_dev_engines_wasm --opt z --lto full --target wasm32-unknown-unknown --emit cdylib -o .blood-db/blood_dev_engines.wasm
node bench/verify_wasm.mjs .blood-db/blood_dev_engines.wasm
blood build dev_engines_cli.main --release --opt 3 --lto full -o .blood-db/dev_engines_cli
node bench/smoke_cli.mjs .blood-db/dev_engines_cli
```

## Pull Request Workflow

1. Branch from `main` using a descriptive branch name (`feat/...`, `fix/...`, `docs/...`).
2. Include unit tests and/or `verify.property` checks covering every behavior change.
3. Open a pull request targeting `main` with a concise summary and verification output.
