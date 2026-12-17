import { useState } from "react";
import {
  Download,
  Play,
  Pause,
  Trash2,
  CopyCheck,
  Search,
  Music,
  RefreshCw,
  Orbit,
  FolderOpen,
  X,
  FileDown,
} from "lucide-react";
import { hasAnyImmersiveLayer } from "../lib/audio9dMixer";
import type { ExportAudioFormat, ImmersiveAudioSettings, StoredTrack } from "../types";

interface TrackLibraryProps {
  tracks: StoredTrack[];
  activeTrackId: string | null;
  isPlaying: boolean;
  isMixingExisting: boolean;
  exportFormat: ExportAudioFormat;
  onExportFormatChange: (fmt: ExportAudioFormat) => void;
  downloadFolderName: string | null;
  onChooseDownloadFolder: () => void;
  onClearDownloadFolder: () => void;
  isExportingId: string | null;
  exportNotice: string | null;
  onPlayTrack: (track: StoredTrack) => void;
  onDeleteTrack: (id: string) => void;
  onLoadIntoEditor: (track: StoredTrack) => void;
  onAdaptTrackStyle: (track: StoredTrack) => void;
  onApplyImmersiveToTrack: (track: StoredTrack) => void;
  onDownloadTrack: (track: StoredTrack, useSaveAs?: boolean) => void;
}

const EXPORT_FORMAT_OPTIONS: Array<{ value: ExportAudioFormat; label: string }> = [
  { value: "mp3", label: "MP3 (320 kbps)" },
  { value: "wav", label: "WAV (Lossless)" },
  { value: "flac", label: "FLAC (Lossless)" },
  { value: "m4a", label: "M4A (AAC 256k)" },
  { value: "ogg", label: "OGG (Opus 192k)" },
];

