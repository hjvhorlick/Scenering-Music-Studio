import { AudioWaveform, Headphones, Loader2, Mic2, Orbit, Radio, Sparkles, Wand2 } from "lucide-react";
import { DEFAULT_IMMERSIVE_SETTINGS, hasAnyImmersiveLayer } from "../lib/audio9dMixer";
import type { ImmersiveAudioSettings, StoredTrack } from "../types";

interface ImmersiveAudioPanelProps {
  settings: ImmersiveAudioSettings;
  onChange: (next: ImmersiveAudioSettings) => void;
  activeTrack: StoredTrack | null;
  isMixingExisting: boolean;
  onApplyToActiveTrack: () => void;
}

const BRAINWAVE_PRESETS = [
  { hz: 2.5, label: "Delta 2.5Hz (Deep Sleep)" },
  { hz: 6.0, label: "Theta 6.0Hz (9D Breathwork)" },
  { hz: 10.0, label: "Alpha 10.0Hz (Calm Focus)" },
  { hz: 16.0, label: "Beta 16.0Hz (Clear Energy)" },
  { hz: 40.0, label: "Gamma 40.0Hz (Peak Clarity)" },
];

const CARRIER_PRESETS = [
  { hz: 136.1, label: "136.1 Hz (Om Earth)" },
  { hz: 200, label: "200 Hz (Warm Neutral)" },
  { hz: 256, label: "256 Hz (Pure C)" },
  { hz: 432, label: "432 Hz (Natural A)" },
];

const SOLFEGGIO_FREQUENCIES = [
  { hz: 174, label: "174 Hz — Grounding & Tension Relief" },
  { hz: 285, label: "285 Hz — Cellular Renewal" },
  { hz: 396, label: "396 Hz — Release Fear & Stress" },
  { hz: 417, label: "417 Hz — Reset & Fresh Change" },
  { hz: 432, label: "432 Hz — Earth Harmonics" },
  { hz: 528, label: "528 Hz — Harmony & Transformation" },
  { hz: 639, label: "639 Hz — Heart Connection" },
  { hz: 741, label: "741 Hz — Clarity & Expression" },
  { hz: 852, label: "852 Hz — Intuition & Awareness" },
  { hz: 963, label: "963 Hz — Crown & Pure Stillness" },
];

const SPOKEN_VOICES = [
  { id: "en-US-AvaNeural - en-US (Female)", label: "Ava (US Calm Female)" },
  { id: "en-US-AndrewNeural - en-US (Male)", label: "Andrew (US Warm Male)" },
  { id: "en-GB-SoniaNeural - en-GB (Female)", label: "Sonia (UK Gentle Female)" },
  { id: "en-GB-RyanNeural - en-GB (Male)", label: "Ryan (UK Grounded Male)" },
  { id: "en-AU-NatashaNeural - en-AU (Female)", label: "Natasha (AU Soothing Female)" },
  { id: "en-US-AriaNeural - en-US (Female)", label: "Aria (US Expressive Female)" },
];

const SCRIPT_PRESETS = [
  {
    label: "9D Breathwork Cues",
    mode: "guided" as const,
    rate: -16,
    text: "Close your eyes and soften your shoulders. Take a deep slow breath into your belly... fill your chest... and let it go with a gentle sigh. Breathe in calm clarity... exhale anything heavy. You are safe, present, and completely at ease.",
  },
  {
    label: "Subliminal Calm & Confidence",
    mode: "subliminal" as const,
    rate: -12,
    text: "I am calm, grounded, and clear. My mind is peaceful and focused. Every breath restores my strength, creativity, and quiet confidence. I move through my day with ease and gratitude.",
  },
  {
    label: "Subliminal Abundance & Flow",
    mode: "subliminal" as const,
    rate: -10,
    text: "I welcome creative flow, good energy, and steady focus into my life. I trust my intuition, act with clarity, and attract meaningful opportunities every day.",
  },
  {
    label: "Deep Sleep Release",
    mode: "subliminal" as const,
    rate: -20,
    text: "My body is heavy, warm, and completely relaxed. Thoughts drift away effortlessly. Every exhale sinks me deeper into quiet, restorative rest.",
  },
];

