import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ReceiptNodeFields } from "@/components/pixel/ReceiptNodeFields";
import { useContinuityOps } from "@/hooks/use-continuity-ops";
import { useContinuityChain } from "@/hooks/use-continuity-chain";
import {
  MCFLAMINGO_MENU_URL,
  MCFLAMINGO_ORDER_URL,
  MCFLAMINGO_ORIGIN_URL,
  tillAccruedPix,
  tillIsActive,
} from "@/lib/pixel/continuity-ops";
import {
  boothMenuFor,
  ensureContinuitySession,
  findReceiptOnPixel,
  findStoreByDomain,
  recordBoothSale,
} from "@/lib/pixel/continuity-settlement";
import { checkReceiptOnNode, persistReceiptOnNode } from "@/lib/pixel/continuity-receipt-node";
import {
  boothOrderHonesty,
  decodeReceiptProof,
  encodeReceiptProof,
  externalReceiptHonesty,
  MAX_QTY_PER_LINE,
  orderStatusLabel,
  paidViaLabel,
  quoteBoothSale,
  receiptCheckHonesty,
  recordRuleHonesty,
  type BoothOrderTicket,
  type ExternalReceipt,
} from "@/lib/pixel/booth-order";
import { formatCanvasId, settlementHonesty } from "@/lib/pixel";

const PAY_METHODS = ["card", "cash", "order_service", "other"] as const;

/**
 * Flat route so booth UI is not wrapped by Continuity admin desk.
 * Path: /continuity/booth/$domain
 */
export const Route = createFileRoute("/continuity_/booth/$domain")({
  head: () => ({
    meta: [
      { title: "Order and prove the sale — Pixel booth" },
      {
        name: "description",
        content:
          "Lab booth: choose from the menu, pay the shop your usual way, and Pixel keeps one record of the sale that can be checked later.",
      },
    ],
  }),
  component: ContinuityBooth,
});

