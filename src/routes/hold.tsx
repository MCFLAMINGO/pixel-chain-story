import { createFileRoute, Link } from "@tanstack/react-router";
import { CROWNED_GENESIS_PREFIX, CROWNED_NETWORK_ID } from "@/lib/pixel/crowned-genesis";

/**
 * Front door: phone wallet for hold and send; laptop buttons for a verified copy.
 * One crowned genesis. Laptop buttons. Phone wallet.
 */
export const Route = createFileRoute("/hold")({
  head: () => ({
    meta: [
      { title: "PIXEL — hold a verified copy" },
      {
        name: "description",
        content:
          "Phone wallet for hold and send. Laptop buttons to hold a verified copy of the one Pixel genesis. Never a new Earth.",
      },
    ],
  }),
  component: HoldPage,
});

function HoldPage() {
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
          Open it and press buttons, like a phone or a bike. One public genesis. Your folder stays
          yours.
        </p>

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

        <section className="shine-fade mt-10" style={{ animationDelay: "240ms" }}>
          <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">Phone</p>
          <h2 className="font-pixel mt-2 text-2xl font-bold">Hold and send</h2>
          <p className="mt-2 text-muted-foreground">
            The wallet is the people path. Add it to the Home Screen. Hold PIX, send, bridge.
          </p>
          <Link to="/wallet" className="continuity-btn mt-5 inline-flex">
            Open wallet
          </Link>
        </section>

        <section className="shine-fade mt-12" style={{ animationDelay: "300ms" }}>
          <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">Laptop</p>
          <h2 className="font-pixel mt-2 text-2xl font-bold">Hold a verified copy</h2>
          <p className="mt-2 text-muted-foreground">
            Today a holder gets a copy they can check themselves. The history is harder to lose
            because more than one person holds it. Joining does not pay PIX, a wage, or a stake
            reward. Producing pixels is a later invitation.
          </p>
          <a className="continuity-btn mt-5 inline-flex" href="/hold-setup.zip" download>
            Download Hold Pixel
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
