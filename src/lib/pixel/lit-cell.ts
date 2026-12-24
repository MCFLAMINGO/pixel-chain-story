/**
 * Lit cells — who lit what, and what it meant.
 *
 * A pixel records position, moment and meaning. Each transaction is a cell:
 *
 *   - one `light_reward` cell, owned by the sequencer — the wage for ordering
 *   - one `moment` cell per spending transaction, owned by its author
 *
 * `litCellsRoot` commits those cells, including the parent pixel's lattice
 * coordinate from `indexToLattice`. The root is bound into the signed PoLS
 * message. `acceptBlock` / `verifyChain` recompute it from the pixel and reject
 * a mismatch. A checker with the signed pixel can name whose cell lit.
 *
 * Version rule (`litCellsRequiredAt`): every non-crowned network requires the
 * field from height 0. Crowned Earth pixels below `CROWNED_LIT_CELLS_ERA_HEIGHT`
 * were signed before this commit existed and verify under the prior PoLS message
 * (no `|lit=`). From that height, a crowned pixel that omits the field fails closed.
 * A present root is always recomputed and bound — there is no fallback that skips
 * a root the producer chose to attach.
 */

import { sha512Hex, type Hex } from "./crypto";
import { addressForScheme, schemeFromSignature } from "./scheme";
import type { ReadableMeta, Transaction } from "./transaction";
import { CROWNED_NETWORK_ID } from "./crowned-genesis";
import { indexToLattice } from "./lattice";

/**
 * First crowned height that must carry `litCellsRoot`.
 *
 * Measured against the live tip on 2026-12-24: height #49, fifty pixels, none of
 * them carrying the field. History below this height stays readable. Raising the
 * constant is a deploy concern; lowering it would orphan pixels already signed
 * without the field.
 */
export const CROWNED_LIT_CELLS_ERA_HEIGHT = 50;

export type LitCellKind = "light_reward" | "moment";

export interface LitCell {
  /** Which pixel. */
  pixelIndex: number;
  /** Position within the pixel — the transaction's index in the block. */
  cellIndex: number;
  /** Whose cell this is. */
  owner: string;
  kind: LitCellKind;
  /** The human-readable content this cell carries. */
  meaning: ReadableMeta;
  txid: string;
  /** Value moved or minted, in ledger units. */
  amount: number;
}

/** Minimal pixel shape needed to derive authorship cells. */
export type AuthorshipPixel = {
  index: number;
  transactions: Transaction[];
  lightProof: { sequencerAddress: string };
};

/**
 * Whether this height must carry `litCellsRoot`.
 *
 * Deterministic from network id and height. Never "try both": a verifier that
 * accepts a missing root after the era has started is a downgrade oracle.
 */
export function litCellsRequiredAt(params: { networkId: number; height: number }): boolean {
  if (!Number.isInteger(params.height) || params.height < 0) return true;
  if (params.networkId !== CROWNED_NETWORK_ID) return true;
  return params.height >= CROWNED_LIT_CELLS_ERA_HEIGHT;
}

/**
 * Author of a spending transaction.
 *
 * `signTransaction` puts the same key on every input, so a transaction has one
 * author. Returns null for a coinbase, which has no author — only a payee.
 */
export async function authorOf(tx: Transaction): Promise<string | null> {
  const input = tx.inputs[0];
  if (!input?.publicKey || !input.signature) return null;
  const scheme = schemeFromSignature(input.signature);
  if (!scheme) return null;
  return addressForScheme(input.publicKey, scheme);
}

function totalOut(tx: Transaction): number {
  return tx.outputs.reduce((sum, out) => sum + out.amount, 0);
}

/** Derive every lit cell in a pixel, in block order. */
export async function litCellsOf(pixel: AuthorshipPixel): Promise<LitCell[]> {
  const cells: LitCell[] = [];
  for (let cellIndex = 0; cellIndex < pixel.transactions.length; cellIndex++) {
    const tx = pixel.transactions[cellIndex]!;
    const author = await authorOf(tx);
    const isReward = tx.inputs.length === 0;
    cells.push({
      pixelIndex: pixel.index,
      cellIndex,
      // A coinbase is the sequencer's wage; everything else is someone's moment.
      owner: isReward ? pixel.lightProof.sequencerAddress : (author ?? ""),
      kind: isReward ? "light_reward" : "moment",
      meaning: tx.metadata,
      txid: tx.txid,
      amount: totalOut(tx),
    });
  }
  return cells;
}

/**
 * How many moments a pixel holds — everything but the sequencer's wage.
 *
 * Synchronous, because rendering needs it every frame and the distinction needs
 * no hashing: a coinbase is the only transaction with no inputs.
 */
