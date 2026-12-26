/**
 * Booth order — what a customer chose, what it costs, and the ticket the shop makes it from.
 *
 * Rules:
 * - the amount paid is the sum of the chosen menu prices — never a typed-in number;
 * - a ticket exists only after the payment settled (no payment, no ticket).
 *
 * Lab: menu + tickets live in this browser's Continuity ops state, not a kitchen system.
 */

export interface BoothMenuItem {
  id: string;
  name: string;
  /** Whole PIX per item */
  pricePix: number;
  /** The shop's own menu price in dollars, e.g. "19.25" — shown beside the PIX price */
  priceUsd?: string;
  /** Menu heading this item sits under */
  section?: string;
  note?: string;
}

/**
 * Lab booth rate: 1 PIX stands for $1, rounded to the nearest whole PIX (never below 1).
 * Not a market price — PIX has no exchange rate.
 */
export function pixFromUsd(usd: string): number {
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(usd)) throw new Error(`Bad dollar price: ${usd}`);
  return Math.max(1, Math.round(Number(usd)));
}

export function boothRateHonesty(): string {
  return "Beta rate: 1 PIX stands for $1, rounded to the nearest whole PIX. Not a market price.";
}

/** One chosen line: menu item id + how many */
export interface BoothOrderLine {
  itemId: string;
  qty: number;
}

export interface BoothOrderItem {
  itemId: string;
  name: string;
  qty: number;
  pricePix: number;
  linePix: number;
}

export interface BoothOrderQuote {
  items: BoothOrderItem[];
  totalPix: number;
}

export type BoothOrderStatus = "paid" | "ready" | "collected";

/** How the customer paid. "pix" settles on the canvas; the rest happen elsewhere. */
export type BoothPaidVia = "pix" | "card" | "cash" | "order_service" | "other";

export function paidViaLabel(via: BoothPaidVia): string {
  switch (via) {
    case "pix":
      return "PIX";
    case "card":
      return "card";
    case "cash":
      return "cash";
    case "order_service":
      return "order service";
    case "other":
      return "other";
  }
}

/**
 * Receipt for a sale paid outside Pixel (card, cash, an order service…).
 * Pixel holds its fingerprint; the money itself never touches the canvas.
 */
export interface ExternalReceipt {
  orderRef: string;
  storeDomain: string;
  /** What was sold, in the shop's words */
  summary: string;
  /** Decimal amount as written on the receipt, e.g. "14.50" */
  amount: string;
  /** e.g. "USD" */
  currency: string;
  paidVia: Exclude<BoothPaidVia, "pix">;
  /** The payment service's own reference, if any */
  externalRef?: string;
  pickupName: string;
  at: number;
}

/** Clean + validate a receipt the shop typed in. Throws on anything unusable. */
export function cleanExternalReceipt(raw: ExternalReceipt): ExternalReceipt {
  const summary = raw.summary.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!summary) throw new Error("Say what was sold");
  const amount = raw.amount.trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    throw new Error("Amount must be a positive number like 14.50");
  }
  const currency = raw.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Currency must be three letters, like USD");
  if ((raw.paidVia as string) === "pix") {
    throw new Error("A PIX sale pays at the booth — it is not an outside receipt");
  }
  const externalRef = raw.externalRef?.trim().slice(0, 80);
  return {
    orderRef: raw.orderRef,
    storeDomain: raw.storeDomain,
    summary,
    amount,
    currency,
    paidVia: raw.paidVia,
    ...(externalRef ? { externalRef } : {}),
    pickupName: cleanPickupName(raw.pickupName),
    at: raw.at,
  };
}

/** Fixed field order — the bytes Pixel fingerprints. */
export function canonicalExternalReceipt(r: ExternalReceipt): string {
  return JSON.stringify([
    "pixel.receipt.v1",
    r.orderRef,
    r.storeDomain,
    r.summary,
    r.amount,
    r.currency,
    r.paidVia,
    r.externalRef ?? "",
    r.pickupName,
    r.at,
  ]);
}

/** One sale, one record: each record is written with a single one-PIX mark, whatever the amount or currency. */
export const RECORD_MARK_PIX = 1;

