/**
 * Quests — the open people-steps, cut into pieces anyone with a phone or a
 * computer can finish. A tally, not a currency: points are never PIX.
 *
 * Discipline: a quest is "checked here" only when this page can test the
 * answer itself (genesis prefix, receipt code, fingerprint, an honesty
 * question). Everything else is "your word" and is labelled so.
 */
import { decodeReceiptProof } from "./booth-order";
import { CROWNED_GENESIS_PREFIX } from "./crowned-genesis";

export type QuestDevice = "phone" | "computer" | "either";
export type QuestRoute = "/hold" | "/wallet" | "/continuity" | "/shine" | "/doors";

export type QuestAsk =
  | { kind: "text"; label: string; placeholder: string }
  | { kind: "choice"; question: string; options: readonly string[] }
  | { kind: "word"; label: string; noteLabel?: string };

export interface Quest {
  id: string;
  title: string;
  device: QuestDevice;
  minutes: number;
  points: number;
  /** Which open step this moves, in ordinary words. */
  helps: string;
  steps: readonly string[];
  to?: QuestRoute;
  toLabel?: string;
  ask: QuestAsk;
  /** Present → "checked here". Absent → "your word". */
  check?: (input: string) => boolean;
  /** Shown when the answer is wrong. */
  hint?: string;
  /** Shown once done: what finishing this does not show. */
  notProved: string;
}

const hex = (s: string) => s.toLowerCase().replace(/[^0-9a-f]/g, "");

