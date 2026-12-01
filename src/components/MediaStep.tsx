/** Step 1: choose the picture or clip, the song and the part of the song to use. */
import { useEffect, useRef } from "react";
import type { Media, Song } from "../types";
import type { Device } from "../transcribe/models";
import SpeechSettings, { type TranscribeSettings } from "./SpeechSettings";
import { Card, DropZone, Segments, Slider, Toggle, clock } from "./ui";

const LENGTHS = [10, 15, 30, 60];

function SongWave({ song, start, length, time, onStart }: {
  song: Song; start: number; length: number; time: number | null; onStart: (v: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    const n = song.peaks.length;
    for (let x = 0; x < c.width; x += 6) {
      const t = (x / c.width) * song.duration;
      const peak = n ? song.peaks[Math.floor((x / c.width) * n)] : 0.3;
      const inside = t >= start && t < start + length;
      const played = inside && time !== null && t < start + time;
      ctx.fillStyle = played ? "#312e81" : inside ? "#6366f1" : "#d5d8e1";
      const h = Math.max(4, peak * (c.height - 12));
      ctx.beginPath();
      ctx.roundRect(x, (c.height - h) / 2, 3.5, h, 2);
      ctx.fill();
    }
  }, [song, start, length, time]);
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - box.left) / box.width) * song.duration - length / 2;
    onStart(+Math.max(0, Math.min(song.duration - 1, t)).toFixed(1));
  };
  return (
    <canvas ref={ref} width={900} height={128} className="songwave" title="Click or drag to choose the part of the song"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
            onPointerMove={(e) => { if (e.buttons === 1) pick(e); }} />
  );
}

export default function MediaStep(props: {
  media: Media[]; song: Song | null; start: number; length: number; busy: { media: boolean; song: boolean };
  playing: boolean; time: number; settings: TranscribeSettings; device: Device;
  onMediaFiles: (f: File[]) => void; onMedia: (m: Media[]) => void; onSongFile: (f: File) => void;
  onStart: (v: number) => void; onLength: (v: number) => void; onToggle: () => void;
  onSettings: (s: TranscribeSettings) => void;
}) {
  const { media, song, start, length, settings } = props;
  const move = (i: number, to: number) => {
    const next = [...media];
    next.splice(to, 0, ...next.splice(i, 1));
    props.onMedia(next);
  };
  const full = song ? Math.max(5, Math.min(240, Math.floor((song.duration - start) * 10) / 10)) : 0;
  return (
    <div className="media-step">
      <div className="intro">
        <h2>Start with your picture and your song</h2>
        <p>Everything stays on this computer. Nothing is uploaded.</p>
      </div>
      <div className="media-grid">
        <Card title="Picture or video" aside={media.length > 0 && <span className="tag good">{media.length} added</span>}>
          <DropZone accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.m4v" multiple busy={props.busy.media} onFiles={props.onMediaFiles}>
            {props.busy.media ? "Preparing…" : (
              <>
                <b>{media.length ? "Add more scenes" : "Drop an image or a short video"}</b>
                <small>or click to browse · JPG, PNG, WebP, MP4, MOV · clips of about 3 seconds</small>
              </>
            )}
          </DropZone>
          {media.length > 0 && (
            <ul className="thumbs">
              {media.map((m, i) => (
                <li key={m.id} title={m.name}>
                  <img src={m.frames[0].src} alt={m.name} />
                  {m.kind === "video" && <span className="badge">clip</span>}
                  <div>
                    <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${m.name} earlier`}>‹</button>
                    <button type="button" onClick={() => props.onMedia(media.filter((x) => x.id !== m.id))} aria-label={`Remove ${m.name}`}>×</button>
                    <button type="button" disabled={i === media.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${m.name} later`}>›</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Song" aside={song && <span className="tag good">{clock(song.duration)}</span>}>
          <DropZone accept=".mp3,.wav,.m4a,.aac,.flac,.ogg" busy={props.busy.song} onFiles={(f) => props.onSongFile(f[0])}>
            {props.busy.song ? "Reading the song…" : song
              ? <><b>{song.name}</b><small>Drop another song to replace it</small></>
              : <><b>Drop a song</b><small>or click to browse · MP3, WAV, M4A, FLAC, OGG</small></>}
          </DropZone>
          {song && (
            <div className="section-picker">
              <SongWave song={song} start={start} length={length} time={props.playing ? props.time : null} onStart={props.onStart} />
              <div className="row">
                <button type="button" className="round" onClick={props.onToggle} aria-label={props.playing ? "Pause" : "Listen to this part"}>
                  {props.playing ? "❚❚" : "▶"}
                </button>
                <div className="grow">
                  <Slider label="Starts at" min={0} max={Math.max(0.1, +(song.duration - 1).toFixed(1))} step={0.1}
                          value={start} show={clock(start)} onChange={props.onStart} />
                </div>
              </div>
              <Segments label="Video length" value={LENGTHS.includes(length) ? length : -1}
                        options={[...LENGTHS.map((v): [number, string] => [v, `${v}s`]), [-1, "To end"]]}
                        onChange={(v) => props.onLength(v === -1 ? full : v)} />
              {!LENGTHS.includes(length) && <p className="hint">{clock(length)} (4 minutes at most)</p>}
            </div>
          )}
        </Card>
      </div>
      <Card title="Lyrics" aside={<span className="tag">transcribed while you style</span>}>
        <Toggle label="Transcribe the lyrics automatically when I continue" checked={settings.auto}
                onChange={(auto) => props.onSettings({ ...settings, auto })} />
        {settings.auto
          ? <SpeechSettings value={settings} onChange={props.onSettings} device={props.device} />
          : <p className="hint">You can paste your own lyrics in the last step.</p>}
      </Card>
    </div>
  );
}
