"use client";

import { useState } from "react";
import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { ResponsiveSheet } from "../ui/responsive-sheet";
import type { SessionPlayer } from "@/lib/types";

interface SwapPlayersModalProps {
  open: boolean;
  onClose: () => void;
  activePlayers: SessionPlayer[];
  getPlayerName: (id: string) => string;
  initialTeamA: [string, string];
  initialTeamB: [string, string];
  onSave: (
    teamA: [string, string],
    teamB: [string, string]
  ) => Promise<boolean | void>;
}

const SLOT_LABELS = [
  { idx: 0, label: "Tim A — Pemain 1", color: "text-[#38BDF8]" },
  { idx: 1, label: "Tim A — Pemain 2", color: "text-[#38BDF8]" },
  { idx: 2, label: "Tim B — Pemain 1", color: "text-[#FB7185]" },
  { idx: 3, label: "Tim B — Pemain 2", color: "text-[#FB7185]" },
] as const;

export function SwapPlayersModal({
  open,
  onClose,
  activePlayers,
  getPlayerName,
  initialTeamA,
  initialTeamB,
  onSave,
}: SwapPlayersModalProps) {
  const [slots, setSlots] = useState<[string, string, string, string]>([
    initialTeamA[0],
    initialTeamA[1],
    initialTeamB[0],
    initialTeamB[1],
  ]);
  const [prevOpen, setPrevOpen] = useState(open);
  const [saving, setSaving] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setSlots([
        initialTeamA[0],
        initialTeamA[1],
        initialTeamB[0],
        initialTeamB[1],
      ]);
    }
  }

  // Ensure current on-court players remain selectable even if toggled paused/left mid-match
  const selectablePlayerIds = (() => {
    const ids = new Set<string>(activePlayers.map((sp) => sp.player_id));
    for (const id of [
      initialTeamA[0],
      initialTeamA[1],
      initialTeamB[0],
      initialTeamB[1],
    ]) {
      ids.add(id);
    }
    return Array.from(ids);
  })();

  const hasDuplicates = new Set(slots).size !== 4;

  const handleConfirm = async () => {
    if (hasDuplicates) return;
    setSaving(true);
    try {
      const result = await onSave([slots[0], slots[1]], [slots[2], slots[3]]);
      if (result !== false) {
        onClose();
      }
    } catch {
      // Error already surfaced via toast; keep sheet open
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Tukar Pemain"
      subtitle="Atur 4 pemain di lapangan secara manual"
      maxWidthClass="max-w-md landscape-nav:max-w-2xl"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 landscape-nav:grid-cols-2">
          {SLOT_LABELS.map(({ idx, label, color }) => (
          <div key={idx}>
            <Select.Root
              value={slots[idx]}
              onValueChange={(nextVal) => {
                if (!nextVal) return;
                setSlots((prev) => {
                  const next = [...prev] as [string, string, string, string];
                  next[idx] = nextVal;
                  return next;
                });
              }}
            >
              <Select.Label
                className={`mb-1 block text-[11px] font-bold uppercase tracking-wider ${color}`}
              >
                {label}
              </Select.Label>
              <Select.Trigger className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5 text-sm font-semibold text-white transition hover:border-white/25 focus:border-[#D4FF00] focus:outline-none">
                <Select.Value>
                  {getPlayerName(slots[idx])}
                </Select.Value>
                <Select.Icon className="text-[#8B9BB4]">
                  <ChevronDown className="h-4 w-4" />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner
                  alignItemWithTrigger={false}
                  sideOffset={6}
                  className="z-[70]"
                >
                  <Select.Popup className="max-h-[min(15rem,var(--available-height))] min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-white/15 bg-[#0F1624] p-1 text-white shadow-2xl outline-none transition-all duration-150 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0">
                    <Select.List className="space-y-0.5">
                      {selectablePlayerIds.map((playerId) => (
                        <Select.Item
                          key={playerId}
                          value={playerId}
                          className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold text-[#E2E8F0] outline-none data-highlighted:bg-[#162033] data-highlighted:text-white data-selected:text-[#D4FF00]"
                        >
                          <Select.ItemText>
                            {getPlayerName(playerId)}
                          </Select.ItemText>
                          <Select.ItemIndicator>
                            <Check className="h-3.5 w-3.5 text-[#D4FF00]" />
                          </Select.ItemIndicator>
                        </Select.Item>
                      ))}
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>
        ))}
        </div>

        {hasDuplicates && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
            Ke-4 pemain harus berbeda satu sama lain.
          </p>
        )}

        <button
          type="button"
          disabled={hasDuplicates || saving}
          onClick={handleConfirm}
          className="mt-2 w-full rounded-xl bg-[#D4FF00] py-3 text-sm font-black uppercase tracking-wider text-[#070B14] transition active:scale-[0.98] disabled:opacity-40"
        >
          {saving ? "Menyimpan..." : "Simpan Komposisi"}
        </button>
      </div>
    </ResponsiveSheet>
  );
}
