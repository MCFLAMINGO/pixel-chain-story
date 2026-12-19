/**
 * Browser-safe tip mirror metadata and built-in discovery defaults.
 *
 * Filesystem-backed loading belongs in `tip-mirrors.ts`; browser callers can
 * use this module without pulling Node built-ins into their module graph.
 */

import {
  CROWNED_GENESIS_HASH,
  CROWNED_NETWORK_ID,
  PUBLIC_TIP_RPC_DEFAULT,
} from "./crowned-genesis";

export interface TipMirrorEntry {
  id: string;
  rpc: string;
  role?: "primary" | "mirror" | "archive";
  note?: string;
}

export interface TipMirrorsFile {
  networkId: number;
  genesisHash: string;
  genesisPrefix?: string;
  mirrors: TipMirrorEntry[];
  gossipSeeds?: string[];
}

/** Built-in fallback when the file is unavailable — still one entry, but typed. */
export function builtinTipMirrors(): TipMirrorsFile {
  return {
    networkId: CROWNED_NETWORK_ID,
    genesisHash: CROWNED_GENESIS_HASH,
    genesisPrefix: "f1d193f62d54e982",
    mirrors: [
      {
        id: "railway-primary",
        rpc: PUBLIC_TIP_RPC_DEFAULT,
        role: "primary",
      },
    ],
    gossipSeeds: [],
  };
}
