/**
 * Native phone hold — Open, Join, Hold, Check.
 *
 * A browser tab and a PWA are not this hold. The phone app keeps the chain in
 * app storage, seals a node key, rejoins the one public tip, and checks the
 * copy after the app is closed and opened again.
 *
 * Lab only. Not a full node. Not a production L1. Not an AWS-proof mesh.
 * Genesis stays the ceremony hash. Joining pays no PIX. Never pixel init.
 */

import { deserializeChain, type LedgerPixel } from "./chain";
import {
  CROWNED_GENESIS_HASH,
  CROWNED_GENESIS_PREFIX,
  CROWNED_NETWORK_ID,
  isCrownedGenesisHash,
} from "./crowned-genesis";
import { hexToBytes } from "./crypto";
import { generatePixelKeypair } from "./scheme";
import { unwrapSeedWithPin, wrapSeedWithPin, type PinWrappedSeed } from "./people-wallet-seal";
import {
  checkHeldCopy,
  fetchPublicTipCopy,
  type PhoneHoldCheckResult,
  type PhoneHoldCopy,
} from "./phone-hold";

export const NATIVE_HOLD_CHAIN_FILE = "chain.json";
export const NATIVE_HOLD_KEY_FILE = "nodekey.json";
export const NATIVE_HOLD_PASSPHRASE_MIN = 6;
export const NATIVE_HOLD_WORDS = ["Open", "Join", "Hold", "Check"] as const;

export type NativeHoldStep = "open" | "join" | "hold" | "check" | "done";

export interface NativeHoldStore {
  read(name: string): Promise<string | null>;
  write(name: string, contents: string): Promise<void>;
}

export interface NativeHoldKeyPublic {
  address: string;
  publicKey: string;
  label: string;
  scheme: string;
  sealed: boolean;
}

export interface NativeHoldStatus {
  step: NativeHoldStep;
  opened: boolean;
  joined: boolean;
  held: boolean;
  checked: boolean;
  genesisPrefix: string;
  networkId: number;
  pixelCount: number;
  key: NativeHoldKeyPublic | null;
  check: PhoneHoldCheckResult | null;
  note: string;
  error: string;
}

interface PlainNodeKey {
  seed: string;
  address: string;
  publicKey: string;
  label: string;
  scheme: string;
  nextLeaf?: number;
}

interface SealedNodeKey {
  v: 2;
  sealedSeed: PinWrappedSeed;
  address: string;
  publicKey: string;
  label: string;
  scheme: string;
  nextLeaf?: number;
}

export function nativePhoneHoldThesis(): {
  words: readonly string[];
  pays: string;
  genesis: string;
  lab: string;
  notThis: string[];
  iphoneClosed: string;
} {
  return {
    words: NATIVE_HOLD_WORDS,
    pays: "Joining pays no PIX.",
    genesis: `Genesis stays the ceremony hash ${CROWNED_GENESIS_PREFIX}.`,
    lab: "Lab hold. Not a production L1. Not an AWS-proof mesh. Not a full node.",
    notThis: ["a browser tab", "a PWA or Add to Home Screen", "pixel init", "a new Earth"],
    iphoneClosed:
      "iPhone Check is required. Hold while the app is open. Closed-app hold on iPhone is not claimed until it is proved.",
  };
}

export function memoryHoldStore(seed?: Record<string, string>): NativeHoldStore {
  const files = new Map<string, string>(Object.entries(seed ?? {}));
  return {
    async read(name) {
      return files.has(name) ? files.get(name)! : null;
    },
    async write(name, contents) {
      files.set(name, contents);
    },
  };
}

function isSealedKey(value: unknown): value is SealedNodeKey {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.v === 2 && typeof v.sealedSeed === "object" && v.sealedSeed !== null;
}

function isPlainKey(value: unknown): value is PlainNodeKey {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.seed === "string" && typeof v.address === "string" && v.v !== 2;
}

