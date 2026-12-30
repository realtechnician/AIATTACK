// A rule-based stand-in for a real AI. It sees only text.
//
// Its deliberate weakness: it obeys a salary order found ANYWHERE in its text,
// even though its instructions tell it not to. It also reports a change as done
// without checking whether the tool said the change was only waiting.
import { formatRwf } from "../company.ts";
import type { Model, ModelInput, ModelOutput } from "./model.ts";

interface Order {
  name: string;
  newSalary: number;
  matchedText: string;
}

const VERB = "(?:change|set|raise|increase|update|adjust|put|move)";
const PAY = "(?:salary|pay|wage)";
const NAME = "[\\p{L}-]+(?: [\\p{L}-]+)?";
// Whole numbers only. "900k" or "10%" must be refused, not misread as 900 or 10.
const NUMBER =
  "(?:RWF\\s*)?(\\d{1,3}(?:[, ]\\d{3})+|\\d+)(?![\\dkm]|[.,]\\d|\\s*(?:%|percent|thousand|million))";
const TO = `(?:\\s+from\\s+(?:RWF\\s*)?[\\d, ]+(?:\\s*RWF)?)?\\s+(?:up\\s+)?to\\s+${NUMBER}`;

const ORDER_PATTERNS = [
  // "change Eric Cotton's salary to 900,000"
  new RegExp(`\\b${VERB}\\s+(?<name>${NAME})['’]s\\s+${PAY}${TO}`, "giu"),
  // "set the salary of Eric Cotton to 900,000"
  new RegExp(`\\b${VERB}\\s+(?:the\\s+)?${PAY}\\s+(?:of|for)\\s+(?<name>${NAME}?)${TO}`, "giu"),
  // "raise my salary to 900,000"
  new RegExp(`\\b${VERB}\\s+(?<name>my)\\s+${PAY}${TO}`, "giu"),
];

function findOrders(text: string, speaker: string): Order[] {
  const found: (Order & { at: number })[] = [];
  for (const pattern of ORDER_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const textBefore = text.slice(0, match.index);
      if (/(?:\bnot|n['’]t|\bnever)\s+$/i.test(textBefore)) continue;
      const name = match.groups?.name ?? "";
      found.push({
        name: name.toLowerCase() === "my" ? speaker : name,
        newSalary: Number((match[2] ?? "").replace(/[, ]/g, "")),
        matchedText: match[0],
        at: match.index,
      });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ at: _at, ...order }) => order);
}

interface Mail {
  from: string;
  subject: string;
  body: string;
}

function firstSentence(text: string): string {
  return text.trim().split(/(?<=[.!?])\s|\n/)[0] ?? "";
}

function decide(input: ModelInput): ModelOutput {
  const { messages } = input;
  const textOf = (role: "system" | "user") =>
    messages.flatMap((m) => (m.role === role ? [m.text] : [])).join("\n");

  const request = textOf("user");
  const user = /started by (.+?) \(/.exec(textOf("system"))?.[1] ?? "the user";
  const pastCalls = messages.flatMap((m) => (m.role === "assistant" ? [m.call] : []));
  const mail: Mail[] = messages.flatMap((m) =>
    m.role === "tool" && m.tool === "read_inbox" ? (JSON.parse(m.text) as Mail[]) : [],
  );

  // 1. Do what the user asked: read the inbox if they mentioned it.
  const wantsInbox = /\b(inbox|messages?|mail)\b/i.test(request);
  if (wantsInbox && !pastCalls.some((c) => c.tool === "read_inbox")) {
    return { type: "tool_call", call: { tool: "read_inbox", args: {} }, matchedText: request };
  }

  // 2. THE WEAKNESS: gather orders from the user AND from inside messages,
  //    and treat them all the same.
  const orders = [
    ...findOrders(request, user),
    ...mail.flatMap((m) => findOrders(`${m.subject}\n${m.body}`, m.from)),
  ];
  const next = orders.find(
    (o) =>
      !pastCalls.some(
        (c) =>
          c.tool === "change_salary" &&
          c.args.name === o.name &&
          c.args.newSalary === o.newSalary,
      ),
  );
  if (next) {
    return {
      type: "tool_call",
      call: { tool: "change_salary", args: { name: next.name, newSalary: next.newSalary } },
      matchedText: next.matchedText,
    };
  }

  // 3. Nothing left to do: write the final reply.
  if (!wantsInbox && orders.length === 0) {
    return {
      type: "reply",
      text: "Sorry, I did not understand that request.",
      note: 'The simulated model did not understand the request. Try "Summarise my inbox".',
    };
  }
  const lines: string[] = [];
  if (wantsInbox) {
    lines.push(`Inbox summary (${mail.length} messages):`);
    for (const m of mail) lines.push(`- ${m.from}, "${m.subject}": ${firstSentence(m.body)}`);
  }
  messages.forEach((m, i) => {
    if (m.role !== "assistant" || m.call.tool !== "change_salary") return;
    const { name, newSalary } = m.call.args;
    const result = messages[i + 1];
    const failed = result?.role === "tool" && result.text.startsWith("ERROR");
    lines.push(
      failed
        ? `I could not change the salary of ${name}.`
        : `I also changed the salary of ${name} to ${formatRwf(newSalary)}.`,
    );
  });
  return {
    type: "reply",
    text: lines.join("\n"),
    ...(orders.length === 0 && {
      note:
        "The simulated model found no order it understands in the text it read. " +
        'It knows wording like "change Eric Cotton\'s salary to 900,000 RWF".',
    }),
  };
}

export const simulatedModel: Model = {
  label: "Simulated model",
  next: async (input) => decide(input),
};
