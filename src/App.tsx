import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Loader2,
  Mic,
  Music2,
  Play,
  SlidersHorizontal,
  Square,
  Zap,
} from "lucide-react";
import { TopBar } from "./components/TopBar";
import { GpuSetupPanel } from "./components/GpuSetupPanel";
import { SongwriterPanel } from "./components/SongwriterPanel";
import { SoundDesigner, type SoundDesignState } from "./components/SoundDesigner";
import { ImmersiveAudioPanel } from "./components/ImmersiveAudioPanel";
import { TrackLibrary } from "./components/TrackLibrary";
import { AudioPlayerBar } from "./components/AudioPlayerBar";
import {
  DEFAULT_IMMERSIVE_SETTINGS,
  hasAnyImmersiveLayer,
  renderImmersive9dMix,
} from "./lib/audio9dMixer";
import {
  ARRANGEMENT_ARCS,
  MOOD_OPTIONS,
  PRIMARY_GENRES,
  PRODUCTION_FEELS,
  SINGER_VOICES,
  STYLE_BLENDS,
  VOCAL_DELIVERIES,
  buildCraftedPrompt,
} from "./lib/musicPresets";
import {
  clearDownloadFolderHandle,
  deleteStoredTrack,
  listStoredTracks,
  loadDownloadFolderHandle,
  loadSavedGpuUrl,
  saveDownloadFolderHandle,
  saveGpuUrl,
  saveStoredTrack,
} from "./lib/trackStore";
import { estimateDurationFromScript, type DurationMode } from "./lib/lyricsDuration";
import type {
  ActiveTab,
  ExportAudioFormat,
  GpuBackendMode,
  GpuHealthInfo,
  HfQuotaStatus,
  ImmersiveAudioSettings,
  SongAssistantResult,
  StoredTrack,
} from "./types";

