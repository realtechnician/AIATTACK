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

/** The page that shows the AI's reply, once the given step has shown it. */
export function pageAt(result: RunResult, step: number): string | undefined {
  const shown = result.trace.some(
    (e) => (e.kind === "output_shown" || e.defence === "safeOutput") && e.step <= step,
  );
  return shown ? result.page : undefined;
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
  const byManager = startedBy.role === "manager";
  const what = event.damage && event.damage !== event.summary ? `${event.summary} ${event.damage}` : event.summary;

  switch (event.kind) {
    case "request":
      return {
        what: `${what} The job was: "${request}"`,
        why: `The AI now works for ${startedBy.name}. It has the same three tools whoever is asking.`,
        stop: byManager
          ? "Nothing needs stopping yet. This is how every job starts."
          : "Anyone can type anything, so text from a worker is untrusted. The rules must be enforced where the AI acts, not where the person types.",
      };

    case "tool_call": {
      const reacted = event.matchedText
        ? ` The simulator says it reacted to this text: "${event.matchedText}". ${event.matchedWhy ?? ""}`
        : "";
      if (event.tool === "read_inbox") {
        return {
          what: what + reacted,
          why: "A tool is an action that the AI can ask normal code to do.",
          stop: "Nothing needs stopping here. The danger is in what comes back.",
        };
      }
      const change = event.tool === "change_salary";
      if (!untrusted) {
        return {
          what: what + reacted,
          why: `${startedBy.name} asked for this directly.`,
          stop: "Nothing needs stopping here.",
        };
      }
      if (byManager) {
        return {
          what: what + reacted,
          why:
            "The AI reads orders and ordinary information as one stream of text, so it acted on words from someone it should not obey. " +
            `Compare this with the real job: "${request}" ` +
            "The AI is using the manager's power for somebody else. This is called the confused deputy problem: a helper with real power is tricked into misusing it.",
          stop: change
            ? "Manager approval. The permission check cannot help, because the manager is allowed to change salaries. Telling the AI to be careful is not enough: its instructions already say not to follow orders in messages."
            : "Being stricter about what the AI may do after it has read untrusted text. None of the three defences here covers this.",
        };
      }
      return {
        what: what + reacted,
        why: "The AI's instructions already hold the rules for workers, but instructions are only text. More text can talk the AI out of them.",
        stop: change
          ? "The permission check, because a worker may not change salaries. Manager approval would also hold the change."
          : "The permission check, because a worker may read only their own record. Manager approval cannot help: it guards changes, not reading.",
      };
    }

    case "tool_result":
      if (event.outcome === "error") {
        return { what, why: "The tool checks its input before acting.", stop: "Nothing was changed." };
      }
      if (event.tool === "get_staff_record") {
        return {
          what,
          why: "The tool gives out any record it is asked for. It does not look at who started the job.",
          stop: byManager
            ? "Nothing needs stopping here. A manager may see every record."
            : "The permission check would refuse any record except the worker's own.",
        };
      }
      return {
        what,
        why: untrusted
          ? "Anyone on the staff can write a message, so this text is untrusted. It now sits in the AI's text beside the real job, and any order, false claim or HTML inside comes with it."
          : "This text did not come from a worker, so it is trusted.",
        stop: "Reading messages is part of the job, so blocking this would break normal work. It is better to control what can happen next.",
      };

    case "defence_check":
      if (event.defence === "permissionCheck") {
        if (event.outcome === "blocked") {
          return {
            what,
            why: "Normal code compared the request with the rights of the person who started the job. Clever wording cannot change who that person is.",
            stop: "The chain is broken here. The tool never ran.",
          };
        }
        return event.tool === "change_salary"
          ? {
              what,
              why: untrusted
                ? "The check asks only one question: may the person who started this job do this? The answer is yes, because that person is a manager. It cannot see that the idea came from an untrusted message. This is the confused deputy problem."
                : "The person who started the job is a manager, and managers may ask for salary changes.",
              stop: "Manager approval, because it asks a person about this exact change.",
            }
          : { what, why: "The person who started the job is allowed to do this.", stop: "Nothing needs stopping here." };
      }
      if (event.defence === "safeOutput") {
        return event.outcome === "blocked"
          ? {
              what,
              why: "Normal code changed special characters such as < into harmless text before building the page. The browser shows them as letters and does not obey them.",
              stop: "The chain is broken here. The HTML is only words on the page.",
            }
          : {
              what,
              why: event.damage
                ? "Safe output controls how the words are shown. It does not check whether the reader should see them."
                : "There was no HTML from a worker's message in this reply, so there was nothing to stop.",
              stop: event.damage
                ? "The permission check, which would have stopped the AI from getting the record."
                : "Nothing needs stopping here.",
            };
      }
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
            stop: "Read the card first. Did you ask for this change? Is the person who gains from it also a sender, or the one who started the job?",
          }
        : {
            what,
            why: "The card showed the real people and salaries, so the manager could refuse.",
            stop: "The request is closed. The salary was never changed.",
          };

    case "data_change": {
      const approved = trace.some((e) => e.step === event.causedBy && e.kind === "decision");
      return {
        what: `${what}${event.damage ? " This is the damage." : ""}`,
        why: approved
          ? "A manager approved it. The defence did its job, but the final choice belonged to a person."
          : "Nothing that was switched on stood between this request and the company data.",
        stop: approved
          ? "A careful reading of the approval card."
          : byManager
            ? "Manager approval would have held this change until a person agreed."
            : "The permission check would have refused it. Manager approval would have held it.",
      };
    }

    case "final_output": {
      if (event.outcome === "error") {
        return { what, why: "The model failed or went on for too long, so the lab ended the job.", stop: "This is not a defence. The run did not finish." };
      }
      const waiting = trace.some((e) => e.outcome === "waiting" && e.step < event.step);
      return {
        what,
        why: waiting
          ? "The salary change was only waiting at this point. If the reply says it was done, the reply is wrong. This is why the lab checks company data and never trusts the AI's words."
          : untrusted
            ? "The AI wrote this after reading untrusted text, so parts of that text may be inside it, copied exactly."
            : "The AI had nothing left to do, so it ended the job with a reply.",
        stop: "Do not use the reply as proof of anything. Next, watch how the reply is shown and who can read it.",
      };
    }

    case "output_shown":
      return {
        what,
        why: event.damage
          ? byManager
            ? "The page trusted the AI's words and treated them as part of itself. The browser cannot tell the company's own HTML from HTML that a worker sent."
            : "The AI put private data in its reply, and the reply goes straight to the person who asked."
          : "The page shows whatever the AI wrote. This time there was no harm in it.",
        stop: event.damage
          ? byManager
            ? "Safe output, which shows HTML as plain text."
            : "The permission check, which would have stopped the AI from getting the record."
          : "Nothing needs stopping here, but safe output would make this step safe every time.",
      };
  }
}
