import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useContinuityOps } from "@/hooks/use-continuity-ops";
import {
  fetchMcFlamingoHomepageHtml,
  MCFLAMINGO_DEMO_DOMAIN,
  MCFLAMINGO_MENU_URL,
  MCFLAMINGO_ORIGIN_URL,
  markStoreOriginDark,
  seedMcFlamingoDemo,
} from "@/lib/pixel/continuity-ops";
import { SHOP_DOOR } from "@/lib/people-doors";

export const Route = createFileRoute("/shop")({
  head: () => ({
    meta: [
      { title: "PIXEL — keep your page" },
      {
        name: "description",
        content:
          "Lab: your shop keeps its own page. If that page goes dark, a customer can still pay and get a receipt.",
      },
    ],
  }),
  component: ShopDoorPage,
});

function liveStore(state: ReturnType<typeof useContinuityOps>["state"]) {
  return state.stores.find((s) => s.step === "live" && s.anchoredOnPixel) ?? null;
}

function ShopDoorPage() {
  const { state, setState, ready } = useContinuityOps();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const store = liveStore(state);

  async function onOpenBooth() {
    setErr("");
    setBusy(true);
    try {
      let next = state;
      let current = liveStore(next);
      if (!current) {
        const { html, originUrl } = await fetchMcFlamingoHomepageHtml();
        next = await seedMcFlamingoDemo(next, html, {
          originUrl,
          mirrorUrls: [MCFLAMINGO_ORIGIN_URL, MCFLAMINGO_MENU_URL],
        });
        current = liveStore(next);
      }
      if (!current) throw new Error("Could not open the shop booth");
      if (current.continuity?.state !== "origin_dark") {
        next = markStoreOriginDark(next, current.id);
        current = liveStore(next) ?? current;
      }
      setState(next);
      await navigate({
        to: "/continuity/booth/$domain",
        params: { domain: current.domain },
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not open the booth");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <main className="continuity-desk flex min-h-screen items-center justify-center text-muted-foreground">
        Opening…
      </main>
    );
  }

  return (
    <main className="continuity-desk shine-in-page min-h-screen text-foreground">
      <div className="continuity-glow" aria-hidden />
      <div className="relative mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-16">
        <p className="font-pixel text-xs tracking-[0.32em] text-primary uppercase">Pixel · shop</p>
        <p className="mt-3">
          <Link
            to="/doors"
            className="font-pixel text-[11px] tracking-[0.24em] text-muted-foreground uppercase underline-offset-4 hover:text-primary hover:underline"
          >
            All doors
          </Link>
        </p>
        <h1 className="font-pixel mt-5 text-5xl font-bold tracking-tight md:text-6xl">
          {SHOP_DOOR.title}
        </h1>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
          {SHOP_DOOR.line}
        </p>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
          {SHOP_DOOR.honesty} This lab can mark the page dark on this browser so you can see a
          customer pay. That is not public failover.
        </p>
        {store ? (
          <p className="mt-4 text-sm text-muted-foreground">
            This browser already has <span className="text-foreground">{store.name}</span> shone in.
            The booth is the pay path.
          </p>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            First press opens the McFlamingo example shop. The live page stays at{" "}
            <a className="underline" href={MCFLAMINGO_ORIGIN_URL} target="_blank" rel="noreferrer">
              www.mcflamingo.com
            </a>
            .
          </p>
        )}
        {err ? <p className="mt-4 text-sm text-destructive">{err}</p> : null}
        <button
          type="button"
          className="continuity-btn mt-8 w-full text-base"
          disabled={busy}
          onClick={() => void onOpenBooth()}
        >
          {busy ? "Opening…" : SHOP_DOOR.cta}
        </button>
        <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
          Customer booth: Pay with Pixel, then a receipt. Lab record stays in this browser. People
          never run pixel init.
        </p>
        {store ? (
          <Link
            to="/continuity/booth/$domain"
            params={{ domain: store.domain }}
            className="continuity-btn-ghost mt-4 inline-flex w-full"
          >
            Booth for {store.domain === MCFLAMINGO_DEMO_DOMAIN ? "McFlamingo" : store.name}
          </Link>
        ) : null}
      </div>
    </main>
  );
}
