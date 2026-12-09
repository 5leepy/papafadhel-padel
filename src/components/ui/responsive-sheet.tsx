"use client";

import { useSyncExternalStore } from "react";
import { Drawer } from "vaul";
import { X } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { cn } from "@/lib/utils";

const MOBILE_QUERY = "(max-width: 639px)";

function subscribeMedia(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getIsMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getServerSnapshot() {
  return false;
}

interface ResponsiveSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function ResponsiveSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = "max-w-md",
}: ResponsiveSheetProps) {
  const isMobile = useSyncExternalStore(
    subscribeMedia,
    getIsMobileSnapshot,
    getServerSnapshot
  );

  if (!isMobile) {
    return (
      <ModalDialog
        open={open}
        onClose={onClose}
        title={title}
        subtitle={subtitle}
        maxWidthClass={maxWidthClass}
      >
        {children}
      </ModalDialog>
    );
  }

  return (
    <Drawer.Root
      open={open}
      repositionInputs={false}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[#03060C]/80 backdrop-blur-sm" />
        <Drawer.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-3xl border-t border-white/12 bg-[#0F1624] text-[#F8FAFC] shadow-2xl outline-none"
          )}
        >
          {/* Swipe handle */}
          <div className="flex shrink-0 justify-center pt-3 pb-1">
            <div className="h-1.5 w-11 rounded-full bg-white/20" />
          </div>

          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-3">
            <div className="min-w-0">
              <Drawer.Title className="text-base font-extrabold tracking-tight text-white">
                {title}
              </Drawer.Title>
              {subtitle && (
                <Drawer.Description className="mt-0.5 text-xs text-[#8B9BB4]">
                  {subtitle}
                </Drawer.Description>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#8B9BB4] transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
