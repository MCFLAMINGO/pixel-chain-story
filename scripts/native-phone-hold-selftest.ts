#!/usr/bin/env bun
/**
 * Native phone hold — Open, Join, Hold, Check.
 * App storage survives a close. Browser tab is not this hold.
 * bun run test:native-phone-hold
 */

import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  CROWNED_GENESIS_HASH,
  CROWNED_GENESIS_PREFIX,
  CROWNED_NETWORK_ID,
} from "../src/lib/pixel/crowned-genesis";
import type { LedgerPixel } from "../src/lib/pixel/chain";
import {
  NativePhoneHold,
  NATIVE_HOLD_CHAIN_FILE,
  NATIVE_HOLD_KEY_FILE,
  NATIVE_HOLD_WORDS,
  memoryHoldStore,
  nativePhoneHoldThesis,
  type NativeHoldStore,
} from "../src/lib/pixel/native-phone-hold";

const ROOT = join(import.meta.dir, "..");
let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}

function fsStore(dir: string): NativeHoldStore {
  return {
    async read(name) {
      const path = join(dir, name);
      if (!existsSync(path)) return null;
      return readFileSync(path, "utf8");
    },
    async write(name, contents) {
      await Bun.write(join(dir, name), contents);
    },
  };
}

console.log("═══ NATIVE PHONE HOLD ═══\n");

const fx = JSON.parse(readFileSync(join(ROOT, "fixtures/crowned-47.json"), "utf8")) as {
  networkId: number;
  pixels: LedgerPixel[];
  sequencers: Array<{ address: string; publicKey: string }>;
};

const thesis = nativePhoneHoldThesis();
check(
  NATIVE_HOLD_WORDS.join(" ") === "Open Join Hold Check",
  "door words are Open Join Hold Check",
);
check(/pays no PIX/i.test(thesis.pays), "joining pays no PIX");
check(/ceremony hash/i.test(thesis.genesis), "genesis stays the ceremony hash");
check(/not a production L1/i.test(thesis.lab), "lab claim stays inside PATH");
check(/AWS-proof/i.test(thesis.lab), "phone hold is not sold as AWS-proof mesh");
check(
  thesis.notThis.includes("a browser tab") && thesis.notThis.some((l) => /PWA/.test(l)),
  "thesis says a browser tab and a PWA are not this hold",
);
check(
  /not claimed until it is proved/i.test(thesis.iphoneClosed),
  "iPhone closed hold is not claimed",
);

