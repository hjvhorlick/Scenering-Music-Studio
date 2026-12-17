import { useState } from "react";
import {
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  Loader2,
  PlugZap,
  AlertCircle,
  ArrowRight,
  Zap,
} from "lucide-react";
import type { GpuBackendMode, GpuHealthInfo } from "../types";

interface GpuSetupPanelProps {
  backendMode: GpuBackendMode;
  onBackendModeChange: (mode: GpuBackendMode) => void;
  hasHfToken: boolean;
  serverUrl: string;
  onServerUrlChange: (url: string) => void;
  gpuStatus: GpuHealthInfo | null;
  onConnect: (url?: string) => Promise<boolean>;
  isChecking: boolean;
  connectionError: string | null;
  onGoToStudio: () => void;
}

export function GpuSetupPanel({
  backendMode,
  onBackendModeChange,
  hasHfToken,
  serverUrl,
  onServerUrlChange,
  gpuStatus,
  onConnect,
  isChecking,
  connectionError,
  onGoToStudio,
}: GpuSetupPanelProps) {
  const [localInput, setLocalInput] = useState(serverUrl);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onServerUrlChange(localInput.trim());
    await onConnect(localInput.trim());
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Mode Selector */}
      <div className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onBackendModeChange("hf-cloud")}
          className={`text-left rounded-xl border p-5 transition-colors ${
            backendMode === "hf-cloud"
              ? "border-amber-500/60 bg-amber-500/10"
              : "border-slate-800 bg-[#131B2E] hover:border-slate-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-semibold text-slate-100">
                Always-On Cloud (Recommended)
              </span>
            </div>
            <span className="font-mono text-[11px] text-emerald-400">24/7 Permanent</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Connects directly to the always-on ACE-Step 1.5 cloud server on Hugging Face ZeroGPU.
            No notebooks to start or restart—just open the studio and create songs.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onBackendModeChange("colab-url")}
          className={`text-left rounded-xl border p-5 transition-colors ${
            backendMode === "colab-url"
              ? "border-amber-500/60 bg-amber-500/10"
              : "border-slate-800 bg-[#131B2E] hover:border-slate-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-semibold text-slate-100">
                Colab / Kaggle Session GPU
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">Unlimited Sessions</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Runs on your own temporary Google Colab or Kaggle T4 GPU session (~12 hr limit) with no
            daily generation cap when you want long marathon sessions.
          </p>
        </button>
      </div>

      {backendMode === "hf-cloud" ? (
        <div className="rounded-xl border border-slate-800 bg-[#131B2E] p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-amber-400">
                Permanent Zero-Notebook Setup
              </p>
              <h2 className="mt-1 text-xl font-semibold text-slate-100">
                Always-On ACE-Step 1.5 Cloud GPU
              </h2>
            </div>

            <button
              type="button"
              onClick={onGoToStudio}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
            >
              <span>Open Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {hasHfToken ? (
            <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Always-On Cloud Engine Ready (HF_TOKEN Configured)
                </p>
                <p className="text-emerald-200/80">
                  Your studio is authenticated with Hugging Face ZeroGPU for free daily full-song
                  generation (~5 minutes of GPU compute per day, zero notebook setup required).
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="space-y-1">
                  <p className="font-semibold text-amber-200">
                    One-Time Free Token Needed for Permanent Always-On Access
                  </p>
                  <p className="leading-relaxed text-amber-100/80">
                    Because shared anonymous requests share one queue limit, add a free{" "}
                    <code className="rounded bg-slate-900 px-1 py-0.5 font-mono text-amber-300">
                      HF_TOKEN
                    </code>{" "}
                    in AI Studio <strong>Settings → Secrets</strong> once. After that, the music
                    studio works permanently without ever opening Colab.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-lg border border-slate-800 bg-[#0B0F19] p-4 space-y-2">
                  <span className="font-mono text-xs font-semibold text-amber-400">Step 1</span>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Create Free Hugging Face Account
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Sign up free at huggingface.co. Free accounts include daily ZeroGPU compute.
                  </p>
                  <a
                    href="https://huggingface.co/settings/tokens"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    <span>Open Access Tokens</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0B0F19] p-4 space-y-2">
                  <span className="font-mono text-xs font-semibold text-amber-400">Step 2</span>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Create a Read Token
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Click <strong>Create new token</strong> → choose <strong>Read</strong> → copy
                    the token starting with <code className="font-mono text-slate-200">hf_...</code>.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0B0F19] p-4 space-y-2">
                  <span className="font-mono text-xs font-semibold text-amber-400">Step 3</span>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Save in AI Studio Secrets
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Open AI Studio <strong>Settings → Secrets</strong>, add{" "}
                    <code className="font-mono text-amber-300">HF_TOKEN</code>, and reload. Done
                    permanently!
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-800 bg-[#131B2E] p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-amber-400">
                  Free 16 GB Session GPU (No Daily Limit)
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-100">
                  Run ACE-Step 1.5 on Google Colab or Kaggle
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                  Colab sessions are temporary per sitting, but give you an entire dedicated 16 GB
                  T4 GPU with no daily ZeroGPU cap.
                </p>
              </div>

              <a
                href="/api/colab-notebook"
                download="ace-step-server.ipynb"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Download Colab Notebook</span>
              </a>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#131B2E] p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 font-mono text-xs font-semibold text-amber-400">
                  1
                </span>
                <h3 className="text-sm font-semibold text-slate-100">Upload to Colab or Kaggle</h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                Download{" "}
                <code className="rounded bg-slate-900 px-1 py-0.5 font-mono text-amber-300">
                  ace-step-server.ipynb
                </code>
                , open Google Colab, and choose <strong>File → Upload notebook</strong>.
              </p>
              <a
                href="https://colab.research.google.com/"
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
              >
                <span>Open Google Colab</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#131B2E] p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 font-mono text-xs font-semibold text-amber-400">
                  2
                </span>
                <h3 className="text-sm font-semibold text-slate-100">Pick Free T4 GPU &amp; Run</h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                Select <strong>Runtime → Change runtime type → T4 GPU</strong>, then run{" "}
                <strong>Step 1</strong> and <strong>Step 2</strong>.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#131B2E] p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 font-mono text-xs font-semibold text-amber-400">
                  3
                </span>
                <h3 className="text-sm font-semibold text-slate-100">Paste Public Tunnel Link</h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                Paste the printed{" "}
                <code className="rounded bg-slate-900 px-1 py-0.5 font-mono text-emerald-300">
                  .trycloudflare.com
                </code>{" "}
                link below and click <strong>Test &amp; Connect</strong>.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-800 bg-[#131B2E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-slate-100">Colab Server Connection</h3>
              </div>
              {gpuStatus?.connected && (
                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  <span>Open Studio Workbench</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="url"
                value={localInput}
                onChange={(e) => setLocalInput(e.target.value)}
                placeholder="https://example-tunnel-name.trycloudflare.com"
                className="flex-1 rounded-lg border border-slate-700 bg-[#0B0F19] px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none sm:text-sm"
                required
              />
              <button
                type="submit"
                disabled={isChecking}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
              >
                {isChecking ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <>
                    <PlugZap className="h-4 w-4" />
                    <span>Test &amp; Connect</span>
                  </>
                )}
              </button>
            </div>

            {connectionError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{connectionError}</span>
              </div>
            )}

            {gpuStatus?.connected && (
              <div className="flex flex-col gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-emerald-200">
                      Connected to {gpuStatus.service}
                    </p>
                    <p className="font-mono text-emerald-300/90">
                      DiT: {gpuStatus.loadedModel}
                      {gpuStatus.loadedLmModel ? ` · 5Hz LM: ${gpuStatus.loadedLmModel}` : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
                >
                  <span>Start Creating Songs</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </form>
        </>
      )}
    </div>
  );
}
