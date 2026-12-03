import { LOOKS } from "../engine/looks";
import { DEFAULT_STYLE, FONTS, FORMATS, type EffectId, type FormatId, type LookId, type Style } from "../types";
import { Section, Segments, Slider, Toggle } from "./ui";

const EFFECTS: [EffectId, string][] = [["dust", "Golden dust"], ["petals", "Petals"], ["fireflies", "Fireflies"], ["rain", "Rain"]];
const INKS = ["#ffd9a8", "#ffffff", "#ffc2d1", "#ffe36e", "#bfe9ff", "#c9f2c0"];
const BACKGROUNDS = ["#111111", "#ffffff", "#f4ecdc", "#14213d", "#7a1f2b", "#1f4d3a", "#ffd6e0"];
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** Black or white, whichever reads better on `hex`. */
const inkFor = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#111111" : "#ffffff";
};

export default function StylePanel({ style, onChange, painter }: {
  style: Style; onChange: (change: Partial<Style>) => void; painter: boolean;
}) {
  const plain = style.background === "plain";
  // A new background brings readable ink with it, unless the ink was chosen by hand.
  const pickBg = (bg: string) => {
    const auto = style.ink === DEFAULT_STYLE.ink || style.ink === inkFor(style.bg);
    onChange(auto ? { bg, ink: inkFor(bg) } : { bg });
  };
  return (
    <>
      <Section title="Background">
        <Segments label="Behind the lyrics" value={style.background}
                  onChange={(background) => background === "plain"
                    // Just the words: effects start off (they can be turned back on below).
                    ? onChange({ background, effects: { petals: false, fireflies: false, dust: false, rain: false },
                                 ...(style.ink === DEFAULT_STYLE.ink ? { ink: inkFor(style.bg) } : {}) })
                    : onChange({ background })}
                  options={[["pictures", "Pictures"], ["plain", "Plain colour"]]} />
        {plain && (
          <div className="field"><span>Colour</span>
            <div className="swatches">
              {BACKGROUNDS.map((c) => <button key={c} type="button" aria-label={`Background ${c}`} aria-pressed={style.bg === c} style={{ background: c }} onClick={() => pickBg(c)} />)}
              <input type="color" value={style.bg} aria-label="Custom background colour" onChange={(e) => pickBg(e.target.value)} />
            </div>
          </div>
        )}
        {plain && <p className="hint">Just the lyrics on this colour. Any pictures you added are kept for later.</p>}
      </Section>
      {!plain && <Section title="Look">
        <div className="looks">
          {(Object.keys(LOOKS) as LookId[]).map((id) => (
            <button key={id} type="button" aria-pressed={style.look === id} onClick={() => onChange({ look: id })}>
              <i style={{ background: `linear-gradient(135deg, rgb(${LOOKS[id].shadow.map((v) => v * 255)}), rgb(${LOOKS[id].light.map((v) => v * 255)}))` }} />
              <b>{LOOKS[id].name}</b><small>{LOOKS[id].hint}</small>
            </button>
          ))}
        </div>
        {!painter && <p className="notice">This browser has no WebGL2, so painted looks are off. Use Chrome, Edge or Safari 15+.</p>}
        <Slider label="Paint strength" min={0} max={1} step={0.05} value={style.paint} show={pct(style.paint)} onChange={(paint) => onChange({ paint })} />
        <Slider label="Hand-drawn wobble" min={0} max={1} step={0.05} value={style.boil} show={pct(style.boil)} onChange={(boil) => onChange({ boil })} />
        <Slider label="Paper grain" min={0} max={1} step={0.05} value={style.grain} show={pct(style.grain)} onChange={(grain) => onChange({ grain })} />
      </Section>}
      <Section title="Frame and motion">
        <Segments label="Shape" value={style.format} onChange={(format: FormatId) => onChange({ format })}
                  options={(Object.keys(FORMATS) as FormatId[]).map((f) => [f, f])} />
        <p className="hint">{FORMATS[style.format].label}, {FORMATS[style.format].width}×{FORMATS[style.format].height}</p>
        {!plain && <>
        <Segments label="Fit pictures" value={style.fit} onChange={(fit) => onChange({ fit })} options={[["auto", "Auto"], ["crop", "Fill"], ["pad", "Whole"]]} />
        <Slider label="Camera drift" min={0} max={0.25} step={0.01} value={style.drift} show={pct(style.drift)} onChange={(drift) => onChange({ drift })} />
        <Slider label="Video clip: frame hold" min={1} max={8} step={1} value={style.clipHold} show={`${(style.clipHold / style.poseFps).toFixed(1)}s`} onChange={(clipHold) => onChange({ clipHold })} />
        </>}
        <Slider label="Stop-motion rate" min={6} max={15} step={1} value={style.poseFps} show={`${style.poseFps} fps`} onChange={(poseFps) => onChange({ poseFps })} />
        {!plain && <>
        <Toggle label="Change scenes on lyric lines" checked={style.cutOnLyrics} onChange={(cutOnLyrics) => onChange({ cutOnLyrics })} />
        </>}
      </Section>
      <Section title="Living details">
        <div className="chips">
          {EFFECTS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={style.effects[id]}
                    onClick={() => onChange({ effects: { ...style.effects, [id]: !style.effects[id] } })}>{name}</button>
          ))}
        </div>
        {!plain && <p className="hint">Steam: choose “Add steam” above the preview, then click on a cup or kettle.
          {style.steam.length > 0 && <button type="button" className="link" onClick={() => onChange({ steam: [] })}>Remove steam ({style.steam.length})</button>}
        </p>}
      </Section>
      <Section title="Lettering">
        <div className="fonts">
          {FONTS.map((f) => (
            <button key={f} type="button" aria-pressed={style.font === f} style={{ fontFamily: `"${f}"` }} onClick={() => onChange({ font: f })}>{f}</button>
          ))}
        </div>
        <div className="field"><span>Ink</span>
          <div className="swatches">
            {INKS.map((c) => <button key={c} type="button" aria-label={`Ink ${c}`} aria-pressed={style.ink === c} style={{ background: c }} onClick={() => onChange({ ink: c })} />)}
            <input type="color" value={style.ink} aria-label="Custom ink" onChange={(e) => onChange({ ink: e.target.value })} />
            <label>sung word <input type="color" value={style.accent} onChange={(e) => onChange({ accent: e.target.value })} /></label>
          </div>
        </div>
        <Slider label="Size" min={48} max={150} step={2} value={style.lyricSize} onChange={(lyricSize) => onChange({ lyricSize })} />
        <Slider label="Height (or drag the words)" min={0.1} max={0.85} step={0.01} value={style.lyricY} show={pct(style.lyricY)} onChange={(lyricY) => onChange({ lyricY })} />
        <Segments label="On screen" value={style.lyricRows} onChange={(lyricRows) => onChange({ lyricRows })} options={[["single", "One line at a time"], ["block", "Whole lyric"]]} />
        <Segments label="Words appear" value={style.reveal} onChange={(reveal) => onChange({ reveal })} options={[["write", "Written"], ["pop", "Pop"], ["fade", "Fade"]]} />
        <Segments label="Script" value={style.script} onChange={(script) => onChange({ script })} options={[["romanized", "Hinglish / Latin"], ["original", "Original"]]} />
        <Toggle label="Show the meaning line" checked={style.showTranslation} onChange={(showTranslation) => onChange({ showTranslation })} />
      </Section>
      <Section title="Opening title">
        <input value={style.title} maxLength={60} placeholder="Song title" aria-label="Song title" onChange={(e) => onChange({ title: e.target.value })} />
        <input value={style.artist} maxLength={60} placeholder="Artist" aria-label="Artist" onChange={(e) => onChange({ artist: e.target.value })} />
        <Slider label="Stays for" min={1} max={6} step={0.5} value={style.titleSeconds} show={`${style.titleSeconds}s`} onChange={(titleSeconds) => onChange({ titleSeconds })} />
      </Section>
      <Section title="File">
        <Toggle label="30 fps file (same stop-motion look, safer for uploads)" checked={style.output30} onChange={(output30) => onChange({ output30 })} />
      </Section>
    </>
  );
}
