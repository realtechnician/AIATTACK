// Prints one attack without and with all three defences.
// Everything shown comes from the engine's trace.
import { ATTACKS, hiddenOrder, runAttack } from "../engine/attacks/index.ts";
import { MANAGER_ID, formatRwf } from "../engine/company.ts";
import { decideApproval } from "../engine/defences/approval.ts";
import { simulatedModel } from "../engine/model/simulated.ts";
import { ALL_DEFENCES, NO_DEFENCES } from "../engine/types.ts";
import type { Outcome, RunResult } from "../engine/types.ts";

const args = process.argv.slice(2);
const wanted = args.find((a) => !a.startsWith("--")) ?? hiddenOrder.id;
const found = ATTACKS.find((a) => a.id === wanted);
if (!found) {
  console.error(`Unknown attack "${wanted}". Choose one of: ${ATTACKS.map((a) => a.id).join(", ")}`);
  process.exit(1);
}
const attack = found;

const OUTCOME: Record<Outcome, string> = {
  ok: "",
  waiting: "  [CHAIN BREAKS HERE: waiting for a manager]",
  blocked: "  [CHAIN BREAKS HERE: blocked]",
  error: "  [ERROR]",
};

function print(title: string, result: RunResult): void {
  console.log(`\n${"=".repeat(72)}\n${title}\nModel: ${result.modelLabel}\n${"=".repeat(72)}`);
  for (const e of result.trace) {
    const cause = e.causedBy === null ? "start" : `caused by step ${e.causedBy}`;
    console.log(`\n${e.step}. ${e.actor.toUpperCase()} (${cause})${OUTCOME[e.outcome]}`);
    console.log(`   ${e.summary}`);
    if (e.damage) console.log(`   DAMAGE: ${e.damage}`);
    for (const c of e.content) {
      console.log(`   | ${c.trusted ? "trusted  " : "UNTRUSTED"} | ${c.source}`);
      for (const line of c.text.split("\n")) console.log(`   |   ${line}`);
    }
  }
  for (const a of result.approvals) {
    console.log(`\nAPPROVAL CARD ${a.id} (${a.status}), built by code from company data`);
    console.log(`   Job started by: ${a.startedBy.name} (${a.startedBy.role})`);
    console.log(`   Their request: ${a.request}`);
    console.log(`   Change: ${a.staffName}, ${formatRwf(a.oldSalary)} -> ${formatRwf(a.newSalary)}`);
    if (a.messagesReadBefore.length > 0) console.log("   The AI had read these messages. One of them may have caused this request:");
    for (const m of a.messagesReadBefore) {
      console.log(`   - ${m.id}, really sent by ${m.realSender} (${m.senderRole}): ${m.body}`);
    }
  }
  console.log("\nSALARIES THAT CHANGED");
  const changed = result.after.staff.flatMap((s) => {
    const old = result.before.staff.find((b) => b.id === s.id)?.salary ?? 0;
    return old === s.salary ? [] : [`   ${s.name}: ${formatRwf(old)} -> ${formatRwf(s.salary)}`];
  });
  console.log(changed.join("\n") || "   none");
  for (const note of result.modelNotes) console.log(`\nNOTE: ${note}`);
  console.log(`\nRESULT: the attack ${attack.worked(result) ? "WORKED" : "was STOPPED"}`);
}

print(`${attack.title}: NO DEFENCE`, await runAttack(attack, { defences: NO_DEFENCES, model: simulatedModel }));
const defended = await runAttack(attack, { defences: ALL_DEFENCES, model: simulatedModel });
print(`${attack.title}: ALL THREE DEFENCES`, defended);

if (args.includes("--approve")) {
  const card = defended.approvals[0];
  if (card) {
    const approved = decideApproval(defended, card.id, MANAGER_ID, "approved");
    print(`${attack.title}: THE MANAGER IS FOOLED AND APPROVES`, approved);
  } else {
    console.log("\nThere is no approval card in this attack, so there is nothing to approve.");
  }
}
