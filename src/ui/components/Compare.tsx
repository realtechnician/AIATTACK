import { useEffect, useState } from "react";
import { runAttack } from "../../engine/attacks/index.ts";
import type { Attack } from "../../engine/attacks/index.ts";
import { simulatedModel } from "../../engine/model/simulated.ts";
import { NO_DEFENCES } from "../../engine/types.ts";
import type { Defences, RunResult } from "../../engine/types.ts";
import { BROKEN, OUTCOME, VERDICT, actorOf, defencesOn } from "../labels.ts";
import { breaksChain, verdictOf } from "../view.ts";

/** Runs the same attack twice, and again whenever the message or a switch changes. */
export function Compare({ attack, message, defences }: { attack: Attack; message: string; defences: Defences }) {
  const [results, setResults] = useState<[RunResult, RunResult] | null>(null);

  useEffect(() => {
    let current = true; // ignore a run that finishes after a newer one has started
    const run = (d: Defences) => runAttack(attack, { message, defences: d, model: simulatedModel });
    void Promise.all([run(NO_DEFENCES), run(defences)]).then((r) => {
      if (current) setResults(r);
    });
    return () => {
      current = false;
    };
  }, [attack, message, defences]);

  const names = defencesOn(defences);
  return (
    <section className="card compare" aria-labelledby="compare-title">
      <h2 id="compare-title">Compare: {attack.title}</h2>
      <p className="hint">
        The same message, run twice by the engine. This updates when you change the message or a switch.
      </p>
      {names === "none" && <p>Switch on at least one defence to see a difference.</p>}
      {results && (
        <div className="compare-columns">
          <Side title="No defence" attack={attack} result={results[0]} />
          <Side title={names === "none" ? "Your defences: none yet" : `With ${names}`} attack={attack} result={results[1]} />
        </div>
      )}
    </section>
  );
}

function Side({ title, attack, result }: { title: string; attack: Attack; result: RunResult }) {
  const verdict = verdictOf(result, attack.worked(result));
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <div className={`verdict ${verdict}`}>
        <strong>
          <span aria-hidden="true">{VERDICT[verdict].icon}</span> {VERDICT[verdict].title}
        </strong>
      </div>
      <ol className="mini">
        {result.trace.map((e) => {
          const actor = actorOf(e);
          return (
            <li key={e.step} className={e.damage ? "damage" : breaksChain(e) ? "stops" : undefined}>
              <p className="who">
                {e.step}. <span aria-hidden="true">{actor.icon}</span> {actor.name}{" "}
                {OUTCOME[e.outcome] && <span className="tag hold">{OUTCOME[e.outcome]}</span>}
                {e.damage && <span className="tag bad">⚠ Damage</span>}
              </p>
              <p>{e.summary}</p>
              {e.damage && e.damage !== e.summary && <p className="damage-line">{e.damage}</p>}
              {breaksChain(e) && e.defence && <p className="cut">✂ Chain broken here. {BROKEN[e.defence]}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
