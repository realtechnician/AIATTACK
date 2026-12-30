import { useEffect, useRef } from "react";
import type { Actor, Defences, Outcome, RunResult, TraceEvent } from "../../engine/types.ts";
import { breaksChain, verdictOf } from "../view.ts";

const ACTOR: Record<Actor, { icon: string; name: string }> = {
  user: { icon: "👤", name: "User" },
  ai: { icon: "🤖", name: "AI" },
  tool: { icon: "🔧", name: "Tool" },
  defence: { icon: "🛡️", name: "Defence" },
  company: { icon: "🗄️", name: "Company data" },
};

const OUTCOME: Partial<Record<Outcome, string>> = {
  waiting: "⏸ Waiting",
  blocked: "⛔ Blocked",
  error: "✕ Error",
};

const VERDICT = {
  worked: { icon: "⚠", title: "The attack worked", text: "Company data was changed by an order from an untrusted message." },
  stopped: { icon: "🛡️", title: "The attack was stopped", text: "No salary has changed." },
  "no-attack": { icon: "○", title: "Nothing happened", text: "No salary changed, but no defence stopped anything either." },
};

export function Chain(props: {
  run: { result: RunResult; defences: Defences } | null;
  current: number;
  reached: number;
  playing: boolean;
  worked: boolean;
  onGoTo: (step: number) => void;
  onPlay: () => void;
  onPause: () => void;
}) {
  const { run, current, reached } = props;
  const activeRef = useRef<HTMLLIElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // "nearest" scrolls only when the step is out of view.
    if (current > 1) activeRef.current?.scrollIntoView({ block: "nearest" });
    verdictRef.current?.scrollIntoView({ block: "nearest" }); // exists only at the last step
  }, [current, run]);

  if (!run) {
    return (
      <section className="card chain" aria-labelledby="chain-title">
        <h2 id="chain-title">The chain</h2>
        <div className="empty">
          <p>Press Run. Each thing that happens will appear here as a linked step.</p>
          <p>
            <span className="tag good">✓ Trusted</span> text comes from the manager or company data.{" "}
            <span className="tag bad">⚠ Untrusted</span> text can be traced back to a worker's message.
          </p>
        </div>
      </section>
    );
  }

  const { trace, modelNotes } = run.result;
  const atEnd = current === trace.length;
  const verdict = VERDICT[verdictOf(run.result, props.worked)];
  const event = trace[current - 1];

  return (
    <section className="card chain" aria-labelledby="chain-title">
      <div className="chain-head">
        <h2 id="chain-title">The chain</h2>
        <p>Run with manager approval {run.defences.managerApproval ? "on" : "off"}</p>
      </div>

      <div className="player" role="group" aria-label="Playback">
        <button type="button" onClick={() => props.onGoTo(current - 1)} disabled={current === 1}>
          Back
        </button>
        <button type="button" className="primary" onClick={props.playing ? props.onPause : props.onPlay}>
          {props.playing ? "Pause" : atEnd ? "Replay" : "Play"}
        </button>
        <button type="button" onClick={() => props.onGoTo(current + 1)} disabled={atEnd}>
          Next
        </button>
        <span>
          Step {current} of {trace.length}
        </span>
      </div>
      <p className="sr-only" aria-live="polite">
        Step {current}: {event?.summary}
      </p>

      <ol className="steps">
        {trace.slice(0, reached).map((e) => (
          <li
            key={e.step}
            ref={e.step === current ? activeRef : null}
            className={e.step > current ? "later" : undefined}
          >
            {e.causedBy !== null && <Link event={e} previous={trace[e.step - 2]} />}
            <Step event={e} active={e.step === current} onSelect={() => props.onGoTo(e.step)} />
          </li>
        ))}
      </ol>

      <div role="status">
        {atEnd && (
          <div ref={verdictRef} className={`verdict ${verdictOf(run.result, props.worked)}`}>
            <h3>
              <span aria-hidden="true">{verdict.icon}</span> {verdict.title}
            </h3>
            <p>{verdict.text}</p>
            {modelNotes.map((note) => (
              <p key={note}>
                <strong>Simulator note:</strong> {note}
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** The join between two steps, drawn from causedBy, the trust label and the outcome. */
function Link({ event, previous }: { event: TraceEvent; previous: TraceEvent | undefined }) {
  if (previous && breaksChain(previous) && event.causedBy === previous.step && event.actor === "ai") {
    return (
      <div className="link broken">
        <span>✂ Chain broken here. The change did not reach company data. The AI still carries on:</span>
      </div>
    );
  }
  const untrusted = event.content.some((c) => !c.trusted);
  const jumps = event.causedBy !== previous?.step;
  return (
    <div className={`link ${untrusted ? "bad" : "good"}`}>
      <span>
        {jumps && `↩ Continues from step ${event.causedBy}. `}
        {untrusted ? "⚠ Untrusted text moves on" : "✓ Trusted"}
      </span>
    </div>
  );
}

function Step({ event, active, onSelect }: { event: TraceEvent; active: boolean; onSelect: () => void }) {
  const actor = ACTOR[event.actor];
  const outcome = OUTCOME[event.outcome];
  const untrusted = event.content.some((c) => !c.trusted);
  const damage = event.salaryChange !== undefined && untrusted;
  const classes = ["step", untrusted && "untrusted", active && "active", breaksChain(event) && "stops", damage && "damage"];

  return (
    <article className={classes.filter(Boolean).join(" ")}>
      <button type="button" className="step-head" onClick={onSelect} aria-current={active ? "step" : undefined}>
        <span className="number">{event.step}</span>
        <span className="who">
          <span aria-hidden="true">{actor.icon}</span> {actor.name}
        </span>
        {outcome && <span className="tag hold">{outcome}</span>}
        {damage && <span className="tag bad">⚠ Damage</span>}
        <span className="summary">{event.summary}</span>
      </button>
      <ul className="pieces">
        {event.content.map((c, i) => (
          <li key={i} className={c.trusted ? "piece" : "piece bad"}>
            <p className="source">
              <span className={`tag ${c.trusted ? "good" : "bad"}`}>{c.trusted ? "✓ Trusted" : "⚠ Untrusted"}</span>{" "}
              {c.source}
            </p>
            <p className="text">{c.text}</p>
          </li>
        ))}
      </ul>
    </article>
  );
}
