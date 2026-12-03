import { useEffect, useRef } from "react";
import type { Media, Song } from "../types";
import { DropZone, Section, Segments, Slider } from "./ui";

export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const LENGTHS = [10, 15, 30, 60];

function SongWave({ song, start, length, onStart }: {
  song: Song; start: number; length: number; onStart: (v: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    const n = song.peaks.length;
    for (let x = 0; x < c.width; x += 3) {
      const t = (x / c.width) * song.duration;
      const peak = n ? song.peaks[Math.floor((x / c.width) * n)] : 0.3;
      ctx.fillStyle = t >= start && t < start + length ? "#ff9d76" : "#4a3d52";
      const h = Math.max(2, peak * (c.height - 6));
      ctx.fillRect(x, (c.height - h) / 2, 2, h);
    }
  }, [song, start, length]);
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - box.left) / box.width) * song.duration - length / 2;
    onStart(+Math.max(0, Math.min(song.duration - 1, t)).toFixed(1));
  };
  return (
    <canvas ref={ref} width={600} height={80} className="songwave" title="Click or drag to choose the part of the song"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
            onPointerMove={(e) => { if (e.buttons === 1) pick(e); }} />
  );
}

export default function SourcePanel(props: {
  media: Media[]; song: Song | null; start: number; length: number; busy: { media: boolean; song: boolean };
  plain: boolean; onPictures: () => void;
  onMediaFiles: (f: File[]) => void; onMedia: (m: Media[]) => void; onSongFile: (f: File) => void;
  onStart: (v: number) => void; onLength: (v: number) => void;
}) {
  const { media, song, start, length } = props;
  const move = (i: number, to: number) => {
    const next = [...media];
    next.splice(to, 0, ...next.splice(i, 1));
    props.onMedia(next);
  };
  const full = song ? Math.max(5, Math.min(240, Math.floor((song.duration - start) * 10) / 10)) : 0;
  return (
    <>
      <Section title="Pictures and clips" step={1}>
        {props.plain && (
          <p className="hint">Optional: the background is a plain colour, so pictures aren't shown.{" "}
            <button type="button" className="link" onClick={props.onPictures}>Use pictures</button></p>
        )}
        <DropZone accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.m4v" multiple busy={props.busy.media} onFiles={props.onMediaFiles}>
          {props.busy.media ? "Preparing…" : <><b>Drop images or ~3 s clips</b><br />Several become scenes, in order</>}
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
      </Section>
      <Section title="Song" step={2}>
        <DropZone accept=".mp3,.wav,.m4a,.aac,.flac,.ogg" busy={props.busy.song} onFiles={(f) => props.onSongFile(f[0])}>
          {props.busy.song ? "Reading the song…" : song ? <><b>{song.name}</b><br />Drop another to replace</> : <><b>Drop a song</b><br />mp3, wav, m4a…</>}
        </DropZone>
        {song && (
          <>
            <SongWave song={song} start={start} length={length} onStart={props.onStart} />
            <Slider label="Starts at" min={0} max={Math.max(0.1, +(song.duration - 1).toFixed(1))} step={0.1}
                    value={start} show={clock(start)} onChange={props.onStart} />
            <Segments label="Video length" value={LENGTHS.includes(length) ? length : -1}
                      options={[...LENGTHS.map((v): [number, string] => [v, `${v}s`]), [-1, "To end"]]}
                      onChange={(v) => props.onLength(v === -1 ? full : v)} />
            {!LENGTHS.includes(length) && <p className="hint">{clock(length)} (4 minutes at most)</p>}
          </>
        )}
      </Section>
    </>
  );
}
