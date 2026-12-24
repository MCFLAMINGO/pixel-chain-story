#!/usr/bin/env bun
/**
 * People path — recompute the post-quantum claim offline.
 *
 *   bun run people:verify-quantum
 *   bun run people:verify-quantum -- --compare tip-protocolInfo.json
 *
 * Loads frozen KATs, re-verifies them, prints quantumStatus / transportStatus.
 * Air-gap safe by default. No pixel init. No sequencing.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  DEFAULT_SCHEME,
  generatePixelKeypair,
  hexToBytes,
  signPixel,
  verifyPixel,
} from "../src/lib/pixel/index";
import { quantumStatus } from "../src/lib/pixel/scheme";
import { transportKemEnabled, transportStatus } from "../src/lib/pixel/transport-kem";
import {
  PROTOCOL_INFO_FIXTURE,
  badgeTriple,
  badgesEqual,
  badgesFromUnknown,
  loadProtocolInfoFixture,
  snapshotProtocolInfoBadges,
  withProductDefaultTransport,
} from "./protocol-info-fixture";

const ROOT = join(import.meta.dir, "..");
const VECTORS_PATH = join(ROOT, "src/lib/pixel/vectors/quantum-v1.json");

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  if (i < 0) return undefined;
  return process.argv[i + 1];
}

async function verifyKats(): Promise<void> {
  if (DEFAULT_SCHEME !== "PIX-ML-DSA-65") {
    throw new Error(`default birth is ${DEFAULT_SCHEME}, expected PIX-ML-DSA-65`);
  }

  process.env.PIXEL_DETERMINISTIC_SIG = "1";

  const raw = JSON.parse(readFileSync(VECTORS_PATH, "utf8")) as {
    version: number;
    message: string;
    "PIX-ML-DSA-65": { seed: string; publicKey: string; address: string; signature: string };
    "PIX-HASH-OTS-128": {
      seed: string;
      publicKey: string;
      address: string;
      signature: string;
      nextLeafAfterSign: number;
      signedDigestBits: number;
      commitmentHalfHexChars: number;
    };
  };
  if (raw.version !== 2) throw new Error(`vector version ${raw.version} — expected 2`);
  const msg = raw.message;

  const ml = await generatePixelKeypair("PIX-ML-DSA-65", hexToBytes(raw["PIX-ML-DSA-65"].seed));
  if (ml.publicKey !== raw["PIX-ML-DSA-65"].publicKey) throw new Error("ML-DSA public key drift");
  if (ml.address !== raw["PIX-ML-DSA-65"].address) throw new Error("ML-DSA address drift");
  if (!(await verifyPixel(msg, raw["PIX-ML-DSA-65"].signature, ml.publicKey))) {
    throw new Error("frozen ML-DSA signature failed verify");
  }
  const mlResign = await signPixel(msg, ml);
  if (mlResign !== raw["PIX-ML-DSA-65"].signature) {
    throw new Error("ML-DSA resign did not match the frozen signature");
  }
  console.log("PIX-ML-DSA-65  frozen signature verifies, and resigning matches");

  const ots = await generatePixelKeypair(
    "PIX-HASH-OTS-128",
    hexToBytes(raw["PIX-HASH-OTS-128"].seed),
  );
  if (ots.publicKey !== raw["PIX-HASH-OTS-128"].publicKey) throw new Error("OTS public key drift");
  if (ots.address !== raw["PIX-HASH-OTS-128"].address) throw new Error("OTS address drift");
  if (!(await verifyPixel(msg, raw["PIX-HASH-OTS-128"].signature, ots.publicKey))) {
    throw new Error("frozen OTS signature failed verify");
  }
  const otsResign = await signPixel(msg, ots);
  if (otsResign !== raw["PIX-HASH-OTS-128"].signature) {
    throw new Error("OTS resign did not match the frozen signature");
  }
  if (ots.nextLeaf !== raw["PIX-HASH-OTS-128"].nextLeafAfterSign) {
    throw new Error("OTS next leaf drift");
  }
  if (raw["PIX-HASH-OTS-128"].signedDigestBits < 256) throw new Error("OTS digest under 256 bits");
  console.log("PIX-HASH-OTS-128  frozen signature verifies, and resigning matches");
}

async function main(): Promise<void> {
  const comparePath = argValue("--compare");

  console.log("Pixel — check the quantum claim yourself");
  console.log("────────────────────────────────────────");
  console.log("Mode: offline. No network. No pixel init. You are verifying, not running a node.");
  console.log(
    "Phones stay on /wallet. This is the laptop check for signatures and claim badges.\n",
  );

  console.log("1. Frozen signatures");
  console.log(`   File: src/lib/pixel/vectors/quantum-v1.json`);
  await verifyKats();

  const liveEscape = !transportKemEnabled();
  const badges = await snapshotProtocolInfoBadges();
  const fixture = loadProtocolInfoFixture(ROOT);
  if (!badgesEqual(badgeTriple(badges), badgeTriple(fixture))) {
    throw new Error(
      `live badges drifted from ${PROTOCOL_INFO_FIXTURE} — the frozen claim no longer matches the code`,
    );
  }

  const q = withProductDefaultTransport(() => quantumStatus());
  const t = withProductDefaultTransport(() => transportStatus());

  console.log("\n2. What this copy of the code claims");
  console.log(`   Default signature: ${q.defaultScheme}`);
  console.log(`   Signatures: ${q.claim}`);
  console.log(`   Transport:  ${t.claim}`);
  console.log(`   Mesh default: ${t.defaultMesh}  ·  this check used product default (sealed)`);
  console.log(`   Gates on the wire: ${badges.gates.join(" ")}`);
  console.log("   Gaps still open:");
  for (const gap of q.gaps) console.log(`     · ${gap}`);
  for (const gap of t.gaps) console.log(`     · ${gap}`);

  console.log("\n3. Audit");
  console.log("   Scoped audit package prepared; external review pending.");
  console.log("   Status in docs/AUDIT.md: PREPARING. There is no external report link yet.");

  if (liveEscape) {
    console.log("\nNote: this shell has a plaintext debug escape set.");
    console.log("The printed transport claim is the product default (sealed), not that escape.");
  }

  if (comparePath) {
    const saved = badgesFromUnknown(JSON.parse(readFileSync(comparePath, "utf8")));
    if (!badgesEqual(saved, badgeTriple(fixture))) {
      throw new Error(
        `saved tip badges do not match ${PROTOCOL_INFO_FIXTURE} — curl again after the tip runs this code`,
      );
    }
    console.log(`\n4. Saved tip file matches the frozen badges (${comparePath})`);
  } else {
    console.log("\n4. Optional: curl a tip, then compare (needs network; skip on an air gap)");
    console.log("   curl -sS TIP/rpc -H 'content-type: application/json' \\");
    console.log(
      `     --data '{"jsonrpc":"2.0","id":1,"method":"pix_protocolInfo","params":[]}' \\`,
    );
    console.log("     > tip-protocolInfo.json");
    console.log("   bun run people:verify-quantum -- --compare tip-protocolInfo.json");
    console.log("   A live tip only matches after it is running this code.");
  }

  console.log("");
  console.log("Not claimed: quantum-proof forever, TLS replacement, audited, production L1.");
  console.log("VERIFIED — frozen signatures and claim badges match this copy of the code.");
}

main().catch((e) => {
  console.error("FAIL", e instanceof Error ? e.message : e);
  process.exit(1);
});
