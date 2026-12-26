import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  agentDoorThesis,
  agentMayDo,
  agentMayNotDo,
  agentPerformAuthorizedAct,
  attestDigestsFromPlain,
  authorizeOneAct,
  checkAgentReceipt,
  packForAgent,
  plainGrantLine,
  plainReceiptLine,
  type AgentAct,
  type AgentGrant,
  type AgentReceipt,
} from "@/lib/pixel/agent-door";
import { generatePixelKeypair } from "@/lib/pixel/scheme";
import {
  balanceOf,
  createGenesis,
  proposeTransfer,
  sequenceBlock,
  type PixelChainState,
} from "@/lib/pixel/chain";
import type { LightKeypair } from "@/lib/pixel/crypto";
import {
  fetchTipBalance,
  loadPeopleWalletBlobAsync,
  persistPeopleWalletLeaf,
  unlockStoredPeopleWallet,
  type PayFace,
} from "@/lib/pixel/people-wallet";
import { pullTipState, submitTxViaRpc, waitForTxOnTip } from "@/lib/pixel/tip-mark";
import { defaultPixelRpc } from "@/lib/pixel-rpc";

/**
 * Plain agent door — person authorizes one act; agent never gets the seed.
 * Lab surface. Not a production L1. Agents do not run the chain.
 */
export const Route = createFileRoute("/agent")({
  head: () => ({
    meta: [
      { title: "PIXEL — agent door" },
      {
        name: "description",
        content:
          "Authorize one act for an agent. Keep your wallet. Check the receipt. Lab door — not a production L1.",
      },
    ],
  }),
  component: AgentDoorPage,
});

type ActKind = "pay" | "attest";

