/** Step 2: how the picture looks and moves. */
import { LOOKS } from "../engine/looks";
import { FORMATS, type EffectId, type FormatId, type LookId, type Style } from "../types";
import { Card, Segments, Slider, Toggle, percent } from "./ui";

const EFFECTS: [EffectId, string][] = [["dust", "Golden dust"], ["petals", "Petals"], ["fireflies", "Fireflies"], ["rain", "Rain"]];

export default function LookPanel({ style, onChange, painter, scenes, clips }: {
  style: Style; onChange: (change: Partial<Style>) => void; painter: boolean; scenes: number; clips: boolean;
}) {
  return (
    <>
      <Card title="Painted look">
        <div className="looks">
          {(Object.keys(LOOKS) as LookId[]).map((id) => (
            <button key={id} type="button" aria-pressed={style.look === id} onClick={() => onChange({ look: id })}>
              <i style={{ background: id === "original" ? "linear-gradient(135deg,#9aa0ad,#e6e8ee)"
                : `linear-gradient(135deg, rgb(${LOOKS[id].shadow.map((v) => v * 255)}), rgb(${LOOKS[id].light.map((v) => v * 255)}))` }} />
              <b>{LOOKS[id].name}</b><small>{LOOKS[id].hint}</small>
            </button>
          ))}
        </div>
        {!painter && <p className="notice">This browser has no WebGL2, so painted looks are off. Use Chrome, Edge or Safari 15+.</p>}
        <Slider label="Paint strength" min={0} max={1} step={0.05} value={style.paint} show={percent(style.paint)} onChange={(paint) => onChange({ paint })} />
        <Slider label="Hand-drawn wobble" min={0} max={1} step={0.05} value={style.boil} show={percent(style.boil)} onChange={(boil) => onChange({ boil })} />
        <Slider label="Paper grain" min={0} max={1} step={0.05} value={style.grain} show={percent(style.grain)} onChange={(grain) => onChange({ grain })} />
      </Card>
      <Card title="Frame">
        <Segments label="Shape" value={style.format} onChange={(format: FormatId) => onChange({ format })}
                  options={(Object.keys(FORMATS) as FormatId[]).map((f) => [f, f])} />
        <p className="hint">{FORMATS[style.format].label}, {FORMATS[style.format].width}×{FORMATS[style.format].height}</p>
        <Segments label="Fit pictures" value={style.fit} onChange={(fit) => onChange({ fit })} options={[["auto", "Auto"], ["crop", "Fill"], ["pad", "Whole"]]} />
      </Card>
      <Card title="Motion">
        <Slider label="Camera drift" min={0} max={0.25} step={0.01} value={style.drift} show={percent(style.drift)} onChange={(drift) => onChange({ drift })} />
        <Slider label="Stop-motion rate" min={6} max={15} step={1} value={style.poseFps} show={`${style.poseFps} fps`} onChange={(poseFps) => onChange({ poseFps })} />
        {clips && <Segments label="Clips" value={style.clipMode} onChange={(clipMode) => onChange({ clipMode })} options={[["stretch", "Slow motion"], ["loop", "Loop"]]} />}
        {scenes > 1 && <Toggle label="Change scenes on lyric lines" checked={style.cutOnLyrics} onChange={(cutOnLyrics) => onChange({ cutOnLyrics })} />}
      </Card>
      <Card title="Living details">
        <div className="chips">
          {EFFECTS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={style.effects[id]}
                    onClick={() => onChange({ effects: { ...style.effects, [id]: !style.effects[id] } })}>{name}</button>
          ))}
        </div>
        <p className="hint">For steam, choose “Add steam” above the preview, then click on a cup or kettle.
          {style.steam.length > 0 && <button type="button" className="link" onClick={() => onChange({ steam: [] })}>Remove steam ({style.steam.length})</button>}
        </p>
      </Card>
    </>
  );
}
