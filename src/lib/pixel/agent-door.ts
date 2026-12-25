/**
 * Plain agent door — one authorized act, seed stays with the person.
 *
 * The person signs one grant on their device. The agent receives that grant
 * (and, for a pay, the already-signed transfer). The agent never receives the
 * seed. After one perform, the grant is spent. Anyone can recompute the receipt.
 *
 * Lab door on an executable UTXO lab. Not a production L1. Agents do not run
 * the chain. SMS and helpers never spend. Shine-in reuses agent_mcp + digest
 * + mirrors.
 */

import { sha512Hex, type Hex, type LightKeypair } from "./crypto";
import { isPixelAddress } from "./crypto";
import { signPixel, verifyPixel } from "./scheme";
import { comeTowardLight, digestBytes, type LightArtifact } from "./siso";
import type { Transaction } from "./transaction";
import { verifySignatureShapeOnly } from "./transaction";
import type { SettlementPlane } from "./tip-mark";

export const AGENT_DOOR_PATH = "/agent";
export const AGENT_GRANT_TTL_MS = 15 * 60 * 1000;

export type AgentActPay = {
  kind: "pay";
  toAddress: string;
  amount: number;
  note?: string;
  /** Bound after the person signs the transfer. Agent may not swap a different tx. */
  txid?: string;
};

export type AgentActAttest = {
  kind: "attest";
  name: string;
  digest: Hex;
  mirrors: string[];
  mcpSchemaDigest: Hex;
};

export type AgentAct = AgentActPay | AgentActAttest;

export type AgentGrant = {
  v: 1;
  grantId: Hex;
  personAddress: string;
  personPublicKey: Hex;
  act: AgentAct;
  issuedAt: number;
  expiresAt: number;
  signature: string;
  /** Present for pay: person-signed transfer. Never includes the seed. */
  signedTx?: Transaction;
};

export type AgentReceiptPay = {
  kind: "pay";
  txid: string;
  attachment: SettlementPlane;
  tipIndex?: number;
};

export type AgentReceiptAttest = {
  kind: "attest";
  commitment: Hex;
  artifactKind: "agent_mcp";
  digest: Hex;
  mirrors: string[];
};

export type AgentReceipt = {
  v: 1;
  grantId: Hex;
  personAddress: string;
  result: AgentReceiptPay | AgentReceiptAttest;
  performedAt: number;
  receiptHash: Hex;
};

const SEED_FIELD_NAMES = [
  "seed",
  "secretKey",
  "secret",
  "privateKey",
  "privatePairs",
  "vault",
  "mnemonic",
  "pin",
] as const;

const FORBIDDEN_CHANNELS = new Set(["sms", "ussd", "voice", "helper"]);

export function agentDoorThesis(): string {
  return (
    "Agent door (lab): a person authorizes one act on their device; the agent never receives the seed; " +
    "a receipt can be checked. Helpers never spend. SMS never spends. Shine-in uses agent_mcp + digest + mirrors. " +
    "Agents do not run the chain. Not a production L1. No pixel init."
  );
}

export function agentMayDo(): string[] {
  return [
    "Shine in as agent_mcp with the digest and mirrors the person named",
    "Submit the one transfer the person already signed",
    "Leave a receipt anyone can check",
  ];
}

export function agentMayNotDo(): string[] {
  return [
    "Receive the person's seed, PIN, or vault",
    "Spend anything the person did not authorize",
    "Hold the wallet or sign as the person",
    "Spend from an SMS, USSD, voice, or helper invite",
    "Run the chain or act as a production L1",
    "Start a new Earth with pixel init",
  ];
}

function canonicalAct(act: AgentAct): Record<string, unknown> {
  if (act.kind === "pay") {
    return {
      kind: "pay",
      toAddress: act.toAddress.trim().toLowerCase(),
      amount: act.amount,
      note: act.note?.trim() || "",
      txid: act.txid ?? "",
    };
  }
  return {
    kind: "attest",
    name: act.name.trim(),
    digest: act.digest.toLowerCase(),
    mirrors: [...act.mirrors]
      .map((m) => m.trim())
      .filter(Boolean)
      .sort(),
    mcpSchemaDigest: act.mcpSchemaDigest.toLowerCase(),
  };
}

