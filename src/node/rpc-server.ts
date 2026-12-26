/**
 * HTTP JSON-RPC + REST helpers for Pixel Ledger nodes.
 */

import {
  CROWNED_GENESIS_PREFIX,
  isCrownedGenesisHash,
  PUBLIC_TIP_RPC_DEFAULT,
} from "../lib/pixel/crowned-genesis";
import type { PixelLedgerNode } from "./node";
import type { JsonRpcRequest, Transaction } from "../lib/pixel/index";
import {
  MAX_RPC_BODY_BYTES,
  jsonRpcRequestSchema,
  parseJsonWithSchema,
  readBodyWithLimit,
  sequencerRecordSchema,
  transactionSchema,
  ValidationError,
} from "../lib/pixel/validators";
import { MEMBERSHIP_ACTIVATION_DELAY, type SequencerRecord } from "../lib/pixel/membership";
import { handleContinuityHttp, type ContinuityHttpCtx } from "./continuity-http";
import { MempoolRejected } from "../lib/pixel/mempool";
import { keyAtRest } from "./store";
import { clientIdFromRequest, createRateLimiter } from "../lib/pixel/rate-limit";
import { pixelPage } from "../lib/pixel/limits";
import { evmBridgeHealth, readEvmBridgeConfig } from "../lib/pixel/eth-usdc-lock";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Continuity-Secret",
};

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { ...init, headers });
}

function text(body: string, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(body, { ...init, headers });
}

export interface RpcServerOpts {
  /** Datadir for Continuity ops / session (default: node.datadir). */
  continuityDatadir?: string;
  /** Shared secret for Continuity webhook + ops write. Env: CONTINUITY_WEBHOOK_SECRET */
  continuityWebhookSecret?: string;
}

/**
 * Endpoints that change state and therefore consume the operator's storage.
 *
 * Listed explicitly rather than inferred from the method, because being wrong in the
 * permissive direction here is how the mempool flood stayed open. A new write route
 * that is not in this list is unthrottled, so `scripts/bounds-selftest.ts` asserts
 * every non-GET route in this file appears here.
 */
const WRITE_PATHS = [
  "/tx",
  "/membership",
  "/faucet",
  "/bridge/shine-in-lock",
  "/bridge/shine-in",
  "/rpc",
  "/",
  "/continuity/join",
  "/continuity/order",
  "/continuity/ops",
  "/continuity/receipt",
] as const;

export function isWritePath(pathname: string): boolean {
  return (WRITE_PATHS as readonly string[]).includes(pathname);
}

