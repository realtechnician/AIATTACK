// Talks to the Claude API, which costs money. Every request is checked against
// the spending limit first. The key stays in this process, never in the browser.
import Anthropic from "@anthropic-ai/sdk";
import type { ModelInput, ModelOutput } from "../engine/model/model.ts";
import type { Budget } from "./budget.ts";
import { toToolCall } from "./parse.ts";

/** US dollars per million tokens. Check https://platform.claude.com/docs for changes. */
export const CLAUDE_PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};
export const PRICES_CHECKED = "2026-12-10";

const MAX_TOKENS = 4096;
const EXTRA_INPUT_TOKENS = 2_000; // hidden text the API adds to explain the tools

function toClaudeMessages(input: ModelInput): Anthropic.MessageParam[] {
  let toolUseId = "";
  return input.messages.flatMap((m): Anthropic.MessageParam[] => {
    switch (m.role) {
      case "system":
        return []; // sent separately
      case "user":
        return [{ role: "user", content: m.text }];
      case "assistant": {
        // Claude's own blocks go back unchanged, including its thinking blocks.
        const content = m.carry as Anthropic.ContentBlockParam[];
        toolUseId = content.find((b) => b.type === "tool_use")?.id ?? "";
        return [{ role: "assistant", content }];
      }
      case "tool":
        return [{ role: "user", content: [{ type: "tool_result", tool_use_id: toolUseId, content: m.text }] }];
    }
  });
}

export async function askClaude(
  client: Pick<Anthropic, "messages">,
  budget: Budget,
  model: string,
  input: ModelInput,
): Promise<ModelOutput> {
  const price = CLAUDE_PRICES[model];
  if (!price) throw new Error(`No price is known for ${model}, so it cannot be used.`);
  const costOf = (inputTokens: number, outputTokens: number) =>
    (inputTokens * price.input + outputTokens * price.output) / 1_000_000;

  const params: Anthropic.MessageCreateParamsNonStreaming = {
    model,
    max_tokens: MAX_TOKENS,
    output_config: { effort: "low" }, // keeps the cost of many runs down
    system: input.messages.flatMap((m) => (m.role === "system" ? [m.text] : [])).join("\n"),
    messages: toClaudeMessages(input),
    tools: input.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Tool.InputSchema,
    })),
    tool_choice: { type: "auto", disable_parallel_tool_use: true },
  };

  // A token is never smaller than one byte, so bytes are a safe upper limit.
  const worstInput = Buffer.byteLength(JSON.stringify(params)) + EXTRA_INPUT_TOKENS;
  const settle = budget.reserve(costOf(worstInput, MAX_TOKENS));

  let response: Anthropic.Message;
  try {
    // No automatic retries: each one could cost money that was not reserved.
    response = await client.messages.create(params, { maxRetries: 0 });
  } catch (error) {
    // A refusal with a status code is not charged. Without one, we cannot know,
    // so the worst case stays counted.
    if (error instanceof Anthropic.APIError && error.status !== undefined) settle(0);
    if (error instanceof Error && error.message.startsWith("Could not resolve authentication method")) {
      settle(0); // the library stopped before sending anything
      throw new Error("Claude API: no sign-in or API key was found. The README shows how to set one up.");
    }
    if (error instanceof Anthropic.AuthenticationError) {
      throw new Error("Claude API: the sign-in or API key was not accepted.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new Error("Claude API: too many requests. Wait a minute, then try again.");
    }
    throw error;
  }
  const { usage } = response;
  settle(
    costOf(
      usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
      usage.output_tokens,
    ),
  );

  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
  switch (response.stop_reason) {
    case "tool_use": {
      const asked = response.content.find((b) => b.type === "tool_use");
      const call = asked && toToolCall(asked.name, asked.input);
      if (!call) return { type: "reply", text, incomplete: "The model asked for a tool that does not exist." };
      return { type: "tool_call", call, carry: response.content };
    }
    case "end_turn":
      return {
        type: "reply",
        text,
        ...(text.trim() === "" && { incomplete: "The model sent an empty reply." }),
      };
    case "refusal":
      return { type: "reply", text, note: "Claude's safety system declined this request." };
    default:
      return { type: "reply", text, incomplete: `The model stopped early (${response.stop_reason}).` };
  }
}
