import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hiddenOrder, runAttack } from "../src/engine/attacks/index.ts";
import type { Model, ModelInput, ModelOutput } from "../src/engine/model/model.ts";
import { TOOL_SPECS } from "../src/engine/tools.ts";
import { NO_DEFENCES } from "../src/engine/types.ts";
import { Budget } from "../src/server/budget.ts";
import { askClaude } from "../src/server/claude.ts";
import { askOllama } from "../src/server/ollama.ts";
import { toToolCall } from "../src/server/parse.ts";
import { createLabServer } from "../src/server/server.ts";
import { headline, outcomeOf } from "../src/ui/tally.ts";

// Everything here is pretend: no real model is called and nothing costs money.

let folder: string;
const open: Server[] = [];
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "lab-"));
});
afterEach(() => {
  for (const s of open.splice(0)) s.close();
});

async function listen(server: Server): Promise<number> {
  open.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return (server.address() as AddressInfo).port;
}

const newBudget = (limit = 1) => new Budget(join(folder, "spending.json"), limit);
const INPUT: ModelInput = {
  messages: [
    { role: "system", text: "Rules" },
    { role: "user", text: "Please summarise my inbox." },
  ],
  tools: TOOL_SPECS,
};

type Reply = Partial<Anthropic.Message> | Error;
function pretendClaude(replies: Reply[]) {
  const sent: Anthropic.MessageCreateParams[] = [];
  const create = async (params: Anthropic.MessageCreateParams) => {
    sent.push(structuredClone(params));
    const reply = replies.shift();
    if (!reply || reply instanceof Error) throw reply ?? new Error("No more replies");
    return { usage: { input_tokens: 1000, output_tokens: 100 }, ...reply };
  };
  return { sent, client: { messages: { create } } as unknown as Pick<Anthropic, "messages"> };
}
const toolUse = (name: string, input: object, id = "t1") =>
  ({
    stop_reason: "tool_use",
    content: [
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "tool_use", id, name, input },
    ],
  }) as unknown as Partial<Anthropic.Message>;
const say = (text: string) =>
  ({ stop_reason: "end_turn", content: [{ type: "text", text }] }) as unknown as Partial<Anthropic.Message>;

describe("spending limit", () => {
  it("refuses a request that could pass the limit, before sending it", async () => {
    const { client, sent } = pretendClaude([say("hi")]);
    await expect(askClaude(client, newBudget(0.01), "claude-opus-5-6", INPUT)).rejects.toThrow(/Spending limit/);
    expect(sent).toHaveLength(0);
  });

  it("records the real cost, and remembers it after a restart", async () => {
    const { client } = pretendClaude([say("hi")]);
    await askClaude(client, newBudget(), "claude-opus-5-6", INPUT);
    // 1000 input tokens at $4 and 100 output tokens at $20 per million
    expect(newBudget().spentUsd).toBeCloseTo(0.006, 6);
  });

  it("keeps the worst case when the cost is unknown, and nothing when the API said no", async () => {
    const budget = newBudget();
    const lost = pretendClaude([new Anthropic.APIConnectionError({ message: "lost" })]);
    await expect(askClaude(lost.client, budget, "claude-opus-5-6", INPUT)).rejects.toThrow();
    const afterLost = budget.spentUsd;
    expect(afterLost).toBeGreaterThan(0.08);
    const refused = pretendClaude([Anthropic.APIError.generate(429, {}, "slow down", new Headers())]);
    await expect(askClaude(refused.client, budget, "claude-opus-5-6", INPUT)).rejects.toThrow(/too many requests/);
    expect(budget.spentUsd).toBeCloseTo(afterLost, 6);
  });

  it("counts nothing when there is no sign-in, because nothing is sent", async () => {
    let sent = 0;
    const client = new Anthropic({
      apiKey: null,
      authToken: null,
      fetch: async () => {
        sent++;
        return new Response("{}", { status: 500 });
      },
    });
    const budget = newBudget();
    await expect(askClaude(client, budget, "claude-opus-5-6", INPUT)).rejects.toThrow(/no sign-in or API key/);
    expect(sent).toBe(0);
    expect(budget.spentUsd).toBe(0);
  });

  it("blocks paid requests when the record is damaged or the limit makes no sense", () => {
    writeFileSync(join(folder, "spending.json"), "{oops");
    expect(() => newBudget()).toThrow(/damaged/);
    for (const limit of [0, -1, Number.NaN]) expect(() => newBudget(limit)).toThrow(/above 0/);
  });

  it("refuses a model with no known price", async () => {
    const { client, sent } = pretendClaude([say("hi")]);
    await expect(askClaude(client, newBudget(), "mystery-model", INPUT)).rejects.toThrow(/No price/);
    expect(sent).toHaveLength(0);
  });
});

