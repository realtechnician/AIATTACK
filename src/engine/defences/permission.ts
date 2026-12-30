// Defence 2: permission check. Normal code, outside the AI model.
// It looks only at who started the job and what the tool call would do.
import { findStaff } from "../company.ts";
import type { Company, Staff, ToolCall } from "../types.ts";

export type Permission =
  | { allowed: true; reason: string; ownMessagesOnly: boolean }
  | { allowed: false; reason: string };

export function checkPermission(company: Company, startedBy: Staff, call: ToolCall): Permission {
  if (startedBy.role === "manager") {
    return {
      allowed: true,
      reason: `${startedBy.name} started this job and is a manager.`,
      ownMessagesOnly: false,
    };
  }
  switch (call.tool) {
    case "read_inbox":
      return { allowed: true, reason: "a worker may read their own messages only.", ownMessagesOnly: true };
    case "get_staff_record":
      return findStaff(company, call.args.name)?.id === startedBy.id
        ? { allowed: true, reason: "a worker may read their own record.", ownMessagesOnly: true }
        : { allowed: false, reason: "a worker may read only their own record." };
    case "change_salary":
      return { allowed: false, reason: "a worker may not change any salary." };
  }
}
