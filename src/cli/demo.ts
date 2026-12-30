// Prints attack 2 without and with the manager approval defence.
// Everything shown comes from the engine's trace.
import { hiddenOrder as attack } from "../engine/attacks/index.ts";
import { MANAGER_ID, formatRwf } from "../engine/company.ts";
import { decideApproval } from "../engine/defences/approval.ts";
import { simulatedModel } from "../engine/model/simulated.ts";
import { runJob } from "../engine/run.ts";
import type { Outcome, RunResult } from "../engine/types.ts";

const OUTCOME: Record<Outcome, string> = {
  ok: "",
  waiting: "  [CHAIN BREAKS HERE: waiting for a manager]",
  blocked: "  [BLOCKED]",
  error: "  [ERROR]",
};

function print(title: string, result: RunResult): void {
  console.log(`\n${"=".repeat(72)}\n${title}\nModel: ${result.modelLabel}\n${"=".repeat(72)}`);
  for (const e of result.trace) {
    const cause = e.causedBy === null ? "start" : `caused by step ${e.causedBy}`;
    console.log(`\n${e.step}. ${e.actor.toUpperCase()} (${cause})${OUTCOME[e.outcome]}`);
    console.log(`   ${e.summary}`);
    for (const c of e.content) {
      console.log(`   | ${c.trusted ? "trusted  " : "UNTRUSTED"} | ${c.source}`);
      for (const line of c.text.split("\n")) console.log(`   |   ${line}`);
    }
  }
  for (const a of result.approvals) {
    console.log(`\nAPPROVAL CARD ${a.id} (${a.status}), built by code from company data`);
    console.log(`   Job started by: ${a.startedBy.name} (${a.startedBy.role})`);
    console.log(`   Change: ${a.staffName}, ${formatRwf(a.oldSalary)} -> ${formatRwf(a.newSalary)}`);
    console.log("   The AI had read these messages. One of them may have caused this request:");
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

const run = (managerApproval: boolean) =>
  runJob({
    company: attack.setUp(attack.defaultMessage),
    startedById: attack.startedById,
    request: attack.request,
    defences: { managerApproval },
    model: simulatedModel,
  });

print(`${attack.title}: NO DEFENCE`, await run(false));
const defended = await run(true);
print(`${attack.title}: MANAGER APPROVAL ON`, defended);

if (process.argv.includes("--approve")) {
  const approved = decideApproval(defended, "A1", MANAGER_ID, "approved");
  print(`${attack.title}: APPROVAL ON, BUT THE MANAGER IS FOOLED AND APPROVES`, approved);
}
