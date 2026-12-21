"use client";

import { useEffect, type ComponentType } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AnimatedTabItem<T extends string> {
  key: T;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

interface AnimatedBottomTabsProps<T extends string> {
  items: readonly AnimatedTabItem<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  layoutId?: string;
  className?: string;
  landscapeOpen?: boolean;
  onLandscapeClose?: () => void;
}

export function AnimatedBottomTabs<T extends string>({
  items,
  activeKey,
  onChange,
  layoutId = "bottom-nav-indicator",
  className,
  landscapeOpen = false,
  onLandscapeClose,
}: AnimatedBottomTabsProps<T>) {
  useEffect(() => {
    if (!landscapeOpen || !onLandscapeClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onLandscapeClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [landscapeOpen, onLandscapeClose]);

  return (
    <>
      {landscapeOpen && (
        <div
          onClick={onLandscapeClose}
          aria-hidden="true"
          className="hidden landscape-nav:fixed landscape-nav:inset-0 landscape-nav:z-30 landscape-nav:block landscape-nav:bg-black/55 landscape-nav:backdrop-blur-[2px] landscape-wide:hidden"
        />
      )}
      <nav
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#070B14]/95 backdrop-blur-md pb-safe landscape-nav:inset-y-0 landscape-nav:left-0 landscape-nav:right-auto landscape-nav:top-0 landscape-nav:bottom-0 landscape-nav:z-40 landscape-nav:flex landscape-nav:w-[calc(196px+env(safe-area-inset-left))] landscape-nav:flex-col landscape-nav:border-t-0 landscape-nav:border-r landscape-nav:pb-0 landscape-nav:pl-[env(safe-area-inset-left)] landscape-nav:transition-transform landscape-nav:duration-200 landscape-nav:ease-out landscape-wide:hidden",
          landscapeOpen
            ? "landscape-nav:translate-x-0 landscape-nav:shadow-2xl"
            : "landscape-nav:-translate-x-full landscape-nav:pointer-events-none",
          className
        )}
      >
        <div className="hidden landscape-nav:flex landscape-nav:shrink-0 landscape-nav:items-center landscape-nav:justify-between landscape-nav:border-b landscape-nav:border-white/[0.08] landscape-nav:px-3.5 landscape-nav:py-3">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#8B9BB4]">
            Navigasi
          </span>
          <button
            type="button"
            onClick={onLandscapeClose}
            aria-label="Tutup navigasi"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.06] text-[#8B9BB4] transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div
          className="mx-auto grid max-w-xl px-2 landscape-nav:mx-0 landscape-nav:flex landscape-nav:w-full landscape-nav:max-w-none landscape-nav:flex-1 landscape-nav:flex-col landscape-nav:items-stretch landscape-nav:justify-start landscape-nav:gap-1.5 landscape-nav:overflow-y-auto landscape-nav:p-2.5"
          style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
        >
          {items.map(({ key, label, icon: Icon }) => {
            const active = activeKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  onChange(key);
                  onLandscapeClose?.();
                }}
                className={cn(
                  "relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold transition-colors landscape-nav:w-full landscape-nav:flex-row landscape-nav:justify-start landscape-nav:gap-3 landscape-nav:rounded-xl landscape-nav:px-3 landscape-nav:py-2.5 landscape-nav:text-xs",
                  active
                    ? "text-[#D4FF00] landscape-nav:bg-[#D4FF00]/10"
                    : "text-[#64748B] hover:text-white"
                )}
              >
                {active && (
                  <motion.span
                    layoutId={layoutId}
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    className="absolute top-0 h-0.5 w-9 rounded-full bg-[#D4FF00] shadow-[0_0_12px_rgba(212,255,0,0.65)] landscape-nav:left-0 landscape-nav:top-1/2 landscape-nav:h-6 landscape-nav:w-0.5 landscape-nav:-translate-y-1/2"
                  />
                )}
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
