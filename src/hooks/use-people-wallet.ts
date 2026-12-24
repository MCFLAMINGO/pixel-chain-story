import { useCallback, useEffect, useRef, useState } from "react";
import {
  PEOPLE_WALLET_IDLE_LOCK_MS,
  claimTipFaucet,
  clearPeopleWalletBlob,
  enableDeviceUnlock,
  exportPeopleWalletBackup,
  fetchTipBalance,
  forgeAndPersistPeopleWallet,
  importPeopleWalletBackup,
  isPinSealedBlob,
  disableDeviceUnlock,
  exportPeopleWallet,
  importPeopleWallet,
  loadPeopleWalletResult,
  loadPeopleWalletBlobAsync,
  payFaceFromBlob,
  payOnSharedTip,
  unlockStoredPeopleWallet,
  unlockStoredPeopleWalletWithDevice,
  type PayFace,
} from "@/lib/pixel/people-wallet";
import type { TipMarkReceipt } from "@/lib/pixel/tip-mark";
import type { UnlockedSource } from "@/lib/pixel/custody";
import { defaultPixelRpc } from "@/lib/pixel-rpc";
import {
  shineInForPhoneWallet,
  shineInViaLockTx,
  type WalletBridgeAsset,
} from "@/lib/pixel/wallet-bridge";
import { CROWNED_GENESIS_PREFIX, isCrownedGenesisHash } from "@/lib/pixel/crowned-genesis";
import { webAuthnPrfSupported } from "@/lib/pixel/people-wallet-webauthn";

export type TipBridgeEvm = {
  chainKey: string;
  chainName: string;
  chainId: number;
  lock: string;
  usdc: string | null;
  explorerTxBase: string;
  nativeSymbol: string;
};

/** @deprecated use TipBridgeEvm */
export type TipBridgeSepolia = TipBridgeEvm;

export type BridgeReceipt = {
  plane: "shared_tip" | "lab_local";
  pixCredited: number;
  tipIndex: number;
  balance: number;
  summary: string;
  canvasId: string | null;
  asset: WalletBridgeAsset;
  humanUsd: number;
  lockTx?: string;
  lab?: boolean;
  /** Short commit prefix for a later re-check. Vault / seed never shown. */
  gateCommit?: string;
};

/**
 * Browser people wallet — PIN-sealed + IndexedDB + idle lock + optional WebAuthn.
 */
