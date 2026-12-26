import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
  boothHonesty,
  boothMenuFor,
  ensureContinuitySession,
  findStoreByDomain,
  placeBoothOrderOnPixel,
} from "@/lib/pixel/continuity-settlement";
import {
  boothOrderHonesty,
  boothRateHonesty,
  MAX_QTY_PER_LINE,
  orderStatusLabel,
  type BoothOrderTicket,
} from "@/lib/pixel/booth-order";
import { formatCanvasId, settlementHonesty } from "@/lib/pixel";

/**
 * Flat route so booth UI is not wrapped by Continuity admin desk.
 * Path: /continuity/booth/$domain
 */
export const Route = createFileRoute("/continuity_/booth/$domain")({
  head: () => ({
    meta: [
      { title: "Order and pay — Pixel booth" },
      {
        name: "description",
        content:
          "Lab booth: choose from the menu, pay the total in PIX, get a pickup receipt. Not DNS takeover.",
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
  const [receipt, setReceipt] = useState<{
    ticket: BoothOrderTicket;
    settlementTxid: string;
    tillTxid?: string;
    tipIndex: number;
    feePix: number;
    merchantBalance: number;
    tillBalance: number;
    originDark: boolean;
    honesty: string;
    canvas: string;
  } | null>(null);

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
  const totalPix = menu.reduce((n, m) => n + m.pricePix * (qty[m.id] ?? 0), 0);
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
      let nextOps = ensured.ops;
      let nextSession = ensured.session;

      const settled = await placeBoothOrderOnPixel({
        ops: nextOps,
        session: nextSession,
        lines: menu.map((m) => ({ itemId: m.id, qty: qty[m.id] ?? 0 })),
        pickupName,
      });
      nextOps = settled.ops;
      nextSession = settled.session;

      setState(nextOps);
      await setSession(nextSession);
      setQty({});
      setReceipt({
        ticket: settled.ticket,
        settlementTxid: settled.settlementTxid,
        tillTxid: settled.tillTxid,
        tipIndex: settled.tipIndex,
        feePix: settled.feePix,
        merchantBalance: settled.merchantBalance,
        tillBalance: settled.tillBalance,
        originDark: settled.originDark,
        honesty: settlementHonesty(settled.tipMark.attachment),
        canvas: formatCanvasId(settled.tipMark.canvasId),
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Payment failed");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <main className="continuity-desk flex min-h-screen items-center justify-center text-muted-foreground">
        Opening booth…
      </main>
    );
  }

  if (!store) {
    return (
      <main className="continuity-desk flex min-h-screen flex-col items-center justify-center px-6">
        <div className="continuity-glow" aria-hidden />
        <h1 className="font-pixel relative text-3xl font-bold">No Continuity store</h1>
        <p className="relative mt-3 max-w-md text-center text-sm text-muted-foreground">
          Shine in {domain} first (same browser). Lab ops live in localStorage.
        </p>
        <Link to="/shine" className="continuity-btn relative mt-8">
          Shine in
        </Link>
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
          {boothHonesty(store.tipMarkAttachment ?? "lab_local")}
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

        {!canPay ? (
          <p className="mt-8 text-sm text-destructive">
            Store must be live and anchored on Pixel before Pay with Pixel. Use /shine or the desk.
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
                            {m.priceUsd ? `$${m.priceUsd} · ` : ""}
                            {m.pricePix} PIX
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
              3 · Pay
            </h2>
            <p className="flex items-baseline justify-between text-base">
              <span className="text-muted-foreground">Total</span>
              <span className="font-pixel text-2xl text-foreground" data-testid="order-total">
                {totalPix} PIX
              </span>
            </p>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <button
              type="submit"
              className="continuity-btn w-full text-base"
              disabled={busy || totalPix <= 0}
            >
              {busy
                ? "Paying…"
                : totalPix > 0
                  ? `Pay ${totalPix} PIX with Pixel`
                  : "Pay with Pixel"}
            </button>
            <p className="text-center text-xs text-muted-foreground">
              The total comes from the menu prices. {boothRateHonesty()} {boothOrderHonesty()} If
              the shop’s own site is dark, a till fee moves to the till address.
            </p>
            <p className="text-center text-xs text-muted-foreground">
              Paying by card or cash instead? Pay the shop as usual — it records that receipt and
              Pixel holds its fingerprint.
            </p>
          </form>
        )}

        {receipt && (
          <div className="mt-10 space-y-2" role="status">
            <p className="font-pixel text-xl text-primary">
              Paid — order {receipt.ticket.orderRef}
            </p>
            <p className="text-base text-foreground">
              Pickup for {receipt.ticket.pickupName} ·{" "}
              <span data-testid="order-status">
                {orderStatusLabel(liveTicket?.status ?? receipt.ticket.status)}
              </span>
            </p>
            <ul className="text-sm text-foreground">
              {receipt.ticket.items.map((i) => (
                <li key={i.itemId} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {i.qty} × {i.name}
                  </span>
                  <span className="shrink-0 tabular-nums">{i.linePix} PIX</span>
                </li>
              ))}
              <li className="mt-1 flex justify-between gap-3 border-t border-border/60 pt-1 font-semibold">
                <span>Paid</span>
                <span className="tabular-nums">{receipt.ticket.totalPix} PIX</span>
              </li>
            </ul>
            <p className="text-sm text-muted-foreground">
              The shop sees this order on its desk. Settled on lab Continuity canvas.
            </p>
            <p className="text-sm text-muted-foreground">{receipt.honesty}</p>
            <p className="font-mono text-xs break-all text-muted-foreground">
              canvas {receipt.canvas} · tip #{receipt.tipIndex} · sale{" "}
              {receipt.settlementTxid.slice(0, 20)}…
            </p>
            {receipt.tillTxid ? (
              <p className="text-sm text-muted-foreground">
                Till fee {receipt.feePix} PIX on-chain · {receipt.tillTxid.slice(0, 20)}…
                {receipt.originDark ? " (origin dark)" : ""}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No till fee (till idle — mark origin dark on the desk to activate).
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Merchant bal {receipt.merchantBalance} · Till bal {receipt.tillBalance}
            </p>
          </div>
        )}

        <Link to="/continuity" className="continuity-btn-ghost mt-12 inline-flex">
          Continuity desk
        </Link>
      </div>
    </main>
  );
}
