/**
 * Bun WebSocket gossip — Gate B hardened + default ML-KEM wire.
 *
 * - Reconnect with backoff to seed peers
 * - Unicast sendTo for catch-up (get_pixels → pixels)
 * - Receive/broadcast dedupe (dual-link safe)
 * - Gate F: optional signed hello via getHelloAuth
 * - Default sealed: tx/pixel/headers/hello after kem_session
 * - Residual cleartext bootstrap: first hello (kem pk advertise) + kem_session
 * - Refuse unexpected plaintext application frames when sealing is on
 */

import type { SequencerId } from "../lib/pixel/index";
import {
  establishSessionAsInitiator,
  establishSessionAsResponder,
  openFrameText,
  sealFrame,
  TRANSPORT_KEM,
  type KemKeypair,
} from "../lib/pixel/transport-kem";
import type { GossipNet, MessageHandler, PeerMessage } from "./p2p";
import { MAX_GOSSIP_FRAME_BYTES } from "../lib/pixel/limits";
import { parseWireFrame, parseWireMessage } from "../lib/pixel/wire-schema";

interface PeerSock {
  url: string;
  ws: WebSocket;
  outbound: boolean;
  peerAddress?: string;
  peerKemPk?: string;
  aeadKey?: Uint8Array;
  /** True after we accepted a bootstrap (plaintext) hello for KEM advertise. */
  bootstrapHelloSeen?: boolean;
  /** Queued app messages until session ready (KEM mode only) */
  pending: PeerMessage[];
  /** Serialize inbound handleRaw — async overlap can refuse a bootstrap hello after kem_session. */
  readChain?: Promise<void>;
}

/** Only kem_session is always allowed in clear when sealing is on. */
const BOOTSTRAP_PLAIN = new Set(["kem_session"]);

