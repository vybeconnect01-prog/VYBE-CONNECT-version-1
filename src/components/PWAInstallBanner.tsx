import React from 'react';
import { Download, RefreshCw, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, promptInstall } = usePWAInstall();
  if (!isInstallable) return null;

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      aria-label="Install VYBE CONNECT app"
      className={
        compact
          ? 'min-h-[34px] px-2.5 py-1.5 rounded-xl bg-vybeCyan/15 border border-vybeCyan/40 hover:bg-vybeCyan/25 text-[11px] font-bold text-vybeCyan inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap'
          : 'w-full min-h-[38px] px-3 py-2 rounded-xl bg-vybeCyan/15 border border-vybeCyan/40 hover:bg-vybeCyan/25 text-xs font-bold text-vybeCyan inline-flex items-center justify-center gap-2 cursor-pointer transition'
      }
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>Install App</span>
    </button>
  );
}

export function OfflineIndicator() {
  const { isOffline, needRefresh, applyUpdate } = usePWAInstall();

  if (!isOffline && !needRefresh) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-[85] flex items-center gap-2">
      {isOffline && (
        <div
          role="status"
          className="glass px-3.5 py-2 rounded-xl border border-amber-400/40 bg-[#18120B]/95 text-xs font-semibold text-amber-200 flex items-center gap-2 shadow-xl"
        >
          <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>You&apos;re offline — cached Vybes remain available</span>
        </div>
      )}

      {needRefresh && (
        <button
          type="button"
          onClick={applyUpdate}
          className="px-3.5 py-2 rounded-xl bg-vybePurple text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xl cursor-pointer hover:brightness-110 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Update Ready — Reload</span>
        </button>
      )}
    </div>
  );
}
