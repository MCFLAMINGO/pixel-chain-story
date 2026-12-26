/**
 * One people door for every phone. Same words: Open, Join, Hold, Check.
 * A browser tab is not this hold — the native bridge must be present.
 */

import { CROWNED_GENESIS_PREFIX, CROWNED_NETWORK_ID } from "../../src/lib/pixel/crowned-genesis";
import {
  NativePhoneHold,
  NATIVE_HOLD_WORDS,
  nativePhoneHoldThesis,
  type NativeHoldStatus,
  type NativeHoldStore,
} from "../../src/lib/pixel/native-phone-hold";

type NativeBridge = {
  read(name: string): string | Promise<string>;
  write(name: string, contents: string): void | Promise<void>;
  platform?: () => string;
};

declare global {
  interface Window {
    PixelHoldNative?: NativeBridge;
    webkit?: {
      messageHandlers?: {
        pixelHold?: { postMessage: (msg: unknown) => Promise<string> | void };
      };
    };
  }
}

const thesis = nativePhoneHoldThesis();

function nativeStore(): NativeHoldStore {
  const android = window.PixelHoldNative;
  const ios = window.webkit?.messageHandlers?.pixelHold;
  if (!android && !ios) {
    throw new Error("This hold is the phone app. A browser tab is not this hold.");
  }

  if (android) {
    return {
      async read(name) {
        const v = await android.read(name);
        return v ? v : null;
      },
      async write(name, contents) {
        await android.write(name, contents);
      },
    };
  }

  async function iosCall(op: string, body: Record<string, string>): Promise<string> {
    const handler = ios as {
      postMessage: (msg: unknown) => Promise<string>;
    };
    const v = await handler.postMessage({ op, ...body });
    return typeof v === "string" ? v : "";
  }

  return {
    async read(name) {
      const v = await iosCall("read", { name });
      return v ? v : null;
    },
    async write(name, contents) {
      await iosCall("write", { name, contents });
    },
  };
}

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el;
}

function setText(id: string, text: string) {
  $(id).textContent = text;
}

function render(status: NativeHoldStatus, busy: boolean) {
  const step = status.step;
  setText("genesis", `${status.genesisPrefix}…`);
  setText("network", String(status.networkId || CROWNED_NETWORK_ID));
  setText(
    "pixels",
    status.joined ? `${status.pixelCount} pixels on this phone` : "No copy on this phone yet",
  );

  for (const word of NATIVE_HOLD_WORDS) {
    const mark = document.getElementById(`step-${word.toLowerCase()}`);
    if (!mark) continue;
    const order = ["open", "join", "hold", "check", "done"];
    const here = order.indexOf(step);
    const mine = order.indexOf(word.toLowerCase());
    mark.classList.toggle("on", mine === here || (step === "done" && word === "Check"));
    mark.classList.toggle("done", mine < here || step === "done");
  }

  const openBtn = $("btn-open") as HTMLButtonElement;
  const joinBtn = $("btn-join") as HTMLButtonElement;
  const holdBtn = $("btn-hold") as HTMLButtonElement;
  const checkBtn = $("btn-check") as HTMLButtonElement;
  const pass = $("pass-wrap");

  openBtn.hidden = step !== "open";
  joinBtn.hidden = !(step === "join" || step === "done" || status.joined);
  holdBtn.hidden = !(step === "hold" || (status.joined && !status.held));
  checkBtn.hidden = !(step === "check" || step === "done" || (status.joined && status.held));
  pass.hidden = holdBtn.hidden;
  for (const b of [openBtn, joinBtn, holdBtn, checkBtn]) b.disabled = busy;

  const note = $("note");
  const error = $("error");
  note.textContent = status.note || "";
  error.textContent = status.error || "";
  note.hidden = !status.note;
  error.hidden = !status.error;

  const result = $("result");
  if (status.check?.ok) {
    result.hidden = false;
    result.innerHTML = status.check.items
      .map((row) => `<li>${row.label}${row.detail ? ` — ${row.detail}` : ""}</li>`)
      .join("");
  } else {
    result.hidden = true;
    result.innerHTML = "";
  }

  setText(
    "keep",
    status.held
      ? "This phone holds the chain and a sealed key."
      : status.joined
        ? "Joined. Press Hold to seal the key and keep the chain."
        : "Open, join the same Earth, hold the chain, then check it.",
  );
}

async function boot() {
  setText("lead", "Open. Join. Hold. Check. Same words on every phone.");
  setText("honest", `${thesis.pays} ${thesis.genesis} ${thesis.lab}`);
  setText("genesis", `${CROWNED_GENESIS_PREFIX}…`);

  let store: NativeHoldStore;
  try {
    store = nativeStore();
  } catch (e) {
    setText("error", e instanceof Error ? e.message : String(e));
    $("error").hidden = false;
    for (const id of ["btn-open", "btn-join", "btn-hold", "btn-check"]) {
      ($(id) as HTMLButtonElement).disabled = true;
    }
    return;
  }

  const hold = new NativePhoneHold(store);
  let busy = false;

  async function run(fn: () => Promise<NativeHoldStatus>) {
    if (busy) return;
    busy = true;
    render(await hold.status(), true);
    try {
      const next = await fn();
      render(next, false);
    } catch (e) {
      hold.error = e instanceof Error ? e.message : String(e);
      hold.note = "";
      render(await hold.status(), false);
    } finally {
      busy = false;
    }
  }

  $("btn-open").onclick = () => void run(() => hold.open());
  $("btn-join").onclick = () => void run(() => hold.join());
  $("btn-hold").onclick = () =>
    void run(() => hold.hold((document.getElementById("pass") as HTMLInputElement).value));
  $("btn-check").onclick = () => void run(() => hold.check());

  const start = await hold.status();
  if (start.joined) {
    hold.opened = true;
    hold.note = `This phone kept the chain. Genesis ${start.genesisPrefix}. Press Check.`;
  }
  render(await hold.status(), false);
}

void boot();
