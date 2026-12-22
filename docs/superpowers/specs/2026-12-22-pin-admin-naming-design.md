# PIN Recovery, Unified Master Admin Panel & Creative Session Naming — Design

**Date:** 2026-12-22  
**Status:** Approved

## 1. Intent & Why

Three day-to-day friction points in PAPAFADHEL Padel:
1. **Lost session PIN:** Currently the 4-digit session PIN is only shown in a dismissible one-time banner backed by `sessionStorage`. Once closed, the host cannot view the PIN again without asking Master Admin to reset it.
2. **Fragmented Master Admin:** The Home gear icon only opens member renaming/merging (`ManageMembersModal`), while session admin actions are hidden inside each room's `...` menu and "Change Master PIN" has no UI at all.
3. **Monotonous session names:** Default titles are always `Mabar <Hari>` with no creative variety or shuffle button.

## 2. Decisions & Scope

### A. Viewable Session PIN (No Banner)
- **Remove the one-time yellow PIN banner** and its `sessionStorage` (`pf_just_created_pin_*`) lifecycle completely.
- **Reveal PIN in `SessionSettingsSheet` (`...`)**: When the user is unlocked as scorer (`canEdit`), show a compact **PIN Pencatat Sesi** card masked as `••••` with **Intip (eye toggle)**, **Salin PIN**, and **Salin Link + PIN** (copies session URL + 4-digit PIN formatted cleanly for WhatsApp co-scorer handoff).
- **Security & freshness:** `GET /api/sessions/[id]/auth` reads the PIN from the encrypted `httpOnly` cookie, verifies it against `rpcVerifySessionPin` (auto-revoking if stale/reset elsewhere), and returns `{ unlocked: true, pin }` only for that authenticated browser. Reopening `SessionSettingsSheet` always resets visibility to masked (`false`).
- When Master Admin resets a session PIN (`admin_reset_session_pin`), update the session cookie if present so the same device immediately sees the new PIN.

### B. Unified Master Admin Panel (Home Gear Icon)
- Upgrade the Home gear modal from `ManageMembersModal` to **`AdminPanelModal`** with 3 tabs (`Member`, `Sesi`, `Keamanan`) behind a single Master PIN unlock gate:
  - **Tab Member:** Existing rename, merge duplicate, and delete unused (0-match) player actions.
  - **Tab Sesi:** List all active & completed sessions with inline actions:
    - **Edit nama sesi** (new RPC `admin_rename_session`)
    - **Reset PIN sesi** (existing RPC `admin_reset_session_pin`)
    - **Buka paksa** for locked/completed sessions (existing `admin_reopen_session`) and **Tutup paksa** for active sessions left open (new RPC `admin_close_session`)
    - **Hapus sesi permanen** (existing `delete_session`, with inline confirm)
  - **Tab Keamanan:**
    - **Ganti Master PIN** (existing RPC `update_admin_pin`, with confirm input & cookie sync)
    - **Kunci / Logout Admin** (existing `DELETE /api/admin/auth`)
- Keep per-room admin shortcuts inside `SessionSettingsSheet` for quick in-room access.

### C. Creative Time-Aware Session Naming
- Add a pure helper `src/lib/session-titles.ts` generating casual, padel-themed Indonesian/bilingual session titles that include day-of-week or WIB time-of-day flavor (Pagi / Siang / Sore / Malam), e.g., *Morning Smash Selasa*, *Kopi & Volley Pagi*, *Sunset Rally Jumat*, *After Office Smash*, *Bandeja Malam Rabu*, *Night Court Session*, *Cari Keringat Serius*.
- `HomeClient` uses this generator for the default title when opening "Sesi Baru", plus adds a **Shuffle (`RefreshCw`/`Dices`) button** next to the `Nama Sesi` input that avoids repeating the immediately previous title.

## 3. Non-Goals
- No multi-user accounts or role hierarchies.
- No audit log tables or custom scoring formula editors.
- No `localStorage` plaintext PIN storage.

## 4. Approaches Considered
1. **Minimal patch (separate modals + keep banner):** Leaves admin fragmented and keeps banner clutter. Rejected.
2. **Unified Admin Panel + Cookie-backed PIN reveal + Time-aware title generator (Chosen):** Consolidates all admin powers in one lightweight tabbed sheet, eliminates banner clutter while keeping PIN recoverable securely, and adds zero external dependencies.

## 5. Constraints
- Next.js 16 App Router, React 19, Tailwind CSS, Vitest, Supabase Postgres RPCs (`SECURITY DEFINER`, `SET search_path TO ''`, `private.assert_master_pin`).
- Indonesian UI copy matching existing casual-technical tone.
- Follow `AGENTS.md`: TDD for logic/API changes, semver bump (`npm version minor --no-git-tag-version`), fresh `npm test`, `npm run lint`, and `npm run build` before completion.
