/**
 * The unsaved half of a workout in progress: numbers typed but not ticked, the
 * clock and the rest timer. Ticked sets are already in the database.
 */
export interface WorkoutDraft {
  date: string;
  startedAt: number;
  rows: Record<string, { weight: string; reps: string }>;
  rest: { endsAt: number; total: number } | null;
  /** sets ticked so far */
  done: number;
}

const key = (planId: string) => `workoutDraft_${planId}`;

export function readDraft(planId: string): WorkoutDraft | null {
  try { return JSON.parse(localStorage.getItem(key(planId)) ?? 'null'); } catch { return null; }
}
export function writeDraft(planId: string, draft: WorkoutDraft): void {
  localStorage.setItem(key(planId), JSON.stringify(draft));
}
export function clearDraft(planId: string): void {
  localStorage.removeItem(key(planId));
}
