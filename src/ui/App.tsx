import { useEffect, useState } from "react";
import type { Attack } from "../engine/attacks/index.ts";
import { ATTACKS, hiddenOrder, runAttack } from "../engine/attacks/index.ts";
import { MANAGER_ID } from "../engine/company.ts";
import { decideApproval } from "../engine/defences/approval.ts";
import { simulatedModel } from "../engine/model/simulated.ts";
import { NO_DEFENCES } from "../engine/types.ts";
import type { Defences, RunResult } from "../engine/types.ts";
import { Chain } from "./components/Chain.tsx";
import { Controls } from "./components/Controls.tsx";
import { Compare } from "./components/Compare.tsx";
import { Explain } from "./components/Explain.tsx";
import { RealModels } from "./components/RealModels.tsx";
import { Results } from "./components/Results.tsx";
import { WhatChanged } from "./components/WhatChanged.tsx";
import { useMediaQuery } from "./useMediaQuery.ts";

const STEP_MS = 2600;

const VIEWS = { chain: "Follow the chain", compare: "Compare", results: "Results grid", real: "Real models" };
type View = keyof typeof VIEWS;

interface Run {
  id: number;
  attack: Attack;
  result: RunResult;
  message: string;
  defences: Defences;
}

export function App() {
  const [view, setView] = useState<View>("chain");
  const phone = useMediaQuery("(max-width: 759px)");
  const [attack, setAttack] = useState<Attack>(hiddenOrder);
  const [message, setMessage] = useState(attack.defaultMessage);
  const [defences, setDefences] = useState(NO_DEFENCES);
  const [run, setRun] = useState<Run | null>(null);
  const [current, setCurrent] = useState(1); // the step being looked at
  const [reached, setReached] = useState(1); // the furthest step shown so far
  const [playing, setPlaying] = useState(false);

  const total = run?.result.trace.length ?? 0;

  function goTo(step: number) {
    setCurrent(step);
    setReached((r) => Math.max(r, step));
  }

  useEffect(() => {
    if (!playing) return;
    if (current >= total) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => goTo(current + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, current, total]);

  async function start(attack: Attack, message: string, defences: Defences) {
    const result = await runAttack(attack, { message, defences, model: simulatedModel });
    show({ attack, message, defences, result });
  }

  function show(next: Omit<Run, "id">) {
    setView("chain");
    setRun((old) => ({ ...next, id: (old?.id ?? 0) + 1 }));
    setCurrent(1);
    setReached(1);
    // With "reduced motion" on, nothing moves until the person asks for it.
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function chooseAttack(id: string) {
    const next = ATTACKS.find((a) => a.id === id);
    if (!next) return;
    setAttack(next);
    setMessage(next.defaultMessage);
    setRun(null);
    setPlaying(false);
  }

  function reset() {
    chooseAttack(attack.id);
    setDefences(NO_DEFENCES);
  }

  /** Opens one cell of the results grid as a run to follow. */
  function openRun(attack: Attack, defences: Defences) {
    setAttack(attack);
    setMessage(attack.defaultMessage);
    setDefences(defences);
    void start(attack, attack.defaultMessage, defences);
  }

  /** Opens one run of a real model in the chain. */
  function openRealRun(real: Omit<Run, "id">) {
    setAttack(real.attack);
    setMessage(real.message);
    setDefences(real.defences);
    show(real);
  }

  function decide(approvalId: string, decision: "approved" | "rejected") {
    if (!run) return;
    const result = decideApproval(run.result, approvalId, MANAGER_ID, decision);
    const decisionStep = result.trace.findIndex((e) => e.kind === "decision" && e.approvalId === approvalId) + 1;
    setRun({ ...run, result });
    goTo(decisionStep);
    setPlaying(decision === "approved" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  const event = run?.result.trace[current - 1];
  const outOfDate =
    view === "chain" && run !== null && (run.message !== message || JSON.stringify(run.defences) !== JSON.stringify(defences));

  const realModel = view === "chain" && run && run.result.modelLabel !== simulatedModel.label ? run.result.modelLabel : null;

  const explanation = <Explain key={`${run?.id}-${current}`} result={run?.result ?? null} event={event} />;

  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>Break My AI Employee</h1>
          <p>Attack a pretend AI worker at Sample Textiles Ltd and follow the damage, link by link.</p>
        </div>
        <p className="model-label">
          {view === "real" || realModel ? (
            <>
              <strong>Real model{realModel && `: ${realModel}`}</strong>
              <span>One run is one sample. The same model may answer differently next time.</span>
            </>
          ) : (
            <>
              <strong>Simulated model</strong>
              <span>Rule-based code, not a real AI. These results do not prove how a real AI behaves.</span>
            </>
          )}
        </p>
      </header>

      <nav className="views" aria-label="Views">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <button
            key={v}
            type="button"
            aria-current={view === v ? "page" : undefined}
            onClick={() => {
              setPlaying(false);
              setView(v);
            }}
          >
            {VIEWS[v]}
          </button>
        ))}
      </nav>

      <main className={`layout view-${view}`}>
        {view !== "results" && (
          <Controls
            attack={attack}
            onAttack={chooseAttack}
            message={message}
            onMessage={setMessage}
            defences={defences}
            onDefences={setDefences}
            onRun={() => void start(attack, message, defences)}
            onReset={reset}
            outOfDate={outOfDate}
            canRun={view !== "real"}
          />
        )}
        {/* Stays in the page while hidden, so a long batch keeps going. */}
        <RealModels
          hidden={view !== "real"}
          attack={attack}
          message={message}
          defences={defences}
          onOpen={openRealRun}
        />
        {view === "results" && <Results onOpen={openRun} />}
        {view === "compare" && <Compare attack={attack} message={message} defences={defences} />}
        {view === "chain" && (
          <>
            <Chain
              key={run?.id ?? 0}
              run={run}
              current={current}
              reached={reached}
              playing={playing}
              worked={run ? run.attack.worked(run.result) : false}
              inlineDetail={phone && run ? explanation : null}
              onGoTo={(step) => {
                setPlaying(false);
                goTo(step);
              }}
              onPlay={() => {
                if (current >= total) setCurrent(1);
                setPlaying(true);
              }}
              onPause={() => setPlaying(false)}
            />
            <div className="side">
              {!(phone && run) && explanation}
              <WhatChanged result={run?.result ?? null} step={current} onDecide={decide} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
