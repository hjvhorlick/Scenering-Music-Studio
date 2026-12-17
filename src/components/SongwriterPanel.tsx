import { useState } from "react";
import { Sparkles, Loader2, AlertCircle } from "lucide-react";
import type { SongAssistantResult } from "../types";

interface SongwriterPanelProps {
  instrumental: boolean;
  durationSec: number;
  hasSongwriter: boolean;
  selectedGenreLabel: string;
  selectedMoodLabel: string;
  selectedSingerLabel: string;
  selectedDeliveryLabel: string;
  onApplyDraft: (draft: SongAssistantResult) => void;
}

const GENRE_SUGGESTIONS = [
  "Indie Folk",
  "R&B / Soul",
  "Country",
  "Classic Rock",
  "Synthwave",
  "Jazz / Blues",
];

export function SongwriterPanel({
  instrumental,
  durationSec,
  hasSongwriter,
  selectedGenreLabel,
  selectedMoodLabel,
  selectedSingerLabel,
  selectedDeliveryLabel,
  onApplyDraft,
}: SongwriterPanelProps) {
  const [idea, setIdea] = useState("");
  const [genre, setGenre] = useState("");
  const [mood, setMood] = useState("");
  const [isDrafting, setIsDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDraft(e: React.FormEvent) {
    e.preventDefault();
    const effectiveGenre = genre.trim() || selectedGenreLabel;
    const effectiveMood = mood.trim() || selectedMoodLabel;

    if (!idea.trim() && !effectiveGenre) {
      setError("Describe your song idea or enter a genre first.");
      return;
    }

    setError(null);
    setIsDrafting(true);
    try {
      const response = await fetch("/api/song-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: idea.trim(),
          genre: effectiveGenre,
          mood: effectiveMood,
          singerVoice: selectedSingerLabel,
          vocalDelivery: selectedDeliveryLabel,
          instrumental,
          durationSec,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || "Could not draft lyrics right now.");
        return;
      }
      onApplyDraft(data as SongAssistantResult);
    } catch {
      setError("Network error contacting the songwriting assistant.");
    } finally {
      setIsDrafting(false);
    }
  }

  return (
    <form
      onSubmit={handleDraft}
      className="rounded-xl border border-slate-800 bg-[#131B2E] p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-100">Free AI Songwriter</h2>
        </div>
        <span
          className={`text-[11px] font-medium ${
            hasSongwriter ? "text-emerald-400" : "text-slate-400"
          }`}
        >
          {hasSongwriter ? "Free AI Active" : "Manual Mode"}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-slate-400">
        Describe your story or feeling. AI drafts natural human lyrics and tags matching your
        selected singer and genre.
      </p>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Song Idea or Theme
          </label>
          <textarea
            rows={3}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="e.g., Driving along the coast at sunset after leaving a small town behind..."
            className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Genre Override
            </label>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder={selectedGenreLabel || "Indie Folk..."}
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Mood Override</label>
            <input
              type="text"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              placeholder={selectedMoodLabel || "Warm, soulful..."}
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {GENRE_SUGGESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setGenre(item)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                genre === item
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                  : "border-slate-800 bg-[#0B0F19] text-slate-400 hover:text-slate-200"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isDrafting}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-60 sm:text-sm"
      >
        {isDrafting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Drafting Song...</span>
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" />
            <span>{instrumental ? "Draft Style & Tempo" : "Draft Lyrics & Style"}</span>
          </>
        )}
      </button>
    </form>
  );
}
