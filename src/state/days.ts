/** The day each stage is complete, counted from sowing. */
export const STAGES = [1, 2, 4, 6, 9, 39, 69, 99, 129, 159, 189] as const;
export const LAST = 189;
/** The bank sows the sheet before anyone arrives, so there is ink on it at the first visit. */
export const SOWN_BEFORE = 8;
/** The bank keeps its own plant of every kind, sown this long ago. A sheet with a keeper catches up with it. */
export const GROWN_BEFORE = 40;
/** Without a keeper the ink stops here. */
export const FREE_UNTIL = 39;

const DAY = 864e5;
export const midnight = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Day of growth today, for a sheet first opened at `first` (both are local midnights). */
export function dayOf(first: number, today: number, kept: boolean): number {
  const day = 1 + SOWN_BEFORE + Math.max(0, Math.round((today - first) / DAY));
  return Math.min(day, kept ? LAST : FREE_UNTIL);
}

export const dateOf = (first: number, day: number): Date => {
  const d = new Date(first);
  d.setDate(d.getDate() + day - 1 - SOWN_BEFORE);
  return d;
};
