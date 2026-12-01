/** Step 3: the words, their lettering, placement, pace, title and the exported file. */
import { useState } from "react";
import type { Device } from "../transcribe/models";
import type { Progress } from "../transcribe/client";
import { makeLine, shiftLines } from "../engine/timing";
import { FONTS, type Line, type Style } from "../types";
import SpeechSettings, { type TranscribeSettings } from "./SpeechSettings";
import { Card, Segments, Slider, Toggle, percent } from "./ui";

const INKS = ["#ffd9a8", "#ffffff", "#ffc2d1", "#ffe36e", "#bfe9ff", "#c9f2c0"];
const PLACES: [number, string][] = [[0.2, "Top"], [0.48, "Middle"], [0.73, "Bottom"]];
const TABS = [["words", "Words"], ["style", "Style"], ["place", "Placement"], ["pace", "Pace"], ["title", "Title"]] as const;
type Tab = (typeof TABS)[number][0];

export default function LyricsPanel(props: {
  lines: Line[]; length: number; style: Style; onStyle: (c: Partial<Style>) => void;
  stale: boolean; settings: TranscribeSettings; onSettings: (s: TranscribeSettings) => void; device: Device;
  job: Progress | null; error: string; syncing: number | null; hasMeaning: boolean;
  onTranscribe: () => void; onLines: (l: Line[]) => void; onPaste: (text: string) => void;
  onSync: () => void; onTap: () => void; onStopSync: () => void; onSeek: (t: number) => void;
  onKeepStale: () => void; onCancel: () => void;
}) {
  const { lines, job, syncing, style, onStyle, length } = props;
  const [tab, setTab] = useState<Tab>("words");
  const [paste, setPaste] = useState("");
  const edit = (id: string, change: Partial<Line>) =>
    props.onLines(lines.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const number = (line: Line, key: "start" | "end", value: string) => {
    const v = Number(value);
    if (value !== "" && Number.isFinite(v) && v >= 0) edit(line.id, { [key]: v });
  };
  const addLine = () => {
    const from = Math.min(length - 1, Math.max(0, ...lines.map((l) => l.end)));
    props.onLines([...lines, makeLine({ start: +from.toFixed(2), end: +Math.min(length, from + 3).toFixed(2), text: "New line" })]);
  };

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Lyric settings">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      <div className="tab-body" key={tab}>
        {tab === "words" && (
          <>
            {job && (
              <Card title="Listening to your song">
                <progress value={job.progress} max={1} />
                <p className="hint" aria-live="polite">{job.message}</p>
                <details><summary>Details</summary><pre className="log">{job.logs.slice(-8).join("\n")}</pre></details>
                <button type="button" onClick={props.onCancel}>Cancel transcription</button>
              </Card>
            )}
            {props.error && !job && (
              <div className="notice">{props.error}<button type="button" onClick={props.onTranscribe}>Try again</button></div>
            )}
            {props.stale && !job && (
              <div className="notice">
                These lyrics were timed to a different song or section.
                <button type="button" onClick={props.onTranscribe}>Transcribe again</button>
                <button type="button" onClick={props.onKeepStale}>Keep them</button>
              </div>
            )}
            {!job && !lines.length && (
              <div className="empty">
                <b>No lyrics yet</b>
                <p>Transcribe the song, paste your own words below, or add lines by hand.</p>
                <button type="button" className="primary" onClick={props.onTranscribe}>Transcribe lyrics</button>
              </div>
            )}
            <ol className="lines">
              {lines.map((line) => (
                <li key={line.id} className={line.start >= length ? "outside" : ""}>
                  <div className="row">
                    <button type="button" className="icon" onClick={() => props.onSeek(line.start)} aria-label="Play from this line">▶</button>
                    <input type="number" step={0.1} min={0} value={line.start} aria-label="Start seconds" onChange={(e) => number(line, "start", e.target.value)} />
                    <span>–</span>
                    <input type="number" step={0.1} min={0} value={line.end} aria-label="End seconds" onChange={(e) => number(line, "end", e.target.value)} />
                    <span className="grow">sec</span>
                    <button type="button" className="icon quiet" onClick={() => props.onLines(lines.filter((l) => l.id !== line.id))} aria-label="Delete line">×</button>
                  </div>
                  <input value={line.text} placeholder="Lyric" aria-label="Lyric" onChange={(e) => edit(line.id, { text: e.target.value })} />
                  <input value={line.translation} placeholder="Meaning (optional)" aria-label="Meaning" className="meaning"
                         onChange={(e) => edit(line.id, { translation: e.target.value })} />
                  {line.original && line.original !== line.text && <small>{line.original}</small>}
                </li>
              ))}
            </ol>
            <button type="button" className="wide" onClick={addLine}>+ Add a line</button>
            <Card>
              <details>
                <summary>Paste your own lyrics</summary>
                <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="One line per row. Any script." />
                <button type="button" className="wide" disabled={!paste.trim()} onClick={() => { props.onPaste(paste); setPaste(""); }}>
                  Use these lines (replaces current)
                </button>
              </details>
              <details>
                <summary>Transcribe again</summary>
                <SpeechSettings value={props.settings} onChange={props.onSettings} device={props.device} />
                <button type="button" className="wide" disabled={!!job} onClick={props.onTranscribe}>Transcribe again (replaces lines)</button>
              </details>
            </Card>
          </>
        )}

        {tab === "style" && (
          <>
            <Card title="Lettering">
              <div className="fonts">
                {FONTS.map((f) => (
                  <button key={f} type="button" aria-pressed={style.font === f} style={{ fontFamily: `"${f}"` }} onClick={() => onStyle({ font: f })}>{f}</button>
                ))}
              </div>
              <Slider label="Size" min={48} max={150} step={2} value={style.lyricSize} onChange={(lyricSize) => onStyle({ lyricSize })} />
              <div className="field"><span>Ink colour</span>
                <div className="swatches">
                  {INKS.map((c) => <button key={c} type="button" aria-label={`Ink ${c}`} aria-pressed={style.ink === c} style={{ background: c }} onClick={() => onStyle({ ink: c })} />)}
                  <input type="color" value={style.ink} aria-label="Custom ink" onChange={(e) => onStyle({ ink: e.target.value })} />
                </div>
              </div>
              <label className="field inline"><span>Colour of the word being sung</span>
                <input type="color" value={style.accent} onChange={(e) => onStyle({ accent: e.target.value })} />
              </label>
            </Card>
            <Card title="Text">
              <Segments label="Script" value={style.script} onChange={(script) => onStyle({ script })} options={[["romanized", "Hinglish / Latin"], ["original", "Original"]]} />
              <Toggle label={props.hasMeaning ? "Show the meaning line" : "Show the meaning line (none added yet)"}
                      checked={style.showTranslation} onChange={(showTranslation) => onStyle({ showTranslation })} />
            </Card>
          </>
        )}

        {tab === "place" && (
          <Card title="Placement">
            <p className="hint">Drag the words on the preview, or use these controls.</p>
            <Segments label="Position" value={PLACES.find(([y]) => y === style.lyricY)?.[0] ?? -1}
                      onChange={(lyricY) => onStyle({ lyricY, lyricX: 0.5 })} options={PLACES} />
            <Slider label="Height" min={0.1} max={0.85} step={0.01} value={style.lyricY} show={percent(style.lyricY)} onChange={(lyricY) => onStyle({ lyricY })} />
            <Slider label="Left to right" min={0} max={1} step={0.01} value={style.lyricX} show={percent(style.lyricX)} onChange={(lyricX) => onStyle({ lyricX })} />
            <Segments label="Alignment" value={style.lyricAlign} onChange={(lyricAlign) => onStyle({ lyricAlign })} options={[["left", "Left"], ["center", "Centre"], ["right", "Right"]]} />
            <Segments label="Long lyrics" value={style.lyricRows} onChange={(lyricRows) => onStyle({ lyricRows })} options={[["single", "One line at a time"], ["block", "Whole lyric"]]} />
          </Card>
        )}

        {tab === "pace" && (
          <>
            <Card title="How words arrive">
              <Segments label="Animation" value={style.reveal} onChange={(reveal) => onStyle({ reveal })} options={[["write", "Written"], ["pop", "Pop"], ["fade", "Fade"]]} />
              <Slider label="Word speed" min={0.5} max={2.5} step={0.1} value={style.lyricPace}
                      show={style.lyricPace === 1 ? "With the singing" : `${style.lyricPace.toFixed(1)}×`}
                      onChange={(lyricPace) => onStyle({ lyricPace })} />
              {style.lyricPace !== 1 && <button type="button" className="link" onClick={() => onStyle({ lyricPace: 1 })}>Follow the singing again</button>}
            </Card>
            <Card title="Timing">
              <div className="field"><span>Move all lyrics</span>
                <div className="segments">
                  {([[-0.5, "−0.5s"], [-0.1, "−0.1s"], [0.1, "+0.1s"], [0.5, "+0.5s"]] as const).map(([d, name]) => (
                    <button key={d} type="button" disabled={!lines.length} title={d < 0 ? "Earlier" : "Later"}
                            onClick={() => props.onLines(shiftLines(lines, d, length))}>{name}</button>
                  ))}
                </div>
              </div>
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
                <button type="button" className="wide" disabled={!lines.length || !!job} onClick={props.onSync}>Tap to sync with the song</button>
              )}
              <p className="hint">To adjust one line, drag its block on the timeline under the preview.</p>
            </Card>
          </>
        )}

        {tab === "title" && (
          <>
            <Card title="Opening title">
              <label className="field"><span>Song title</span>
                <input value={style.title} maxLength={60} placeholder="Leave empty for no title" onChange={(e) => onStyle({ title: e.target.value })} />
              </label>
              <label className="field"><span>Artist</span>
                <input value={style.artist} maxLength={60} placeholder="Optional" onChange={(e) => onStyle({ artist: e.target.value })} />
              </label>
              <Slider label="Stays for" min={1} max={6} step={0.5} value={style.titleSeconds} show={`${style.titleSeconds}s`} onChange={(titleSeconds) => onStyle({ titleSeconds })} />
            </Card>
            <Card title="Exported file">
              <Toggle label="30 fps file (same stop-motion look, safer for uploads)" checked={style.output30} onChange={(output30) => onStyle({ output30 })} />
            </Card>
          </>
        )}
      </div>
    </>
  );
}
