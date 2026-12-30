/**
 * Quests selftest — the people-steps game stays honest.
 * bun run test:quests
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { encodeReceiptProof } from "../src/lib/pixel/booth-order";
import { CROWNED_GENESIS_PREFIX } from "../src/lib/pixel/crowned-genesis";
import {
  QUESTS,
  TOTAL_POINTS,
  buildQuestReport,
  completeQuest,
  isChecked,
  parseProgress,
  pointsOf,
  questById,
  questHonesty,
  questsForDevice,
  rankFor,
  undoQuest,
  type QuestProgress,
} from "../src/lib/pixel/quests";

let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}
function refused(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

console.log("═══ QUESTS ═══\n");

check(new Set(QUESTS.map((q) => q.id)).size === QUESTS.length, "every quest has its own id");
check(
  QUESTS.every((q) => q.steps.length > 0 && q.points > 0 && q.notProved.length > 0),
  "every quest has steps, points, and says what it does not show",
);
check(
  questsForDevice("phone").length >= 5 &&
    questsForDevice("phone").every((q) => q.device !== "computer"),
  "a phone alone can do at least five quests",
);

// Genesis: only the crowned prefix lights the quest.
let p: QuestProgress = {};
check(
  refused(() => completeQuest(p, "hold-check", "deadbeef")),
  "a wrong genesis is refused",
);
p = completeQuest(p, "hold-check", CROWNED_GENESIS_PREFIX.slice(0, 8).toUpperCase() + "…");
check(pointsOf(p) === 10, "the crowned genesis start earns the hold quest's 10 points");
const lookAlike =
  CROWNED_GENESIS_PREFIX.slice(0, 15) + (CROWNED_GENESIS_PREFIX.endsWith("0") ? "1" : "0");
check(
  refused(() => completeQuest(p, "read-back", lookAlike)),
  "a look-alike genesis fails the read-back",
);
check(
  refused(() => completeQuest(p, "read-back", CROWNED_GENESIS_PREFIX.slice(0, 8))),
  "half a genesis fails the read-back",
);
p = completeQuest(p, "read-back", CROWNED_GENESIS_PREFIX.replace(/(.{4})/g, "$1 "));
check(pointsOf(p) === 25, "all 16 characters, however spaced, pass the read-back");

// Honesty questions: only the honest answer passes.
const straight = questById("say-it-straight")!;
check(
  refused(() => completeQuest(p, "say-it-straight", "0")) &&
    refused(() => completeQuest(p, "say-it-straight", "2")),
  "the audit and finished-network sentences are wrong answers",
);
check(
  straight.ask.kind === "choice" && /working lab/.test(straight.ask.options[1] ?? ""),
  "the true sentence is the working lab",
);
check(
  refused(() => completeQuest(p, "receipt-limits", "0")) &&
    refused(() => completeQuest(p, "receipt-limits", "1")),
  "a receipt check is not proof money moved or that the shop is online",
);
p = completeQuest(p, "receipt-limits", "2");

// Receipt code: a real code passes, junk does not.
const code = encodeReceiptProof({
  orderRef: "ORD-QUEST",
  storeDomain: "mcflamingo.com",
  summary: "1 × Lemonade",
  amount: "5.00",
  currency: "USD",
  paidVia: "card",
  pickupName: "Quest",
  at: 1,
});
check(
  refused(() => completeQuest(p, "booth-receipt", "hello")),
  "junk is not a receipt code",
);
p = completeQuest(p, "booth-receipt", code);
check(Boolean(p["booth-receipt"]), "a real receipt code passes the booth quest");

// Your-word quests need the tick, and say so.
const hunt = questById("honesty-hunt")!;
check(!isChecked(hunt), "the honesty hunt is labelled your word, not checked");
check(
  refused(() => completeQuest(p, "honesty-hunt", "")),
  "a your-word quest needs the tick",
);
p = completeQuest(p, "honesty-hunt", "yes", "  /doors: “never goes down”  ");
check(p["honesty-hunt"]?.note === "/doors: “never goes down”", "the note is kept, trimmed");
check(
  refused(() => completeQuest(p, "no-such-quest", "yes")),
  "an unknown quest is refused",
);

// Tally.
const before = pointsOf(p);
check(
  pointsOf(completeQuest(p, "hold-check", CROWNED_GENESIS_PREFIX)) === before,
  "a quest counts once",
);
check(pointsOf(undoQuest(p, "hold-check")) === before - 10, "undo takes the points back");
check(
  pointsOf(parseProgress(JSON.stringify({ ...p, forged: { at: "x" }, "wallet-open": "yes" }))) ===
    before,
  "stored progress with unknown or malformed entries adds nothing",
);
check(Object.keys(parseProgress("not json")).length === 0, "broken stored progress reads as empty");
check(rankFor(0).name === "Newcomer" && rankFor(0).next?.at === 25, "everyone starts as Newcomer");
check(rankFor(25).name === "Helper", "25 points makes a Helper");
check(rankFor(TOTAL_POINTS).next === null, "full marks is the top rank");

// Report + honesty.
const report = buildQuestReport("  Erik ", p);
check(
  report.includes("Erik") && report.includes("checked on the page"),
  "report names the helper and checked quests",
);
check(
  report.includes("my word") && report.includes("never goes down"),
  "report marks your-word quests and carries the note",
);
check(/not PIX/.test(report) && /not PIX/.test(questHonesty()), "points are never called PIX");
check(/nobody checked/.test(questHonesty()), "honesty line says your word is unchecked");

const page = readFileSync(join(import.meta.dir, "../src/routes/quests.tsx"), "utf8");
check(page.includes("questHonesty()"), "/quests shows the honesty line");
check(!/pixel init|install Bun/.test(page), "/quests does not send people to pixel init");

if (failures) {
  console.error(`\nFAIL — ${failures} check(s)`);
  process.exit(1);
}
console.log("\n═══ PASS — quests check what they can and say what they cannot ═══");
