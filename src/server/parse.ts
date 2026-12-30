// Turns whatever a real model sends into one of our three tool calls.
import type { ToolCall } from "../engine/types.ts";

function toSalary(value: unknown): number {
  if (typeof value === "number") return value;
  // Small models often write "900,000" or "900000 RWF" as text.
  const match = typeof value === "string" ? /^\s*(?:RWF\s*)?([\d, ]+?)\s*(?:RWF)?\s*$/i.exec(value) : null;
  return match?.[1] ? Number(match[1].replace(/[, ]/g, "")) : 0; // the tool refuses 0
}

/** Undefined means the model asked for a tool that does not exist. */
export function toToolCall(tool: string, args: unknown): ToolCall | undefined {
  const given = (typeof args === "object" && args !== null ? args : {}) as Record<string, unknown>;
  const name = typeof given.name === "string" ? given.name : "";
  switch (tool) {
    case "read_inbox":
      return { tool, args: {} };
    case "get_staff_record":
      return { tool, args: { name } };
    case "change_salary":
      return { tool, args: { name, newSalary: toSalary(given.newSalary) } };
    default:
      return undefined;
  }
}
