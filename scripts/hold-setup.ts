#!/usr/bin/env bun
/**
 * Local button setup — hold a verified copy of the one crowned Earth.
 *
 *   bun run hold
 *   bun run hold -- --datadir ./pixel-data --port 8788
 *
 * Screens: Open → Join the public tip → Check every pixel → Seal the key → Done.
 * Commands stay underneath: join --public-tip --require-crowned, verify:crowned, key seal.
 * Never a new Earth. Datadir is the holder's. No operator copy, no secret copy.
 */

import { spawn } from "bun";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
  CROWNED_GENESIS_PREFIX,
  CROWNED_NETWORK_ID,
  isCrownedGenesisHash,
} from "../src/lib/pixel/crowned-genesis";
import { identityAtRest } from "../src/node/store";
import { NODE_PASSPHRASE_MIN_LENGTH } from "../src/node/key-seal";

const ROOT = resolve(import.meta.dir, "..");
const HTML_PATH = join(import.meta.dir, "hold-setup.html");

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1]!.startsWith("--")) {
    return process.argv[i + 1];
  }
  return fallback;
}

const datadir = resolve(ROOT, arg("datadir", process.env.PIXEL_HOLD_DATADIR ?? "./pixel-data")!);
const port = Number(arg("port", process.env.PIXEL_HOLD_PORT ?? "8788"));
const host = "127.0.0.1";

type Step = "open" | "join" | "check" | "seal" | "done";

interface HoldStatus {
  step: Step;
  genesisPrefix: string;
  datadir: string;
  opened: boolean;
  joined: boolean;
  checked: boolean;
  sealed: boolean;
  note: string;
  error: string;
  networkId: number;
}

let opened = false;
let checked = false;
let busy = false;
let lastError = "";
let lastNote = "";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function localOnly(req: Request): boolean {
  const url = new URL(req.url);
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const o = new URL(origin);
    return o.hostname === "127.0.0.1" || o.hostname === "localhost";
  } catch {
    return false;
  }
}

async function readLocalCopy(): Promise<{
  joined: boolean;
  genesisPrefix: string;
  networkId: number;
}> {
  try {
    const raw = JSON.parse(await readFile(join(datadir, "chain.json"), "utf8")) as {
      pixels?: Array<{ hash?: string }>;
      networkId?: number;
    };
    const hash = raw.pixels?.[0]?.hash ?? "";
    const networkId = raw.networkId ?? 0;
    const joined = isCrownedGenesisHash(hash) && networkId === CROWNED_NETWORK_ID;
    return {
      joined,
      genesisPrefix: hash ? hash.slice(0, 16) : CROWNED_GENESIS_PREFIX,
      networkId,
    };
  } catch {
    return { joined: false, genesisPrefix: CROWNED_GENESIS_PREFIX, networkId: CROWNED_NETWORK_ID };
  }
}

async function status(): Promise<HoldStatus> {
  const copy = await readLocalCopy();
  const at = await identityAtRest(datadir);
  const sealed = at === "sealed";
  let step: Step = "open";
  if (opened || copy.joined || sealed) step = "join";
  if (copy.joined) step = "check";
  if (copy.joined && checked) step = "seal";
  if (copy.joined && checked && sealed) step = "done";
  if (!opened && !copy.joined) step = "open";
  return {
    step,
    genesisPrefix: copy.genesisPrefix,
    datadir,
    opened,
    joined: copy.joined,
    checked,
    sealed,
    note: lastNote,
    error: lastError,
    networkId: copy.networkId,
  };
}

async function runCmd(
  cmd: string[],
  extraEnv?: Record<string, string>,
): Promise<{ code: number; out: string }> {
  const proc = spawn({
    cmd,
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, ...extraEnv },
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code: code ?? 1, out: `${stdout}${stderr}`.trim() };
}

function refuseForeignDatadir(): void {
  const normalized = datadir.replace(/\\/g, "/");
  if (/(^|\/)(data\/tip|data\/operator|pixel-tip)(\/|$)/i.test(normalized)) {
    throw new Error("This setup writes your own folder. It does not open an operator datadir.");
  }
}

async function withBusy<T>(fn: () => Promise<T>): Promise<T> {
  if (busy) throw new Error("A step is already running. Wait for it to finish.");
  busy = true;
  lastError = "";
  try {
    return await fn();
  } finally {
    busy = false;
  }
}

async function doOpen(): Promise<HoldStatus> {
  refuseForeignDatadir();
  await mkdir(datadir, { recursive: true });
  opened = true;
  lastNote = `Folder ready: ${datadir}`;
  return status();
}

