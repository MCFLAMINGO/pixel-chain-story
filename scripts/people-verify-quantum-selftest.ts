#!/usr/bin/env bun
/**
 * people:verify-quantum must work offline, print claim badges, and refuse a drifted compare file.
 */

import { spawn } from "bun";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}

async function run(args: string[]): Promise<{ code: number | null; out: string }> {
  const proc = spawn({
    cmd: ["bun", "scripts/people-verify-quantum.ts", ...args],
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  const code = await proc.exited;
  return { code, out };
}

console.log("═══ PEOPLE VERIFY QUANTUM ═══\n");

const src = readFileSync(join(ROOT, "scripts/people-verify-quantum.ts"), "utf8");
check(!/submitMembership|sequenceBlock|createSequencerJoin/.test(src), "never sequences");
check(!/\bfetch\(|https?:\/\//.test(src), "default path does not hit the network");
check(/quantum-v1\.json/.test(src), "loads frozen quantum vectors");
check(/quantumStatus/.test(src) && /transportStatus/.test(src), "prints live claim badges");

{
  const { code, out } = await run([]);
  check(code === 0, "people:verify-quantum exits 0 offline");
  check(/VERIFIED/.test(out), "offline run reports verified");
  check(/PIX-ML-DSA-65/.test(out), "prints ML-DSA scheme");
  check(/Default sealed lab ML-KEM-768/.test(out), "prints sealed transport claim");
  check(/Scoped audit package prepared; external review pending/.test(out), "prints audit line");
  check(/curl a tip, then compare/i.test(out), "points at curl-then-compare");
  check(/pixel init/i.test(out), "says no pixel init");
  check(!/\baudited production\b/i.test(out), "does not claim audited production");
}

{
  const fixture = JSON.parse(
    readFileSync(join(ROOT, "fixtures/protocol-info-v1.json"), "utf8"),
  ) as {
    gates: string[];
    quantum: unknown;
    transport: unknown;
  };
  const dir = mkdtempSync(join(tmpdir(), "pix-qv-"));
  const good = join(dir, "tip-protocolInfo.json");
  writeFileSync(
    good,
    JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      result: { gates: fixture.gates, quantum: fixture.quantum, transport: fixture.transport },
    }),
  );
  const ok = await run(["--compare", good]);
  check(ok.code === 0, "--compare accepts a matching tip JSON-RPC body");
  check(/Saved tip file matches/.test(ok.out), "--compare reports a match");

  const bad = join(dir, "drift.json");
  writeFileSync(
    bad,
    JSON.stringify({
      gates: ["A"],
      quantum: fixture.quantum,
      transport: fixture.transport,
    }),
  );
  const drifted = await run(["--compare", bad]);
  check(drifted.code !== 0, "--compare fails when gates drift");
}

console.log();
if (failures > 0) {
  console.error(`═══ FAIL — ${failures} ═══`);
  process.exit(1);
}
console.log("═══ PASS — people can recompute the quantum claim offline ═══");
