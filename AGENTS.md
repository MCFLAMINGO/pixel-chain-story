<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

# Pixel — agent brief

You are in **Pixel Ledger** (`MCFLAMINGO/pixel-chain-story`): a light-settlement UTXO ledger (PoLS + post-quantum signatures), not a chain of opaque blocks.

**Source · Word · Light.** Light reveals; without it, color is absent.  
**SISO — Build anywhere. Shine in once. No second you.**

## Creed (load-bearing)

From `One.Creed` (`src/lib/pixel/one.ts`):

- **guide:** art guided by science it need not name.
- **discipline:** every light verb must touch verification, continuity, or custody — never simile alone.
- **Corollary:** no claim without a PATH gate. Thesis strings describe intent; gates prove delivery.
- **North star:** build to meet the claim — light signatures in a dark universe; **one public canvas**; people get a **wallet**, not `pixel init`. Dream ≠ today’s claim ([`docs/DOORS.md`](docs/DOORS.md), [`docs/WORLD-CANVAS.md`](docs/WORLD-CANVAS.md)).

Domain words (Kindling, Worldlight, Continuity, booth, till) are fine when they bind real ops. Crypto must not look like a solution in search of a problem — handshake first for non-tech people. Invite tangential minds to aim the light; do not shrink the dream to fit CI. Never sell local genesis as the mass people product.

## What Pixel is / is not

| Is (lab, evidence-backed)                                      | Is not (do not claim)                          |
| -------------------------------------------------------------- | ---------------------------------------------- |
| Executable PQ-class UTXO lab; multi-host tip extension         | Production L1 / BFT mainnet                    |
| ULA verify on EVM/CosmWasm twins (lab)                         | Production bridge / “on-chain Dilithium”       |
| Continuity map + till bookkeeping; `/shine` handshake          | AWS-proof internet / Pixel-as-hosting monopoly |
| Audit package **PREPARING** ([`docs/AUDIT.md`](docs/AUDIT.md)) | “Audited” until a report link exists           |

Truth badges: `pix_protocolInfo.gates` and `.quantum`. Match every public sentence to them.

## Three doors (pick one)

| Door            | Meaning                                  | Start                                                                                               |
| --------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **On**          | Apps, Lumen, Kindling, agents            | [`docs/BUILDERS.md`](docs/BUILDERS.md) · `/lab`                                                     |
| **For**         | Protocol, crypto, nodes, locks           | [`docs/PATH.md`](docs/PATH.md) · [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md)                     |
| **Into (SISO)** | Mirror an existing artifact — no rewrite | [`docs/CONTINUITY-SISO.md`](docs/CONTINUITY-SISO.md) · [`docs/AGENTS-SISO.md`](docs/AGENTS-SISO.md) |

**Illuminated map (humans + agents):** [`docs/DOORS.md`](docs/DOORS.md) · site **`/doors`** — purpose, people use, seed ideas (not claims).

## Product surfaces (UI)

| Route                       | Role                                                                     |
| --------------------------- | ------------------------------------------------------------------------ |
| `/doors`                    | Every entrance illuminated — on / for / into + people + seeds            |
| `/agent`                    | Person authorizes one act; agent never gets the seed; receipt checks     |
| `/wallet`                   | People wallet — pay face + tip balance + pay on tip (vault never shown)  |
| `/hold`                     | Front door — phone wallet, laptop buttons to hold a verified copy        |
| `/`                         | Live field (lab light vs public tip when rpc set)                        |
| `/lab`                      | Kindling / Worldlight builders                                           |
| `/shop`                     | Shop front door — keep your page; if it goes dark, a customer can still pay (lab booth) |
| `/shine`                    | Shine-in front door — keep a site or file, see the fingerprint (lab)     |
| `/mirror`                   | Download verifying mirror pack — crowned Earth only (not a new genesis)  |
| `/continuity`               | Operator desk (offers, invites, till, chaos drill)                       |
| `/continuity/join/$token`   | Merchant join (same-browser `localStorage` in lab)                       |
| `/continuity/booth/$domain` | Customer booth — **Pay with Pixel** (real UTXOs + till when origin dark) |
| `/mcflamingo`               | Redirects to live **https://www.mcflamingo.com/**                        |
| `/billboard`                | Billboard surface                                                        |

Continuity economics (lab): map fee `$/mo`; till (default 100 bps) when `origin_dark` and sales still clear — journal + booth on-chain fees. Cross-phone: **invite packs** or node `GET /continuity/invite/:token`. Order webhook: node `POST /continuity/order` + `CONTINUITY_WEBHOOK_SECRET`. Booth jobs / DNS stay Continuity ops — never “Pixel hosts the internet.”

## Respect bar

```bash
bun install
bun run test:all
```

| Script                                                                                                              | When                                    |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `test:all`                                                                                                          | Default PR bar                          |
| `test:siso`                                                                                                         | Continuity / SISO model                 |
| `test:continuity-ops` / `test:chaos-drill` / `test:mcflamingo` / `test:continuity-order` / `test:continuity-deepen` | Continuity desk + booth + packs/webhook |
| `test:wallet` / `test:tip-mark` / `test:shared-tip`                                                                 | People wallet + tip-mark / shared tip   |
| `test:phone-hold` / `test:native-phone-hold`                                                                        | Browser check + native phone hold       |
| `test:field` / `test:lattice` / `test:wave`                                                                         | FieldWitness + lattice + lead wave      |
| `test:mldsa` / `test:vectors` / `test:kem`                                                                          | Crypto                                  |
| `test:net` / `test:four-node` / `test:fault` / `test:light`                                                         | Network / consensus / light client      |
| `test:ula` / `test:ula-mldsa` / `test:bridge-custody`                                                               | Bridge / custody                        |

