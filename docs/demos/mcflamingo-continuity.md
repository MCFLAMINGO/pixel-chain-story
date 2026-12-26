# Demo — McFlamingo continuity (honest)

## What is real

| Thing               | Where                            |
| ------------------- | -------------------------------- |
| Restaurant homepage | https://www.mcflamingo.com/      |
| **Food menu**       | https://www.mcflamingo.com/menu  |
| Online ordering     | https://www.mcflamingo.com/order |

Those URLs are the live self-hosted McFlamingo site; /order hands off to Toast. If they work in your normal browser, the menu is real.

## What Continuity does on Pixel (real)

When you shine in McFlamingo from `/shine` or the Continuity desk:

1. Digest = sha512 of homepage HTML (live or snapshot)
2. Pixel genesis (browser) + 1-PIX self-memo with reference `CONT-<digest…>`
3. Continuity record `in_the_light` at the **actual tip index** (not a fake `pixelIndex: 1`)

Proof fields on the store: `anchoredOnPixel`, `pixelIndex`, `tipHash`, `registerRef`.

```bash
bun run test:shine-chain
```

## What Continuity does _not_ do

- Host or replace the McFlamingo menu HTML
- Public DNS failover when the merchant host dies
- Auto-configured Toast dashboard (you still point their webhook at Pixel with a secret)

Cross-phone invites: **invite pack** from the Continuity desk, or node `GET /continuity/invite/:token` after ops sync. Order path: `POST /continuity/order` on the Pixel node (`bun run test:continuity-deepen`).

## Booth + till on Pixel (real UTXOs)

After shine-in / go-live:

1. Desk → **Mark origin dark** (or **Check origin health** when probe fails)
2. Open `/continuity/booth/www.mcflamingo.com` → **Pay with Pixel**
3. Sale tip + till fee tip land on the Continuity session chain; desk till list shows `on-chain tip #N`

```bash
bun run test:continuity-order
```

## How to try it

```bash
bun install && bun run dev
```

1. http://localhost:8080/shine → **Try with real McFlamingo**
2. Success must show **Anchored on Pixel at tip #N · CONT-…**
3. **Open live McFlamingo menu** → www.mcflamingo.com/menu
4. Continuity desk → booth → Pay with Pixel (till fees only after origin dark)

## CLI

```bash
bun run test:shine-chain        # digest → real tip
bun run test:mcflamingo         # kill-origin lab booth drill
bun run test:continuity-order   # booth sale + on-chain till
```

## Booth order → payment → receipt (lab)

- **Rule:** one sale = one record = one PIX mark, whatever the amount or currency ($43.50 and ¥23,000 are each one record). PIX is not a menu price and Pixel does not take the payment; shops keep their site and their payment methods.
- **At the booth:** choose from the menu → pickup name → pay the shop the usual way (card, cash, order service) → record the sale → receipt with a receipt code. The ticket appears on the Continuity desk (paid → ready → collected). McFlamingo is the beta shop: the booth uses its published menu and dollar prices (no alcohol or build-your-own yet).
- **Check a receipt:** paste the receipt code. If the receipt was copied to one Pixel node (`POST /continuity/receipt` with the Continuity secret), another browser can `GET /continuity/receipt/:code` without that recording browser’s localStorage and see amount, currency, and that the record is unchanged. A receipt changed by one character is not found. This shows a recorded sale — it does not prove the card or cash payment happened. One node is not independent multi-country replication, and the check does not keep the shop or payments online.
- **At the desk:** the shop can record a sale the same way for any amount and currency, then copy it to the same node.
- Lab bounds: browser localStorage is not the outage store. `POST /continuity/order` still settles `amountPix` and does not record currency receipts. The PIX-paid path (`placeBoothOrderOnPixel`) remains in the library and tests but is no longer the booth's flow.
