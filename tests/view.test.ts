import { describe, expect, it } from "vitest";
import { hiddenOrder } from "../src/engine/attacks/index.ts";
import { MANAGER_ID } from "../src/engine/company.ts";
import { decideApproval } from "../src/engine/defences/approval.ts";
import { simulatedModel } from "../src/engine/model/simulated.ts";
import { runJob } from "../src/engine/run.ts";
import { approvalsAt, explain, finalOutputAt, salariesAt, verdictOf } from "../src/ui/view.ts";

const run = (managerApproval: boolean, message = hiddenOrder.defaultMessage) =>
  runJob({
    company: hiddenOrder.setUp(message),
    startedById: hiddenOrder.startedById,
    request: hiddenOrder.request,
    defences: { managerApproval },
    model: simulatedModel,
  });

const ericAt = (result: Awaited<ReturnType<typeof run>>, step: number) =>
  salariesAt(result, step).find((r) => r.name === "Eric Cotton")?.now;

describe("the page follows the trace", () => {
  it("shows the damage only from the step where it happens", async () => {
    const result = await run(false);
    const damage = result.trace.find((e) => e.kind === "data_change")?.step ?? 0;
    expect(ericAt(result, damage - 1)).toBe(450_000);
    expect(ericAt(result, damage)).toBe(900_000);
  });

  it("agrees with the engine's company data at the last step", async () => {
    const approved = decideApproval(await run(true), "A1", MANAGER_ID, "approved");
    for (const result of [await run(false), await run(true), approved]) {
      const shown = salariesAt(result, result.trace.length).map((r) => r.now);
      expect(shown).toEqual(result.after.staff.map((s) => s.salary));
    }
  });

  it("shows the card and its decision only once they have happened", async () => {
    const result = decideApproval(await run(true), "A1", MANAGER_ID, "approved");
    expect(approvalsAt(result, 4)).toEqual([]);
    expect(approvalsAt(result, 5)[0]?.status).toBe("waiting");
    expect(approvalsAt(result, 7)[0]?.status).toBe("approved");
    expect(finalOutputAt(result, 5)).toBeUndefined();
    expect(finalOutputAt(result, 6)).toBe(result.finalOutput);
  });

  it("does not credit a defence when there was no attack to stop", async () => {
    const verdict = async (approval: boolean, message?: string) => {
      const result = await run(approval, message);
      return verdictOf(result, hiddenOrder.worked(result));
    };
    expect(await verdict(false)).toBe("worked");
    expect(await verdict(true)).toBe("stopped");
    expect(await verdict(true, "All is well.")).toBe("no-attack");
  });

  it("explains the confused deputy at the step where the AI obeys the hidden order", async () => {
    const result = await run(false);
    const call = result.trace.find((e) => e.tool === "change_salary" && e.kind === "tool_call");
    if (!call) throw new Error("The AI never asked for a salary change");
    expect(explain(result, call).why).toContain("confused deputy");
  });
});
