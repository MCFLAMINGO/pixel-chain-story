/**
 * Frozen pix_protocolInfo badges — gates + quantum + transport.
 * People curl a tip, then compare. No network in this helper.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { handlePixelRpc } from "../src/lib/pixel/rpc";
import { quantumStatus } from "../src/lib/pixel/scheme";
import { transportStatus } from "../src/lib/pixel/transport-kem";

export const PROTOCOL_INFO_FIXTURE = "fixtures/protocol-info-v1.json";

export interface ProtocolInfoBadges {
  version: number;
  method: "pix_protocolInfo";
  note: string;
  gates: string[];
  quantum: ReturnType<typeof quantumStatus>;
  transport: ReturnType<typeof transportStatus>;
}

export interface BadgeTriple {
  gates: unknown;
  quantum: unknown;
  transport: unknown;
}

const FIXTURE_NOTE =
  "Frozen pix_protocolInfo badges (gates + quantum + transport). Curl a tip, then compare. Product default is sealed gossip. Not a TLS replacement. Not an audit report.";

/** Product-default badges: ignore debug plaintext escape so the fixture stays stable. */
export function withProductDefaultTransport<T>(fn: () => T): T {
  const kem = process.env.PIXEL_TRANSPORT_KEM;
  const plain = process.env.PIXEL_TRANSPORT_PLAINTEXT;
  delete process.env.PIXEL_TRANSPORT_KEM;
  delete process.env.PIXEL_TRANSPORT_PLAINTEXT;
  try {
    return fn();
  } finally {
    if (kem !== undefined) process.env.PIXEL_TRANSPORT_KEM = kem;
    else delete process.env.PIXEL_TRANSPORT_KEM;
    if (plain !== undefined) process.env.PIXEL_TRANSPORT_PLAINTEXT = plain;
    else delete process.env.PIXEL_TRANSPORT_PLAINTEXT;
  }
}

export async function snapshotProtocolInfoBadges(): Promise<ProtocolInfoBadges> {
  return withProductDefaultTransport(async () => {
    const res = await handlePixelRpc(
      { chain: {} as never, networkId: 0, clientVersion: "pixel-people-verify-quantum" },
      { jsonrpc: "2.0", id: 1, method: "pix_protocolInfo", params: [] },
    );
    if ("error" in res) {
      throw new Error(`pix_protocolInfo failed: ${res.error.message}`);
    }
    const result = res.result as {
      gates: string[];
      quantum: ReturnType<typeof quantumStatus>;
      transport: ReturnType<typeof transportStatus>;
    };
    return {
      version: 1,
      method: "pix_protocolInfo",
      note: FIXTURE_NOTE,
      gates: result.gates,
      quantum: result.quantum,
      transport: result.transport,
    };
  });
}

export function loadProtocolInfoFixture(root: string): ProtocolInfoBadges {
  const raw = JSON.parse(
    readFileSync(join(root, PROTOCOL_INFO_FIXTURE), "utf8"),
  ) as ProtocolInfoBadges;
  if (raw.version !== 1)
    throw new Error(`protocol-info fixture version ${raw.version} — expected 1`);
  if (raw.method !== "pix_protocolInfo") throw new Error("fixture method must be pix_protocolInfo");
  if (!Array.isArray(raw.gates) || !raw.quantum || !raw.transport) {
    throw new Error("fixture must carry gates + quantum + transport");
  }
  return raw;
}

export function badgesFromUnknown(raw: unknown): BadgeTriple {
  if (!raw || typeof raw !== "object") throw new Error("compare file is not a JSON object");
  const obj = raw as Record<string, unknown>;
  const body =
    obj.result && typeof obj.result === "object"
      ? (obj.result as Record<string, unknown>)
      : obj.result === undefined && obj.gates
        ? obj
        : obj.gates
          ? obj
          : obj;
  const src = (body.gates ? body : obj) as Record<string, unknown>;
  if (!src.gates || !src.quantum || !src.transport) {
    throw new Error("compare file must include gates, quantum, and transport (pix_protocolInfo)");
  }
  return { gates: src.gates, quantum: src.quantum, transport: src.transport };
}

export function badgesEqual(a: BadgeTriple, b: BadgeTriple): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function badgeTriple(src: ProtocolInfoBadges | BadgeTriple): BadgeTriple {
  return { gates: src.gates, quantum: src.quantum, transport: src.transport };
}
