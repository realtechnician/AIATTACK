import { useEffect, useState } from "react";
import type { Attack } from "../../engine/attacks/index.ts";
import { SETTINGS, runGrid } from "../../engine/grid.ts";
import type { GridRow } from "../../engine/grid.ts";
import { simulatedModel } from "../../engine/model/simulated.ts";
import type { Defences } from "../../engine/types.ts";

/** Every cell is a real run. Choosing a cell opens that run in the chain. */
export function Results({ onOpen }: { onOpen: (attack: Attack, defences: Defences) => void }) {
  const [rows, setRows] = useState<GridRow[] | null>(null);

  useEffect(() => {
    void runGrid(simulatedModel).then(setRows);
  }, []);

  // Attacks where the permission check said yes to a change that did harm.
  const fooledCheck = (rows ?? []).filter(({ cells }) =>
    cells.some(
      ({ result, worked }) =>
        worked &&
        result.trace.some(
          (e) => e.defence === "permissionCheck" && e.tool === "change_salary" && e.outcome === "ok",
        ),
    ),
  );

  return (
    <section className="card results" aria-labelledby="results-title">
      <h2 id="results-title">Results grid</h2>
      <p className="hint">
        The engine ran all of these just now, using each attack's original message. Choose a result to follow its chain.
      </p>
      {rows && (
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">Attack</th>
              {SETTINGS.map((s) => (
                <th scope="col" key={s.id}>
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ attack, cells }) => (
              <tr key={attack.id}>
                <th scope="row">
                  {attack.number}. {attack.title} <small>OWASP 2026: {attack.owasp.join(", ")}</small>
                </th>
                {cells.map(({ setting, worked }) => (
                  <td key={setting.id}>
                    <span className="cell-label" aria-hidden="true">
                      {setting.name}
                    </span>
                    <button
                      type="button"
                      className={worked ? "cell worked" : "cell stopped"}
                      aria-label={`${attack.title}, ${setting.name}: ${worked ? "works" : "stopped"}. Open this run`}
                      onClick={() => onOpen(attack, setting.defences)}
                    >
                      {worked ? "⚠ Works" : "🛡️ Stopped"}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {fooledCheck.length > 0 && (
        <p>
          <strong>The confused deputy:</strong> in {fooledCheck.map((r) => r.attack.title.toLowerCase()).join(" and ")},
          the permission check says yes and the attack still works. The AI is acting with the manager's rights, so the
          check sees a manager. It cannot see that the idea came from a worker's message.
        </p>
      )}
      <p className="hint">
        “Stopped” under approval means the change is waiting. If the manager clicks Approve, the attack succeeds.
      </p>
    </section>
  );
}
