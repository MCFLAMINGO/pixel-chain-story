/**
 * Continuity receipts on one Pixel node — leave the recording browser.
 *
 * Browser localStorage is not the store a second device can read.
 * One node holding a receipt is not independent multi-country replication,
 * and a check does not prove card or cash moved or keep the shop online.
 */

import { decodeReceiptProof, encodeReceiptProof, type ExternalReceipt } from "./booth-order";
import type { ContinuitySession, ContinuitySessionBlob } from "./continuity-settlement";
import { exportContinuitySession } from "./continuity-settlement";

export const CONTINUITY_RECEIPT_NODE_KEY = "pixel.continuity.receipt-node.v1";
export const CONTINUITY_RECEIPT_SECRET_KEY = "pixel.continuity.receipt-secret.v1";

export interface ReceiptNodeCheckResult {
  ok: true;
  found: true;
  amount: string;
  currency: string;
  paidVia: ExternalReceipt["paidVia"];
  storeDomain: string;
  summary: string;
  tipIndex: number;
  reference: string;
  attachment: "node_sidecar";
  proves: string;
  doesNotProve: string;
}

export function trimNodeUrl(raw: string): string {
  return raw.trim().replace(/\/$/, "");
}

function readStore(key: string): string {
  if (typeof sessionStorage === "undefined") return "";
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStore(key: string, value: string): void {
  if (typeof sessionStorage === "undefined") return;
  if (value) sessionStorage.setItem(key, value);
  else sessionStorage.removeItem(key);
}

/** Node URL from ?rpc=, then this tab's operator field. Never the public tip by default. */
export function loadReceiptNodeUrl(search = ""): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const fromQuery = trimNodeUrl(params.get("rpc") ?? "");
  if (fromQuery) return fromQuery;
  return trimNodeUrl(readStore(CONTINUITY_RECEIPT_NODE_KEY));
}

export function loadReceiptNodeSecret(): string {
  return readStore(CONTINUITY_RECEIPT_SECRET_KEY);
}

export function saveReceiptNodeConfig(cfg: { nodeUrl?: string; secret?: string }): void {
  if (cfg.nodeUrl !== undefined) writeStore(CONTINUITY_RECEIPT_NODE_KEY, trimNodeUrl(cfg.nodeUrl));
  if (cfg.secret !== undefined) writeStore(CONTINUITY_RECEIPT_SECRET_KEY, cfg.secret.trim());
}

export async function persistReceiptOnNode(params: {
  nodeUrl: string;
  secret: string;
  receipt: ExternalReceipt;
  session: ContinuitySession;
}): Promise<{ tipIndex: number; amount: string; currency: string }> {
  const nodeUrl = trimNodeUrl(params.nodeUrl);
  if (!nodeUrl) throw new Error("Set the Pixel node URL before the receipt can leave this browser");
  if (!params.secret.trim()) {
    throw new Error("Set the Continuity secret before the receipt can leave this browser");
  }
  const session: ContinuitySessionBlob = await exportContinuitySession(params.session);
  let res: Response;
  try {
    res = await fetch(`${nodeUrl}/continuity/receipt`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-continuity-secret": params.secret.trim(),
      },
      body: JSON.stringify({ receipt: params.receipt, session }),
    });
  } catch {
    throw new Error("Could not reach that Pixel node to copy the receipt");
  }
  const body = (await res.json()) as {
    ok?: boolean;
    error?: string;
    tipIndex?: number;
    amount?: string;
    currency?: string;
  };
  if (!res.ok || !body.ok) {
    throw new Error(body.error || `Node refused the receipt (${res.status})`);
  }
  if (typeof body.tipIndex !== "number" || !body.amount || !body.currency) {
    throw new Error("Node stored the receipt without returning amount and currency");
  }
  return { tipIndex: body.tipIndex, amount: body.amount, currency: body.currency };
}

export async function checkReceiptOnNode(
  nodeUrl: string,
  code: string,
): Promise<ReceiptNodeCheckResult> {
  const base = trimNodeUrl(nodeUrl);
  if (!base) throw new Error("Set the Pixel node URL to check a receipt from another device");
  const receipt = decodeReceiptProof(code);
  const pathCode = encodeURIComponent(encodeReceiptProof(receipt));
  let res: Response;
  try {
    res = await fetch(`${base}/continuity/receipt/${pathCode}`);
  } catch {
    throw new Error("Could not reach that Pixel node to check the receipt");
  }
  const body = (await res.json()) as ReceiptNodeCheckResult & { ok?: boolean; error?: string };
  if (!res.ok || !body.ok || !body.found) {
    throw new Error(body.error || "No record matches this receipt on that Pixel node");
  }
  if (body.amount !== receipt.amount || body.currency !== receipt.currency) {
    throw new Error("The node copy does not match this receipt's amount and currency");
  }
  return body;
}
