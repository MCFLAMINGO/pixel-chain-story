#!/usr/bin/env python3
"""
Pixel Ledger — verify-only second client (Python).

This is not a port of the TypeScript node. It independently checks a crowned
fixture (or another pixels JSON with the same shape) for:

  1. Canvas identity (network id + genesis hash)
  2. Pixel linkage (index, prevHash)
  3. Merkle roots over transaction ids (same preimage recipe as pol.ts)
  4. Emission schedule arithmetic (flat 50 PIX × pixel count, capped)
  5. UTXO fold supply equals minted
  6. Era-aware ML-DSA-65 and hash-OTS signatures on light proofs and spends
  7. Frozen quantum-v1 known-answer signatures

It does **not** recompute FieldWitness, wave, spatial occupancy, colour, or the
membership fold. Full acceptance replay remains `bun run verify:crowned`.
This is a lab second client, not a production claim.

ML-DSA verify uses `dilithium-py` (FIPS-204). Hash-OTS uses the Python stdlib.

Usage:
  python3 -m pip install -r clients/requirements.txt
  python3 clients/verify_crowned.py
  python3 clients/verify_crowned.py path/to/crowned-47.json
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_FIXTURE = ROOT / "fixtures" / "crowned-47.json"
VECTORS_PATH = ROOT / "src" / "lib" / "pixel" / "vectors" / "quantum-v1.json"

CROWNED_NETWORK_ID = 20553
CROWNED_GENESIS = (
    "f1d193f62d54e98230da5e4b40fbaebb31c176bef241fcb4a44e8f025c8df04f"
    "163e7525cc9f0e99172368380d1e1f5341c0a4b2099c17b1f4ba3c0b6739b777"
)
GENESIS_LIGHT_REWARD = 50
PIX_HARD_CAP = 10_300_000_000
LIGHT_HORIZON = PIX_HARD_CAP // GENESIS_LIGHT_REWARD
EXPECTED_TIP_HASH = (
    "cae382386d6e00ffc7079173c83e7077c36b6ebe189f492871644f29ecdc8faf"
    "33a101257078b03f7b9cc3d64ae9b0a833986190840766ef900b315170403b95"
)
LEGACY_SIG_ERA_END_HEIGHT = 13
MLDSA_CTX = b"pix-sig|PIX-ML-DSA-65"


def sha512_hex(message: str | bytes) -> str:
    data = message.encode("utf-8") if isinstance(message, str) else message
    return hashlib.sha512(data).hexdigest()


def merkle_root(txids: list[str]) -> str:
    if not txids:
        return sha512_hex("empty-merkle")
    layer = list(txids)
    while len(layer) > 1:
        nxt: list[str] = []
        for i in range(0, len(layer), 2):
            left = layer[i]
            right = layer[i + 1] if i + 1 < len(layer) else left
            nxt.append(sha512_hex(f"{left}|{right}"))
        layer = nxt
    return layer[0]


def minted_through(pixel_count: int) -> int:
    if pixel_count <= 0:
        return 0
    return min(pixel_count, LIGHT_HORIZON) * GENESIS_LIGHT_REWARD


def fold_utxos(pixels: list[dict]) -> dict[str, dict]:
    utxos: dict[str, dict] = {}
    for pixel in pixels:
        for tx in pixel["transactions"]:
            for inp in tx.get("inputs") or []:
                key = f"{inp['txid']}:{inp['vout']}"
                if key not in utxos:
                    raise SystemExit(f"missing input {key}")
                del utxos[key]
            for vout, out in enumerate(tx["outputs"]):
                utxos[f"{tx['txid']}:{vout}"] = {
                    "amount": out["amount"],
                    "address": out["address"],
                }
    return utxos


def load_mldsa():
    try:
        from dilithium_py.ml_dsa import ML_DSA_65
    except ImportError as exc:
        raise SystemExit(
            "ML-DSA verify needs dilithium-py. "
            "Install with: python3 -m venv clients/.venv && "
            "clients/.venv/bin/pip install -r clients/requirements.txt && "
            "clients/.venv/bin/python clients/verify_crowned.py"
        ) from exc
    return ML_DSA_65


def electable_commitment(electable: list[str]) -> str:
    return sha512_hex("pols-electable|" + "|".join(electable))


def pols_message(proof: dict) -> str:
    skip = proof.get("skipCount") or 0
    electable = proof.get("electable") or []
    el = f"|el={electable_commitment(electable)}" if electable else ""
    field = f"|field={proof.get('fieldDigest') or ''}"
    wave = f"|wave={proof.get('waveDigest') or ''}"
    spatial = f"|spatial={proof.get('spatialRoot') or ''}"
    membership = (
        f"|members={proof['membershipDigest']}" if proof.get("membershipDigest") else ""
    )
    lit = f"|lit={proof['litCellsRoot']}" if proof.get("litCellsRoot") else ""
    return (
        f"pols|{proof['sequence']}|{proof['prevHash']}|{proof['beacon']}|"
        f"{proof['sequencerAddress']}|skip={skip}{el}{field}{wave}{spatial}"
        f"{membership}{lit}"
    )


def canonical_tx_body(tx: dict) -> str:
    body = {
        "inputs": [{"txid": i["txid"], "vout": i["vout"]} for i in tx.get("inputs") or []],
        "outputs": tx["outputs"],
        "metadata": tx["metadata"],
        "timestamp": tx["timestamp"],
    }
    return json.dumps(body, separators=(",", ":"), ensure_ascii=False)


def climb_ots_merkle(leaf: str, index: int, auth_path: list[str]) -> str:
    digest = leaf
    i = index
    for sibling in auth_path:
        if i % 2 == 0:
            digest = sha512_hex(f"ots-merkle|{digest}|{sibling}")
        else:
            digest = sha512_hex(f"ots-merkle|{sibling}|{digest}")
        i //= 2
    return digest


def verify_ots(message: str, signature_json: str, public_key: str, legacy: bool) -> bool:
    try:
        sig = json.loads(signature_json)
    except json.JSONDecodeError:
        return False
    if sig.get("alg") != "PIX-HASH-OTS-128":
        return False
    bits_n = 128 if legacy else 256
    half = 16 if legacy else 64
    revealed = sig.get("revealed") or []
    complements = sig.get("complements") or []
    auth_path = sig.get("authPath") or []
    leaf_index = sig.get("leafIndex")
    leaf_public = sig.get("leafPublicKey")
    if not isinstance(leaf_index, int) or leaf_index < 0 or leaf_index >= 32:
        return False
    if len(auth_path) != 5 or len(revealed) != bits_n or len(complements) != bits_n:
        return False
    if legacy:
        digest = hashlib.sha512(message.encode("utf-8")).digest()
    else:
        payload = f"pix-sig|PIX-HASH-OTS-128|{len(message)}:{message}"
        digest = hashlib.sha512(payload.encode("utf-8")).digest()
    bits = digest[: bits_n // 8]
    parts: list[str] = []
    for i in range(bits_n):
        byte = bits[i // 8]
        bit = (byte >> (7 - (i % 8))) & 1
        revealed_hash = sha512_hex(bytes.fromhex(revealed[i]))[:half]
        complement = complements[i]
        parts.append(
            f"{revealed_hash}{complement}" if bit == 0 else f"{complement}{revealed_hash}"
        )
    rebuilt = sha512_hex("|".join(parts))
    if rebuilt != leaf_public:
        return False
    return climb_ots_merkle(leaf_public, leaf_index, auth_path) == public_key.lower()


def verify_mldsa(mldsa, message: str, signature_json: str, public_key: str, legacy: bool) -> bool:
    try:
        parsed = json.loads(signature_json)
        if parsed.get("alg") != "PIX-ML-DSA-65":
            return False
        sig = bytes.fromhex(parsed["sig"])
        pk = bytes.fromhex(public_key)
    except (json.JSONDecodeError, KeyError, ValueError, TypeError):
        return False
    if legacy:
        return bool(mldsa.verify(pk, f"pix-sig|PIX-ML-DSA-65|{message}".encode("utf-8"), sig))
    return bool(mldsa.verify(pk, message.encode("utf-8"), sig, ctx=MLDSA_CTX))


def verify_signature(
    mldsa,
    *,
    network_id: int,
    height: int,
    message: str,
    signature_json: str,
    public_key: str,
) -> bool:
    legacy = network_id == CROWNED_NETWORK_ID and height < LEGACY_SIG_ERA_END_HEIGHT
    try:
        alg = json.loads(signature_json).get("alg")
    except json.JSONDecodeError:
        return False
    if alg == "PIX-ML-DSA-65":
        return verify_mldsa(mldsa, message, signature_json, public_key, legacy)
    if alg == "PIX-HASH-OTS-128":
        return verify_ots(message, signature_json, public_key, legacy)
    return False


def verify_quantum_vectors(mldsa) -> tuple[bool, str]:
    raw = json.loads(VECTORS_PATH.read_text())
    if raw.get("version") != 2:
        return False, f"quantum vector version {raw.get('version')}"
    msg = raw["message"]
    ml = raw["PIX-ML-DSA-65"]
    if not verify_mldsa(mldsa, msg, ml["signature"], ml["publicKey"], legacy=False):
        return False, "frozen ML-DSA signature failed"
    ots = raw["PIX-HASH-OTS-128"]
    if not verify_ots(msg, ots["signature"], ots["publicKey"], legacy=False):
        return False, "frozen OTS signature failed"
    return True, "frozen quantum-v1 ML-DSA and OTS signatures verify"


def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_FIXTURE
    data = json.loads(path.read_text())
    pixels = data["pixels"]
    network_id = data.get("networkId")
    failures = 0
    mldsa = load_mldsa()

    def check(cond: bool, msg: str) -> None:
        nonlocal failures
        if cond:
            print(f"  ✓ {msg}")
        else:
            print(f"  ✗ {msg}", file=sys.stderr)
            failures += 1

    print("Pixel — Python verify-only client")
    print(f"fixture: {path}")
    print()

    check(network_id == CROWNED_NETWORK_ID, f"networkId is {CROWNED_NETWORK_ID}")
    genesis = pixels[0]["hash"]
    check(genesis == CROWNED_GENESIS, "genesis is the crowned ceremony hash")
    check(len(pixels) == 47, "fixture has 47 pixels")
    check(pixels[-1]["index"] == 46, "tip index is 46")
    check(pixels[-1]["hash"] == EXPECTED_TIP_HASH, "tip hash matches frozen expectation")

    for i, pixel in enumerate(pixels):
        check(pixel["index"] == i, f"pixel[{i}].index == {i}")
        if i == 0:
            check(pixel["prevHash"] == "0" * 128, "genesis prevHash is zero")
        else:
            check(pixel["prevHash"] == pixels[i - 1]["hash"], f"pixel[{i}] links to parent")
        txids = [tx["txid"] for tx in pixel["transactions"]]
        root = merkle_root(txids)
        check(root == pixel["merkleRoot"], f"pixel[{i}] merkleRoot recomputes")

    minted = minted_through(len(pixels))
    check(minted == 2350, f"emission schedule says {minted} PIX minted")
    utxos = fold_utxos(pixels)
    supply = sum(u["amount"] for u in utxos.values())
    check(supply == minted, f"UTXO fold supply {supply} equals minted {minted}")

    kat_ok, kat_msg = verify_quantum_vectors(mldsa)
    check(kat_ok, kat_msg)

    light_ok = 0
    spend_ok = 0
    spend_total = 0
    identity_ok = 0
    identity_total = 0
    for pixel in pixels:
        proof = pixel["lightProof"]
        message = pols_message(proof)
        if verify_signature(
            mldsa,
            network_id=network_id,
            height=pixel["index"],
            message=message,
            signature_json=proof["signature"],
            public_key=proof["sequencerPublicKey"],
        ):
            light_ok += 1
        else:
            check(False, f"pixel[{pixel['index']}] light-proof signature")
        for tx in pixel["transactions"]:
            identity_total += 1
            body = canonical_tx_body(tx)
            commitment = sha512_hex("superposition|" + body)
            txid = sha512_hex(f"txid|{commitment}|{body}")
            if commitment == tx.get("commitment") and txid == tx.get("txid"):
                identity_ok += 1
            else:
                check(False, f"pixel[{pixel['index']}] tx identity recomputes")
            inputs = tx.get("inputs") or []
            if not inputs:
                continue
            signed = f"{tx['commitment']}|{body}"
            for inp in inputs:
                spend_total += 1
                if verify_signature(
                    mldsa,
                    network_id=network_id,
                    height=pixel["index"],
                    message=signed,
                    signature_json=inp.get("signature") or "",
                    public_key=inp.get("publicKey") or "",
                ):
                    spend_ok += 1
                else:
                    check(False, f"pixel[{pixel['index']}] spend signature")

    check(
        identity_ok == identity_total,
        f"transaction identities recompute ({identity_ok}/{identity_total})",
    )
    check(light_ok == len(pixels), f"light-proof signatures verify ({light_ok}/{len(pixels)})")
    check(spend_ok == spend_total, f"spend signatures verify ({spend_ok}/{spend_total})")

    print()
    if failures:
        print(f"FAILED — {failures} check(s)", file=sys.stderr)
        return 1
    print("VERIFIED (identity + linkage + merkle + emission + supply + PQ signatures)")
    print("Lab second client — not a production claim. Full accept replay: bun run verify:crowned")
    print("FieldWitness / wave / spatial / colour / membership fold not recomputed here.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