export function ImmersiveAudioPanel({
  settings,
  onChange,
  activeTrack,
  isMixingExisting,
  onApplyToActiveTrack,
}: ImmersiveAudioPanelProps) {
  const anyLayerOn = hasAnyImmersiveLayer(settings);

  function update(patch: Partial<ImmersiveAudioSettings>) {
    onChange({ ...settings, ...patch });
  }

  function applyQuickPreset(
    preset: "off" | "breathwork-9d" | "subliminal-song" | "healing-freq" | "deep-sleep"
  ) {
    if (preset === "off") {
      onChange({ ...DEFAULT_IMMERSIVE_SETTINGS });
      return;
    }
    if (preset === "breathwork-9d") {
      onChange({
        ...settings,
        binauralEnabled: true,
        binauralBeatHz: 6.0,
        binauralCarrierHz: 200,
        binauralVolume: 0.16,
        frequencyEnabled: true,
        solfeggioHz: 528,
        breathPulseMode: "slow-wave",
        frequencyVolume: 0.14,
        spatial9dEnabled: true,
        spatialSpeedSec: 10,
        spatialDepth: 0.85,
        spokenEnabled: true,
        spokenMode: "guided",
        spokenRate: -16,
        spokenVolume: 0.45,
        spokenText: SCRIPT_PRESETS[0].text,
      });
      return;
    }
    if (preset === "subliminal-song") {
      onChange({
        ...settings,
        binauralEnabled: true,
        binauralBeatHz: 6.0,
        binauralCarrierHz: 200,
        binauralVolume: 0.12,
        frequencyEnabled: true,
        solfeggioHz: 528,
        breathPulseMode: "steady",
        frequencyVolume: 0.1,
        spatial9dEnabled: true,
        spatialSpeedSec: 12,
        spatialDepth: 0.55,
        spokenEnabled: true,
        spokenMode: "subliminal",
        spokenRate: -12,
        spokenVolume: 0.18,
        spokenText: settings.spokenText.trim() || SCRIPT_PRESETS[1].text,
      });
      return;
    }
    if (preset === "healing-freq") {
      onChange({
        ...settings,
        binauralEnabled: true,
        binauralBeatHz: 10.0,
        binauralCarrierHz: 136.1,
        binauralVolume: 0.12,
        frequencyEnabled: true,
        solfeggioHz: 432,
        breathPulseMode: "steady",
        frequencyVolume: 0.15,
        spatial9dEnabled: true,
        spatialSpeedSec: 11,
        spatialDepth: 0.65,
        spokenEnabled: false,
      });
      return;
    }
    // deep-sleep
    onChange({
      ...settings,
      binauralEnabled: true,
      binauralBeatHz: 2.5,
      binauralCarrierHz: 136.1,
      binauralVolume: 0.15,
      frequencyEnabled: true,
      solfeggioHz: 432,
      breathPulseMode: "slow-wave",
      frequencyVolume: 0.14,
      spatial9dEnabled: true,
      spatialSpeedSec: 14,
      spatialDepth: 0.7,
      spokenEnabled: true,
      spokenMode: "subliminal",
      spokenRate: -20,
      spokenVolume: 0.16,
      spokenText: SCRIPT_PRESETS[3].text,
    });
  }

  return (
    <div className="rounded-lg border border-slate-800 bg-[#0B0F19]/80 p-4 space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Orbit className="h-4 w-4 text-emerald-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-200">
              9D Audio, Frequencies &amp; Subliminal Layers
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Mix binaural beats, healing Hz frequencies, 9D motion, or subliminal/guided wording into any song or instrumental.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyQuickPreset("off")}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              !anyLayerOn
                ? "border-slate-600 bg-slate-800 text-slate-100"
                : "border-slate-800 bg-[#131B2E] text-slate-400 hover:text-slate-200"
            }`}
          >
            Off
          </button>
          <button
            type="button"
            onClick={() => applyQuickPreset("subliminal-song")}
            className="rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-500/60"
          >
            + Subliminal Song
          </button>
          <button
            type="button"
            onClick={() => applyQuickPreset("healing-freq")}
            className="rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:border-amber-500/60"
          >
            + 432Hz Focus
          </button>
          <button
            type="button"
            onClick={() => applyQuickPreset("breathwork-9d")}
            className="rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/60"
          >
            9D Breathwork
          </button>
          <button
            type="button"
            onClick={() => applyQuickPreset("deep-sleep")}
            className="rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:border-indigo-500/60"
          >
            Deep Sleep
          </button>
        </div>
      </div>

      {/* 4 Layer Toggles Row */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => update({ binauralEnabled: !settings.binauralEnabled })}
          className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
            settings.binauralEnabled
              ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-100"
              : "border-slate-800 bg-[#131B2E] text-slate-400 hover:border-slate-700 hover:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Headphones className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">Binaural Beats</div>
              <div className="font-mono text-[10px] opacity-80 truncate">
                {settings.binauralEnabled ? `${settings.binauralBeatHz} Hz offset` : "Off"}
              </div>
            </div>
          </div>
          <span
            className={`ml-2 h-2 w-2 shrink-0 rounded-full ${
              settings.binauralEnabled ? "bg-emerald-400" : "bg-slate-700"
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => update({ frequencyEnabled: !settings.frequencyEnabled })}
          className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
            settings.frequencyEnabled
              ? "border-amber-500/60 bg-amber-500/10 text-amber-100"
              : "border-slate-800 bg-[#131B2E] text-slate-400 hover:border-slate-700 hover:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AudioWaveform className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">Healing Hz</div>
              <div className="font-mono text-[10px] opacity-80 truncate">
                {settings.frequencyEnabled ? `${settings.solfeggioHz} Hz` : "Off"}
              </div>
            </div>
          </div>
          <span
            className={`ml-2 h-2 w-2 shrink-0 rounded-full ${
              settings.frequencyEnabled ? "bg-amber-400" : "bg-slate-700"
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => update({ spatial9dEnabled: !settings.spatial9dEnabled })}
          className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
            settings.spatial9dEnabled
              ? "border-sky-500/60 bg-sky-500/10 text-sky-100"
              : "border-slate-800 bg-[#131B2E] text-slate-400 hover:border-slate-700 hover:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">9D Spatial Orbit</div>
              <div className="font-mono text-[10px] opacity-80 truncate">
                {settings.spatial9dEnabled ? `${settings.spatialSpeedSec}s pan` : "Off"}
              </div>
            </div>
          </div>
          <span
            className={`ml-2 h-2 w-2 shrink-0 rounded-full ${
              settings.spatial9dEnabled ? "bg-sky-400" : "bg-slate-700"
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => update({ spokenEnabled: !settings.spokenEnabled })}
          className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
            settings.spokenEnabled
              ? "border-violet-500/60 bg-violet-500/10 text-violet-100"
              : "border-slate-800 bg-[#131B2E] text-slate-400 hover:border-slate-700 hover:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Mic2 className="h-3.5 w-3.5 shrink-0 text-violet-400" />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">Wording / Subliminal</div>
              <div className="font-mono text-[10px] opacity-80 truncate">
                {settings.spokenEnabled
                  ? settings.spokenMode === "subliminal"
                    ? "Subliminal"
                    : "Guided 9D"
                  : "Off"}
              </div>
            </div>
          </div>
          <span
            className={`ml-2 h-2 w-2 shrink-0 rounded-full ${
              settings.spokenEnabled ? "bg-violet-400" : "bg-slate-700"
            }`}
          />
        </button>
      </div>

      {/* Expanded controls only for enabled layers */}
      {anyLayerOn && (
        <div className="space-y-4 border-t border-slate-800 pt-3">
          {settings.binauralEnabled && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Brainwave Beat (Headphones)
                </label>
                <select
                  value={
                    BRAINWAVE_PRESETS.some((p) => p.hz === settings.binauralBeatHz)
                      ? String(settings.binauralBeatHz)
                      : "custom"
                  }
                  onChange={(e) => {
                    if (e.target.value !== "custom") {
                      update({ binauralBeatHz: Number(e.target.value) });
                    }
                  }}
                  className="w-full rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {BRAINWAVE_PRESETS.map((p) => (
                    <option key={p.hz} value={p.hz}>
                      {p.label}
                    </option>
                  ))}
                  {!BRAINWAVE_PRESETS.some((p) => p.hz === settings.binauralBeatHz) && (
                    <option value="custom">Custom ({settings.binauralBeatHz} Hz)</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Carrier Tone (L / R Base)
                </label>
                <select
                  value={settings.binauralCarrierHz}
                  onChange={(e) => update({ binauralCarrierHz: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {CARRIER_PRESETS.map((c) => (
                    <option key={c.hz} value={c.hz}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-medium text-slate-300">Binaural Blend</span>
                  <span className="font-mono tabular-nums text-emerald-300">
                    {Math.round(settings.binauralVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.04}
                  max={0.35}
                  step={0.02}
                  value={settings.binauralVolume}
                  onChange={(e) => update({ binauralVolume: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          )}

          {settings.frequencyEnabled && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Healing / Solfeggio Frequency
                </label>
                <select
                  value={settings.solfeggioHz}
                  onChange={(e) => update({ solfeggioHz: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {SOLFEGGIO_FREQUENCIES.map((f) => (
                    <option key={f.hz} value={f.hz}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Breath Cadence Pulse
                </label>
                <select
                  value={settings.breathPulseMode}
                  onChange={(e) =>
                    update({
                      breathPulseMode: e.target.value as ImmersiveAudioSettings["breathPulseMode"],
                    })
                  }
                  className="w-full rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  <option value="steady">Steady Pure Harmonic</option>
                  <option value="slow-wave">Slow 6s Breath Wave</option>
                  <option value="circular-breath">Active Circular Breath Pulse</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-medium text-slate-300">Frequency Level</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {Math.round(settings.frequencyVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.04}
                  max={0.35}
                  step={0.02}
                  value={settings.frequencyVolume}
                  onChange={(e) => update({ frequencyVolume: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          )}

          {settings.spatial9dEnabled && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-medium text-slate-300">9D Rotation Speed</span>
                  <span className="font-mono tabular-nums text-sky-300">
                    {settings.spatialSpeedSec}s / orbit
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={16}
                  step={1}
                  value={settings.spatialSpeedSec}
                  onChange={(e) => update({ spatialSpeedSec: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-medium text-slate-300">9D Width &amp; Room Immersion</span>
                  <span className="font-mono tabular-nums text-sky-300">
                    {Math.round(settings.spatialDepth * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1}
                  step={0.05}
                  value={settings.spatialDepth}
                  onChange={(e) => update({ spatialDepth: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          )}

          {settings.spokenEnabled && (
            <div className="space-y-3 border-t border-slate-800/80 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => update({ spokenMode: "subliminal", spokenVolume: 0.18 })}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      settings.spokenMode === "subliminal"
                        ? "bg-violet-500 text-slate-950"
                        : "border border-slate-700 bg-[#131B2E] text-slate-300 hover:text-slate-100"
                    }`}
                  >
                    Subliminal Whisper (Under Song)
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ spokenMode: "guided", spokenVolume: 0.48 })}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      settings.spokenMode === "guided"
                        ? "bg-violet-500 text-slate-950"
                        : "border border-slate-700 bg-[#131B2E] text-slate-300 hover:text-slate-100"
                    }`}
                  >
                    Guided 9D Breathwork Voice
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SCRIPT_PRESETS.map((sp) => (
                    <button
                      key={sp.label}
                      type="button"
                      onClick={() =>
                        update({
                          spokenText: sp.text,
                          spokenMode: sp.mode,
                          spokenRate: sp.rate,
                          spokenVolume: sp.mode === "subliminal" ? 0.18 : 0.48,
                        })
                      }
                      className="rounded border border-slate-700 bg-[#131B2E] px-2 py-0.5 text-[10px] text-slate-300 hover:border-violet-500/60 hover:text-violet-200"
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Spoken Voice
                  </label>
                  <select
                    value={settings.spokenVoice}
                    onChange={(e) => update({ spokenVoice: e.target.value })}
                    className="w-full rounded-md border border-slate-700 bg-[#131B2E] px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    {SPOKEN_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-medium text-slate-300">Speaking Pace</span>
                    <span className="font-mono tabular-nums text-violet-300">
                      {settings.spokenRate > 0 ? `+${settings.spokenRate}%` : `${settings.spokenRate}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-25}
                    max={10}
                    step={2}
                    value={settings.spokenRate}
                    onChange={(e) => update({ spokenRate: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-medium text-slate-300">
                      {settings.spokenMode === "subliminal" ? "Subliminal Subtlety" : "Voice Level"}
                    </span>
                    <span className="font-mono tabular-nums text-violet-300">
                      {Math.round(settings.spokenVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.08}
                    max={0.85}
                    step={0.02}
                    value={settings.spokenVolume}
                    onChange={(e) => update({ spokenVolume: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Affirmations or Breathwork Wording (looped gently across the song)
                </label>
                <textarea
                  rows={3}
                  value={settings.spokenText}
                  onChange={(e) => update({ spokenText: e.target.value })}
                  placeholder="Write calm affirmations, mindset statements, or breathwork cues..."
                  className="w-full rounded-md border border-slate-700 bg-[#131B2E] px-3 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Non-destructive remix button for any existing track in the library */}
      {activeTrack && (
        <div className="flex flex-col gap-2 border-t border-slate-800 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-[11px] text-slate-400 min-w-0">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="truncate">
              Want this mix on <strong className="text-slate-200">{activeTrack.title}</strong> without waiting for a new song?
            </span>
          </div>
          <button
            type="button"
            disabled={isMixingExisting}
            onClick={onApplyToActiveTrack}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
          >
            {isMixingExisting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Mastering 9D Mix...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-3.5 w-3.5" />
                <span>
                  {anyLayerOn ? "Apply Layers to Current Track (~2s)" : "Restore Pure Music on Track"}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
