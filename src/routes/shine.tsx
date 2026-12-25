import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useContinuityOps } from "@/hooks/use-continuity-ops";
import {
  digestArtifactFile,
  fetchMcFlamingoHomepageHtml,
  fileShineDomain,
  MCFLAMINGO_MENU_URL,
  MCFLAMINGO_ORIGIN_URL,
  seedMcFlamingoDemo,
  selfServeShineIn,
  shineInPlainThesis,
} from "@/lib/pixel/continuity-ops";
import { SHINE_DOOR } from "@/lib/people-doors";

export const Route = createFileRoute("/shine")({
  head: () => ({
    meta: [
      { title: "PIXEL — shine in" },
      {
        name: "description",
        content:
          "Lab: keep the site or file you already have. Shine it in. See the fingerprint. No rewrite.",
      },
    ],
  }),
  component: ShineInPage,
});

function ShineInPage() {
  const { state, setState, ready } = useContinuityOps();
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [doneId, setDoneId] = useState<string | null>(null);

  const doneStore = doneId ? state.stores.find((s) => s.id === doneId) : null;

  async function onShine(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (!file && !website.trim()) throw new Error("Add a website or pick a file");
      if (file) {
        const label = name.trim() || file.name;
        const domain = fileShineDomain(file.name);
        const next = await selfServeShineIn(state, {
          name: label,
          domain,
          originUrl: `https://${domain}`,
          artifactDigest: await digestArtifactFile(file),
        });
        setState(next);
        setDoneId(next.stores[0]?.id ?? null);
        return;
      }
      const domain = website
        .trim()
        .replace(/^https?:\/\//, "")
        .replace(/\/$/, "");
      const origin = website.trim().startsWith("http") ? website.trim() : `https://${domain}`;
      const next = await selfServeShineIn(state, {
        name: name.trim() || domain,
        domain,
        originUrl: origin,
        mirrorUrls: [origin, origin],
      });
      setState(next);
      setDoneId(next.stores[0]?.id ?? null);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not shine in");
    } finally {
      setBusy(false);
    }
  }

  async function onMcFlamingo() {
    setErr("");
    setBusy(true);
    try {
      const { html, originUrl } = await fetchMcFlamingoHomepageHtml();
      const next = await seedMcFlamingoDemo(state, html, {
        originUrl,
        mirrorUrls: [MCFLAMINGO_ORIGIN_URL, MCFLAMINGO_MENU_URL],
      });
      setState(next);
      setDoneId(next.stores[0]?.id ?? null);
      setName("McFlamingo");
      setWebsite("www.mcflamingo.com");
      setFile(null);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Demo failed");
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
        <p className="font-pixel text-xs tracking-[0.32em] text-primary uppercase">
          Pixel · shine in
        </p>
        <p className="mt-3">
          <Link
            to="/doors"
            className="font-pixel text-[11px] tracking-[0.24em] text-muted-foreground uppercase underline-offset-4 hover:text-primary hover:underline"
          >
            All doors
          </Link>
        </p>
        <h1 className="font-pixel mt-5 text-5xl font-bold tracking-tight md:text-6xl">
          {SHINE_DOOR.title}
        </h1>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
          {shineInPlainThesis()}
        </p>

        {doneStore ? (
          <div className="mt-12" role="status">
            <p className="font-pixel text-2xl text-primary">Shone in.</p>
            <p className="mt-3 text-base text-muted-foreground">
              <span className="text-foreground">{doneStore.name}</span> stays where it already is.
              This lab recorded a fingerprint. No rewrite.
            </p>
            <p className="mt-6 font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
              Fingerprint
            </p>
            <p className="mt-2 break-all font-mono text-sm text-foreground">
              {doneStore.digest ?? "missing"}
            </p>
            <p className="mt-3 text-sm text-muted-foreground">{SHINE_DOOR.honesty}</p>
            {doneStore.step === "live" ? (
              <Link
                to="/continuity/booth/$domain"
                params={{ domain: doneStore.domain }}
                className="continuity-btn-ghost mt-8 inline-flex"
              >
                Open the booth
              </Link>
            ) : null}
            <button
              type="button"
              className="continuity-btn-ghost mt-4"
              onClick={() => {
                setDoneId(null);
                setName("");
                setWebsite("");
                setFile(null);
                setErr("");
              }}
            >
              Shine in another
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void onShine(e)} className="mt-12 space-y-5">
            <label className="block">
              <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                Name
              </span>
              <input
                className="continuity-input mt-1.5"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My shop"
                autoComplete="organization"
              />
            </label>
            <label className="block">
              <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                Website
              </span>
              <input
                className="continuity-input mt-1.5"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="www.example.com"
                autoComplete="url"
              />
            </label>
            <label className="block">
              <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                Or a file
              </span>
              <input
                className="continuity-input mt-1.5"
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <p className="text-sm text-muted-foreground">
              Finish the site or file however you already do. Then press Shine in. A file is
              fingerprinted from its bytes. A website keeps its own page. {SHINE_DOOR.honesty}
            </p>
            {err ? <p className="text-sm text-destructive">{err}</p> : null}
            <button type="submit" className="continuity-btn w-full text-base" disabled={busy}>
              {busy ? "Shining…" : SHINE_DOOR.cta}
            </button>
            <button
              type="button"
              className="continuity-btn-ghost w-full"
              disabled={busy}
              onClick={() => void onMcFlamingo()}
            >
              Try the McFlamingo site
            </button>
          </form>
        )}

        <p className="mt-16 text-xs leading-relaxed text-muted-foreground">
          This browser keeps the lab record. Pixel does not rewrite your site, host it, or take over
          DNS.
        </p>
      </div>
    </main>
  );
}