export function canonicalGrantBody(
  grant: Omit<AgentGrant, "signature" | "signedTx" | "grantId">,
): string {
  return JSON.stringify({
    v: grant.v,
    personAddress: grant.personAddress,
    personPublicKey: grant.personPublicKey,
    act: canonicalAct(grant.act),
    issuedAt: grant.issuedAt,
    expiresAt: grant.expiresAt,
  });
}

export async function grantIdOf(
  grant: Omit<AgentGrant, "signature" | "signedTx" | "grantId">,
): Promise<Hex> {
  return sha512Hex(`pixel-agent-door|grant|${canonicalGrantBody(grant)}`);
}

function collectForbiddenFields(value: unknown, found: string[], path: string): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item, i) => collectForbiddenFields(item, found, `${path}[${i}]`));
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const next = path ? `${path}.${key}` : key;
    if ((SEED_FIELD_NAMES as readonly string[]).includes(key)) found.push(next);
    collectForbiddenFields(child, found, next);
  }
}

/** Fail closed if a pack meant for an agent carries seed-like fields. */
export function assertAgentPackHasNoSeed(pack: unknown): void {
  const found: string[] = [];
  collectForbiddenFields(pack, found, "");
  if (found.length > 0) {
    throw new Error(`Agent pack must not carry seed material (${found.join(", ")})`);
  }
  const text = JSON.stringify(pack);
  if (/"seed"\s*:/.test(text) || /secretKey/.test(text)) {
    throw new Error("Agent pack must not carry seed material");
  }
}

export function refuseChannelSpend(channel: string): never {
  const name = channel.trim().toLowerCase();
  throw new Error(
    FORBIDDEN_CHANNELS.has(name)
      ? `${name.toUpperCase()} never spends. Helpers never spend. Open the agent door on your device and authorize one act yourself.`
      : `Channel ${name || "(empty)"} cannot authorize a spend. The person must press Authorize on their device.`,
  );
}

export function assertActWellFormed(act: AgentAct): void {
  if (act.kind === "pay") {
    if (!isPixelAddress(act.toAddress.trim().toLowerCase())) {
      throw new Error("Pay needs a Pixel address (pix…)");
    }
    if (!(act.amount > 0) || !Number.isFinite(act.amount)) {
      throw new Error("Pay amount must be a positive number of PIX");
    }
    return;
  }
  if (!act.name.trim()) throw new Error("Shine-in needs an agent name");
  if (!/^[0-9a-f]{128}$/i.test(act.digest)) throw new Error("Shine-in digest must be sha512 hex");
  if (!/^[0-9a-f]{128}$/i.test(act.mcpSchemaDigest)) {
    throw new Error("agent_mcp schema digest must be sha512 hex");
  }
  if (!act.mirrors.some((m) => m.trim())) throw new Error("Shine-in needs at least one mirror");
}

export async function attestDigestsFromPlain(params: {
  name: string;
  schemaText?: string;
  digest?: string;
  mcpSchemaDigest?: string;
}): Promise<{ digest: Hex; mcpSchemaDigest: Hex }> {
  const digest =
    params.digest && /^[0-9a-f]{128}$/i.test(params.digest.trim())
      ? (params.digest.trim().toLowerCase() as Hex)
      : await digestBytes(`agent-door|artifact|${params.name.trim()}`);
  const mcpSchemaDigest =
    params.mcpSchemaDigest && /^[0-9a-f]{128}$/i.test(params.mcpSchemaDigest.trim())
      ? (params.mcpSchemaDigest.trim().toLowerCase() as Hex)
      : await digestBytes(`agent-door|mcp|${params.schemaText?.trim() || params.name.trim()}`);
  return { digest, mcpSchemaDigest };
}

/**
 * Person signs one grant on their device.
 * Caller holds the keypair. The returned grant is safe to hand to an agent.
 */
