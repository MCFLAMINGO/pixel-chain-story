# ULA × ML-DSA — honest bridge story

## What ships

| Layer                        | Scheme                                             | Where                                               |
| ---------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| Pixel-native ULA / PoLS      | **PIX-ML-DSA-65** (default) or hash-OTS            | `bridge.ts` + `verifyLightProof` → `verifyPixel`    |
| EVM / CosmWasm twin          | **PIX-HASH-OTS-256-KECCAK**                        | `ULAVerifier.sol` / CosmWasm — full verify on-chain |
| ML-DSA foreign receipt (lab) | Off-chain ML-DSA verify → on-chain **commit gate** | `ula-mldsa.ts` + `ULAOffchainMldsaGate.sol`         |
| Shine-in Pixel gate (lab)    | Fail-closed **PIX-ML-DSA-65** + receipt            | `illuminateIngress` in `worldlight.ts`              |

## Why not full Dilithium verify in Solidity (yet)

FIPS-204 ML-DSA-65 verification is polynomial arithmetic at sizes that are **gas-impractical** as naive pure Solidity in a pilot. Shipping a fake “verify” would be worse than an honest gate.

Lab path instead:

1. **Native:** sequencer signs PoLS / ULA with ML-DSA (already default birth).
2. **Twin:** for Ethereum receipt shape that verifies in-EVM today, re-project to keccak-OTS (`createEvmUlaPackage`).
3. **Gate:** `ULAOffchainMldsaGate` records that a trusted submitter posted `keccak256(pk ‖ messageHash ‖ sig)` **after** off-chain ML-DSA verify in the relayer. This is a **receipt commit**, not on-chain Dilithium.
4. **Shine-in:** `illuminateIngress` refuses PIX credit unless the tip sequencer **and** vault signer (the real PIX signer) are `PIX-ML-DSA-65`. After a successful illuminate it attaches a Pixel-side `MldsaGateReceipt` and stores it on the shine-in tip-mark and the tip bridge journal (`bridge-gate-journal.json`, `GET /bridge/gate-receipts`). People reload that stored receipt later and recompute `commit` offline with `verifyStoredShineInGate` / `verifyMldsaGateReceiptOffline`. The foreign lock log stays a **receipt only** — foreign verify still never releases master PIX.

## Forbidden claims

| Forbidden                         | Allowed                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| “On-chain ULA verifies Dilithium” | “Native ULAs verify ML-DSA off-chain; EVM twin is keccak-OTS; commit gate records PQ receipts” |
| “Quantum-proof bridge”            | “PQ-class Pixel birth; foreign twin verifies hash-OTS; ML-DSA gate is lab / trusted-submitter; shine-in fail-closes unless Pixel signers are ML-DSA; the Pixel receipt is stored so people can recompute it later” |

## Tests

```bash
bun run test:ula-mldsa
bun run test:bridge-custody
bun run test:forge   # includes ULAOffchainMldsaGate.t.sol
```

## Next deepen (not this PR)

- zk / precompile path for real on-chain ML-DSA (research)
- Public Sepolia deploy + tx links in `BRIDGE-STATUS.md`
- Drop trusted-submitter assumption when a real verify path exists
