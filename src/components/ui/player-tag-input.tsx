"use client";

import { useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface PlayerTagInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  className?: string;
}

export function PlayerTagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = "Ketik nama, koma atau Enter...",
  className,
}: PlayerTagInputProps) {
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const commitDraft = (raw: string) => {
    const parts = raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const existingLower = new Set(value.map((n) => n.toLowerCase()));
    const next = [...value];
    for (const part of parts) {
      if (!existingLower.has(part.toLowerCase())) {
        next.push(part);
        existingLower.add(part.toLowerCase());
      }
    }
    onChange(next);
    setDraft("");
  };

  const removeTag = (name: string) => {
    onChange(value.filter((n) => n !== name));
  };

  const filteredSuggestions = useMemo(() => {
    const q = draft.trim().toLowerCase();
    if (!q) return [];
    const selectedLower = new Set(value.map((n) => n.toLowerCase()));
    return suggestions
      .filter(
        (s) =>
          !selectedLower.has(s.toLowerCase()) && s.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [draft, suggestions, value]);

  return (
    <div className={cn("relative", className)}>
      <div
        onClick={() => inputRef.current?.focus()}
        className={cn(
          "flex min-h-[46px] flex-wrap items-center gap-1.5 rounded-xl border bg-[#070B14] px-2.5 py-2 transition",
          focused ? "border-[#D4FF00]" : "border-white/10"
        )}
      >
        {value.map((name) => (
          <span
            key={name}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#162033] px-2.5 py-1 text-xs font-bold text-white"
          >
            <span>{name}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeTag(name);
              }}
              aria-label={`Hapus ${name}`}
              className="rounded text-[#8B9BB4] transition hover:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}

        <input
          ref={inputRef}
          type="text"
          autoCapitalize="words"
          value={draft}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setTimeout(() => setFocused(false), 120);
          }}
          onChange={(e) => {
            const val = e.target.value;
            if (val.includes(",")) {
              commitDraft(val);
            } else {
              setDraft(val);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitDraft(draft);
            } else if (e.key === "Backspace" && !draft && value.length > 0) {
              removeTag(value[value.length - 1]);
            }
          }}
          placeholder={value.length === 0 ? placeholder : "Tambah lagi..."}
          className="min-w-[120px] flex-1 bg-transparent px-1 py-0.5 text-base text-white placeholder-[#64748B] focus:outline-none sm:text-sm"
        />

        {draft.trim().length > 0 && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commitDraft(draft)}
            className="flex h-7 items-center gap-1 rounded-lg bg-[#D4FF00] px-2.5 text-[11px] font-black text-[#070B14]"
          >
            <Plus className="h-3 w-3" />
            Tambah
          </button>
        )}
      </div>

      {focused && filteredSuggestions.length > 0 && (
        <div className="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden rounded-xl border border-white/12 bg-[#0F1624] p-1 shadow-2xl">
          {filteredSuggestions.map((name) => (
            <button
              key={name}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => commitDraft(name)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-white transition hover:bg-[#162033]"
            >
              <span>{name}</span>
              <span className="font-mono text-[10px] text-[#D4FF00]">
                + Pilih
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