export function momentCount(pixel: { transactions: { inputs: unknown[] }[] }): number {
  return pixel.transactions.filter((tx) => tx.inputs.length > 0).length;
}

/**
 * A pixel's brightness, from 0 (wage only) toward 1 (busy).
 *
 * Brightness is what happened in a pixel, not what it is worth or who sequenced
 * it. A shop transacting all day outshines a block that only paid its sequencer.
 *
 * Logarithmic, so the first few moments are visible and a large sender cannot
 * black out the rest of the picture by transacting more.
 */
export function pixelBrightness(pixel: { transactions: { inputs: unknown[] }[] }): number {
  const moments = momentCount(pixel);
  if (moments <= 0) return 0;
  return Math.min(1, Math.log2(moments + 1) / Math.log2(BRIGHTNESS_FULL + 1));
}

/** Moments at which a pixel is considered fully lit. */
export const BRIGHTNESS_FULL = 16;

/** The cells in a pixel that are somebody's moment rather than a wage. */
export async function momentsOf(pixel: AuthorshipPixel): Promise<LitCell[]> {
  return (await litCellsOf(pixel)).filter((c) => c.kind === "moment");
}

/** Who owns one cell, or null when the position is unlit. */
export async function ownerOfCell(
  pixel: AuthorshipPixel,
  cellIndex: number,
): Promise<string | null> {
  const cells = await litCellsOf(pixel);
  return cells[cellIndex]?.owner ?? null;
}

/** Every distinct person with a moment in this pixel. */
export async function authorsOf(pixel: AuthorshipPixel): Promise<string[]> {
  const cells = await momentsOf(pixel);
  return [...new Set(cells.map((c) => c.owner).filter((o) => o.length > 0))].sort();
}

/**
 * Canonical digest of one cell. Length-prefixed so no field can absorb a
 * delimiter — `description` is attacker-controlled text.
 *
 * v2 adds the parent pixel's lattice coordinate so the committed cell sits on
 * the same geometry `spatialRoot` uses.
 */
export async function litCellDigest(cell: LitCell): Promise<Hex> {
  const coord = indexToLattice(cell.pixelIndex);
  const parts = [
    String(cell.pixelIndex),
    String(cell.cellIndex),
    String(coord.x),
    String(coord.y),
    String(coord.z),
    cell.kind,
    cell.owner,
    cell.txid,
    String(cell.amount),
    cell.meaning.description ?? "",
    cell.meaning.reference ?? "",
    cell.meaning.recipientLabel ?? "",
  ];
  return sha512Hex(`lit-cell|v2|${parts.map((p) => `${p.length}:${p}`).join("|")}`);
}

/** Commitment over a pixel's cells, in block order. */
export async function litCellsRoot(cells: LitCell[]): Promise<Hex> {
  const digests: string[] = [];
  for (const cell of cells) digests.push(await litCellDigest(cell));
  return sha512Hex(`lit-cells|v2|${digests.length}|${digests.join("|")}`);
}

/** Root for a whole pixel, derived from the pixel alone. */
export async function pixelAuthorshipRoot(pixel: AuthorshipPixel): Promise<Hex> {
  return litCellsRoot(await litCellsOf(pixel));
}

/**
 * Recompute authorship from the pixel and reject a missing or forged root.
 *
 * `required` is the era rule for this height. When the root is present it is
 * always checked, even below the era — attaching a root and then lying about it
 * is not a historical courtesy.
 */
export async function assertLitCellsRootMatch(params: {
  claimed: string | undefined;
  pixel: AuthorshipPixel;
  required: boolean;
}): Promise<void> {
  const claimed = params.claimed;
  if (!claimed) {
    if (params.required) {
      throw new Error(`litCellsRoot required at #${params.pixel.index} (whose cell lit)`);
    }
    return;
  }
  const expected = await pixelAuthorshipRoot(params.pixel);
  if (claimed !== expected) {
    throw new Error(
      `litCellsRoot mismatch: tip ${params.pixel.index} claimed ${claimed.slice(0, 12)}… ` +
        `expected ${expected.slice(0, 12)}… (whose cell lit)`,
    );
  }
}

export function litCellThesis(): {
  records: string;
  distinguishes: string;
  committed: string;
} {
  return {
    records:
      "A pixel is position, moment, meaning — and whose. The author is derived from the transaction that lit the cell, not from the node that ordered it.",
    distinguishes:
      "One light_reward cell is the sequencer's wage for ordering; each moment cell belongs to the person who lived it. Two roles, one asset, no second token.",
    committed:
      "litCellsRoot is recomputed from the signed pixel (owner, meaning, lattice coord) and bound into PoLS. A missing root fails closed once the era requires it; crowned history below that height verifies under the prior message.",
  };
}
