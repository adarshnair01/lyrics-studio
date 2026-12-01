import { useEffect, useRef, useState } from "react";
import { activeLine, clamp, sceneStarts } from "../engine/timing";
import { Renderer, type Scene } from "../engine/renderer";
import { FORMATS, type Media, type Style } from "../types";
import { clock } from "./SourcePanel";

export default function Stage(props: {
  scene: Scene; time: React.RefObject<number>; playing: boolean; fontsReady: number;
  onToggle: () => void; onStyle: (c: Partial<Style>) => void; onFocus: (id: string, focus: Media["focus"]) => void;
  renderer: Renderer; shownTime: number;
}) {
  const { scene, renderer } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<"move" | "steam">("move");
  const latest = useRef(scene);
  const dirty = useRef(true);
  const drag = useRef<{ x: number; y: number; kind: "text" | "picture"; media?: Media; moved: boolean } | null>(null);
  latest.current = scene;
  useEffect(() => { dirty.current = true; }, [scene, props.fontsReady]);

  const { width, height } = FORMATS[scene.style.format];
  const scale = 960 / Math.max(width, height);

  useEffect(() => {
    let frame = 0;
    let shown = -1;
    const tick = () => {
      const s = latest.current;
      const poses = Math.max(1, Math.round(s.length * s.style.poseFps));
      const pose = clamp(Math.floor((props.time.current ?? 0) * s.style.poseFps + 1e-6), 0, poses - 1);
      const canvas = ref.current;
      if (canvas && (dirty.current || pose !== shown)) {
        renderer.render(canvas, pose, s);
        shown = pose;
        dirty.current = false;
      }
      frame = requestAnimationFrame(tick);
    };
    dirty.current = true;
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [renderer, props.time, scene.style.format]);

  const point = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  };
  const currentMedia = () => {
    const starts = sceneStarts(scene.media.length, scene.length, scene.lines, scene.style.cutOnLyrics);
    return scene.media.filter((_, i) => starts[i] <= props.time.current! + 1e-6).pop() ?? scene.media[0];
  };

  return (
    <div className="stage">
      <div className="tools">
        <button type="button" aria-pressed={tool === "move"} onClick={() => setTool("move")}>Move</button>
        <button type="button" aria-pressed={tool === "steam"} onClick={() => setTool("steam")}>Add steam</button>
        <span>{tool === "move" ? "Drag the words, or drag the picture to reframe" : "Click where steam should rise"}</span>
      </div>
      <div className="screen">
        <canvas ref={ref} width={Math.round(width * scale)} height={Math.round(height * scale)}
          className={tool} aria-label="Video preview"
          onPointerDown={(e) => {
            const p = point(e);
            if (tool === "steam") {
              const at = renderer.placement;
              const point = { x: (p.x - at.x) / at.w, y: (p.y - at.y) / at.h, media: at.media };
              props.onStyle({ steam: [...scene.style.steam, point].slice(-12) });
              return;
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            const onText = !!activeLine(scene.lines, props.time.current!) && Math.abs(p.y - scene.style.lyricY) < 0.09;
            drag.current = { ...p, kind: onText ? "text" : "picture", media: currentMedia(), moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const p = point(e);
            if (d.kind === "text") {
              props.onStyle({ lyricY: +clamp(p.y, 0.1, 0.85).toFixed(3) });
            } else if (d.media) {
              const focus = {
                x: clamp(d.media.focus.x - (p.x - d.x) * 0.8, 0, 1),
                y: clamp(d.media.focus.y - (p.y - d.y) * 0.8, 0, 1),
              };
              d.media = { ...d.media, focus };
              props.onFocus(d.media.id, focus);
              d.x = p.x;
              d.y = p.y;
            }
          }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }} />
      </div>
      <div className="transport">
        <button type="button" className="primary" onClick={props.onToggle}>{props.playing ? "Pause" : "Play"}</button>
        <code>{clock(props.shownTime)} / {clock(scene.length)}</code>
      </div>
    </div>
  );
}
