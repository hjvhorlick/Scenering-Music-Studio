export type DurationMode = "auto-lyrics" | "manual";

export interface ScriptDurationEstimate {
  seconds: number;
  wordCount: number;
  sectionCount: number;
  sourceLabel: string;
}

/**
 * Estimates a realistic musical duration in seconds directly from the song lyrics
 * (or spoken 9D breathwork wording when in instrumental + spoken mode).
 */
export function estimateDurationFromScript(opts: {
  instrumental: boolean;
  lyrics: string;
  spokenEnabled: boolean;
  spokenText: string;
  spokenRate: number;
  bpm: number | null;
  fallbackSeconds?: number;
}): ScriptDurationEstimate {
  const { instrumental, lyrics, spokenEnabled, spokenText, spokenRate, bpm } = opts;

  if (instrumental) {
    if (spokenEnabled && spokenText.trim()) {
      const cleanSpoken = spokenText.replace(/\s+/g, " ").trim();
      const words = cleanSpoken ? cleanSpoken.split(" ").filter(Boolean).length : 0;
      const pauseMarks = (spokenText.match(/\.\.\.|[.\n!?]/g) || []).length;
      // Base conversational Edge-TTS speed is ~2.45 words/sec adjusted by spokenRate (-35%..+25%)
      const rateFactor = Math.max(0.65, 1 + spokenRate / 100);
      const wordsPerSec = 2.45 * rateFactor;
      const spokenDur = words / wordsPerSec + pauseMarks * 0.75;
      // Add calm 6s ambient intro + 6s fade out
      const total = Math.round(Math.min(210, Math.max(25, spokenDur + 12)));
      return {
        seconds: total,
        wordCount: words,
        sectionCount: 1,
        sourceLabel: `${words} spoken words + ambient tail`,
      };
    }

    return {
      seconds: opts.fallbackSeconds ?? 45,
      wordCount: 0,
      sectionCount: 0,
      sourceLabel: "Instrumental track",
    };
  }

  const lines = lyrics.split(/\r?\n/).map((l) => l.trim());
  const sectionTags: string[] = [];
  const sungLines: string[] = [];

  for (const line of lines) {
    if (!line) continue;
    const tagMatches = line.match(/\[[^\]]+\]/g);
    if (tagMatches) {
      sectionTags.push(...tagMatches.map((t) => t.toLowerCase()));
    }
    const stripped = line.replace(/\[[^\]]+\]/g, "").trim();
    if (stripped) {
      sungLines.push(stripped);
    }
  }

  const words = sungLines
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;

  if (words === 0) {
    return {
      seconds: 45,
      wordCount: 0,
      sectionCount: sectionTags.length,
      sourceLabel: "Default (add lyrics to auto-fit)",
    };
  }

  const tempo = bpm && Number.isFinite(bpm) ? Math.min(180, Math.max(55, bpm)) : 100;
  // Singing words per second gently scales with tempo (typically ~1.85 - 2.45 wps)
  const singingWps = 1.9 + ((tempo - 95) / 100) * 0.45;
  const clampedWps = Math.min(2.55, Math.max(1.65, singingWps));

  const instrumentalBreaks = sectionTags.filter(
    (tag) =>
      tag.includes("solo") ||
      tag.includes("break") ||
      tag.includes("interlude") ||
      tag.includes("intro")
  ).length;

  // Singing duration + natural breathing gaps between lines/sections + intro/outro tail
  const estimated =
    words / clampedWps +
    sungLines.length * 0.45 +
    Math.max(1, sectionTags.length) * 1.6 +
    instrumentalBreaks * 7 +
    6;

  const clampedSeconds = Math.round(Math.min(210, Math.max(20, estimated)));
  return {
    seconds: clampedSeconds,
    wordCount: words,
    sectionCount: sectionTags.length,
    sourceLabel: `${words} words across ${Math.max(1, sectionTags.length)} section${
      sectionTags.length === 1 ? "" : "s"
    }`,
  };
}
