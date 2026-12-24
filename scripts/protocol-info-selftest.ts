#!/usr/bin/env bun
/**
 * Frozen pix_protocolInfo badges must match live gates + quantum + transport.
 * bun run test:protocol-info
 */

import { join } from "node:path";

import {
  PROTOCOL_INFO_FIXTURE,
  badgeTriple,
  badgesEqual,
  loadProtocolInfoFixture,
  snapshotProtocolInfoBadges,
} from "./protocol-info-fixture";

const ROOT = join(import.meta.dir, "..");

async function main() {
  console.log("═══ PROTOCOL INFO FIXTURE ═══\n");

  const live = await snapshotProtocolInfoBadges();
  const fixture = loadProtocolInfoFixture(ROOT);

  if (!badgesEqual(badgeTriple(live), badgeTriple(fixture))) {
    console.error("live:", JSON.stringify(badgeTriple(live), null, 2));
    console.error("fixture:", JSON.stringify(badgeTriple(fixture), null, 2));
    throw new Error(`${PROTOCOL_INFO_FIXTURE} drifted from pix_protocolInfo`);
  }
  console.log("▸ fixture gates match pix_protocolInfo ✓");
  console.log("▸ fixture quantum matches quantumStatus ✓");
  console.log("▸ fixture transport matches transportStatus ✓");

  if (live.transport.defaultMesh !== "sealed") {
    throw new Error("frozen transport defaultMesh must be sealed");
  }
  if (!/not a TLS/i.test(live.transport.claim)) {
    throw new Error("frozen transport claim must deny TLS replacement");
  }
  if (!live.quantum.gaps.some((g) => /PREPARING/.test(g))) {
    throw new Error("frozen quantum gaps must keep audit PREPARING");
  }
  console.log("▸ sealed default + honest gaps ✓");

  console.log("\n═══ PASS — protocolInfo badges frozen ═══");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
