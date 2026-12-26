#!/usr/bin/env bun
/**
 * Bundle the native phone hold door into phone-hold/www and Android assets.
 * The phone does not run Bun. This script is for builders.
 */

import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const www = join(ROOT, "phone-hold/www");
const androidAssets = join(ROOT, "phone-hold/android/app/src/main/assets");

mkdirSync(www, { recursive: true });
mkdirSync(androidAssets, { recursive: true });

const built = await Bun.build({
  entrypoints: [join(ROOT, "phone-hold/src/app.ts")],
  target: "browser",
  format: "iife",
  minify: false,
  banner: "var process=globalThis.process||{env:{}};",
  define: {
    "import.meta.env": "({})",
    "import.meta": "({ env: {} })",
  },
});

if (!built.success) {
  for (const log of built.logs) console.error(log);
  process.exit(1);
}

const js = await built.outputs[0]!.text();
writeFileSync(join(www, "hold.js"), js);
cpSync(join(www, "index.html"), join(androidAssets, "index.html"));
cpSync(join(www, "hold.js"), join(androidAssets, "hold.js"));

const html = readFileSync(join(www, "index.html"), "utf8");
if (
  !html.includes(">Open<") ||
  !html.includes(">Join<") ||
  !html.includes(">Hold<") ||
  !html.includes(">Check<")
) {
  throw new Error("phone hold HTML lost the four words");
}

console.log(`phone hold bundle ${js.length} bytes`);
