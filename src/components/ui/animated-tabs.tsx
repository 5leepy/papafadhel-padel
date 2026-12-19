"use client";

import type { ComponentType } from "react";
import { motion } from "motion/react";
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
}

export function AnimatedBottomTabs<T extends string>({
  items,
  activeKey,
  onChange,
  layoutId = "bottom-nav-indicator",
  className,
}: AnimatedBottomTabsProps<T>) {
  return (
    <nav
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#070B14]/95 backdrop-blur-md pb-safe landscape-nav:inset-y-0 landscape-nav:left-0 landscape-nav:right-auto landscape-nav:top-0 landscape-nav:bottom-0 landscape-nav:z-40 landscape-nav:w-[calc(76px+env(safe-area-inset-left))] landscape-nav:border-t-0 landscape-nav:border-r landscape-nav:pb-0 landscape-nav:pl-[env(safe-area-inset-left)]",
        className
      )}
    >
      <div
        className="mx-auto grid max-w-xl px-2 landscape-nav:flex landscape-nav:h-full landscape-nav:w-[76px] landscape-nav:max-w-none landscape-nav:flex-col landscape-nav:items-center landscape-nav:justify-center landscape-nav:gap-1.5 landscape-nav:overflow-y-auto landscape-nav:px-1.5 landscape-nav:py-3"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(({ key, label, icon: Icon }) => {
          const active = activeKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key)}
              className={cn(
                "relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold transition-colors landscape-nav:w-full landscape-nav:rounded-xl landscape-nav:px-1 landscape-nav:py-2.5 landscape-nav:text-[10px]",
                active
                  ? "text-[#D4FF00] landscape-nav:bg-[#D4FF00]/10"
                  : "text-[#64748B] hover:text-white"
              )}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={{ type: "spring", stiffness: 460, damping: 34 }}
                  className="absolute top-0 h-0.5 w-9 rounded-full bg-[#D4FF00] shadow-[0_0_12px_rgba(212,255,0,0.65)] landscape-nav:left-0 landscape-nav:top-1/2 landscape-nav:h-7 landscape-nav:w-0.5 landscape-nav:-translate-y-1/2"
                />
              )}
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
