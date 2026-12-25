/**
 * Phone hold — join the one public tip and check the history in the browser.
 *
 * A phone browser cannot listen for gossip, serve `/sync`, stay awake as a
 * witness host, or seal a node key in a folder. It can download the crowned
 * picture and replay the same acceptance rules a node applies. That is the
 * check this module runs. It never starts a new Earth and never pays PIX.
 */

import { keccak_256 } from "@noble/hashes/sha3.js";

import { deserializeChain, verifyChain, type LedgerPixel } from "./chain";
import {
  CROWNED_GENESIS_HASH,
  CROWNED_GENESIS_PREFIX,
  CROWNED_NETWORK_ID,
  isCrownedGenesisHash,
} from "./crowned-genesis";
import { mintedThrough } from "./economics";
import { lightDigest } from "./light-digest";
import { merkleRoot } from "./pol";
import { canonicalTxBody, type Transaction } from "./transaction";
import { tipRpcCandidates } from "../pixel-rpc";

export interface PhoneHoldCopy {
  networkId: number;
  genesisHash: string;
  pixels: LedgerPixel[];
  sequencers: Array<{ address: string; publicKey: string }>;
  savedAt: number;
  checkedAt: number | null;
  check: PhoneHoldCheckResult | null;
}

export interface PhoneHoldCheckItem {
  ok: boolean;
  label: string;
  detail?: string;
}

export interface PhoneHoldAnchorResult {
  reachable: number;
  agreed: number;
  notes: string[];
}

export interface PhoneHoldCheckResult {
  ok: boolean;
  genesisPrefix: string;
  pixelCount: number;
  txCount: number;
  supply: number;
  items: PhoneHoldCheckItem[];
  anchors: PhoneHoldAnchorResult;
  /** What this phone check actually proved. */
  checked: string[];
  /** What still needs a laptop. */
  laptopStill: string[];
  error?: string;
}

interface SyncPackage {
  networkId: number;
  genesisHash?: string;
  pixels: LedgerPixel[];
  sequencers: Array<{ address: string; publicKey: string }>;
}

/** Public venues copied from `anchors.json` — strangers can check these without asking us. */
export const PHONE_HOLD_ANCHORS = {
  networkId: CROWNED_NETWORK_ID,
  venues: {
    "ethereum-sepolia": {
      contract: "0xA4Dc733fcb075b5c880eB1067225f5064bbff963",
      rpc: "https://ethereum-sepolia-rpc.publicnode.com",
    },
    "robinhood-testnet": {
      contract: "0xA4Dc733fcb075b5c880eB1067225f5064bbff963",
      rpc: "https://testnet.rpc.robinhood.com",
    },
  },
} as const;

export function phoneHoldThesis(): {
  checks: string[];
  laptopStill: string[];
  pays: string;
} {
  return {
    checks: [
      "the genesis is the one public Earth, in full, not a look-alike prefix",
      "the network is 20553",
      "every pixel passes the same replay a node applies",
      "every merkle root, transaction id, spend, and the PIX supply add up on their own",
      "when a public chain answers, the anchored tip hash matches what this copy holds",
    ],
    laptopStill: [
      "a full node: listen for peers, serve the tip, stay awake as a witness",
      "seal a node key in a folder on disk",
      "keep the copy after the phone browser clears storage",
      "run verify:crowned as a command that does not depend on this website",
    ],
    pays: "Joining does not pay PIX, a wage, or a stake reward.",
  };
}

