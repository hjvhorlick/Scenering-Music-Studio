import { Shuffle, Mic2, Sliders, Wand2 } from "lucide-react";
import {
  ARRANGEMENT_ARCS,
  INSTRUMENT_OPTIONS,
  MOOD_OPTIONS,
  PRIMARY_GENRES,
  PRODUCTION_FEELS,
  SINGER_VOICES,
  STYLE_BLENDS,
  VOCAL_DELIVERIES,
} from "../lib/musicPresets";

export interface SoundDesignState {
  genreId: string;
  blendId: string;
  moodId: string;
  instrumentIds: string[];
  singerVoiceId: string;
  vocalDeliveryId: string;
  productionFeelId: string;
  arrangementId: string;
}

interface SoundDesignerProps {
  design: SoundDesignState;
  instrumental: boolean;
  autoSyncPrompt: boolean;
  onToggleAutoSync: (next: boolean) => void;
  onUpdateDesign: (patch: Partial<SoundDesignState>, suggestedBpm?: number) => void;
  onApplyToPromptNow: () => void;
  onRandomizeSpark: () => void;
}

export function SoundDesigner({
  design,
  instrumental,
  autoSyncPrompt,
  onToggleAutoSync,
  onUpdateDesign,
  onApplyToPromptNow,
  onRandomizeSpark,
}: SoundDesignerProps) {
  function toggleInstrument(id: string) {
    const exists = design.instrumentIds.includes(id);
    const next = exists
      ? design.instrumentIds.filter((item) => item !== id)
      : [...design.instrumentIds.slice(-4), id]; // keep focused up to 5 instruments
    onUpdateDesign({ instrumentIds: next });
  }

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0B0F19]/75 p-4 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-amber-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Genre, Style &amp; Singer Builder
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSyncPrompt}
              onChange={(e) => onToggleAutoSync(e.target.checked)}
              className="rounded border-slate-600 bg-[#0B0F19] text-amber-500 focus:ring-amber-500"
            />
            <span>Auto-update prompt</span>
          </label>

          {!autoSyncPrompt && (
            <button
              type="button"
              onClick={onApplyToPromptNow}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <Wand2 className="h-3 w-3" />
              <span>Apply to Prompt</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRandomizeSpark}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-amber-500/50 hover:text-amber-200"
          >
            <Shuffle className="h-3 w-3" />
            <span>Random Blend</span>
          </button>
        </div>
      </div>

      {/* Genre + Fusion + Mood */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Primary Genre
          </label>
          <select
            value={design.genreId}
            onChange={(e) => {
              const g = PRIMARY_GENRES.find((item) => item.id === e.target.value);
              onUpdateDesign({ genreId: e.target.value }, g?.defaultBpm);
            }}
            className="w-full rounded-lg border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {PRIMARY_GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Style Fusion / Era
          </label>
          <select
            value={design.blendId}
            onChange={(e) => onUpdateDesign({ blendId: e.target.value })}
            className="w-full rounded-lg border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {STYLE_BLENDS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Mood &amp; Energy
          </label>
          <select
            value={design.moodId}
            onChange={(e) => onUpdateDesign({ moodId: e.target.value })}
            className="w-full rounded-lg border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {MOOD_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Instruments */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[11px] font-medium text-slate-400">
            Featured Instruments (select up to 5)
          </label>
          <span className="font-mono text-[11px] text-slate-500">
            {design.instrumentIds.length}/5 selected
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {INSTRUMENT_OPTIONS.map((inst) => {
            const active = design.instrumentIds.includes(inst.id);
            return (
              <button
                key={inst.id}
                type="button"
                onClick={() => toggleInstrument(inst.id)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                    : "border-slate-800 bg-[#131B2E] text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                {inst.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Human Singer Controls */}
      {!instrumental && (
        <div className="grid gap-3 border-t border-slate-800/80 pt-3 sm:grid-cols-2">
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300/90 mb-1">
              <Mic2 className="h-3 w-3" />
              <span>Human Singer Voice</span>
            </label>
            <select
              value={design.singerVoiceId}
              onChange={(e) => onUpdateDesign({ singerVoiceId: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {SINGER_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-amber-300/90 mb-1">
              Vocal Delivery &amp; Realism
            </label>
            <select
              value={design.vocalDeliveryId}
              onChange={(e) => onUpdateDesign({ vocalDeliveryId: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {VOCAL_DELIVERIES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Recording Realism & Dynamic Song Arc */}
      <div className="grid gap-3 border-t border-slate-800/80 pt-3 sm:grid-cols-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Recording Feel &amp; Sound Realism
          </label>
          <select
            value={design.productionFeelId}
            onChange={(e) => onUpdateDesign({ productionFeelId: e.target.value })}
            className="w-full rounded-lg border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {PRODUCTION_FEELS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Song Progression &amp; Interest
          </label>
          <select
            value={design.arrangementId}
            onChange={(e) => onUpdateDesign({ arrangementId: e.target.value })}
            className="w-full rounded-lg border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {ARRANGEMENT_ARCS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
