# Default sealed gossip (lab ML-KEM)

Prove two lab nodes extend one tip under **default** PIX-ML-KEM-768 + XChaCha20-Poly1305 sealing.

**Evidence:** `bun run test:kem-wire` (spawns real node processes; no `PIXEL_TRANSPORT_KEM=1` required).

**Honest bounds:** This is lab PQ transport for gossip payloads — **not** a TLS/wss replacement, VPN, or quantum-proof mesh. Residual cleartext bootstrap: first `hello` (kem pk advertise) + `kem_session`. After session, tip/helloSig/app frames are sealed; plaintext peers are refused.

## Local lab (one machine)

```bash
# Terminal A — lab throwaway Earth (CI/demo only)
PIXEL_ALLOW_LAB_GENESIS=1 bun scripts/lab-forge-datadir.ts --datadir ./data/a
bun run pixel -- wallet from-node sequencer --datadir ./data/a
bun run pixel -- node --datadir ./data/a --rpc 8545 --gossip 9001 --advertise 127.0.0.1
# Expect log: transport PIX-ML-KEM-768 (default sealed…)
curl -s http://127.0.0.1:8545/health | jq '.transport'
# defaultMesh: "sealed", enabled: true, kemPublicKey present
```

```bash
# Terminal B — join snapshot, then dial gossip (also sealed by default)
bun run pixel -- join --peer http://127.0.0.1:8545 --datadir ./data/b
bun run pixel -- node --datadir ./data/b --rpc 8546 --gossip 9002 \
  --seed ws://127.0.0.1:9001/gossip --advertise 127.0.0.1
```

Submit a transfer on A (`/tx` or wallet CLI); B’s tip and bob balance should follow via sealed gossip.

## Plaintext escape (debug only)

```bash
PIXEL_TRANSPORT_PLAINTEXT=1 bun run pixel -- node --datadir ./data/plain …
# or PIXEL_TRANSPORT_KEM=0
```

A sealed-only peer will refuse clear application frames from this process (`test:kem-wire` asserts tip stall).

## RPC badge

`pix_protocolInfo.transport` / `/health.transport.status` — match claims to `defaultMesh`, `wireOptIn`, and `gaps` (bootstrap cleartext + no TLS claim).
