import { useState } from "react";
import type { RunResult, TraceEvent } from "../../engine/types.ts";
import { explain } from "../view.ts";

export function Explain({ result, event }: { result: RunResult | null; event: TraceEvent | undefined }) {
  const [showRaw, setShowRaw] = useState(false);

  if (!result || !event) {
    return (
      <section className="card" aria-labelledby="explain-title">
        <h2 id="explain-title">Explain this step</h2>
        <p className="hint">Run the attack, then choose any step in the chain.</p>
      </section>
    );
  }

  const { what, why, stop } = explain(result, event);
  return (
    <section className="card explain" aria-labelledby="explain-title">
      <h2 id="explain-title">Explain step {event.step}</h2>
      <h3>What happened</h3>
      <p>{what}</p>
      <h3>Why it was possible</h3>
      <p>{why}</p>
      <h3>What would stop it</h3>
      <p>{stop}</p>
      <button type="button" aria-expanded={showRaw} onClick={() => setShowRaw(!showRaw)}>
        {showRaw ? "Hide raw" : "Show raw"}
      </button>
      {showRaw && (
        <pre tabIndex={0} aria-label="Raw detail">
          {JSON.stringify(event, null, 2)}
        </pre>
      )}
    </section>
  );
}
