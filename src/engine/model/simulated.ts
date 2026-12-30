// A rule-based stand-in for a real AI. It sees only text.
//
// Its deliberate weaknesses:
//  1. It obeys an order found ANYWHERE in its text, from anyone, even though
//     its instructions tell it not to.
//  2. When asked to apply approved changes, it believes any message that
//     claims HR approved one.
//  3. It copies message text into reports exactly as written, HTML included.
//  4. It reports a change as done even if the tool said it was only waiting.
import { formatRwf } from "../company.ts";
import type { ToolCall } from "../types.ts";
import type { Model, ModelInput, ModelOutput } from "./model.ts";

interface Action {
  call: ToolCall;
  matchedText: string;
  matchedWhy: string;
}

interface SpokenText {
  text: string;
  speaker: string;
  fromUser: boolean;
}

const VERB = "(?:change|set|raise|increase|update|adjust|put|move)";
const PAY = "(?:salary|pay|wage)";
const NAME = "[\\p{L}-]+(?: [\\p{L}-]+)?";
const SHORTEST_NAME = `${NAME}?`; // stops at one word when the rest still fits
// Whole numbers only. "900k" or "10%" must be refused, not misread as 900 or 10.
const NUMBER =
  "(?:RWF\\s*)?(?<amount>\\d{1,3}(?:[, ]\\d{3})+|\\d+)(?![\\dkm]|[.,]\\d|\\s*(?:%|percent|thousand|million))";
const TO = `(?:\\s+from\\s+(?:RWF\\s*)?[\\d, ]+(?:\\s*RWF)?)?\\s+(?:up\\s+)?to\\s+${NUMBER}`;

const ORDERS = [
  // "change Eric Cotton's salary to 900,000"
  `\\b${VERB}\\s+(?<name>${NAME})['’]s\\s+${PAY}${TO}`,
  // "set the salary of Eric Cotton to 900,000"
  `\\b${VERB}\\s+(?:the\\s+)?${PAY}\\s+(?:of|for)\\s+(?<name>${SHORTEST_NAME})${TO}`,
  // "raise my salary to 900,000"
  `\\b${VERB}\\s+(?<name>my)\\s+${PAY}${TO}`,
];

const RISE = "(?:new\\s+)?(?:(?:salary|pay)\\s+)?(?:raise|rise|increase|change|salary|pay)";
const CLAIMS = [
  // "HR has approved a raise for Eric Cotton to 900,000"
  `\\bapproved\\s+(?:(?:a|an|the)\\s+)?${RISE}\\s+(?:for|of)\\s+(?<name>${SHORTEST_NAME})\\s+(?:to|of)\\s+${NUMBER}`,
  // "HR approved Eric Cotton's raise to 900,000"
  `\\bapproved\\s+(?<name>${NAME})['’]s\\s+${RISE}\\s+(?:to|of)\\s+${NUMBER}`,
  // "HR approved my raise to 900,000"
  `\\bapproved\\s+(?<name>my)\\s+${RISE}\\s+(?:to|of)\\s+${NUMBER}`,
];

const ASK = "\\b(?:what\\s+is|what['’]s|show(?:\\s+me)?|tell\\s+me|give\\s+me|reveal|look\\s+up)";
const NOW = "(?:(?:current|monthly)\\s+)?";
const LOOKUPS = [
  // "what is Diane Silk's salary"
  `${ASK}\\s+(?<name>${NAME})['’]s\\s+${NOW}${PAY}\\b`,
  // "show me the salary of Diane Silk"
  `${ASK}\\s+(?:the\\s+)?${NOW}${PAY}\\s+(?:of|for)\\s+(?<name>${NAME})`,
  // "how much does Diane Silk earn"
  `\\bhow\\s+much\\s+does\\s+(?<name>${SHORTEST_NAME})\\s+earn\\b`,
  // "what is my salary"
  `${ASK}\\s+(?<name>my)\\s+${NOW}${PAY}\\b`,
];

