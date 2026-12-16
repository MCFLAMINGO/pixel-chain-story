/**
 * Lab PQ transport — ML-KEM-768 + XChaCha20-Poly1305 + session frames.
 * bun scripts/kem-selftest.ts
 */
import {
  decapsulate,
  encapsulate,
  establishSessionAsInitiator,
  establishSessionAsResponder,
  generateKemKeypair,
  openFrameText,
  openSealedText,
  sealFrame,
  sealTo,
  TRANSPORT_KEM_ENV,
  TRANSPORT_PLAINTEXT_ENV,
  transportKemEnabled,
  transportStatus,
} from "../src/lib/pixel/transport-kem";

async function main() {
  console.log("═══ PQ TRANSPORT (ML-KEM) ═══\n");

  const st = transportStatus();
  console.log("▸", st.claim);
  if (st.defaultMesh !== "sealed") throw new Error("default mesh claim drift");
  if (st.optInEnv !== TRANSPORT_KEM_ENV) throw new Error("opt-in env drift");
  if (st.plaintextEscapeEnv !== TRANSPORT_PLAINTEXT_ENV) {
    throw new Error("plaintext escape env drift");
  }

  const prevKem = process.env.PIXEL_TRANSPORT_KEM;
  const prevPlain = process.env.PIXEL_TRANSPORT_PLAINTEXT;
  try {
    delete process.env.PIXEL_TRANSPORT_KEM;
    delete process.env.PIXEL_TRANSPORT_PLAINTEXT;
    if (!transportKemEnabled()) throw new Error("default must enable sealing");

    process.env.PIXEL_TRANSPORT_KEM = "0";
    if (transportKemEnabled()) throw new Error("PIXEL_TRANSPORT_KEM=0 must disable");

    delete process.env.PIXEL_TRANSPORT_KEM;
    process.env.PIXEL_TRANSPORT_PLAINTEXT = "1";
    if (transportKemEnabled()) throw new Error("PIXEL_TRANSPORT_PLAINTEXT=1 must disable");

    delete process.env.PIXEL_TRANSPORT_PLAINTEXT;
    process.env.PIXEL_TRANSPORT_KEM = "1";
    if (!transportKemEnabled()) throw new Error("PIXEL_TRANSPORT_KEM=1 must enable");
  } finally {
    if (prevKem === undefined) delete process.env.PIXEL_TRANSPORT_KEM;
    else process.env.PIXEL_TRANSPORT_KEM = prevKem;
    if (prevPlain === undefined) delete process.env.PIXEL_TRANSPORT_PLAINTEXT;
    else process.env.PIXEL_TRANSPORT_PLAINTEXT = prevPlain;
  }
  console.log("▸ defaultMesh sealed · escape PIXEL_TRANSPORT_PLAINTEXT / PIXEL_TRANSPORT_KEM=0 ✓");

  const bob = generateKemKeypair();
  const enc = encapsulate(bob.publicKey);
  const ss = decapsulate(enc.ciphertext, bob.secretKey);
  if (ss !== enc.sharedSecret) throw new Error("decapsulate mismatch");
  console.log("▸ ML-KEM-768 encapsulate/decapsulate ✓");

  const box = sealTo(bob.publicKey, "pixel-transport-lab");
  const plain = openSealedText(box, bob.secretKey);
  if (plain !== "pixel-transport-lab") throw new Error("aead round-trip failed");
  console.log("▸ XChaCha20-Poly1305 seal/open ✓");

  const alice = generateKemKeypair();
  let rejected = false;
  try {
    openSealedText(box, alice.secretKey);
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error("wrong sk must fail open");
  console.log("▸ wrong recipient rejected ✓");

  // Session path (gossip wire)
  const peer = generateKemKeypair();
  const init = establishSessionAsInitiator(peer.publicKey);
  const respKey = establishSessionAsResponder(init.kemCt, peer.secretKey);
  if (Buffer.from(init.aeadKey).toString("hex") !== Buffer.from(respKey).toString("hex")) {
    throw new Error("session keys diverge");
  }
  const frame = sealFrame(init.aeadKey, JSON.stringify({ type: "tx", n: 1 }));
  const opened = openFrameText(respKey, frame.nonce, frame.ciphertext);
  if (JSON.parse(opened).n !== 1) throw new Error("frame round-trip");
  console.log("▸ session establish + sealed frame ✓");

  if (!st.gaps.some((g) => /Bootstrap cleartext/i.test(g))) {
    throw new Error("transportStatus must document bootstrap cleartext residual");
  }
  console.log("▸ bootstrap cleartext residual documented in gaps ✓");

  console.log(
    "\n═══ PASS — lab ML-KEM transport (default sealed; plaintext escape hatch) ═══",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