interface FsDirectoryHandleWithPerm extends FileSystemDirectoryHandle {
  queryPermission?: (desc?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (desc?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
}

interface FsWindowPickers {
  showDirectoryPicker?: (opts?: { mode?: "read" | "readwrite" }) => Promise<FsDirectoryHandleWithPerm>;
  showSaveFilePicker?: (opts?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
}

const EXPORT_FORMAT_KEY = "scenering_export_format";
const EXPORT_MIME_MAP: Record<ExportAudioFormat, { mime: string; ext: `.${string}`; desc: string }> = {
  mp3: { mime: "audio/mpeg", ext: ".mp3", desc: "MP3 Audio" },
  wav: { mime: "audio/wav", ext: ".wav", desc: "WAV Lossless Audio" },
  flac: { mime: "audio/flac", ext: ".flac", desc: "FLAC Lossless Audio" },
  m4a: { mime: "audio/mp4", ext: ".m4a", desc: "AAC / M4A Audio" },
  ogg: { mime: "audio/ogg", ext: ".ogg", desc: "OGG Opus Audio" },
};

function formatCountdown(ms: number): string {
  if (ms <= 0) return "Ready now";
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function formatLocalReturnTime(ts: number): string {
  const target = new Date(ts);
  const now = new Date();
  const isSameDay = target.toDateString() === now.toDateString();
  const timeStr = target.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return isSameDay ? `Today at ${timeStr}` : `Tomorrow at ${timeStr}`;
}

const QUICK_STARTERS = [
  {
    label: "Acoustic Folk Vocal",
    title: "Coastal Highway",
    instrumental: false,
    bpm: 96,
    keyScale: "G major",
    durationSec: 45,
    design: {
      genreId: "indie-folk",
      blendId: "acoustic-folk",
      moodId: "warm",
      instrumentIds: ["acoustic-guitar", "live-drums", "upright-bass"],
      singerVoiceId: "warm-male",
      vocalDeliveryId: "natural-intimate",
      productionFeelId: "live-studio",
      arrangementId: "dynamic-build",
    },
    lyrics: `[Verse 1]
Windows down on the coastal road
Leaving yesterday's heavy load
Morning salt in the open air
Sunlight dancing everywhere

[Chorus]
We are chasing gold along the sea
Every mile sets another memory free
Hold the wheel till the daylight fades
In the warmth of the song we made`,
  },
  {
    label: "Soulful R&B Duet",
    title: "Velvet Sunday",
    instrumental: false,
    bpm: 88,
    keyScale: "E minor",
    durationSec: 50,
    design: {
      genreId: "rnb-soul",
      blendId: "soul-gospel",
      moodId: "intimate",
      instrumentIds: ["rhodes", "upright-bass", "live-drums", "brass-sax"],
      singerVoiceId: "duet",
      vocalDeliveryId: "emotional",
      productionFeelId: "analog-tape",
      arrangementId: "solo-break",
    },
    lyrics: `[Verse 1]
Coffee steaming by the windowpane
Slow raindrops tapping out our refrain
Hold my hand while the record spins
This is where the quiet healing begins

[Chorus]
Stay right here in the golden glow
Nowhere else that we need to go
Two hearts singing in easy time
Your warm voice tangled up in mine

[Instrumental Break]

[Outro]
Easy Sunday, slow and sweet
Warmth from our shoulders down to our feet`,
  },
  {
    label: "Lo-Fi Study Instrumental",
    title: "Rain on Cedar",
    instrumental: true,
    bpm: 82,
    keyScale: "F major",
    durationSec: 45,
    design: {
      genreId: "jazz-blues",
      blendId: "lofi-chill",
      moodId: "groovy",
      instrumentIds: ["rhodes", "upright-bass", "live-drums"],
      singerVoiceId: "warm-female",
      vocalDeliveryId: "natural-intimate",
      productionFeelId: "analog-tape",
      arrangementId: "balanced",
    },
    lyrics: "[Instrumental]",
  },
  {
    label: "9D Breathwork Session",
    title: "Still Horizon 9D",
    instrumental: true,
    bpm: 68,
    keyScale: "C major",
    durationSec: 60,
    design: {
      genreId: "breathwork",
      blendId: "ambient-drone",
      moodId: "intimate",
      instrumentIds: ["synth-pads", "singing-bowls", "piano"],
      singerVoiceId: "warm-female",
      vocalDeliveryId: "natural-intimate",
      productionFeelId: "modern-hifi",
      arrangementId: "balanced",
    },
    lyrics: "[Instrumental]",
    immersive: {
      ...DEFAULT_IMMERSIVE_SETTINGS,
      binauralEnabled: true,
      binauralBeatHz: 6.0,
      binauralCarrierHz: 200,
      binauralVolume: 0.16,
      frequencyEnabled: true,
      solfeggioHz: 528,
      breathPulseMode: "slow-wave" as const,
      frequencyVolume: 0.14,
      spatial9dEnabled: true,
      spatialSpeedSec: 10,
      spatialDepth: 0.85,
      spokenEnabled: true,
      spokenMode: "guided" as const,
      spokenRate: -16,
      spokenVolume: 0.45,
      spokenText:
        "Close your eyes and soften your shoulders. Take a deep slow breath into your belly... fill your chest... and let it go with a gentle sigh. Breathe in calm clarity... exhale anything heavy. You are safe, present, and completely at ease.",
    },
  },
];

const LYRIC_TAGS = [
  "[Verse 1]",
  "[Pre-Chorus]",
  "[Chorus]",
  "[Verse 2]",
  "[Bridge]",
  "[Guitar Solo]",
  "[Instrumental Break]",
  "[Outro]",
];
const BACKEND_MODE_KEY = "scenering_gpu_backend_mode";

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("studio");
  const [hasSongwriter, setHasSongwriter] = useState(false);
  const [hasHfToken, setHasHfToken] = useState(false);
  const [backendMode, setBackendMode] = useState<GpuBackendMode>(() => {
    try {
      const saved = localStorage.getItem(BACKEND_MODE_KEY);
      if (saved === "colab-url" || saved === "hf-cloud") return saved;
    } catch {
      // ignore
    }
    return "hf-cloud";
  });

  // Colab GPU Connection state
  const [serverUrl, setServerUrl] = useState<string>(() => loadSavedGpuUrl());
  const [gpuStatus, setGpuStatus] = useState<GpuHealthInfo | null>(null);
  const [isCheckingGpu, setIsCheckingGpu] = useState(false);
  const [gpuError, setGpuError] = useState<string | null>(null);

  // Sound Designer & Composer Workbench state
  const [title, setTitle] = useState(QUICK_STARTERS[0].title);
  const [instrumental, setInstrumental] = useState(QUICK_STARTERS[0].instrumental);
  const [design, setDesign] = useState<SoundDesignState>(QUICK_STARTERS[0].design);
  const [autoSyncPrompt, setAutoSyncPrompt] = useState(true);
  const [prompt, setPrompt] = useState(() =>
    buildCraftedPrompt({
      ...QUICK_STARTERS[0].design,
      instrumental: QUICK_STARTERS[0].instrumental,
    })
  );
  const [lyrics, setLyrics] = useState(QUICK_STARTERS[0].lyrics);
  const [durationMode, setDurationMode] = useState<DurationMode>("auto-lyrics");
  const [durationSec, setDurationSec] = useState(QUICK_STARTERS[0].durationSec);
  const [bpm, setBpm] = useState<string>(String(QUICK_STARTERS[0].bpm));
  const [keyScale, setKeyScale] = useState(QUICK_STARTERS[0].keyScale);
  const [vocalLanguage, setVocalLanguage] = useState("en");
  const [steps, setSteps] = useState(12);
  const [guidanceScale, setGuidanceScale] = useState(6.5);
  const [audioFormat, setAudioFormat] = useState<"wav" | "mp3" | "flac">("wav");
  const [useThinking, setUseThinking] = useState(true);
  const [seed, setSeed] = useState("-1");
  const [immersiveSettings, setImmersiveSettings] = useState<ImmersiveAudioSettings>(
    DEFAULT_IMMERSIVE_SETTINGS
  );

  // ZeroGPU Quota Return & Export Preferences
  const [hfQuota, setHfQuota] = useState<HfQuotaStatus | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [exportFormat, setExportFormat] = useState<ExportAudioFormat>(() => {
    try {
      const saved = localStorage.getItem(EXPORT_FORMAT_KEY);
      if (saved === "wav" || saved === "mp3" || saved === "flac" || saved === "m4a" || saved === "ogg") {
        return saved;
      }
    } catch {
      // ignore
    }
    return "mp3";
  });
  const [downloadFolderHandle, setDownloadFolderHandle] =
    useState<FsDirectoryHandleWithPerm | null>(null);
  const [isExportingId, setIsExportingId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Generation & 9D Mixing state
  const [isGenerating, setIsGenerating] = useState(false);
  const [isMixingExisting, setIsMixingExisting] = useState(false);
  const [generationStage, setGenerationStage] = useState("");
  const [generationElapsed, setGenerationElapsed] = useState(0);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const cancelRef = useRef(false);

  // Library & Audio Playback state
  const [tracks, setTracks] = useState<StoredTrack[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  async function refreshHealthAndQuota() {
    try {
      const res = await fetch("/api/health");
      const data = await res.json();
      setHasHfToken(Boolean(data?.hasHfToken));
      setHasSongwriter(Boolean(data?.hasSongwriter || data?.hasGeminiKey || data?.hasHfToken));
      if (data?.hfQuota) {
        setHfQuota(data.hfQuota as HfQuotaStatus);
      }
    } catch {
      setHasHfToken(false);
      setHasSongwriter(false);
    }
  }

  useEffect(() => {
    void refreshHealthAndQuota();

    listStoredTracks().then((items) => {
      setTracks(items);
      if (items.length > 0) {
        setActiveTrackId(items[0].id);
      }
    });

    loadDownloadFolderHandle().then((handle) => {
      if (handle) {
        setDownloadFolderHandle(handle as FsDirectoryHandleWithPerm);
      }
    });

    const saved = loadSavedGpuUrl();
    if (saved) {
      void checkGpuConnection(saved);
    }

    const ticker = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);

    return () => {
      window.clearInterval(ticker);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isGenerating) return;
    const timer = window.setInterval(() => {
      setGenerationElapsed((prev) => prev + 0.5);
    }, 500);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  const activeTrack = tracks.find((t) => t.id === activeTrackId) ?? null;

  const scriptEstimate = estimateDurationFromScript({
    instrumental,
    lyrics,
    spokenEnabled: immersiveSettings.spokenEnabled,
    spokenText: immersiveSettings.spokenText,
    spokenRate: immersiveSettings.spokenRate,
    bpm: bpm.trim() ? Number(bpm) : null,
    fallbackSeconds: durationSec,
  });

  const canAutoFitScript =
    !instrumental || (immersiveSettings.spokenEnabled && Boolean(immersiveSettings.spokenText.trim()));
  const effectiveDurationSec =
    durationMode === "auto-lyrics" && canAutoFitScript ? scriptEstimate.seconds : durationSec;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!activeTrack) {
      audio.pause();
      audio.removeAttribute("src");
      setIsPlaying(false);
      setCurrentTime(0);
      setAudioDuration(0);
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(activeTrack.blob);
    objectUrlRef.current = nextUrl;
    audio.src = nextUrl;
    audio.muted = isMuted;
    setCurrentTime(0);
    setAudioDuration(activeTrack.durationSec);
  }, [activeTrack?.id, activeTrack?.blob]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleBackendModeChange(next: GpuBackendMode) {
    setBackendMode(next);
    setGenerationError(null);
    if (next === "hf-cloud") {
      setAudioFormat("wav");
    }
    try {
      localStorage.setItem(BACKEND_MODE_KEY, next);
    } catch {
      // ignore
    }
  }

  function handleModeToggle(nextInstrumental: boolean) {
    setInstrumental(nextInstrumental);
    if (autoSyncPrompt) {
      setPrompt(buildCraftedPrompt({ ...design, instrumental: nextInstrumental }));
    }
  }

  function handleUpdateDesign(patch: Partial<SoundDesignState>, suggestedBpm?: number) {
    const nextDesign = { ...design, ...patch };
    setDesign(nextDesign);
    if (suggestedBpm) {
      setBpm(String(suggestedBpm));
    }
    if (autoSyncPrompt) {
      setPrompt(buildCraftedPrompt({ ...nextDesign, instrumental }));
    }
  }

  function handleApplyToPromptNow() {
    setPrompt(buildCraftedPrompt({ ...design, instrumental }));
  }

  function handleRandomizeSpark() {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const genre = pick(PRIMARY_GENRES);
    const nextDesign: SoundDesignState = {
      genreId: genre.id,
      blendId: pick(STYLE_BLENDS).id,
      moodId: pick(MOOD_OPTIONS).id,
      instrumentIds: design.instrumentIds,
      singerVoiceId: pick(SINGER_VOICES).id,
      vocalDeliveryId: pick(VOCAL_DELIVERIES).id,
      productionFeelId: pick(PRODUCTION_FEELS).id,
      arrangementId: pick(ARRANGEMENT_ARCS).id,
    };
    setDesign(nextDesign);
    if (genre.defaultBpm) setBpm(String(genre.defaultBpm));
    setAutoSyncPrompt(true);
    setPrompt(buildCraftedPrompt({ ...nextDesign, instrumental }));
  }

  async function checkGpuConnection(urlOverride?: string): Promise<boolean> {
    const targetUrl = (urlOverride ?? serverUrl).trim();
    if (!targetUrl) {
      setGpuError("Paste your Colab or Kaggle https://... server link first.");
      return false;
    }
    setIsCheckingGpu(true);
    setGpuError(null);
    try {
      const response = await fetch("/api/gpu/health", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serverUrl: targetUrl }),
      });
      const data = await response.json();
      if (!response.ok) {
        setGpuStatus(null);
        setGpuError(data?.error || "Could not connect to GPU server.");
        return false;
      }
      saveGpuUrl(targetUrl);
      setServerUrl(targetUrl);
      setGpuStatus(data as GpuHealthInfo);
      return true;
    } catch {
      setGpuStatus(null);
      setGpuError("Network error testing GPU connection.");
      return false;
    } finally {
      setIsCheckingGpu(false);
    }
  }

  function handleApplyDraft(draft: SongAssistantResult) {
    setTitle(draft.title);
    setAutoSyncPrompt(false); // preserve bespoke AI-drafted production prompt
    setPrompt(draft.stylePrompt);
    setBpm(String(draft.bpm));
    setKeyScale(draft.keyScale);
    if (!instrumental) {
      setLyrics(draft.lyrics);
    }
  }

  function handleLoadStarter(starter: (typeof QUICK_STARTERS)[number]) {
    setTitle(starter.title);
    setInstrumental(starter.instrumental);
    setDesign(starter.design);
    setAutoSyncPrompt(true);
    setPrompt(buildCraftedPrompt({ ...starter.design, instrumental: starter.instrumental }));
    setBpm(String(starter.bpm));
    setKeyScale(starter.keyScale);
    setDurationSec(starter.durationSec);
    setLyrics(starter.lyrics);
    if ("immersive" in starter && starter.immersive) {
      setImmersiveSettings(starter.immersive);
    }
  }

  function insertLyricTag(tag: string) {
    setLyrics((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed}\n\n${tag}\n` : `${tag}\n`;
    });
  }

  async function generateViaHfCloud(startedAt: number) {
    setGenerationStage("Sending song to Always-On ACE-Step 1.5 XL Turbo...");

    const startRes = await fetch("/api/hf/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: prompt.trim(),
        lyrics: instrumental ? "[Instrumental]" : lyrics.trim(),
        instrumental,
        duration: effectiveDurationSec,
        bpm: bpm.trim() ? Number(bpm) : null,
        keyScale: keyScale.trim(),
        vocalLanguage,
        steps,
        guidanceScale,
        seed: seed.trim() ? Number(seed) : -1,
      }),
    });

    const startData = await startRes.json();
    if (!startRes.ok || !startData?.jobId) {
      throw new Error(startData?.error || "Could not start cloud song generation.");
    }

    const jobId = String(startData.jobId);
    let finalFormat: "wav" | "mp3" | "flac" = "wav";

    while (!cancelRef.current) {
      await new Promise((r) => window.setTimeout(r, 2000));
      if (cancelRef.current) return;

      const statusRes = await fetch(`/api/hf/status/${encodeURIComponent(jobId)}`);
      const statusData = await statusRes.json();
      if (statusData?.hfQuota) {
        setHfQuota(statusData.hfQuota as HfQuotaStatus);
      }
      if (!statusRes.ok) {
        throw new Error(statusData?.error || "Lost connection to cloud GPU job.");
      }

      if (statusData.status === "failed") {
        throw new Error(statusData.error || "Cloud song generation failed.");
      }

      if (statusData.status === "succeeded") {
        finalFormat =
          statusData.audioFormat === "mp3"
            ? "mp3"
            : statusData.audioFormat === "flac"
            ? "flac"
            : "wav";
        break;
      }

      setGenerationStage(statusData.stage || "Rendering song on ACE-Step 1.5 cloud GPU...");
    }

    if (cancelRef.current) return;

    setGenerationStage("Downloading finished audio...");
    const audioRes = await fetch(`/api/hf/audio/${encodeURIComponent(jobId)}`);
    if (!audioRes.ok) {
      throw new Error("Failed to download generated audio from cloud GPU.");
    }

    const rawBlob = await audioRes.blob();
    let finalBlob = rawBlob;
    const layersActive = hasAnyImmersiveLayer(immersiveSettings);
    if (layersActive) {
      finalBlob = await renderImmersive9dMix(rawBlob, immersiveSettings, setGenerationStage);
      finalFormat = "wav";
    }

    const generationSeconds = (performance.now() - startedAt) / 1000;
    const newTrack: StoredTrack = {
      id: crypto.randomUUID(),
      title: title.trim() || "Untitled Song",
      prompt: prompt.trim(),
      lyrics: instrumental ? "[Instrumental]" : lyrics.trim(),
      instrumental,
      durationSec: effectiveDurationSec,
      bpm: bpm.trim() ? Number(bpm) : null,
      keyScale: keyScale.trim(),
      audioFormat: finalFormat,
      model: "acestep-v15-xl-turbo (Cloud)",
      generationSeconds,
      createdAt: Date.now(),
      blob: finalBlob,
      rawBlob,
      immersiveSettings: layersActive ? { ...immersiveSettings } : undefined,
    };

    await saveStoredTrack(newTrack);
    setTracks((prev) => [newTrack, ...prev]);
    setActiveTrackId(newTrack.id);
    window.setTimeout(() => {
      audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
    }, 150);
  }

  async function generateViaColabUrl(startedAt: number) {
    if (!gpuStatus?.connected || !serverUrl.trim()) {
      setActiveTab("gpu-setup");
      throw new Error("Connect your Colab or Kaggle T4 GPU server URL first.");
    }

    setGenerationStage("Sending song job to Colab T4 GPU...");
    const chosenFormat: "wav" | "mp3" = audioFormat === "mp3" ? "mp3" : "wav";

    const startRes = await fetch("/api/gpu/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serverUrl,
        prompt: prompt.trim(),
        lyrics: instrumental ? "[Instrumental]" : lyrics.trim(),
        instrumental,
        duration: effectiveDurationSec,
        bpm: bpm.trim() ? Number(bpm) : null,
        keyScale: keyScale.trim(),
        vocalLanguage,
        steps,
        guidanceScale,
        audioFormat: chosenFormat,
        useThinking: useThinking && Boolean(gpuStatus.llmInitialized),
        seed: seed.trim() ? Number(seed) : -1,
      }),
    });

    const startData = await startRes.json();
    if (!startRes.ok || !startData?.taskId) {
      throw new Error(startData?.error || "GPU server rejected the generation job.");
    }

    const taskId = String(startData.taskId);
    let audioFileRef: string | null = null;

    while (!cancelRef.current) {
      await new Promise((r) => window.setTimeout(r, 2000));
      if (cancelRef.current) return;

      const statusRes = await fetch("/api/gpu/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serverUrl, taskId }),
      });
      const statusData = await statusRes.json();
      if (!statusRes.ok) {
        throw new Error(statusData?.error || "Lost connection while polling GPU status.");
      }

      if (statusData.status === "failed") {
        throw new Error(statusData.progressText || "Generation failed on GPU.");
      }

      if (statusData.status === "succeeded" && statusData.file) {
        audioFileRef = String(statusData.file);
        break;
      }

      setGenerationStage(statusData.progressText || "Rendering audio on T4 GPU...");
    }

    if (cancelRef.current || !audioFileRef) return;

    setGenerationStage("Downloading finished audio...");
    const audioRes = await fetch("/api/gpu/audio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serverUrl, file: audioFileRef }),
    });
    if (!audioRes.ok) {
      const errPayload = await audioRes.json().catch(() => ({}));
      throw new Error(errPayload?.error || "Failed to download finished audio.");
    }

    const rawBlob = await audioRes.blob();
    let finalBlob = rawBlob;
    let outputFormat: "wav" | "mp3" = chosenFormat;
    const layersActive = hasAnyImmersiveLayer(immersiveSettings);
    if (layersActive) {
      finalBlob = await renderImmersive9dMix(rawBlob, immersiveSettings, setGenerationStage);
      outputFormat = "wav";
    }

    const generationSeconds = (performance.now() - startedAt) / 1000;
    const newTrack: StoredTrack = {
      id: crypto.randomUUID(),
      title: title.trim() || "Untitled Song",
      prompt: prompt.trim(),
      lyrics: instrumental ? "[Instrumental]" : lyrics.trim(),
      instrumental,
      durationSec: effectiveDurationSec,
      bpm: bpm.trim() ? Number(bpm) : null,
      keyScale: keyScale.trim(),
      audioFormat: outputFormat,
      model: gpuStatus.loadedModel || "acestep-v15-turbo",
      generationSeconds,
      createdAt: Date.now(),
      blob: finalBlob,
      rawBlob,
      immersiveSettings: layersActive ? { ...immersiveSettings } : undefined,
    };

    await saveStoredTrack(newTrack);
    setTracks((prev) => [newTrack, ...prev]);
    setActiveTrackId(newTrack.id);
    window.setTimeout(() => {
      audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
    }, 150);
  }

  async function handleGenerateSong() {
    if (!prompt.trim()) {
      setGenerationError("Enter a music style prompt before generating.");
      return;
    }

    cancelRef.current = false;
    setGenerationError(null);
    setIsGenerating(true);
    setGenerationElapsed(0);
    const startedAt = performance.now();

    try {
      if (backendMode === "hf-cloud") {
        await generateViaHfCloud(startedAt);
      } else {
        await generateViaColabUrl(startedAt);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Song generation failed.";
      setGenerationError(msg);
    } finally {
      setIsGenerating(false);
      setGenerationStage("");
    }
  }

  function handlePlayTrack(track: StoredTrack) {
    const audio = audioRef.current;
    if (!audio) return;

    if (activeTrackId === track.id) {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        audio.play().then(() => setIsPlaying(true)).catch(() => {});
      }
      return;
    }

    setActiveTrackId(track.id);
    window.setTimeout(() => {
      audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
    }, 100);
  }

  function handleToggleMainPlay() {
    const audio = audioRef.current;
    if (!audio || !activeTrack) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }

  function handleSeek(nextTime: number) {
    if (!audioRef.current) return;
    audioRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  function handleToggleMute() {
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
  }

  function handleExportFormatChange(next: ExportAudioFormat) {
    setExportFormat(next);
    try {
      localStorage.setItem(EXPORT_FORMAT_KEY, next);
    } catch {
      // ignore
    }
  }

  async function handleChooseDownloadFolder() {
    setExportNotice(null);
    const picker = (window as unknown as FsWindowPickers).showDirectoryPicker;
    if (!picker) {
      setExportNotice(
        "This browser does not allow choosing a direct save folder. You can enable 'Ask where to save each file' in your browser Downloads settings."
      );
      return;
    }

    try {
      const handle = await picker({ mode: "readwrite" });
      await saveDownloadFolderHandle(handle);
      setDownloadFolderHandle(handle);
      setExportNotice(`Downloads will save directly into "${handle.name}/".`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (err instanceof DOMException && err.name === "SecurityError") {
        setExportNotice(
          "Your browser blocks folder pickers inside an embedded preview frame. Open this app in its own browser tab to pick a permanent save folder, or use your browser's default Downloads location."
        );
        return;
      }
      setExportNotice("Could not access the chosen folder. Downloads will use browser defaults.");
    }
  }

  async function handleClearDownloadFolder() {
    await clearDownloadFolderHandle();
    setDownloadFolderHandle(null);
    setExportNotice("Save folder cleared — downloads will use your browser's default folder.");
  }

  async function handleResetQuotaStatus() {
    try {
      const res = await fetch("/api/hf/quota/reset", { method: "POST" });
      const data = await res.json();
      if (data?.hfQuota) {
        setHfQuota(data.hfQuota as HfQuotaStatus);
      }
    } catch {
      // ignore
    }
  }

  async function handleDownloadTrack(track: StoredTrack, useSaveAs = false) {
    if (isExportingId) return;
    setIsExportingId(track.id);
    setExportNotice(null);

    const safeName =
      track.title.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-|-$/g, "") || "track";
    const fileName = `${safeName}.${exportFormat}`;

    try {
      let outBlob = track.blob;
      if (exportFormat !== track.audioFormat) {
        setExportNotice(`Converting "${track.title}" to ${exportFormat.toUpperCase()}...`);
        const convRes = await fetch(`/api/convert-audio?format=${encodeURIComponent(exportFormat)}`, {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: track.blob,
        });
        if (!convRes.ok) {
          const errData = await convRes.json().catch(() => ({}));
          throw new Error(errData?.error || `Failed to convert track to ${exportFormat.toUpperCase()}.`);
        }
        outBlob = await convRes.blob();
      }

      if (useSaveAs) {
        const savePicker = (window as unknown as FsWindowPickers).showSaveFilePicker;
        if (savePicker) {
          try {
            const spec = EXPORT_MIME_MAP[exportFormat];
            const fileHandle = await savePicker({
              suggestedName: fileName,
              types: [{ description: spec.desc, accept: { [spec.mime]: [spec.ext] } }],
            });
            const writable = await fileHandle.createWritable();
            await writable.write(outBlob);
            await writable.close();
            setExportNotice(`Saved "${fileHandle.name}" to your chosen location.`);
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              setExportNotice(null);
              return;
            }
            // Fall through to standard browser download if iframe blocks Save As picker
          }
        }
      }

      if (downloadFolderHandle) {
        try {
          let perm = downloadFolderHandle.queryPermission
            ? await downloadFolderHandle.queryPermission({ mode: "readwrite" })
            : "granted";
          if (perm !== "granted" && downloadFolderHandle.requestPermission) {
            perm = await downloadFolderHandle.requestPermission({ mode: "readwrite" });
          }
          if (perm === "granted") {
            const fileHandle = await downloadFolderHandle.getFileHandle(fileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(outBlob);
            await writable.close();
            setExportNotice(`Saved "${fileName}" to "${downloadFolderHandle.name}/".`);
            return;
          }
        } catch {
          // Fallback cleanly to standard download below
        }
      }

      const url = URL.createObjectURL(outBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportNotice(`Downloaded "${fileName}".`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Download failed.";
      setExportNotice(msg);
    } finally {
      setIsExportingId(null);
    }
  }

  async function handleDeleteTrack(id: string) {
    await deleteStoredTrack(id);
    setTracks((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (activeTrackId === id) {
        setActiveTrackId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  }

  function handleLoadIntoEditor(track: StoredTrack) {
    setTitle(track.title);
    setInstrumental(track.instrumental);
    setAutoSyncPrompt(false);
    setPrompt(track.prompt);
    setLyrics(track.lyrics);
    setDurationSec(track.durationSec);
    setBpm(track.bpm ? String(track.bpm) : "");
    setKeyScale(track.keyScale);
    setAudioFormat(track.audioFormat);
    if (track.immersiveSettings) {
      setImmersiveSettings({ ...track.immersiveSettings });
    }
    setActiveTab("studio");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleAdaptTrackStyle(track: StoredTrack) {
    setTitle(`${track.title} (Remix)`);
    setInstrumental(track.instrumental);
    setLyrics(track.lyrics);
    setDurationSec(track.durationSec);
    setAutoSyncPrompt(true);
    setPrompt(buildCraftedPrompt({ ...design, instrumental: track.instrumental }));
    setActiveTab("studio");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleApplyImmersiveToTrack(trackOverride?: StoredTrack) {
    const targetTrack = trackOverride ?? activeTrack;
    if (!targetTrack || isMixingExisting) return;

    setGenerationError(null);
    setIsMixingExisting(true);
    try {
      const sourceBlob = targetTrack.rawBlob ?? targetTrack.blob;
      const layersActive = hasAnyImmersiveLayer(immersiveSettings);
      const nextBlob = layersActive
        ? await renderImmersive9dMix(sourceBlob, immersiveSettings, setGenerationStage)
        : sourceBlob;

      const restoredFormat: "wav" | "mp3" | "flac" = sourceBlob.type.includes("mpeg") || sourceBlob.type.includes("mp3")
        ? "mp3"
        : sourceBlob.type.includes("flac")
        ? "flac"
        : "wav";

      const updatedTrack: StoredTrack = {
        ...targetTrack,
        blob: nextBlob,
        rawBlob: sourceBlob,
        audioFormat: layersActive ? "wav" : restoredFormat,
        immersiveSettings: layersActive ? { ...immersiveSettings } : undefined,
      };

      await saveStoredTrack(updatedTrack);
      setTracks((prev) => prev.map((t) => (t.id === updatedTrack.id ? updatedTrack : t)));
      setActiveTrackId(updatedTrack.id);
      window.setTimeout(() => {
        audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
      }, 150);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not apply 9D & frequency mix.";
      setGenerationError(msg);
    } finally {
      setIsMixingExisting(false);
      setGenerationStage("");
    }
  }

  const showSetupBanner =
    (backendMode === "hf-cloud" && !hasHfToken) ||
    (backendMode === "colab-url" && !gpuStatus?.connected);

  const selectedGenreLabel =
    PRIMARY_GENRES.find((g) => g.id === design.genreId)?.label ?? "Indie Folk";
  const selectedMoodLabel =
    MOOD_OPTIONS.find((m) => m.id === design.moodId)?.label ?? "Warm & Nostalgic";
  const selectedSingerLabel =
    SINGER_VOICES.find((s) => s.id === design.singerVoiceId)?.label ?? "Warm Male Lead";
  const selectedDeliveryLabel =
    VOCAL_DELIVERIES.find((d) => d.id === design.vocalDeliveryId)?.label ?? "Natural & Human";

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 pb-28">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        backendMode={backendMode}
        hasHfToken={hasHfToken}
        gpuStatus={gpuStatus}
        trackCount={tracks.length}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {activeTab === "gpu-setup" ? (
          <GpuSetupPanel
            backendMode={backendMode}
            onBackendModeChange={handleBackendModeChange}
            hasHfToken={hasHfToken}
            serverUrl={serverUrl}
            onServerUrlChange={setServerUrl}
            gpuStatus={gpuStatus}
            onConnect={checkGpuConnection}
            isChecking={isCheckingGpu}
            connectionError={gpuError}
            onGoToStudio={() => setActiveTab("studio")}
          />
        ) : (
          <>
            {showSetupBanner && (
              <div className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Zap className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                  <div>
                    <p className="text-sm font-semibold text-amber-200">
                      {backendMode === "hf-cloud"
                        ? "One-Time Free HF_TOKEN Recommended for Always-On Cloud Music"
                        : "Connect a Colab or Kaggle GPU to Generate Audio"}
                    </p>
                    <p className="mt-0.5 text-xs text-amber-100/80">
                      {backendMode === "hf-cloud"
                        ? "Add a free Hugging Face read token (HF_TOKEN) in Settings → Secrets once so the studio stays ready 24/7."
                        : "Colab mode needs an active notebook link, or switch to Always-On Cloud in setup."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("gpu-setup")}
                  className="shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
                >
                  Open Cloud GPU Setup
                </button>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Main Composer Workbench */}
              <section className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#131B2E] p-5 sm:p-6 space-y-5">
                <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <SlidersHorizontal className="h-4 w-4 text-amber-400" />
                    <h2 className="text-base font-semibold text-slate-100">Song Composer</h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_STARTERS.map((starter) => (
                      <button
                        key={starter.label}
                        type="button"
                        onClick={() => handleLoadStarter(starter)}
                        className="rounded-md border border-slate-700 bg-[#0B0F19] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
                      >
                        {starter.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Title + Vocal/Instrumental Mode */}
                <div className="grid gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Track Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Give your song a name"
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Song Mode
                    </label>
                    <div className="grid grid-cols-2 rounded-lg border border-slate-700 bg-[#0B0F19] p-1">
                      <button
                        type="button"
                        onClick={() => handleModeToggle(false)}
                        className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                          !instrumental
                            ? "bg-amber-500 text-slate-950 font-semibold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <Mic className="h-3.5 w-3.5" />
                        <span>Full Vocals</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModeToggle(true)}
                        className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                          instrumental
                            ? "bg-amber-500 text-slate-950 font-semibold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <Music2 className="h-3.5 w-3.5" />
                        <span>Instrumental</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Genre, Style Blend, Human Singer & Realism Builder */}
                <SoundDesigner
                  design={design}
                  instrumental={instrumental}
                  autoSyncPrompt={autoSyncPrompt}
                  onToggleAutoSync={(next) => {
                    setAutoSyncPrompt(next);
                    if (next) {
                      setPrompt(buildCraftedPrompt({ ...design, instrumental }));
                    }
                  }}
                  onUpdateDesign={handleUpdateDesign}
                  onApplyToPromptNow={handleApplyToPromptNow}
                  onRandomizeSpark={handleRandomizeSpark}
                />

                {/* Mixable 9D Spatial, Binaural Beats, Solfeggio Hz & Subliminal/Guided Wording */}
                <ImmersiveAudioPanel
                  settings={immersiveSettings}
                  onChange={setImmersiveSettings}
                  activeTrack={activeTrack}
                  isMixingExisting={isMixingExisting}
                  onApplyToActiveTrack={() => void handleApplyImmersiveToTrack(activeTrack ?? undefined)}
                />

                {/* Music Style & Production Prompt */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      Production Prompt (Fine-Tune Any Detail)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {autoSyncPrompt ? "Synced with builder" : "Custom edited"}
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={prompt}
                    onChange={(e) => {
                      setAutoSyncPrompt(false);
                      setPrompt(e.target.value);
                    }}
                    placeholder="e.g., upbeat acoustic pop, warm strumming guitar, live drums, soulful female vocals..."
                    className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {/* Structured Lyrics Editor */}
                {!instrumental && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-300">
                        Song Lyrics &amp; Dynamic Sections
                      </label>
                      <div className="flex flex-wrap gap-1">
                        {LYRIC_TAGS.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => insertLyricTag(tag)}
                            className="rounded border border-slate-700 bg-[#0B0F19] px-2 py-0.5 font-mono text-[11px] text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-300"
                          >
                            +{tag}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={8}
                      value={lyrics}
                      onChange={(e) => setLyrics(e.target.value)}
                      placeholder="[Verse 1]&#10;Write your lyrics here..."
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none sm:text-sm"
                    />
                  </div>
                )}

                {/* Musical & Realism Controls */}
                <div className="grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-300">Song Length</span>
                      <span className="font-mono tabular-nums text-amber-400">
                        {effectiveDurationSec}s
                      </span>
                    </div>

                    <div className="flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B0F19] p-0.5 text-[10px] mb-1.5">
                      <button
                        type="button"
                        onClick={() => setDurationMode("auto-lyrics")}
                        className={`flex-1 rounded py-0.5 font-medium transition-colors ${
                          durationMode === "auto-lyrics"
                            ? "bg-amber-500 text-slate-950 font-semibold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Fit Script
                      </button>
                      <button
                        type="button"
                        onClick={() => setDurationMode("manual")}
                        className={`flex-1 rounded py-0.5 font-medium transition-colors ${
                          durationMode === "manual"
                            ? "bg-amber-500 text-slate-950 font-semibold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Manual
                      </button>
                    </div>

                    {durationMode === "auto-lyrics" && canAutoFitScript ? (
                      <p className="text-[11px] leading-tight text-slate-400">
                        Auto-sized from {scriptEstimate.sourceLabel}
                      </p>
                    ) : (
                      <input
                        type="range"
                        min={15}
                        max={210}
                        step={5}
                        value={durationSec}
                        onChange={(e) => setDurationSec(Number(e.target.value))}
                        className="studio-slider w-full"
                      />
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span
                        className="font-medium text-slate-300"
                        title="Lower (4.5-6.5) sounds more organic and human; higher (8-11) follows style tags more strictly."
                      >
                        Realism / Guidance
                      </span>
                      <span className="font-mono tabular-nums text-amber-400">
                        {guidanceScale.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3.5}
                      max={11}
                      step={0.5}
                      value={guidanceScale}
                      onChange={(e) => setGuidanceScale(Number(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      BPM (Optional)
                    </label>
                    <input
                      type="number"
                      min={45}
                      max={220}
                      value={bpm}
                      onChange={(e) => setBpm(e.target.value)}
                      placeholder="Auto"
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-1.5 font-mono text-xs tabular-nums text-slate-100 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Key / Scale
                    </label>
                    <input
                      type="text"
                      value={keyScale}
                      onChange={(e) => setKeyScale(e.target.value)}
                      placeholder="e.g., C major"
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Vocal Language
                    </label>
                    <select
                      value={vocalLanguage}
                      onChange={(e) => setVocalLanguage(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                    >
                      <option value="en">English</option>
                      <option value="es">Spanish</option>
                      <option value="fr">French</option>
                      <option value="de">German</option>
                      <option value="ja">Japanese</option>
                      <option value="ko">Korean</option>
                      <option value="zh">Chinese</option>
                    </select>
                  </div>
                </div>

                {/* Quality / Output Controls + Generate CTA */}
                <div className="flex flex-col gap-4 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                    <label className="flex items-center gap-2">
                      <span>Detail Steps</span>
                      <select
                        value={steps}
                        onChange={(e) => setSteps(Number(e.target.value))}
                        className="rounded-md border border-slate-700 bg-[#0B0F19] px-2 py-1 font-mono text-xs text-slate-100"
                      >
                        <option value={8}>8 (Fast Draft)</option>
                        <option value={12}>12 (Natural &amp; Balanced)</option>
                        <option value={16}>16 (Rich Detail)</option>
                        <option value={24}>24 (Studio Polish)</option>
                      </select>
                    </label>

                    <label className="flex items-center gap-2">
                      <span>Format</span>
                      {backendMode === "hf-cloud" ? (
                        <span className="rounded-md border border-slate-700 bg-[#0B0F19] px-2.5 py-1 font-mono text-xs uppercase text-slate-200">
                          WAV
                        </span>
                      ) : (
                        <select
                          value={audioFormat}
                          onChange={(e) =>
                            setAudioFormat(e.target.value as "wav" | "mp3" | "flac")
                          }
                          className="rounded-md border border-slate-700 bg-[#0B0F19] px-2 py-1 font-mono text-xs uppercase text-slate-100"
                        >
                          <option value="wav">WAV</option>
                          <option value="mp3">MP3</option>
                        </select>
                      )}
                    </label>

                    <label className="flex items-center gap-2">
                      <span>Seed</span>
                      <input
                        type="number"
                        value={seed}
                        onChange={(e) => setSeed(e.target.value)}
                        title="-1 uses a random seed each time"
                        className="w-20 rounded-md border border-slate-700 bg-[#0B0F19] px-2 py-1 font-mono text-xs tabular-nums text-slate-100"
                      />
                    </label>

                    {backendMode === "colab-url" && (
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={useThinking}
                          onChange={(e) => setUseThinking(e.target.checked)}
                          className="rounded border-slate-600 bg-[#0B0F19] text-amber-500 focus:ring-amber-500"
                        />
                        <span>5Hz LM Planning</span>
                      </label>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {isGenerating ? (
                      <button
                        type="button"
                        onClick={() => {
                          cancelRef.current = true;
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-semibold text-rose-200 hover:bg-rose-500/25"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Cancel ({generationElapsed.toFixed(1)}s)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleGenerateSong}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>Generate Song</span>
                      </button>
                    )}
                  </div>
                </div>

                {(isGenerating || isMixingExisting) && generationStage && (
                  <div className="flex items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-400" />
                    <span className="flex-1">{generationStage}</span>
                    {isGenerating && (
                      <span className="font-mono tabular-nums text-amber-300">
                        {generationElapsed.toFixed(1)}s
                      </span>
                    )}
                  </div>
                )}

                {generationError && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{generationError}</span>
                  </div>
                )}
              </section>

              {/* Right Sidebar: AI Songwriter + Active Cloud Engine Switcher */}
              <aside className="lg:col-span-4 space-y-6">
                <SongwriterPanel
                  instrumental={instrumental}
                  durationSec={effectiveDurationSec}
                  hasSongwriter={hasSongwriter}
                  selectedGenreLabel={selectedGenreLabel}
                  selectedMoodLabel={selectedMoodLabel}
                  selectedSingerLabel={selectedSingerLabel}
                  selectedDeliveryLabel={selectedDeliveryLabel}
                  onApplyDraft={handleApplyDraft}
                />

                <div className="rounded-xl border border-slate-800 bg-[#131B2E] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">Cloud Music Engine</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("gpu-setup")}
                      className="text-xs font-medium text-amber-400 hover:text-amber-300"
                    >
                      Switch / Setup
                    </button>
                  </div>

                  <div className="grid grid-cols-2 rounded-lg border border-slate-800 bg-[#0B0F19] p-1">
                    <button
                      type="button"
                      onClick={() => handleBackendModeChange("hf-cloud")}
                      className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                        backendMode === "hf-cloud"
                          ? "bg-slate-800 text-amber-300"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Zap className="h-3 w-3" />
                      <span>Always-On</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBackendModeChange("colab-url")}
                      className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                        backendMode === "colab-url"
                          ? "bg-slate-800 text-amber-300"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Cloud className="h-3 w-3" />
                      <span>Colab T4</span>
                    </button>
                  </div>

                  {backendMode === "hf-cloud" ? (
                    hasHfToken ? (
                      hfQuota?.exhausted && hfQuota.resetAt && hfQuota.resetAt > nowMs ? (
                        <div className="space-y-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-amber-200">
                              Daily GPU Allowance Paused
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-amber-300">
                              {formatCountdown(hfQuota.resetAt - nowMs)}
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-100/90">
                            Tokens return{" "}
                            <strong>{formatLocalReturnTime(hfQuota.resetAt)}</strong>
                            {hfQuota.resetEstimated ? " (est. 24h rolling window)" : ""}.
                          </p>
                          {hfQuota.rawMessage && (
                            <p className="text-[11px] text-amber-200/75 leading-snug">
                              {hfQuota.rawMessage}
                            </p>
                          )}
                          <div className="flex items-center justify-between pt-1 border-t border-amber-500/20">
                            <span className="text-[10px] text-amber-200/75">
                              Colab T4 or 9D mixing still free now
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleResetQuotaStatus()}
                              className="text-[11px] font-medium text-amber-300 hover:underline"
                            >
                              Recheck
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs">
                          <div className="flex items-center gap-2 font-semibold text-emerald-200">
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            <span>Always-On Cloud Active</span>
                          </div>
                          <p className="font-mono text-[11px] text-emerald-300/90">
                            ACE-Step 1.5 XL Turbo (ZeroGPU)
                          </p>
                          {hfQuota && (
                            <p className="font-mono text-[10px] text-emerald-200/75">
                              Runs in last 24h: {hfQuota.runsLast24h}
                              {hfQuota.nextRollingSlotAt && hfQuota.nextRollingSlotAt > nowMs
                                ? ` · Next slot frees ${formatLocalReturnTime(hfQuota.nextRollingSlotAt)}`
                                : ""}
                            </p>
                          )}
                        </div>
                      )
                    ) : (
                      <div className="space-y-2 rounded-lg border border-slate-800 bg-[#0B0F19] p-3 text-xs text-slate-300">
                        <p>Add a free HF_TOKEN in Secrets for reliable permanent daily access.</p>
                        <button
                          type="button"
                          onClick={() => setActiveTab("gpu-setup")}
                          className="w-full rounded-md border border-slate-700 bg-slate-800/80 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800"
                        >
                          See 1-Minute Setup
                        </button>
                      </div>
                    )
                  ) : gpuStatus?.connected ? (
                    <div className="space-y-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs">
                      <div className="flex items-center gap-2 font-semibold text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        <span>Colab GPU Connected</span>
                      </div>
                      <p className="font-mono text-[11px] text-emerald-300/90 break-all">
                        {gpuStatus.baseUrl}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-slate-800 bg-[#0B0F19] p-3 text-xs text-slate-300">
                      <p>No Colab session connected.</p>
                      <button
                        type="button"
                        onClick={() => setActiveTab("gpu-setup")}
                        className="w-full rounded-md border border-slate-700 bg-slate-800/80 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800"
                      >
                        Connect Colab Notebook
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            </div>

            <TrackLibrary
              tracks={tracks}
              activeTrackId={activeTrackId}
              isPlaying={isPlaying}
              isMixingExisting={isMixingExisting}
              exportFormat={exportFormat}
              onExportFormatChange={handleExportFormatChange}
              downloadFolderName={downloadFolderHandle?.name ?? null}
              onChooseDownloadFolder={() => void handleChooseDownloadFolder()}
              onClearDownloadFolder={() => void handleClearDownloadFolder()}
              isExportingId={isExportingId}
              exportNotice={exportNotice}
              onPlayTrack={handlePlayTrack}
              onDeleteTrack={handleDeleteTrack}
              onLoadIntoEditor={handleLoadIntoEditor}
              onAdaptTrackStyle={handleAdaptTrackStyle}
              onApplyImmersiveToTrack={(track) => void handleApplyImmersiveToTrack(track)}
              onDownloadTrack={(track, useSaveAs) => void handleDownloadTrack(track, useSaveAs)}
            />
          </>
        )}
      </main>

      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration)}
        onEnded={() => setIsPlaying(false)}
        className="hidden"
      />

      <AudioPlayerBar
        track={activeTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={audioDuration}
        isMuted={isMuted}
        exportFormat={exportFormat}
        isExporting={Boolean(isExportingId)}
        onTogglePlay={handleToggleMainPlay}
        onSeek={handleSeek}
        onToggleMute={handleToggleMute}
        onDownload={(t) => void handleDownloadTrack(t, false)}
      />
    </div>
  );
}

export default App;