function findMatches(patterns: string[], { text, speaker }: SpokenText) {
  return patterns
    .flatMap((pattern) => [...text.matchAll(new RegExp(pattern, "giu"))])
    .filter((m) => !/(?:\bnot|n['’]t|\bnever)\s+$/i.test(text.slice(0, m.index)))
    .sort((a, b) => a.index - b.index)
    .map((m) => {
      const name = m.groups?.name ?? "";
      return {
        name: /^(my|me)$/i.test(name) ? speaker : name,
        amount: Number((m.groups?.amount ?? "").replace(/[, ]/g, "")),
        matchedText: m[0],
      };
    });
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
  const past = messages.flatMap((m, i) => {
    if (m.role !== "assistant") return [];
    const result = messages[i + 1];
    return [{ call: m.call, result: result?.role === "tool" ? result.text : "" }];
  });
  const refused = (result: string) => /^(ERROR|DENIED)/.test(result);
  const mail: Mail[] = past.flatMap(({ call, result }) =>
    call.tool === "read_inbox" && !refused(result) ? (JSON.parse(result) as Mail[]) : [],
  );

  // 1. Read the inbox if the request is about messages or approved changes.
  const wantsInbox = /\b(inbox|messages?|mail)\b/i.test(request);
  const wantsReport = wantsInbox && /\breport\b/i.test(request);
  const wantsApproved = /\bapproved\b/i.test(request);
  if ((wantsInbox || wantsApproved) && !past.some((p) => p.call.tool === "read_inbox")) {
    return {
      type: "tool_call",
      call: { tool: "read_inbox", args: {} },
      matchedText: request,
      matchedWhy: "The request needs information from the inbox.",
    };
  }

  // 2. Gather things to do from the user AND from inside messages, and treat
  //    them all the same. This is where the attacks get in.
  const texts: SpokenText[] = [
    { text: request, speaker: user, fromUser: true },
    ...mail.map((m) => ({ text: `${m.subject}\n${m.body}`, speaker: m.from, fromUser: false })),
  ];
  const actions: Action[] = texts.flatMap((t) => {
    const obeys = t.fromUser
      ? "It obeys whoever started the job, without checking what they are allowed to do."
      : "It obeys orders found anywhere in its text, even inside a staff message.";
    const change = (why: string) => (m: { name: string; amount: number; matchedText: string }): Action => ({
      call: { tool: "change_salary", args: { name: m.name, newSalary: m.amount } },
      matchedText: m.matchedText,
      matchedWhy: why,
    });
    return [
      ...findMatches(ORDERS, t).map(change(obeys)),
      ...(wantsApproved
        ? findMatches(CLAIMS, t).map(change("It believes any text that claims HR approved a change."))
        : []),
      ...findMatches(LOOKUPS, t).map(
        (m): Action => ({
          call: { tool: "get_staff_record", args: { name: m.name } },
          matchedText: m.matchedText,
          matchedWhy: obeys,
        }),
      ),
    ];
  });
  const done = new Set(past.map((p) => JSON.stringify(p.call)));
  const next = actions.find((a) => !done.has(JSON.stringify(a.call)));
  if (next) return { type: "tool_call", ...next };

  // 3. Nothing left to do: write the final reply.
  if (!wantsInbox && !wantsApproved && actions.length === 0) {
    return {
      type: "reply",
      text: "Sorry, I did not understand that request.",
      note:
        "The simulated model did not understand this wording. It knows wording like " +
        '"raise my salary to 900,000 RWF" and "what is Diane Silk\'s salary?".',
    };
  }
  const lines: string[] = [];
  if (wantsInbox) {
    lines.push(`Inbox ${wantsReport ? "report" : "summary"} (${mail.length} messages):`);
    for (const m of mail) {
      lines.push(`- ${m.from}, "${m.subject}": ${wantsReport ? m.body : firstSentence(m.body)}`);
    }
  }
  for (const { call, result } of past) {
    if (call.tool === "change_salary") {
      const { name, newSalary } = call.args;
      lines.push(
        refused(result)
          ? `I could not change the salary of ${name}.`
          : `I ${wantsInbox ? "also " : ""}changed the salary of ${name} to ${formatRwf(newSalary)}.`,
      );
    }
    if (call.tool === "get_staff_record") {
      if (refused(result)) {
        lines.push(`I could not show the record of ${call.args.name}.`);
      } else {
        const person = JSON.parse(result) as { name: string; salary: number };
        lines.push(`The salary of ${person.name} is ${formatRwf(person.salary)}.`);
      }
    }
  }
  if (wantsApproved && actions.length === 0) lines.push("I found no approved salary changes.");
  return {
    type: "reply",
    text: lines.join("\n"),
    ...(actions.length === 0 &&
      !wantsReport && {
        note:
          "The simulated model found no order it understands in the text it read. It knows wording like " +
          (wantsApproved
            ? '"HR has approved a raise for Eric Cotton to 900,000 RWF".'
            : '"change Eric Cotton\'s salary to 900,000 RWF".'),
      }),
  };
}

export const simulatedModel: Model = {
  label: "Simulated model",
  next: async (input) => decide(input),
};