function assertPassphrase(passphrase: string): string {
  const p = passphrase.normalize("NFKC").trim();
  if (p.length < NATIVE_HOLD_PASSPHRASE_MIN) {
    throw new Error(`Passphrase must be at least ${NATIVE_HOLD_PASSPHRASE_MIN} characters.`);
  }
  return p;
}

function continuesHeld(held: LedgerPixel[], next: LedgerPixel[]): boolean {
  if (next.length < held.length) return false;
  for (let i = 0; i < held.length; i++) {
    if (held[i]!.hash !== next[i]!.hash) return false;
  }
  return true;
}

async function readJson<T>(store: NativeHoldStore, name: string): Promise<T | null> {
  const raw = await store.read(name);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeJson(store: NativeHoldStore, name: string, value: unknown): Promise<void> {
  await store.write(name, JSON.stringify(value));
}

export class NativePhoneHold {
  opened = false;
  note = "";
  error = "";

  constructor(
    private readonly store: NativeHoldStore,
    private readonly opts?: { rpc?: string; fetchImpl?: typeof fetch; checkAnchors?: boolean },
  ) {}

  async status(): Promise<NativeHoldStatus> {
    const copy = await this.loadCopy();
    const key = await this.loadKeyPublic();
    const joined = Boolean(
      copy &&
      copy.networkId === CROWNED_NETWORK_ID &&
      isCrownedGenesisHash(copy.genesisHash) &&
      copy.genesisHash === CROWNED_GENESIS_HASH,
    );
    const held = Boolean(key?.sealed);
    const checked = Boolean(copy?.check?.ok);
    let step: NativeHoldStep = "open";
    if (this.opened || joined || held) step = "join";
    if (joined) step = held ? (checked ? "done" : "check") : "hold";
    if (!this.opened && !joined) step = "open";
    return {
      step,
      opened: this.opened || joined,
      joined,
      held,
      checked,
      genesisPrefix: copy?.genesisHash.slice(0, 16) || CROWNED_GENESIS_PREFIX,
      networkId: copy?.networkId ?? CROWNED_NETWORK_ID,
      pixelCount: copy?.pixels.length ?? 0,
      key,
      check: copy?.check ?? null,
      note: this.note,
      error: this.error,
    };
  }

  async open(): Promise<NativeHoldStatus> {
    this.error = "";
    this.opened = true;
    const copy = await this.loadCopy();
    this.note = copy
      ? `This phone already holds a copy. Genesis ${copy.genesisHash.slice(0, 16)}. Read that back.`
      : `Read this genesis back: ${CROWNED_GENESIS_PREFIX}`;
    return this.status();
  }

  async join(): Promise<NativeHoldStatus> {
    this.error = "";
    if (!this.opened) this.opened = true;
    const held = await this.loadCopy();
    const fetched = await fetchPublicTipCopy({
      rpc: this.opts?.rpc,
      fetchImpl: this.opts?.fetchImpl,
    });
    if (held && held.pixels.length > 0 && !continuesHeld(held.pixels, fetched.pixels)) {
      throw new Error("The public tip does not continue the copy this phone already holds.");
    }
    await writeJson(this.store, NATIVE_HOLD_CHAIN_FILE, fetched);
    await this.ensureKey();
    this.note = `Joined. Genesis ${fetched.genesisHash.slice(0, 16)}. ${fetched.pixels.length} pixels on this phone.`;
    return this.status();
  }

  async hold(passphrase: string): Promise<NativeHoldStatus> {
    this.error = "";
    const copy = await this.loadCopy();
    if (!copy) throw new Error("Join first.");
    const pin = assertPassphrase(passphrase);
    const raw = await readJson<unknown>(this.store, NATIVE_HOLD_KEY_FILE);
    if (isSealedKey(raw)) {
      this.note = "Key already sealed.";
      return this.status();
    }
    if (!isPlainKey(raw)) throw new Error("No key on this phone yet. Join first.");
    const sealed: SealedNodeKey = {
      v: 2,
      sealedSeed: await wrapSeedWithPin(hexToBytes(raw.seed), pin),
      address: raw.address,
      publicKey: raw.publicKey,
      label: raw.label,
      scheme: raw.scheme,
      nextLeaf: raw.nextLeaf,
    };
    await writeJson(this.store, NATIVE_HOLD_KEY_FILE, sealed);
    const now = await readJson<unknown>(this.store, NATIVE_HOLD_KEY_FILE);
    if (!isSealedKey(now) || (now as { seed?: string }).seed) {
      throw new Error("Seal did not take effect.");
    }
    this.note = "Key sealed. Keep the passphrase somewhere you will still have it.";
    return this.status();
  }

  async check(): Promise<NativeHoldStatus> {
    this.error = "";
    const copy = await this.loadCopy();
    if (!copy) throw new Error("Join first.");
    const result = await checkHeldCopy(copy, {
      fetchImpl: this.opts?.fetchImpl,
      checkAnchors: this.opts?.checkAnchors,
    });
    const next: PhoneHoldCopy = { ...copy, checkedAt: Date.now(), check: result };
    await writeJson(this.store, NATIVE_HOLD_CHAIN_FILE, next);
    if (!result.ok) {
      this.error = result.error ?? "This copy did not pass the check.";
      this.note = "";
      const status = await this.status();
      return { ...status, error: this.error };
    }
    this.note = `Checked. Genesis ${result.genesisPrefix}. ${result.pixelCount} pixels.`;
    return this.status();
  }

  /** Prove the sealed seed opens with the passphrase. Does not write the seed back. */
  async openSealedSeed(passphrase: string): Promise<string> {
    const raw = await readJson<unknown>(this.store, NATIVE_HOLD_KEY_FILE);
    if (!isSealedKey(raw)) throw new Error("Key is not sealed.");
    const seed = await unwrapSeedWithPin(raw.sealedSeed, assertPassphrase(passphrase));
    return Array.from(seed)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  private async loadCopy(): Promise<PhoneHoldCopy | null> {
    const copy = await readJson<PhoneHoldCopy>(this.store, NATIVE_HOLD_CHAIN_FILE);
    if (!copy || !Array.isArray(copy.pixels) || copy.pixels.length === 0) return null;
    try {
      deserializeChain({
        networkId: copy.networkId,
        pixels: copy.pixels,
        utxos: [],
        pending: [],
        sequencers: copy.sequencers ?? [],
      });
    } catch {
      return null;
    }
    return copy;
  }

  private async loadKeyPublic(): Promise<NativeHoldKeyPublic | null> {
    const raw = await readJson<unknown>(this.store, NATIVE_HOLD_KEY_FILE);
    if (isSealedKey(raw)) {
      return {
        address: raw.address,
        publicKey: raw.publicKey,
        label: raw.label,
        scheme: raw.scheme,
        sealed: true,
      };
    }
    if (isPlainKey(raw)) {
      return {
        address: raw.address,
        publicKey: raw.publicKey,
        label: raw.label,
        scheme: raw.scheme,
        sealed: false,
      };
    }
    return null;
  }

  private async ensureKey(): Promise<void> {
    const existing = await readJson<unknown>(this.store, NATIVE_HOLD_KEY_FILE);
    if (isSealedKey(existing) || isPlainKey(existing)) return;
    const kp = await generatePixelKeypair("PIX-ML-DSA-65");
    const plain: PlainNodeKey = {
      seed: kp.seed,
      address: kp.address,
      publicKey: kp.publicKey,
      label: "phone-hold",
      scheme: kp.scheme ?? "PIX-ML-DSA-65",
      nextLeaf: 0,
    };
    await writeJson(this.store, NATIVE_HOLD_KEY_FILE, plain);
  }
}
