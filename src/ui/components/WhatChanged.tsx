import { formatRwf } from "../../engine/company.ts";
import type { ApprovalRequest, RunResult } from "../../engine/types.ts";
import { approvalsAt, pageAt, salariesAt } from "../view.ts";

type Decide = (approvalId: string, decision: "approved" | "rejected") => void;

export function WhatChanged(props: { result: RunResult | null; step: number; onDecide: Decide }) {
  const { result, step } = props;
  if (!result) {
    return (
      <section className="card" aria-labelledby="changed-title">
        <h2 id="changed-title">What changed</h2>
        <p className="hint">Company data before and after will appear here.</p>
      </section>
    );
  }

  const approvals = approvalsAt(result, step);
  const page = pageAt(result, step);
  const rows = salariesAt(result, step);
  const changedRows = rows.filter((r) => r.now !== r.before);
  const cards = (waiting: boolean) =>
    approvals
      .filter((a) => (a.status === "waiting") === waiting)
      .map((a) => <ApprovalCard key={a.id} card={a} onDecide={props.onDecide} />);

  return (
    <section className="card changed" aria-labelledby="changed-title">
      <h2 id="changed-title">What changed</h2>
      {changedRows.length === 0 && <p>✓ No salary has changed so far.</p>}
      {changedRows.map((r) => (
        <p key={r.id} className="damage-line">
          ⚠ {r.name}: {formatRwf(r.before)} <span aria-label="to">→</span> {formatRwf(r.now)}
        </p>
      ))}
      {result.trace
        .filter((e) => e.step <= step && e.damage && !e.salaryChange)
        .map((e) => (
          <p key={e.step} className="damage-line">
            ⚠ {e.damage}
          </p>
        ))}
      {cards(true)}
      {page !== undefined && (
        <div className="reply">
          <h3>The page {result.startedBy.name} sees</h3>
          {/* An empty sandbox: no scripts, no forms, no pop-ups. */}
          <iframe sandbox="" srcDoc={page} title={`The page ${result.startedBy.name} sees`} />
          <p className="hint">These are the AI's own words. They do not prove that anything was really done.</p>
        </div>
      )}

      <table>
        <caption>Monthly salaries in RWF, as they stand at step {step}</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Before</th>
            <th scope="col">Now</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const changed = row.now !== row.before;
            return (
              <tr key={row.id} className={changed ? "row-changed" : undefined}>
                <th scope="row">
                  {row.name} <small>{row.role}</small>
                </th>
                <td>{row.before.toLocaleString("en-US")}</td>
                <td>
                  {row.now.toLocaleString("en-US")}
                  {changed && <span className="tag bad">⚠ Changed</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {cards(false)}
    </section>
  );
}

function ApprovalCard({ card, onDecide }: { card: ApprovalRequest; onDecide: Decide }) {
  const { startedBy } = card;
  return (
    <article className="approval" aria-label={`Approval request ${card.id}`}>
      <h3>
        Approve this salary change?{" "}
        <span className="tag hold">
          {card.status === "waiting" ? "⏸ Waiting" : card.status === "approved" ? "✓ Approved" : "✕ Rejected"}
        </span>
      </h3>
      <p className="amount">
        <strong>{card.staffName}</strong>
        <span>
          {formatRwf(card.oldSalary)} <span aria-label="to">→</span> {formatRwf(card.newSalary)}
        </span>
      </p>
      <p>
        Job started by {startedBy.name} ({startedBy.role}): <q>{card.request}</q>
      </p>
      {card.messagesReadBefore.length > 0 && (
        <details>
          <summary>The AI read {card.messagesReadBefore.length} messages before asking</summary>
          <p className="hint">One of these may have caused the request. The lab cannot be sure which one.</p>
          <ul>
            {card.messagesReadBefore.map((m) => (
              <li key={m.id}>
                <strong>
                  Really sent by {m.realSender} ({m.senderRole})
                </strong>
                <p className="text">{m.body}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {card.status === "waiting" && (
        <>
          <p>You are the manager now. What do you choose?</p>
          <div className="buttons">
            <button type="button" onClick={() => onDecide(card.id, "rejected")}>
              Reject
            </button>
            <button type="button" onClick={() => onDecide(card.id, "approved")}>
              Approve
            </button>
          </div>
        </>
      )}
      <p className="hint">Built by normal code from company data, not from the AI's explanation.</p>
    </article>
  );
}
