import { createFileRoute, Link } from "@tanstack/react-router";
import { PhoneHoldCheck } from "@/components/pixel/PhoneHoldCheck";
import { CROWNED_GENESIS_PREFIX, CROWNED_NETWORK_ID } from "@/lib/pixel/crowned-genesis";

/**
 * Front door: phone buttons to join and check a verified copy; wallet stays the
 * pay path; laptop pack still holds a node folder. One crowned genesis.
 */
export const Route = createFileRoute("/hold")({
  validateSearch: (s: Record<string, unknown>): { rpc?: string } => ({
    rpc: typeof s.rpc === "string" ? s.rpc : undefined,
  }),
  head: () => ({
    meta: [
      { title: "PIXEL — hold a verified copy" },
      {
        name: "description",
        content:
          "On a phone, press Open, Join, Check — nothing to download. The laptop pack is for a computer. Wallet for pay. Never a new Earth.",
      },
    ],
  }),
  component: HoldPage,
});

function HoldPage() {
  const { rpc } = Route.useSearch();
  return (
    <main className="continuity-desk shine-in-page min-h-screen text-foreground">
      <div className="continuity-glow" aria-hidden />
      <div className="relative mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-16">
        <p
          className="font-pixel shine-fade text-xs tracking-[0.32em] text-primary uppercase"
          style={{ animationDelay: "0ms" }}
        >
          Pixel · one Earth
        </p>
        <p className="shine-fade mt-3" style={{ animationDelay: "40ms" }}>
          <Link
            to="/doors"
            className="font-pixel text-[11px] tracking-[0.24em] text-muted-foreground uppercase underline-offset-4 hover:text-primary hover:underline"
          >
            All doors
          </Link>
        </p>

        <h1
          className="font-pixel shine-fade mt-5 text-5xl font-bold tracking-tight md:text-6xl"
          style={{ animationDelay: "80ms" }}
        >
          Hold Pixel
        </h1>
        <p
          className="shine-fade mt-4 text-lg text-muted-foreground"
          style={{ animationDelay: "140ms" }}
        >
          Open it and press buttons, like a phone or a bike. One public genesis. Your copy stays
          yours.
        </p>

        <div
          className="shine-fade mt-6 border border-primary/50 bg-primary/10 px-4 py-3"
          style={{ animationDelay: "180ms" }}
        >
          <p className="font-pixel text-[11px] tracking-[0.22em] text-primary uppercase">
            On a phone
          </p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">
            Stay on this page. Press <span className="font-semibold text-foreground">Open</span>,{" "}
            <span className="font-semibold text-foreground">Join</span>,{" "}
            <span className="font-semibold text-foreground">Check</span> below. Nothing to download.
            If you see a ZIP file or “Open in Recipe Keeper,” close that file and open
            pixelledger.org/hold in Safari instead.
          </p>
        </div>

        <div
          className="shine-fade mt-8 border-l-2 border-primary/70 bg-primary/5 px-4 py-3 font-mono text-sm leading-relaxed"
          style={{ animationDelay: "200ms" }}
        >
          Confirm out loud:
          <br />
          network <span className="text-foreground">{CROWNED_NETWORK_ID}</span>
          {" · "}
          genesis <span className="text-foreground">{CROWNED_GENESIS_PREFIX}…</span>
        </div>

        <div className="shine-fade" style={{ animationDelay: "240ms" }}>
          <PhoneHoldCheck rpc={rpc} />
        </div>

        <section className="shine-fade mt-10" style={{ animationDelay: "280ms" }}>
          <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">Phone app</p>
          <h2 className="font-pixel mt-2 text-2xl font-bold">Open, Join, Hold, Check</h2>
          <p className="mt-2 text-muted-foreground">
            Use the buttons on this page in your phone’s browser. No ZIP file or other app is
            needed. Lab only. Joining pays no PIX.
          </p>
        </section>

        <section
          className="shine-fade mt-12 hidden border border-border/60 bg-muted/40 p-5 md:block"
          style={{ animationDelay: "300ms" }}
        >
          <p className="font-pixel text-xs tracking-[0.22em] text-muted-foreground uppercase">
            Laptop or desktop — not a phone
          </p>
          <h2 className="font-pixel mt-2 text-2xl font-bold">Hold a verified copy</h2>
          <p className="mt-2 text-muted-foreground">
            Today a holder gets a copy they can check themselves. The history is harder to lose
            because more than one person holds it. Joining does not pay PIX, a wage, or a stake
            reward. Producing pixels is a later invitation.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-foreground/90">
            This pack holds computer files. A phone cannot run it — on a phone, use the buttons
            above instead.
          </p>
          <a className="continuity-btn-ghost mt-5 inline-flex" href="/hold-setup.zip" download>
            Download computer pack
          </a>
          <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground/90">
            <li>Download Hold Pixel. Open the pack.</li>
            <li>
              Press the starter for your computer. The buttons open. You do not install anything
              first.
            </li>
            <li>Press Open, Join the public tip, Check every pixel, Seal the key, Done.</li>
            <li>Read genesis {CROWNED_GENESIS_PREFIX} back to a friend on a second channel.</li>
          </ol>
        </section>

        <p
          className="shine-fade mt-10 text-sm leading-relaxed text-muted-foreground"
          style={{ animationDelay: "360ms" }}
        >
          Commands stay underneath the buttons. This door does not offer a new Earth. Mirror pack
          for a public helper: <Link to="/mirror">/mirror</Link>.
        </p>
      </div>
    </main>
  );
}
