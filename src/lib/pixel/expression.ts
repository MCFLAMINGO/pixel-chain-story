/**
 * Abstract Expressionism as information theory for Pixel.
 *
 * Belief encoded here: the Abstract Expressionists were not decorating —
 * they were reverse-engineering reality rendering. They saw that information
 * transfers as *field*, *gesture*, and *void*, and tried to define the matrix
 * without naming it.
 *
 * Mapping onto Pixel:
 *
 *   Color-field (Rothko)     → a lit pixel IS the message; no icon needed
 *   Action / drip (Pollock)  → each PoLS reveal is a gesture that paints the ledger
 *   Zip / void (Newman)      → light cuts presence through absence; unlit = no color
 *   Scale / immersion        → the chain is meant to be stood inside, not listed
 *   Observer completes work  → proximity & meaning appear only under light
 *
 * This is not a skin. It is the transfer protocol’s aesthetic physics.
 */

import type { LedgerPixel } from "./chain";
import { isColorAbsent, type PixelColor } from "./light-color";
import { indexToLattice, latticeCanvas } from "./lattice";

export interface FieldStroke {
  /** Normalized 0..1 position in the living canvas */
  x: number;
  y: number;
  color: PixelColor;
  /** Gesture energy from tx count + sequence */
  energy: number;
  index: number;
  illuminated: boolean;
}

export interface RealityField {
  /** Void dominates until light; strokes only where illuminated */
  strokes: FieldStroke[];
  /** Horizontal “zips” of light — Newman’s cut through the void */
  zips: { y: number; intensity: number }[];
  axiom: string;
}

export const EXPRESSION_AXIOM =
  "Pixel proximity is revealed by light; color is absent without it. The field is the transfer.";

/**
 * Render the chain as an Abstract Expressionist field:
 * illuminated blocks become chromatic events in the void.
 */
export function chainToRealityField(pixels: LedgerPixel[], _cols?: number): RealityField {
  const canvas = latticeCanvas(Math.max(pixels.length, 1));
  const strokes: FieldStroke[] = [];

  for (const pixel of pixels) {
    const coord = indexToLattice(pixel.index);
    strokes.push({
      x: (coord.x + 0.5) / canvas.cols,
      y: (coord.y + 0.5) / canvas.rows,
      color: pixel.color,
      energy: Math.min(1, 0.25 + pixel.transactions.length * 0.2 + (pixel.sequence % 7) * 0.05),
      index: pixel.index,
      illuminated: pixel.illuminated && !isColorAbsent(pixel.color),
    });
  }

  // Zips: where light sequences cut the void, on the consensus lattice row.
  const zips: { y: number; intensity: number }[] = [];
  for (let r = 0; r < canvas.rows; r++) {
    const rowBlocks = pixels.filter((b) => indexToLattice(b.index).y === r && b.illuminated);
    if (rowBlocks.length === 0) continue;
    zips.push({
      y: (r + 0.5) / canvas.rows,
      intensity: Math.min(1, rowBlocks.length / canvas.cols),
    });
  }

  return { strokes, zips, axiom: EXPRESSION_AXIOM };
}

/** Drip path — Pollock-like polyline through successive revelations. */
export function actionPath(pixels: LedgerPixel[]): { x: number; y: number }[] {
  const field = chainToRealityField(pixels);
  return field.strokes.filter((s) => s.illuminated).map((s) => ({ x: s.x, y: s.y }));
}
