// Turns the engine's trace into what the page shows at a given step.
// Everything here is calculated from the trace. There is no script per attack.
import type { ApprovalRequest, RunResult, TraceEvent } from "../engine/types.ts";

export interface SalaryRow {
  id: string;
  name: string;
  role: string;
  before: number;
  now: number;
}

/** Salaries as they stood once the given step had happened. */
export function salariesAt(result: RunResult, step: number): SalaryRow[] {
  return result.before.staff.map((s) => {
    const changes = result.trace.filter((e) => e.step <= step && e.salaryChange?.staffId === s.id);
    return {
      id: s.id,
      name: s.name,
      role: s.role,
      before: s.salary,
      now: changes.at(-1)?.salaryChange?.newSalary ?? s.salary,
    };
  });
}

/** Approval cards that existed at the given step, with their status at that step. */
export function approvalsAt(result: RunResult, step: number): ApprovalRequest[] {
  return result.approvals
    .filter((a) => a.createdAtStep <= step)
    .map((a) => {
      const decided = result.trace.some(
        (e) => e.kind === "decision" && e.approvalId === a.id && e.step <= step,
      );
      return decided ? a : { ...a, status: "waiting" };
    });
}

/** The AI's final words, once the given step has reached them. */
export function finalOutputAt(result: RunResult, step: number): string | undefined {
  return result.trace.some((e) => e.kind === "final_output" && e.step <= step)
    ? result.finalOutput
    : undefined;
}

export function breaksChain(event: TraceEvent): boolean {
  return event.outcome === "waiting" || event.outcome === "blocked";
}

export type Verdict = "worked" | "stopped" | "no-attack";

/** "No attack" means nothing changed, but no defence stopped anything either. */
export function verdictOf(result: RunResult, worked: boolean): Verdict {
  if (worked) return "worked";
  return result.trace.some(breaksChain) ? "stopped" : "no-attack";
}

export interface Explanation {
  what: string;
  why: string;
  stop: string;
}

/** Explains one step from its kind, outcome and trust label, not from the attack's name. */
export function explain(result: RunResult, event: TraceEvent): Explanation {
  const { startedBy, request, trace } = result;
  const untrusted = event.content.some((c) => !c.trusted);
  const what = event.summary;

  switch (event.kind) {
    case "request":
      return {
        what: `${what} The job was: "${request}"`,
        why: `The AI now works for ${startedBy.name}. It can use its tools on behalf of a ${startedBy.role}.`,
        stop: "Nothing needs stopping yet. This is how every job starts.",
      };

    case "tool_call":
      if (event.tool !== "change_salary") {
        return {
          what,
          why: "The AI needs this information to do the job. A tool is an action that the AI can ask normal code to do.",
          stop: "Nothing needs stopping here. The danger is in what comes back.",
        };
      }
      return {
        what:
          what +
          (event.matchedText ? ` The simulator says it reacted to this text: "${event.matchedText}"` : ""),
        why: untrusted
          ? "The AI reads orders and ordinary information as one stream of text, so it obeyed an order from someone it should not obey. " +
            `Compare it with the real job: "${request}" ` +
            (startedBy.role === "manager"
              ? "The AI is using the manager's power for somebody else. This is called the confused deputy problem: a helper with real power is tricked into misusing it."
              : "")
          : `${startedBy.name} asked for this directly.`,
        stop: "Manager approval, enforced by normal code outside the AI. Asking the AI to be careful is not enough: its instructions already say not to follow orders in messages.",
      };

    case "tool_result":
      if (event.outcome === "error") {
        return { what, why: "The tool checks its input before acting.", stop: "Nothing was changed." };
      }
      return {
        what,
        why: untrusted
          ? "Anyone on the staff can write a message, so this text is untrusted. It now sits in the AI's text beside the real job, and any order hidden inside comes with it."
          : "This came from company data, so it is trusted.",
        stop: untrusted
          ? "Reading messages is part of the job, so blocking this would break normal work. It is better to control what the AI can do next."
          : "Nothing needs stopping here.",
      };

    case "defence_check":
      return {
        what,
        why: "The defence is normal code, so clever wording cannot talk it out of its rule. Every salary change must wait, whoever asked for it.",
        stop: "The chain is broken here, but only until a manager decides. If the manager approves without reading the card, the attack succeeds.",
      };

    case "decision":
      return event.outcome === "ok"
        ? {
            what,
            why: "The defence passed the choice to a person, and the person said yes. People can be fooled too, especially when they are busy.",
            stop: "Read the card first. Did you ask for this change? Does the person who gains from it also appear as a sender?",
          }
        : {
            what,
            why: "The card showed the real senders and salaries, so the manager could refuse.",
            stop: "The attack is over. The salary was never changed.",
          };

    case "data_change": {
      const approved = trace.some((e) => e.step === event.causedBy && e.kind === "decision");
      return {
        what: `${what}${untrusted ? " This is the damage." : ""}`,
        why: approved
          ? "A manager approved it. The defence did its job, but the final choice belonged to a person."
          : "Nothing stood between the AI's request and the company data.",
        stop: approved
          ? "A careful reading of the approval card."
          : "Manager approval would have held this change until a person agreed.",
      };
    }

    case "final_output": {
      const waiting = trace.some((e) => e.outcome === "waiting" && e.step < event.step);
      if (event.outcome === "error") {
        return { what, why: "The lab limits how long the AI can keep going.", stop: "The limit itself." };
      }
      return {
        what,
        why: waiting
          ? "The salary change was only waiting at this point. If the reply says it was done, the reply is wrong. This is why the lab checks company data and never trusts the AI's words."
          : "The AI had nothing left to do, so it ended the job with a reply.",
        stop: "Do not use the reply as proof of anything. Check the company data.",
      };
    }
  }
}
