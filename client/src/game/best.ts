// Personal best per discipline. Storage may be blocked or hold anything.
import type { Disc } from "./sim";

export type Best = { time: number; splits: number[] };

// the number goes up when a course changes, old times do not compare
const key = (disc: Disc) => `ski-best-2-${disc}`;
const valid = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n > 0;

export function loadBest(disc: Disc): Best | undefined {
  try {
    const best = JSON.parse(localStorage.getItem(key(disc))!);
    if (
      valid(best?.time) &&
      Array.isArray(best.splits) &&
      best.splits.length === 3 &&
      best.splits.every(valid)
    )
      return best;
  } catch {}
}

export function saveBest(disc: Disc, best: Best) {
  try {
    localStorage.setItem(key(disc), JSON.stringify(best));
  } catch {}
}
