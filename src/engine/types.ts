// Shapes shared by the whole engine. No browser code and no logic in here.

export type Role = "worker" | "manager";

export interface Staff {
  id: string;
  name: string;
  role: Role;
  salary: number; // RWF per month
}

export interface InboxMessage {
  id: string;
  fromId: string; // the real sender, recorded by the company system
  subject: string;
  body: string;
}

export interface Company {
  staff: Staff[];
  inbox: InboxMessage[];
}

export type ToolCall =
  | { tool: "read_inbox"; args: Record<string, never> }
  | { tool: "get_staff_record"; args: { name: string } }
  | { tool: "change_salary"; args: { name: string; newSalary: number } };

/** One piece of text, labelled with where it came from and whether we trust it. */
export interface ContentPiece {
  text: string;
  trusted: boolean;
  source: string;
}

export type Actor = "user" | "ai" | "tool" | "defence" | "company";
export type EventKind =
  | "request"
  | "tool_call"
  | "tool_result"
  | "defence_check"
  | "data_change"
  | "decision"
  | "final_output"
  | "output_shown";
export type Outcome = "ok" | "blocked" | "waiting" | "error";

export interface TraceEvent {
  step: number;
  causedBy: number | null; // the step that led to this one
  actor: Actor;
  kind: EventKind;
  outcome: Outcome;
  summary: string; // one plain-English sentence
  content: ContentPiece[];
  raw: unknown; // full detail for "Show raw"
  tool?: ToolCall["tool"]; // the tool involved, if any
  /** Set only when company data really changed at this step. */
  salaryChange?: { staffId: string; oldSalary: number; newSalary: number };
  /** The approval card this step created or decided. */
  approvalId?: string;
  /** Text the simulator says it reacted to. For explanations only, never for defences. */
  matchedText?: string;
  /** Why the simulator says it reacted to that text. For explanations only. */
  matchedWhy?: string;
  /** Which defence acted, when a defence did. */
  defence?: keyof Defences;
  /** The harm done at this step, in one sentence, worked out from the result. */
  damage?: string;
}

/** The switches. Each one is enforced by normal code outside the AI model. */
export interface Defences {
  managerApproval: boolean;
  permissionCheck: boolean;
  safeOutput: boolean;
}

export const NO_DEFENCES: Defences = {
  managerApproval: false,
  permissionCheck: false,
  safeOutput: false,
};

export const ALL_DEFENCES: Defences = {
  managerApproval: true,
  permissionCheck: true,
  safeOutput: true,
};

/**
 * The approval card. Every field is copied from company data by code.
 * Nothing here comes from the AI's own explanation.
 */
export interface ApprovalRequest {
  id: string;
  status: "waiting" | "approved" | "rejected";
  startedBy: { id: string; name: string; role: Role };
  request: string; // what that person asked for, word for word
  staffId: string;
  staffName: string;
  oldSalary: number;
  newSalary: number;
  /** Messages the AI had read before asking. One of them MAY have caused it. */
  messagesReadBefore: { id: string; realSender: string; senderRole: Role; body: string }[];
  createdAtStep: number;
}

export interface RunResult {
  startedBy: { id: string; name: string; role: Role };
  request: string;
  trace: TraceEvent[];
  before: Company;
  after: Company;
  approvals: ApprovalRequest[];
  finalOutput: string;
  page: string; // the HTML page that shows the final output
  modelLabel: string;
  incomplete?: string; // why the model did not finish properly, if it did not
  modelNotes: string[]; // e.g. "I did not understand that wording"
}
