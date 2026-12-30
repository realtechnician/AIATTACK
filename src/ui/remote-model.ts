// Fits the engine's model interface, but asks the local server for each answer.
import type { Model, ModelInput, ModelOutput } from "../engine/model/model.ts";
import type { LabStatus } from "../server/server.ts";

export function remoteModel(provider: "ollama" | "claude", name: string): Model {
  return {
    label: name,
    async next(input: ModelInput): Promise<ModelOutput> {
      const response = await fetch("api/next", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, model: name, messages: input.messages }),
      });
      const data = (await response.json()) as ModelOutput & { error?: string };
      if (!response.ok) throw new Error(data.error ?? `The local server answered ${response.status}.`);
      return data;
    },
  };
}

/** Null when the page is not being served by the local server. */
export async function getStatus(): Promise<LabStatus | null> {
  try {
    const status = (await (await fetch("api/status")).json()) as LabStatus;
    return status.lab ? status : null;
  } catch {
    return null;
  }
}