export const QUESTS: readonly Quest[] = [
  {
    id: "hold-check",
    title: "Hold a checked copy",
    device: "either",
    minutes: 3,
    points: 10,
    helps: "More than one person holding a copy that checks itself.",
    steps: [
      "Open the Hold page.",
      "Press Open, then Join the public tip, then Check the history.",
      "Read the genesis shown on your copy.",
    ],
    to: "/hold",
    toLabel: "Open Hold",
    ask: {
      kind: "text",
      label: "First 8 characters of the genesis on your copy",
      placeholder: "8 letters and numbers",
    },
    check: (input) => hex(input).slice(0, 8) === CROWNED_GENESIS_PREFIX.slice(0, 8),
    hint: "That is not the public genesis. Look again on the Hold page — if yours really differs, stop and tell whoever invited you.",
    notProved: "Your browser checked a copy. It is not a full node, and it pays no PIX.",
  },
  {
    id: "read-back",
    title: "Read the genesis back with a friend",
    device: "either",
    minutes: 5,
    points: 15,
    helps: "A second person confirming the same genesis over a second channel.",
    steps: [
      "Ask a friend to open the Hold page on their own device.",
      "Call or text them. Have them read out all 16 characters of their genesis.",
      "Type what they read — not what your own screen shows.",
    ],
    to: "/hold",
    toLabel: "Open Hold",
    ask: {
      kind: "text",
      label: "The 16 characters your friend read to you",
      placeholder: "16 letters and numbers",
    },
    check: (input) => hex(input) === CROWNED_GENESIS_PREFIX,
    hint: "That does not match the public genesis. Read it again together, one character at a time.",
    notProved: "This page cannot tell whether a friend really read it to you. That part is on you.",
  },
  {
    id: "wallet-open",
    title: "Open a wallet",
    device: "phone",
    minutes: 3,
    points: 10,
    helps: "Ordinary people using the wallet and telling us where it confuses them.",
    steps: [
      "Open the Wallet page.",
      "Choose a PIN and make your wallet. Nothing to install.",
      "Look at what the pay screen shows to other people.",
    ],
    to: "/wallet",
    toLabel: "Open Wallet",
    ask: {
      kind: "choice",
      question: "What does the pay screen show to someone paying you?",
      options: ["Your PIN", "Your address only", "Your secret key"],
    },
    check: (input) => input === "1",
    hint: "Not that one. The key stays sealed on your device and the PIN is never shown.",
    notProved: "A lab wallet. Do not keep real savings in it.",
  },
  {
    id: "say-it-straight",
    title: "Say it straight",
    device: "either",
    minutes: 1,
    points: 10,
    helps: "Everyone who talks about Pixel saying only what is true today.",
    steps: ["Read the three sentences.", "Pick the one we can honestly say today."],
    ask: {
      kind: "choice",
      question: "Which sentence is true today?",
      options: [
        "Pixel has passed an outside security audit.",
        "Pixel is a working lab that anyone can run and check.",
        "Pixel is a finished public network run by many independent operators.",
      ],
    },
    check: (input) => input === "1",
    hint: "Not yet. No audit report exists, and one operator runs the live tip today.",
    notProved: "Knowing the honest sentence. Please use it when you invite someone.",
  },
  {
    id: "booth-receipt",
    title: "Record a practice sale and keep the receipt",
    device: "either",
    minutes: 8,
    points: 20,
    helps: "Real people trying the shop booth from start to receipt.",
    steps: [
      "Open the Continuity desk and press “Demo: map real McFlamingo”.",
      "Open that shop's booth from the desk.",
      "Pick an item, type a pickup name, and record the sale. No real money moves.",
      "Copy the receipt code the booth gives you.",
    ],
    to: "/continuity",
    toLabel: "Open the desk",
    ask: { kind: "text", label: "Paste your receipt code", placeholder: "Receipt code" },
    check: (input) => {
      try {
        decodeReceiptProof(input);
        return true;
      } catch {
        return false;
      }
    },
    hint: "That is not a receipt code. Copy the whole code from the booth's receipt.",
    notProved:
      "This page read the code's shape. Whether the sale is recorded is the booth's “Check a receipt”.",
  },
  {
    id: "receipt-limits",
    title: "Know what a receipt check shows",
    device: "either",
    minutes: 1,
    points: 10,
    helps: "Nobody mistaking a recorded sale for proof of payment.",
    steps: ["In the booth, paste your code into “Check a receipt”.", "Then answer below."],
    ask: {
      kind: "choice",
      question: "A receipt check passes. What do you now know?",
      options: [
        "The money reached the shop.",
        "The shop's website is online.",
        "The sale is recorded and has not been changed.",
      ],
    },
    check: (input) => input === "2",
    hint: "Not that. The check reads a record — it cannot see money move or keep a site online.",
    notProved: "The check does not show that money moved, and it does not keep the shop online.",
  },
  {
    id: "shine-in",
    title: "Shine in something you already have",
    device: "either",
    minutes: 4,
    points: 15,
    helps: "People bringing an existing site or file in without rewriting it.",
    steps: [
      "Open the Shine in page.",
      "Choose a file you already have and shine it in.",
      "Copy the fingerprint it shows you.",
    ],
    to: "/shine",
    toLabel: "Open Shine in",
    ask: {
      kind: "text",
      label: "Paste the fingerprint",
      placeholder: "Long line of letters and numbers",
    },
    check: (input) => /^[0-9a-f]{128}$/i.test(input.trim()),
    hint: "A fingerprint is 128 letters and numbers. Copy the whole line.",
    notProved: "A fingerprint was made in your browser. It does not keep a site online.",
  },
  {
    id: "honesty-hunt",
    title: "Find a sentence that says too much",
    device: "either",
    minutes: 10,
    points: 20,
    helps: "The honesty pass — pages and docs that run ahead of what is built.",
    steps: [
      "Read any page on this site, starting from Doors.",
      "Look for a sentence that promises more than a working lab.",
      "Paste the sentence and the page you found it on. Found none? Say which pages you read.",
    ],
    to: "/doors",
    toLabel: "Open Doors",
    ask: {
      kind: "word",
      label: "I read the pages and wrote down what I found",
      noteLabel: "The sentence and its page",
    },
    notProved: "Your word. Someone on the team reads your note and decides.",
  },
  {
    id: "computer-hold",
    title: "Hold a copy on a computer",
    device: "computer",
    minutes: 10,
    points: 25,
    helps: "Copies of the whole history kept on machines the team does not run.",
    steps: [
      "On a laptop or desktop, open the Hold page and download the computer pack.",
      "Open the pack and press the starter for your computer.",
      "Press Open, Join the public tip, Check every pixel, Seal the key, Done.",
    ],
    to: "/hold",
    toLabel: "Open Hold",
    ask: {
      kind: "word",
      label: "Check every pixel passed on my computer",
      noteLabel: "Windows, Mac or Linux — and anything that went wrong",
    },
    notProved: "Your word. Holding a copy pays no PIX and does not make you an operator.",
  },
  {
    id: "run-the-bar",
    title: "Run the full check",
    device: "computer",
    minutes: 30,
    points: 30,
    helps: "Strangers confirming the code passes its own tests on their machine.",
    steps: [
      "This one needs Bun and Git on your computer.",
      "Get the code: github.com/MCFLAMINGO/pixel-chain-story",
      "Run: bun install",
      "Run: bun run test:all — then: bun run verify:crowned",
    ],
    ask: {
      kind: "word",
      label: "Both commands finished on my computer",
      noteLabel: "The last line each one printed",
    },
    notProved: "Your word. Passing tests are not an outside audit.",
  },
];

