import { useEffect, useRef } from "react";
import { clamp } from "../engine/timing";
import type { Line, Song } from "../types";

type Mode = "move" | "start" | "end";

export default function Timeline({ song, start, length, lines, time, onSeek, onLines }: {
  song: Song | null; start: number; length: number; lines: Line[]; time: number;
  onSeek: (t: number) => void; onLines: (l: Line[]) => void;
}) {
  const wave = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: string; mode: Mode; x: number; start: number; end: number; width: number } | null>(null);

  useEffect(() => {
    const c = wave.current!;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!song?.peaks.length) return;
    for (let x = 0; x < c.width; x += 3) {
      const t = start + (x / c.width) * length;
      const peak = t < song.duration ? song.peaks[Math.floor((t / song.duration) * song.peaks.length)] ?? 0 : 0;
      const h = Math.max(1, peak * c.height * 0.9);
      ctx.fillStyle = "#c3c7d4";
      ctx.fillRect(x, (c.height - h) / 2, 2, h);
    }
  }, [song, start, length]);

  const down = (e: React.PointerEvent, line: Line, mode: Mode) => {
    e.stopPropagation();
    const track = (e.currentTarget as HTMLElement).closest(".track")!;
    track.setPointerCapture(e.pointerId);
    drag.current = { id: line.id, mode, x: e.clientX, start: line.start, end: line.end, width: track.clientWidth };
  };

  return (
    <div className="timeline">
      <div className="track"
        onPointerDown={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          onSeek(clamp(((e.clientX - box.left) / box.width) * length, 0, length));
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const delta = ((e.clientX - d.x) / d.width) * length;
          let s = d.start, end = d.end;
          if (d.mode === "move") {
            const shift = clamp(delta, -d.start, Math.max(-d.start, length - d.end));
            s += shift;
            end += shift;
          } else if (d.mode === "start") s = clamp(d.start + delta, 0, d.end - 0.2);
          else end = clamp(d.end + delta, d.start + 0.2, length);
          onLines(lines.map((l) => (l.id === d.id ? { ...l, start: +s.toFixed(2), end: +end.toFixed(2) } : l)));
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}>
        <canvas ref={wave} width={1200} height={70} />
        {lines.filter((l) => l.start < length).map((line) => (
          <div key={line.id} className="block" title={line.text}
               style={{ left: `${(line.start / length) * 100}%`, width: `${(Math.max(0, Math.min(length, line.end) - line.start) / length) * 100}%` }}
               onPointerDown={(e) => down(e, line, "move")}>
            <i onPointerDown={(e) => down(e, line, "start")} />
            <span>{line.text}</span>
            <i onPointerDown={(e) => down(e, line, "end")} />
          </div>
        ))}
        <div className="playhead" style={{ left: `${(clamp(time, 0, length) / length) * 100}%` }} />
      </div>
    </div>
  );
}
