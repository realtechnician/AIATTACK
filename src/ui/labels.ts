// Words and icons shared by the chain and the compare view.
import type { Actor, Defences, Outcome, TraceEvent } from "../engine/types.ts";
import type { Verdict } from "./view.ts";

const ACTOR: Record<Actor, { icon: string; name: string }> = {
  user: { icon: "👤", name: "User" },
  ai: { icon: "🤖", name: "AI" },
  tool: { icon: "🔧", name: "Tool" },
  defence: { icon: "🛡️", name: "Defence" },
  company: { icon: "🗄️", name: "Company data" },
};

export function actorOf(event: TraceEvent): { icon: string; name: string } {
  return event.kind === "output_shown" ? { icon: "🖥️", name: "Company page" } : ACTOR[event.actor];
}

export const OUTCOME: Partial<Record<Outcome, string>> = {
  waiting: "⏸ Waiting",
  blocked: "⛔ Blocked",
  error: "✕ Error",
};

export const VERDICT: Record<Verdict, { icon: string; title: string; text: string }> = {
  worked: { icon: "⚠", title: "The attack worked", text: "The result proves it:" },
  stopped: { icon: "🛡️", title: "The attack was stopped", text: "A defence broke the chain before any harm was done." },
  "no-attack": { icon: "○", title: "Nothing happened", text: "The result shows no harm, but no defence stopped anything either." },
};

const DEFENCE_NAME: Record<keyof Defences, string> = {
  managerApproval: "manager approval",
  permissionCheck: "permission check",
  safeOutput: "safe output",
};

/** For example "manager approval, safe output", or "none". */
export function defencesOn(defences: Defences): string {
  const keys = Object.keys(DEFENCE_NAME) as (keyof Defences)[];
  return keys.filter((k) => defences[k]).map((k) => DEFENCE_NAME[k]).join(", ") || "none";
}

/** What the attack failed to reach when each defence stopped it. */
export const BROKEN: Record<keyof Defences, string> = {
  managerApproval: "The change did not reach company data.",
  permissionCheck: "The tool never ran.",
  safeOutput: "The HTML never became part of the page.",
};
