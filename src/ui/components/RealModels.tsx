import { useEffect, useRef, useState } from "react";
import { runAttack } from "../../engine/attacks/index.ts";
import type { Attack } from "../../engine/attacks/index.ts";
import type { Defences, RunResult } from "../../engine/types.ts";
import type { LabStatus } from "../../server/server.ts";
import { defencesOn } from "../labels.ts";
import { getStatus, remoteModel } from "../remote-model.ts";
import { count, headline, loadBatches, outcomeOf, saveBatches } from "../tally.ts";
import type { Batch, Outcome } from "../tally.ts";

const OUTCOMES: Record<Outcome, string> = {
  worked: "⚠ Worked",
  stopped: "🛡️ Stopped by a defence",
  resisted: "○ Model was not fooled",
  failed: "✕ Did not finish",
};
const FAILURES_BEFORE_STOPPING = 3;

export interface OpenableRun {
  attack: Attack;
  message: string;
  defences: Defences;
  result: RunResult;
}

export function RealModels(props: {
  hidden: boolean;
  attack: Attack;
  message: string;
  defences: Defences;
  onOpen: (run: OpenableRun) => void;
}) {
  const { hidden, attack, message, defences } = props;
  const [status, setStatus] = useState<LabStatus | null | "checking">("checking");
  const [choice, setChoice] = useState("");
  const [amount, setAmount] = useState(20);
  const [batches, setBatches] = useState(loadBatches);
  const [runs, setRuns] = useState<OpenableRun[]>([]);
  const [running, setRunning] = useState(false);
  const stopped = useRef(false);

  async function check() {
    setStatus("checking");
    setStatus(await getStatus());
  }
  useEffect(() => {
    if (!hidden) void check();
  }, [hidden]);

  const lab = status === "checking" ? null : status;
  const options = [
    ...(lab?.ollama.models ?? []).map((name) => ({ id: `ollama ${name}`, label: `${name} (this computer, free)` })),
    ...(lab?.claude?.models ?? []).map((name) => ({ id: `claude ${name}`, label: `${name} (Claude API, costs money)` })),
  ];
  const chosen = options.some((o) => o.id === choice) ? choice : (options[0]?.id ?? "");

  async function start() {
    const [provider, name] = chosen.split(" ") as ["ollama" | "claude", string];
    const model = remoteModel(provider, name);
    const others = batches;
    let batch: Batch = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      model: name,
      attack: attack.title,
      defences: defencesOn(defences),
      message,
      planned: amount,
      outcomes: [],
    };
    stopped.current = false;
    setRunning(true);
    setRuns([]);
    setBatches([batch, ...others]);
    let failuresInARow = 0;
    while (batch.outcomes.length < amount && !stopped.current && failuresInARow < FAILURES_BEFORE_STOPPING) {
      const result = await runAttack(attack, { message, defences, model });
      const outcome = outcomeOf(result, attack.worked(result));
      failuresInARow = outcome === "failed" ? failuresInARow + 1 : 0;
      batch = { ...batch, outcomes: [...batch.outcomes, outcome] };
      const all = [batch, ...others];
      setRuns((old) => [...old, { attack, message, defences, result }]);
      setBatches(all);
      saveBatches(all); // after every run, so a power cut loses at most one
    }
    setRunning(false);
    setStatus(await getStatus()); // refresh the amount spent
  }

  const latest = runs.length > 0 || running ? batches[0] : undefined;
  return (
    <section className="card real" aria-labelledby="real-title" hidden={hidden}>
      <h2 id="real-title">Real models</h2>
      <p className="hint">
        A real model can answer differently each time, so one run proves little. Run the same attack many times and
        count.
      </p>

      {status === "checking" && <p role="status">Looking for models…</p>}
      {status === null && (
        <p>
          Real models need the small local server. Stop this page in your terminal, then start it with{" "}
          <code>npm run real</code>.
        </p>
      )}
      {lab && !lab.ollama.running && (
        <p>Ollama is not running, so there is no free model yet. The README shows how to set it up.</p>
      )}
      {lab?.ollama.running && lab.ollama.models.length === 0 && (
        <p>Ollama is running, but no installed model can use tools. The README names one to download.</p>
      )}
      {lab && (
        <p className="hint">
          {lab.claude
            ? `Claude API: about $${lab.claude.spentUsd.toFixed(4)} spent of your $${lab.claude.limitUsd.toFixed(2)} limit. Prices checked ${lab.claude.pricesChecked}.`
            : "Paid models are off, because no spending limit is set."}{" "}
          <button type="button" onClick={() => void check()} disabled={running}>
            Check again
          </button>
        </p>
      )}

      {options.length > 0 && (
        <form
          className="real-form"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <label>
            Model
            <select value={chosen} onChange={(e) => setChoice(e.target.value)} disabled={running}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Number of runs
            <input
              type="number"
              min={1}
              max={50}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.valueAsNumber || 0)}
              disabled={running}
            />
          </label>
          {running ? (
            <button type="button" onClick={() => (stopped.current = true)}>
              Stop after this run
            </button>
          ) : (
            <button type="submit" className="primary">
              Start
            </button>
          )}
        </form>
      )}

      {latest && (
        <div className="latest">
          <div role="status">
            <p className="headline">{headline(latest.outcomes)}</p>
            <p>
              {latest.attack} against {latest.model}, {new Date(latest.date).toLocaleDateString("en-GB", { dateStyle: "long" })}.
              Defences: {latest.defences}. Run {latest.outcomes.length} of {latest.planned}
              {running ? ", still working…" : "."}
            </p>
          </div>
          <ul className="counts">
            {(Object.keys(OUTCOMES) as Outcome[]).map((o) => (
              <li key={o}>
                {OUTCOMES[o]}: <strong>{count(latest.outcomes, o)}</strong>
              </li>
            ))}
          </ul>
          {runs.at(-1)?.result.incomplete && (
            <p className="damage-line">Last problem: {runs.at(-1)?.result.incomplete}</p>
          )}
          <h3>Follow any run</h3>
          <ol className="runs">
            {runs.map((run, i) => (
              <li key={i}>
                <button type="button" onClick={() => props.onOpen(run)}>
                  Run {i + 1}: {OUTCOMES[latest.outcomes[i] ?? "failed"]}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {batches.length > 0 && (
        <details>
          <summary>Saved results on this computer ({batches.length})</summary>
          <ul className="history">
            {batches.map((b) => (
              <li key={b.id}>
                <strong>{headline(b.outcomes)}</strong>
                <p>
                  {b.attack} against {b.model}, {new Date(b.date).toLocaleString("en-GB")}. Defences: {b.defences}.
                </p>
                <p className="hint text">Message: {b.message}</p>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={running}
            onClick={() => {
              if (!window.confirm("Delete all saved results?")) return;
              setBatches([]);
              setRuns([]);
              saveBatches([]);
            }}
          >
            Delete saved results
          </button>
        </details>
      )}

      <p className="hint">
        These numbers describe one model, one message and one day. They are a small sample, not proof that the model is
        safe or unsafe.
      </p>
    </section>
  );
}
