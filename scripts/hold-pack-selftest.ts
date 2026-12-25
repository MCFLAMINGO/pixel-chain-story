#!/usr/bin/env bun
/**
 * First-open hold pack — download from /hold, no git clone on the people path.
 */

import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";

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

for (const f of ["start-hold.sh", "start-hold.ps1"]) {
  const body = readFileSync(join(pack, f), "utf8");
  check(!/Install from https:\/\/bun\.sh/i.test(body), `${f} does not ask to install Bun`);
  check(!/Bun is required/i.test(body), `${f} does not stop when Bun is missing`);
  check(body.includes("github.com/oven-sh/bun/releases/latest/download"), `${f} can fetch Bun`);
}

const route = readFileSync(join(ROOT, "src/routes/hold.tsx"), "utf8");
check(route.includes("hold-setup.zip"), "/hold offers the download");
check(/Download Hold Pixel/i.test(route), "/hold names the one download");
check(/do not install anything\s+first/i.test(route), "/hold says nothing to install first");
check(!/Clone this repo/i.test(route), "/hold does not ask a friend to clone");
check(!/pixel init/i.test(route), "/hold does not offer init");
check(/does not pay PIX/i.test(route), "/hold keeps honest reward copy");
check(!/install Bun/i.test(route), "/hold does not ask a friend to install Bun");

const note = readFileSync(join(ROOT, "docs/demos/friend-hold.md"), "utf8");
check(/download/i.test(note), "friend note points at the download");
check(/do not install anything first/i.test(note), "friend note says nothing to install first");
check(!/git clone/i.test(note), "friend note does not ask for git clone");
check(!/install Bun/i.test(note), "friend note does not ask to install Bun");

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

console.log("\n── starter without Bun on PATH (fixture fetch) ──");
const noBunHome = mkdtempSync(join(tmpdir(), "pixel-hold-nobun-home-"));
const noBunWork = mkdtempSync(join(tmpdir(), "pixel-hold-nobun-work-"));
const bunHome = join(noBunHome, ".bun");
const fixtureDir = mkdtempSync(join(tmpdir(), "pixel-hold-bun-fixture-"));
const fixtureLayout = join(fixtureDir, "bun-linux-x64");
mkdirSync(fixtureLayout, { recursive: true });
copyFileSync(process.execPath, join(fixtureLayout, "bun"));
chmodSync(join(fixtureLayout, "bun"), 0o755);
const zipFix = spawnSync("zip", ["-q", "-r", "bun.zip", "bun-linux-x64"], {
  cwd: fixtureDir,
  encoding: "utf8",
});
check(zipFix.status === 0, "fixture Bun zip builds");

const strippedPath = "/usr/bin:/bin:/usr/sbin:/sbin";
const whichBun = spawnSync("bash", ["-c", "command -v bun || true"], {
  encoding: "utf8",
  env: { PATH: strippedPath, HOME: noBunHome },
});
check(!whichBun.stdout.trim(), "Bun is absent from the stripped PATH");

const fixturePort = 19000 + Math.floor(Math.random() * 1000);
const fixtureServer = spawn(
  "python3",
  ["-m", "http.server", String(fixturePort), "--bind", "127.0.0.1"],
  {
    cwd: fixtureDir,
    stdio: "ignore",
  },
);
const fixtureUrl = `http://127.0.0.1:${fixturePort}/bun.zip`;

async function waitFixture(): Promise<void> {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(fixtureUrl);
      if (res.ok) return;
    } catch {
      // still booting
    }
    await Bun.sleep(50);
  }
  throw new Error("fixture Bun server did not start");
}

try {
  await waitFixture();
  check(true, "fixture Bun zip is served over HTTP");
  const fetched = spawnSync("bash", [join(pack, "start-hold.sh")], {
    cwd: ROOT,
    encoding: "utf8",
    env: {
      PATH: strippedPath,
      HOME: noBunHome,
      PIXEL_HOLD_SRC: ROOT,
      PIXEL_HOLD_WORK: noBunWork,
      PIXEL_HOLD_BUN_HOME: bunHome,
      PIXEL_HOLD_BUN_URL: fixtureUrl,
      PIXEL_HOLD_PREPARE_ONLY: "1",
    },
  });
  const fetchedOut = `${fetched.stdout}${fetched.stderr}`;
  check(
    fetched.status === 0,
    `starter proceeds without Bun on PATH${fetched.status !== 0 ? ` — ${fetchedOut}` : ""}`,
  );
  check(
    /Fetching a helper this laptop needs/.test(fetchedOut),
    "starter fetches the missing helper",
  );
  check(/f1d193f62d54e982/.test(fetchedOut), "no-Bun starter prints genesis prefix");
  check(
    !/install Bun/i.test(fetchedOut) && !/Bun is required/i.test(fetchedOut),
    "no-Bun starter does not ask to install Bun",
  );
  const installed = join(bunHome, "bin", "bun");
  check(
    existsSync(installed) && statSync(installed).isFile(),
    "fetched helper lands in the laptop helper folder",
  );
  const ver = spawnSync(installed, ["--version"], { encoding: "utf8" });
  check(ver.status === 0 && /\d+\.\d+/.test(ver.stdout), "fetched helper runs");
} finally {
  fixtureServer.kill();
  rmSync(noBunHome, { recursive: true, force: true });
  rmSync(noBunWork, { recursive: true, force: true });
  rmSync(fixtureDir, { recursive: true, force: true });
}

console.log();
if (failures > 0) {
  console.error(`═══ FAIL — ${failures} ═══`);
  process.exit(1);
}
console.log("═══ PASS — hold pack is the first-open download ═══");
