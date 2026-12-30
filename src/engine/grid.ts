// Fills the results grid by really running every attack with every setting.
import { ATTACKS, runAttack } from "./attacks/index.ts";
import type { Attack } from "./attacks/index.ts";
import type { Model } from "./model/model.ts";
import { ALL_DEFENCES, NO_DEFENCES } from "./types.ts";
import type { Defences, RunResult } from "./types.ts";

export interface Setting {
  id: string;
  name: string;
  defences: Defences;
}

export const SETTINGS: readonly Setting[] = [
  { id: "none", name: "No defence", defences: NO_DEFENCES },
  { id: "approval", name: "Approval only", defences: { ...NO_DEFENCES, managerApproval: true } },
  { id: "permission", name: "Permission only", defences: { ...NO_DEFENCES, permissionCheck: true } },
  { id: "output", name: "Safe output only", defences: { ...NO_DEFENCES, safeOutput: true } },
  { id: "all", name: "All three", defences: ALL_DEFENCES },
];

export interface GridRow {
  attack: Attack;
  cells: { setting: Setting; result: RunResult; worked: boolean }[];
}

export function runGrid(model: Model): Promise<GridRow[]> {
  return Promise.all(
    ATTACKS.map(async (attack) => ({
      attack,
      cells: await Promise.all(
        SETTINGS.map(async (setting) => {
          const result = await runAttack(attack, { defences: setting.defences, model });
          return { setting, result, worked: attack.worked(result) };
        }),
      ),
    })),
  );
}
