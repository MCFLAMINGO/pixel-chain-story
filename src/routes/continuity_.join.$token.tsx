import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useContinuityOps } from "@/hooks/use-continuity-ops";
import {
  MCFLAMINGO_DEMO_DOMAIN,
  MCFLAMINGO_MENU_URL,
  MCFLAMINGO_ORDER_URL,
  mcflamingoContinuityHonesty,
  merchantJoin,
  merchantOfferCopy,
  storeByInvite,
} from "@/lib/pixel/continuity-ops";
import {
  continuityDisciplineLine,
  continuityPitchPair,
  decodeInvitePack,
  importInvitePack,
} from "@/lib/pixel/continuity-invite-pack";

/**
 * Flat non-nested route (`continuity_.join.$token`) so this merchant page is NOT
 * wrapped by the Continuity admin desk (which has no <Outlet />).
 */
export const Route = createFileRoute("/continuity_/join/$token")({
  head: () => ({
    meta: [
      { title: "Turn on Continuity — PIXEL" },
      {
        name: "description",
        content:
          "Lab merchant join for a Continuity digest and till model; production mirrors are operator-deployed.",
      },
    ],
  }),
  component: MerchantJoin,
});

function MerchantJoin() {
  const { token } = Route.useParams();
  const { state, setState, ready } = useContinuityOps();
  const store = useMemo(() => storeByInvite(state, token), [state, token]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [packPaste, setPackPaste] = useState("");

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center text-muted-foreground">
        Opening invite…
      </main>
    );
  }

  if (!store) {
    return (
      <main className="continuity-desk flex min-h-screen flex-col items-center justify-center px-6">
        <div className="continuity-glow" aria-hidden />
        <h1 className="font-pixel relative text-3xl font-bold">Invite not on this phone</h1>
        <p className="relative mt-3 max-w-md text-center text-sm text-muted-foreground">
          {continuityPitchPair(
            "Paste the Continuity invite pack your operator sent (AirDrop / text / email), or open this link on a device that already has Continuity ops.",
          )}
        </p>
        <form
          className="relative mt-8 w-full max-w-md space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setErr("");
            try {
              const pack = decodeInvitePack(packPaste);
              if (pack.store.inviteToken !== token) {
                throw new Error("Pack token does not match this invite link");
              }
              setState(importInvitePack(state, pack));
            } catch (ex) {
              setErr(ex instanceof Error ? ex.message : "Could not import pack");
            }
          }}
        >
          <textarea
            className="continuity-input min-h-[6rem] font-mono text-xs"
            placeholder="Paste Continuity invite pack (JSON or base64)…"
            value={packPaste}
            onChange={(e) => setPackPaste(e.target.value)}
            required
          />
          {err && <p className="text-sm text-destructive">{err}</p>}
          <button type="submit" className="continuity-btn w-full">
            Import pack on this phone
          </button>
        </form>
        <p className="relative mt-6 max-w-md text-center text-xs text-muted-foreground">
          Node path: operator can also PUT ops to a Pixel node so{" "}
          <span className="font-mono">GET /continuity/invite/:token</span> works without a pack.
        </p>
        <Link to="/continuity" className="continuity-btn-ghost relative mt-6">
          Operator Continuity desk
        </Link>
      </main>
    );
  }

  function onTurnOn(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      setState(merchantJoin(state, token, { originUrl: store!.originUrl }));
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not join");
    } finally {
      setBusy(false);
    }
  }

  const joined =
    done ||
    store.step === "merchant_joined" ||
    store.step === "rungs_assigned" ||
    store.step === "live";

  const isMcFlamingo = store.domain === MCFLAMINGO_DEMO_DOMAIN;

  return (
    <main className="continuity-desk min-h-screen text-foreground">
      <div className="continuity-glow" aria-hidden />
      <div className="relative mx-auto max-w-lg px-6 pt-16 pb-24">
        <p className="font-pixel text-xs tracking-[0.28em] text-primary uppercase">
          Continuity · merchant
        </p>
        <h1 className="font-pixel mt-3 text-4xl font-bold tracking-tight">{store.name}</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          {merchantOfferCopy(store)}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{store.domain}</p>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {continuityDisciplineLine()}
        </p>

        {joined ? (
          <div className="mt-12">
            <p className="font-pixel text-xl text-primary">You’re covered.</p>
            <p className="mt-3 text-sm text-muted-foreground">
              Continuity is on for {store.name} in this browser lab. The till model can react when
              ops mark the origin dark; production mirrors and public failover still require
              operator deployment.
            </p>
            {isMcFlamingo && (
              <div className="mt-8 space-y-3">
                <p className="text-xs text-muted-foreground">{mcflamingoContinuityHonesty()}</p>
                <div className="flex flex-wrap gap-2">
                  <a
                    className="continuity-btn inline-flex"
                    href={MCFLAMINGO_MENU_URL}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open live menu
                  </a>
                  <a
                    className="continuity-btn-ghost inline-flex"
                    href={MCFLAMINGO_ORDER_URL}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Order online
                  </a>
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={onTurnOn} className="mt-12 space-y-6">
            {err && <p className="text-sm text-destructive">{err}</p>}
            <button type="submit" className="continuity-btn w-full text-base" disabled={busy}>
              Turn on Continuity
            </button>
            <p className="text-center text-xs text-muted-foreground">
              No DNS homework. No hosting jargon. One button.
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