const fixtureFetch: typeof fetch = async (input) => {
  const url = String(input);
  if (!url.includes("/sync")) return new Response("no", { status: 404 });
  return new Response(
    JSON.stringify({
      networkId: CROWNED_NETWORK_ID,
      genesisHash: CROWNED_GENESIS_HASH,
      pixels: fx.pixels,
      sequencers: fx.sequencers,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
};

const dir = mkdtempSync(join(tmpdir(), "pixel-native-hold-"));
const store = fsStore(dir);
const hold = new NativePhoneHold(store, {
  rpc: "https://native-hold.test",
  fetchImpl: fixtureFetch,
  checkAnchors: false,
});

let status = await hold.open();
check(status.step === "join", "Open leads to Join");
check(status.genesisPrefix === CROWNED_GENESIS_PREFIX, "Open shows the ceremony prefix");

status = await hold.join();
check(status.joined, "Join keeps the crowned Earth");
check(status.pixelCount === fx.pixels.length, "Join writes every pixel");
check(status.step === "hold", "after Join the next word is Hold");
check(existsSync(join(dir, NATIVE_HOLD_CHAIN_FILE)), "chain is kept in app storage");
const plain = JSON.parse(readFileSync(join(dir, NATIVE_HOLD_KEY_FILE), "utf8")) as {
  seed?: string;
};
check(typeof plain.seed === "string" && plain.seed.length === 64, "Join creates a node key");

status = await hold.hold("pixel-hold");
check(status.held, "Hold seals the node key");
const sealedRaw = readFileSync(join(dir, NATIVE_HOLD_KEY_FILE), "utf8");
const sealed = JSON.parse(sealedRaw) as { v?: number; seed?: string; sealedSeed?: unknown };
check(sealed.v === 2 && sealed.sealedSeed && !sealed.seed, "sealed key has no plaintext seed");
check(!sealedRaw.includes(plain.seed!), "sealed file does not contain the seed");

status = await hold.check();
check(status.checked && status.check?.ok, "Check replays the held copy");
check(status.check?.genesisPrefix === CROWNED_GENESIS_PREFIX, "Check reports the ceremony prefix");

const reopened = new NativePhoneHold(fsStore(dir), {
  rpc: "https://native-hold.test",
  fetchImpl: async () => new Response("offline", { status: 503 }),
  checkAnchors: false,
});
const afterClose = await reopened.status();
check(
  afterClose.joined && afterClose.held,
  "after close the phone still holds the chain and sealed key",
);
check(afterClose.pixelCount === fx.pixels.length, "after close every pixel is still there");
const afterCheck = await reopened.check();
check(afterCheck.checked && afterCheck.check?.ok, "Check works after the app is closed and opened");

const seed = await reopened.openSealedSeed("pixel-hold");
check(seed === plain.seed, "the sealed key opens with the passphrase");
let wrong = false;
try {
  await reopened.openSealedSeed("wrong-pass");
} catch {
  wrong = true;
}
check(wrong, "the wrong passphrase leaves the key sealed");

status = await reopened.join().then(
  () => reopened.status(),
  (e: Error) => {
    check(/Could not join|offline|503/i.test(e.message), "rejoin without a tip fails honestly");
    return reopened.status();
  },
);
check(status.joined, "failed rejoin does not drop the held copy");

if (process.env.PIXEL_NATIVE_HOLD_LIVE === "1") {
  const live = new NativePhoneHold(memoryHoldStore(), { checkAnchors: false });
  await live.open();
  const liveStatus = await live.join();
  check(liveStatus.joined, "Join can pull the live public tip");
  check(
    liveStatus.genesisPrefix === CROWNED_GENESIS_PREFIX,
    "live Join keeps the ceremony genesis",
  );
  const liveHold = await live.hold("pixel-hold");
  check(liveHold.held, "live Join can seal the node key");
  const liveCheck = await live.check();
  check(liveCheck.checked && liveCheck.check?.ok, "live copy passes Check");
}

const foreign = new NativePhoneHold(memoryHoldStore(), {
  rpc: "https://native-hold.test",
  fetchImpl: async () =>
    new Response(
      JSON.stringify({
        networkId: CROWNED_NETWORK_ID,
        pixels: [{ ...fx.pixels[0]!, hash: "ab".repeat(64) }, ...fx.pixels.slice(1)],
        sequencers: fx.sequencers,
      }),
      { status: 200 },
    ),
  checkAnchors: false,
});
await foreign.open();
let refused = false;
try {
  await foreign.join();
} catch (e) {
  refused = e instanceof Error && /refuse wrong Earth/.test(e.message);
}
check(refused, "Join refuses a tip that is not the crowned Earth");

const html = readFileSync(join(ROOT, "phone-hold/www/index.html"), "utf8");
const app = readFileSync(join(ROOT, "phone-hold/src/app.ts"), "utf8");
const android = readFileSync(
  join(ROOT, "phone-hold/android/app/src/main/java/app/pixel/hold/MainActivity.java"),
  "utf8",
);
const ios = readFileSync(join(ROOT, "phone-hold/ios/PixelHold/HoldWebView.swift"), "utf8");
const holdPage = readFileSync(join(ROOT, "src/routes/hold.tsx"), "utf8");
const browserPanel = readFileSync(join(ROOT, "src/components/pixel/PhoneHoldCheck.tsx"), "utf8");

check(html.includes(">Open<") && html.includes(">Join<"), "HTML door has Open and Join");
check(html.includes(">Hold<") && html.includes(">Check<"), "HTML door has Hold and Check");
check(
  !/if you have an iPhone|Android users|Apple vs/i.test(html + app),
  "door is not an Apple vs Android lesson",
);
check(/browser tab is not this hold/i.test(app), "opening the files in a browser is refused");
check(
  android.includes("getFilesDir") && android.includes("PixelHoldNative"),
  "Android keeps the hold in app storage",
);
check(
  ios.includes("documentDirectory") && ios.includes("pixelHold"),
  "iPhone uses the same native door",
);
check(holdPage.includes("PhoneHoldCheck"), "/hold still mounts the browser check");
check(holdPage.includes("hold-setup.zip"), "/hold still offers the laptop pack");
check(browserPanel.includes("Check the history"), "browser check buttons stay");
check(!/pixel init/i.test(html + app + holdPage), "phone hold does not offer pixel init");
check(!/serviceWorker|manifest.webmanifest/i.test(html), "phone hold is not a PWA");

const bundleProc = Bun.spawnSync({
  cmd: ["bun", "scripts/build-phone-hold-app.ts"],
  cwd: ROOT,
  stdout: "pipe",
  stderr: "pipe",
});
check(bundleProc.exitCode === 0, "phone hold bundle script succeeds");
const bundled = readFileSync(join(ROOT, "phone-hold/www/hold.js"), "utf8");
check(
  !/\bimport\.meta\b/.test(bundled),
  "phone bundle has no import.meta for a classic WebView script",
);
check(
  /typeof process !== "undefined"/.test(bundled) || /process=globalThis\.process/.test(bundled),
  "phone bundle does not assume Node process",
);
const bundle = await Bun.build({
  entrypoints: [join(ROOT, "phone-hold/src/app.ts")],
  target: "browser",
  format: "iife",
  banner: "var process=globalThis.process||{env:{}};",
  define: {
    "import.meta.env": "({})",
    "import.meta": "({ env: {} })",
  },
});
check(bundle.success, "native phone hold bundles without Bun on the phone");

console.log();
if (failures > 0) {
  console.error(`═══ FAIL — ${failures} ═══`);
  process.exit(1);
}
console.log("═══ PASS — phone hold can open, join, hold, and check ═══");