export async function authorizeOneAct(params: {
  keypair: LightKeypair;
  act: AgentAct;
  signedTx?: Transaction;
  now?: number;
}): Promise<AgentGrant> {
  assertActWellFormed(params.act);
  const now = params.now ?? Date.now();
  let act: AgentAct = params.act;
  if (params.act.kind === "pay") {
    const pay = params.act;
    const tx = params.signedTx;
    if (!tx) throw new Error("Pay grant needs the transfer the person already signed");
    if (!(await verifySignatureShapeOnly(tx))) {
      throw new Error("Pay grant needs a signed transfer");
    }
    const pays = tx.outputs.some(
      (o) => o.address === pay.toAddress.trim().toLowerCase() && o.amount === pay.amount,
    );
    if (!pays) throw new Error("Signed transfer does not match the authorized pay");
    const signer = tx.inputs[0]?.publicKey;
    if (!signer || signer !== params.keypair.publicKey) {
      throw new Error("Signed transfer is not from this person's Source");
    }
    act = { ...pay, toAddress: pay.toAddress.trim().toLowerCase(), txid: tx.txid };
  }
  const unsigned = {
    v: 1 as const,
    personAddress: params.keypair.address,
    personPublicKey: params.keypair.publicKey,
    act,
    issuedAt: now,
    expiresAt: now + AGENT_GRANT_TTL_MS,
  };
  const grantId = await grantIdOf(unsigned);
  const signature = await signPixel(
    `pixel-agent-door|sign|${canonicalGrantBody(unsigned)}`,
    params.keypair,
  );
  const grant: AgentGrant = {
    ...unsigned,
    grantId,
    signature,
    signedTx: act.kind === "pay" ? params.signedTx : undefined,
  };
  assertAgentPackHasNoSeed(grant);
  return grant;
}

export async function verifyAgentGrant(
  grant: AgentGrant,
  opts?: { now?: number; spent?: Set<string> },
): Promise<void> {
  assertAgentPackHasNoSeed(grant);
  if (grant.v !== 1) throw new Error("That isn't an agent pack");
  assertActWellFormed(grant.act);
  const unsigned = {
    v: grant.v,
    personAddress: grant.personAddress,
    personPublicKey: grant.personPublicKey,
    act: grant.act,
    issuedAt: grant.issuedAt,
    expiresAt: grant.expiresAt,
  };
  const expectedId = await grantIdOf(unsigned);
  if (expectedId !== grant.grantId) throw new Error("Grant id does not match the authorized act");
  const ok = await verifyPixel(
    `pixel-agent-door|sign|${canonicalGrantBody(unsigned)}`,
    grant.signature,
    grant.personPublicKey,
  );
  if (!ok) throw new Error("Grant signature does not check");
  const now = opts?.now ?? Date.now();
  if (now > grant.expiresAt) throw new Error("This authorization has expired");
  if (opts?.spent?.has(grant.grantId)) throw new Error("This authorization was already used");
  if (grant.act.kind === "pay") {
    if (!grant.signedTx) throw new Error("Pay grant is missing the signed transfer");
    if (grant.signedTx.txid !== grant.act.txid) {
      throw new Error("Signed transfer does not match the grant");
    }
    if (!(await verifySignatureShapeOnly(grant.signedTx))) {
      throw new Error("Signed transfer does not check");
    }
  }
}

function canonicalReceiptBody(receipt: Omit<AgentReceipt, "receiptHash">): string {
  return JSON.stringify({
    v: receipt.v,
    grantId: receipt.grantId,
    personAddress: receipt.personAddress,
    result: receipt.result,
    performedAt: receipt.performedAt,
  });
}

export async function receiptHashOf(receipt: Omit<AgentReceipt, "receiptHash">): Promise<Hex> {
  return sha512Hex(`pixel-agent-door|receipt|${canonicalReceiptBody(receipt)}`);
}