export function usePeopleWallet(rpcOverride?: string) {
  const rpc = rpcOverride ?? defaultPixelRpc();
  const [payFace, setPayFace] = useState<PayFace | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [tipIndex, setTipIndex] = useState<number | undefined>();
  const [unlocked, setUnlocked] = useState(false);
  const [session, setSession] = useState<UnlockedSource | null>(null);
  const [seed, setSeed] = useState<Uint8Array | null>(null);
  const [lastPay, setLastPay] = useState<TipMarkReceipt | null>(null);
  const [lastBridge, setLastBridge] = useState<BridgeReceipt | null>(null);
  const [tipBridgeLab, setTipBridgeLab] = useState<boolean | null>(null);
  const [tipBridgeEvm, setTipBridgeEvm] = useState<TipBridgeEvm | null>(null);
  const [tipFaucet, setTipFaucet] = useState<boolean | null>(null);
  const [crownedTip, setCrownedTip] = useState<boolean | null>(null);
  /**
   * What the configured tip actually is. These were previously conflated into
   * crownedTip=null, so "no tip", "cannot reach the tip" and "this is a
   * different Earth" all rendered the same and none of them stopped a payment.
   */
  const [tipStatus, setTipStatus] = useState<
    "unset" | "checking" | "unreachable" | "wrong-earth" | "crowned"
  >("checking");
  const [faucetNote, setFaucetNote] = useState<string | null>(null);
  const [needsPinUpgrade, setNeedsPinUpgrade] = useState(false);
  const [pinSealed, setPinSealed] = useState(false);
  const [deviceUnlockOn, setDeviceUnlockOn] = useState(false);
  /** Set when storage could not be read — distinct from having no wallet. */
  const [storageError, setStorageError] = useState<string | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const payInFlight = useRef(false);

  const lock = useCallback(() => {
    setUnlocked(false);
    setSession(null);
    setSeed(null);
  }, []);

  const bumpIdle = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => lock(), PEOPLE_WALLET_IDLE_LOCK_MS);
  }, [lock]);

  useEffect(() => {
    if (!unlocked) {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      return;
    }
    bumpIdle();
    const onAct = () => bumpIdle();
    window.addEventListener("pointerdown", onAct);
    window.addEventListener("keydown", onAct);
    return () => {
      window.removeEventListener("pointerdown", onAct);
      window.removeEventListener("keydown", onAct);
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [unlocked, bumpIdle]);

  const refreshBalance = useCallback(
    async (address: string) => {
      if (!rpc) {
        setBalance(null);
        setTipIndex(undefined);
        setTipBridgeLab(null);
        setTipBridgeEvm(null);
        setTipFaucet(null);
        setCrownedTip(null);
        setTipStatus("unset");
        return;
      }
      const tip = await fetchTipBalance(rpc, address);
      if (!tip) {
        // A tip that cannot be read is not a tip with no money in it.
        setBalance(null);
        setTipStatus("unreachable");
        return;
      }
      setBalance(tip.amount);
      setTipIndex(tip.tipIndex);
      try {
        const h = await fetch(`${rpc.replace(/\/$/, "")}/health`);
        if (h.ok) {
          const j = (await h.json()) as {
            bridgeLab?: boolean;
            faucet?: boolean;
            genesisHash?: string;
            bridgeEvm?: TipBridgeEvm | null;
            bridgeSepolia?: TipBridgeEvm | null;
          };
          setTipBridgeLab(Boolean(j.bridgeLab));
          setTipBridgeEvm(j.bridgeEvm ?? j.bridgeSepolia ?? null);
          setTipFaucet(Boolean(j.faucet ?? j.bridgeLab));
          const crowned = isCrownedGenesisHash(j.genesisHash);
          setCrownedTip(crowned);
          setTipStatus(crowned ? "crowned" : "wrong-earth");
        } else {
          setTipStatus("unreachable");
        }
      } catch {
        setTipBridgeLab(null);
        setTipBridgeEvm(null);
        setTipFaucet(null);
        setCrownedTip(null);
        setTipStatus("unreachable");
      }
    },
    [rpc],
  );

  useEffect(() => {
    void (async () => {
      const res = await loadPeopleWalletResult();
      // Never let a failed read look like an empty device — that is what invites
      // a second identity to be forged over the top of a first.
      setStorageError(res.status === "unreadable" ? res.reason : null);
      const blob = res.status === "found" ? res.blob : null;
      if (blob) {
        setPayFace(payFaceFromBlob(blob));
        setPinSealed(isPinSealedBlob(blob));
        setNeedsPinUpgrade(blob.v === 1);
        setDeviceUnlockOn(blob.v === 2 && !!blob.webauthn);
        void refreshBalance(payFaceFromBlob(blob).address);
      }
      setReady(true);
    })();
  }, [refreshBalance]);

  /** Keep Hold balance / tip # live — recipient shouldn't need Refresh. */
  useEffect(() => {
    if (!rpc || !payFace) return;
    const id = window.setInterval(() => {
      void refreshBalance(payFace.address);
    }, 4000);
    return () => window.clearInterval(id);
  }, [rpc, payFace, refreshBalance]);

  const forge = useCallback(
    async (localId: string, pin: string) => {
      setBusy(true);
      setError(null);
      try {
        const {
          payFace: face,
          unlocked: u,
          seed: s,
        } = await forgeAndPersistPeopleWallet(localId.trim() || "you", pin);
        setPayFace(face);
        setSession(u);
        setSeed(s);
        setUnlocked(true);
        setPinSealed(true);
        setNeedsPinUpgrade(false);
        setDeviceUnlockOn(false);
        await refreshBalance(face.address);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Forge failed");
      } finally {
        setBusy(false);
      }
    },
    [refreshBalance],
  );

  const unlock = useCallback(
    async (pin: string) => {
      setBusy(true);
      setError(null);
      try {
        const r = await unlockStoredPeopleWallet(pin);
        if (!r) {
          setError("No wallet on this device");
          return;
        }
        setPayFace(r.payFace);
        setSession(r.unlocked);
        setSeed(r.seed);
        setUnlocked(true);
        setPinSealed(true);
        await refreshBalance(r.payFace.address);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unlock failed");
        lock();
      } finally {
        setBusy(false);
      }
    },
    [refreshBalance, lock],
  );

  /**
   * Sealed, portable copy. Requires an unlocked session: the blob is only as
   * strong as the PIN that seals it, so handing one out should at least prove
   * the holder knows that PIN.
   */
  const turnOffDeviceUnlock = useCallback(async () => {
    await disableDeviceUnlock();
    setDeviceUnlockOn(false);
  }, []);

  const exportWallet = useCallback(async () => {
    if (!unlocked) throw new Error("Unlock with your PIN before exporting");
    const text = await exportPeopleWallet();
    if (!text) throw new Error("No wallet on this device to export");
    return text;
  }, [unlocked]);

  const importWallet = useCallback(
    async (text: string, opts?: { replaceDifferent?: boolean }) => {
      setBusy(true);
      setError(null);
      try {
        const res = await importPeopleWallet(text, opts);
        const loaded = await loadPeopleWalletResult();
        if (loaded.status === "found") {
          setPayFace(payFaceFromBlob(loaded.blob));
          setPinSealed(isPinSealedBlob(loaded.blob));
          setDeviceUnlockOn(loaded.blob.v === 2 && !!loaded.blob.webauthn);
          setStorageError(null);
          await refreshBalance(payFaceFromBlob(loaded.blob).address);
        }
        return res;
      } finally {
        setBusy(false);
      }
    },
    [refreshBalance],
  );

  const unlockDevice = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await unlockStoredPeopleWalletWithDevice();
      if (!r) {
        setError("No wallet on this device");
        return;
      }
      setPayFace(r.payFace);
      setSession(r.unlocked);
      setSeed(r.seed);
      setUnlocked(true);
      setDeviceUnlockOn(true);
      await refreshBalance(r.payFace.address);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Device unlock failed");
      lock();
    } finally {
      setBusy(false);
    }
  }, [refreshBalance, lock]);

  const enableBiometric = useCallback(async () => {
    if (!seed || !payFace) throw new Error("Unlock with PIN first");
    setBusy(true);
    setError(null);
    try {
      await enableDeviceUnlock({
        seed,
        address: payFace.address,
        localId: payFace.localId,
      });
      setDeviceUnlockOn(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not enable device unlock");
      throw e;
    } finally {
      setBusy(false);
    }
  }, [seed, payFace]);

  const exportBackup = useCallback(() => {
    const json = exportPeopleWalletBackup();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pixel-wallet-backup-${payFace?.address.slice(0, 10) ?? "hold"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [payFace]);

  const importBackup = useCallback(
    async (json: string, pin: string) => {
      setBusy(true);
      setError(null);
      try {
        const face = await importPeopleWalletBackup(json, pin);
        setPayFace(face);
        setPinSealed(true);
        setNeedsPinUpgrade(false);
        lock();
        await refreshBalance(face.address);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Import failed");
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [lock, refreshBalance],
  );

  const pay = useCallback(
    async (toAddress: string, amount: number, note?: string) => {
      if (!rpc) throw new Error("No tip RPC — open with ?rpc= or set VITE_PIXEL_RPC");
      if (!session) throw new Error("Unlock with PIN first — vault stays sealed");
      if (payInFlight.current) throw new Error("Already sending — wait for tip settle");
      payInFlight.current = true;
      setBusy(true);
      setError(null);
      setLastPay(null);
      bumpIdle();
      try {
        const { tipMark } = await payOnSharedTip({
          rpc,
          unlocked: session,
          toAddress,
          amount,
          note,
        });
        setLastPay(tipMark);
        // Tip can race the first balance read — nudge twice.
        await refreshBalance(session.keypair.address);
        await new Promise((r) => setTimeout(r, 400));
        await refreshBalance(session.keypair.address);
        return tipMark;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Pay failed";
        setError(msg);
        throw e;
      } finally {
        payInFlight.current = false;
        setBusy(false);
      }
    },
    [rpc, session, refreshBalance, bumpIdle],
  );

  const faucet = useCallback(async () => {
    if (!rpc) throw new Error("No tip RPC");
    if (!payFace) throw new Error("Forge a wallet first");
    setBusy(true);
    setError(null);
    setFaucetNote(null);
    try {
      const out = await claimTipFaucet({ rpc, address: payFace.address });
      setFaucetNote(out.summary);
      await refreshBalance(payFace.address);
      return out;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Faucet failed";
      setError(msg);
      throw e;
    } finally {
      setBusy(false);
    }
  }, [rpc, payFace, refreshBalance]);

  const bridgeIn = useCallback(
    async (asset: WalletBridgeAsset, humanUsd: number) => {
      if (!payFace) throw new Error("Forge a wallet first");
      setBusy(true);
      setError(null);
      setLastBridge(null);
      try {
        const res = await shineInForPhoneWallet({
          rpc,
          asset,
          humanUsd,
          ownerAddress: payFace.address,
          ownerLocalId: payFace.localId,
        });
        const receipt: BridgeReceipt = {
          plane: res.plane,
          pixCredited: res.pixCredited,
          tipIndex: res.tipIndex,
          balance: res.balance,
          summary: res.summary,
          canvasId: res.canvasId,
          asset,
          humanUsd,
          lab: res.lab,
          lockTx: res.lockTx,
          gateCommit: res.mldsaGateReceipt?.commit ?? res.tipMark?.mldsaGateReceipt?.commit,
        };
        setLastBridge(receipt);
        if (res.plane === "shared_tip") {
          await refreshBalance(payFace.address);
        }
        return receipt;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Bridge failed";
        setError(msg);
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [payFace, rpc, refreshBalance],
  );

  /** Verified eth lock tx → tip PIX (Sepolia path). */
  const bridgeFromLockTx = useCallback(
    async (txHash: string) => {
      if (!payFace) throw new Error("Forge a wallet first");
      if (!rpc) throw new Error("Connect tip RPC");
      setBusy(true);
      setError(null);
      setLastBridge(null);
      try {
        const res = await shineInViaLockTx({
          rpc,
          txHash,
          ownerAddress: payFace.address,
          ownerLocalId: payFace.localId,
        });
        const receipt: BridgeReceipt = {
          plane: "shared_tip",
          pixCredited: res.pixCredited,
          tipIndex: res.tipIndex,
          balance: res.balance,
          summary: res.summary,
          canvasId: res.canvasId,
          asset: "USDC",
          humanUsd: res.humanUsd ?? 0,
          lockTx: res.lockTx ?? txHash,
          lab: false,
          gateCommit: res.mldsaGateReceipt?.commit ?? res.tipMark?.mldsaGateReceipt?.commit,
        };
        setLastBridge(receipt);
        await refreshBalance(payFace.address);
        return receipt;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Lock bridge failed";
        setError(msg);
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [payFace, rpc, refreshBalance],
  );

  const clear = useCallback(() => {
    clearPeopleWalletBlob();
    setPayFace(null);
    setBalance(null);
    setTipIndex(undefined);
    lock();
    setLastPay(null);
    setLastBridge(null);
    setFaucetNote(null);
    setNeedsPinUpgrade(false);
    setPinSealed(false);
    setDeviceUnlockOn(false);
    setError(null);
  }, [lock]);

  return {
    ready,
    busy,
    error,
    payFace,
    balance,
    tipIndex,
    unlocked,
    lastPay,
    lastBridge,
    tipBridgeLab,
    tipBridgeEvm,
    /** @deprecated alias */
    tipBridgeSepolia: tipBridgeEvm,
    tipFaucet,
    crownedTip,
    storageError,
    exportWallet,
    turnOffDeviceUnlock,
    importWallet,
    tipStatus,
    /** Anything that moves value is refused unless the tip is the crowned Earth. */
    canTransact: tipStatus === "crowned",
    crownedPrefix: CROWNED_GENESIS_PREFIX,
    faucetNote,
    needsPinUpgrade,
    pinSealed,
    deviceUnlockOn,
    webAuthnAvailable: webAuthnPrfSupported(),
    rpc: rpc ?? null,
    forge,
    unlock,
    unlockDevice,
    enableBiometric,
    exportBackup,
    importBackup,
    lock,
    pay,
    faucet,
    bridgeIn,
    bridgeFromLockTx,
    clear,
    refresh: payFace ? () => refreshBalance(payFace.address) : async () => {},
  };
}
