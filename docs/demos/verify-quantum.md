# Check the quantum claim yourself

One command. Offline. No `pixel init`. Phones stay on `/wallet`.

```bash
bun install
bun run people:verify-quantum
```

The command loads [`src/lib/pixel/vectors/quantum-v1.json`](../../src/lib/pixel/vectors/quantum-v1.json), re-verifies the frozen signatures, and prints the same `quantumStatus` / `transportStatus` strings the code returns on `pix_protocolInfo`.

Honest lines after that check:

- Default sealed lab gossip (ML-KEM-768 + XChaCha20-Poly1305)
- Scoped audit package prepared; external review pending

It does **not** mean quantum-proof forever, a TLS replacement, audited, or a production L1.

## Curl a tip, then compare

This step needs the network. Skip it on an air gap. A live tip matches the frozen file only after that tip is running this code.

```bash
# Replace TIP with the tip URL you were given
curl -sS TIP/rpc -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"pix_protocolInfo","params":[]}' \
  > tip-protocolInfo.json

bun run people:verify-quantum -- --compare tip-protocolInfo.json
```

Compare fields: `gates`, `quantum`, `transport`. Frozen copy: [`fixtures/protocol-info-v1.json`](../../fixtures/protocol-info-v1.json).

Crowned picture (separate check): `bun run people:verify`.
