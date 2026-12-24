/**
 * Bridge custody inversion — foreign receipt ≠ master PIX release.
 * bun scripts/bridge-custody-selftest.ts
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BRIDGE_CUSTODY_AXIOM,
  BridgeCustodyError,
  LockFeeder,
  One,
  assertVaultReleaseAuthorized,
  balanceOf,
  bridgeThesis,
  createGenesis,
  foreignVerifyIsReceiptOnly,
  forgePersonalSource,
  generateLightKeypair,
  generatePixelKeypair,
  illuminateIngress,
  prepareIngress,
  verifyAttestation,
  verifyEvmUlaPackage,
  verifyMldsaGateReceiptOffline,
  verifyStoredShineInGate,
  type EvmOtsSignature,
  type EvmUlaPackage,
  type PreparedIngress,
} from "../src/lib/pixel";

function strip0x(h: string): string {
  return h.replace(/^0x/, "");
}

async function main() {
  console.log("═══ BRIDGE CUSTODY INVERSION ═══\n");
  console.log("law:", BRIDGE_CUSTODY_AXIOM);

  if (One.law.bridgeCustody !== BRIDGE_CUSTODY_AXIOM) {
    throw new Error("One.law.bridgeCustody mismatch");
  }
  const thesis = bridgeThesis();
  if (!thesis.custody.includes("receipts only")) {
    throw new Error("bridgeThesis missing custody inversion");
  }
  const receiptOnly = foreignVerifyIsReceiptOnly();
  if (receiptOnly.releasesMasterPix !== false) {
    throw new Error("foreign verify must not release master PIX");
  }
  console.log("▸ axiom + thesis ✓");

  const you = await forgePersonalSource("vault-you");
  const vault = await generatePixelKeypair("PIX-ML-DSA-65");
  let state = await createGenesis(vault);
  const before = balanceOf(state, you.source.address);

  // (a) Foreign ULA verify alone — Pixel balances unchanged
  const fixture = JSON.parse(readFileSync(resolve("fixtures/ula-evm-v1.json"), "utf8"));
  const sig: EvmOtsSignature = {
    alg: fixture.signature.alg,
    leafIndex: fixture.signature.leafIndex,
    leafPublicKey: strip0x(fixture.signature.leafPublicKey),
    authPath: fixture.signature.authPath.map(strip0x),
    revealed: fixture.signature.revealed.map(strip0x),
    complements: fixture.signature.complements.map(strip0x),
  };
  const pkg: EvmUlaPackage = {
    version: 1,
    scheme: "PIX-HASH-OTS-256-KECCAK",
    sequence: fixture.sequence,
    prevHash: strip0x(fixture.prevHash),
    beacon: strip0x(fixture.beacon),
    pixelHash: strip0x(fixture.pixelHash),
    merkleRoot: strip0x(fixture.merkleRoot),
    pixelIndex: fixture.pixelIndex,
    messageHash: strip0x(fixture.messageHash),
    sequencerRoot: strip0x(fixture.sequencerRoot),
    message: {
      direction: "shineOut",
      nonce: "1",
      amount: 1,
      asset: "PIX",
      fromAddress: "pix1",
      toChain: "ethereum",
      toAddress: "0x",
    },
    signature: sig,
  };
  const v = verifyEvmUlaPackage(pkg);
  if (!v.ok) throw new Error(`ULA verify should pass: ${v.reason}`);
  const afterVerify = balanceOf(state, you.source.address);
  if (afterVerify !== before) {
    throw new Error("foreign ULA verify alone moved Pixel balance — custody law broken");
  }
  console.log("▸ foreign ULA verify alone → Δbalance=0 ✓");

  // (b) Value release without foreign receipt must fail
  const forgedArtifact = {
    name: "forged",
    kind: "other" as const,
    digest: "aa".repeat(64),
    languages: ["any"],
    originHost: "unknown" as const,
  };
  const forged: PreparedIngress = {
    request: {
      kind: "usd_value",
      name: "forged",
      ownerAddress: you.source.address,
      ownerLocalId: "vault-you",
      // deliberately no valueLock
    },
    artifact: forgedArtifact,
    continuity: {
      artifact: forgedArtifact,
      state: "in_superposition",
      registeredAt: Date.now(),
      note: "forged",
    },
    pixCredit: 5,
    bridgeMessage: {
      direction: "shineIn",
      nonce: "x",
      amount: 5,
      asset: "USDC",
      fromAddress: "fake",
      toChain: "pixel",
      toAddress: you.source.address,
    },
    preparedAt: Date.now(),
  };
  let blocked = false;
  try {
    assertVaultReleaseAuthorized(forged);
  } catch (e) {
    if (e instanceof BridgeCustodyError && e.code === "value_release_without_receipt") {
      blocked = true;
    } else throw e;
  }
  if (!blocked) throw new Error("expected value_release_without_receipt");
  console.log("▸ PIX credit without foreign receipt rejected ✓");

  // (c) Receipt → feed → illuminateIngress → PIX moves (vault path)
  const feeder = LockFeeder.createState();
  const rail = LockFeeder.createRail();
  const eoa = "0xLocker";
  LockFeeder.mintUsdc(rail, eoa, 10);
  const receipt = await LockFeeder.lockUsdc({
    rail,
    locker: eoa,
    humanUsd: 5,
    pixelRecipient: you.source.address,
  });
  const prepared = await LockFeeder.feed({
    receipt,
    ownerLocalId: "vault-you",
    feeder,
    rail,
  });
  assertVaultReleaseAuthorized(prepared);
  const res = await illuminateIngress({
    prepared,
    state,
    bridgeVault: vault,
    sequencer: vault,
  });
  LockFeeder.consume(feeder, receipt.lockDigest);
  state = res.state;
  const after = balanceOf(state, you.source.address);
  if (after !== before + 5) {
    throw new Error(`vault release want ${before + 5} got ${after}`);
  }
  if (!res.mldsaGateReceipt) {
    throw new Error("PIX credit without ML-DSA gate binding must fail");
  }
  const bound = verifyMldsaGateReceiptOffline(res.mldsaGateReceipt);
  if (!bound.ok) throw new Error(`gate binding: ${bound.reason}`);
  if (!res.shineInGateJournal || !res.tipMark?.mldsaGateReceipt) {
    throw new Error("value shine-in must store the gate receipt on tip-mark / journal");
  }
  const stored = verifyStoredShineInGate(res.shineInGateJournal);
  if (!stored.ok) throw new Error(`stored gate receipt: ${stored.reason}`);
  console.log("▸ LockFeeder + illuminateIngress → +5 PIX + ML-DSA gate receipt ✓");

  // Native attestation verify is still receipt-only — it must not move PIX.
  if (!res.attestationJson) throw new Error("shine-in missing attestation");
  const att = JSON.parse(res.attestationJson) as Parameters<typeof verifyAttestation>[0];
  const native = await verifyAttestation(
    att,
    state.sequencers.map((s) => s.address),
  );
  if (!native.ok) throw new Error(native.reason ?? "native shine-in attestation failed");
  if (balanceOf(state, you.source.address) !== after) {
    throw new Error("native attestation verify moved Pixel balance — custody law broken");
  }
  console.log("▸ native attestation verify alone → Δbalance=0 ✓");

  // Stored journal / tip-mark recompute is still receipt-only — it must not move PIX.
  const storedAgain = verifyStoredShineInGate(res.shineInGateJournal);
  if (!storedAgain.ok) throw new Error(storedAgain.reason);
  const markAgain = verifyStoredShineInGate(res.tipMark.mldsaGateReceipt);
  if (!markAgain.ok) throw new Error(markAgain.reason);
  if (res.shineInGateJournal.foreignLock == null) {
    throw new Error("foreign lock must remain a stored receipt");
  }
  if (balanceOf(state, you.source.address) !== after) {
    throw new Error("stored gate receipt recompute moved Pixel balance — custody law broken");
  }
  console.log("▸ stored gate receipt recompute alone → Δbalance=0 ✓");

  // (c2) Credit path with hash-OTS vault/sequencer must fail closed; balances stay put.
  const otsVault = await generateLightKeypair();
  const otsState = await createGenesis(otsVault);
  const otsFeeder = LockFeeder.createState();
  const otsRail = LockFeeder.createRail();
  LockFeeder.mintUsdc(otsRail, "0xOtsLocker", 10);
  const otsReceipt = await LockFeeder.lockUsdc({
    rail: otsRail,
    locker: "0xOtsLocker",
    humanUsd: 5,
    pixelRecipient: you.source.address,
  });
  const otsPrepared = await LockFeeder.feed({
    receipt: otsReceipt,
    ownerLocalId: "vault-you",
    feeder: otsFeeder,
    rail: otsRail,
  });
  const otsBefore = balanceOf(otsState, you.source.address);
  let otsBlocked = false;
  try {
    await illuminateIngress({
      prepared: otsPrepared,
      state: otsState,
      bridgeVault: otsVault,
      sequencer: otsVault,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!/PIX-ML-DSA-65/.test(msg)) throw e;
    otsBlocked = true;
  }
  if (!otsBlocked) throw new Error("OTS vault credit must fail closed");
  if (balanceOf(otsState, you.source.address) !== otsBefore) {
    throw new Error("OTS shine-in moved Pixel balance");
  }
  console.log("▸ hash-OTS vault/sequencer cannot credit PIX ✓");

  // Sanity: prepareIngress without lock still can't forge credit through assert
  const domainPrep = await prepareIngress({
    kind: "domain",
    name: "mcflamingo.com",
    ownerAddress: you.source.address,
    ownerLocalId: "vault-you",
    originUrl: "https://mcflamingo.com",
  });
  if (domainPrep.pixCredit !== 0) throw new Error("domain ingress must not credit PIX");
  assertVaultReleaseAuthorized(domainPrep); // no-op for zero credit
  console.log("▸ domain ingress credits 0 PIX ✓");

  console.log("\n═══ PASS — receipt outside, vault inside ═══");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
