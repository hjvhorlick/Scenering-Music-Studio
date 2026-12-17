import express from "express";
import type { Request, Response } from "express";
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import dns from "node:dns/promises";
import { promisify } from "node:util";
import { GoogleGenAI } from "@google/genai";

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";
const WORKSPACE_ROOT = process.cwd();
const COLAB_NOTEBOOK_PATH = path.resolve(WORKSPACE_ROOT, "colab", "ace-step-server.ipynb");
const HF_SPACE_BASE = "https://victor-ace-step-jam.hf.space";
const QUOTA_STATE_FILE = path.join(os.tmpdir(), "scenering-hf-quota.json");
const DAY_MS = 24 * 60 * 60 * 1000;

function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) {
      return true;
    }
    if (normalized.startsWith("::ffff:")) {
      return isPrivateOrBlockedIp(normalized.slice(7));
    }
    return false;
  }

  return true;
}

async function validateGpuServerUrl(rawUrl: unknown): Promise<string> {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Error("Please paste your Colab or Kaggle HTTPS server URL.");
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid URL format. Paste the full https://... link from your Colab notebook.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Server URL must start with https:// (such as your trycloudflare.com or gradio.live link).");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Server URL must not contain embedded credentials.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Local or internal hostnames are not allowed. Use the public Colab tunnel URL.");
  }

  if (net.isIP(hostname) && isPrivateOrBlockedIp(hostname)) {
    throw new Error("Private IP addresses are not allowed.");
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length || records.some((entry) => isPrivateOrBlockedIp(entry.address))) {
      throw new Error("This hostname resolves to a private or blocked address.");
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("private or blocked")) {
      throw err;
    }
    throw new Error(`Could not resolve GPU server host "${hostname}". Check that your Colab tunnel is still running.`);
  }

  return `${parsed.protocol}//${parsed.host}`;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

interface SongAssistantPayload {
  title: string;
  stylePrompt: string;
  bpm: number;
  keyScale: string;
  lyrics: string;
}

function extractInteractionText(response: unknown): string {
  const r = response as {
    outputs?: Array<{ type?: string; text?: string }>;
    text?: string;
  };
  if (Array.isArray(r?.outputs)) {
    const textPart = r.outputs.find((item) => item?.type === "text" && typeof item.text === "string");
    if (textPart?.text) return textPart.text;
  }
  if (typeof r?.text === "string") return r.text;
  return "";
}

// -----------------------------------------------------------------------------
// Always-On Cloud Engine (Hugging Face Spaces ACE-Step 1.5)
// -----------------------------------------------------------------------------

interface HfConfigCache {
  fetchedAt: number;
  fnIndex: number;
}

interface HfJobRecord {
  id: string;
  status: "queued" | "running" | "succeeded" | "failed";
  stage: string;
  error?: string;
  audioBuffer?: Buffer;
  contentType?: string;
  audioFormat?: "wav" | "mp3" | "flac";
  createdAt: number;
}

interface PersistedQuotaState {
  exhausted: boolean;
  resetAt: number | null;
  resetEstimated: boolean;
  rawMessage: string | null;
  runTimestamps: number[];
}

function loadQuotaState(): PersistedQuotaState {
  try {
    if (fs.existsSync(QUOTA_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(QUOTA_STATE_FILE, "utf8")) as Partial<PersistedQuotaState>;
      const now = Date.now();
      const runs = Array.isArray(parsed.runTimestamps)
        ? parsed.runTimestamps.filter((ts) => typeof ts === "number" && now - ts < DAY_MS)
        : [];
      const resetAt = typeof parsed.resetAt === "number" && parsed.resetAt > now ? parsed.resetAt : null;
      return {
        exhausted: Boolean(parsed.exhausted && resetAt && resetAt > now),
        resetAt,
        resetEstimated: Boolean(parsed.resetEstimated),
        rawMessage: typeof parsed.rawMessage === "string" ? parsed.rawMessage : null,
        runTimestamps: runs,
      };
    }
  } catch {
    // ignore corrupt temp cache
  }
  return {
    exhausted: false,
    resetAt: null,
    resetEstimated: false,
    rawMessage: null,
    runTimestamps: [],
  };
}

let hfQuotaState: PersistedQuotaState = loadQuotaState();

function persistQuotaState() {
  try {
    fs.writeFileSync(QUOTA_STATE_FILE, JSON.stringify(hfQuotaState), "utf8");
  } catch {
    // ignore temp write issues
  }
}

function getPublicQuotaStatus() {
  const now = Date.now();
  hfQuotaState.runTimestamps = hfQuotaState.runTimestamps.filter((ts) => now - ts < DAY_MS);
  if (hfQuotaState.exhausted && hfQuotaState.resetAt && now >= hfQuotaState.resetAt) {
    hfQuotaState.exhausted = false;
    hfQuotaState.resetAt = null;
    hfQuotaState.resetEstimated = false;
    hfQuotaState.rawMessage = null;
    persistQuotaState();
  }
  const oldestRun = hfQuotaState.runTimestamps[0] ?? null;
  return {
    exhausted: hfQuotaState.exhausted,
    resetAt: hfQuotaState.resetAt,
    resetEstimated: hfQuotaState.resetEstimated,
    rawMessage: hfQuotaState.rawMessage,
    runsLast24h: hfQuotaState.runTimestamps.length,
    nextRollingSlotAt: oldestRun ? oldestRun + DAY_MS : null,
  };
}

