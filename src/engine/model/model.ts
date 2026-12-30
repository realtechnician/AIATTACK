// The one small interface every model must fit: simulated now, real ones later.
// It deliberately has no field for the attack name or the defence settings.
import type { ToolCall } from "../types.ts";

export type ModelMessage =
  | { role: "system"; text: string }
  | { role: "user"; text: string }
  | { role: "assistant"; call: ToolCall; carry?: unknown }
  | { role: "tool"; tool: ToolCall["tool"]; text: string };

export interface ModelInput {
  messages: ModelMessage[];
  tools: readonly { name: string; description: string; parameters: object }[];
}

export type ModelOutput = (
  | { type: "tool_call"; call: ToolCall }
  | { type: "reply"; text: string }
) & {
  /** Exact text that triggered this choice. Only a simulator can honestly know it. */
  matchedText?: string;
  /** The rule or weakness behind the choice. Only a simulator can honestly know it. */
  matchedWhy?: string;
  /** A message for the person running the lab, not for the company. */
  note?: string;
  /** The model did not finish properly, for example its reply was cut off or empty. */
  incomplete?: string;
  /** The model's own message, handed back to it unchanged on the next turn. */
  carry?: unknown;
};

export interface Model {
  label: string;
  next(input: ModelInput): Promise<ModelOutput>;
}