function centsOf(price: string): number {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(price);
  if (!m) throw new Error(`Bad price: ${price}`);
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

export interface BoothSaleQuote {
  /** e.g. "2 × Curried Cauliflower · 1 × Lemonade" */
  summary: string;
  /** Exact total in the shop's own money, e.g. "43.50" */
  amount: string;
  currency: string;
}

/**
 * Total a booth order in the shop's own money — exact, never converted to PIX.
 * A menu item without a dollar price falls back to its whole-number placeholder price.
 */
export function quoteBoothSale(menu: BoothMenuItem[], lines: BoothOrderLine[]): BoothSaleQuote {
  const quote = quoteBoothOrder(menu, lines);
  let cents = 0;
  for (const i of quote.items) {
    const item = menu.find((m) => m.id === i.itemId)!;
    cents += centsOf(item.priceUsd ?? String(item.pricePix)) * i.qty;
  }
  return {
    summary: quote.items.map((i) => `${i.qty} × ${i.name}`).join(" · "),
    amount: `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`,
    currency: "USD",
  };
}

/** Receipt → a code the customer can keep and check later. */
export function encodeReceiptProof(r: ExternalReceipt): string {
  const bytes = new TextEncoder().encode(JSON.stringify(r));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Code → receipt. Throws if it is not a receipt code. */
export function decodeReceiptProof(code: string): ExternalReceipt {
  let raw: unknown;
  try {
    const bin = atob(code.trim().replace(/-/g, "+").replace(/_/g, "/"));
    raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    throw new Error("That is not a receipt code");
  }
  const r = raw as Partial<ExternalReceipt> | null;
  if (
    !r ||
    typeof r.orderRef !== "string" ||
    typeof r.storeDomain !== "string" ||
    typeof r.summary !== "string" ||
    typeof r.amount !== "string" ||
    typeof r.currency !== "string" ||
    typeof r.paidVia !== "string" ||
    typeof r.pickupName !== "string" ||
    typeof r.at !== "number"
  ) {
    throw new Error("That is not a receipt code");
  }
  return r as ExternalReceipt;
}

export function recordRuleHonesty(): string {
  return "Pixel does not take the payment. One sale leaves one record, written with a single one-PIX mark whatever the amount or currency.";
}

export function externalReceiptHonesty(): string {
  return "Pixel holds the fingerprint of this receipt as the shop recorded it, so it cannot be quietly changed later. It does not prove the card or cash payment happened.";
}

export function receiptCheckProves(): string {
  return "This check shows a recorded sale in this amount and currency, and that the record is unchanged.";
}

export function receiptCheckDoesNotProve(): string {
  return "It does not prove the card or cash payment happened. One Pixel node holding the receipt is not independent multi-country replication. This check does not keep the shop or payments online.";
}

export function receiptCheckHonesty(): string {
  return `${receiptCheckProves()} ${receiptCheckDoesNotProve()}`;
}

/** Paid order the shop makes and hands over. */
export interface BoothOrderTicket {
  orderRef: string;
  at: number;
  pickupName: string;
  items: BoothOrderItem[];
  totalPix: number;
  status: BoothOrderStatus;
  /** PIX sale transaction — or, for an outside payment, the transaction holding the receipt fingerprint */
  settlementTxid: string;
  tipIndex: number;
  /** Absent = "pix" */
  paidVia?: BoothPaidVia;
  /** Outside payment only: the receipt whose fingerprint Pixel holds */
  receipt?: ExternalReceipt;
  receiptDigest?: string;
}

export const MAX_QTY_PER_LINE = 20;

/**
 * Placeholder menu until the shop supplies its own items and prices.
 * Not McFlamingo's published menu — replace via ContinuityStore.menu.
 */
export function defaultBoothMenu(): BoothMenuItem[] {
  return [
    { id: "garden-salad", name: "Garden salad", pricePix: 12 },
    { id: "chicken-caesar", name: "Chicken Caesar salad", pricePix: 14 },
    { id: "grain-bowl", name: "Grain bowl", pricePix: 15 },
    { id: "iced-tea", name: "Iced tea", pricePix: 3 },
  ];
}

/** Price the chosen lines against the menu. Throws on unknown items or bad quantities. */
export function quoteBoothOrder(menu: BoothMenuItem[], lines: BoothOrderLine[]): BoothOrderQuote {
  const merged = new Map<string, number>();
  for (const line of lines) {
    if (!Number.isInteger(line.qty) || line.qty < 0) {
      throw new Error("Quantity must be a whole number");
    }
    if (line.qty === 0) continue;
    merged.set(line.itemId, (merged.get(line.itemId) ?? 0) + line.qty);
  }
  const items: BoothOrderItem[] = [];
  for (const [itemId, qty] of merged) {
    const item = menu.find((m) => m.id === itemId);
    if (!item) throw new Error(`Not on the menu: ${itemId}`);
    if (!Number.isInteger(item.pricePix) || item.pricePix <= 0) {
      throw new Error(`Menu price missing for ${item.name}`);
    }
    if (qty > MAX_QTY_PER_LINE) {
      throw new Error(`At most ${MAX_QTY_PER_LINE} of ${item.name} per order`);
    }
    items.push({
      itemId,
      name: item.name,
      qty,
      pricePix: item.pricePix,
      linePix: item.pricePix * qty,
    });
  }
  if (items.length === 0) throw new Error("Choose at least one item");
  return { items, totalPix: items.reduce((n, i) => n + i.linePix, 0) };
}

export function cleanPickupName(raw: string): string {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, 40);
  if (!name) throw new Error("Add a name for pickup");
  return name;
}

export function newOrderRef(now = Date.now()): string {
  return `ORD-${now.toString(36).toUpperCase()}`;
}

export function orderStatusLabel(status: BoothOrderStatus): string {
  switch (status) {
    case "paid":
      return "Paid — to make";
    case "ready":
      return "Ready for pickup";
    case "collected":
      return "Collected";
  }
}

/** paid → ready → collected. Never backwards. */
export function nextOrderStatus(status: BoothOrderStatus): BoothOrderStatus | null {
  if (status === "paid") return "ready";
  if (status === "ready") return "collected";
  return null;
}

export function boothOrderHonesty(leftBrowser = false): string {
  if (leftBrowser) {
    return "This receipt is kept on one Pixel node. Another device can check the receipt code there. Browser localStorage is not the outage store.";
  }
  return "This receipt is still only in this browser until it is copied to one Pixel node. Browser localStorage is not the outage store.";
}