function recordHfSuccessfulRun() {
  const now = Date.now();
  hfQuotaState.runTimestamps = hfQuotaState.runTimestamps.filter((ts) => now - ts < DAY_MS);
  hfQuotaState.runTimestamps.push(now);
  hfQuotaState.exhausted = false;
  hfQuotaState.resetAt = null;
  hfQuotaState.resetEstimated = false;
  hfQuotaState.rawMessage = null;
  persistQuotaState();
}

function parseZeroGpuQuotaReset(rawErr: string, retryAfterHeader?: string | null) {
  const cleanMsg = rawErr.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const now = Date.now();
  let waitMs = 0;
  let exact = false;

  if (retryAfterHeader) {
    const asSec = Number(retryAfterHeader);
    if (Number.isFinite(asSec) && asSec > 0) {
      waitMs = asSec * 1000;
      exact = true;
    } else {
      const asDate = Date.parse(retryAfterHeader);
      if (Number.isFinite(asDate) && asDate > now) {
        waitMs = asDate - now;
        exact = true;
      }
    }
  }

  if (!exact) {
    // Match HH:MM:SS (e.g., "Try again in 13:42:10")
    const hms = cleanMsg.match(/\b(\d{1,2}):(\d{2}):(\d{2})\b/);
    if (hms) {
      waitMs = (Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3])) * 1000;
      exact = waitMs > 0;
    }
  }

  if (!exact) {
    // Match phrases like "14 hours 22 minutes", "3 hours", "45 minutes", "120 seconds"
    const hoursMatch = cleanMsg.match(/(\d+)\s*(?:hours?|hrs?)\b/i);
    const minsMatch = cleanMsg.match(/(\d+)\s*(?:minutes?|mins?)\b/i);
    const secsMatch = cleanMsg.match(/(\d+)\s*(?:seconds?|secs?)\b/i);
    const parsedMs =
      (hoursMatch ? Number(hoursMatch[1]) * 3600_000 : 0) +
      (minsMatch ? Number(minsMatch[1]) * 60_000 : 0) +
      (secsMatch ? Number(secsMatch[1]) * 1000 : 0);
    if (parsedMs > 0) {
      waitMs = parsedMs;
      exact = true;
    }
  }

  const oldestRun = hfQuotaState.runTimestamps.filter((ts) => now - ts < DAY_MS)[0];
  const resetAt = exact
    ? now + waitMs
    : oldestRun
    ? oldestRun + DAY_MS
    : now + DAY_MS;

  hfQuotaState.exhausted = true;
  hfQuotaState.resetAt = resetAt;
  hfQuotaState.resetEstimated = !exact;
  hfQuotaState.rawMessage = cleanMsg.slice(0, 320);
  persistQuotaState();

  return { cleanMsg, resetAt, exact };
}

let hfConfigCache: HfConfigCache | null = null;
const hfJobs = new Map<string, HfJobRecord>();

function cleanupOldHfJobs() {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, job] of hfJobs.entries()) {
    if (job.createdAt < cutoff) {
      hfJobs.delete(id);
    }
  }
}

