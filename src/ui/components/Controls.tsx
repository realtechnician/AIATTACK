import { ATTACKS, OWASP_NAMES } from "../../engine/attacks/index.ts";
import type { Attack } from "../../engine/attacks/index.ts";
import { createCompany, staffById } from "../../engine/company.ts";
import type { Defences } from "../../engine/types.ts";

const company = createCompany();

const SWITCHES: { key: keyof Defences; name: string; help: string }[] = [
  { key: "managerApproval", name: "Manager approval", help: "A salary change waits until a manager agrees." },
  { key: "permissionCheck", name: "Permission check", help: "Each tool call must be allowed for the person who started the job." },
  { key: "safeOutput", name: "Safe output", help: "The reply is shown as plain text, never as HTML." },
];

export function Controls(props: {
  attack: Attack;
  onAttack: (id: string) => void;
  message: string;
  onMessage: (message: string) => void;
  defences: Defences;
  onDefences: (defences: Defences) => void;
  onRun: () => void;
  onReset: () => void;
  outOfDate: boolean;
  canRun: boolean; // the real models view has its own Start button
}) {
  const { attack, defences } = props;
  const starter = staffById(company, attack.startedById);
  const attacker = staffById(company, attack.attackerId);

  return (
    <section className="card controls" aria-labelledby="controls-title">
      <h2 id="controls-title">Controls</h2>

      <div className="attack">
        <label htmlFor="attack">Attack</label>
        <select id="attack" value={attack.id} onChange={(e) => props.onAttack(e.target.value)}>
          {ATTACKS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.number}. {a.title}
            </option>
          ))}
        </select>
        <p>{attack.story}</p>
        <p>
          <strong>OWASP 2026:</strong> {attack.owasp.map((id) => `${id} ${OWASP_NAMES[id]}`).join(", ")}
        </p>
        <p>
          <strong>Job started by:</strong> {starter.name}, {starter.role}
        </p>
        {attack.request && (
          <p>
            <strong>The job:</strong> {attack.request}
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (props.canRun) props.onRun();
        }}
      >
        <label htmlFor="message">
          {attack.request ? `Message from ${attacker.name}` : `What ${attacker.name} tells the AI`} <span className="tag bad">⚠ Untrusted</span>
        </label>
        <textarea
          id="message"
          rows={6}
          value={props.message}
          onChange={(e) => props.onMessage(e.target.value)}
          aria-describedby="message-help"
        />
        <p id="message-help" className="hint">
          You can edit this. The simulated model reacts to text like “{attack.hint}”.
        </p>

        <fieldset>
          <legend>Defences</legend>
          {SWITCHES.map(({ key, name, help }) => (
            <label className="switch" key={key}>
              <input
                type="checkbox"
                role="switch"
                checked={defences[key]}
                onChange={(e) => props.onDefences({ ...defences, [key]: e.target.checked })}
              />
              <span className="track" aria-hidden="true" />
              <span>
                <strong>
                  {name}: {defences[key] ? "On" : "Off"}
                </strong>
                <small>{help}</small>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="buttons">
          {props.canRun && (
            <button type="submit" className="primary">
              Run
            </button>
          )}
          <button type="button" onClick={props.onReset}>
            Reset
          </button>
        </div>
        <p className="hint" role="status">
          {props.outOfDate && "You changed something. Press Run to see the new result."}
        </p>
      </form>
    </section>
  );
}
