export type Step = 1 | 2 | 3;
const NAMES = ["Media", "Look", "Lyrics"];

export default function Stepper({ step, ready, onStep }: { step: Step; ready: boolean; onStep: (s: Step) => void }) {
  return (
    <nav className="stepper" aria-label="Steps">
      <ol>
        {NAMES.map((name, i) => {
          const n = (i + 1) as Step;
          return (
            <li key={name} className={n < step ? "done" : ""}>
              <button type="button" aria-current={n === step ? "step" : undefined}
                      disabled={n > 1 && !ready} onClick={() => onStep(n)}>
                <i>{n < step ? "✓" : n}</i><span>{name}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
