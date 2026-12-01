import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LookPanel from "./components/LookPanel";
import LyricsPanel from "./components/LyricsPanel";
import MediaStep from "./components/MediaStep";
import { usable, type TranscribeSettings } from "./components/SpeechSettings";
import Stage from "./components/Stage";
import Stepper, { type Step } from "./components/Stepper";
import Timeline from "./components/Timeline";
import { loadFonts } from "./engine/fonts";
import { Renderer, type Scene } from "./engine/renderer";
import { clamp, makeLine, spreadLines } from "./engine/timing";
import { loadSong, speechSamples } from "./lib/audio";
import { exportVideo } from "./lib/exporter";
import { loadMedia, releaseMedia } from "./lib/media";
import { romanize } from "./lib/romanizer";
import { clearProject, loadFile, loadProject, saveProject, type SavedProject } from "./lib/storage";
import { transcribe as transcribeSpeech, type Progress } from "./transcribe/client";
import { detectDevice, type Device } from "./transcribe/models";
import { DEFAULT_STYLE, type Line, type Media, type Song, type Style } from "./types";

const STORE = "lyric-studio-style-v1";
const DEFAULT_SETTINGS: TranscribeSettings = {
  model: "gpu" in navigator ? "turbo" : "small", language: "auto", translate: true, auto: true,
};

/** Preferences carried into new projects; title and steam belong to one project. */
function savedStyle(): Style {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return { ...DEFAULT_STYLE, ...saved, effects: { ...DEFAULT_STYLE.effects, ...saved.effects },
             title: "", artist: "", steam: [] };
  } catch {
    return DEFAULT_STYLE;
  }
}

function savedSettings(): TranscribeSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(`${STORE}-speech`) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface ExportState { progress: number; message: string; url?: string; size?: number; error?: string }

/** A moment where the whole line is on screen, just before it starts to fade. */
const shownAt = (line: { start: number; end: number }) => Math.max(line.start, line.end - 0.25);

