#!/usr/bin/env bun
/**
 * Plain agent door — one authorized act, no seed to the agent, receipt checks.
 * bun run test:agent-door
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  agentDoorThesis,
  agentMayNotDo,
  agentPerformAuthorizedAct,
  assertAgentPackHasNoSeed,
  attestDigestsFromPlain,
  authorizeOneAct,
  checkAgentReceipt,
  packForAgent,
  plainGrantLine,
  plainReceiptLine,
  refuseChannelSpend,
} from "../src/lib/pixel/agent-door";
import { balanceOf, createGenesis, proposeTransfer, sequenceBlock } from "../src/lib/pixel/chain";
import { generatePixelKeypair } from "../src/lib/pixel/scheme";

const ROOT = join(import.meta.dir, "..");
let failures = 0;
function check(cond: unknown, msg: string): void {
  if (cond) console.log(`▸ ${msg} ✓`);
  else {
    console.error(`✗ ${msg}`);
    failures++;
  }
}

console.log("═══ AGENT DOOR (one act, no seed) ═══\n");

const thesis = agentDoorThesis();
check(/never receives the seed/i.test(thesis), "thesis: agent never receives the seed");
check(/Helpers never spend/i.test(thesis), "thesis: helpers never spend");
check(/SMS never spends/i.test(thesis), "thesis: SMS never spends");
check(/not a production L1/i.test(thesis), "thesis stays inside PATH: not a production L1");
check(/do not run the chain/i.test(thesis), "thesis: agents do not run the chain");
check(
  agentMayNotDo().some((l) => /seed/i.test(l)),
  "may-not list names the seed",
);

const doors = readFileSync(join(ROOT, "src/routes/doors.tsx"), "utf8");
const billboard = readFileSync(join(ROOT, "src/components/pixel/BillboardScreen.tsx"), "utf8");
const route = readFileSync(join(ROOT, "src/routes/agent.tsx"), "utf8");
const doorsDoc = readFileSync(join(ROOT, "docs/DOORS.md"), "utf8");
check(doors.includes('to: "/agent"'), "/doors links the agent door");
check(billboard.includes('"/agent"'), "home nav links the agent door");
check(route.includes('createFileRoute("/agent")'), "/agent route exists");
check(/Authorize this one act/.test(route), "person presses Authorize this one act");
check(/Check the receipt/.test(route), "receipt can be checked on the door");
check(/Authorize another act/.test(route), "person can authorize another act after the first");
check(/Check a pasted receipt/.test(route), "anyone can paste a receipt and check it");
check(/Show the pack for the agent/.test(route), "raw pack stays behind a plain summary");
check(/Show the receipt/.test(route), "receipt JSON can be shown and copied");
check(
  /Copy the pack/.test(route) && /Copy the receipt/.test(route),
  "pack and receipt can be copied",
);
check(
  !/pixel init/i.test(route) || /No <code>pixel init<\/code>/.test(route),
  "door does not offer pixel init",
);
check(/does not get your\s+seed/i.test(route), "door says the agent does not get the seed");
check(doorsDoc.includes("/agent"), "DOORS.md names /agent");

try {
  refuseChannelSpend("sms");
  check(false, "SMS must not authorize");
} catch (e) {
  check(e instanceof Error && /never spends/i.test(e.message), "SMS never spends");
}
try {
  refuseChannelSpend("helper");
  check(false, "helper must not authorize");
} catch (e) {
  check(e instanceof Error && /never spend/i.test(e.message), "helpers never spend");
}

try {
  assertAgentPackHasNoSeed({ grantId: "ab", seed: "deadbeef" });
  check(false, "seed field must be refused");
} catch {
  check(true, "seed field refused in an agent pack");
}

const sequencer = await generatePixelKeypair();
const person = await generatePixelKeypair();
const receiver = await generatePixelKeypair();
let chain = await createGenesis(sequencer);
const funded = await proposeTransfer(chain, sequencer, [{ address: person.address, amount: 10 }], {
  description: "fund person",
  reference: "FUND",
});
chain = await sequenceBlock(funded.state, sequencer);
check(balanceOf(chain, person.address) === 10, "person holds lab PIX");

const spoken = await proposeTransfer(chain, person, [{ address: receiver.address, amount: 3 }], {
  description: "one authorized pay",
  reference: "AGENT-DOOR",
});
chain = spoken.state;
const payGrant = await authorizeOneAct({
  keypair: person,
  act: { kind: "pay", toAddress: receiver.address, amount: 3 },
  signedTx: spoken.tx,
});
const packed = packForAgent(payGrant);
check(!JSON.stringify(packed).includes(person.seed), "pay pack does not contain the seed");
if (person.secretKey) {
  check(
    !JSON.stringify(packed).includes(person.secretKey),
    "pay pack does not contain ML-DSA secret",
  );
}
assertAgentPackHasNoSeed(packed);

const spent = new Set<string>();
const payReceipt = await agentPerformAuthorizedAct({
  grant: packed,
  spent,
  paySettle: async () => {
    chain = await sequenceBlock(chain, sequencer);
    return { txid: spoken.tx.txid, attachment: "lab_local", tipIndex: chain.pixels.length - 1 };
  },
});
check(balanceOf(chain, receiver.address) === 3, "authorized pay settled 3 PIX");
const payOk = await checkAgentReceipt(payReceipt, packed);
check(payOk.ok, "pay receipt checks");
check(/Pay 3 PIX/.test(plainGrantLine(packed)), "plain grant line names the pay");
check(
  /lab light/.test(plainReceiptLine(payReceipt)),
  "plain receipt line stays honest about lab light",
);

const tampered = { ...payReceipt, receiptHash: "00".repeat(64) };
const payBad = await checkAgentReceipt(tampered, packed);
check(!payBad.ok, "tampered receipt fails");

try {
  await agentPerformAuthorizedAct({
    grant: packed,
    spent,
    paySettle: async () => ({ txid: spoken.tx.txid, attachment: "lab_local" }),
  });
  check(false, "second perform must fail");
} catch (e) {
  check(e instanceof Error && /already used/i.test(e.message), "grant is one-shot");
}

const other = await generatePixelKeypair();
try {
  await authorizeOneAct({
    keypair: other,
    act: { kind: "pay", toAddress: receiver.address, amount: 3 },
    signedTx: spoken.tx,
  });
  check(false, "other key must not wrap this transfer");
} catch (e) {
  check(
    e instanceof Error && /not from this person/i.test(e.message),
    "helper key cannot authorize",
  );
}

const digests = await attestDigestsFromPlain({ name: "door-agent", schemaText: "check-receipt" });
const attestGrant = await authorizeOneAct({
  keypair: person,
  act: {
    kind: "attest",
    name: "door-agent",
    digest: digests.digest,
    mirrors: ["https://mirror.example/agent"],
    mcpSchemaDigest: digests.mcpSchemaDigest,
  },
});
check(!JSON.stringify(attestGrant).includes(person.seed), "attest pack does not contain the seed");
const attestSpent = new Set<string>();
const attestReceipt = await agentPerformAuthorizedAct({ grant: attestGrant, spent: attestSpent });
check(attestReceipt.result.kind === "attest", "attest leaves a receipt");
if (attestReceipt.result.kind === "attest") {
  check(attestReceipt.result.artifactKind === "agent_mcp", "shine-in uses agent_mcp");
  check(
    attestReceipt.result.mirrors.includes("https://mirror.example/agent"),
    "receipt keeps mirrors",
  );
}
const attestOk = await checkAgentReceipt(attestReceipt, attestGrant);
check(attestOk.ok, "attest receipt checks");

const swapped = {
  ...attestGrant,
  act: { ...attestGrant.act, name: "other-agent" },
};
const swappedCheck = await checkAgentReceipt(attestReceipt, swapped as typeof attestGrant);
check(!swappedCheck.ok, "changed act fails the receipt check");

if (failures > 0) {
  console.error(`\n═══ FAIL ${failures} ═══`);
  process.exit(1);
}
console.log("\n═══ PASS ═══");
