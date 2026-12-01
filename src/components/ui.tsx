import type { ReactNode } from "react";

export function Section({ title, step, children }: { title: string; step?: number; children: ReactNode }) {
  return (
    <section className="section">
      <h2>{step !== undefined && <span className="step">{step}</span>}{title}</h2>
      {children}
    </section>
  );
}

export function Slider({ label, value, min, max, step, onChange, show }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; show?: string;
}) {
  return (
    <label className="field">
      <span>{label}<em>{show ?? value}</em></span>
      <input type="range" min={min} max={max} step={step} value={value}
             onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function Segments<T extends string | number>({ value, options, onChange, label }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="segments" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function DropZone({ accept, multiple, onFiles, children, busy }: {
  accept: string; multiple?: boolean; onFiles: (files: File[]) => void; children: ReactNode; busy?: boolean;
}) {
  return (
    <label className={`drop ${busy ? "busy" : ""}`}
           onDragOver={(e) => e.preventDefault()}
           onDrop={(e) => {
             e.preventDefault();
             e.stopPropagation();
             const files = Array.from(e.dataTransfer.files);
             if (files.length && !busy) onFiles(multiple ? files : files.slice(0, 1));
           }}>
      <input type="file" accept={accept} multiple={multiple} disabled={busy}
             onChange={(e) => {
               const files = Array.from(e.target.files ?? []);
               e.target.value = "";
               if (files.length) onFiles(files);
             }} />
      {busy ? <span className="spinner" /> : null}
      <span>{children}</span>
    </label>
  );
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
export const percent = (v: number) => `${Math.round(v * 100)}%`;

export function Card({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      {title && <header><h3>{title}</h3>{aside}</header>}
      {children}
    </section>
  );
}