function summarizeImmersive(settings?: ImmersiveAudioSettings): string | null {
  if (!settings || !hasAnyImmersiveLayer(settings)) return null;
  const tags: string[] = [];
  if (settings.spatial9dEnabled) tags.push("9D");
  if (settings.binauralEnabled) tags.push(`${settings.binauralBeatHz}Hz Bin`);
  if (settings.frequencyEnabled) tags.push(`${settings.solfeggioHz}Hz`);
  if (settings.spokenEnabled && settings.spokenText.trim()) {
    tags.push(settings.spokenMode === "subliminal" ? "Subliminal" : "Guided");
  }
  return tags.join(" · ");
}

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function TrackLibrary({
  tracks,
  activeTrackId,
  isPlaying,
  isMixingExisting,
  exportFormat,
  onExportFormatChange,
  downloadFolderName,
  onChooseDownloadFolder,
  onClearDownloadFolder,
  isExportingId,
  exportNotice,
  onPlayTrack,
  onDeleteTrack,
  onLoadIntoEditor,
  onAdaptTrackStyle,
  onApplyImmersiveToTrack,
  onDownloadTrack,
}: TrackLibraryProps) {
  const [query, setQuery] = useState("");

  const filtered = tracks.filter((t) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.prompt.toLowerCase().includes(q) ||
      t.lyrics.toLowerCase().includes(q)
    );
  });

  const canSaveAs = typeof window !== "undefined" && "showSaveFilePicker" in window;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#131B2E]">
      <div className="flex flex-col gap-3 border-b border-slate-800 px-5 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Session Track Library</h2>
            <p className="text-xs text-slate-400">
              Saved locally in your browser. Mix 9D / Frequencies / Subliminals onto any track
              anytime, choose your export format, or pick a custom download folder.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Download Format Picker */}
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F19] px-2.5 py-1 text-xs text-slate-300">
              <span className="text-[11px] text-slate-400">Export:</span>
              <select
                value={exportFormat}
                onChange={(e) => onExportFormatChange(e.target.value as ExportAudioFormat)}
                aria-label="Export download format"
                className="bg-transparent font-mono text-xs font-medium text-amber-300 focus:outline-none"
              >
                {EXPORT_FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0B0F19] text-slate-100">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Download Folder Location Picker */}
            {downloadFolderName ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-200">
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <button
                  type="button"
                  onClick={onChooseDownloadFolder}
                  title="Change download folder"
                  className="max-w-[140px] truncate font-medium hover:underline"
                >
                  {downloadFolderName}
                </button>
                <button
                  type="button"
                  onClick={onClearDownloadFolder}
                  aria-label="Clear custom folder"
                  title="Reset to default browser Downloads"
                  className="text-emerald-300/80 hover:text-emerald-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onChooseDownloadFolder}
                title="Choose a local folder where downloads are saved"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F19] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
              >
                <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
                <span>Set Save Folder</span>
              </button>
            )}

            <div className="relative w-full sm:w-48">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tracks..."
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {exportNotice && (
          <p className="rounded-lg border border-slate-800 bg-[#0B0F19] px-3 py-2 text-xs text-slate-300">
            {exportNotice}
          </p>
        )}
      </div>

      {tracks.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-[#0B0F19] text-slate-500">
            <Music className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-200">No tracks generated yet</p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Pick your genre, singer voice, 9D / frequency layers, and lyrics above, then click
            Generate Song.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-6 py-8 text-center text-xs text-slate-400">
          No tracks match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80">
          {filtered.map((track) => {
            const isCurrent = track.id === activeTrackId;
            const isExportingThis = isExportingId === track.id;
            const immersiveSummary = summarizeImmersive(track.immersiveSettings);
            return (
              <div
                key={track.id}
                className={`flex flex-col gap-3 px-5 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  isCurrent ? "bg-amber-500/5" : "hover:bg-slate-800/30"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track)}
                    aria-label={
                      isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
                    }
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      isCurrent
                        ? "border-amber-500 bg-amber-500 text-slate-950"
                        : "border-slate-700 bg-[#0B0F19] text-slate-200 hover:border-amber-500/60"
                    }`}
                  >
                    {isCurrent && isPlaying ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-0.5" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-slate-100">{track.title}</p>
                      <span className="shrink-0 font-mono text-[11px] uppercase text-slate-400">
                        {track.instrumental ? "Instrumental" : "Vocals"}
                      </span>
                      {immersiveSummary && (
                        <span className="shrink-0 font-mono text-[11px] text-emerald-400">
                          {immersiveSummary}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-400">{track.prompt}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-slate-400">
                    <span>{formatDuration(track.durationSec)}</span>
                    <span className="uppercase">{track.audioFormat}</span>
                    <span className="hidden md:inline">{track.generationSeconds.toFixed(1)}s GPU</span>
                    <span className="hidden sm:inline">{formatDate(track.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isMixingExisting}
                      onClick={() => onApplyImmersiveToTrack(track)}
                      title="Apply your current 9D, Frequency & Subliminal panel toggles directly onto this track"
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                    >
                      <Orbit className="h-3 w-3" />
                      <span className="hidden lg:inline">Apply 9D</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdaptTrackStyle(track)}
                      title="Keep lyrics and adapt genre/singer style"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B0F19] px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-200"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span className="hidden lg:inline">Adapt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadIntoEditor(track)}
                      title="Load exact prompt & lyrics into editor"
                      className="rounded-md border border-slate-700 bg-[#0B0F19] p-1.5 text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100"
                    >
                      <CopyCheck className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(isExportingId)}
                      onClick={() => onDownloadTrack(track, false)}
                      title={`Download as ${exportFormat.toUpperCase()}${
                        downloadFolderName ? ` to ${downloadFolderName}` : ""
                      }`}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-500/20 disabled:opacity-50"
                    >
                      <Download className="h-3 w-3" />
                      <span className="uppercase">{isExportingThis ? "..." : exportFormat}</span>
                    </button>
                    {canSaveAs && (
                      <button
                        type="button"
                        disabled={Boolean(isExportingId)}
                        onClick={() => onDownloadTrack(track, true)}
                        title={`Save As ${exportFormat.toUpperCase()}... (choose exact file location)`}
                        className="rounded-md border border-slate-700 bg-[#0B0F19] p-1.5 text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-50"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTrack(track.id)}
                      title="Remove from session library"
                      className="rounded-md border border-slate-700 bg-[#0B0F19] p-1.5 text-slate-400 transition-colors hover:border-rose-500/60 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