function ContinuityBooth() {
  const { domain: domainParam } = Route.useParams();
  const domain = decodeURIComponent(domainParam);
  const { state, setState, ready: opsReady } = useContinuityOps();
  const { session, setSession, ready: chainReady } = useContinuityChain();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [pickupName, setPickupName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [paidVia, setPaidVia] = useState<ExternalReceipt["paidVia"]>("card");
  const [payRef, setPayRef] = useState("");
  const [receipt, setReceipt] = useState<{
    ticket: BoothOrderTicket;
    honesty: string;
    canvas: string;
    leftBrowser: boolean;
    persistNote: string;
  } | null>(null);
  const [proofCode, setProofCode] = useState("");
  const [nodeCfg, setNodeCfg] = useState({ nodeUrl: "", secret: "" });
  const [check, setCheck] = useState<
    | {
        ok: true;
        receipt: ExternalReceipt;
        tipIndex: number;
        source: "node" | "browser";
      }
    | { ok: false; why: string }
    | null
  >(null);

  const store = useMemo(() => findStoreByDomain(state, domain), [state, domain]);
  const ready = opsReady && chainReady;
  const menu = useMemo(() => (store ? boothMenuFor(store) : []), [store]);
  const sections = useMemo(() => {
    const out: { title: string; items: typeof menu }[] = [];
    for (const m of menu) {
      const title = m.section ?? "";
      const last = out[out.length - 1];
      if (last && last.title === title) last.items.push(m);
      else out.push({ title, items: [m] });
    }
    return out;
  }, [menu]);
  const sale = useMemo(() => {
    try {
      return quoteBoothSale(
        menu,
        menu.map((m) => ({ itemId: m.id, qty: qty[m.id] ?? 0 })),
      );
    } catch {
      return null;
    }
  }, [menu, qty]);
  const liveTicket = receipt
    ? (store?.orders ?? []).find((o) => o.orderRef === receipt.ticket.orderRef)
    : undefined;

  function bump(itemId: string, by: number) {
    setQty((q) => ({
      ...q,
      [itemId]: Math.min(MAX_QTY_PER_LINE, Math.max(0, (q[itemId] ?? 0) + by)),
    }));
  }

  async function onPay(e: React.FormEvent) {
    e.preventDefault();
    if (!store) return;
    setErr("");
    setBusy(true);
    setReceipt(null);
    try {
      const ensured = await ensureContinuitySession({
        ops: state,
        storeId: store.id,
        existing: session?.storeId === store.id ? session : null,
      });
      const recorded = await recordBoothSale({
        ops: ensured.ops,
        session: ensured.session,
        lines: menu.map((m) => ({ itemId: m.id, qty: qty[m.id] ?? 0 })),
        pickupName,
        paidVia,
        ...(payRef.trim() ? { externalRef: payRef } : {}),
      });
      setState(recorded.ops);
      await setSession(recorded.session);
      setQty({});
      setPayRef("");
      let leftBrowser = false;
      let persistNote =
        "This receipt is still only in this browser. Set the Pixel node URL and Continuity secret so another device can check it.";
      if (recorded.ticket.receipt && nodeCfg.nodeUrl && nodeCfg.secret) {
        try {
          await persistReceiptOnNode({
            nodeUrl: nodeCfg.nodeUrl,
            secret: nodeCfg.secret,
            receipt: recorded.ticket.receipt,
            session: recorded.session,
          });
          leftBrowser = true;
          persistNote = boothOrderHonesty(true);
        } catch (persistErr) {
          persistNote =
            persistErr instanceof Error
              ? persistErr.message
              : "Could not copy this receipt to the Pixel node";
        }
      }
      setReceipt({
        ticket: recorded.ticket,
        honesty: settlementHonesty(recorded.tipMark.attachment),
        canvas: formatCanvasId(recorded.tipMark.canvasId),
        leftBrowser,
        persistNote,
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not record the sale");
    } finally {
      setBusy(false);
    }
  }

  async function onCheck(e: React.FormEvent) {
    e.preventDefault();
    setCheck(null);
    try {
      const r = decodeReceiptProof(proofCode);
      if (nodeCfg.nodeUrl) {
        const held = await checkReceiptOnNode(nodeCfg.nodeUrl, proofCode);
        setCheck({
          ok: true,
          receipt: { ...r, amount: held.amount, currency: held.currency },
          tipIndex: held.tipIndex,
          source: "node",
        });
        return;
      }
      const tipIndex = session ? await findReceiptOnPixel(session.chain, r) : null;
      setCheck(
        tipIndex === null
          ? {
              ok: false,
              why: nodeCfg.nodeUrl
                ? "No record matches this receipt on that Pixel node."
                : "No record matches this receipt in this browser. Set the Pixel node URL to check a receipt that left the recording browser.",
            }
          : { ok: true, receipt: r, tipIndex, source: "browser" },
      );
    } catch (ex) {
      setCheck({ ok: false, why: ex instanceof Error ? ex.message : "Could not check" });
    }
  }

  const checkForm = (showNodeFields: boolean) => (
    <form onSubmit={(e) => void onCheck(e)} className="mt-12 space-y-3">
      <h2 className="font-pixel text-xs tracking-[0.28em] text-primary uppercase">
        Check a receipt
      </h2>
      {showNodeFields && <ReceiptNodeFields showSecret={false} onChange={setNodeCfg} />}
      <label className="block">
        <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
          Receipt code
        </span>
        <textarea
          className="continuity-input mt-1.5 h-24 font-mono text-xs"
          value={proofCode}
          onChange={(e) => setProofCode(e.target.value)}
          data-testid="check-receipt-code"
          required
        />
      </label>
      <button type="submit" className="continuity-btn-ghost w-full justify-center text-base">
        Check receipt
      </button>
      {check?.ok && (
        <div className="space-y-2" role="status" data-testid="check-result">
          <p className="text-base text-primary">
            Recorded and unchanged: {check.receipt.amount} {check.receipt.currency} by{" "}
            {paidViaLabel(check.receipt.paidVia)} at {check.receipt.storeDomain} ·{" "}
            {check.receipt.summary} · held at tip #{check.tipIndex}
            {check.source === "node" ? " on one Pixel node" : " in this browser"}.
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{receiptCheckHonesty()}</p>
        </div>
      )}
      {check && !check.ok && (
        <p className="text-base text-destructive" role="status" data-testid="check-result">
          {check.why}
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">{receiptCheckHonesty()}</p>
    </form>
  );

  if (!ready) {
    return (
      <main className="continuity-desk flex min-h-screen items-center justify-center text-muted-foreground">
        Opening booth…
      </main>
    );
  }

  if (!store) {
    return (
      <main className="continuity-desk min-h-screen text-foreground">
        <div className="continuity-glow" aria-hidden />
        <div className="relative mx-auto max-w-lg px-6 pt-16 pb-24">
          <h1 className="font-pixel text-3xl font-bold">Check a receipt</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            This browser has no Continuity store for {domain}. A receipt that was copied to one
            Pixel node can still be checked here. Recording a new sale still needs the shop’s booth
            in the browser that holds that store.
          </p>
          {checkForm(true)}
          <Link to="/shine" className="continuity-btn mt-8 inline-flex">
            Shine in
          </Link>
        </div>
      </main>
    );
  }

  const canPay = store.step === "live" && store.anchoredOnPixel;

  return (
    <main className="continuity-desk min-h-screen text-foreground">
      <div className="continuity-glow" aria-hidden />
      <div className="relative mx-auto max-w-lg px-6 pt-16 pb-24">
        <p className="font-pixel text-xs tracking-[0.28em] text-primary uppercase">
          Continuity · booth · beta
        </p>
        <h1 className="font-pixel mt-3 text-4xl font-bold tracking-tight">{store.name}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{store.domain}</p>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Pay {store.name} the way you always do. {recordRuleHonesty()}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Map + booth share one lab canvas after Go live. Live menu stays on the merchant site —
          Continuity ops, not DNS takeover.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          <a
            className="continuity-btn-ghost inline-flex text-sm"
            href={MCFLAMINGO_MENU_URL}
            target="_blank"
            rel="noreferrer"
          >
            Live menu
          </a>
          <a
            className="continuity-btn-ghost inline-flex text-sm"
            href={MCFLAMINGO_ORDER_URL}
            target="_blank"
            rel="noreferrer"
          >
            Order online
          </a>
          <a
            className="continuity-btn-ghost inline-flex text-sm"
            href={store.originUrl || MCFLAMINGO_ORIGIN_URL}
            target="_blank"
            rel="noreferrer"
          >
            Origin site
          </a>
        </div>

        <p className="mt-6 text-xs text-muted-foreground">
          Continuity {store.continuity?.state ?? store.step}
          {store.anchoredOnPixel ? ` · map tip #${store.pixelIndex}` : " · not anchored"}
          {tillIsActive(store)
            ? ` · till ACTIVE · accrued ${tillAccruedPix(store)} PIX`
            : " · till idle"}
        </p>

        <div className="mt-8">
          <ReceiptNodeFields showSecret onChange={setNodeCfg} />
        </div>

        {!canPay ? (
          <p className="mt-8 text-sm text-destructive">
            Store must be live and anchored on Pixel before it can record sales. Use /shine or the
            desk.
          </p>
        ) : (
          <form onSubmit={(e) => void onPay(e)} className="mt-10 space-y-5">
            <h2 className="font-pixel text-xs tracking-[0.28em] text-primary uppercase">
              1 · Choose
            </h2>
            {sections.map((sec) => (
              <div key={sec.title} className="space-y-3">
                {sec.title && (
                  <h3 className="pt-2 text-sm font-semibold text-foreground">{sec.title}</h3>
                )}
                <ul className="space-y-3">
                  {sec.items.map((m) => {
                    const n = qty[m.id] ?? 0;
                    return (
                      <li
                        key={m.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border/60 pb-3"
                      >
                        <div className="min-w-0">
                          <p className="text-base text-foreground">{m.name}</p>
                          <p className="text-sm text-muted-foreground">
                            ${m.priceUsd ?? m.pricePix}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            className="continuity-btn-ghost h-11 w-11 justify-center px-0 text-lg"
                            aria-label={`Remove one ${m.name}`}
                            disabled={n === 0 || busy}
                            onClick={() => bump(m.id, -1)}
                          >
                            −
                          </button>
                          <span
                            className="w-6 text-center text-base tabular-nums"
                            data-testid={`qty-${m.id}`}
                          >
                            {n}
                          </span>
                          <button
                            type="button"
                            className="continuity-btn-ghost h-11 w-11 justify-center px-0 text-lg"
                            aria-label={`Add one ${m.name}`}
                            disabled={busy}
                            onClick={() => bump(m.id, 1)}
                          >
                            +
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            <h2 className="font-pixel pt-2 text-xs tracking-[0.28em] text-primary uppercase">
              2 · Pickup
            </h2>
            <label className="block">
              <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                Name for pickup
              </span>
              <input
                className="continuity-input mt-1.5"
                value={pickupName}
                onChange={(e) => setPickupName(e.target.value)}
                maxLength={40}
                autoComplete="given-name"
                required
              />
            </label>

            <h2 className="font-pixel pt-2 text-xs tracking-[0.28em] text-primary uppercase">
              3 · Pay the shop, prove it here
            </h2>
            <p className="flex items-baseline justify-between text-base">
              <span className="text-muted-foreground">Total</span>
              <span className="font-pixel text-2xl text-foreground" data-testid="order-total">
                ${sale?.amount ?? "0.00"}
              </span>
            </p>
            <fieldset>
              <legend className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                Paid by
              </legend>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {PAY_METHODS.map((m) => (
                  <label key={m} className="flex min-h-11 items-center gap-2 text-base">
                    <input
                      type="radio"
                      name="paid-via"
                      checked={paidVia === m}
                      onChange={() => setPaidVia(m)}
                    />
                    {paidViaLabel(m)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                Payment reference (optional)
              </span>
              <input
                className="continuity-input mt-1.5"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                maxLength={80}
              />
            </label>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <button
              type="submit"
              className="continuity-btn w-full text-base"
              disabled={busy || !sale}
            >
              {busy ? "Recording…" : sale ? `Record $${sale.amount} sale on Pixel` : "Record sale"}
            </button>
            <p className="text-center text-xs text-muted-foreground">
              The total comes from the shop’s menu prices, in dollars. {boothOrderHonesty(false)}
            </p>
          </form>
        )}

        {receipt?.ticket.receipt && (
          <div className="mt-10 space-y-2" role="status">
            <p className="font-pixel text-xl text-primary">
              Recorded — order {receipt.ticket.orderRef}
            </p>
            <p className="text-base text-foreground">
              Pickup for {receipt.ticket.pickupName} ·{" "}
              <span data-testid="order-status">
                {orderStatusLabel(liveTicket?.status ?? receipt.ticket.status)}
              </span>
            </p>
            <p className="text-sm text-foreground">{receipt.ticket.receipt.summary}</p>
            <p className="text-base font-semibold text-foreground" data-testid="recorded-amount">
              {receipt.ticket.receipt.amount} {receipt.ticket.receipt.currency} by{" "}
              {paidViaLabel(receipt.ticket.receipt.paidVia)}
            </p>
            <p className="text-sm text-muted-foreground">
              One record, one PIX mark · held at tip #{receipt.ticket.tipIndex}. The shop sees this
              order on its desk.
            </p>
            <p className="text-sm text-muted-foreground">{externalReceiptHonesty()}</p>
            <p className="text-sm text-muted-foreground" data-testid="receipt-left-browser">
              {receipt.persistNote}
            </p>
            <p className="text-sm text-muted-foreground">{receipt.honesty}</p>
            <p className="font-mono text-xs break-all text-muted-foreground">
              canvas {receipt.canvas} · record {receipt.ticket.settlementTxid.slice(0, 20)}…
            </p>
            <label className="block pt-2">
              <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                Your receipt code — keep it to prove this sale
              </span>
              <textarea
                className="continuity-input mt-1.5 h-24 font-mono text-xs"
                readOnly
                data-testid="receipt-code"
                value={encodeReceiptProof(receipt.ticket.receipt)}
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
          </div>
        )}

        {checkForm(false)}

        <Link to="/continuity" className="continuity-btn-ghost mt-12 inline-flex">
          Continuity desk
        </Link>
      </div>
    </main>
  );
}