/** Steps that need an invitation, a host, or a ceremony — not a button. */
export const INVITED_STEPS: readonly { title: string; needs: string }[] = [
  {
    title: "Keep a keyless backup",
    needs: "A second person the team knows, in person or on a call.",
  },
  { title: "Run a second public copy", needs: "Someone with a server of their own." },
  {
    title: "Become a second operator",
    needs: "An invitation. Making pixels on the live tip is invitation-only.",
  },
  {
    title: "Two-phone light notes",
    needs: "Two phones in one room — opens once the tip side is built.",
  },
  { title: "Outside security review", needs: "A professional reviewer." },
  { title: "Public outage drill", needs: "A planned date and a shop willing to take part." },
];

export interface QuestDone {
  at: string;
  note?: string;
}
export type QuestProgress = Record<string, QuestDone>;

export function questById(id: string): Quest | undefined {
  return QUESTS.find((q) => q.id === id);
}

export function isChecked(q: Quest): boolean {
  return typeof q.check === "function";
}

/** True when the quest may be marked done with this input. */
export function questAccepts(q: Quest, input: string): boolean {
  if (q.check) return q.check(input);
  return input === "yes";
}

export function completeQuest(
  progress: QuestProgress,
  id: string,
  input: string,
  note = "",
  now = new Date(),
): QuestProgress {
  const q = questById(id);
  if (!q) throw new Error("No such quest");
  if (!questAccepts(q, input)) throw new Error(q.hint ?? "Tick the box when you have done it");
  const clean = note.trim().slice(0, 600);
  const done: QuestDone = clean
    ? { at: now.toISOString(), note: clean }
    : { at: now.toISOString() };
  return { ...progress, [id]: done };
}

export function undoQuest(progress: QuestProgress, id: string): QuestProgress {
  const next = { ...progress };
  delete next[id];
  return next;
}

export const TOTAL_POINTS = QUESTS.reduce((n, q) => n + q.points, 0);

/** Points for known quests only, each counted once. */
export function pointsOf(progress: QuestProgress): number {
  return QUESTS.reduce((n, q) => (progress[q.id] ? n + q.points : n), 0);
}

export function doneCount(progress: QuestProgress): number {
  return QUESTS.filter((q) => progress[q.id]).length;
}

export const RANKS: readonly { at: number; name: string }[] = [
  { at: 0, name: "Newcomer" },
  { at: 25, name: "Helper" },
  { at: 70, name: "Regular" },
  { at: 120, name: "Mainstay" },
];

export function rankFor(points: number): {
  name: string;
  next: { name: string; at: number } | null;
} {
  let name = "Newcomer";
  let next: { name: string; at: number } | null = null;
  for (const r of RANKS) {
    if (points >= r.at) name = r.name;
    else if (!next) next = { name: r.name, at: r.at };
  }
  return { name, next };
}

export function questsForDevice(device: QuestDevice): readonly Quest[] {
  if (device === "either") return QUESTS;
  return QUESTS.filter((q) => q.device === device || q.device === "either");
}

/** Read stored progress; anything malformed or unknown is dropped. */
export function parseProgress(raw: string | null): QuestProgress {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object") return {};
  const out: QuestProgress = {};
  for (const q of QUESTS) {
    const v = (data as Record<string, unknown>)[q.id];
    if (!v || typeof v !== "object") continue;
    const at = (v as Record<string, unknown>)["at"];
    const note = (v as Record<string, unknown>)["note"];
    if (typeof at !== "string") continue;
    out[q.id] = typeof note === "string" && note ? { at, note } : { at };
  }
  return out;
}

export function questHonesty(): string {
  return "Points are a tally kept on this device. They are not PIX, pay, or a stake reward. “Checked here” means this page tested your answer. “Your word” means nobody checked.";
}

/** Plain text a helper can send to whoever invited them. */
export function buildQuestReport(name: string, progress: QuestProgress): string {
  const who = name.trim().slice(0, 60) || "A helper";
  const lines = [
    `Pixel quests — ${who}`,
    `${doneCount(progress)} of ${QUESTS.length} done · ${pointsOf(progress)} of ${TOTAL_POINTS} points · ${rankFor(pointsOf(progress)).name}`,
    "",
  ];
  for (const q of QUESTS) {
    const d = progress[q.id];
    if (!d) continue;
    lines.push(
      `✓ ${q.title} — ${isChecked(q) ? "checked on the page" : "my word"} — ${d.at.slice(0, 10)}`,
    );
    if (d.note) lines.push(`  note: ${d.note}`);
  }
  lines.push("", "Points are a tally, not PIX. Lab only.");
  return lines.join("\n");
}
