# Friend invite — one Earth, phone wallet, laptop join

Copy the **Discord paste** below — or run the invite bot (`/pixel join|tip|wallet`): [`discord-bot.md`](./discord-bot.md).

Full ops: [`PHONE-WALLET.md`](../PHONE-WALLET.md) · [`CANONICAL-TIP.md`](../CANONICAL-TIP.md).

---

## Discord paste (copy all)

```
PIXEL — join the one tip (not your own chain)

Phone pay (everyone):
1. Open the site → /wallet
2. Add to Home Screen (Safari Share → Add to Home Screen)
3. Create wallet → Unlock → Fund tip (faucet) → Bridge USDC / Send PIX
4. Tip must show genesis starting with: f1d193f62d54e982
   Public tip: https://pixel-tip-production.up.railway.app

Phone check:
  Open the site → /hold
  Press: Open → Join the public tip → Check the history
  Read genesis back: f1d193f62d54e982
  The phone is not a full node. A laptop still keeps a folder and seals a node key.

Laptop (hold a verified copy — download, then buttons):
  Open the site → /hold → Download Hold Pixel
  Open the pack → press the starter
  Press: Open → Join the public tip → Check every pixel → Seal the key → Done
  Read genesis back: f1d193f62d54e982

Never a new Earth.
Friend note: docs/demos/friend-hold.md
```

---

## Operator checklist (you)

1. Lovable / site build env:

   ```
   VITE_PIXEL_RPC=https://pixel-tip-production.up.railway.app
   VITE_REQUIRE_PUBLIC_TIP=1
   ```

   (Repo also defaults `/wallet` to the public tip if env is missing.)

2. Railway tip (`pixel-tip`):

   ```
   PIXEL_BRIDGE_LAB=1
   PIXEL_FAUCET=1
   ```

   Volume at `/data/pixel` — do not wipe (new Earth).

3. Smoke:
   ```bash
   curl -s https://pixel-tip-production.up.railway.app/health | jq .genesisHash,.bridgeLab,.faucet
   # genesisHash starts with f1d193f62d54e982
   ```

---

## What friends should feel

| Who           | Door                                        |
| ------------- | ------------------------------------------- |
| Phone         | `/wallet` — Hold · Send · Bridge            |
| Laptop friend | `/hold` — Download Hold Pixel, then buttons |
| Nobody        | a new Earth                                 |