export function startRpcServer(node: PixelLedgerNode, port: number, opts: RpcServerOpts = {}) {
  const writeLimiter = createRateLimiter();
  const continuityCtx: ContinuityHttpCtx = {
    datadir: opts.continuityDatadir ?? node.datadir,
    webhookSecret: opts.continuityWebhookSecret ?? process.env.CONTINUITY_WEBHOOK_SECRET ?? "",
  };

  const server = Bun.serve({
    port,
    async fetch(req, srv) {
      if (req.method === "OPTIONS") {
        return text("", { status: 204 });
      }

      const url = new URL(req.url);

      /**
       * Write paths only. A read is how a stranger verifies the chain without
       * asking us, so throttling reads would cost the property the ledger exists
       * to have. A write consumes storage the operator pays for.
       */
      if (req.method !== "GET" && isWritePath(url.pathname)) {
        const clientId = clientIdFromRequest(req, srv.requestIP(req)?.address ?? "unknown");
        if (!writeLimiter.take(clientId)) {
          const retryAfter = writeLimiter.retryAfterSec(clientId);
          return json(
            {
              ok: false,
              error: `Too many writes; retry in ${retryAfter}s`,
              code: "rate-limited",
            },
            { status: 429, headers: { "Retry-After": String(retryAfter) } },
          );
        }
      }

      const continuity = await handleContinuityHttp(req, url, continuityCtx);
      if (continuity) return continuity;

      if (req.method === "GET" && url.pathname === "/health") {
        const snap = node.syncSnapshot();
        return json({
          ok: true,
          // Truthful, always. An unsealed key that never mentions itself is a failure
          // rendering as an ordinary state, which is the thing this repo refuses to ship.
          keyAtRest: keyAtRest(),
          // Reported truthfully whether the rule is on or off, so an operator can see that
          // "nothing is final" is the current state rather than assume the opposite.
          finality: node.finalityStatus(),
          name: "Pixel Ledger",
          address: snap.address,
          publicKey: snap.publicKey,
          networkId: snap.networkId,
          genesisHash: snap.genesisHash,
          canvasId: snap.canvasId,
          pixels: snap.pixels.length,
          tip: snap.tip,
          tipHash: snap.tipHash,
          pending: node.chain.pending.length,
          peers: node.gossip.peerCount(),
          gossipUrl: snap.gossipUrl,
          // Honest signal: a tip advertising localhost cannot be dialed by friends.
          // Operators must pass --advertise <public-host> (see docs/OPERATOR.md Tier 2).
          advertiseIsLocalhost: Boolean(
            snap.gossipUrl && /127\.0\.0\.1|localhost|\[::1\]/i.test(String(snap.gossipUrl)),
          ),
          gate: "F",
          transport: snap.transport,
          continuity: {
            webhook: Boolean(continuityCtx.webhookSecret),
            paths: [
              "GET /continuity/invite/:token",
              "POST /continuity/join",
              "POST /continuity/order",
              "PUT|GET /continuity/ops",
              "POST /continuity/receipt",
              "GET /continuity/receipt/:code",
            ],
          },
          bridgeLab:
            process.env.PIXEL_BRIDGE_LAB === "1" || process.env.PIXEL_BRIDGE_LAB === "true",
          faucet:
            process.env.PIXEL_FAUCET === "1" ||
            process.env.PIXEL_FAUCET === "true" ||
            process.env.PIXEL_BRIDGE_LAB === "1" ||
            process.env.PIXEL_BRIDGE_LAB === "true",
          bridgeEvm: evmBridgeHealth(readEvmBridgeConfig()),
          /** @deprecated alias — same as bridgeEvm */
          bridgeSepolia: evmBridgeHealth(readEvmBridgeConfig()),
        });
      }

      /** Full sync package for `pixel join` — joiners pull this. */
      if (req.method === "GET" && url.pathname === "/sync") {
        return json(node.syncSnapshot());
      }

      /** Headers-first sync — light clients verify tip without full bodies. */
      if (req.method === "GET" && url.pathname === "/sync/headers") {
        return json(await node.headersSyncSnapshot());
      }

      /** Sparse illuminated picture snapshot (SPATIAL S3). */
      if (req.method === "GET" && url.pathname === "/spatial/snapshot") {
        return json(await node.spatialSnapshot());
      }

      /** Merkle proof that a cell is lit in the tip picture. */
      if (req.method === "GET" && url.pathname.startsWith("/spatial/proof/")) {
        const idx = Number(url.pathname.slice("/spatial/proof/".length));
        if (!Number.isInteger(idx) || idx < 0) {
          return json({ ok: false, error: "bad cell index" }, { status: 400 });
        }
        return json(await node.illuminatedCellProof(idx));
      }

      /** Last wave fan-out event (S4 notify plane — not consensus truth). */
      if (req.method === "GET" && url.pathname === "/wave/tip") {
        const last = node.waveBus.last();
        if (!last) {
          const tip = node.chain.pixels[node.chain.pixels.length - 1];
          if (!tip) return json({ ok: false, error: "no tip" }, { status: 404 });
          return json({
            tipIndex: tip.index,
            tipHash: tip.hash,
            waveDigest: tip.lightProof.waveDigest,
            hits: tip.wave ?? [],
            source: "tip",
            at: tip.timestamp,
            note: "no fan-out yet — tip-bound wave field",
          });
        }
        return json(last);
      }

      if (req.method === "GET" && url.pathname === "/pixels") {
        // The whole picture, every time, was fine at a dozen pixels and is not at
        // a thousand: the field polls this every 2s, so each viewer re-downloads
        // all of history twice a second. `?since=N` returns only what is new.
        // Omitting it still returns everything, so older clients keep working.
        //
        // Paged either way. An unbounded response is a resource an asker controls:
        // one request should not be able to make a node serialize a million pixels
        // into a single string while it answers nobody else. Callers page with
        // `since` until `hasMore` is false, which is what the joiners already do.
        const sinceRaw = url.searchParams.get("since");
        let since = -1;
        if (sinceRaw !== null) {
          since = Number(sinceRaw);
          if (!Number.isInteger(since) || since < -1) {
            return json({ ok: false, error: "since must be an integer >= -1" }, { status: 400 });
          }
        }
        const matching = node.chain.pixels.filter((p) => p.index > since);
        // Same helper the gossip reply uses, so the two doors cannot page
        // differently — a joiner that syncs over one and not the other is the kind
        // of asymmetry that only appears on a chain long enough to matter.
        const { page, hasMore } = pixelPage(matching, 0);
        if (!hasMore) {
          // Unchanged shape for the common case, so the field poller and every
          // existing client keep working exactly as before.
          return json(page);
        }
        return json(page, {
          headers: {
            "X-Pixel-Has-More": "1",
            "X-Pixel-Next-Since": String(page[page.length - 1]!.index),
          },
        });
      }

      if (req.method === "GET" && url.pathname.startsWith("/balance/")) {
        const rest = url.pathname.slice("/balance/".length);
        if (rest.endsWith("/proof") || url.searchParams.get("proof") === "1") {
          const addr = decodeURIComponent(rest.replace(/\/proof$/, ""));
          return json(await node.balanceProof(addr));
        }
        const address = decodeURIComponent(rest);
        return json({ address, balance: node.balance(address) });
      }

      /** Fund a new pay face (PIXEL_FAUCET=1 or PIXEL_BRIDGE_LAB=1). */
      if (req.method === "POST" && url.pathname === "/faucet") {
        const enabled =
          process.env.PIXEL_FAUCET === "1" ||
          process.env.PIXEL_FAUCET === "true" ||
          process.env.PIXEL_BRIDGE_LAB === "1" ||
          process.env.PIXEL_BRIDGE_LAB === "true";
        if (!enabled) {
          return json({ ok: false, error: "faucet not enabled on this tip" }, { status: 404 });
        }
        const body = await readBodyWithLimit(req, MAX_RPC_BODY_BYTES);
        if (!body.ok) {
          return json({ ok: false, error: body.error }, { status: 413 });
        }
        let parsed: { address?: string; amount?: number };
        try {
          parsed = JSON.parse(body.text) as typeof parsed;
        } catch {
          return json({ ok: false, error: "bad json" }, { status: 400 });
        }
        try {
          const out = await node.faucetPayFace({
            address: String(parsed.address ?? ""),
            amount: parsed.amount != null ? Number(parsed.amount) : undefined,
          });
          return json({ ok: true, ...out });
        } catch (e) {
          const msg = e instanceof Error ? e.message : "faucet failed";
          return json({ ok: false, error: msg }, { status: 400 });
        }
      }

      /**
       * Verified Sepolia (or configured) PixelUsdcLock.Locked → PIX on pay face.
       * Body: { txHash, ownerAddress, ownerLocalId? }
       */
      if (req.method === "POST" && url.pathname === "/bridge/shine-in-lock") {
        if (!readEvmBridgeConfig()) {
          return json(
            {
              ok: false,
              error:
                "EVM lock bridge not configured — set PIXEL_EVM_LOCK + PIXEL_EVM_RPC (or legacy PIXEL_USDC_LOCK_SEPOLIA)",
            },
            { status: 404 },
          );
        }
        const body = await readBodyWithLimit(req, MAX_RPC_BODY_BYTES);
        if (!body.ok) {
          return json({ ok: false, error: body.error }, { status: 413 });
        }
        let parsed: { txHash?: string; ownerAddress?: string; ownerLocalId?: string };
        try {
          parsed = JSON.parse(body.text) as typeof parsed;
        } catch {
          return json({ ok: false, error: "bad json" }, { status: 400 });
        }
        try {
          const out = await node.shineInFromUsdcLockTx({
            txHash: String(parsed.txHash ?? ""),
            ownerAddress: String(parsed.ownerAddress ?? ""),
            ownerLocalId: parsed.ownerLocalId
              ? String(parsed.ownerLocalId).slice(0, 64)
              : undefined,
          });
          return json({ ok: true, ...out });
        } catch (e) {
          const msg = e instanceof Error ? e.message : "lock bridge failed";
          return json({ ok: false, error: msg }, { status: 400 });
        }
      }

      /**
       * Stored Pixel-side ML-DSA gate receipts from value shine-in.
       * People reload a row and recompute `commit` offline. Foreign lock stays a receipt.
       */
      if (req.method === "GET" && url.pathname === "/bridge/gate-receipts") {
        const txid = url.searchParams.get("txid") ?? undefined;
        const commit = url.searchParams.get("commit") ?? undefined;
        const tipRaw = url.searchParams.get("tipIndex");
        const tipIndex = tipRaw != null && tipRaw !== "" ? Number(tipRaw) : undefined;
        if (tipIndex != null && !Number.isFinite(tipIndex)) {
          return json({ ok: false, error: "tipIndex must be a number" }, { status: 400 });
        }
        const receipts = node.listShineInGateJournal({ txid, commit, tipIndex });
        return json({
          ok: true,
          foreignLock: "receipt-only",
          count: receipts.length,
          receipts,
        });
      }

      /** Phone-wallet lab bridge — USDC/ETH/wire → PIX (PIXEL_BRIDGE_LAB=1 demo only). */
      if (req.method === "POST" && url.pathname === "/bridge/shine-in") {
        const enabled =
          process.env.PIXEL_BRIDGE_LAB === "1" || process.env.PIXEL_BRIDGE_LAB === "true";
        if (!enabled) {
          return json(
            { ok: false, error: "PIXEL_BRIDGE_LAB not enabled — tip refuses open shine-in" },
            { status: 404 },
          );
        }
        const body = await readBodyWithLimit(req, MAX_RPC_BODY_BYTES);
        if (!body.ok) {
          return json({ ok: false, error: body.error }, { status: 413 });
        }
        let parsed: {
          asset?: string;
          humanUsd?: number;
          ownerAddress?: string;
          ownerLocalId?: string;
        };
        try {
          parsed = JSON.parse(body.text) as typeof parsed;
        } catch {
          return json({ ok: false, error: "bad json" }, { status: 400 });
        }
        const asset = parsed.asset;
        if (asset !== "USDC" && asset !== "ETH" && asset !== "USD") {
          return json({ ok: false, error: "asset must be USDC | ETH | USD" }, { status: 400 });
        }
        try {
          const out = await node.labBridgeShineIn({
            asset,
            humanUsd: Number(parsed.humanUsd),
            ownerAddress: String(parsed.ownerAddress ?? ""),
            ownerLocalId: String(parsed.ownerLocalId ?? "phone").slice(0, 64),
          });
          return json({ ok: true, plane: "shared_tip", lab: true, ...out });
        } catch (e) {
          const msg = e instanceof Error ? e.message : "bridge failed";
          return json({ ok: false, error: msg }, { status: 400 });
        }
      }

      /** Submit a signed tx into mempool + gossip (Gate B live path). */
      if (req.method === "POST" && url.pathname === "/tx") {
        const body = await readBodyWithLimit(req, MAX_RPC_BODY_BYTES);
        if (!body.ok) {
          return json({ ok: false, error: body.error }, { status: 413 });
        }
        let tx: Transaction;
        try {
          tx = parseJsonWithSchema(body.text, transactionSchema, {
            maxBytes: MAX_RPC_BODY_BYTES,
            label: "tx",
          }) as Transaction;
        } catch (e) {
          const msg = e instanceof ValidationError ? e.message : "bad tx";
          return json({ ok: false, error: msg }, { status: 400 });
        }
        try {
          await node.submitTx(tx);
        } catch (err) {
          if (err instanceof MempoolRejected) {
            // Already held is success from the sender's point of view: the thing they
            // asked for is true. Anything else is a refusal they need to see, with the
            // reason, because a write that silently does nothing is the failure mode
            // this whole endpoint used to have.
            if (err.code === "duplicate") {
              return json({
                ok: true,
                duplicate: true,
                tip: node.chain.pixels.length - 1,
                pending: node.chain.pending.length,
                txid: tx.txid,
              });
            }
            return json(
              { ok: false, error: err.message, code: err.code },
              { status: err.code === "mempool-full" ? 503 : 400 },
            );
          }
          throw err;
        }
        // Elected sequencer may be this node — try illuminate
        await node.trySequence();
        return json({
          ok: true,
          tip: node.chain.pixels.length - 1,
          pending: node.chain.pending.length,
          txid: tx.txid,
        });
      }

      /**
       * Commit a sequencer membership change.
       *
       * Unauthenticated by design, because a valid record *is* its own authentication: it
       * carries a possession signature by the joining key and an authorization signature
       * by a member already active at that height. Anyone may relay one; nobody can forge
       * one. Rate-limited like every other write.
       */
      if (req.method === "POST" && url.pathname === "/membership") {
        const body = await readBodyWithLimit(req, MAX_RPC_BODY_BYTES);
        if (!body.ok) return json({ ok: false, error: body.error }, { status: 413 });
        let record: SequencerRecord;
        try {
          record = parseJsonWithSchema(body.text, sequencerRecordSchema, {
            maxBytes: MAX_RPC_BODY_BYTES,
            label: "membership",
          }) as SequencerRecord;
        } catch (e) {
          const msg = e instanceof ValidationError ? e.message : "bad membership record";
          return json({ ok: false, error: msg }, { status: 400 });
        }
        try {
          await node.submitMembership(record);
        } catch (err) {
          return json(
            { ok: false, error: err instanceof Error ? err.message : String(err) },
            { status: 400 },
          );
        }
        return json({
          ok: true,
          queued: node.membershipQueue().length,
          activeAt: record.includedAt + MEMBERSHIP_ACTIVATION_DELAY,
          nextPixel: node.chain.pixels.length,
        });
      }

      if (req.method === "POST" && (url.pathname === "/" || url.pathname === "/rpc")) {
        const body = await readBodyWithLimit(req, MAX_RPC_BODY_BYTES);
        if (!body.ok) {
          return json({ ok: false, error: body.error }, { status: 413 });
        }
        let rpcReq: JsonRpcRequest;
        try {
          rpcReq = parseJsonWithSchema(body.text, jsonRpcRequestSchema, {
            maxBytes: MAX_RPC_BODY_BYTES,
            label: "rpc",
          }) as JsonRpcRequest;
        } catch (e) {
          const msg = e instanceof ValidationError ? e.message : "bad rpc";
          return json(
            { jsonrpc: "2.0", id: null, error: { code: -32700, message: msg } },
            { status: 400 },
          );
        }
        const result = await node.rpc(rpcReq);
        return json(result);
      }

      // A person who opens this URL in a browser is asking "what is this, and is
      // it real?" — a list of routes answers neither. Say which chain this is,
      // how to check it without trusting us, and how to join.
      if (req.method === "GET" && url.pathname === "/") {
        const snap = node.syncSnapshot();
        const crowned = isCrownedGenesisHash(snap.genesisHash);
        return text(
          [
            "Pixel Ledger — this is a node, not a website.",
            "",
            `  network   ${snap.networkId}`,
            `  genesis   ${snap.genesisHash.slice(0, 32)}…`,
            `  earth     ${crowned ? `crowned (${CROWNED_GENESIS_PREFIX}…)` : "NOT the crowned Earth — a different picture"}`,
            `  height    #${snap.tip}`,
            `  peers     ${node.gossip.peerCount()}`,
            "",
            // Only the crowned Earth may point at the crowned anchors. A lab node
            // borrowing that evidence would be claiming someone else's history.
            ...(crowned
              ? [
                  "Check it without trusting this server:",
                  "  this tip is anchored on Ethereum Sepolia and Robinhood testnet at",
                  "  0xA4Dc733fcb075b5c880eB1067225f5064bbff963 — same digest on both,",
                  "  published 2026-08-06 and unchanged since. Compare them yourself.",
                  "",
                  "Join it (laptop or VPS):",
                ]
              : [
                  "This is a lab or private chain. It is not the public picture, and",
                  "the anchors published for the crowned Earth do not describe it.",
                  "",
                  "To join the crowned Earth instead:",
                ]),
            // Browsers render text/plain preformatted, so a long line scrolls off
            // the right edge and cannot be read, let alone copied. Every line has
            // to survive a narrow window while staying paste-able as-is.
            // Without the clone and cd, these run in whatever directory the reader
            // happens to be in and fail with "could not find a package.json" —
            // which is exactly what happened to the first person who tried.
            "  git clone https://github.com/MCFLAMINGO/pixel-chain-story",
            "  cd pixel-chain-story",
            "  bun install",
            `  PEER=${PUBLIC_TIP_RPC_DEFAULT}`,
            "  bun run pixel -- join --peer $PEER --datadir ./data/friend --require-crowned",
            "  bun run pixel -- node --datadir ./data/friend --rpc 8546 --gossip 9002",
            "",
            "Endpoints: POST /rpc · POST /tx · GET /health · GET /sync ·",
            "GET /spatial/snapshot · GET /wave/tip · POST /continuity/order",
          ].join("\n"),
          { status: 200 },
        );
      }

      return text(
        "Pixel Ledger — POST /rpc | POST /tx | GET /health | GET /sync | GET /spatial/snapshot | GET /wave/tip | Continuity: /continuity/invite/:token | POST /continuity/order",
        { status: 404 },
      );
    },
  });

  console.log(`[pixel-ledger] rpc http://127.0.0.1:${port}`);
  if (continuityCtx.webhookSecret) {
    console.log(`[pixel-ledger] Continuity webhook armed (POST /continuity/order)`);
  } else {
    console.log(
      `[pixel-ledger] Continuity invite GET open; set CONTINUITY_WEBHOOK_SECRET for order webhook`,
    );
  }
  return server;
}
