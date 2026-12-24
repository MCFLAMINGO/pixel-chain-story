#!/usr/bin/env bun
/**
 * First-open hold pack — download from /hold, no git clone on the people path.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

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

console.log("═══ HOLD PACK (first open) ═══\n");

const build = spawnSync("bun", ["scripts/build-hold-pack.ts"], {
  cwd: ROOT,
  encoding: "utf8",
});
check(build.status === 0, `hold pack builds${build.status !== 0 ? ` — ${build.stderr}` : ""}`);

const pack = join(ROOT, "public/hold-setup");
const zip = join(ROOT, "public/hold-setup.zip");
check(existsSync(zip) && statSync(zip).size > 100, "public/hold-setup.zip exists");
check(existsSync(join(pack, "OPEN-ME.html")), "OPEN-ME.html present");
check(existsSync(join(pack, "start-hold.sh")), "start-hold.sh present");
check(existsSync(join(pack, "start-hold.bat")), "start-hold.bat present");
check(existsSync(join(pack, "start-hold.ps1")), "start-hold.ps1 present");

const crowned = JSON.parse(readFileSync(join(pack, "CROWNED.json"), "utf8")) as {
  genesisPrefix: string;
  role: string;
};
check(crowned.genesisPrefix === CROWNED_GENESIS_PREFIX, "pin genesis prefix");
check(crowned.role === "hold-verified-copy", "role is hold-verified-copy");

for (const f of ["start-hold.sh", "start-hold.ps1", "OPEN-ME.html", "README.txt"]) {
  const body = readFileSync(join(pack, f), "utf8");
  check(body.includes(CROWNED_GENESIS_PREFIX), `${f} pins genesis`);
  check(!/pixel init/i.test(body), `${f} does not offer init`);
  check(!/\bgit clone\b/i.test(body), `${f} does not ask for git clone`);
}

const route = readFileSync(join(ROOT, "src/routes/hold.tsx"), "utf8");
check(route.includes("hold-setup.zip"), "/hold offers the download");
check(/Download Hold Pixel/i.test(route), "/hold names the one download");
check(!/Clone this repo/i.test(route), "/hold does not ask a friend to clone");
check(!/pixel init/i.test(route), "/hold does not offer init");
check(/does not pay PIX/i.test(route), "/hold keeps honest reward copy");

const note = readFileSync(join(ROOT, "docs/demos/friend-hold.md"), "utf8");
check(/download/i.test(note), "friend note points at the download");
check(!/git clone/i.test(note), "friend note does not ask for git clone");

const work = mkdtempSync(join(tmpdir(), "pixel-hold-pack-"));
const prep = spawnSync("bash", [join(pack, "start-hold.sh")], {
  cwd: ROOT,
  encoding: "utf8",
  env: {
    ...process.env,
    PIXEL_HOLD_SRC: ROOT,
    PIXEL_HOLD_WORK: work,
    PIXEL_HOLD_PREPARE_ONLY: "1",
  },
});
check(
  prep.status === 0,
  `starter prepares from a local Pixel folder${prep.status !== 0 ? ` — ${prep.stderr || prep.stdout}` : ""}`,
);
check(/f1d193f62d54e982/.test(`${prep.stdout}${prep.stderr}`), "starter prints genesis prefix");
rmSync(work, { recursive: true, force: true });

console.log();
if (failures > 0) {
  console.error(`═══ FAIL — ${failures} ═══`);
  process.exit(1);
}
console.log("═══ PASS — hold pack is the first-open download ═══");
