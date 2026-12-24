/**
 * ML-DSA native ULA + EVM twin projection + gate commit.
 * bun scripts/ula-mldsa-selftest.ts
 */
import { verifyAttestation } from "../src/lib/pixel/bridge";
import { balanceOf, createGenesis } from "../src/lib/pixel/chain";
import { generateLightKeypair } from "../src/lib/pixel/crypto";
import { forgePersonalSource } from "../src/lib/pixel/custody";
import { schemeFromSignature, generatePixelKeypair } from "../src/lib/pixel/scheme";
import {
  buildMldsaGateReceipt,
  labMldsaUlaChain,
  projectMldsaUlaToEvmTwin,
  verifyMldsaGateReceiptOffline,
} from "../src/lib/pixel/ula-mldsa";
import { illuminateIngress, ingressUsd } from "../src/lib/pixel/worldlight";

async function main() {
  console.log("═══ ULA × ML-DSA ═══\n");

  const { state, attestation } = await labMldsaUlaChain();
  const trusted = state.sequencers.map((s) => s.address);
  const v = await verifyAttestation(attestation, trusted);
  if (!v.ok) throw new Error(v.reason ?? "native ULA failed");
  const alg = schemeFromSignature(attestation.lightProof.signature);
  if (alg !== "PIX-ML-DSA-65") throw new Error(`want ML-DSA light proof, got ${alg}`);
  console.log("▸ native ULA verifies under PIX-ML-DSA-65 sequencer ✓");

  const { pkg } = await projectMldsaUlaToEvmTwin(attestation);
  if (pkg.scheme !== "PIX-HASH-OTS-256-KECCAK") throw new Error("twin scheme drift");
  console.log("▸ projected to keccak-OTS EVM twin ✓");

  const gate = await buildMldsaGateReceipt(attestation, trusted);
  if (!gate.ok) throw new Error(gate.reason);
  if (gate.receipt.commit.length !== 64) throw new Error("commit len");
  if (gate.receipt.mldsaPkHash.length !== 64) throw new Error("pkHash len");
  const recomputed = verifyMldsaGateReceiptOffline(gate.receipt);
  if (!recomputed.ok) throw new Error(recomputed.reason);
  console.log("▸ off-chain ML-DSA gate receipt commit ✓", gate.receipt.commit.slice(0, 16) + "…");

  const tampered = { ...gate.receipt, commit: "00".repeat(32) as typeof gate.receipt.commit };
  const bad = verifyMldsaGateReceiptOffline(tampered);
  if (bad.ok) throw new Error("tampered commit must fail offline recompute");
  console.log("▸ tampered gate commit fails offline recompute ✓");

  // Shine-in credit binds a Pixel-side ML-DSA gate receipt people can recompute.
  const you = await forgePersonalSource("ula-shine");
  const vault = await generatePixelKeypair("PIX-ML-DSA-65");
  const shineState = await createGenesis(vault);
  const prepared = await ingressUsd(
    5,
    { address: you.source.address, localId: "ula-shine" },
    "ula-shine-wire-5",
  );
  const shone = await illuminateIngress({
    prepared,
    state: shineState,
    bridgeVault: vault,
    sequencer: vault,
  });
  if (shone.pixCredited !== 5) throw new Error("shine-in credit");
  if (!shone.mldsaGateReceipt) {
    throw new Error("credit without ML-DSA gate binding must fail");
  }
  const shineOffline = verifyMldsaGateReceiptOffline(shone.mldsaGateReceipt);
  if (!shineOffline.ok) throw new Error(shineOffline.reason);
  if (balanceOf(shone.state, you.source.address) !== 5) throw new Error("shine-in balance");
  console.log("▸ shine-in credit attaches recomputable ML-DSA gate receipt ✓");

  // OTS-only / undeclared vault+sequencer must not credit.
  const ots = await generateLightKeypair();
  const otsState = await createGenesis(ots);
  const otsPrepared = await ingressUsd(
    5,
    { address: you.source.address, localId: "ula-shine" },
    "ula-shine-ots-5",
  );
  const beforeOts = balanceOf(otsState, you.source.address);
  let otsBlocked = false;
  try {
    await illuminateIngress({
      prepared: otsPrepared,
      state: otsState,
      bridgeVault: ots,
      sequencer: ots,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!/PIX-ML-DSA-65/.test(msg)) throw e;
    otsBlocked = true;
  }
  if (!otsBlocked) throw new Error("OTS shine-in must fail closed");
  if (balanceOf(otsState, you.source.address) !== beforeOts) {
    throw new Error("OTS shine-in moved PIX");
  }
  console.log("▸ OTS-only shine-in refused; balances unchanged ✓");
  console.log("▸ (on-chain Dilithium verify still PENDING — see docs/ULA-MLDSA.md)");

  console.log("\n═══ PASS — ML-DSA ULA path (native + twin + gate + shine-in) ═══");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
