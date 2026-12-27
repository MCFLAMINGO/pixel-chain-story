#!/usr/bin/env bun
/**
 * Cross-client check: TypeScript fixture expectations match the Python verify-only client.
 *
 * D5 — protocol ≠ this TypeScript repo. A second implementation (even verify-only)
 * that agrees on tip hash, merkle, supply, and era-aware PQ signatures is the
 * beginning of that split. Lab only — not a production claim.
 */

import { spawn } from "bun";
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const VENV_PY = join(ROOT, "clients/.venv/bin/python");
const VENV_PIP = join(ROOT, "clients/.venv/bin/pip");

let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}

async function run(cmd: string[]): Promise<{ code: number | null; out: string }> {
  const proc = spawn({
    cmd,
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  const code = await proc.exited;
  return { code, out };
}

async function pythonForClient(): Promise<string> {
  const system = await run(["python3", "-c", "import dilithium_py"]);
  if (system.code === 0) return "python3";

  if (!existsSync(VENV_PY)) {
    const created = await run(["python3", "-m", "venv", "clients/.venv"]);
    if (created.code !== 0) {
      throw new Error(`could not create clients/.venv:\n${created.out}`);
    }
  }
  const installed = await run([VENV_PIP, "install", "-r", "clients/requirements.txt"]);
  if (installed.code !== 0) {
    throw new Error(`could not install clients/requirements.txt:\n${installed.out}`);
  }
  return VENV_PY;
}

console.log("═══ SECOND CLIENT (Python verify-only) ═══\n");

const python = await pythonForClient();
const proc = spawn({
  cmd: [python, "clients/verify_crowned.py", "fixtures/crowned-47.json"],
  cwd: ROOT,
  stdout: "pipe",
  stderr: "pipe",
});
const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
const code = await proc.exited;

check(code === 0, "python verify_crowned.py exits 0");
check(/VERIFIED/.test(out), "Python client prints VERIFIED");
check(
  /merkleRoot recomputes/.test(out) || /merkleRoot/.test(out),
  "Python recomputes merkle roots",
);
check(/UTXO fold supply/.test(out) || /supply/.test(out), "Python checks supply vs emission");
check(/light-proof signatures verify/.test(out), "Python verifies light-proof signatures");
check(/spend signatures verify/.test(out), "Python verifies spend signatures");
check(/frozen quantum-v1/.test(out), "Python checks frozen quantum vectors");
check(/not a production claim/.test(out), "Python refuses a production claim");
check(!/Signatures not checked/.test(out), "Python no longer skips PQ signatures");
check(!/FAILED/.test(out), "no FAILED line");

console.log(
  out
    .trim()
    .split("\n")
    .slice(-5)
    .map((l) => `    ${l}`)
    .join("\n"),
);

console.log();
if (failures > 0) {
  console.error(out);
  console.error(`═══ FAIL — ${failures} ═══`);
  process.exit(1);
}
console.log("═══ PASS — a second client agrees on the crowned picture and its signatures ═══");
