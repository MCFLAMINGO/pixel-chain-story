#!/usr/bin/env bun
/**
 * Phone hold check — join the crowned tip and replay history in ordinary code.
 * Does not claim a full node. bun run test:phone-hold
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  CROWNED_GENESIS_HASH,
  CROWNED_GENESIS_PREFIX,
  CROWNED_NETWORK_ID,
} from "../src/lib/pixel/crowned-genesis";
import { checkHeldCopy, fetchPublicTipCopy, phoneHoldThesis } from "../src/lib/pixel/phone-hold";
import type { LedgerPixel } from "../src/lib/pixel/chain";

const ROOT = join(import.meta.dir, "..");
let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}

console.log("═══ PHONE HOLD CHECK ═══\n");

const fx = JSON.parse(readFileSync(join(ROOT, "fixtures/crowned-47.json"), "utf8")) as {
  networkId: number;
  pixels: LedgerPixel[];
  sequencers: Array<{ address: string; publicKey: string }>;
};

const thesis = phoneHoldThesis();
check(
  thesis.laptopStill.some((line) => /full node/i.test(line)),
  "thesis names the laptop full node",
);
check(/does not pay PIX/i.test(thesis.pays), "joining pays no PIX");

const good = await checkHeldCopy(
  { networkId: fx.networkId, pixels: fx.pixels, sequencers: fx.sequencers },
  { checkAnchors: false },
);
check(good.ok, `crowned fixture passes the phone check${good.ok ? "" : ` — ${good.error}`}`);
check(good.genesisPrefix === CROWNED_GENESIS_PREFIX, "check reports the crowned prefix");
check(good.pixelCount === fx.pixels.length, "check counts every pixel");
check(
  good.items.every((row) => row.ok),
  "every named check passed on the fixture",
);

const tamperedPixels = fx.pixels.map((p, i) =>
  i === 3 ? { ...p, merkleRoot: "00".repeat(64) } : p,
);
const tampered = await checkHeldCopy(
  { networkId: fx.networkId, pixels: tamperedPixels, sequencers: fx.sequencers },
  { checkAnchors: false },
);
check(!tampered.ok, "a rewritten merkle root fails the phone check");

const foreign = await checkHeldCopy(
  {
    networkId: fx.networkId,
    pixels: fx.pixels.map((p, i) => (i === 0 ? { ...p, hash: "ab".repeat(64) } : p)),
    sequencers: fx.sequencers,
  },
  { checkAnchors: false },
);
check(!foreign.ok, "a look-alike genesis fails the phone check");

const wrongNet = await checkHeldCopy(
  { networkId: 1, pixels: fx.pixels, sequencers: fx.sequencers },
  { checkAnchors: false },
);
check(!wrongNet.ok, "the wrong network id fails the phone check");

const joined = await fetchPublicTipCopy({
  rpc: "https://phone-hold.test",
  fetchImpl: async (input) => {
    const url = String(input);
    if (!url.startsWith("https://phone-hold.test/sync")) {
      return new Response("no", { status: 404 });
    }
    return new Response(
      JSON.stringify({
        networkId: CROWNED_NETWORK_ID,
        genesisHash: CROWNED_GENESIS_HASH,
        pixels: fx.pixels,
        sequencers: fx.sequencers,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  },
});
check(joined.genesisHash === CROWNED_GENESIS_HASH, "join keeps the crowned genesis");
check(joined.pixels.length === fx.pixels.length, "join stores every pixel from /sync");

let refused = false;
try {
  await fetchPublicTipCopy({
    rpc: "https://phone-hold.test",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          networkId: CROWNED_NETWORK_ID,
          pixels: [{ ...fx.pixels[0]!, hash: "cd".repeat(64) }, ...fx.pixels.slice(1)],
          sequencers: fx.sequencers,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
  });
} catch (e) {
  refused = e instanceof Error && /refuse wrong Earth/.test(e.message);
}
check(refused, "join refuses a tip that is not the crowned Earth");

const hold = readFileSync(join(ROOT, "src/routes/hold.tsx"), "utf8");
const panel = readFileSync(join(ROOT, "src/components/pixel/PhoneHoldCheck.tsx"), "utf8");
const wallet = readFileSync(join(ROOT, "src/routes/wallet.tsx"), "utf8");
const note = readFileSync(join(ROOT, "docs/demos/friend-hold.md"), "utf8");

check(hold.includes("PhoneHoldCheck"), "/hold mounts the phone check");
check(panel.includes("Join the public tip"), "phone buttons include Join the public tip");
check(panel.includes("Check the history"), "phone buttons include Check the history");
check(/>\s*Open\s*</.test(panel), "phone buttons include Open");
check(/not a full node/i.test(panel), "phone copy says it is not a full node");
check(/still needs a laptop/i.test(panel), "phone copy says what still needs a laptop");
check(/does not pay PIX/i.test(thesis.pays), "phone copy keeps honest reward");
check(panel.includes("thesis.pays"), "phone Open screen shows the reward sentence");
check(!/pixel init/i.test(hold + panel), "phone hold does not offer pixel init");
check(hold.includes("hold-setup.zip"), "/hold still offers the laptop pack");
check(/Open wallet to pay/.test(panel), "pay stays on the wallet");
check(/Check history/.test(wallet), "wallet links the phone check");
check(/This wallet is for pay/.test(wallet), "wallet stays the pay path in ordinary words");
check(
  /phone/i.test(note) && /Check the history/.test(note),
  "friend note describes the phone buttons",
);
check(!/Phone = wallet only/i.test(note), "friend note no longer says the phone is wallet only");

console.log();
if (failures > 0) {
  console.error(`═══ FAIL — ${failures} ═══`);
  process.exit(1);
}
console.log("═══ PASS — phone can join and check the one Earth ═══");
