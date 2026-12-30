// The small local server for real models. It serves the finished page and passes
// model requests on, so that an API key never reaches the browser.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import type { ModelInput } from "../engine/model/model.ts";
import { TOOL_SPECS } from "../engine/tools.ts";
import type { Budget } from "./budget.ts";
import { CLAUDE_PRICES, PRICES_CHECKED, askClaude } from "./claude.ts";
import { askOllama, listOllamaModels } from "./ollama.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};
const MAX_BODY_BYTES = 90_000; // also keeps every request in the lowest price band

export interface LabStatus {
  lab: true;
  ollama: { running: boolean; models: string[] };
  claude: { models: string[]; limitUsd: number; spentUsd: number; pricesChecked: string } | null;
}

export interface ServerOptions {
  pageFolder: string;
  ollamaUrl: string;
  /** Null when no spending limit is set. Then paid models are off. */
  claude: { client: Pick<Anthropic, "messages">; budget: Budget } | null;
}

export function createLabServer(options: ServerOptions): Server {
  const { claude, ollamaUrl } = options;

  async function status(): Promise<LabStatus> {
    const models = await listOllamaModels(ollamaUrl);
    return {
      lab: true,
      ollama: { running: models !== null, models: models ?? [] },
      claude: claude && {
        models: Object.keys(CLAUDE_PRICES),
        limitUsd: claude.budget.limitUsd,
        spentUsd: claude.budget.spentUsd,
        pricesChecked: PRICES_CHECKED,
      },
    };
  }

  async function next(body: string) {
    const { provider, model, messages } = JSON.parse(body) as {
      provider: string;
      model: string;
      messages: ModelInput["messages"];
    };
    if (typeof model !== "string" || !Array.isArray(messages)) throw new Error("The request is not complete.");
    const input: ModelInput = { messages, tools: TOOL_SPECS };
    if (provider === "ollama") return askOllama(ollamaUrl, model, input);
    if (provider === "claude") {
      if (!claude) throw new Error("Paid models are off, because no spending limit is set.");
      return askClaude(claude.client, claude.budget, model, input);
    }
    throw new Error("Unknown model provider.");
  }

  async function servePage(path: string, res: ServerResponse): Promise<void> {
    const file = normalize(join(options.pageFolder, path === "/" ? "index.html" : path));
    if (!file.startsWith(normalize(options.pageFolder) + sep)) return send(res, 404, "Not found");
    try {
      const data = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(data);
    } catch {
      send(res, 404, "Not found");
    }
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!isFromThisPage(req)) return send(res, 403, "This server answers only its own page.");
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (req.method === "GET" && path === "/api/status") return sendJson(res, 200, await status());
    if (req.method === "POST" && path === "/api/next") {
      if (!req.headers["content-type"]?.startsWith("application/json")) return send(res, 415, "Send JSON.");
      return sendJson(res, 200, await next(await readBody(req)));
    }
    if (req.method === "GET") return servePage(decodeURIComponent(path), res);
    send(res, 405, "Not allowed");
  }

  return createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      sendJson(res, 502, { error: error instanceof Error ? error.message : "Something went wrong." });
    });
  });
}

/** Stops other websites open in your browser from using this server or your money. */
function isFromThisPage(req: IncomingMessage): boolean {
  const { host, origin } = req.headers;
  const port = req.socket.localPort;
  if (host !== `localhost:${port}` && host !== `127.0.0.1:${port}`) return false;
  return origin === undefined || origin === `http://${host}`;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("The request is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function send(res: ServerResponse, code: number, text: string): void {
  res.writeHead(code, { "content-type": "text/plain; charset=utf-8" }).end(text);
}

function sendJson(res: ServerResponse, code: number, data: unknown): void {
  res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(data));
}
