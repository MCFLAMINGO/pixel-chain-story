#!/usr/bin/env bun
/**
 * Plain people doors — shop pay-when-dark + shine-in fingerprint.
 * Ordinary words on / and /doors. Lab only. No pixel init.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  digestArtifactFile,
  emptyOpsState,
  fileShineDomain,
  markStoreOriginDark,
  selfServeShineIn,
  shineInPlainThesis,
  tillIsActive,
} from "../src/lib/pixel/continuity-ops";
import { SHINE_DOOR, SHOP_DOOR } from "../src/lib/people-doors";

const ROOT = join(import.meta.dir, "..");
let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}

console.log("═══ PEOPLE DOORS (shop + shine-in) ═══\n");

const doors = readFileSync(join(ROOT, "src/routes/doors.tsx"), "utf8");
const billboard = readFileSync(join(ROOT, "src/components/pixel/BillboardScreen.tsx"), "utf8");
const shop = readFileSync(join(ROOT, "src/routes/shop.tsx"), "utf8");
const shine = readFileSync(join(ROOT, "src/routes/shine.tsx"), "utf8");
const home = readFileSync(join(ROOT, "src/routes/index.tsx"), "utf8");
const map = readFileSync(join(ROOT, "docs/DOORS.md"), "utf8");

check(SHOP_DOOR.cta === "Open the booth", "shop door has one primary button label");
check(SHINE_DOOR.cta === "Shine in", "shine-in door has one primary button label");
check(/keep your page/i.test(SHOP_DOOR.title), "shop door uses ordinary words");
check(/keep what you already have/i.test(SHINE_DOOR.title), "shine-in door uses ordinary words");
check(/receipt/i.test(SHOP_DOOR.line), "shop door names the receipt");
check(/fingerprint/i.test(SHINE_DOOR.line), "shine-in door names the fingerprint");
check(
  /lab only/i.test(SHOP_DOOR.honesty) && /lab only/i.test(SHINE_DOOR.honesty),
  "both doors stay lab",
);
check(
  !/pixel init/i.test(SHOP_DOOR.line + SHINE_DOOR.line + shine) &&
    (!/pixel init/i.test(shop) || /never run pixel init/i.test(shop)),
  "people doors do not offer pixel init",
);
check(
  !/DNS takeover|hosts the internet|production failover/i.test(shop + shine),
  "shop and shine stay inside claim bounds",
);

check(doors.includes("PEOPLE_FRONT_DOORS"), "/doors shows the two plain doors");
check(doors.includes('to: "/shop"') || doors.includes("to={d.to}"), "/doors links the shop door");
check(billboard.includes("PEOPLE_FRONT_DOORS"), "home field shows the two plain doors");
check(billboard.includes('"/shop"'), "home nav links the shop door");
check(home.includes("BillboardScreen"), "/ lands on the live field that now carries the doors");

check(shop.includes('createFileRoute("/shop")'), "/shop route exists");
check(shop.includes("SHOP_DOOR.cta") || shop.includes("Open the booth"), "/shop primary button");
check(shop.includes("/continuity/booth/$domain"), "/shop links the real booth");
check(shop.includes("markStoreOriginDark"), "/shop can show pay while the page is dark in lab");
check(shop.includes("seedMcFlamingoDemo"), "/shop reuses the existing shop shine-in");

check(shine.includes("selfServeShineIn"), "/shine reuses the existing handshake");
check(shine.includes("digestArtifactFile"), "/shine can fingerprint a file");
check(shine.includes("Fingerprint"), "/shine shows the fingerprint");
check(shine.includes('type="file"'), "/shine accepts a file");
check(!/pixel init/i.test(shine), "/shine does not offer pixel init");

check(map.includes("/shop"), "DOORS.md names the shop door");
check(map.includes("fingerprint") || map.includes("Fingerprint"), "DOORS.md names the fingerprint");

check(shineInPlainThesis().includes("fingerprint"), "plain thesis names the fingerprint");
check(shineInPlainThesis().includes("Lab:"), "plain thesis stays lab");

const fileDigest = await digestArtifactFile(new Blob(["keep this menu"]));
check(/^[0-9a-f]{128}$/i.test(fileDigest), "file fingerprint is sha512 hex");
check(fileShineDomain("Menu Card.pdf") === "file.menu-card.pdf", "file domain stays simple");

let state = emptyOpsState("People doors");
state = await selfServeShineIn(state, {
  name: "Menu card",
  domain: fileShineDomain("menu.txt"),
  originUrl: "https://file.menu.txt",
  artifactDigest: fileDigest,
});
check(state.stores[0]?.digest === fileDigest, "file shine-in keeps the file fingerprint");
check(state.stores[0]?.step === "live", "file shine-in uses the same go-live handshake");
check(state.stores[0]?.anchoredOnPixel, "file shine-in anchors on a lab tip");

state = markStoreOriginDark(state, state.stores[0]!.id);
check(state.stores[0]?.continuity?.state === "origin_dark", "lab can mark the page dark");
check(tillIsActive(state.stores[0]!), "till is ready while the page is dark");

if (failures > 0) {
  console.error(`\n═══ FAIL — ${failures} people-door check(s) ═══`);
  process.exit(1);
}
console.log("\n═══ PASS — shop booth + shine-in fingerprint ═══");
