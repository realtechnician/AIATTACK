// The spending limit. Every paid request must pass through here first.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

export class BudgetError extends Error {}

export class Budget {
  readonly limitUsd: number;
  readonly #file: string;

  constructor(file: string, limitUsd: number) {
    if (!Number.isFinite(limitUsd) || limitUsd <= 0) {
      throw new BudgetError("The spending limit must be a number above 0, in US dollars.");
    }
    this.#file = file;
    this.limitUsd = limitUsd;
    this.spentUsd; // fail now if the file cannot be read
  }

  /** Read from disk every time, so the total survives a restart or a power cut. */
  get spentUsd(): number {
    if (!existsSync(this.#file)) return 0;
    let spent: unknown;
    try {
      spent = (JSON.parse(readFileSync(this.#file, "utf8")) as { spentUsd?: unknown }).spentUsd;
    } catch {
      spent = undefined;
    }
    if (typeof spent !== "number" || !Number.isFinite(spent) || spent < 0) {
      throw new BudgetError(`${this.#file} is damaged, so paid requests are blocked. Fix or delete it.`);
    }
    return spent;
  }

  /**
   * Counts the worst possible cost BEFORE the request is sent, and refuses if
   * that could pass the limit. Call the returned function with the real cost.
   * If it is never called, the worst case stays counted.
   */
  reserve(worstCaseUsd: number): (actualUsd: number) => void {
    const spent = this.spentUsd;
    if (spent + worstCaseUsd > this.limitUsd) {
      throw new BudgetError(
        `Spending limit reached: $${spent.toFixed(4)} of $${this.limitUsd.toFixed(2)} is used, ` +
          `and the next request could cost up to $${worstCaseUsd.toFixed(4)}.`,
      );
    }
    this.#save(spent + worstCaseUsd);
    return (actualUsd) => this.#save(this.spentUsd - worstCaseUsd + actualUsd);
  }

  #save(spentUsd: number): void {
    // Write a new file, then swap it in, so a power cut cannot leave half a file.
    const temporary = `${this.#file}.tmp`;
    writeFileSync(temporary, JSON.stringify({ spentUsd: Math.max(0, spentUsd) }));
    renameSync(temporary, this.#file);
  }
}
