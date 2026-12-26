/**
 * Continuity order + booth settlement selftest — real PIX UTXOs + till when origin dark.
 * bun run test:continuity-order
 */
import {
  advanceBoothOrder,
  assignRungs,
  attachStoreDigest,
  createStoreOffer,
  digestArtifactText,
  emptyOpsState,
  goLiveWithSession,
  markInviteSent,
  markStoreOriginDark,
  merchantJoin,
  tillAccruedPix,
  tillIsActive,
} from "../src/lib/pixel/continuity-ops";
import {
  handleContinuityOrder,
  findReceiptOnPixel,
  placeBoothOrderOnPixel,
  recordBoothSale,
  shineInExternalReceipt,
  settleBoothCheckoutOnPixel,
} from "../src/lib/pixel/continuity-settlement";
import {
  decodeReceiptProof,
  encodeReceiptProof,
  pixFromUsd,
  RECORD_MARK_PIX,
} from "../src/lib/pixel/booth-order";
import { balanceOf, verifyChain as verifyPixelChain } from "../src/lib/pixel/chain";
import { canvasIdOf } from "../src/lib/pixel/canvas-id";

async function main() {
  console.log("═══ CONTINUITY ORDER / BOOTH SETTLEMENT ═══\n");

  let ops = emptyOpsState("Order Operator");
  ops = createStoreOffer(ops, {
    name: "McFlamingo",
    domain: "www.mcflamingo.com",
    originUrl: "https://www.mcflamingo.com/",
    priceUsdPerMonth: 20,
  });
  const storeId = ops.stores[0]!.id;
  const token = ops.stores[0]!.inviteToken;
  ops = markInviteSent(ops, storeId);
  ops = merchantJoin(ops, token, {});
  ops = attachStoreDigest(
    ops,
    storeId,
    await digestArtifactText("<html>mcflamingo homepage capture</html>"),
  );
  ops = assignRungs(ops, storeId, [ops.rungs[0]!.id, ops.rungs[1]!.id]);
  const liveBound = await goLiveWithSession(ops, storeId);
  ops = liveBound.ops;
  let session = liveBound.session;

  const live = ops.stores[0]!;
  if (!live.anchoredOnPixel) throw new Error("must be anchored");
  if (!live.genesisHash) throw new Error("canvas genesisHash required");
  if (live.genesisHash !== canvasIdOf(session.chain).genesisHash) {
    throw new Error("booth session must share map canvas");
  }
  console.log("▸ live + anchored tip #", live.pixelIndex, "· same canvas as booth");

  // Healthy origin — till idle → sale settles, no till fee
  let settled = await settleBoothCheckoutOnPixel({
    ops,
    session,
    amountPix: 100,
    orderRef: "MCF-healthy",
  });
  ops = settled.ops;
  session = settled.session;
  if (settled.feePix !== 0) throw new Error("till must be idle while healthy");
  if (settled.tillTxid) throw new Error("no till tx while healthy");
  if (!(await verifyPixelChain(session.chain))) throw new Error("chain invalid after sale");
  if (settled.tipMark.kind !== "booth-sale") throw new Error("tip mark kind");
  if (settled.tipMark.attachment !== "lab_local") throw new Error("lab attachment");
  if (settled.tipMark.canvasId.genesisHash !== live.genesisHash) {
    throw new Error("sale tip mark canvas");
  }
  console.log("▸ healthy booth sale 100 PIX · tip #", settled.tipIndex, "· tip mark ✓");

  // Origin dark → till active → on-chain fee
  ops = markStoreOriginDark(ops, storeId);
  if (!tillIsActive(ops.stores[0]!)) throw new Error("till should activate");

  const ordered = await handleContinuityOrder({
    ops,
    session,
    req: {
      storeDomain: "mcflamingo.com",
      amountPix: 200,
      orderRef: "MCF-webhook-1",
      via: "webhook",
    },
  });
  ops = ordered.ops;
  session = ordered.session;
  const r = ordered.result;
  if (!r.ok) throw new Error("order not ok");
  if (r.feePix !== 2) throw new Error(`fee want 2 got ${r.feePix}`);
  if (!r.tillTxid) throw new Error("till txid required when origin dark");
  if (!r.originDark) throw new Error("originDark");
  if (r.tillBalance !== 2) throw new Error(`till bal want 2 got ${r.tillBalance}`);
  if (tillAccruedPix(ops.stores[0]!) !== 2) throw new Error("ops till accrued");
  const ev = ops.stores[0]!.tillEvents!.find((e) => e.txid === r.tillTxid);
  if (!ev?.onChain) throw new Error("till event must be onChain");
  if (!(await verifyPixelChain(session.chain))) throw new Error("chain invalid after till");
  console.log("▸ webhook order 200 PIX · till fee", r.feePix, "on-chain · tip #", r.tipIndex);

  // Second booth pay while dark
  settled = await settleBoothCheckoutOnPixel({
    ops,
    session,
    amountPix: 100,
  });
  if (settled.feePix !== 1) throw new Error("second fee");
  if (balanceOf(settled.session.chain, settled.session.till.address) !== 3) {
    throw new Error("till balance 3");
  }
  if (tillAccruedPix(settled.ops.stores[0]!) !== 3) throw new Error("accrued 3");
  console.log("▸ second booth till fee 1 · till bal 3 ✓");

  // Menu order — the paid amount is the menu total, and a ticket exists only after payment.
  ops = settled.ops;
  session = settled.session;
  const merchantBefore = balanceOf(session.chain, session.merchant.address);
  const placed = await placeBoothOrderOnPixel({
    ops,
    session,
    lines: [
      { itemId: "curried-cauliflower", qty: 2 },
      { itemId: "lemonade", qty: 1 },
    ],
    pickupName: "  Erik  ",
    orderRef: "ORD-SALAD",
  });
  // $19.25 → 19 PIX each, $5.00 → 5 PIX
  if (placed.ticket.totalPix !== 43) throw new Error(`total want 43 got ${placed.ticket.totalPix}`);
  if (pixFromUsd("8.50") !== 9 || pixFromUsd("13.89") !== 14 || pixFromUsd("0.20") !== 1) {
    throw new Error("beta rate: nearest whole PIX, never below 1");
  }
  if (placed.amountPix !== 43) throw new Error("paid amount must equal menu total");
  if (placed.ticket.pickupName !== "Erik") throw new Error("pickup name");
  if (placed.ticket.status !== "paid") throw new Error("ticket starts paid");
  if (placed.ticket.settlementTxid !== placed.settlementTxid) throw new Error("ticket ↔ sale tx");
  const gained = balanceOf(placed.session.chain, placed.session.merchant.address) - merchantBefore;
  if (gained !== 43 - placed.feePix) throw new Error(`merchant gained ${gained}`);
  if (placed.ops.stores[0]!.orders?.length !== 1) throw new Error("one ticket on the desk");
  if (!(await verifyPixelChain(placed.session.chain))) throw new Error("chain invalid after order");
  console.log("▸ menu order 2 Curried Cauliflower + lemonade = 43 PIX paid · ticket ORD-SALAD ✓");

  // Refused orders pay nothing and leave no ticket.
  const tipBefore = placed.session.chain.pixels.length;
  for (const [label, bad] of [
    ["empty", { lines: [], pickupName: "Erik" }],
    ["unknown item", { lines: [{ itemId: "lobster", qty: 1 }], pickupName: "Erik" }],
    ["no name", { lines: [{ itemId: "lemonade", qty: 1 }], pickupName: "  " }],
    [
      "same order twice",
      { lines: [{ itemId: "lemonade", qty: 1 }], pickupName: "Erik", orderRef: "ORD-SALAD" },
    ],
  ] as const) {
    let threw = false;
    try {
      await placeBoothOrderOnPixel({
        ops: placed.ops,
        session: placed.session,
        ...bad,
        lines: [...bad.lines],
      });
    } catch {
      threw = true;
    }
    if (!threw) throw new Error(`${label} order must be refused`);
  }
  if (placed.session.chain.pixels.length !== tipBefore) throw new Error("refused order moved PIX");
  console.log("▸ empty / unknown / unnamed / repeated orders refused, nothing paid ✓");

  // Shop moves the ticket forward only: paid → ready → collected.
  let desk = advanceBoothOrder(placed.ops, storeId, "ORD-SALAD");
  if (desk.stores[0]!.orders![0]!.status !== "ready") throw new Error("ready");
  desk = advanceBoothOrder(desk, storeId, "ORD-SALAD");
  if (desk.stores[0]!.orders![0]!.status !== "collected") throw new Error("collected");
  let stuck = false;
  try {
    advanceBoothOrder(desk, storeId, "ORD-SALAD");
  } catch {
    stuck = true;
  }
  if (!stuck) throw new Error("collected is final");
  console.log("▸ ticket paid → ready → collected ✓");

  // Any payment form: paid by card elsewhere → Pixel holds the receipt fingerprint, moves no money.
  const merchantPre = balanceOf(placed.session.chain, placed.session.merchant.address);
  const tillPre = balanceOf(placed.session.chain, placed.session.till.address);
  const held = await shineInExternalReceipt({
    ops: desk,
    session: placed.session,
    receipt: {
      summary: "1 × Chicken Caesar salad",
      amount: "14.50",
      currency: "usd",
      paidVia: "card",
      externalRef: "CARD-7781",
      pickupName: "Dana",
    },
  });
  const heldTicket = held.ticket;
  if (heldTicket.paidVia !== "card" || heldTicket.status !== "paid") throw new Error("card ticket");
  if (heldTicket.receipt?.currency !== "USD") throw new Error("currency normalised");
  if (balanceOf(held.session.chain, held.session.merchant.address) !== merchantPre) {
    throw new Error("outside payment must not move PIX to the merchant");
  }
  if (balanceOf(held.session.chain, held.session.till.address) !== tillPre) {
    throw new Error("outside payment must not take a till fee");
  }
  if (held.tipMark.kind !== "booth-receipt") throw new Error("receipt tip mark kind");
  if (!(await verifyPixelChain(held.session.chain))) throw new Error("chain invalid after receipt");
  const at = await findReceiptOnPixel(held.session.chain, heldTicket.receipt!);
  if (at !== heldTicket.tipIndex) throw new Error(`receipt held at ${at}`);
  const altered = { ...heldTicket.receipt!, amount: "1.50" };
  if ((await findReceiptOnPixel(held.session.chain, altered)) !== null) {
    throw new Error("an altered receipt must not be found");
  }
  for (const bad of [
    { amount: "0" },
    { amount: "abc" },
    { summary: " " },
    { paidVia: "pix" as never },
    { orderRef: heldTicket.orderRef },
  ]) {
    let threw = false;
    try {
      await shineInExternalReceipt({
        ops: held.ops,
        session: held.session,
        receipt: {
          summary: "1 × Iced tea",
          amount: "3.00",
          currency: "USD",
          paidVia: "cash",
          pickupName: "Dana",
          ...bad,
        },
      });
    } catch {
      threw = true;
    }
    if (!threw) throw new Error(`bad receipt accepted: ${JSON.stringify(bad)}`);
  }
  console.log("▸ card receipt held on Pixel · no PIX moved · altered receipt not found ✓");

  // One sale, one record: the exact amount in its own currency, one one-PIX mark — never a PIX price.
  const sale = await recordBoothSale({
    ops: held.ops,
    session: held.session,
    lines: [
      { itemId: "curried-cauliflower", qty: 2 },
      { itemId: "lemonade", qty: 1 },
    ],
    pickupName: "Erik",
    paidVia: "card",
    orderRef: "ORD-RECORD",
  });
  if (sale.ticket.receipt?.amount !== "43.50" || sale.ticket.receipt.currency !== "USD") {
    throw new Error(`recorded amount want 43.50 USD got ${sale.ticket.receipt?.amount}`);
  }
  if (sale.ticket.totalPix !== 0) throw new Error("a recorded sale has no PIX price");
  if (balanceOf(sale.session.chain, sale.session.merchant.address) !== merchantPre) {
    throw new Error("recording a sale must not move PIX to the merchant");
  }
  const yen = await shineInExternalReceipt({
    ops: sale.ops,
    session: sale.session,
    receipt: {
      summary: "1 × dinner",
      amount: "23000",
      currency: "JPY",
      paidVia: "card",
      pickupName: "Aiko",
    },
  });
  for (const t of [sale.ticket, yen.ticket]) {
    const tx = yen.session.chain.pixels
      .flatMap((p) => p.transactions)
      .find((x) => x.txid === t.settlementTxid);
    const marked = tx?.outputs.find((o) => o.address === yen.session.sequencer.address);
    if (marked?.amount !== RECORD_MARK_PIX || RECORD_MARK_PIX !== 1) {
      throw new Error(`${t.orderRef}: one sale must be one one-PIX mark`);
    }
  }
  const proof = decodeReceiptProof(encodeReceiptProof(sale.ticket.receipt!));
  if ((await findReceiptOnPixel(yen.session.chain, proof)) !== sale.ticket.tipIndex) {
    throw new Error("receipt code must prove the recorded sale");
  }
  if ((await findReceiptOnPixel(yen.session.chain, { ...proof, amount: "4.35" })) !== null) {
    throw new Error("a receipt code with a changed amount must not prove anything");
  }
  let junk = false;
  try {
    decodeReceiptProof("not-a-code");
  } catch {
    junk = true;
  }
  if (!junk) throw new Error("junk receipt code accepted");
  console.log("▸ $43.50 sale and ¥23000 sale: one one-PIX mark each · receipt code proves it ✓");

  const { receiptCheckHonesty } = await import("../src/lib/pixel/booth-order");
  const honesty = receiptCheckHonesty();
  if (!honesty.includes("recorded sale") || !honesty.includes("card or cash")) {
    throw new Error("receipt check honesty");
  }
  if (!honesty.includes("multi-country") || !honesty.includes("online")) {
    throw new Error("receipt check limits");
  }
  console.log("▸ receipt check copy states what it proves and what it does not ✓");

  console.log(
    "\nHonesty: booth settles PIX on a lab Continuity canvas; the merchant site serves the live menu and Toast handles McFlamingo orders; no DNS claim.",
  );
  console.log("═══ PASS — Continuity order / booth settlement ═══");
}

main().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
