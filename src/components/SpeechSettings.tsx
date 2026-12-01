import { MODELS, TRANSLATOR, type Device, type ModelId } from "../transcribe/models";
import { Toggle } from "./ui";

export const LANGUAGES: [string, string][] = [
  ["auto", "Auto-detect"], ["hi", "Hindi"], ["ml", "Malayalam"], ["ta", "Tamil"], ["te", "Telugu"],
  ["kn", "Kannada"], ["bn", "Bengali"], ["pa", "Punjabi"], ["mr", "Marathi"], ["gu", "Gujarati"],
  ["ur", "Urdu"], ["en", "English"], ["es", "Spanish"], ["ko", "Korean"], ["ja", "Japanese"],
];

export interface TranscribeSettings { model: ModelId; language: string; translate: boolean; auto: boolean }

/** A saved model choice may no longer exist or run on this computer. */
export const usable = (s: TranscribeSettings, device: Device): TranscribeSettings =>
  MODELS[s.model]?.download[device] ? s : { ...s, model: "small" };

export default function SpeechSettings({ value, onChange, device }: {
  value: TranscribeSettings; onChange: (s: TranscribeSettings) => void; device: Device;
}) {
  const settings = usable(value, device);
  const set = (change: Partial<TranscribeSettings>) => onChange({ ...settings, ...change });
  return (
    <>
      <div className="row two">
        <label className="field"><span>Song language</span>
          <select value={settings.language} onChange={(e) => set({ language: e.target.value })}>
            {LANGUAGES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        <label className="field"><span>Accuracy</span>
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
    </>
  );
}
