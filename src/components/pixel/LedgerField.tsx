import { useMemo, useState } from "react";
import {
  cssRgb,
  isColorAbsent,
  proximityLinks,
  twinkleAmplitude,
  type ObserverMode,
  type LedgerPixel,
  momentCount,
  pixelBrightness,
  waveAmplitudeByCell,
  indexToLattice,
  latticeCanvas,
} from "@/lib/pixel";

/**
 * Ledger as picture: void until light; proximity only under illumination.
 *
 * Every cell is placed at `indexToLattice(index)` — the same packing FieldWitness,
 * the lead wave, and `spatialRoot` commit. Cinema and dense change only how large
 * the canvas is drawn, not where a pixel sits.
 *
 * The S1 packing is not injective: two indices can share an (x,y). One tile is
 * drawn per lattice cell; the latest pixel paints it, and the title names every
 * index that landed there. That is the consensus geometry, not a second grid.
 *
 * fit:
 *   dense  — many small cells (default UI)
 *   cinema — Times Square zoom: genesis fills the frame, then the field
 *            pulls back as more pixels light (1 → 2 → … → thousands)
 */
export function LedgerField({
  pixels,
  className = "",
  interactive = false,
  observer = "screen",
  pendingCount = 0,
  fit = "dense",
}: {
  pixels: LedgerPixel[];
  className?: string;
  interactive?: boolean;
  observer?: ObserverMode;
  pendingCount?: number;
  fit?: "dense" | "cinema";
}) {
  const [focus, setFocus] = useState<number | null>(null);

  // The tip's wave says which cells light is moving through, and how strongly. This is the
  // only part of the twinkle that is agreed — it is bound into waveDigest in PoLS.
  const waveAmp = useMemo(() => waveAmplitudeByCell(pixels[pixels.length - 1]?.wave), [pixels]);

  const count = Math.max(pixels.length + pendingCount, 1);
  const canvas = latticeCanvas(count);
  const cols = canvas.cols;
  const rows = canvas.rows;

  const byIndex = useMemo(() => {
    const map = new Map<number, LedgerPixel>();
    for (const pixel of pixels) map.set(pixel.index, pixel);
    return map;
  }, [pixels]);

  const occupants = useMemo(() => {
    const map = new Map<string, number[]>();
    for (let i = 0; i < pixels.length; i++) {
      const c = indexToLattice(i);
      const key = `${c.x},${c.y}`;
      const list = map.get(key) ?? [];
      list.push(i);
      map.set(key, list);
    }
    return map;
  }, [pixels]);

  const links = useMemo(() => {
    if (focus === null) return [];
    return proximityLinks(
      pixels.map((p) => ({
        index: p.index,
        illuminated: p.illuminated,
        transactions: p.transactions,
        color: p.color,
      })),
      focus,
    );
  }, [pixels, focus]);

  const linked = useMemo(() => new Set(links.map((l) => l.to)), [links]);

  const cellClass =
    fit === "cinema"
      ? "transition-[background-color,box-shadow,opacity] duration-700 ease-out"
      : "aspect-square min-h-[10px] transition-[background-color,box-shadow,opacity] duration-500";

  return (
    <div className={`${className} ${fit === "cinema" ? "flex items-center justify-center" : ""}`}>
      <div
        className={`grid gap-px bg-[oklch(0.12_0.02_145)] ${
          fit === "cinema" ? "h-[min(92vw,92vh)] w-[min(92vw,92vh)]" : ""
        }`}
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
        }}
        aria-label="Pixel ledger field — color absent without light"
      >
        {Array.from({ length: cols * rows }).map((_, slot) => {
          const x = slot % cols;
          const y = Math.floor(slot / cols);
          const ids = occupants.get(`${x},${y}`) ?? [];
          const pendingHere = Array.from({ length: pendingCount }).some((_, i) => {
            const c = indexToLattice(pixels.length + i);
            return c.x === x && c.y === y;
          });
          if (ids.length === 0) {
            return (
              <div
                key={`void-${x}-${y}`}
                title={
                  pendingHere
                    ? "In superposition — no light, color absent, proximity hidden"
                    : `(${x},${y},0) — void`
                }
                className={`${cellClass} ${
                  pendingHere ? "border border-dashed border-white/10 bg-transparent" : ""
                }`}
                style={{ gridColumn: x + 1, gridRow: y + 1 }}
              />
            );
          }
          const latestIndex = ids[ids.length - 1]!;
          const pixel = byIndex.get(latestIndex);
          if (!pixel) {
            return (
              <div
                key={`void-${x}-${y}`}
                className={cellClass}
                style={{ gridColumn: x + 1, gridRow: y + 1 }}
              />
            );
          }
          const absent = !pixel.illuminated || isColorAbsent(pixel.color);
          const isFocus = focus !== null && ids.includes(focus);
          const isNear = ids.some((id) => linked.has(id));
          const coord = indexToLattice(pixel.index);
          const moments = momentCount(pixel);
          const ember = pixelBrightness(pixel);
          const wave = waveAmp.get(pixel.index) ?? 0;
          const heat = Math.max(ember, wave);
          const tw = twinkleAmplitude({ ember, wave, index: pixel.index });
          const who = ids.length === 1 ? `#${pixel.index}` : ids.map((id) => `#${id}`).join("+");
          return (
            <button
              key={`cell-${x}-${y}`}
              type="button"
              disabled={!interactive}
              title={
                absent
                  ? `${who} — no light, color absent`
                  : `${who} lit · (${coord.x},${coord.y},${coord.z}) · ${moments} moment${moments === 1 ? "" : "s"} · proximity ${pixel.proximity.length} · ${observer}${waveAmp.has(pixel.index) ? " · wave" : ""}`
              }
              onClick={() =>
                interactive && setFocus((f) => (f === pixel.index ? null : pixel.index))
              }
              className={`${cellClass} ${interactive ? "cursor-pointer" : ""} ${
                isFocus ? "z-10 scale-110" : ""
              } ${isNear ? "ring-1 ring-accent" : ""} ${absent ? "" : "pixel-firefly"}`}
              style={{
                gridColumn: coord.x + 1,
                gridRow: coord.y + 1,
                ["--pf-amp" as string]: tw.amplitude.toFixed(3),
                ["--pf-phase" as string]: `${tw.phaseSeconds.toFixed(2)}s`,
                ["--pf-dur" as string]: `${tw.periodSeconds.toFixed(2)}s`,
                backgroundColor: absent ? "transparent" : cssRgb(pixel.color),
                boxShadow:
                  !absent && (isFocus || isNear)
                    ? `0 0 18px ${cssRgb(pixel.color, 0.55)}`
                    : !absent && interactive
                      ? `0 0 ${10 + heat * 22}px ${cssRgb(pixel.color, 0.25 + heat * 0.5)}`
                      : !absent && fit === "cinema"
                        ? pixels.length <= 4
                          ? `0 0 64px ${cssRgb(pixel.color, 0.55)}, 0 0 140px ${cssRgb(pixel.color, 0.28)}, inset 0 0 40px ${cssRgb(pixel.color, 0.2)}`
                          : `0 0 ${40 + heat * 40}px ${cssRgb(pixel.color, 0.35 + heat * 0.4)}`
                        : undefined,
                opacity: absent
                  ? 0.15
                  : isNear || isFocus || focus === null
                    ? 0.72 + heat * 0.28
                    : 0.35,
              }}
            />
          );
        })}
      </div>
      {interactive && focus !== null && (
        <p className="mt-3 text-xs text-muted-foreground">
          Light on pixel #{focus}: proximity reveals{" "}
          {links.length === 0
            ? "no neighbors yet"
            : links
                .map((l) => `#${l.to} (${l.kind})`)
                .filter((v, i, a) => a.indexOf(v) === i)
                .join(", ")}
          . Without light, color is absent.
        </p>
      )}
    </div>
  );
}