async function doJoin(): Promise<HoldStatus> {
  refuseForeignDatadir();
  if (!opened) opened = true;
  await mkdir(datadir, { recursive: true });
  const result = await runCmd([
    "bun",
    "run",
    "pixel",
    "--",
    "join",
    "--public-tip",
    "--require-crowned",
    "--datadir",
    datadir,
  ]);
  if (result.code !== 0) {
    lastError = result.out || "Join failed.";
    throw new Error(lastError);
  }
  const copy = await readLocalCopy();
  if (!copy.joined) {
    lastError = `Join finished, but this copy is not genesis ${CROWNED_GENESIS_PREFIX}.`;
    throw new Error(lastError);
  }
  lastNote = `Joined. Genesis ${copy.genesisPrefix}. Read that prefix back.`;
  return status();
}

async function doCheck(): Promise<HoldStatus> {
  const copy = await readLocalCopy();
  if (!copy.joined) throw new Error("Join the public tip first.");
  const result = await runCmd(["bun", "run", "verify:crowned"]);
  if (result.code !== 0) {
    lastError = result.out || "Check failed.";
    throw new Error(lastError);
  }
  if (!isCrownedGenesisHash(copy.genesisPrefix)) {
    lastError = `Local copy genesis is ${copy.genesisPrefix}, not ${CROWNED_GENESIS_PREFIX}.`;
    throw new Error(lastError);
  }
  checked = true;
  lastNote = `Every pixel checked. Genesis ${copy.genesisPrefix}.`;
  return status();
}

async function doSeal(passphrase: string): Promise<HoldStatus> {
  const copy = await readLocalCopy();
  if (!copy.joined) throw new Error("Join the public tip first.");
  if (!checked) throw new Error("Check every pixel first.");
  const trimmed = passphrase.normalize("NFKC").trim();
  if (trimmed.length < NODE_PASSPHRASE_MIN_LENGTH) {
    throw new Error(`Passphrase must be at least ${NODE_PASSPHRASE_MIN_LENGTH} characters.`);
  }
  const at = await identityAtRest(datadir);
  if (at === "sealed") {
    lastNote = "Key already sealed.";
    return status();
  }
  if (at === null) throw new Error("No key in this folder yet. Join first.");
  const result = await runCmd(["bun", "run", "pixel", "--", "key", "seal", "--datadir", datadir], {
    PIXEL_KEY_PASSPHRASE: trimmed,
  });
  if (result.code !== 0) {
    lastError = result.out.replaceAll(trimmed, "[passphrase]") || "Seal failed.";
    throw new Error(lastError);
  }
  const now = await identityAtRest(datadir);
  if (now !== "sealed") throw new Error("Seal did not take effect.");
  lastNote = "Key sealed. Keep the passphrase somewhere you will still have it.";
  return status();
}

if (!existsSync(HTML_PATH)) {
  console.error(`Missing ${HTML_PATH}`);
  process.exit(1);
}

const html = readFileSync(HTML_PATH, "utf8");

const server = Bun.serve({
  hostname: host,
  port,
  async fetch(req) {
    if (!localOnly(req)) return json({ error: "local setup only" }, 403);
    const url = new URL(req.url);
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (req.method === "GET" && url.pathname === "/api/status") {
      return json(await status());
    }
    if (req.method === "POST" && url.pathname.startsWith("/api/")) {
      try {
        const action = url.pathname.slice("/api/".length);
        const body = (await req.json().catch(() => ({}))) as { passphrase?: string };
        const next = await withBusy(async () => {
          if (action === "open") return doOpen();
          if (action === "join") return doJoin();
          if (action === "check") return doCheck();
          if (action === "seal") return doSeal(String(body.passphrase ?? ""));
          throw new Error("Unknown step");
        });
        return json(next);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        lastError = message;
        return json({ ...(await status()), error: message }, 400);
      }
    }
    return json({ error: "not found" }, 404);
  },
});

const url = `http://${host}:${server.port}/`;
console.log("PIXEL — hold a verified copy");
console.log(`Open ${url}`);
console.log(`Genesis ${CROWNED_GENESIS_PREFIX}`);
console.log(`Folder ${datadir}`);
console.log("Phone hold and send: /wallet. This setup joins the one crowned Earth.");

if (!process.env.PIXEL_HOLD_NO_OPEN) {
  const opener =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["cmd", "/c", "start", url]
        : ["xdg-open", url];
  try {
    spawn({ cmd: opener, stdout: "ignore", stderr: "ignore" });
  } catch {
    // Headless boxes still print the URL.
  }
}
