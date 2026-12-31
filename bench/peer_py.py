#!/usr/bin/env python3
"""Python stdlib peer sanity benchmark on equivalent synthetic workloads."""
import json
import re
import time

GHA_SAMPLE = "\n".join([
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
    '      - run: echo "${{ github.event.issue.title }}"',
])

WASM_SAMPLE = bytes.fromhex("0061736d0100000001040160000003020100070701036e6f7000000a040102000b")


def py_gha_audit(text: str) -> str:
    findings = []
    has_prt = "pull_request_target" in text
    if re.search(r"permissions:\s*write-all", text):
        findings.append("GHA004")
    if has_prt and re.search(r"github\.event\.pull_request\.head\.(sha|ref)", text):
        findings.append("GHA002")
    if re.search(r"\$\{\{[^}]*(github\.event\.issue\.title|github\.head_ref)[^}]*\}\}", text):
        findings.append("GHA001")
    for ln in text.splitlines():
        m = re.search(r"uses:\s*([^\s#]+)", ln)
        if m and not m.group(1).startswith("./") and not re.search(r"@[0-9a-f]{40}$", m.group(1), re.I):
            findings.append("GHA003")
    return json.dumps({"ok": True, "findings": findings})


def py_wasm_header_audit(buf: bytes) -> str:
    if len(buf) < 8 or buf[:4] != b"\x00asm":
        return json.dumps({"ok": False})
    pos = 8
    sections = 0
    while pos < len(buf):
        _sec_id = buf[pos]
        pos += 1
        length = 0
        shift = 0
        while pos < len(buf):
            b = buf[pos]
            pos += 1
            length |= (b & 0x7F) << shift
            if (b & 0x80) == 0:
                break
            shift += 7
        sections += 1
        pos += length
    return json.dumps({"ok": True, "sections": sections})


def bench(fn, arg, iters=1000):
    for _ in range(50):
        fn(arg)
    samples = []
    for _ in range(iters):
        t0 = time.perf_counter_ns()
        fn(arg)
        t1 = time.perf_counter_ns()
        samples.append((t1 - t0) / 1000.0)
    samples.sort()
    med = samples[len(samples) // 2]
    return {"medianUs": round(med, 2), "opsPerSec": round(1_000_000 / max(med, 0.001))}


def main():
    out = {
        "gha_regex_py": bench(py_gha_audit, GHA_SAMPLE),
        "wasm_header_py": bench(py_wasm_header_audit, WASM_SAMPLE),
    }
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
