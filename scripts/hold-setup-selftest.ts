#!/usr/bin/env bun
/**
 * Button hold setup — local screens, crowned genesis, no init, no operator copy.
 */

import { spawn } from "bun";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CROWNED_GENESIS_PREFIX } from "../src/lib/pixel/crowned-genesis";

const ROOT = join(import.meta.dir, "..");
let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}

console.log("═══ HOLD SETUP (buttons, one Earth) ═══\n");

const html = readFileSync(join(ROOT, "scripts/hold-setup.html"), "utf8");
const serverSrc = readFileSync(join(ROOT, "scripts/hold-setup.ts"), "utf8");
const route = readFileSync(join(ROOT, "src/routes/hold.tsx"), "utf8");
const note = readFileSync(join(ROOT, "docs/demos/friend-hold.md"), "utf8");
const doors = readFileSync(join(ROOT, "src/routes/doors.tsx"), "utf8");
const billboard = readFileSync(join(ROOT, "src/components/pixel/BillboardScreen.tsx"), "utf8");

for (const label of ["Open", "Join the public tip", "Check every pixel", "Seal the key", "Done"]) {
  check(html.includes(`>${label}<`) || html.includes(label), `setup screen ${label}`);
}
check(html.includes(CROWNED_GENESIS_PREFIX), "setup HTML shows genesis prefix");
check((html.match(/class="primary"/g) ?? []).length === 5, "one primary button per screen");
check(!/pixel init/i.test(html), "setup HTML does not offer pixel init");
check(
  !/new Earth/i.test(html) || /does not start a new one/i.test(html),
  "setup HTML stays on one Earth",
);

check(serverSrc.includes("--public-tip"), "join uses --public-tip");
check(serverSrc.includes("--require-crowned"), "join uses --require-crowned");
check(serverSrc.includes("verify:crowned"), "check uses verify:crowned");
check(serverSrc.includes("key"), "seal uses key seal");
check(serverSrc.includes('"seal"'), "seal command present");
check(!/\binit\b/.test(serverSrc), "server never runs init");
check(
  !/copyFile|cpSync|operator datadir/.test(serverSrc) ||
    /does not open an operator datadir/.test(serverSrc),
  "does not copy an operator folder",
);

check(route.includes('createFileRoute("/hold")'), "/hold route exists");
check(route.includes("/wallet") || route.includes("PhoneHoldCheck"), "/hold links wallet");
check(route.includes("PhoneHoldCheck"), "/hold mounts the phone check");
check(route.includes("hold-setup.zip"), "/hold offers the first-open download");
check(route.includes("CROWNED_GENESIS_PREFIX"), "/hold shows genesis prefix");
check(/check themselves/i.test(route), "/hold honest holder copy");
check(/does not pay PIX/i.test(route), "/hold does not invent a payout");
check(!/pixel init/i.test(route), "/hold does not offer init");
check(/do not install anything\s+first/i.test(route), "/hold says nothing to install first");
check(!/install Bun/i.test(route), "/hold does not ask a friend to install Bun");

check(/download/i.test(note), "friend note points at the download");
check(/Open/.test(note) && /Seal the key/.test(note), "friend note points at buttons");
check(!/pixel -- join/.test(note), "friend note is buttons, not a command list");
check(!/git clone/i.test(note), "friend note does not ask for git clone");
check(/do not install anything first/i.test(note), "friend note says nothing to install first");

check(doors.includes('to: "/hold"'), "/doors links hold setup");
check(billboard.includes('"/hold"'), "home nav links hold setup");

const datadir = mkdtempSync(join(tmpdir(), "pixel-hold-"));
const port = 18000 + Math.floor(Math.random() * 1000);
const proc = spawn({
  cmd: ["bun", "scripts/hold-setup.ts", "--datadir", datadir, "--port", String(port)],
  cwd: ROOT,
  stdout: "pipe",
  stderr: "pipe",
  env: { ...process.env, PIXEL_HOLD_NO_OPEN: "1" },
});

async function waitReady(): Promise<void> {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/status`);
      if (res.ok) return;
    } catch {
      // still booting
    }
    await Bun.sleep(80);
  }
  throw new Error("hold setup server did not start");
}

try {
  await waitReady();
  const page = await fetch(`http://127.0.0.1:${port}/`).then((r) => r.text());
  check(page.includes("Join the public tip"), "server serves Join screen");
  check(!/pixel init/i.test(page), "served page does not offer init");

  const before = (await fetch(`http://127.0.0.1:${port}/api/status`).then((r) => r.json())) as {
    step: string;
    genesisPrefix: string;
  };
  check(before.step === "open", "starts on Open");
  check(before.genesisPrefix === CROWNED_GENESIS_PREFIX, "status pins genesis prefix");

  const opened = (await fetch(`http://127.0.0.1:${port}/api/open`, { method: "POST" }).then((r) =>
    r.json(),
  )) as { step: string; opened: boolean };
  check(opened.opened === true, "Open prepares the holder folder");
  check(opened.step === "join", "Open advances to Join");
} finally {
  proc.kill();
  rmSync(datadir, { recursive: true, force: true });
}

console.log();
if (failures > 0) {
  console.error(`═══ FAIL — ${failures} ═══`);
  process.exit(1);
}
console.log("═══ PASS — hold setup is buttons on the one Earth ═══");
