/**
 * Where a phone keeps the joined copy for the hold check.
 *
 * Separate from the wallet seed and from the quieter wallet picture. Losing this
 * copy is survivable; mixing it with keys is not.
 */

import type { PhoneHoldCopy } from "./phone-hold";

export const PHONE_HOLD_IDB_NAME = "pixel.phone.hold";
export const PHONE_HOLD_IDB_STORE = "copy";
export const PHONE_HOLD_IDB_KEY = "held";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(PHONE_HOLD_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PHONE_HOLD_IDB_STORE)) {
        db.createObjectStore(PHONE_HOLD_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("phone hold idb open failed"));
  });
}

export async function loadPhoneHoldCopy(): Promise<PhoneHoldCopy | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHONE_HOLD_IDB_STORE, "readonly");
    const req = tx.objectStore(PHONE_HOLD_IDB_STORE).get(PHONE_HOLD_IDB_KEY);
    req.onsuccess = () => {
      const v = req.result as PhoneHoldCopy | undefined;
      resolve(v && Array.isArray(v.pixels) ? v : null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function savePhoneHoldCopy(copy: PhoneHoldCopy): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHONE_HOLD_IDB_STORE, "readwrite");
    tx.objectStore(PHONE_HOLD_IDB_STORE).put(copy, PHONE_HOLD_IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("phone hold write failed"));
    tx.onabort = () => reject(tx.error ?? new Error("phone hold write aborted"));
  });
}

export async function clearPhoneHoldCopy(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHONE_HOLD_IDB_STORE, "readwrite");
    tx.objectStore(PHONE_HOLD_IDB_STORE).delete(PHONE_HOLD_IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
