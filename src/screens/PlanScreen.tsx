import PlannerTab from '../components/PlannerTab';

/** The training planner as its own screen, one tap from Home. */
export default function PlanScreen() {
  return (
    <div className="space-y-4">
      <div>
        <p className="screen-eyebrow text-cobalt-500">Training</p>
        <h1 className="screen-title">Plan</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Lifts, runs and rest days for the week ahead.
        </p>
      </div>
      <PlannerTab />
    </div>
  );
}