export function createBunGossip(opts: {
  port: number;
  nodeId: string;
  address: string;
  publicKey?: string;
  /** Host others should use to dial us (VPS public IP/DNS). Default 127.0.0.1 */
  advertiseHost?: string;
  getTip: () => { height: number; hash: string };
  /** Current sequencer registry for hello gossip (electable convergence). */
  getSequencers?: () => SequencerId[];
  /** Gate F — signature over tip claim */
  getHelloAuth?: () => { helloSig: string } | null;
  /** PQ transport identity — when set, seal application frames after kem_session */
  transportKem?: KemKeypair;
  onMessage: MessageHandler;
  /** Called when a frame is refused, so the caller can score the peer down. */
  onMalformed?: (peerUrl: string, reason: string) => void;
  seeds?: string[];
}): GossipNet & { server: ReturnType<typeof Bun.serve>; transportKemEnabled: boolean } {
  const peers = new Map<string, PeerSock>();
  /** Outbound dials in flight — peers.has is only true after open; without this, dual addPeer races two sockets onto one URL and sealed keys diverge. */
  const connecting = new Set<string>();
  const seen = new Set<string>();
  const reconnectAttempt = new Map<string, number>();
  const advertiseHost = opts.advertiseHost ?? "127.0.0.1";
  const localUrl = `ws://${advertiseHost}:${opts.port}/gossip`;
  const kem = opts.transportKem;
  const kemOn = Boolean(kem);

  const server = Bun.serve({
    port: opts.port,
    fetch(req, server) {
      const url = new URL(req.url);
      if (url.pathname === "/gossip") {
        if (server.upgrade(req, { data: { url: `inbound:${crypto.randomUUID()}` } })) {
          return undefined as unknown as Response;
        }
        return new Response("upgrade failed", { status: 500 });
      }
      return new Response("Pixel gossip — use /gossip WebSocket", { status: 200 });
    },
    websocket: {
      open(ws) {
        const data = ws.data as { url: string };
        peers.set(data.url, {
          url: data.url,
          ws: ws as unknown as WebSocket,
          outbound: false,
          pending: [],
        });
        // Bootstrap hello — may carry tip in clear (documented residual).
        ws.send(JSON.stringify(helloMsg()));
      },
      message(ws, message) {
        const data = ws.data as { url: string };
        enqueueRaw(data.url, String(message));
      },
      close(ws) {
        const data = ws.data as { url: string };
        peers.delete(data.url);
      },
    },
  });

  function helloMsg(): PeerMessage {
    const tip = opts.getTip();
    const auth = opts.getHelloAuth?.() ?? null;
    const msg: PeerMessage = {
      type: "hello",
      nodeId: opts.nodeId,
      address: opts.address,
      tip: tip.height,
      tipHash: tip.hash,
      gossipUrl: localUrl,
      publicKey: opts.publicKey,
      sequencers: opts.getSequencers?.() ?? [],
      helloSig: auth?.helloSig,
    };
    if (kem) {
      msg.kemPublicKey = kem.publicKey;
      msg.kemScheme = TRANSPORT_KEM;
    }
    return msg;
  }

  function rawSend(peer: PeerSock, msg: PeerMessage) {
    if (peer.ws.readyState !== WebSocket.OPEN) return;
    try {
      peer.ws.send(JSON.stringify(msg));
    } catch {
      /* ignore */
    }
  }

  function sendApp(peer: PeerSock, msg: PeerMessage) {
    if (!kemOn) {
      rawSend(peer, msg);
      return;
    }
    // Residual bootstrap: first hello (kem pk advertise) before session.
    if (msg.type === "hello" && !peer.aeadKey) {
      rawSend(peer, msg);
      return;
    }
    if (BOOTSTRAP_PLAIN.has(msg.type)) {
      rawSend(peer, msg);
      return;
    }
    if (!peer.aeadKey) {
      peer.pending.push(msg);
      return;
    }
    const frame = sealFrame(peer.aeadKey, JSON.stringify(msg));
    rawSend(peer, {
      type: "sealed",
      nonce: frame.nonce,
      ciphertext: frame.ciphertext,
      kemScheme: TRANSPORT_KEM,
    });
  }

  function flushPending(peer: PeerSock) {
    if (!peer.aeadKey || peer.pending.length === 0) return;
    const q = peer.pending.splice(0, peer.pending.length);
    for (const m of q) sendApp(peer, m);
  }

  /** After kem_session: tip + helloSig + sequencers under AEAD. */
  function sendSealedHello(peer: PeerSock) {
    if (!peer.aeadKey) return;
    sendApp(peer, helloMsg());
  }

  function onSessionReady(peer: PeerSock) {
    flushPending(peer);
    sendSealedHello(peer);
  }

  function maybeInitiateSession(peer: PeerSock) {
    if (!kem || !peer.peerKemPk || peer.aeadKey) return;
    // Deterministic initiator: lower address starts (avoids dual sessions).
    if (opts.address >= (peer.peerAddress ?? "")) return;
    const { kemCt, aeadKey } = establishSessionAsInitiator(peer.peerKemPk);
    peer.aeadKey = aeadKey;
    rawSend(peer, {
      type: "kem_session",
      kemCt,
      fromAddress: opts.address,
      kemScheme: TRANSPORT_KEM,
    });
    onSessionReady(peer);
  }

  function refusePlaintext(peerUrl: string, reason: string) {
    opts.onMalformed?.(peerUrl, reason);
    console.warn(`[pixel-ledger] refused plaintext gossip from ${peerUrl}: ${reason}`);
  }

  function enqueueRaw(peerUrl: string, raw: string) {
    const peer = peers.get(peerUrl);
    const run = async () => {
      try {
        await handleRaw(peerUrl, raw);
      } catch (err) {
        console.error("gossip parse error", err);
      }
    };
    if (!peer) {
      void run();
      return;
    }
    peer.readChain = (peer.readChain ?? Promise.resolve()).then(run, run);
  }

  async function handleRaw(peerUrl: string, raw: string) {
    const peer = peers.get(peerUrl);
    if (!peer) return;

    // Size, then JSON, then shape — in that order, because parsing is where an
    // attacker gets leverage. Until this existed the wire did `JSON.parse` and a
    // cast, so every protection on the HTTP door was absent on the path a peer
    // actually uses. Never throws: a peer must not be able to raise an exception
    // through a socket handler.
    const framed = parseWireFrame(raw, MAX_GOSSIP_FRAME_BYTES);
    if (!framed.ok) {
      opts.onMalformed?.(peerUrl, framed.reason);
      console.warn(
        `[pixel-ledger] dropped malformed gossip frame from ${peerUrl}: ${framed.reason}`,
      );
      return;
    }
    const wire = framed.value as PeerMessage;

    if (wire.type === "sealed") {
      if (!kemOn) {
        refusePlaintext(peerUrl, "sealed frame while local transport is plaintext");
        return;
      }
      if (!peer.aeadKey) return;
      let opened: unknown;
      try {
        opened = JSON.parse(openFrameText(peer.aeadKey, wire.nonce, wire.ciphertext));
      } catch {
        console.error("gossip sealed open failed", peerUrl);
        opts.onMalformed?.(peerUrl, "sealed open failed");
        return;
      }
      // A sealed frame is authenticated, not trusted: the peer that sealed it is
      // still a peer. Shape-check the payload with the same schema.
      const innerParsed = parseWireMessage(opened);
      if (!innerParsed.ok) {
        opts.onMalformed?.(peerUrl, `sealed payload: ${innerParsed.reason}`);
        console.warn(
          `[pixel-ledger] dropped malformed sealed payload from ${peerUrl}: ${innerParsed.reason}`,
        );
        return;
      }
      const inner = innerParsed.value as PeerMessage;
      if (inner.type === "hello") {
        peer.peerAddress = inner.address;
        if (inner.kemPublicKey) peer.peerKemPk = inner.kemPublicKey;
      }
      if (!shouldHandle(inner)) return;
      await opts.onMessage(inner, peerUrl);
      return;
    }

    if (wire.type === "kem_session") {
      if (!kem) {
        refusePlaintext(peerUrl, "kem_session while local transport is plaintext");
        return;
      }
      if (peer.aeadKey) return;
      try {
        peer.aeadKey = establishSessionAsResponder(wire.kemCt, kem.secretKey);
        onSessionReady(peer);
      } catch (err) {
        console.error("kem_session failed", err);
        opts.onMalformed?.(peerUrl, "kem_session failed");
      }
      return;
    }

    // Sealed-only: refuse unexpected cleartext once a session exists.
    // Late/reordered bootstrap hello is ignored (not scored) — app frames still refuse.
    if (kemOn && peer.aeadKey && !BOOTSTRAP_PLAIN.has(wire.type)) {
      if (wire.type === "hello") return;
      refusePlaintext(peerUrl, `plaintext ${wire.type} after kem_session`);
      return;
    }

    // Sealed-only: before session, only bootstrap hello (+ kem_session above) in clear.
    if (kemOn && !peer.aeadKey && wire.type !== "hello") {
      refusePlaintext(peerUrl, `plaintext ${wire.type} before kem_session`);
      return;
    }

    if (wire.type === "hello") {
      peer.peerAddress = wire.address;
      if (wire.kemPublicKey) {
        peer.peerKemPk = wire.kemPublicKey;
        peer.bootstrapHelloSeen = true;
        maybeInitiateSession(peer);
      } else if (kemOn) {
        // Peer cannot complete sealed mesh — score and still surface hello for lab
        // visibility, but they will not get app frames through.
        refusePlaintext(peerUrl, "hello missing kemPublicKey (sealed-only peer)");
      }
    }

    if (!shouldHandle(wire)) return;
    await opts.onMessage(wire, peerUrl);
  }

  function scheduleReconnect(url: string) {
    const n = (reconnectAttempt.get(url) ?? 0) + 1;
    reconnectAttempt.set(url, n);
    const delay = Math.min(30_000, 1000 * 2 ** Math.min(n, 5));
    setTimeout(() => connect(url), delay);
  }

  function connect(url: string) {
    if (peers.has(url) || connecting.has(url)) return;
    connecting.add(url);
    try {
      const ws = new WebSocket(url);
      ws.addEventListener("open", () => {
        connecting.delete(url);
        reconnectAttempt.set(url, 0);
        peers.set(url, { url, ws, outbound: true, pending: [] });
        // Bootstrap hello — residual cleartext kem pk advertise.
        ws.send(JSON.stringify(helloMsg()));
        console.log(`[pixel-ledger] gossip connected ${url}`);
      });
      ws.addEventListener("message", (ev) => {
        enqueueRaw(url, String(ev.data));
      });
      ws.addEventListener("close", () => {
        connecting.delete(url);
        peers.delete(url);
        scheduleReconnect(url);
      });
      ws.addEventListener("error", () => {
        connecting.delete(url);
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      });
    } catch (err) {
      connecting.delete(url);
      console.error("peer connect failed", url, err);
      scheduleReconnect(url);
    }
  }

  for (const seed of opts.seeds ?? []) {
    connect(seed);
  }

  function dedupeKey(msg: PeerMessage): string {
    if (msg.type === "pixel") return `pixel:${msg.pixel.hash}`;
    if (msg.type === "tx") return `tx:${msg.tx.txid}`;
    if (msg.type === "pixels") {
      return `pixels:${msg.pixels
        .map((p) => p.hash)
        .join("|")
        .slice(0, 160)}`;
    }
    return JSON.stringify(msg).slice(0, 160);
  }

  function remember(msg: PeerMessage): boolean {
    const key = dedupeKey(msg);
    if (seen.has(key)) return false;
    seen.add(key);
    if (seen.size > 4000) {
      const drop = [...seen].slice(0, 2000);
      for (const k of drop) seen.delete(k);
    }
    return true;
  }

  /** hello / get_pixels / get_headers are idempotent probes — always handle. */
  function shouldHandle(msg: PeerMessage): boolean {
    if (
      msg.type === "hello" ||
      msg.type === "get_pixels" ||
      msg.type === "get_headers" ||
      msg.type === "ping" ||
      msg.type === "pong" ||
      msg.type === "kem_session"
    ) {
      return true;
    }
    return remember(msg);
  }

  return {
    server,
    transportKemEnabled: kemOn,
    localGossipUrl: () => localUrl,
    announce() {
      const msg = helloMsg();
      for (const peer of peers.values()) {
        // After session → sealed hello; before → bootstrap cleartext.
        sendApp(peer, msg);
      }
    },
    broadcast(msg: PeerMessage) {
      if (
        msg.type !== "hello" &&
        msg.type !== "get_pixels" &&
        msg.type !== "get_headers" &&
        msg.type !== "ping" &&
        msg.type !== "pong" &&
        msg.type !== "kem_session" &&
        msg.type !== "sealed"
      ) {
        remember(msg);
      }
      for (const peer of peers.values()) {
        sendApp(peer, msg);
      }
    },
    sendTo(peerUrl: string, msg: PeerMessage) {
      const peer = peers.get(peerUrl);
      if (!peer) return;
      sendApp(peer, msg);
    },
    addPeer(url: string) {
      connect(url);
    },
    peerCount: () => peers.size,
    peerUrls: () => [...peers.keys()],
    stop() {
      server.stop(true);
      for (const peer of peers.values()) {
        try {
          peer.ws.close();
        } catch {
          /* ignore */
        }
      }
      peers.clear();
    },
  };
}
