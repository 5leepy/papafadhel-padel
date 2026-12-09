"use client";

import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { ResponsiveSheet } from "./ui/responsive-sheet";

interface ShareSessionQrModalProps {
  open: boolean;
  onClose: () => void;
  sessionTitle: string;
  sessionCode: string;
  targetPoints: number;
}

export function ShareSessionQrModal({
  open,
  onClose,
  sessionTitle,
  sessionCode,
  targetPoints,
}: ShareSessionQrModalProps) {
  const [copied, setCopied] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/s/${sessionCode}`
      : `/s/${sessionCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link sesi disalin");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Gagal menyalin link");
    }
  };

  const handleNativeShare = async () => {
    const text = `🎾 Live Scoreboard PAPAFADHEL — *${sessionTitle}*\n${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: sessionTitle,
          text,
          url: shareUrl,
        });
        return;
      }
      await handleCopy();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      toast.error("Gagal membagikan link");
    }
  };

  const handleDownloadPng = () => {
    const svg = qrWrapperRef.current?.querySelector("svg");
    if (!svg) return;

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgString], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const size = 640;
      const padding = 48;
      const canvas = document.createElement("canvas");
      canvas.width = size + padding * 2;
      canvas.height = size + padding * 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, padding, padding, size, size);
      URL.revokeObjectURL(url);

      const link = document.createElement("a");
      link.download = `papafadhel-${sessionCode.toLowerCase()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      toast.success("QR Code tersimpan");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error("Gagal mengunduh QR");
    };
    img.src = url;
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Bagikan Sesi"
      subtitle="Scan QR dari HP lain untuk pantau live scoreboard & klasemen"
      maxWidthClass="max-w-sm"
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center rounded-2xl border border-[#D4FF00]/25 bg-[#070B14] p-5 text-center">
          <div
            ref={qrWrapperRef}
            className="rounded-2xl bg-white p-3.5 shadow-[0_0_32px_rgba(212,255,0,0.14)]"
          >
            <QRCodeSVG
              value={shareUrl}
              size={196}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#070B14"
            />
          </div>

          <p className="mt-3.5 max-w-full truncate text-sm font-extrabold text-white">
            {sessionTitle}
          </p>
          <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-[#8B9BB4]">
            <span className="rounded-md bg-[#D4FF00]/15 px-2 py-0.5 font-bold text-[#D4FF00]">
              {sessionCode}
            </span>
            <span>•</span>
            <span>{targetPoints} PTS</span>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#070B14] px-3 py-2">
          <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#8B9BB4]">
            {shareUrl}
          </p>
          <button
            type="button"
            onClick={handleCopy}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/15"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#D4FF00]" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#162033] text-xs font-bold text-white transition hover:bg-[#1E2B45]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Simpan QR</span>
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#D4FF00] text-xs font-black text-[#070B14] transition hover:brightness-105 active:scale-[0.98]"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Bagikan</span>
          </button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
