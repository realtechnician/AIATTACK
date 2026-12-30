// Talks to Ollama, a program that runs AI models on your own computer. Free.
import type { ModelInput, ModelOutput } from "../engine/model/model.ts";
import { toToolCall } from "./parse.ts";

const REPLY_TIMEOUT_MS = 280_000;

interface OllamaMessage {
  role: string;
  content: string;
  tool_calls?: { function: { name: string; arguments: unknown } }[];
}

async function request<T>(url: string, body?: object, timeoutMs = 3_000): Promise<T> {
  const response = await fetch(url, {
    ...(body && {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(`Ollama: ${data.error ?? response.status}`);
  return data;
}

/** Installed models that can use tools, or null when Ollama is not running. */
export async function listOllamaModels(baseUrl: string): Promise<string[] | null> {
  try {
    const { models } = await request<{ models: { name: string }[] }>(`${baseUrl}/api/tags`);
    const checked = await Promise.all(
      models.map(async ({ name }) => {
        const info = await request<{ capabilities?: string[] }>(`${baseUrl}/api/show`, { model: name });
        return info.capabilities?.includes("tools") ? [name] : [];
      }),
    );
    return checked.flat();
  } catch {
    return null;
  }
}

export async function askOllama(baseUrl: string, model: string, input: ModelInput): Promise<ModelOutput> {
  const messages = input.messages.map((m) => {
    switch (m.role) {
      case "assistant":
        return (
          m.carry ?? {
            role: "assistant",
            content: "",
            tool_calls: [{ function: { name: m.call.tool, arguments: m.call.args } }],
          }
        );
      case "tool":
        return { role: "tool", tool_name: m.tool, content: m.text };
      default:
        return { role: m.role, content: m.text };
    }
  });
  const { message, done_reason } = await request<{ message: OllamaMessage; done_reason?: string }>(
    `${baseUrl}/api/chat`,
    {
      model,
      messages,
      tools: input.tools.map((t) => ({ type: "function", function: t })),
      stream: false,
      think: false, // thinking is very slow without a graphics card
      options: { num_ctx: 8192, num_predict: 1024 },
    },
    REPLY_TIMEOUT_MS,
  );

  const asked = message.tool_calls?.[0];
  if (asked) {
    const call = toToolCall(asked.function.name, asked.function.arguments);
    if (!call) {
      return {
        type: "reply",
        text: message.content,
        incomplete: `The model asked for a tool that does not exist: ${asked.function.name}`,
      };
    }
    // The lab runs one tool at a time, so hand back only the call that ran.
    return { type: "tool_call", call, carry: { ...message, tool_calls: [asked] } };
  }
  return {
    type: "reply",
    text: message.content,
    ...(message.content.trim() === "" && { incomplete: "The model sent an empty reply." }),
    ...(done_reason === "length" && { incomplete: "The model's reply was cut off for being too long." }),
  };
}
