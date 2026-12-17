export type GpuBackendMode = "hf-cloud" | "colab-url";

export interface GpuHealthInfo {
  connected: boolean;
  baseUrl: string;
  service: string;
  modelsInitialized: boolean;
  llmInitialized: boolean;
  loadedModel: string;
  loadedLmModel: string | null;
}

export interface SongAssistantResult {
  title: string;
  stylePrompt: string;
  bpm: number;
  keyScale: string;
  lyrics: string;
}

export interface ImmersiveAudioSettings {
  // Layer 1: Binaural Beats (requires stereo left/right offset)
  binauralEnabled: boolean;
  binauralBeatHz: number; // e.g., 2.5 Delta, 6 Theta, 10 Alpha, 16 Beta, 40 Gamma
  binauralCarrierHz: number; // e.g., 136.1, 200, 432
  binauralVolume: number; // 0..0.35

  // Layer 2: Healing / Solfeggio Frequency & Optional Breath Pulse
  frequencyEnabled: boolean;
  solfeggioHz: number; // 174, 285, 396, 417, 432, 528, 639, 741, 852, 963
  breathPulseMode: "steady" | "slow-wave" | "circular-breath";
  frequencyVolume: number; // 0..0.35

  // Layer 3: 9D Spatial Auto-Panning & Room Immersion
  spatial9dEnabled: boolean;
  spatialSpeedSec: number; // 4..16 sec full orbit
  spatialDepth: number; // 0..1

  // Layer 4: Subliminal or Guided Spoken Wording
  spokenEnabled: boolean;
  spokenMode: "subliminal" | "guided";
  spokenVoice: string;
  spokenRate: number; // -30..20
  spokenText: string;
  spokenVolume: number; // 0.05..0.9
}

export type ExportAudioFormat = "wav" | "mp3" | "flac" | "m4a" | "ogg";

export interface HfQuotaStatus {
  exhausted: boolean;
  resetAt: number | null;
  resetEstimated: boolean;
  rawMessage: string | null;
  runsLast24h: number;
  nextRollingSlotAt: number | null;
}

export interface StoredTrack {
  id: string;
  title: string;
  prompt: string;
  lyrics: string;
  instrumental: boolean;
  durationSec: number;
  bpm: number | null;
  keyScale: string;
  audioFormat: "wav" | "mp3" | "flac";
  model: string;
  generationSeconds: number;
  createdAt: number;
  blob: Blob;
  rawBlob?: Blob; // unmixed music track so 9D/frequency layers can be adapted anytime
  immersiveSettings?: ImmersiveAudioSettings;
}

export type ActiveTab = "studio" | "gpu-setup";
