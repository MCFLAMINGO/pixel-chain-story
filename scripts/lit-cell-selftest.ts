#!/usr/bin/env bun
/**
 * A pixel must be able to say whose moment it was.
 *
 * Today the only name on a pixel is the sequencer's, via the coinbase. These
 * assertions check that authorship is derivable, that the wage and the moment
 * are distinguishable, and that the commitment actually moves when the record
 * changes — otherwise it would be a root that proves nothing.
 */

import {
  authorOf,
  authorsOf,
  CROWNED_LIT_CELLS_ERA_HEIGHT,
  litCellDigest,
  litCellsOf,
  litCellThesis,
  litCellsRequiredAt,
  momentsOf,
  ownerOfCell,
  pixelAuthorshipRoot,
  momentCount,
  pixelBrightness,
} from "../src/lib/pixel/lit-cell";
import {
  acceptBlock,
  createGenesis,
  deserializeChain,
  proposeTransfer,
  sequenceBlock,
  stateFromPixels,
  verifyChain,
  type LedgerPixel,
} from "../src/lib/pixel/chain";
import { generatePixelKeypair } from "../src/lib/pixel/scheme";
import { createLightProof } from "../src/lib/pixel/pol";
import { CROWNED_NETWORK_ID } from "../src/lib/pixel/crowned-genesis";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main(): Promise<void> {
  console.log("═══ LIT CELLS — whose moment was it ═══\n");

  const sequencer = await generatePixelKeypair("PIX-ML-DSA-65");
  const dale = await generatePixelKeypair("PIX-ML-DSA-65");
  const joe = await generatePixelKeypair("PIX-ML-DSA-65");

  let state = await createGenesis(sequencer);

  // Genesis: a wage and nothing else. No moment has been lived yet.
  const genesis = state.pixels[0]!;
  const genesisCells = await litCellsOf(genesis);
  assert(genesisCells.length === 1, `genesis should hold one cell, got ${genesisCells.length}`);
  assert(genesisCells[0]!.kind === "light_reward", "genesis cell must be the wage");
  assert(genesisCells[0]!.owner === sequencer.address, "genesis wage belongs to the sequencer");
  assert((await momentsOf(genesis)).length === 0, "genesis carries no moments");
  console.log("▸ genesis is a wage with no author ✓");

  // Fund the two people so they can light moments of their own.
  ({ state } = await proposeTransfer(
    state,
    sequencer,
    [
      { amount: 9, address: dale.address },
      { amount: 9, address: joe.address },
    ],
    { description: "seed two people", reference: "SEED" },
  ));
  state = await sequenceBlock(state, sequencer);

  // Two people each light a moment in the same pixel.
  ({ state } = await proposeTransfer(state, dale, [{ amount: 2, address: joe.address }], {
    description: "coffee at the corner table",
    reference: "MOMENT-DALE",
    recipientLabel: "@joe",
  }));
  ({ state } = await proposeTransfer(state, joe, [{ amount: 1, address: dale.address }], {
    description: "paid him back the next morning",
    reference: "MOMENT-JOE",
    recipientLabel: "@dale",
  }));
  state = await sequenceBlock(state, sequencer);

  const pixel = state.pixels[state.pixels.length - 1]!;
  const cells = await litCellsOf(pixel);
  assert(cells.length === 3, `expected wage + two moments, got ${cells.length}`);
  assert(cells[0]!.kind === "light_reward", "the wage is cell 0");
  assert(cells[0]!.owner === sequencer.address, "wage belongs to the sequencer");

  const moments = await momentsOf(pixel);
  assert(moments.length === 2, `expected two moments, got ${moments.length}`);
  const owners = await authorsOf(pixel);
  assert(owners.includes(dale.address), "dale's moment must be attributed to dale");
  assert(owners.includes(joe.address), "joe's moment must be attributed to joe");
  assert(!owners.includes(sequencer.address), "the sequencer did not live these moments");
  console.log(`▸ pixel #${pixel.index}: 1 wage + ${moments.length} moments, by their authors ✓`);

  for (const cell of moments) {
    console.log(
      `   #${cell.pixelIndex}.${cell.cellIndex}  ${cell.owner.slice(0, 14)}…  "${cell.meaning.description}"`,
    );
  }

  // Position resolves to a person.
  assert((await ownerOfCell(pixel, 0)) === sequencer.address, "cell 0 owner");
  assert((await ownerOfCell(pixel, 9)) === null, "an unlit position has no owner");
  console.log("▸ a position resolves to its owner; unlit positions have none ✓");

  // A coinbase has a payee but no author.
  const coinbase = pixel.transactions[0]!;
  assert((await authorOf(coinbase)) === null, "a coinbase has no author");
  console.log("▸ a wage has a payee, not an author ✓");

  // The commitment must actually bind. If it does not move, it proves nothing.
  const root = await pixelAuthorshipRoot(pixel);
  const reRoot = await pixelAuthorshipRoot(pixel);
  assert(root === reRoot, "root must be deterministic");

  const stolen = { ...moments[0]!, owner: joe.address };
  assert(
    (await litCellDigest(moments[0]!)) !== (await litCellDigest(stolen)),
    "reassigning an owner must change the digest",
  );
  const reworded = {
    ...moments[0]!,
    meaning: { ...moments[0]!.meaning, description: "something else entirely" },
  };
  assert(
    (await litCellDigest(moments[0]!)) !== (await litCellDigest(reworded)),
    "rewriting the meaning must change the digest",
  );
  // Length prefixing: two records that differ only by where a delimiter falls.
  const a = { ...moments[0]!, meaning: { description: "ab", reference: "c" } };
  const b = { ...moments[0]!, meaning: { description: "a", reference: "bc" } };
  assert(
    (await litCellDigest(a)) !== (await litCellDigest(b)),
    "length-prefixing must stop a delimiter shift from colliding",
  );
  console.log("▸ commitment binds owner, meaning, and field boundaries ✓");

  const thesis = litCellThesis();
  console.log(`\nrecords:        ${thesis.records}`);
  console.log(`distinguishes:  ${thesis.distinguishes}`);
  console.log(`committed:      ${thesis.committed}`);

  // The signed tip must carry the root a checker recomputes from the pixel.
  const expectedRoot = await pixelAuthorshipRoot(pixel);
  assert(
    pixel.lightProof.litCellsRoot === expectedRoot,
    "tip must bind the recomputed authorship root",
  );
  assert(await verifyChain(state), "chain with committed authorship must verify");
  console.log("▸ signed tip binds litCellsRoot a checker recomputes ✓");

  // Reassigning an owner without resigning is a different pixel; resigning a forged
  // root must fail accept even if the hash chain is otherwise well-formed.
  const peer = stateFromPixels(
    state.pixels.slice(0, pixel.index),
    state.sequencers,
    state.networkId,
  );
  const forgedRoot = "ab".repeat(64);
  const forgedProof = await createLightProof({
    sequence: pixel.sequence,
    prevHash: pixel.prevHash,
    sequencer,
    skipCount: pixel.lightProof.skipCount ?? 0,
    electable: pixel.lightProof.electable,
    fieldDigest: pixel.lightProof.fieldDigest,
    waveDigest: pixel.lightProof.waveDigest,
    spatialRoot: pixel.lightProof.spatialRoot,
    litCellsRoot: forgedRoot,
  });
  let forgedRejected = false;
  try {
    await acceptBlock(peer, { ...pixel, lightProof: forgedProof });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes("litCellsRoot mismatch") && !msg.includes("Invalid PoLS")) {
      throw new Error(`unexpected reject: ${msg}`);
    }
    forgedRejected = true;
  }
  assert(forgedRejected, "a forged litCellsRoot must fail accept");
  console.log("▸ forged authorship root fails accept ✓");

  // Era rule: lab requires the root from height 0; crowned history below 50 may omit it.
  assert(
    litCellsRequiredAt({ networkId: state.networkId, height: 0 }),
    "lab genesis requires litCellsRoot",
  );
  assert(
    !litCellsRequiredAt({
      networkId: CROWNED_NETWORK_ID,
      height: CROWNED_LIT_CELLS_ERA_HEIGHT - 1,
    }),
    "crowned history below the era may omit the root",
  );
  assert(
    litCellsRequiredAt({ networkId: CROWNED_NETWORK_ID, height: CROWNED_LIT_CELLS_ERA_HEIGHT }),
    "crowned height at the era must carry the root",
  );
  const fixture = JSON.parse(
    await Bun.file(new URL("../fixtures/crowned-47.json", import.meta.url)).text(),
  ) as { networkId: number; pixels: typeof state.pixels; sequencers: typeof state.sequencers };
  const crowned = deserializeChain({
    networkId: fixture.networkId,
    pixels: fixture.pixels,
    utxos: [],
    pending: [],
    sequencers: fixture.sequencers,
  });
  assert(
    fixture.pixels.every((p) => p.lightProof.litCellsRoot == null),
    "crowned fixture pixels predate the authorship field",
  );
  assert(await verifyChain(crowned), "crowned history must still verify under the era rule");
  console.log("▸ version rule: lab requires; crowned fixture still verifies ✓");

  // A lab tip that omits the root fails closed.
  const omitted = {
    ...pixel,
    lightProof: { ...pixel.lightProof, litCellsRoot: undefined },
  };
  let omittedRejected = false;
  try {
    await acceptBlock(peer, omitted);
  } catch {
    omittedRejected = true;
  }
  assert(omittedRejected, "a lab tip that omits litCellsRoot must fail closed");
  console.log("▸ omitted litCellsRoot fails closed on a lab tip ✓");

  // Brightness is what happened, not what it is worth. A wage-only pixel is dark;
  // moments light it, and no single busy sender can black out the picture.
  {
    const wageOnly = { transactions: [{ inputs: [] }] } as unknown as LedgerPixel;
    assert(momentCount(wageOnly) === 0, "a coinbase alone is not a moment");
    assert(pixelBrightness(wageOnly) === 0, "a wage-only pixel must not glow");

    const withMoments = (n: number) =>
      ({
        transactions: [{ inputs: [] }, ...Array.from({ length: n }, () => ({ inputs: [{}] }))],
      }) as unknown as LedgerPixel;

    assert(momentCount(withMoments(3)) === 3, "moments are the non-coinbase transactions");
    assert(pixelBrightness(withMoments(1)) > 0, "one moment must be visible");
    assert(
      pixelBrightness(withMoments(8)) > pixelBrightness(withMoments(2)),
      "a busier pixel must burn brighter",
    );
    // Logarithmic, so brightness cannot be bought linearly by transacting more.
    const a = pixelBrightness(withMoments(2)) - pixelBrightness(withMoments(1));
    const b = pixelBrightness(withMoments(16)) - pixelBrightness(withMoments(15));
    assert(a > b, "the first moments must matter more than the hundredth");
    assert(pixelBrightness(withMoments(1000)) <= 1, "brightness must saturate at 1");
    console.log("▸ brightness tracks moments, saturates, and cannot be bought linearly ✓");
  }

  console.log("\n═══ PASS — a pixel can name whose moment it was ═══");
}

main().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