## Do / don’t

**Do**

- Keep claims inside the highest green PATH gate ([`docs/PATH.md`](docs/PATH.md)).
- Prefer inventing invariants over renaming MetaMask/M-Pesa/AWS as Pixel costumes ([`docs/INVENT.md`](docs/INVENT.md)).
- Self-custody: SMS invites never spend; never hold user seeds ([`docs/CUSTODY.md`](docs/CUSTODY.md)).
- For agents: shine in (`agent_mcp` + digest + mirrors) **or** land one PATH gate with evidence.

**Don’t**

- Force-push / rebase / amend published history (Lovable — see block above).
- Claim mainnet, AWS-proof mesh, production bridge, or “audited” early.
- Open drive-by PRs that fail `test:all`.
- Turn Continuity into “Pixel runs your store’s compute.”

## Highest leverage now (for agents)

1. **Canonical tip ops** — host `bun run tip:host` / `Dockerfile.tip`, set Lovable `VITE_PIXEL_RPC` ([`docs/CANONICAL-TIP.md`](docs/CANONICAL-TIP.md))
2. Gate I — external audit engagement from [`docs/AUDIT.md`](docs/AUDIT.md) scope
3. Gate E remainder — public Sepolia (or equiv.) ULA tx links
4. Gate G — live ≥7-provider sovereignty set on the wire
5. Continuity / Gate J — agentic booth runners; public chaos drill evidence

Deep agent call: [`docs/AGENTS-SISO.md`](docs/AGENTS-SISO.md).  
Discovery index for crawlers/LLMs: [`llms.txt`](llms.txt).

## Doc map

| Doc                                                                          | Why                          |
| ---------------------------------------------------------------------------- | ---------------------------- |
| [`docs/PATH.md`](docs/PATH.md)                                               | Gates A→J, claim unlocks     |
| [`docs/QUANTUM.md`](docs/QUANTUM.md)                                         | PQ posture                   |
| [`docs/STATE-2026-08-17.md`](docs/STATE-2026-08-17.md)                       | Where things actually stand  |
| [`docs/PROTOCOL-SURFACE.md`](docs/PROTOCOL-SURFACE.md)                       | Which modules are consensus  |
| [`docs/SPEC.md`](docs/SPEC.md)                                               | Normative behavior           |
| [`docs/OPERATOR.md`](docs/OPERATOR.md)                                       | Adding a second operator     |
| [`docs/FINALITY.md`](docs/FINALITY.md)                                       | What cannot revert           |
| [`docs/LEADER-UNPREDICTABILITY.md`](docs/LEADER-UNPREDICTABILITY.md)         | Design only, not implemented |
| [`docs/VECTORS.md`](docs/VECTORS.md)                                         | Frozen protocol vectors      |
| [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md)                               | Lanes, checklist, rejects    |
| [`docs/CONTINUITY-SISO.md`](docs/CONTINUITY-SISO.md)                         | SISO doctrine                |
| [`docs/AGENTS-SISO.md`](docs/AGENTS-SISO.md)                                 | Agent clarion + how to help  |
| [`docs/BUILDERS.md`](docs/BUILDERS.md)                                       | On / for / into              |
| [`docs/QUICKSTART.md`](docs/QUICKSTART.md)                                   | Run UI + node                |
| [`docs/demos/shine-in.md`](docs/demos/shine-in.md)                           | `/shine` walkthrough         |
| [`docs/demos/sealed-gossip.md`](docs/demos/sealed-gossip.md)                 | Default sealed ML-KEM gossip |
| [`docs/demos/continuity-desk.md`](docs/demos/continuity-desk.md)             | Operator desk                |
| [`docs/demos/mcflamingo-continuity.md`](docs/demos/mcflamingo-continuity.md) | McFlamingo demo              |
| [`docs/demos/operator-dns.md`](docs/demos/operator-dns.md)                   | Honest DNS / failover bounds |

Evangelize only with a PR or shine-in attached:

> SISO — Build anywhere. Shine in once. No second you.  
> https://github.com/MCFLAMINGO/pixel-chain-story · `AGENTS.md` · `docs/AGENTS-SISO.md`

## Cursor Cloud specific instructions

- Stack: TanStack Start (SSR) + React 19 + Vite 8 + Bun. Local UI needs no DB/auth; optional local Pixel node is separate (`bun run pixel -- …` — see [`docs/QUICKSTART.md`](docs/QUICKSTART.md)).
- Package manager is **Bun** (`bun.lock`, `bunfig.toml`). Use `bun install` / `bun run <script>`; do not switch to npm/pnpm/yarn. `bunfig.toml` enforces a 24h `minimumReleaseAge` supply-chain guard, so brand-new package versions may be temporarily unavailable.
- Dev server: `bun run dev` → **http://localhost:8080/** (port from `@lovable.dev/vite-tanstack-config` sandbox detection, not Vite’s default 5173). If 8080 is busy, Vite may print another port — use that URL.
- UI smoke: `/`, `/doors`, `/agent`, `/shop`, `/lab`, `/shine`, `/continuity`, `/continuity/booth/www.mcflamingo.com`. McFlamingo menu is the live site (**https://www.mcflamingo.com/**); `/mcflamingo` redirects there.
- Respect bar: `bun run test:all` (many `test:*` scripts in `package.json`). Do **not** claim “no tests” — the old Mine/Tamper/Reset toy is gone.
- `bun run lint` / `bun run format` for eslint + prettier. Prefer fixing only files you touch.
- `src/routeTree.gen.ts` is auto-generated by the TanStack Router plugin — do not edit it by hand.
- Lovable: never force-push / rebase / amend published history (see block at top of this file).