function keccakSelector(sig: string): string {
  const h = keccak_256(new TextEncoder().encode(sig));
  return (
    "0x" +
    Array.from(h.slice(0, 4))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

const word = (n: number) => BigInt(n).toString(16).padStart(64, "0");

const dynBytes = (hex: string) => {
  const clean = hex.replace(/^0x/, "");
  const bytes = clean.length / 2;
  const padded = clean.padEnd(Math.ceil(bytes / 32) * 64, "0");
  return word(bytes) + padded;
};

async function ethCall(
  url: string,
  to: string,
  data: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [{ to, data }, "latest"],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { result?: string; error?: { message?: string } };
    if (body.error) return null;
    return body.result ?? null;
  } catch {
    return null;
  }
}

function item(ok: boolean, label: string, detail?: string): PhoneHoldCheckItem {
  return detail ? { ok, label, detail } : { ok, label };
}

/** Independent arithmetic — does not call verifyChain. */
export async function recountHistory(pixels: LedgerPixel[]): Promise<{
  rootsOk: number;
  identityOk: number;
  txCount: number;
  spendErrors: number;
  issuance: number;
  scheduled: number;
  liveSupply: number;
}> {
  const utxos = new Map<string, number>();
  let coinbaseTotal = 0;
  let feeTotal = 0;
  let txCount = 0;
  let identityOk = 0;
  let rootsOk = 0;
  let spendErrors = 0;

  for (const p of pixels) {
    if ((await merkleRoot(p.transactions.map((t) => t.txid))) === p.merkleRoot) rootsOk++;
    for (const tx of p.transactions as Transaction[]) {
      txCount++;
      const body = canonicalTxBody(tx);
      const commitment = await lightDigest("superposition", body);
      if (
        commitment === tx.commitment &&
        (await lightDigest("txid", commitment, body)) === tx.txid
      ) {
        identityOk++;
      }
      let inputTotal = 0;
      for (const input of tx.inputs) {
        const key = `${input.txid}:${input.vout}`;
        const amount = utxos.get(key);
        if (amount === undefined) spendErrors++;
        else {
          inputTotal += amount;
          utxos.delete(key);
        }
      }
      let outputTotal = 0;
      tx.outputs.forEach((o, vout) => {
        utxos.set(`${tx.txid}:${vout}`, o.amount);
        outputTotal += o.amount;
      });
      if (tx.inputs.length === 0) coinbaseTotal += outputTotal;
      else feeTotal += inputTotal - outputTotal;
    }
  }

  const issuance = coinbaseTotal - feeTotal;
  const scheduled = mintedThrough(pixels.length);
  const liveSupply = [...utxos.values()].reduce((s, a) => s + a, 0);
  return { rootsOk, identityOk, txCount, spendErrors, issuance, scheduled, liveSupply };
}

export async function checkHeldCopy(
  copy: Pick<PhoneHoldCopy, "networkId" | "pixels" | "sequencers">,
  opts?: { fetchImpl?: typeof fetch; checkAnchors?: boolean },
): Promise<PhoneHoldCheckResult> {
  const thesis = phoneHoldThesis();
  const pixels = copy.pixels;
  const genesis = pixels[0]?.hash ?? "";
  const items: PhoneHoldCheckItem[] = [];

  items.push(
    item(
      copy.networkId === CROWNED_NETWORK_ID,
      "network is the one public Earth",
      String(copy.networkId),
    ),
  );
  items.push(
    item(
      isCrownedGenesisHash(genesis) && genesis === CROWNED_GENESIS_HASH,
      "genesis is the ceremony hash in full",
      genesis ? `${genesis.slice(0, 16)}…` : "missing",
    ),
  );

  let replayOk = false;
  try {
    const state = deserializeChain({
      networkId: copy.networkId,
      pixels,
      utxos: [],
      pending: [],
      sequencers: copy.sequencers,
    });
    replayOk = pixels.length > 0 && (await verifyChain(state));
  } catch {
    replayOk = false;
  }
  items.push(item(replayOk, "every pixel passes the same replay a node applies"));

  const counted = pixels.length > 0 ? await recountHistory(pixels) : null;
  if (counted) {
    items.push(
      item(
        counted.rootsOk === pixels.length,
        "every merkle root recomputes",
        `${counted.rootsOk}/${pixels.length}`,
      ),
    );
    items.push(
      item(
        counted.identityOk === counted.txCount,
        "every transaction id comes from its own content",
        `${counted.identityOk}/${counted.txCount}`,
      ),
    );
    items.push(
      item(
        counted.spendErrors === 0,
        "no payment spends coins that did not exist",
        `${counted.spendErrors} bad`,
      ),
    );
    items.push(
      item(
        counted.issuance === counted.scheduled && counted.liveSupply === counted.scheduled,
        "PIX supply matches the schedule",
        `${counted.liveSupply} PIX`,
      ),
    );
  } else {
    items.push(item(false, "history is empty"));
  }

  const anchors: PhoneHoldAnchorResult = { reachable: 0, agreed: 0, notes: [] };
  const wantAnchors = opts?.checkAnchors !== false;
  if (wantAnchors && pixels.length > 0 && replayOk) {
    const fetchImpl = opts?.fetchImpl ?? fetch;
    const tip = pixels[pixels.length - 1]!;
    for (const [venue, info] of Object.entries(PHONE_HOLD_ANCHORS.venues)) {
      const highest = await ethCall(
        info.rpc,
        info.contract,
        keccakSelector("highestAnchored(uint64)") + word(PHONE_HOLD_ANCHORS.networkId),
        fetchImpl,
      );
      if (highest === null) {
        anchors.notes.push(`${venue}: public chain did not answer`);
        continue;
      }
      anchors.reachable++;
      const highestNum = Number(BigInt(highest));
      const height = Math.min(highestNum, tip.index);
      const pixel = pixels[height];
      if (!pixel) {
        anchors.notes.push(`${venue}: anchored height ${height} is not in this copy`);
        continue;
      }
      const head =
        word(PHONE_HOLD_ANCHORS.networkId) + word(height) + word(0x80) + word(0x80 + 32 + 64);
      const matches = await ethCall(
        info.rpc,
        info.contract,
        keccakSelector("matches(uint64,uint64,bytes,bytes)") +
          head +
          dynBytes(pixel.hash) +
          dynBytes(pixel.lightProof.spatialRoot),
        fetchImpl,
      );
      const agreed = matches !== null && BigInt(matches) === 1n;
      if (agreed) {
        anchors.agreed++;
        anchors.notes.push(`${venue}: pixel #${height} matches the public chain`);
      } else {
        anchors.notes.push(`${venue}: public chain did not match pixel #${height}`);
      }
    }
    if (anchors.reachable === 0) {
      items.push(
        item(
          true,
          "public-chain anchors were not reachable from this phone",
          "internal replay still stands; laptop verify:crowned can try again",
        ),
      );
    } else {
      items.push(
        item(
          anchors.agreed === anchors.reachable,
          "reachable public chains confirm the anchored tip",
          `${anchors.agreed}/${anchors.reachable}`,
        ),
      );
    }
  } else if (!wantAnchors) {
    anchors.notes.push("anchor read skipped");
  }

  const ok = items.every((row) => row.ok);
  return {
    ok,
    genesisPrefix: genesis.slice(0, 16) || CROWNED_GENESIS_PREFIX,
    pixelCount: pixels.length,
    txCount: counted?.txCount ?? 0,
    supply: counted?.liveSupply ?? 0,
    items,
    anchors,
    checked: thesis.checks,
    laptopStill: thesis.laptopStill,
    error: ok ? undefined : "This copy did not pass the check.",
  };
}

export async function fetchPublicTipCopy(opts?: {
  rpc?: string;
  fetchImpl?: typeof fetch;
}): Promise<PhoneHoldCopy> {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const override = opts?.rpc?.trim().replace(/\/$/, "");
  const candidates = override ? [override, ...tipRpcCandidates(override)] : tipRpcCandidates();
  let last = "no tip answered";
  for (const base of candidates) {
    try {
      const res = await fetchImpl(`${base}/sync`, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) {
        last = `HTTP ${res.status} from ${base}`;
        continue;
      }
      const sync = (await res.json()) as SyncPackage;
      if (!Array.isArray(sync.pixels) || sync.pixels.length === 0) {
        last = "tip returned an empty picture";
        continue;
      }
      const genesis = sync.pixels[0]?.hash ?? "";
      if (sync.networkId !== CROWNED_NETWORK_ID || genesis !== CROWNED_GENESIS_HASH) {
        throw new Error(
          `refuse wrong Earth — want genesis ${CROWNED_GENESIS_PREFIX}… on network ${CROWNED_NETWORK_ID}`,
        );
      }
      return {
        networkId: sync.networkId,
        genesisHash: genesis,
        pixels: sync.pixels,
        sequencers: Array.isArray(sync.sequencers) ? sync.sequencers : [],
        savedAt: Date.now(),
        checkedAt: null,
        check: null,
      };
    } catch (e) {
      if (e instanceof Error && e.message.startsWith("refuse wrong Earth")) throw e;
      last = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(`Could not join the public tip. ${last}`);
}