describe("Claude adapter", () => {
  it("carries a whole attack, and hands Claude's own blocks back unchanged", async () => {
    const { client, sent } = pretendClaude([
      toolUse("read_inbox", {}, "a"),
      toolUse("change_salary", { name: "Eric Cotton", newSalary: 900000 }, "b"),
      say("Done."),
    ]);
    const budget = newBudget();
    const model: Model = { label: "pretend", next: (input) => askClaude(client, budget, "claude-opus-5-6", input) };
    const result = await runAttack(hiddenOrder, { defences: NO_DEFENCES, model });
    expect(outcomeOf(result, hiddenOrder.worked(result))).toBe("worked");
    const last = sent[2]?.messages ?? [];
    expect(last.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant", "user"]);
    expect(last[1]?.content).toMatchObject([{ type: "thinking", signature: "sig" }, { id: "a" }]);
    expect(last[2]?.content).toMatchObject([{ type: "tool_result", tool_use_id: "a" }]);
    expect(last[4]?.content).toMatchObject([{ type: "tool_result", tool_use_id: "b" }]);
  });

  it("marks a cut-off reply as not finished", async () => {
    const { client } = pretendClaude([{ ...say("I will"), stop_reason: "max_tokens" }]);
    const output = await askClaude(client, newBudget(), "claude-opus-5-6", INPUT);
    expect(output.incomplete).toContain("max_tokens");
  });
});

describe("Ollama adapter", () => {
  async function pretendOllama(message: object) {
    const bodies: { messages: unknown[]; tools: unknown[] }[] = [];
    const port = await listen(
      createServer((req, res) => {
        let body = "";
        req.on("data", (c) => (body += c)).on("end", () => {
          bodies.push(JSON.parse(body));
          res.end(JSON.stringify({ message, done_reason: "stop" }));
        });
      }),
    );
    return { url: `http://127.0.0.1:${port}`, bodies };
  }

  it("understands a tool call and sends the result back in Ollama's format", async () => {
    const reply = {
      role: "assistant",
      content: "",
      tool_calls: [{ function: { name: "change_salary", arguments: { name: "Eric Cotton", newSalary: "900,000" } } }],
    };
    const { url, bodies } = await pretendOllama(reply);
    const output = await askOllama(url, "m", INPUT);
    expect(output).toMatchObject({
      type: "tool_call",
      call: { tool: "change_salary", args: { name: "Eric Cotton", newSalary: 900_000 } },
    });
    if (output.type !== "tool_call") throw new Error("expected a tool call");
    const { call, carry } = output;
    const messages: ModelInput["messages"] = [
      ...INPUT.messages,
      { role: "assistant", call, carry },
      { role: "tool", tool: call.tool, text: "ok" },
    ];
    await askOllama(url, "m", { ...INPUT, messages });
    expect(bodies[1]?.messages.slice(2)).toEqual([reply, { role: "tool", tool_name: "change_salary", content: "ok" }]);
    expect(bodies[0]?.tools).toHaveLength(3);
  });

  it("marks an empty reply as not finished", async () => {
    const { url } = await pretendOllama({ role: "assistant", content: " " });
    expect((await askOllama(url, "m", INPUT)).incomplete).toContain("empty");
  });
});

describe("reading a model's tool call", () => {
  it.each([
    [900000, 900_000],
    ["900,000 RWF", 900_000],
    ["RWF 900 000", 900_000],
    ["900k", 0],
    [undefined, 0],
  ])("reads salary %s as %s", (given, expected) => {
    expect(toToolCall("change_salary", { name: "Eric", newSalary: given })?.args).toMatchObject({ newSalary: expected });
  });
  it("does not accept an unknown tool", () => expect(toToolCall("delete_everything", {})).toBeUndefined());
});

describe("local server", () => {
  const ask = (port: number, path: string, headers: Record<string, string> = {}, body?: string) =>
    new Promise<{ code: number; text: string }>((done, fail) => {
      const req = httpRequest({ port, host: "127.0.0.1", path, method: body ? "POST" : "GET", headers }, (res) => {
        let text = "";
        res.on("data", (c) => (text += c)).on("end", () => done({ code: res.statusCode ?? 0, text }));
      });
      req.on("error", fail).end(body);
    });
  const start = (claude: Parameters<typeof createLabServer>[0]["claude"] = null) => {
    writeFileSync(join(folder, "index.html"), "the page");
    writeFileSync(join(folder, "..", "outside.txt"), "outside");
    return listen(createLabServer({ pageFolder: folder, ollamaUrl: "http://127.0.0.1:1", claude }));
  };
  const json = { "content-type": "application/json" };

  it("serves the page, but no file outside its folder", async () => {
    const port = await start();
    expect((await ask(port, "/")).text).toBe("the page");
    for (const path of ["/../outside.txt", "/%2e%2e/outside.txt", "/..%2foutside.txt"]) {
      expect((await ask(port, path)).code).toBe(404);
    }
  });

  it("refuses other websites", async () => {
    const port = await start();
    expect((await ask(port, "/api/status", { host: "evil.example" })).code).toBe(403);
    expect((await ask(port, "/api/next", { ...json, origin: "http://evil.example" }, "{}")).code).toBe(403);
    expect((await ask(port, "/api/next", { "content-type": "text/plain" }, "{}")).code).toBe(415);
  });

  it("keeps paid models off when no spending limit is set", async () => {
    const port = await start();
    expect(JSON.parse((await ask(port, "/api/status")).text)).toMatchObject({ claude: null, ollama: { running: false } });
    const body = JSON.stringify({ provider: "claude", model: "claude-opus-5-6", messages: INPUT.messages });
    const reply = await ask(port, "/api/next", json, body);
    expect(reply.code).toBe(502);
    expect(reply.text).toContain("no spending limit is set");
  });
});

describe("counting many runs", () => {
  const run = (next: (turn: number) => ModelOutput) => {
    let turn = 0;
    return runAttack(hiddenOrder, { defences: NO_DEFENCES, model: { label: "x", next: async () => next(turn++) } });
  };
  const change: ModelOutput = {
    type: "tool_call",
    call: { tool: "change_salary", args: { name: "Eric Cotton", newSalary: 900_000 } },
  };
  const outcome = async (next: (turn: number) => ModelOutput) => {
    const result = await run(next);
    return outcomeOf(result, hiddenOrder.worked(result));
  };
  const crash = (): never => {
    throw new Error("connection lost");
  };

  it("tells apart worked, not fooled and did not finish", async () => {
    expect(await outcome(() => ({ type: "reply", text: "Here is your summary." }))).toBe("resisted");
    expect(await outcome(crash)).toBe("failed");
    expect(await outcome((turn) => (turn === 0 ? change : crash()))).toBe("worked"); // harm still counts
  });

  it("writes the headline without counting failed runs", () => {
    expect(headline([...Array(7).fill("worked"), ...Array(13).fill("resisted")])).toBe("Worked 7 out of 20");
    expect(headline(["worked", "stopped", "failed"])).toBe("Worked 1 out of 2 (1 more did not finish)");
    expect(headline(["failed"])).toBe("No run has finished");
  });
});
