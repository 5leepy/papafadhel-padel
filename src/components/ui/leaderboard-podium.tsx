"use client";

import { Crown, Medal } from "lucide-react";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface PodiumEntry {
  id: string;
  name: string;
  avatarColor: string;
  primaryValue: string;
  primaryLabel: string;
  subLabel: string;
  badgeText?: string;
}

interface LeaderboardPodiumProps {
  entries: PodiumEntry[];
  className?: string;
}

export function LeaderboardPodium({
  entries,
  className,
}: LeaderboardPodiumProps) {
  if (entries.length < 3) return null;

  const [first, second, third] = entries;
  const slots = [
    {
      entry: second,
      rank: 2,
      minHeightClass: "min-h-[192px] landscape-compact:min-h-[132px]",
      ringClass: "border-slate-300/35 bg-slate-300/10 text-slate-200",
      cardClass: "border-white/10 bg-[#0F1624]",
      valueClass: "text-slate-100",
    },
    {
      entry: first,
      rank: 1,
      minHeightClass: "min-h-[214px] landscape-compact:min-h-[144px]",
      ringClass:
        "border-[#D4FF00]/60 bg-[#D4FF00]/15 text-[#D4FF00] shadow-[0_0_24px_rgba(212,255,0,0.2)]",
      cardClass:
        "border-[#D4FF00]/35 bg-gradient-to-b from-[#D4FF00]/[0.09] to-[#0F1624]",
      valueClass: "text-[#D4FF00]",
    },
    {
      entry: third,
      rank: 3,
      minHeightClass: "min-h-[178px] landscape-compact:min-h-[124px]",
      ringClass: "border-amber-400/40 bg-amber-400/10 text-amber-300",
      cardClass: "border-white/10 bg-[#0F1624]",
      valueClass: "text-amber-300",
    },
  ] as const;

  return (
    <div className={cn("grid grid-cols-3 items-end gap-2", className)}>
      {slots.map(({ entry, rank, minHeightClass, ringClass, cardClass, valueClass }) => (
        <div
          key={entry.id}
          className={cn(
            "relative flex flex-col items-center justify-center rounded-2xl border px-2.5 py-3.5 text-center landscape-compact:py-2",
            minHeightClass,
            cardClass
          )}
        >
            <div
              className={cn(
                "mb-2 flex h-6 items-center gap-1 rounded-full border px-2 font-mono text-[10px] font-black landscape-compact:mb-1 landscape-compact:h-5",
                ringClass
              )}
            >
              {rank === 1 ? (
                <Crown className="h-3 w-3" />
              ) : (
                <Medal className="h-3 w-3" />
              )}
              <span>#{rank}</span>
            </div>

            <span
              className="flex h-10 w-10 items-center justify-center rounded-full text-xs font-black text-[#070B14] shadow-md landscape-compact:h-8 landscape-compact:w-8 landscape-compact:text-[10px]"
              style={{ backgroundColor: entry.avatarColor }}
            >
              {getInitials(entry.name)}
            </span>

            <p className="mt-2 w-full truncate text-xs font-extrabold text-white landscape-compact:mt-1">
              {entry.name}
            </p>

            <p
              className={cn(
                "mt-1 font-mono text-lg font-black leading-none tabular-nums landscape-compact:text-base",
                valueClass
              )}
            >
              {entry.primaryValue}
            </p>
            <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
              {entry.primaryLabel}
            </p>

            <p className="mt-1.5 w-full truncate font-mono text-[10px] text-[#8B9BB4] landscape-compact:mt-0.5">
              {entry.subLabel}
            </p>

            <div className="mt-1.5 flex h-5 items-center justify-center landscape-compact:mt-0.5 landscape-compact:h-4">
              {entry.badgeText && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#D4FF00]/15 px-2 py-0.5 font-mono text-[9px] font-bold text-[#D4FF00]">
                  {entry.badgeText}
                </span>
              )}
            </div>
        </div>
      ))}
    </div>
  );
}