function AgentDoorPage() {
  const rpc = defaultPixelRpc();
  const [payFace, setPayFace] = useState<PayFace | null>(null);
  const [labPerson, setLabPerson] = useState<LightKeypair | null>(null);
  const [labChain, setLabChain] = useState<PixelChainState | null>(null);
  const [labSequencer, setLabSequencer] = useState<LightKeypair | null>(null);
  const [labReceiver, setLabReceiver] = useState<string>("");
  const [kind, setKind] = useState<ActKind>("attest");
  const [pin, setPin] = useState("");
  const [toAddress, setToAddress] = useState("");
  const [amount, setAmount] = useState("1");
  const [agentName, setAgentName] = useState("my-agent");
  const [mirror, setMirror] = useState("https://example.com/agent");
  const [schemaText, setSchemaText] = useState("tools: check-receipt");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [grant, setGrant] = useState<AgentGrant | null>(null);
  const [receipt, setReceipt] = useState<AgentReceipt | null>(null);
  const [checkNote, setCheckNote] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [spent] = useState(() => new Set<string>());
  const [unlockedKey, setUnlockedKey] = useState<LightKeypair | null>(null);
  const [showPack, setShowPack] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [copyNote, setCopyNote] = useState("");
  const [pasteGrant, setPasteGrant] = useState("");
  const [pasteReceipt, setPasteReceipt] = useState("");
  const [pasteNote, setPasteNote] = useState("");

  useEffect(() => {
    void loadPeopleWalletBlobAsync().then((blob) => {
      if (blob && blob.v === 2) {
        setPayFace({ address: blob.address, publicKey: blob.publicKey, localId: blob.localId });
      }
    });
  }, []);

  useEffect(() => {
    if (!payFace || !rpc) return;
    void fetchTipBalance(rpc, payFace.address).then((b) => {
      if (b) setBalance(b.amount);
    });
  }, [payFace, rpc]);

  const usingLab = Boolean(labPerson);
  const personAddress = labPerson?.address ?? payFace?.address ?? "";

  async function startLabTry() {
    setErr("");
    setBusy(true);
    try {
      const sequencer = await generatePixelKeypair();
      const person = await generatePixelKeypair();
      const receiver = await generatePixelKeypair();
      let chain = await createGenesis(sequencer);
      const funded = await proposeTransfer(
        chain,
        sequencer,
        [{ address: person.address, amount: 10 }],
        { description: "Lab PIX for the agent door", reference: "AGENT-DOOR-LAB" },
      );
      chain = await sequenceBlock(funded.state, sequencer);
      setLabSequencer(sequencer);
      setLabPerson(person);
      setLabChain(chain);
      setLabReceiver(receiver.address);
      setToAddress(receiver.address);
      setUnlockedKey(person);
      setBalance(balanceOf(chain, person.address));
      setGrant(null);
      setReceipt(null);
      setCheckNote("");
      setShowPack(false);
      setShowReceipt(false);
      setCopyNote("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not start the lab try");
    } finally {
      setBusy(false);
    }
  }

  async function unlockWallet() {
    setErr("");
    setBusy(true);
    try {
      const opened = await unlockStoredPeopleWallet(pin);
      if (!opened)
        throw new Error("No wallet on this device. Open the wallet first, or try lab PIX.");
      setUnlockedKey(opened.unlocked.keypair);
      setPayFace(opened.payFace);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not unlock");
    } finally {
      setBusy(false);
    }
  }

  async function onAuthorize(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setCheckNote("");
    setReceipt(null);
    setBusy(true);
    try {
      const keypair = unlockedKey;
      if (!keypair)
        throw new Error("Unlock your wallet, or try with lab PIX, before you authorize.");

      let act: AgentAct;
      let signedTx;
      if (kind === "pay") {
        const to = toAddress.trim().toLowerCase();
        const pix = Number(amount);
        act = { kind: "pay", toAddress: to, amount: pix };
        if (usingLab && labChain && labSequencer) {
          const spoken = await proposeTransfer(labChain, keypair, [{ address: to, amount: pix }], {
            description: "Agent door — one authorized pay",
            reference: "AGENT-DOOR",
          });
          setLabChain(spoken.state);
          signedTx = spoken.tx;
        } else if (rpc) {
          const { state } = await pullTipState(rpc);
          const spoken = await proposeTransfer(state, keypair, [{ address: to, amount: pix }], {
            description: "Agent door — one authorized pay",
            reference: "AGENT-DOOR",
          });
          signedTx = spoken.tx;
          persistPeopleWalletLeaf(keypair.nextLeaf);
        } else {
          throw new Error("Pay needs lab PIX or a reachable tip. Shine-in does not need PIX.");
        }
      } else {
        const { digest, mcpSchemaDigest } = await attestDigestsFromPlain({
          name: agentName,
          schemaText,
        });
        act = {
          kind: "attest",
          name: agentName.trim(),
          digest,
          mirrors: [mirror.trim()],
          mcpSchemaDigest,
        };
      }

      const nextGrant = await authorizeOneAct({ keypair, act, signedTx });
      if (!usingLab) persistPeopleWalletLeaf(keypair.nextLeaf);
      setGrant(packForAgent(nextGrant));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not authorize");
    } finally {
      setBusy(false);
    }
  }

  async function onAgentPerform() {
    if (!grant) return;
    setErr("");
    setBusy(true);
    try {
      const next = await agentPerformAuthorizedAct({
        grant,
        spent,
        paySettle: async () => {
          if (grant.act.kind !== "pay" || !grant.signedTx) {
            throw new Error("Pay grant is missing the signed transfer");
          }
          if (usingLab && labChain && labSequencer) {
            const settled = await sequenceBlock(labChain, labSequencer);
            setLabChain(settled);
            if (labPerson) setBalance(balanceOf(settled, labPerson.address));
            const tip = settled.pixels[settled.pixels.length - 1];
            return {
              txid: grant.signedTx.txid,
              attachment: "lab_local" as const,
              tipIndex: tip?.index,
            };
          }
          if (!rpc) throw new Error("No tip to submit the signed transfer");
          await submitTxViaRpc(rpc, grant.signedTx);
          const mark = await waitForTxOnTip(rpc, grant.signedTx.txid);
          return { txid: mark.txid, attachment: "shared_tip" as const, tipIndex: mark.tipIndex };
        },
      });
      setReceipt(next);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "The agent could not perform that act");
    } finally {
      setBusy(false);
    }
  }

  async function onCheck() {
    if (!receipt || !grant) return;
    const result = await checkAgentReceipt(receipt, grant);
    setCheckNote(result.ok ? "Receipt checks. The authorized act matches." : result.reason);
  }

  function startAnotherAct() {
    setGrant(null);
    setReceipt(null);
    setCheckNote("");
    setShowPack(false);
    setShowReceipt(false);
    setCopyNote("");
    setErr("");
  }

  function parsePastedJson(text: string, label: string): unknown {
    const trimmed = text.trim();
    if (!trimmed) throw new Error(`Paste the ${label} first.`);
    try {
      const value = JSON.parse(trimmed) as unknown;
      if (!value || typeof value !== "object") throw new Error(`The ${label} is not a pack.`);
      return value;
    } catch (e) {
      if (e instanceof Error && /Paste the|not a pack/.test(e.message)) throw e;
      throw new Error(`The ${label} is not readable. Paste the whole pack, including the braces.`);
    }
  }

  async function copyText(text: string, ok: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyNote(ok);
    } catch {
      setCopyNote("Could not copy. Show the pack and copy it yourself.");
    }
  }

  async function onPasteCheck() {
    setPasteNote("");
    try {
      const g = parsePastedJson(pasteGrant, "agent pack") as AgentGrant;
      const r = parsePastedJson(pasteReceipt, "receipt") as AgentReceipt;
      const result = await checkAgentReceipt(r, g);
      setPasteNote(result.ok ? "Pasted receipt checks." : result.reason);
    } catch (e) {
      setPasteNote(e instanceof Error ? e.message : "Could not read the pasted pack");
    }
  }

  return (
    <main className="continuity-desk shine-in-page min-h-screen text-foreground">
      <div className="continuity-glow" aria-hidden />
      <div className="relative mx-auto flex min-h-screen max-w-xl flex-col px-6 py-16">
        <p className="font-pixel text-xs tracking-[0.32em] text-primary uppercase">Pixel · agent</p>
        <p className="mt-3">
          <Link
            to="/doors"
            className="font-pixel text-[11px] tracking-[0.24em] text-muted-foreground uppercase underline-offset-4 hover:text-primary hover:underline"
          >
            All doors
          </Link>
        </p>
        <h1 className="font-pixel mt-5 text-5xl font-bold tracking-tight md:text-6xl">
          Let an agent do one act
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">
          You keep the wallet. You authorize one pay or one shine-in. The agent does not get your
          seed. A receipt can be checked.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Lab door. Agents do not run the chain. This is not a production L1. SMS never spends.
          Helpers never spend. No <code>pixel init</code>.
        </p>

        <section className="mt-10">
          <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">Person</p>
          <h2 className="font-pixel mt-2 text-2xl font-bold">Authorize one act</h2>
          {usingLab ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Lab PIX on this page — look-dev, not the public tip. Address{" "}
              {personAddress.slice(0, 16)}…{balance != null ? ` · ${balance} PIX` : ""}. Seed stays
              on this page, never shown.
            </p>
          ) : payFace ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Wallet {payFace.address.slice(0, 16)}…
              {balance != null ? ` · ${balance} PIX on the tip` : ""}. Unlock with your PIN. The
              seed is never shown.
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Open your wallet first, or try this door with lab PIX. You do not run a node.
            </p>
          )}

          {!usingLab && payFace && !unlockedKey ? (
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                  Wallet PIN
                </span>
                <input
                  className="continuity-input mt-1.5"
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  autoComplete="off"
                />
              </label>
              <button
                type="button"
                className="continuity-btn"
                disabled={busy}
                onClick={() => void unlockWallet()}
              >
                Unlock wallet
              </button>
            </div>
          ) : null}

          {!usingLab && !payFace ? (
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to="/wallet" className="continuity-btn inline-flex">
                Open wallet
              </Link>
            </div>
          ) : null}

          <button
            type="button"
            className="continuity-btn-ghost mt-4"
            disabled={busy}
            onClick={() => void startLabTry()}
          >
            Try with lab PIX
          </button>

          <form onSubmit={(e) => void onAuthorize(e)} className="mt-8 space-y-5">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className={kind === "attest" ? "continuity-btn" : "continuity-btn-ghost"}
                onClick={() => setKind("attest")}
              >
                Shine in an agent
              </button>
              <button
                type="button"
                className={kind === "pay" ? "continuity-btn" : "continuity-btn-ghost"}
                onClick={() => setKind("pay")}
              >
                Pay once
              </button>
            </div>

            {kind === "pay" ? (
              <>
                <label className="block">
                  <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                    Pay this address
                  </span>
                  <input
                    className="continuity-input mt-1.5"
                    value={toAddress}
                    onChange={(e) => setToAddress(e.target.value)}
                    placeholder={labReceiver || "pix1…"}
                    required
                  />
                </label>
                <label className="block">
                  <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                    Amount (PIX)
                  </span>
                  <input
                    className="continuity-input mt-1.5"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    inputMode="decimal"
                    required
                  />
                </label>
              </>
            ) : (
              <>
                <label className="block">
                  <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                    Agent name
                  </span>
                  <input
                    className="continuity-input mt-1.5"
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    required
                  />
                </label>
                <label className="block">
                  <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                    Mirror
                  </span>
                  <input
                    className="continuity-input mt-1.5"
                    value={mirror}
                    onChange={(e) => setMirror(e.target.value)}
                    required
                  />
                </label>
                <label className="block">
                  <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                    Tool list (hashed as the MCP digest)
                  </span>
                  <input
                    className="continuity-input mt-1.5"
                    value={schemaText}
                    onChange={(e) => setSchemaText(e.target.value)}
                  />
                </label>
              </>
            )}

            <button
              type="submit"
              className="continuity-btn w-full text-base"
              disabled={busy || Boolean(grant) || !unlockedKey}
            >
              {busy ? "Working…" : "Authorize this one act"}
            </button>
          </form>
        </section>

        {grant ? (
          <section className="mt-12">
            <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">Agent</p>
            <h2 className="font-pixel mt-2 text-2xl font-bold">This pack is not your seed</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Give this to the agent. It names one act. It cannot spend anything else.
            </p>
            <p className="mt-4 text-base text-foreground">{plainGrantLine(grant)}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="continuity-btn"
                disabled={busy || Boolean(receipt)}
                onClick={() => void onAgentPerform()}
              >
                Let the agent do this one act
              </button>
              <button
                type="button"
                className="continuity-btn-ghost"
                onClick={() => setShowPack((v) => !v)}
              >
                {showPack ? "Hide the agent pack" : "Show the pack for the agent"}
              </button>
              <button
                type="button"
                className="continuity-btn-ghost"
                onClick={() => void copyText(JSON.stringify(grant, null, 2), "Agent pack copied.")}
              >
                Copy the pack
              </button>
            </div>
            {copyNote ? <p className="mt-3 text-sm">{copyNote}</p> : null}
            {showPack ? (
              <pre className="mt-4 max-h-64 overflow-auto rounded-md bg-black/5 p-3 text-xs">
                {JSON.stringify(grant, null, 2)}
              </pre>
            ) : null}
          </section>
        ) : null}

        {receipt ? (
          <section className="mt-12">
            <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">Receipt</p>
            <h2 className="font-pixel mt-2 text-2xl font-bold">Check what happened</h2>
            <p className="mt-3 text-base">{plainReceiptLine(receipt)}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" className="continuity-btn" onClick={() => void onCheck()}>
                Check the receipt
              </button>
              <button
                type="button"
                className="continuity-btn-ghost"
                onClick={() => setShowReceipt((v) => !v)}
              >
                {showReceipt ? "Hide the receipt" : "Show the receipt"}
              </button>
              <button
                type="button"
                className="continuity-btn-ghost"
                onClick={() => void copyText(JSON.stringify(receipt, null, 2), "Receipt copied.")}
              >
                Copy the receipt
              </button>
            </div>
            {showReceipt ? (
              <pre className="mt-4 max-h-48 overflow-auto rounded-md bg-black/5 p-3 text-xs">
                {JSON.stringify(receipt, null, 2)}
              </pre>
            ) : null}
            {checkNote ? <p className="mt-3 text-sm">{checkNote}</p> : null}
            <button
              type="button"
              className="continuity-btn-ghost mt-4"
              onClick={() => startAnotherAct()}
            >
              Authorize another act
            </button>
          </section>
        ) : null}

        <section className="mt-14">
          <h2 className="font-pixel text-xl font-bold">Check a receipt you were given</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Paste the agent pack and the receipt. Anyone can check them. No seed is needed.
          </p>
          <label className="mt-4 block">
            <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
              Agent pack
            </span>
            <textarea
              className="continuity-input mt-1.5 min-h-24 font-mono text-xs"
              value={pasteGrant}
              onChange={(e) => setPasteGrant(e.target.value)}
            />
          </label>
          <label className="mt-4 block">
            <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
              Receipt
            </span>
            <textarea
              className="continuity-input mt-1.5 min-h-24 font-mono text-xs"
              value={pasteReceipt}
              onChange={(e) => setPasteReceipt(e.target.value)}
            />
          </label>
          <button type="button" className="continuity-btn mt-4" onClick={() => void onPasteCheck()}>
            Check a pasted receipt
          </button>
          {pasteNote ? <p className="mt-3 text-sm">{pasteNote}</p> : null}
        </section>

        {err ? (
          <p className="mt-6 text-sm text-destructive" role="alert">
            {err}
          </p>
        ) : null}

        <section className="mt-14">
          <h2 className="font-pixel text-xl font-bold">What the agent may do</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {agentMayDo().map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <h2 className="font-pixel mt-6 text-xl font-bold">What the agent may not do</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {agentMayNotDo().map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="mt-6 text-xs leading-relaxed text-muted-foreground">{agentDoorThesis()}</p>
        </section>
      </div>
    </main>
  );
}
