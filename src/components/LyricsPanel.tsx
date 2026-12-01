import { useState } from "react";
import type { Line } from "../types";
import { makeLine } from "../engine/timing";
import { MODELS, TRANSLATOR, type Device, type ModelId } from "../transcribe/models";
import { Section, Toggle } from "./ui";

export const LANGUAGES: [string, string][] = [
  ["auto", "Auto-detect"], ["hi", "Hindi"], ["ml", "Malayalam"], ["ta", "Tamil"], ["te", "Telugu"],
  ["kn", "Kannada"], ["bn", "Bengali"], ["pa", "Punjabi"], ["mr", "Marathi"], ["gu", "Gujarati"],
  ["ur", "Urdu"], ["en", "English"], ["es", "Spanish"], ["ko", "Korean"], ["ja", "Japanese"],
];

export interface TranscribeSettings { model: ModelId; language: string; translate: boolean }
/** A saved model choice may no longer exist or run on this computer. */
export const usable = (s: TranscribeSettings, device: Device): TranscribeSettings =>
  MODELS[s.model]?.download[device] ? s : { ...s, model: "small" };

export default function LyricsPanel(props: {
  lines: Line[]; length: number; hasSong: boolean; stale: boolean;
  settings: TranscribeSettings; onSettings: (s: TranscribeSettings) => void;
  job: { progress: number; message: string; logs: string[] } | null;
  syncing: number | null;
  device: Device;
  onTranscribe: () => void; onLines: (l: Line[]) => void; onPaste: (text: string) => void;
  onSync: () => void; onTap: () => void; onStopSync: () => void; onSeek: (t: number) => void; onKeepStale: () => void; onCancel: () => void;
}) {
  const { lines, job, syncing } = props;
  const { device } = props;
  const settings = usable(props.settings, device);
  const [paste, setPaste] = useState("");
  const edit = (id: string, change: Partial<Line>) =>
    props.onLines(lines.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const set = (change: Partial<TranscribeSettings>) => props.onSettings({ ...settings, ...change });
  const number = (line: Line, key: "start" | "end", value: string) => {
    const v = Number(value);
    if (value !== "" && Number.isFinite(v) && v >= 0) edit(line.id, { [key]: v });
  };

  return (
    <Section title="Lyrics" step={3}>
      <div className="row">
        <label className="field grow"><span>Language</span>
          <select value={settings.language} onChange={(e) => set({ language: e.target.value })}>
            {LANGUAGES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        <label className="field grow"><span>Model</span>
          <select value={settings.model} onChange={(e) => set({ model: e.target.value as ModelId })}>
            {(Object.keys(MODELS) as ModelId[]).map((id) => (
              <option key={id} value={id} disabled={!MODELS[id].download[device]}>{MODELS[id].label}</option>
            ))}
          </select>
        </label>
      </div>
      <Toggle label="Add a rough English meaning under each line (slower)" checked={settings.translate}
              onChange={(translate) => set({ translate })} />
      <p className="hint">
        Runs on this computer; your song is not uploaded. First use downloads {MODELS[settings.model].download[device]}
        {settings.translate && settings.model === "turbo" && `, plus ${MODELS[TRANSLATOR].download[device]} for English meanings`}.
        {device === "wasm" && " No graphics processor is available here, so expect it to be slow."}
      </p>
      <button type="button" className="primary wide" disabled={!props.hasSong || !!job} onClick={props.onTranscribe}>
        {job ? job.message : lines.length ? "Transcribe again (replaces lines)" : "Transcribe lyrics"}
      </button>
      {job && (
        <>
          <progress value={job.progress} max={1} />
          <pre className="log">{job.logs.slice(-6).join("\n")}</pre>
          <button type="button" className="wide" onClick={props.onCancel}>Cancel</button>
        </>
      )}
      {props.stale && !job && (
        <div className="notice">
          These lyrics were timed to a different song or section.
          <button type="button" onClick={props.onKeepStale}>Keep them</button>
        </div>
      )}
      {syncing !== null ? (
        <div className="sync">
          <p>Tap <kbd>Space</kbd> as each line begins. Tap once more when the last line ends.</p>
          <p className="next">{lines[syncing]?.text ?? "Tap when the last line ends"}</p>
          <div className="row">
            <button type="button" className="primary grow" onClick={props.onTap}>Tap</button>
            <button type="button" onClick={props.onStopSync}>Done</button>
          </div>
        </div>
      ) : (
        lines.length > 0 && <button type="button" className="wide" disabled={!props.hasSong} onClick={props.onSync}>Tap to sync with the song</button>
      )}
      <ol className="lines">
        {lines.map((line) => (
          <li key={line.id} className={line.start >= props.length ? "outside" : ""}>
            <div className="row">
              <button type="button" onClick={() => props.onSeek(line.start)} aria-label="Play from this line">▶</button>
              <input type="number" step={0.1} min={0} value={line.start} aria-label="Start seconds" onChange={(e) => number(line, "start", e.target.value)} />
              <span>to</span>
              <input type="number" step={0.1} min={0} value={line.end} aria-label="End seconds" onChange={(e) => number(line, "end", e.target.value)} />
              <button type="button" onClick={() => props.onLines(lines.filter((l) => l.id !== line.id))} aria-label="Delete line">×</button>
            </div>
            <input value={line.text} placeholder="Lyric" aria-label="Lyric" onChange={(e) => edit(line.id, { text: e.target.value })} />
            <input value={line.translation} placeholder="Meaning (optional)" aria-label="Meaning" className="meaning"
                   onChange={(e) => edit(line.id, { translation: e.target.value })} />
            {line.original && line.original !== line.text && <small>{line.original}</small>}
          </li>
        ))}
      </ol>
      <button type="button" className="wide" onClick={() => {
        const from = Math.min(props.length - 1, Math.max(0, ...lines.map((l) => l.end)));
        props.onLines([...lines, makeLine({ start: +from.toFixed(2), end: +Math.min(props.length, from + 3).toFixed(2), text: "New line" })]);
      }}>+ Add a line</button>
      <details>
        <summary>Paste your own lyrics</summary>
        <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="One line per row. Any script." />
        <button type="button" className="wide" disabled={!paste.trim()} onClick={() => { props.onPaste(paste); setPaste(""); }}>
          Use these lines (replaces current)
        </button>
      </details>
    </Section>
  );
}