export async function checkAgentReceipt(
  receipt: AgentReceipt,
  grant: AgentGrant,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    assertAgentPackHasNoSeed(receipt);
    await verifyAgentGrant(grant, { now: grant.issuedAt });
    if (receipt.v !== 1) return { ok: false, reason: "Unknown receipt version" };
    if (receipt.grantId !== grant.grantId) {
      return { ok: false, reason: "Receipt is not for this authorization" };
    }
    if (receipt.personAddress !== grant.personAddress) {
      return { ok: false, reason: "Receipt person does not match the grant" };
    }
    const expected = await receiptHashOf({
      v: receipt.v,
      grantId: receipt.grantId,
      personAddress: receipt.personAddress,
      result: receipt.result,
      performedAt: receipt.performedAt,
    });
    if (expected !== receipt.receiptHash) {
      return { ok: false, reason: "Receipt hash does not match" };
    }
    if (grant.act.kind === "pay") {
      if (receipt.result.kind !== "pay") return { ok: false, reason: "Receipt act does not match" };
      if (receipt.result.txid !== grant.act.txid) {
        return { ok: false, reason: "Receipt txid does not match the authorized pay" };
      }
    } else {
      if (receipt.result.kind !== "attest") {
        return { ok: false, reason: "Receipt act does not match" };
      }
      if (receipt.result.digest !== grant.act.digest) {
        return { ok: false, reason: "Receipt digest does not match the authorized shine-in" };
      }
      if (receipt.result.artifactKind !== "agent_mcp") {
        return { ok: false, reason: "Receipt is not an agent_mcp shine-in" };
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "Receipt does not check" };
  }
}

async function finishReceipt(
  grant: AgentGrant,
  result: AgentReceipt["result"],
  now: number,
): Promise<AgentReceipt> {
  const unsigned = {
    v: 1 as const,
    grantId: grant.grantId,
    personAddress: grant.personAddress,
    result,
    performedAt: now,
  };
  const receipt: AgentReceipt = { ...unsigned, receiptHash: await receiptHashOf(unsigned) };
  assertAgentPackHasNoSeed(receipt);
  return receipt;
}

/**
 * Agent performs the one authorized act. No keypair. No seed.
 * For pay, the caller (lab sequencer or tip) must already accept the signed tx;
 * this function binds the receipt to that settlement.
 */
export async function agentPerformAuthorizedAct(params: {
  grant: AgentGrant;
  spent: Set<string>;
  now?: number;
  paySettle?: () => Promise<{ txid: string; attachment: SettlementPlane; tipIndex?: number }>;
}): Promise<AgentReceipt> {
  const now = params.now ?? Date.now();
  await verifyAgentGrant(params.grant, { now, spent: params.spent });
  params.spent.add(params.grant.grantId);

  if (params.grant.act.kind === "attest") {
    const act = params.grant.act;
    const artifact: LightArtifact = {
      name: act.name,
      kind: "agent_mcp",
      digest: act.digest,
      languages: ["any"],
      originHost: "unknown",
      mirrors: act.mirrors,
      mcpSchemaDigest: act.mcpSchemaDigest,
    };
    const record = await comeTowardLight(artifact);
    if (!record.commitment) throw new Error("Shine-in did not leave a commitment");
    return finishReceipt(
      params.grant,
      {
        kind: "attest",
        commitment: record.commitment,
        artifactKind: "agent_mcp",
        digest: act.digest,
        mirrors: act.mirrors,
      },
      now,
    );
  }

  if (!params.paySettle) throw new Error("Pay perform needs a settlement courier");
  const settled = await params.paySettle();
  if (settled.txid !== params.grant.act.txid) {
    throw new Error("Settled txid does not match the authorized pay");
  }
  return finishReceipt(
    params.grant,
    {
      kind: "pay",
      txid: settled.txid,
      attachment: settled.attachment,
      tipIndex: settled.tipIndex,
    },
    now,
  );
}

export function packForAgent(grant: AgentGrant): AgentGrant {
  assertAgentPackHasNoSeed(grant);
  return grant;
}

export function plainGrantLine(grant: AgentGrant): string {
  if (grant.act.kind === "pay") {
    return `Pay ${grant.act.amount} PIX to ${grant.act.toAddress.slice(0, 16)}… — one act. The pack is not the seed.`;
  }
  return `Shine in ${grant.act.name} as agent_mcp. Digest ${grant.act.digest.slice(0, 12)}…. ${grant.act.mirrors.length} mirror.`;
}

export function plainReceiptLine(receipt: AgentReceipt): string {
  if (receipt.result.kind === "pay") {
    const where =
      receipt.result.attachment === "shared_tip"
        ? "the shared tip"
        : "lab light, not the public tip";
    return `Paid. Transfer ${receipt.result.txid.slice(0, 12)}… settled on ${where}.`;
  }
  return `Shone in. Commitment ${receipt.result.commitment.slice(0, 12)}….`;
}
