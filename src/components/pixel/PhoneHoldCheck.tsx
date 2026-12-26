import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CROWNED_GENESIS_PREFIX } from "@/lib/pixel/crowned-genesis";
import {
  checkHeldCopy,
  fetchPublicTipCopy,
  phoneHoldThesis,
  type PhoneHoldCopy,
} from "@/lib/pixel/phone-hold";
import { loadPhoneHoldCopy, savePhoneHoldCopy } from "@/lib/pixel/phone-hold-idb";

type Step = "open" | "join" | "check" | "done";

export function PhoneHoldCheck({ rpc }: { rpc?: string }) {
  const thesis = phoneHoldThesis();
  const [step, setStep] = useState<Step>("open");
  const [copy, setCopy] = useState<PhoneHoldCopy | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState<boolean | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const held = await loadPhoneHoldCopy();
        if (!held) return;
        setCopy(held);
        setKept(true);
        if (held.check?.ok) setStep("done");
        else setStep("check");
      } catch {
        setKept(false);
      }
    })();
  }, []);

  async function persist(next: PhoneHoldCopy) {
    setCopy(next);
    try {
      await savePhoneHoldCopy(next);
      setKept(true);
    } catch {
      setKept(false);
    }
  }

  async function onOpen() {
    setError(null);
    setNote(`Read this genesis back: ${CROWNED_GENESIS_PREFIX}`);
    setStep(copy ? (copy.check?.ok ? "done" : "check") : "join");
  }

  async function onJoin() {
    setBusy(true);
    setError(null);
    setNote("Joining the one public tip…");
    try {
      const joined = await fetchPublicTipCopy({ rpc });
      await persist(joined);
      setNote(
        `Joined. Genesis ${joined.genesisHash.slice(0, 16)}. ${joined.pixels.length} pixels on this phone.`,
      );
      setStep("check");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setNote(null);
    } finally {
      setBusy(false);
    }
  }

  async function onCheck() {
    if (!copy) {
      setError("Join the public tip first.");
      return;
    }
    setBusy(true);
    setError(null);
    setNote("Checking every pixel on this phone…");
    try {
      const result = await checkHeldCopy(copy);
      const next = { ...copy, checkedAt: Date.now(), check: result };
      await persist(next);
      if (!result.ok) {
        setError(result.error ?? "This copy did not pass the check.");
        setNote(null);
        return;
      }
      setNote(`Checked. Genesis ${result.genesisPrefix}. ${result.pixelCount} pixels.`);
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setNote(null);
    } finally {
      setBusy(false);
    }
  }

  const prefix = copy?.genesisHash.slice(0, 16) ?? CROWNED_GENESIS_PREFIX;

  return (
    <section className="mt-8">
      <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">Phone</p>
      <h2 className="font-pixel mt-2 text-2xl font-bold">Hold and check</h2>
      <p className="mt-2 text-muted-foreground">
        Open this page and press the buttons. Join the one public tip. Check the history on this
        phone. Pay stays on the wallet.
      </p>

      <ol className="mt-4 flex flex-wrap gap-x-3 gap-y-1 font-pixel text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
        {(
          [
            ["open", "Open"],
            ["join", "Join"],
            ["check", "Check"],
            ["done", "Done"],
          ] as const
        ).map(([id, label]) => (
          <li key={id} className={step === id ? "text-primary" : undefined}>
            {label}
          </li>
        ))}
      </ol>

      <div className="mt-5 border-l-2 border-primary/70 bg-primary/5 px-4 py-3 font-mono text-sm leading-relaxed">
        Genesis on this copy:
        <br />
        <span className="text-foreground">{prefix}…</span>
      </div>

      {step === "open" ? (
        <>
          <p className="mt-4 text-sm leading-relaxed text-foreground/90">
            This phone can hold a checked copy. It is not a full node. {thesis.pays}
          </p>
          <button
            type="button"
            className="continuity-btn mt-5 inline-flex w-full"
            onClick={() => void onOpen()}
          >
            Open
          </button>
        </>
      ) : null}

      {step === "join" ? (
        <>
          <p className="mt-4 text-sm leading-relaxed text-foreground/90">
            Pull the one public picture onto this phone. This joins the crowned Earth. It does not
            start a new one.
          </p>
          <button
            type="button"
            className="continuity-btn mt-5 inline-flex w-full"
            disabled={busy}
            onClick={() => void onJoin()}
          >
            Join the public tip
          </button>
        </>
      ) : null}

      {step === "check" ? (
        <>
          <p className="mt-4 text-sm leading-relaxed text-foreground/90">
            Replay the picture yourself. You do not have to trust the person who invited you.
          </p>
          <button
            type="button"
            className="continuity-btn mt-5 inline-flex w-full"
            disabled={busy}
            onClick={() => void onCheck()}
          >
            Check the history
          </button>
        </>
      ) : null}

      {step === "done" && copy?.check ? (
        <div className="mt-5 space-y-4">
          <p className="text-sm leading-relaxed text-foreground/90">
            This phone holds a checked copy. Read genesis {CROWNED_GENESIS_PREFIX} back to a friend
            on a second channel. {copy.check.pixelCount} pixels · {copy.check.supply} PIX.
          </p>
          <div>
            <p className="font-pixel text-[11px] tracking-[0.16em] text-primary uppercase">
              What this phone checked
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-foreground/90">
              {copy.check.items.map((row) => (
                <li key={row.label}>
                  {row.label}
                  {row.detail ? ` — ${row.detail}` : ""}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-pixel text-[11px] tracking-[0.16em] text-primary uppercase">
              What still needs a laptop
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
              {thesis.laptopStill.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This phone is not a full node. It does not serve the tip, listen for peers, or produce
            pixels.
          </p>
          {kept === false ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              This browser would not keep the copy after you leave. The check still ran on the
              picture that was downloaded.
            </p>
          ) : null}
          <button
            type="button"
            className="continuity-btn-ghost mt-1 inline-flex w-full"
            disabled={busy}
            onClick={() => void onJoin()}
          >
            Join again for a newer tip
          </button>
        </div>
      ) : null}

      {note ? (
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground" role="status">
          {note}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm leading-relaxed text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <Link to="/wallet" className="continuity-btn-ghost mt-6 inline-flex">
        Open wallet to pay
      </Link>
    </section>
  );
}
