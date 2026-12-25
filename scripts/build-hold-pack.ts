#!/usr/bin/env bun
/**
 * Build public/hold-setup.zip — first-open pack for holding a verified copy.
 * Friend downloads this from /hold. No git clone on the people path.
 */

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

import {
  CROWNED_GENESIS_HASH,
  CROWNED_GENESIS_PREFIX,
  CROWNED_NETWORK_ID,
  PUBLIC_TIP_RPC_DEFAULT,
} from "../src/lib/pixel/crowned-genesis";

const ROOT = join(import.meta.dir, "..");
const PACK = join(ROOT, "public/hold-setup");
const ZIP = join(ROOT, "public/hold-setup.zip");

mkdirSync(PACK, { recursive: true });

writeFileSync(
  join(PACK, "CROWNED.json"),
  `${JSON.stringify(
    {
      networkId: CROWNED_NETWORK_ID,
      genesisPrefix: CROWNED_GENESIS_PREFIX,
      genesisHash: CROWNED_GENESIS_HASH,
      primaryRpc: PUBLIC_TIP_RPC_DEFAULT,
      repo: "https://github.com/MCFLAMINGO/pixel-chain-story",
      archive: "https://github.com/MCFLAMINGO/pixel-chain-story/archive/refs/heads/main.zip",
      role: "hold-verified-copy",
    },
    null,
    2,
  )}\n`,
);

const required = [
  "OPEN-ME.html",
  "README.txt",
  "CROWNED.json",
  "start-hold.sh",
  "start-hold.ps1",
  "start-hold.bat",
];
for (const f of required) {
  const p = join(PACK, f);
  if (!statSync(p).isFile()) throw new Error(`hold-setup pack missing ${f}`);
}

for (const f of ["start-hold.sh", "start-hold.ps1", "OPEN-ME.html", "README.txt"]) {
  const body = readFileSync(join(PACK, f), "utf8");
  if (!body.includes(CROWNED_GENESIS_PREFIX)) {
    throw new Error(`${f} must pin genesis prefix ${CROWNED_GENESIS_PREFIX}`);
  }
  if (/pixel init/i.test(body)) {
    throw new Error(`${f} must not offer pixel init`);
  }
  if (/\bgit clone\b/i.test(body)) {
    throw new Error(`${f} must not ask a friend to git clone`);
  }
}

for (const f of ["start-hold.sh", "start-hold.ps1"]) {
  const body = readFileSync(join(PACK, f), "utf8");
  if (/Install from https:\/\/bun\.sh/i.test(body) || /Bun is required/i.test(body)) {
    throw new Error(`${f} must not ask a friend to install Bun by hand`);
  }
  if (!body.includes("github.com/oven-sh/bun/releases/latest/download")) {
    throw new Error(`${f} must fetch Bun when it is missing`);
  }
}

const files = readdirSync(PACK).filter((n) => !n.startsWith("."));
const zip = spawnSync("zip", ["-q", "-r", ZIP, ...files.map((f) => `hold-setup/${f}`)], {
  cwd: join(ROOT, "public"),
  encoding: "utf8",
});
if (zip.status !== 0) {
  throw new Error(`zip failed: ${zip.stderr || zip.stdout}`);
}

console.log(`wrote ${ZIP}`);
