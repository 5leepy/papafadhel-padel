"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";

const subscribeNoop = () => () => {};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "pf_pwa_install_dismissed_at";
const DISMISS_DAYS = 14;

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true;
  return Boolean(mq || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isWebKit = /WebKit/.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isWebKit && !isOtherIosBrowser;
}

function wasRecentlyDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    const diffDays = (Date.now() - ts) / (1000 * 60 * 60 * 24);
    return diffDays < DISMISS_DAYS;
  } catch {
    return false;
  }
}

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [userDismissed, setUserDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);

  const isIosEligible = useSyncExternalStore(
    subscribeNoop,
    () => !isStandaloneMode() && !wasRecentlyDismissed() && isIosSafari(),
    () => false
  );

  useEffect(() => {
    // Already running as installed PWA -> never show
    if (isStandaloneMode() || wasRecentlyDismissed()) {
      return;
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setUserDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setDeferredPrompt(null);
        setInstalled(true);
      }
    } finally {
      setInstalling(false);
    }
  };

  const showIosGuide = isIosEligible && !deferredPrompt;

  if (userDismissed || installed || (!deferredPrompt && !showIosGuide)) {
    return null;
  }

  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-[#0F1624] px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4FF00] font-mono text-xs font-black text-[#070B14]">
          21
        </div>
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-white">
            Pasang PAPAFADHEL di HP
          </p>
          {deferredPrompt ? (
            <p className="text-[11px] text-[#8B9BB4]">
              Buka lebih cepat & full-screen di lapangan
            </p>
          ) : (
            <p className="flex flex-wrap items-center gap-1 text-[11px] text-[#8B9BB4]">
              <span>Tap</span>
              <Share className="inline h-3 w-3 text-[#38BDF8]" />
              <span className="font-semibold text-white">Share</span>
              <span>→</span>
              <span className="font-semibold text-white">
                Add to Home Screen
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt && (
          <button
            type="button"
            disabled={installing}
            onClick={handleInstallClick}
            className="flex items-center gap-1 rounded-full bg-[#D4FF00] px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#070B14] transition active:scale-95 disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            {installing ? "..." : "Install"}
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Tutup pengingat install"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#64748B] transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