export default function App() {
  const [style, setStyle] = useState<Style>(savedStyle);
  const [media, setMedia] = useState<Media[]>([]);
  const [song, setSong] = useState<Song | null>(null);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(15);
  const [lines, setLines] = useState<Line[]>([]);
  const [timedFor, setTimedFor] = useState("");
  const [settings, setSettings] = useState<TranscribeSettings>(savedSettings);
  const [job, setJob] = useState<Progress | null>(null);
  const [speechError, setSpeechError] = useState("");
  const [step, setStep] = useState<Step>(1);
  /** The user changed the lyrics, so they are never replaced without asking. */
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState<"loading" | "saving" | "saved" | "off">("loading");
  const speech = useRef<{ controller: AbortController; key: string } | null>(null);
  /** The song section already tried automatically, so a failure or cancel is not retried. */
  const attempted = useRef("");
  const [device, setDevice] = useState<Device>("gpu" in navigator ? "webgpu" : "wasm");
  useEffect(() => { void detectDevice().then((d) => setDevice(d.device)); }, []);
  const [busy, setBusy] = useState({ media: false, song: false });
  const [playing, setPlaying] = useState(false);
  const [shownTime, setShownTime] = useState(0);
  const [syncing, setSyncing] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [fontsReady, setFontsReady] = useState(0);
  const [exporting, setExporting] = useState<ExportState | null>(null);
  const time = useRef(0);
  const audio = useRef<HTMLAudioElement>(null);
  const abort = useRef<AbortController | null>(null);
  const renderer = useMemo(() => new Renderer(), []);

  const scene: Scene = useMemo(
    () => ({ media, lines, style, length, hideText: step === 2 }), [media, lines, style, length, step]);
  const sectionKey = song ? `${song.id}|${start}|${length}` : "";
  const stale = lines.length > 0 && !!timedFor && timedFor !== sectionKey;

  const patchStyle = useCallback((change: Partial<Style>) => setStyle((s) => ({ ...s, ...change })), []);
  const fail = useCallback((error: unknown) => setToast(error instanceof Error ? error.message : String(error)), []);

  // Messages leave by themselves, with time to read them.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000 + toast.length * 50);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(style)); } catch { /* private mode */ }
  }, [style]);

  useEffect(() => {
    try { localStorage.setItem(`${STORE}-speech`, JSON.stringify(settings)); } catch { /* private mode */ }
  }, [settings]);

  // Reopen the project saved in this browser.
  const restoring = useRef(false);
  useEffect(() => {
    if (restoring.current) return;
    restoring.current = true;
    void (async () => {
      try {
        const project = await loadProject();
        if (!project) return;
        const missing: string[] = [];
        const pictures: Media[] = [];
        for (const item of project.media) {
          try {
            const file = await loadFile(item.id);
            if (!file) throw new Error("missing");
            pictures.push(await loadMedia(file, item.name, item.id, item.focus));
          } catch { missing.push(item.name); }
        }
        let track: Song | null = null;
        if (project.song) {
          try {
            const file = await loadFile(project.song.id);
            if (!file) throw new Error("missing");
            track = await loadSong(file, project.song.name, project.song.id);
          } catch { missing.push(project.song.name); }
        }
        setStyle({ ...DEFAULT_STYLE, ...project.style, effects: { ...DEFAULT_STYLE.effects, ...project.style.effects } });
        setMedia(pictures);
        setSong(track);
        setStart(project.start);
        setLength(project.length);
        setLines(project.lines);
        setTimedFor(project.timedFor);
        setEdited(project.edited ?? project.lines.length > 0);
        setStep(pictures.length && track ? project.step ?? 1 : 1);
        if (missing.length) setToast(`Could not reopen: ${missing.join(", ")}. Add it again.`);
      } catch (error) {
        console.warn("Projects cannot be saved here", error);
      } finally {
        setSaving("saved");
      }
    })();
  }, []);

  // Save shortly after anything changes.
  const ready = saving !== "loading";
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      const project: SavedProject = {
        version: 1, style, lines, start, length, timedFor, step, edited,
        media: media.map((m) => ({ id: m.id, name: m.name, focus: m.focus })),
        song: song ? { id: song.id, name: song.name } : null,
      };
      const files = new Map(media.map((m) => [m.id, m.file]));
      if (song) files.set(song.id, song.file);
      setSaving("saving");
      queue.current = queue.current
        .then(() => saveProject(project, files))
        .then(() => setSaving("saved"), () => setSaving("off"));
    }, 600);
    return () => clearTimeout(timer);
  }, [ready, style, lines, start, length, timedFor, step, edited, media, song]);
  const queue = useRef(Promise.resolve());

  const newProject = async () => {
    if (!window.confirm("Start a new project? The pictures, song and lyrics saved here will be removed.")) return;
    pause();
    stopSpeech();
    media.forEach(releaseMedia);
    if (song) URL.revokeObjectURL(song.url);
    setMedia([]);
    setSong(null);
    setLines([]);
    setTimedFor("");
    setEdited(false);
    setStep(1);
    setSpeechError("");
    attempted.current = "";
    setStart(0);
    setLength(15);
    setSyncing(null);
    patchStyle({ title: "", artist: "", steam: [] });
    await queue.current;
    await clearProject().catch(() => {});
  };

  // Reload web fonts when text in a new script appears.
  const allText = lines.map((l) => l.text + l.original).join("") + style.title;
  useEffect(() => { void loadFonts(allText).then(() => setFontsReady((n) => n + 1)); }, [allText]);

  const seek = useCallback((t: number) => {
    time.current = clamp(t, 0, Math.max(0, length - 0.001));
    setShownTime(time.current);
    if (audio.current && song) audio.current.currentTime = start + time.current;
  }, [length, song, start]);

  const pause = useCallback(() => {
    audio.current?.pause();
    setPlaying(false);
  }, []);

  const play = useCallback(async () => {
    if (song && audio.current) {
      audio.current.currentTime = start + time.current;
      try { await audio.current.play(); } catch (error) { fail(error); return; }
    }
    setPlaying(true);
  }, [song, start, fail]);

  const toggle = useCallback(() => (playing ? pause() : void play()), [playing, pause, play]);

  // Playback clock: the song when there is one, otherwise the computer's clock.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let reported = 0;
    const tick = (now: number) => {
      const player = audio.current;
      let t = song && player ? player.currentTime - start : time.current + (now - last) / 1000;
      last = now;
      if (t >= length || (song && player?.ended)) {
        t = 0;
        if (syncing !== null) setSyncing(null);
        if (song && player) { player.currentTime = start; void player.play().catch(() => setPlaying(false)); }
      }
      time.current = Math.max(0, t);
      if (now - reported > 80) { setShownTime(time.current); reported = now; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, song, start, length, syncing]);

  // Moving the song section restarts the preview.
  useEffect(() => { pause(); time.current = 0; setShownTime(0); setSyncing(null); }, [song, start, length, step, pause]);

  const tap = useCallback(() => {
    if (syncing === null) return;
    const t = +time.current.toFixed(2);
    setLines((current) => current.map((l, i) => {
      if (i === syncing - 1) return { ...l, end: Math.max(l.start + 0.1, t) };
      if (i === syncing) return { ...l, start: t, end: length, words: [], span: [t, length] };
      return l;
    }));
    setSyncing(syncing >= lines.length ? null : syncing + 1);
  }, [syncing, length, lines.length]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== "Space" || e.repeat || exporting) return;
      if (syncing === null && el.closest("input, textarea, select, button, summary")) return;
      e.preventDefault();
      if (syncing !== null) tap(); else toggle();
    };
    // A focused button also "clicks" on Space release; ignore that while syncing.
    const up = (e: KeyboardEvent) => { if (e.code === "Space" && syncing !== null) e.preventDefault(); };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("keyup", up); };
  }, [tap, toggle, syncing, exporting]);

  const addMedia = async (files: File[]) => {
    setBusy((b) => ({ ...b, media: true }));
    for (const file of files) {
      try {
        const item = await loadMedia(file, file.name);
        setMedia((m) => [...m, item]);
      } catch (error) { fail(new Error(`${file.name}: ${(error as Error).message}`)); }
    }
    setBusy((b) => ({ ...b, media: false }));
  };

  const addSong = async (file: File) => {
    setBusy((b) => ({ ...b, song: true }));
    try {
      const next = await loadSong(file, file.name);
      pause();
      stopSpeech();
      if (song) URL.revokeObjectURL(song.url);
      setSong(next);
      setStart(0);
      // A length set to fit the previous song would not fit this one.
      setLength((l) => ([10, 15, 30, 60].includes(l) ? l : 15));
    } catch (error) { fail(error); }
    setBusy((b) => ({ ...b, song: false }));
  };

  const stopSpeech = () => {
    speech.current?.controller.abort();
    speech.current = null;
    setJob(null);
  };

  const transcribe = async () => {
    if (!song) return;
    const key = sectionKey;
    attempted.current = key;
    stopSpeech();
    setSyncing(null);
    setSpeechError("");
    const run = { controller: new AbortController(), key };
    speech.current = run;
    const current = () => speech.current === run;
    setJob({ progress: 0, message: "Preparing audio", logs: [] });
    try {
      const { device: found } = await detectDevice();
      const samples = await speechSamples(song.buffer, start, length);
      run.controller.signal.throwIfAborted();
      const result = await transcribeSpeech(
        { samples, ...usable(settings, found) }, (p) => { if (current()) setJob(p); }, run.controller.signal);
      if (!current()) return;
      setLines(result.lines.map((l) => makeLine({ ...l, span: [l.start, l.end] })));
      setTimedFor(key);
      setEdited(false);
      const first = result.lines[0];
      if (first) seekWhenIdle(shownAt(first));
      const warnings = result.lines.length ? result.warnings : ["No words were heard in this part of the song.", ...result.warnings];
      if (warnings.length) setToast(warnings.join(" "));
    } catch (error) {
      if (!current()) return;
      setSpeechError(`Transcription failed. ${error instanceof Error ? error.message : String(error)}`);
    }
    speech.current = null;
    setJob(null);
  };

  // Show a finished lyric in the paused preview without interrupting playback.
  const isPlaying = useRef(false);
  isPlaying.current = playing;
  const seekRef = useRef(seek);
  seekRef.current = seek;
  const seekWhenIdle = (t: number) => { if (!isPlaying.current) seekRef.current(Math.max(0, t)); };

  // Transcribe in the background once the user has moved past choosing the media.
  useEffect(() => {
    // A run for a section that is no longer chosen is useless.
    if (speech.current && speech.current.key !== sectionKey && step > 1) stopSpeech();
    if (!ready || step === 1 || !song || !settings.auto) return;
    if ((edited && lines.length) || timedFor === sectionKey || attempted.current === sectionKey) return;
    void transcribe();
    // Only a change of step or section should start a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, step, sectionKey]);

  const goTo = (next: Step) => {
    if (next > 1 && (!song || !media.length)) return;
    // Continuing from the first step again retries a failed or cancelled run.
    if (step === 1 && next > 1 && !speech.current) { attempted.current = ""; setSpeechError(""); }
    setSyncing(null);
    setStep(next);
    if (next === 3 && lines.length) {
      const first = [...lines].sort((a, b) => a.start - b.start)[0];
      // After the playback reset that follows a step change.
      setTimeout(() => seekWhenIdle(shownAt(first)), 0);
    }
  };

  const changeLines = useCallback((next: Line[]) => { setLines(next); setEdited(true); }, []);

  const paste = (text: string) => {
    const originals = text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 400);
    if (!originals.length) return;
    setLines(spreadLines(originals.map(romanize), originals, length));
    setTimedFor(sectionKey);
    setEdited(true);
    setSyncing(null);
    stopSpeech();
    setSpeechError("");
  };

  const startSync = () => {
    if (!song || !lines.length) return;
    pause();
    seek(0);
    setLines((l) => [...l].sort((a, b) => a.start - b.start));
    setTimedFor(sectionKey);
    setEdited(true);
    setSyncing(0);
    void play();
  };

  const runExport = async () => {
    if (!song) return;
    pause();
    setSyncing(null);
    abort.current = new AbortController();
    setExporting({ progress: 0, message: "Preparing" });
    try {
      const video = await exportVideo(scene, song.buffer, start,
        (progress, message) => setExporting({ progress, message }), abort.current.signal);
      setExporting({ progress: 1, message: "Your video is ready", url: URL.createObjectURL(video), size: video.size });
    } catch (error) {
      if (abort.current.signal.aborted) setExporting(null);
      else setExporting({ progress: 0, message: "Export failed", error: (error as Error).message });
    }
  };

  const closeExport = () => {
    if (exporting?.url) URL.revokeObjectURL(exporting.url);
    setExporting(null);
  };

  const chosen = !!song && media.length > 0 && !busy.media && !busy.song;
  const status = job
    ? { tone: "busy", text: `Transcribing lyrics · ${Math.round(job.progress * 100)}%`, detail: job.message }
    : speechError
      ? { tone: "bad", text: "Transcription failed", detail: speechError }
      : lines.length && !stale
        ? { tone: "good", text: `Lyrics ready · ${lines.length} ${lines.length === 1 ? "line" : "lines"}`, detail: "" }
        : stale
          ? { tone: "bad", text: "Lyrics are for another section", detail: "" }
          : { tone: "", text: "No lyrics yet", detail: "" };
  const stage = (
    <Stage scene={scene} renderer={renderer} time={time} shownTime={shownTime} playing={playing} fontsReady={fontsReady}
      mode={step === 3 ? "lyrics" : "look"} onToggle={toggle} onStyle={patchStyle}
      onFocus={(id, focus) => setMedia((m) => m.map((x) => (x.id === id ? { ...x, focus } : x)))} />
  );

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
      <header className="topbar">
        <h1><i aria-hidden="true" />Lyric Studio</h1>
        <Stepper step={step} ready={chosen} onStep={goTo} />
        <div className="actions">
          <span className="saved" aria-live="polite">
            {saving === "loading" ? "Opening your project…" : saving === "saving" ? "Saving…" : saving === "off" ? "Not saved in this browser" : "Saved in this browser"}
          </span>
          <button type="button" onClick={newProject} disabled={saving === "loading"}>New project</button>
        </div>
      </header>
      <main inert={saving === "loading"} className={`step-${step}`} key={step}>
        {step === 1 && (
          <MediaStep media={media} song={song} start={start} length={length} busy={busy} playing={playing} time={shownTime}
            settings={settings} onSettings={setSettings} device={device} onToggle={toggle}
            onMediaFiles={addMedia} onMedia={(next) => { media.filter((m) => !next.some((n) => n.id === m.id)).forEach(releaseMedia); setMedia(next); }} onSongFile={addSong}
            onStart={(v) => { setStart(v); if (song) setLength((l) => Math.min(l, Math.max(5, +(song.duration - v).toFixed(1)))); }}
            onLength={setLength} />
        )}
        {step === 2 && (
          <>
            <div className="canvas-area">{stage}</div>
            <aside className="panel">
              <LookPanel style={style} onChange={patchStyle} painter={renderer.painterAvailable}
                scenes={media.length} clips={media.some((m) => m.kind === "video")} />
            </aside>
          </>
        )}
        {step === 3 && (
          <>
            <div className="canvas-area">
              {stage}
              <Timeline song={song} start={start} length={length} lines={lines} time={shownTime} onSeek={seek} onLines={changeLines} />
            </div>
            <aside className="panel">
              <LyricsPanel lines={lines} length={length} style={style} onStyle={patchStyle} stale={stale}
                settings={settings} onSettings={setSettings} job={job} error={speechError} syncing={syncing} device={device}
                hasMeaning={lines.some((l) => l.translation.trim())}
                onTranscribe={() => { if (!edited || !lines.length || window.confirm("Replace your lyrics with a new transcription?")) void transcribe(); }}
                onLines={changeLines} onPaste={paste} onSync={startSync} onTap={tap}
                onStopSync={() => { setSyncing(null); pause(); }} onSeek={(t) => { seek(t); void play(); }}
                onKeepStale={() => setTimedFor(sectionKey)} onCancel={stopSpeech} />
            </aside>
          </>
        )}
      </main>
      <footer className="bottombar">
        <div>
          {step > 1 && <button type="button" onClick={() => goTo((step - 1) as Step)}>← Back</button>}
        </div>
        <div className="status" aria-live="polite">
          {step === 1 ? (
            <span>{chosen ? "Ready when you are." : busy.media || busy.song ? "Reading your files…"
              : !media.length && !song ? "Add a picture or video, and a song." : !media.length ? "Now add a picture or video." : "Now add a song."}</span>
          ) : (
            <span className={`pill ${status.tone}`} title={status.detail}>
              <i aria-hidden="true" />{status.text}
              {job && <progress value={job.progress} max={1} />}
            </span>
          )}
        </div>
        <div>
          {step < 3 ? (
            <button type="button" className="primary large" disabled={!chosen} onClick={() => goTo((step + 1) as Step)}>
              Continue to {step === 1 ? "look" : "lyrics"} →
            </button>
          ) : (
            <button type="button" className="primary large" onClick={runExport} disabled={!chosen || !!job}
                    title={job ? "Wait for the transcription to finish, or cancel it" : ""}>Export video</button>
          )}
        </div>
      </footer>
      <audio ref={audio} src={song?.url} preload="auto" />
      {toast && (
        <div className="toast" role="alert">{toast}<button type="button" onClick={() => setToast("")} aria-label="Dismiss">×</button></div>
      )}
      {exporting && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Export">
          <div>
            <h2>{exporting.message}</h2>
            {exporting.error && <p className="notice">{exporting.error}</p>}
            {exporting.url ? (
              <>
                <video src={exporting.url} controls autoPlay />
                <a className="button primary" href={exporting.url} download="output_lyrical_video.mp4">
                  Download MP4 ({((exporting.size ?? 0) / 1e6).toFixed(1)} MB)
                </a>
                <button type="button" onClick={closeExport}>Back to editing</button>
              </>
            ) : exporting.error ? (
              <button type="button" onClick={() => setExporting(null)}>Close</button>
            ) : (
              <>
                <progress value={exporting.progress} max={1} />
                <p className="hint">Keep this tab open.</p>
                <button type="button" onClick={() => abort.current?.abort()}>Cancel</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
