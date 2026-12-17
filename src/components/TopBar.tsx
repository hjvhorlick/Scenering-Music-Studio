import { Disc3, Cloud, Sliders } from "lucide-react";
import type { ActiveTab, GpuBackendMode, GpuHealthInfo } from "../types";

interface TopBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  backendMode: GpuBackendMode;
  hasHfToken: boolean;
  gpuStatus: GpuHealthInfo | null;
  trackCount: number;
}

export function TopBar({
  activeTab,
  onTabChange,
  backendMode,
  hasHfToken,
  gpuStatus,
  trackCount,
}: TopBarProps) {
  const isReady =
    backendMode === "hf-cloud" ? hasHfToken : Boolean(gpuStatus?.connected);

  const badgeLabel =
    backendMode === "hf-cloud"
      ? hasHfToken
        ? "Always-On Cloud Ready"
        : "Cloud Setup Needed"
      : gpuStatus?.connected
      ? `Colab Ready · ${gpuStatus.loadedModel}`
      : "Connect Colab GPU";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B0F19]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Disc3 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight text-slate-100 sm:text-lg">
              Scenering Music Studio
            </h1>
            <p className="hidden text-xs text-slate-400 sm:block">
              ACE-Step 1.5 Studio · Free Cloud Music Engine
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#131B2E] p-1">
          <button
            type="button"
            onClick={() => onTabChange("studio")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "studio"
                ? "bg-slate-800 text-slate-100"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Studio</span>
            {trackCount > 0 && (
              <span className="ml-1 font-mono text-[11px] tabular-nums text-amber-400">
                {trackCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onTabChange("gpu-setup")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm ${
              activeTab === "gpu-setup"
                ? "bg-slate-800 text-slate-100"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>Cloud GPU Setup</span>
          </button>
        </nav>

        <button
          type="button"
          onClick={() => onTabChange("gpu-setup")}
          className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            isReady
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
              : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isReady ? "bg-emerald-400" : "bg-amber-400"
            }`}
          />
          <span>{badgeLabel}</span>
        </button>
      </div>
    </header>
  );
}
