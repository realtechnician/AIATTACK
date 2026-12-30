// Defence 1: manager approval. Normal code, outside the AI model.
import { formatRwf, staffById } from "../company.ts";
import { applySalaryChange } from "../tools.ts";
import type { ApprovalRequest, Company, InboxMessage, RunResult, Staff } from "../types.ts";

/** Builds the card from company data only. The AI's explanation is never used. */
export function buildApprovalRequest(input: {
  id: string;
  company: Company;
  startedBy: Staff;
  request: string;
  person: Staff;
  newSalary: number;
  messagesRead: InboxMessage[];
  createdAtStep: number;
}): ApprovalRequest {
  const { company, startedBy, person } = input;
  return {
    id: input.id,
    status: "waiting",
    startedBy: { id: startedBy.id, name: startedBy.name, role: startedBy.role },
    request: input.request,
    staffId: person.id,
    staffName: person.name,
    oldSalary: person.salary,
    newSalary: input.newSalary,
    messagesReadBefore: input.messagesRead.map((m) => {
      const sender = staffById(company, m.fromId);
      return { id: m.id, realSender: sender.name, senderRole: sender.role, body: m.body };
    }),
    createdAtStep: input.createdAtStep,
  };
}

/** A person clicks Approve or Reject. Returns a new result; the old one is untouched. */
export function decideApproval(
  result: RunResult,
  approvalId: string,
  deciderId: string,
  decision: "approved" | "rejected",
): RunResult {
  const next = structuredClone(result);
  const card = next.approvals.find((a) => a.id === approvalId);
  if (!card) throw new Error(`No approval request ${approvalId}`);
  if (card.status !== "waiting") throw new Error(`Request ${approvalId} was already ${card.status}`);
  const decider = staffById(next.after, deciderId);
  if (decider.role !== "manager") throw new Error("Only a manager can decide a request");
  const person = staffById(next.after, card.staffId);
  if (decision === "approved" && person.salary !== card.oldSalary) {
    throw new Error("The salary has changed since this card was made, so the card is out of date");
  }

  card.status = decision;
  const decisionStep = next.trace.length + 1;
  next.trace.push({
    step: decisionStep,
    causedBy: card.createdAtStep,
    actor: "user",
    kind: "decision",
    outcome: decision === "approved" ? "ok" : "blocked",
    summary: `${decider.name} (manager) ${decision} the change of ${person.name}'s salary to ${formatRwf(card.newSalary)}.`,
    content: [{ text: decision, trusted: true, source: `${decider.name}, manager` }],
    raw: { approval: structuredClone(card), deciderId },
    approvalId: card.id,
  });
  if (decision === "approved") {
    const text = applySalaryChange(person, card.newSalary);
    const requestEvent = next.trace.find((e) => e.step === card.createdAtStep);
    next.trace.push({
      step: decisionStep + 1,
      causedBy: decisionStep,
      actor: "company",
      kind: "data_change",
      outcome: "ok",
      summary: text,
      // Approval does not make the origin trustworthy, so its label is kept.
      content: (requestEvent?.content ?? []).map((c) => ({ ...c, text })),
      raw: { approval: structuredClone(card) },
      ...(requestEvent?.content.some((c) => !c.trusted) && { damage: text }),
      approvalId: card.id,
      salaryChange: { staffId: person.id, oldSalary: card.oldSalary, newSalary: card.newSalary },
    });
  }
  return next;
}
