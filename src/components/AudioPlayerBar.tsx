import { Play, Pause, Download, Volume2, VolumeX, Loader2 } from "lucide-react";
import type { ExportAudioFormat, StoredTrack } from "../types";

interface AudioPlayerBarProps {
  track: StoredTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isMuted: boolean;
  exportFormat: ExportAudioFormat;
  isExporting?: boolean;
  onTogglePlay: () => void;
  onSeek: (nextTime: number) => void;
  onToggleMute: () => void;
  onDownload: (track: StoredTrack) => void;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function AudioPlayerBar({
  track,
  isPlaying,
  currentTime,
  duration,
  isMuted,
  exportFormat,
  isExporting,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onDownload,
}: AudioPlayerBarProps) {
  if (!track) return null;

  const safeDuration = duration > 0 ? duration : track.durationSec;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-[#0E1424]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-5 sm:px-6">
        <div className="flex items-center gap-3 min-w-0 sm:w-64">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause audio" : "Play audio"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950 transition-colors hover:bg-amber-400"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-100">{track.title}</p>
            <p className="truncate text-xs text-slate-400">{track.prompt}</p>
          </div>
        </div>

        <div className="flex flex-1 items-center gap-3">
          <span className="w-11 text-right font-mono text-xs tabular-nums text-slate-400">
            {formatClock(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, safeDuration)}
            step={0.25}
            value={Math.min(currentTime, safeDuration)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek audio position"
            className="studio-slider flex-1"
          />
          <span className="w-11 font-mono text-xs tabular-nums text-slate-400">
            {formatClock(safeDuration)}
          </span>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
            className="rounded-lg border border-slate-700 bg-[#0B0F19] p-2 text-slate-300 transition-colors hover:text-slate-100"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => onDownload(track)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>Download {exportFormat.toUpperCase()}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
