"use client";

import { useSyncExternalStore } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Drawer } from "@base-ui/react/drawer";
import { X } from "lucide-react";

const MOBILE_QUERY = "(max-width: 639px) and (orientation: portrait)";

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
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export function ResponsiveSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = "max-w-md",
}: ResponsiveSheetProps) {
  const isMobile = useSyncExternalStore(
    subscribeMedia,
    getIsMobileSnapshot,
    getServerSnapshot
  );

  if (!isMobile) {
    return (
      <Dialog.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onClose();
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-[#03060C]/80 backdrop-blur-sm transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Popup
              className={`flex w-full ${maxWidthClass} max-h-[85dvh] landscape-compact:max-h-[92dvh] flex-col rounded-2xl border border-white/10 bg-[#0F1624] text-[#F8FAFC] shadow-2xl outline-none transition-all duration-150 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0`}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4 landscape-compact:py-2.5">
                <div className="min-w-0">
                  <Dialog.Title className="text-base font-extrabold tracking-tight text-white">
                    {title}
                  </Dialog.Title>
                  {subtitle && (
                    <Dialog.Description className="mt-0.5 text-xs text-[#8B9BB4]">
                      {subtitle}
                    </Dialog.Description>
                  )}
                </div>
                <Dialog.Close
                  aria-label="Tutup dialog"
                  className="touch-hit flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#8B9BB4] transition hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 landscape-compact:py-3">
                {children}
              </div>
              {footer && (
                <div className="shrink-0 border-t border-white/[0.08] bg-[#0F1624] px-5 py-3 landscape-compact:py-2.5">
                  {footer}
                </div>
              )}
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-50 min-h-dvh bg-[#03060C]/80 backdrop-blur-sm opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-300 ease-out data-swiping:duration-0 data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*350ms)]" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center pointer-events-none">
          <Drawer.Popup className="pointer-events-auto flex w-full max-h-[85dvh] flex-col rounded-t-3xl border-t border-white/12 bg-[#0F1624] text-[#F8FAFC] shadow-2xl outline-none [transform:translateY(var(--drawer-swipe-movement-y,0px))] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:duration-0 data-swiping:select-none data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)] data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*350ms)]">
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
              <Drawer.Close
                aria-label="Tutup"
                className="touch-hit flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#8B9BB4] transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </Drawer.Close>
            </div>

            <Drawer.Content
              className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 ${
                footer ? "pb-4" : "pb-[max(1.25rem,env(safe-area-inset-bottom))]"
              }`}
            >
              {children}
            </Drawer.Content>
            {footer && (
              <div className="shrink-0 border-t border-white/[0.08] bg-[#0F1624] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {footer}
              </div>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
