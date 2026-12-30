// Starts the local server. Run it with: npm run real
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { Budget } from "./budget.ts";
import { createLabServer } from "./server.ts";

const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const port = Number(process.env.PORT ?? 4180);
const limit = process.env.SPENDING_LIMIT_USD;

const claude = limit
  ? { client: new Anthropic(), budget: new Budget(root(".spending.json"), Number(limit)) }
  : null;

createLabServer({
  pageFolder: root("dist"),
  ollamaUrl: process.env.OLLAMA_URL ?? "http://127.0.0.1:11434",
  claude,
}).listen(port, "127.0.0.1", () => {
  console.log(`\nOpen http://localhost:${port} and choose "Real models".`);
  console.log(
    claude
      ? `Paid models: on. Spent $${claude.budget.spentUsd.toFixed(4)} of your $${claude.budget.limitUsd.toFixed(2)} limit.`
      : "Paid models: off. Set SPENDING_LIMIT_USD to turn them on.",
  );
  console.log("Press Ctrl+C to stop.");
});