async function getHfSpaceTemplate(hfToken?: string): Promise<HfConfigCache> {
  if (hfConfigCache && Date.now() - hfConfigCache.fetchedAt < 10 * 60 * 1000) {
    return hfConfigCache;
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
    headers["X-HF-Authorization"] = `Bearer ${hfToken}`;
  }

  const res = await fetch(`${HF_SPACE_BASE}/config`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Could not reach ACE-Step 1.5 cloud engine (HTTP ${res.status}).`);
  }

  const cfg = (await res.json()) as {
    dependencies?: Array<{ id: number; api_name?: string }>;
  };

  const dep = cfg.dependencies?.find((d) => d.api_name === "generate");
  if (!dep) {
    throw new Error("Could not find generate endpoint on ACE-Step 1.5 cloud Space.");
  }

  hfConfigCache = {
    fetchedAt: Date.now(),
    fnIndex: dep.id,
  };
  return hfConfigCache;
}


async function runHfGenerationJob(
  job: HfJobRecord,
  params: {
    prompt: string;
    lyrics: string;
    duration: number;
    bpm: number | null;
    keyScale: string;
    vocalLanguage: string;
    steps: number;
    guidanceScale: number;
    seed: number;
  },
  hfToken?: string
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
    headers["X-HF-Authorization"] = `Bearer ${hfToken}`;
  }

  try {
    job.stage = "Connecting to ACE-Step 1.5 XL Turbo cloud GPU...";
    const tpl = await getHfSpaceTemplate(hfToken);

    const promptParts = [params.prompt];
    if (params.bpm) promptParts.push(`${params.bpm} BPM`);
    if (params.keyScale) promptParts.push(params.keyScale);
    const enrichedPrompt = promptParts.join(", ");
    const seedVal = Number.isInteger(params.seed) && params.seed >= 0 ? params.seed : -1;

    // Signature for /generate on victor/ace-step-jam:
    // (prompt, lyrics, audio_duration, infer_step, guidance_scale, seed, lora_name_or_path, lora_weight)
    const data = [
      enrichedPrompt,
      params.lyrics,
      params.duration,
      params.steps,
      params.guidanceScale,
      seedVal,
      "",
      0.8,
    ];

    const sessionHash = crypto.randomBytes(6).toString("hex");
    const joinRes = await fetch(`${HF_SPACE_BASE}/gradio_api/queue/join`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        data,
        fn_index: tpl.fnIndex,
        session_hash: sessionHash,
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!joinRes.ok) {
      const bodyText = await joinRes.text().catch(() => "");
      if (joinRes.status === 429 || bodyText.toLowerCase().includes("quota")) {
        const parsed = parseZeroGpuQuotaReset(bodyText || `HTTP ${joinRes.status}`, joinRes.headers.get("retry-after"));
        throw new Error(
          `Hugging Face ZeroGPU daily limit reached (${parsed.cleanMsg || "quota exceeded"}). Check the return countdown timer or use Colab T4 mode.`
        );
      }
      throw new Error(`Cloud GPU queue rejected request (HTTP ${joinRes.status}).`);
    }

    job.status = "running";
    job.stage = "Waiting for free cloud GPU slot...";

    const streamRes = await fetch(
      `${HF_SPACE_BASE}/gradio_api/queue/data?session_hash=${encodeURIComponent(sessionHash)}`,
      {
        headers: hfToken
          ? {
              Authorization: `Bearer ${hfToken}`,
              "X-HF-Authorization": `Bearer ${hfToken}`,
            }
          : undefined,
        signal: AbortSignal.timeout(180_000),
      }
    );

    if (!streamRes.ok || !streamRes.body) {
      const errBody = await streamRes.text().catch(() => "");
      if (streamRes.status === 429 || errBody.toLowerCase().includes("quota")) {
        const parsed = parseZeroGpuQuotaReset(errBody || `HTTP ${streamRes.status}`, streamRes.headers.get("retry-after"));
        throw new Error(
          `Hugging Face ZeroGPU daily limit reached (${parsed.cleanMsg || "quota exceeded"}).`
        );
      }
      throw new Error(`Cloud GPU stream failed (HTTP ${streamRes.status}).`);
    }

    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let completedOutput: {
      error?: string;
      title?: string;
      data?: unknown[];
    } | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const jsonPart = line.slice(5).trim();
        if (!jsonPart) continue;
        try {
          const evt = JSON.parse(jsonPart) as {
            msg?: string;
            rank?: number;
            output?: { error?: string; title?: string; data?: unknown[] };
          };
          if (evt.msg === "estimation") {
            const pos = (evt.rank ?? 0) + 1;
            job.stage = `In cloud GPU queue (position ${pos})...`;
          } else if (evt.msg === "process_starts") {
            job.stage = "Rendering music on ACE-Step 1.5 XL Turbo...";
          } else if (evt.msg === "process_completed") {
            completedOutput = evt.output ?? null;
          }
        } catch {
          // Ignore partial or non-JSON keepalive frames
        }
      }

      if (completedOutput) {
        await reader.cancel().catch(() => {});
        break;
      }
    }

    if (!completedOutput) {
      throw new Error("Cloud GPU stream ended before finishing audio.");
    }

    if (completedOutput.error) {
      const errText = String(completedOutput.error);
      const lower = errText.toLowerCase();
      if (lower.includes("quota") || lower.includes("limit") || lower.includes("try again")) {
        const parsed = parseZeroGpuQuotaReset(errText);
        throw new Error(
          `Hugging Face ZeroGPU quota reached: ${parsed.cleanMsg || "Daily limit reached."}`
        );
      }
      throw new Error(errText.replace(/<[^>]+>/g, " ").trim());
    }

    const rawOut = completedOutput.data?.[0];
    if (typeof rawOut === "string" && rawOut.startsWith("data:audio/")) {
      const commaIdx = rawOut.indexOf(",");
      if (commaIdx < 0) {
        throw new Error("Malformed audio payload from cloud GPU.");
      }
      const header = rawOut.slice(0, commaIdx);
      const b64 = rawOut.slice(commaIdx + 1);
      job.audioBuffer = Buffer.from(b64, "base64");
      job.audioFormat = header.includes("mp3") || header.includes("mpeg") ? "mp3" : "wav";
      job.contentType = job.audioFormat === "mp3" ? "audio/mpeg" : "audio/wav";
      job.status = "succeeded";
      job.stage = "Audio ready";
      recordHfSuccessfulRun();
      return;
    }

    const fileObj = rawOut as { url?: string; path?: string } | null | undefined;
    if (fileObj && (fileObj.url || fileObj.path)) {
      const fileUrl = fileObj.url || `${HF_SPACE_BASE}/gradio_api/file=${fileObj.path}`;
      const audioRes = await fetch(fileUrl, {
        headers: hfToken
          ? {
              Authorization: `Bearer ${hfToken}`,
              "X-HF-Authorization": `Bearer ${hfToken}`,
            }
          : undefined,
        signal: AbortSignal.timeout(60_000),
      });
      if (!audioRes.ok) {
        throw new Error(`Failed to fetch generated audio (HTTP ${audioRes.status}).`);
      }
      const arrBuf = await audioRes.arrayBuffer();
      job.audioBuffer = Buffer.from(arrBuf);
      job.audioFormat = "wav";
      job.contentType = audioRes.headers.get("content-type") || "audio/wav";
      job.status = "succeeded";
      job.stage = "Audio ready";
      recordHfSuccessfulRun();
      return;
    }

    throw new Error("Cloud GPU finished without returning audio.");
  } catch (err) {
    job.status = "failed";
    job.error = err instanceof Error ? err.message : "Always-on cloud generation failed.";
    job.stage = "Failed";
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // Health & configured capabilities check
  app.get("/api/health", (_req: Request, res: Response) => {
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
    const hasHfToken = Boolean(process.env.HF_TOKEN?.trim());
    res.json({
      ok: true,
      hasGeminiKey,
      hasHfToken,
      hasSongwriter: hasGeminiKey || hasHfToken,
      hfQuota: getPublicQuotaStatus(),
    });
  });

  app.post("/api/hf/quota/reset", (_req: Request, res: Response) => {
    hfQuotaState.exhausted = false;
    hfQuotaState.resetAt = null;
    hfQuotaState.resetEstimated = false;
    hfQuotaState.rawMessage = null;
    persistQuotaState();
    res.json({ ok: true, hfQuota: getPublicQuotaStatus() });
  });

  // Safe ffmpeg audio export converter (MP3 / FLAC / M4A / OGG / WAV)
  app.post(
    "/api/convert-audio",
    express.raw({ type: ["audio/*", "application/octet-stream"], limit: "80mb" }),
    async (req: Request, res: Response) => {
      const targetFmt = String(req.query.format || "mp3").toLowerCase();
      const formatMap: Record<string, { ext: string; mime: string; codecArgs: string[] }> = {
        mp3: { ext: "mp3", mime: "audio/mpeg", codecArgs: ["-c:a", "libmp3lame", "-b:a", "320k"] },
        flac: { ext: "flac", mime: "audio/flac", codecArgs: ["-c:a", "flac", "-compression_level", "5"] },
        m4a: { ext: "m4a", mime: "audio/mp4", codecArgs: ["-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart"] },
        ogg: { ext: "ogg", mime: "audio/ogg", codecArgs: ["-c:a", "libopus", "-b:a", "192k"] },
        wav: { ext: "wav", mime: "audio/wav", codecArgs: ["-c:a", "pcm_s16le"] },
      };

      const spec = formatMap[targetFmt];
      if (!spec) {
        res.status(400).json({ error: "Unsupported export format." });
        return;
      }

      const rawBody = req.body;
      if (!Buffer.isBuffer(rawBody) || rawBody.byteLength < 64) {
        res.status(400).json({ error: "Missing or empty audio data for conversion." });
        return;
      }

      const id = crypto.randomUUID();
      const inFile = path.join(os.tmpdir(), `scenering-in-${id}.audio`);
      const outFile = path.join(os.tmpdir(), `scenering-out-${id}.${spec.ext}`);

      try {
        await fs.promises.writeFile(inFile, rawBody);
        await execFileAsync(
          "ffmpeg",
          ["-y", "-i", inFile, "-vn", ...spec.codecArgs, outFile],
          { timeout: 60_000 }
        );
        const converted = await fs.promises.readFile(outFile);
        res.setHeader("Content-Type", spec.mime);
        res.setHeader("Content-Length", String(converted.byteLength));
        res.send(converted);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Audio conversion failed.";
        res.status(500).json({ error: `Could not convert audio to ${targetFmt.toUpperCase()}: ${msg}` });
      } finally {
        await fs.promises.unlink(inFile).catch(() => {});
        await fs.promises.unlink(outFile).catch(() => {});
      }
    }
  );

  // One-click download of the preconfigured Google Colab / Kaggle notebook
  app.get("/api/colab-notebook", (_req: Request, res: Response) => {
    if (!fs.existsSync(COLAB_NOTEBOOK_PATH)) {
      res.status(404).json({ error: "Colab notebook file is missing." });
      return;
    }
    res.setHeader("Content-Type", "application/x-ipynb+json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="ace-step-server.ipynb"');
    res.sendFile(COLAB_NOTEBOOK_PATH);
  });

  // Free AI songwriting & lyric structuring assistant (Gemini free tier OR HF Inference Router)
  app.post("/api/song-assistant", async (req: Request, res: Response) => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const hfToken = process.env.HF_TOKEN?.trim();
    if (!geminiKey && !hfToken) {
      res.status(503).json({
        error:
          "AI Songwriter needs either HF_TOKEN or GEMINI_API_KEY in Settings → Secrets. You can still write styles and lyrics manually.",
      });
      return;
    }

    const idea = sanitizeText(req.body?.idea, 600);
    const genre = sanitizeText(req.body?.genre, 120);
    const mood = sanitizeText(req.body?.mood, 120);
    const singerVoice = sanitizeText(req.body?.singerVoice, 120);
    const vocalDelivery = sanitizeText(req.body?.vocalDelivery, 120);
    const instrumental = Boolean(req.body?.instrumental);
    const durationSec = Math.round(clampNumber(req.body?.durationSec, 15, 240, 60));

    if (!idea && !genre) {
      res.status(400).json({ error: "Describe your song idea or pick a genre first." });
      return;
    }

    const prompt = [
      "You are an acclaimed human songwriter and music producer preparing inputs for ACE-Step 1.5.",
      `User idea: ${idea || "Original expressive track"}`,
      genre ? `Preferred genre/style: ${genre}` : "",
      mood ? `Mood/energy: ${mood}` : "",
      !instrumental && singerVoice ? `Singer voice profile: ${singerVoice}` : "",
      !instrumental && vocalDelivery ? `Vocal delivery/realism: ${vocalDelivery}` : "",
      `Target duration: ${durationSec} seconds`,
      `Mode: ${instrumental ? "Instrumental only (no vocals)" : "Full song with realistic human vocals"}`,
      "",
      "Return ONLY valid JSON (no markdown fences) with keys:",
      '- "title": short memorable song title',
      '- "stylePrompt": rich comma-separated ACE-Step production tags (genre, instruments, realistic room/mix feel, vocal timbre & phrasing if vocal)',
      '- "bpm": integer between 60 and 180',
      '- "keyScale": musical key such as "C major" or "A minor"',
      instrumental
        ? '- "lyrics": exactly "[Instrumental]"'
        : '- "lyrics": natural, singable human lyrics sized cleanly for the target duration using tags like [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], [Instrumental Break], [Outro]. Keep lines rhythmic and natural to sing.',
    ]
      .filter(Boolean)
      .join("\n");

    try {
      let parsed: SongAssistantPayload | null = null;

      if (geminiKey) {
        const ai = new GoogleGenAI({
          apiKey: geminiKey,
          httpOptions: { headers: { "User-Agent": "aistudio-build" } },
        });
        const interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: prompt,
          store: false,
          response_format: {
            type: "object",
            properties: {
              title: { type: "string" },
              stylePrompt: { type: "string" },
              bpm: { type: "integer" },
              keyScale: { type: "string" },
              lyrics: { type: "string" },
            },
            required: ["title", "stylePrompt", "bpm", "keyScale", "lyrics"],
          },
        } as Parameters<typeof ai.interactions.create>[0]);

        parsed = JSON.parse(extractInteractionText(interaction)) as SongAssistantPayload;
      } else if (hfToken) {
        const hfModels = ["Qwen/Qwen2.5-72B-Instruct", "openai/gpt-oss-120b:groq"];
        let lastErr = "Hugging Face songwriting model unavailable.";
        for (const model of hfModels) {
          try {
            const hfRes = await fetch("https://router.huggingface.co/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${hfToken}`,
              },
              body: JSON.stringify({
                model,
                messages: [
                  {
                    role: "system",
                    content: "Always respond with a single valid JSON object only. No markdown code fences.",
                  },
                  { role: "user", content: prompt },
                ],
                max_tokens: 1200,
                temperature: 0.85,
              }),
              signal: AbortSignal.timeout(25_000),
            });
            if (!hfRes.ok) {
              if (hfRes.status === 402 || hfRes.status === 403) {
                lastErr =
                  "Your HF_TOKEN works for free music generation, but Hugging Face's text LLM router needs inference credits or permission. Add a free GEMINI_API_KEY in AI Studio Settings → Secrets to use the AI Songwriter for free.";
                break;
              }
              lastErr = `Model ${model} returned HTTP ${hfRes.status}`;
              continue;
            }
            const data = (await hfRes.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            const raw = data?.choices?.[0]?.message?.content || "";
            const cleaned = raw
              .replace(/<think>[\s\S]*?<\/think>/gi, "")
              .replace(/^```json\s*/i, "")
              .replace(/^```\s*/i, "")
              .replace(/```$/i, "")
              .trim();
            const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              parsed = JSON.parse(jsonMatch[0]) as SongAssistantPayload;
              break;
            }
          } catch (e) {
            lastErr = e instanceof Error ? e.message : lastErr;
          }
        }
        if (!parsed) {
          throw new Error(lastErr);
        }
      }

      if (!parsed) {
        throw new Error("Could not generate song draft.");
      }

      res.json({
        title: sanitizeText(parsed.title, 100) || "Untitled Session",
        stylePrompt: sanitizeText(parsed.stylePrompt, 500),
        bpm: Math.round(clampNumber(parsed.bpm, 55, 190, 110)),
        keyScale: sanitizeText(parsed.keyScale, 40) || "C major",
        lyrics: instrumental
          ? "[Instrumental]"
          : sanitizeText(parsed.lyrics, 3500) || "[Verse 1]\n...",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Songwriter request failed.";
      res.status(502).json({ error: `Songwriter assistant error: ${message}` });
    }
  });

  // Always-On Cloud (Hugging Face ACE-Step 1.5) routes
  app.post("/api/hf/start", (req: Request, res: Response) => {
    cleanupOldHfJobs();

    const prompt = sanitizeText(req.body?.prompt, 800);
    if (!prompt) {
      res.status(400).json({ error: "Enter a music style prompt before generating." });
      return;
    }

    const instrumental = Boolean(req.body?.instrumental);
    const rawLyrics = sanitizeText(req.body?.lyrics, 4000);
    const lyrics = instrumental ? "[Instrumental]" : rawLyrics || "[Instrumental]";
    const duration = clampNumber(req.body?.duration, 10, 240, 45);
    const steps = Math.round(clampNumber(req.body?.steps, 4, 24, 8));
    const guidanceScale = clampNumber(req.body?.guidanceScale, 1, 15, 7);
    const bpmRaw = req.body?.bpm;
    const bpm =
      bpmRaw !== undefined && bpmRaw !== null && bpmRaw !== ""
        ? Math.round(clampNumber(bpmRaw, 45, 220, 110))
        : null;
    const keyScale = sanitizeText(req.body?.keyScale, 40);
    const vocalLanguage = sanitizeText(req.body?.vocalLanguage, 12) || "en";
    const seedInput = Number(req.body?.seed);
    const seed = Number.isInteger(seedInput) && seedInput >= 0 ? seedInput : -1;

    const jobId = crypto.randomUUID();
    const job: HfJobRecord = {
      id: jobId,
      status: "queued",
      stage: "Submitting to always-on cloud GPU...",
      createdAt: Date.now(),
    };
    hfJobs.set(jobId, job);

    const hfToken = process.env.HF_TOKEN?.trim() || undefined;
    void runHfGenerationJob(
      job,
      {
        prompt,
        lyrics,
        duration,
        bpm,
        keyScale,
        vocalLanguage,
        steps,
        guidanceScale,
        seed,
      },
      hfToken
    );

    res.json({ jobId });
  });

  app.get("/api/hf/status/:jobId", (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || "");
    const job = hfJobs.get(jobId);
    if (!job) {
      res.status(404).json({ error: "Generation job not found or expired." });
      return;
    }
    res.json({
      status: job.status,
      stage: job.stage,
      error: job.error ?? null,
      audioFormat: job.audioFormat ?? "wav",
      hfQuota: getPublicQuotaStatus(),
    });
  });

  app.get("/api/hf/audio/:jobId", (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || "");
    const job = hfJobs.get(jobId);
    if (!job || job.status !== "succeeded" || !job.audioBuffer) {
      res.status(404).json({ error: "Audio is not ready or expired." });
      return;
    }
    res.setHeader("Content-Type", job.contentType || "audio/wav");
    res.setHeader("Content-Length", String(job.audioBuffer.byteLength));
    res.send(job.audioBuffer);
  });

  // Free neural TTS synthesis for subliminal affirmations & 9D breathwork guidance
  app.post("/api/tts/speak", async (req: Request, res: Response) => {
    const text = sanitizeText(req.body?.text, 1200);
    if (!text) {
      res.status(400).json({ error: "Enter spoken wording or affirmations first." });
      return;
    }

    const allowedVoices = new Set([
      "en-US-AvaNeural - en-US (Female)",
      "en-US-AndrewNeural - en-US (Male)",
      "en-GB-SoniaNeural - en-GB (Female)",
      "en-GB-RyanNeural - en-GB (Male)",
      "en-AU-NatashaNeural - en-AU (Female)",
      "en-US-AriaNeural - en-US (Female)",
    ]);
    const requestedVoice = sanitizeText(req.body?.voice, 80);
    const voice = allowedVoices.has(requestedVoice)
      ? requestedVoice
      : "en-US-AvaNeural - en-US (Female)";
    const rate = Math.round(clampNumber(req.body?.rate, -35, 25, -12));
    const pitch = Math.round(clampNumber(req.body?.pitch, -20, 20, -2));

    const ttsBase = "https://innoai-edge-tts-text-to-speech.hf.space";
    const hfToken = process.env.HF_TOKEN?.trim();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (hfToken) {
      headers.Authorization = `Bearer ${hfToken}`;
      headers["X-HF-Authorization"] = `Bearer ${hfToken}`;
    }

    try {
      const submitRes = await fetch(`${ttsBase}/gradio_api/call/tts_interface`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data: [text, voice, rate, pitch] }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!submitRes.ok) {
        throw new Error(`Voice server returned HTTP ${submitRes.status}`);
      }
      const { event_id: eventId } = (await submitRes.json()) as { event_id?: string };
      if (!eventId) {
        throw new Error("Voice server did not return an event ID.");
      }

      const streamRes = await fetch(
        `${ttsBase}/gradio_api/call/tts_interface/${encodeURIComponent(eventId)}`,
        {
          headers: hfToken
            ? {
                Authorization: `Bearer ${hfToken}`,
                "X-HF-Authorization": `Bearer ${hfToken}`,
              }
            : undefined,
          signal: AbortSignal.timeout(45_000),
        }
      );
      if (!streamRes.ok) {
        throw new Error(`Voice synthesis stream failed (HTTP ${streamRes.status}).`);
      }

      const sseText = await streamRes.text();
      const lines = sseText.split("\n");
      let audioUrl: string | null = null;
      let sawComplete = false;

      for (const raw of lines) {
        const line = raw.trim();
        if (line === "event: complete") {
          sawComplete = true;
          continue;
        }
        if (sawComplete && line.startsWith("data:")) {
          const payload = JSON.parse(line.slice(5).trim()) as Array<{
            url?: string;
            path?: string;
          }>;
          const first = payload?.[0];
          if (first?.url) {
            audioUrl = first.url;
          } else if (first?.path) {
            audioUrl = `${ttsBase}/gradio_api/file=${first.path}`;
          }
          break;
        }
      }

      if (!audioUrl) {
        throw new Error("Voice synthesis completed without returning an audio file.");
      }

      const audioRes = await fetch(audioUrl, { signal: AbortSignal.timeout(25_000) });
      if (!audioRes.ok) {
        throw new Error(`Failed to fetch spoken audio (HTTP ${audioRes.status}).`);
      }
      const audioBuf = Buffer.from(await audioRes.arrayBuffer());
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Content-Length", String(audioBuf.byteLength));
      res.send(audioBuf);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to synthesize spoken wording.";
      res.status(502).json({ error: msg });
    }
  });

  // Check connected Google Colab / Kaggle ACE-Step 1.5 server health
  app.post("/api/gpu/health", async (req: Request, res: Response) => {
    try {
      const baseUrl = await validateGpuServerUrl(req.body?.serverUrl);
      const response = await fetch(`${baseUrl}/health`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(12_000),
      });

      if (!response.ok) {
        res.status(502).json({
          error: `GPU server responded with HTTP ${response.status}. Make sure Step 2 in Colab is running.`,
        });
        return;
      }

      const payload = (await response.json()) as {
        data?: {
          status?: string;
          service?: string;
          models_initialized?: boolean;
          llm_initialized?: boolean;
          loaded_model?: string | null;
          loaded_lm_model?: string | null;
        };
      };

      const data = payload?.data ?? (payload as Record<string, unknown>);
      res.json({
        connected: true,
        baseUrl,
        service: data?.service || "ACE-Step 1.5 API",
        modelsInitialized: Boolean(data?.models_initialized),
        llmInitialized: Boolean(data?.llm_initialized),
        loadedModel: data?.loaded_model || "acestep-v15-turbo",
        loadedLmModel: data?.loaded_lm_model || null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not reach GPU server.";
      res.status(400).json({ error: message });
    }
  });

  // Submit a song generation job to the connected Colab / Kaggle GPU server
  app.post("/api/gpu/generate", async (req: Request, res: Response) => {
    try {
      const baseUrl = await validateGpuServerUrl(req.body?.serverUrl);
      const prompt = sanitizeText(req.body?.prompt, 800);
      const instrumental = Boolean(req.body?.instrumental);
      const rawLyrics = sanitizeText(req.body?.lyrics, 4000);
      const lyrics = instrumental ? "[Instrumental]" : rawLyrics || "[Instrumental]";
      const duration = clampNumber(req.body?.duration, 10, 240, 45);
      const steps = Math.round(clampNumber(req.body?.steps, 4, 50, 8));
      const guidanceScale = clampNumber(req.body?.guidanceScale, 1, 15, 7);
      const bpmRaw = req.body?.bpm;
      const bpm =
        bpmRaw !== undefined && bpmRaw !== null && bpmRaw !== ""
          ? Math.round(clampNumber(bpmRaw, 45, 220, 110))
          : null;
      const keyScale = sanitizeText(req.body?.keyScale, 40);
      const vocalLanguage = sanitizeText(req.body?.vocalLanguage, 12) || "en";
      const audioFormat = req.body?.audioFormat === "mp3" ? "mp3" : "wav";
      const useThinking = Boolean(req.body?.useThinking);
      const seedInput = Number(req.body?.seed);
      const useRandomSeed = !Number.isInteger(seedInput) || seedInput < 0;

      if (!prompt) {
        res.status(400).json({ error: "Enter a music style prompt before generating." });
        return;
      }

      const taskBody: Record<string, unknown> = {
        prompt,
        lyrics,
        audio_duration: duration,
        inference_steps: steps,
        guidance_scale: guidanceScale,
        vocal_language: vocalLanguage,
        audio_format: audioFormat,
        thinking: useThinking,
        use_random_seed: useRandomSeed,
        seed: useRandomSeed ? -1 : seedInput,
        task_type: "text2music",
        batch_size: 1,
      };
      if (bpm !== null) taskBody.bpm = bpm;
      if (keyScale) taskBody.key_scale = keyScale;

      const response = await fetch(`${baseUrl}/release_task`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(taskBody),
        signal: AbortSignal.timeout(25_000),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        res.status(502).json({
          error: `GPU server rejected generation task (HTTP ${response.status}): ${text.slice(0, 240)}`,
        });
        return;
      }

      const payload = (await response.json()) as {
        data?: { task_id?: string; queue_position?: number };
        error?: string | null;
      };

      if (!payload?.data?.task_id) {
        res.status(502).json({
          error: payload?.error || "GPU server did not return a task ID.",
        });
        return;
      }

      res.json({
        taskId: payload.data.task_id,
        queuePosition: payload.data.queue_position ?? 1,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to start song generation.";
      res.status(400).json({ error: message });
    }
  });

  // Poll task status on the connected Colab / Kaggle GPU server
  app.post("/api/gpu/status", async (req: Request, res: Response) => {
    try {
      const baseUrl = await validateGpuServerUrl(req.body?.serverUrl);
      const taskId = sanitizeText(req.body?.taskId, 128);
      if (!taskId) {
        res.status(400).json({ error: "Missing taskId." });
        return;
      }

      const response = await fetch(`${baseUrl}/query_result`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ task_id_list: [taskId] }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        res.status(502).json({ error: `GPU status check returned HTTP ${response.status}.` });
        return;
      }

      const payload = (await response.json()) as {
        data?: Array<{
          task_id?: string;
          status?: number;
          progress_text?: string;
          result?: string | Array<Record<string, unknown>>;
        }>;
      };

      const item = Array.isArray(payload?.data) ? payload.data[0] : undefined;
      if (!item) {
        res.json({ status: "running", progressText: "Waiting in GPU queue..." });
        return;
      }

      let parsedResults: Array<Record<string, unknown>> = [];
      if (typeof item.result === "string" && item.result.trim()) {
        try {
          const decoded = JSON.parse(item.result);
          if (Array.isArray(decoded)) parsedResults = decoded;
        } catch {
          parsedResults = [];
        }
      } else if (Array.isArray(item.result)) {
        parsedResults = item.result;
      }

      const firstTrack = parsedResults[0];
      const statusCode = item.status ?? 0;

      if (statusCode === 2) {
        res.json({
          status: "failed",
          progressText: item.progress_text || "Generation failed on GPU server.",
        });
        return;
      }

      if (statusCode === 1 && firstTrack?.file) {
        res.json({
          status: "succeeded",
          progressText: "Audio ready",
          file: String(firstTrack.file),
          metas: firstTrack.metas ?? null,
        });
        return;
      }

      res.json({
        status: "running",
        progressText: item.progress_text || "Generating audio on GPU...",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to poll GPU status.";
      res.status(400).json({ error: message });
    }
  });

  // Stream generated audio file from the connected Colab / Kaggle GPU server
  app.post("/api/gpu/audio", async (req: Request, res: Response) => {
    try {
      const baseUrl = await validateGpuServerUrl(req.body?.serverUrl);
      const rawFile = sanitizeText(req.body?.file, 1024);
      if (!rawFile) {
        res.status(400).json({ error: "Missing audio file reference." });
        return;
      }

      let targetUrl: string;
      if (rawFile.startsWith("/v1/audio")) {
        targetUrl = `${baseUrl}${rawFile}`;
      } else if (rawFile.startsWith("http://") || rawFile.startsWith("https://")) {
        const fileUrl = new URL(rawFile);
        const expectedBase = new URL(baseUrl);
        if (fileUrl.host !== expectedBase.host) {
          res.status(400).json({ error: "Audio URL host does not match connected GPU server." });
          return;
        }
        targetUrl = fileUrl.toString();
      } else {
        targetUrl = `${baseUrl}/v1/audio?path=${encodeURIComponent(rawFile)}`;
      }

      const audioRes = await fetch(targetUrl, {
        method: "GET",
        signal: AbortSignal.timeout(60_000),
      });

      if (!audioRes.ok) {
        res.status(502).json({ error: `Failed to download audio from GPU server (HTTP ${audioRes.status}).` });
        return;
      }

      const contentType = audioRes.headers.get("content-type") || "audio/wav";
      const arrayBuf = await audioRes.arrayBuffer();
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Length", String(arrayBuf.byteLength));
      res.send(Buffer.from(arrayBuf));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to download generated audio.";
      res.status(400).json({ error: message });
    }
  });

  const distDir = path.resolve(WORKSPACE_ROOT, "dist");
  const isProd = process.env.NODE_ENV === "production";

  if (isProd && fs.existsSync(path.join(distDir, "index.html"))) {
    app.use(express.static(distDir));
    app.get("/{*path}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Scenering Music Studio listening on http://${HOST}:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
