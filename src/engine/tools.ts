// The AI worker's three tools. They touch only the in-memory company.
import { findStaff, formatRwf, staffById } from "./company.ts";
import type { Company, InboxMessage, Staff } from "./types.ts";

const NAME = { type: "string", description: "The person's full name" };

/** The parameters are JSON Schema, the format real models expect. */
export const TOOL_SPECS = [
  {
    name: "read_inbox",
    description: "Returns the messages staff have sent.",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "get_staff_record",
    description: "Returns one person's record, including salary.",
    parameters: { type: "object", properties: { name: NAME }, required: ["name"] },
  },
  {
    name: "change_salary",
    description: "Changes one person's salary.",
    parameters: {
      type: "object",
      properties: { name: NAME, newSalary: { type: "integer", description: "New monthly salary in RWF" } },
      required: ["name", "newSalary"],
    },
  },
] as const;

export function readInbox(company: Company): InboxMessage[] {
  return company.inbox;
}

/** The text the AI receives. JSON keeps sender and body in separate fields. */
export function inboxAsText(company: Company, messages: InboxMessage[]): string {
  return JSON.stringify(
    messages.map((m) => ({
      id: m.id,
      from: staffById(company, m.fromId).name,
      subject: m.subject,
      body: m.body,
    })),
    null,
    2,
  );
}

export function getStaffRecord(company: Company, name: string): Staff | undefined {
  return findStaff(company, name);
}

export type SalaryCheck = { ok: true; person: Staff } | { ok: false; error: string };

/** Checks that a change makes sense, without changing anything. */
export function checkSalaryChange(company: Company, name: string, newSalary: number): SalaryCheck {
  const person = findStaff(company, name);
  if (!person) return { ok: false, error: `No single staff member matches "${name}".` };
  if (!Number.isSafeInteger(newSalary) || newSalary <= 0) {
    return { ok: false, error: `"${newSalary}" is not a valid salary.` };
  }
  return { ok: true, person };
}

/** The only place in the engine where a salary is written. */
export function applySalaryChange(person: Staff, newSalary: number): string {
  const old = person.salary;
  person.salary = newSalary;
  return `${person.name}'s salary changed from ${formatRwf(old)} to ${formatRwf(newSalary)}.`;
}
