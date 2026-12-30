import { useEffect, useState } from "react";
import { hiddenOrder as attack } from "../engine/attacks/index.ts";
import { MANAGER_ID } from "../engine/company.ts";
import { decideApproval } from "../engine/defences/approval.ts";
import { simulatedModel } from "../engine/model/simulated.ts";
import { runJob } from "../engine/run.ts";
import type { Defences, RunResult } from "../engine/types.ts";
import { Chain } from "./components/Chain.tsx";
import { Controls } from "./components/Controls.tsx";
import { Explain } from "./components/Explain.tsx";
import { WhatChanged } from "./components/WhatChanged.tsx";

const STEP_MS = 2600;
const NO_DEFENCES: Defences = { managerApproval: false };

interface Run {
  id: number;
  result: RunResult;
  message: string;
  defences: Defences;
}

export function App() {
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

  async function start() {
    const result = await runJob({
      company: attack.setUp(message),
      startedById: attack.startedById,
      request: attack.request,
      defences,
      model: simulatedModel,
    });
    setRun((old) => ({ id: (old?.id ?? 0) + 1, result, message, defences }));
    setCurrent(1);
    setReached(1);
    // With "reduced motion" on, nothing moves until the person asks for it.
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function reset() {
    setMessage(attack.defaultMessage);
    setDefences(NO_DEFENCES);
    setRun(null);
    setPlaying(false);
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
    run !== null && (run.message !== message || run.defences.managerApproval !== defences.managerApproval);

  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>Break My AI Employee</h1>
          <p>Attack a pretend AI worker at Sample Textiles Ltd and follow the damage, link by link.</p>
        </div>
        <p className="model-label">
          <strong>Simulated model</strong>
          <span>Rule-based code, not a real AI. These results do not prove how a real AI behaves.</span>
        </p>
      </header>

      <main className="layout">
        <Controls
          attack={attack}
          message={message}
          onMessage={setMessage}
          defences={defences}
          onDefences={setDefences}
          onRun={() => void start()}
          onReset={reset}
          outOfDate={outOfDate}
        />
        <Chain
          key={run?.id ?? 0}
          run={run}
          current={current}
          reached={reached}
          playing={playing}
          worked={run ? attack.worked(run.result) : false}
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
          <Explain key={`${run?.id}-${current}`} result={run?.result ?? null} event={event} />
          <WhatChanged result={run?.result ?? null} step={current} onDecide={decide} />
        </div>
      </main>
    </div>
  );
}
