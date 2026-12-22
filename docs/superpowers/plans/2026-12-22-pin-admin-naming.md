# PIN Recovery, Unified Master Admin Panel & Creative Session Naming — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make session PINs recoverable inside Session Settings (removing the one-time banner), consolidate all Master Admin controls (including session rename, force-close, and Master PIN change) into a unified tabbed Admin Panel on Home, and replace monotonous `Mabar <Hari>` defaults with a casual time/day-aware creative session name generator and shuffle button.

**Architecture:** Three cohesive vertical slices: (1) pure WIB time/day-aware title generator module wired into `HomeClient`, (2) server-verified cookie PIN retrieval in `GET /api/sessions/[id]/auth` surfaced via a masked reveal/copy block in `SessionSettingsSheet` with full removal of the legacy `justCreatedPin` banner, and (3) two minimal `SECURITY DEFINER` Postgres RPCs (`admin_rename_session`, `admin_close_session`) exposed via `/api/admin/mutate` and consumed by a 3-tab `AdminPanelModal` (Member, Sesi, Keamanan).

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Lucide icons, Sonner toasts, Vitest, Supabase Postgres RPCs.

**Spec:** `docs/superpowers/specs/2026-12-22-pin-admin-naming-design.md`

## Global Constraints

- Never store session or admin PINs in `localStorage` or `sessionStorage`; use existing encrypted `httpOnly` cookie (`src/lib/server-auth.ts`).
- All new Postgres RPCs must use `SECURITY DEFINER SET search_path TO ''`, validate with `perform private.assert_master_pin(p_admin_pin);`, and grant execute to `anon, authenticated`.
- UI copy stays in casual-technical Indonesian matching the existing app.
- Follow `AGENTS.md`: TDD (RED → GREEN) for logic/API changes, bump semver via `npm version minor --no-git-tag-version`, and run fresh `npm test`, `npm run lint`, and `npm run build` before finishing.

## Review Focus

1. **Stale session PIN in cookie after remote reset:** If Master Admin resets a session PIN from another device, `GET /api/sessions/[id]/auth` must verify the cookie PIN via `rpcVerifySessionPin` and auto-revoke + return `{ unlocked: false, pin: null }` instead of displaying an outdated PIN. (Pinned in Task 2.)
2. **Invalid session rename input:** Empty/whitespace-only or >80-character titles submitted to `admin_rename_session` must be rejected with a clear Indonesian error without modifying the DB row. (Pinned in Task 3.)
3. **Shuffle button repeating or failing across WIB hours:** Calling `generateCreativeSessionTitle` repeatedly with `previousTitle` must never return the same string twice in a row, and must produce non-empty valid titles across all 24 WIB hours (including 00:00–04:59). (Pinned in Task 1.)
4. **Master PIN change cookie sync & validation:** Updating Master PIN in the Keamanan tab must reject mismatches or <4-char PINs client-side, and on success must keep the admin cookie synced to the new PIN so subsequent admin actions don't immediately fail with 401. (Pinned in Task 4.)
5. **PIN reveal state leaking across sheet reopen:** Closing `SessionSettingsSheet` while the PIN is revealed must reset visibility back to masked (`••••`) on next open. (Pinned in Task 2.)

---

### Task 1: Creative Time-Aware Session Name Generator

**Files:**
- Create: `src/lib/session-titles.ts`
- Test: `src/lib/session-titles.test.ts`
- Modify: `src/components/HomeClient.tsx:22-122,552-569`

**Interfaces:**
- Produces:
  - `export type TimeOfDaySlot = "pagi" | "siang" | "sore" | "malam";`
  - `export function getWibTimeSlot(date?: Date): TimeOfDaySlot`
  - `export function generateCreativeSessionTitle(options?: { date?: Date; previousTitle?: string; random?: () => number }): string`

- [ ] **Step 1: Write the failing test**

Create `src/lib/session-titles.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import {
  generateCreativeSessionTitle,
  getWibTimeSlot,
} from "./session-titles";

describe("getWibTimeSlot", () => {
  it("maps WIB hours to pagi, siang, sore, malam", () => {
    expect(getWibTimeSlot(new Date("2026-12-22T00:30:00+07:00"))).toBe("malam");
    expect(getWibTimeSlot(new Date("2026-12-22T07:00:00+07:00"))).toBe("pagi");
    expect(getWibTimeSlot(new Date("2026-12-22T13:00:00+07:00"))).toBe("siang");
    expect(getWibTimeSlot(new Date("2026-12-22T17:00:00+07:00"))).toBe("sore");
    expect(getWibTimeSlot(new Date("2026-12-22T20:30:00+07:00"))).toBe("malam");
  });
});

describe("generateCreativeSessionTitle", () => {
  it("returns non-empty creative title across all 24 WIB hours", () => {
    for (let h = 0; h < 24; h += 1) {
      const hh = String(h).padStart(2, "0");
      const title = generateCreativeSessionTitle({
        date: new Date(`2026-12-22T${hh}:15:00+07:00`),
        random: () => 0,
      });
      expect(title.trim().length).toBeGreaterThan(4);
      expect(title).not.toBe("Mabar Selasa");
    }
  });

  it("never returns previousTitle when shuffling", () => {
    const date = new Date("2026-12-22T19:00:00+07:00");
    const first = generateCreativeSessionTitle({ date, random: () => 0 });
    const second = generateCreativeSessionTitle({
      date,
      previousTitle: first,
      random: () => 0,
    });
    expect(second).not.toBe(first);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/session-titles.test.ts`  
Expected: FAIL because `src/lib/session-titles.ts` does not exist yet.

- [ ] **Step 3: Implement `src/lib/session-titles.ts`**

Implement `getWibTimeSlot(date = new Date())` using `Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", hour: "numeric", hour12: false })` (`pagi`: 5–10, `siang`: 11–14, `sore`: 15–18, `malam`: 19–4).  
Implement `generateCreativeSessionTitle({ date, previousTitle, random })` using `formatDateWib(date, { weekday: "long" })` and curated casual padel templates per slot (each mixing day-of-week / time-of-day flavor with relaxed padel vibes, e.g., `Morning Smash ${day}`, `Kopi & Volley Pagi`, `Sunset Rally ${day}`, `After Office Smash`, `Bandeja Malam ${day}`, `Night Court ${day}`, `Cari Keringat ${day}`, `Smash & Canda ${slotLabel}`), filtering out `previousTitle` before picking with `random()`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/session-titles.test.ts`  
Expected: PASS (3 tests).

- [ ] **Step 5: Wire generator and shuffle button into `HomeClient.tsx`**

In `src/components/HomeClient.tsx`:
- Replace local `generateDefaultTitle()` with `generateCreativeSessionTitle()`.
- Next to the `Nama Sesi` `<input id="session-title">`, render a matching square icon button (`title="Acak nama sesi"`, `aria-label="Acak nama sesi"`) with `<RefreshCw className="h-3.5 w-3.5" />` that calls `setTitle((prev) => generateCreativeSessionTitle({ previousTitle: prev }))`.

- [ ] **Step 6: Run tests and lint**

Run: `npx vitest run src/lib/session-titles.test.ts`  
Expected: PASS.

---

### Task 2: Viewable Session PIN in Settings & Remove One-Time Banner

**Files:**
- Modify: `src/app/api/sessions/[id]/auth/route.ts`
- Test: `src/app/api/sessions/[id]/auth/route.test.ts`
- Modify: `src/lib/api-client.ts:49-59`
- Modify: `src/lib/pin-storage.ts`
- Modify: `src/components/session/SessionSettingsSheet.tsx`
- Modify: `src/components/SessionRoomClient.tsx`
- Modify: `src/components/HomeClient.tsx` (remove `saveJustCreatedPin` import/call)

**Interfaces:**
- Produces:
  - `GET /api/sessions/[id]/auth` returns `{ unlocked: boolean; pin: string | null }` (verifies cookie PIN via `rpcVerifySessionPin`; if invalid, revokes cookie and returns `{ unlocked: false, pin: null }`).
  - `export async function apiGetSessionAuth(sessionId: string): Promise<{ unlocked: boolean; pin: string | null }>` in `src/lib/api-client.ts` (keep `apiCheckSessionAuth` delegating to it or replace call sites cleanly).
  - `SessionSettingsSheetProps` adds `sessionPin: string | null`.

- [ ] **Step 1: Write the failing test for `GET /api/sessions/[id]/auth`**

Create `src/app/api/sessions/[id]/auth/route.test.ts` mocking `@/lib/server-auth` and `@/lib/supabase`:
- Test 1: when cookie has no PIN, returns `{ unlocked: false, pin: null }` without calling `rpcVerifySessionPin`.
- Test 2: when cookie has PIN `"4821"` and `rpcVerifySessionPin` returns `true`, returns `{ unlocked: true, pin: "4821" }`.
- Test 3 (Review Focus #1): when cookie has stale PIN `"1111"` and `rpcVerifySessionPin` returns `false`, calls `revokeSessionCookie(id)` and returns `{ unlocked: false, pin: null }`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/app/api/sessions/[id]/auth/route.test.ts`  
Expected: FAIL because `GET` currently returns `{ unlocked: true }` without `pin` or verification.

- [ ] **Step 3: Update `GET` in `src/app/api/sessions/[id]/auth/route.ts` and `src/lib/api-client.ts`**

- In `GET /api/sessions/[id]/auth/route.ts`: read `pin = await getSessionPinFromCookie(id)`. If `!pin`, return `{ unlocked: false, pin: null }`. Otherwise verify `const valid = await rpcVerifySessionPin(id, pin)`. If `!valid`, `await revokeSessionCookie(id)` and return `{ unlocked: false, pin: null }`. Return `{ unlocked: true, pin }`.
- In `src/lib/api-client.ts`: add `apiGetSessionAuth(sessionId: string): Promise<{ unlocked: boolean; pin: string | null }>` and have `apiCheckSessionAuth` return `(await apiGetSessionAuth(sessionId)).unlocked`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/app/api/sessions/[id]/auth/route.test.ts`  
Expected: PASS (3 tests).

- [ ] **Step 5: Add masked PIN reveal/copy block to `SessionSettingsSheet.tsx` and remove one-time banner**

- In `src/components/session/SessionSettingsSheet.tsx`:
  - Accept `sessionPin: string | null`.
  - Track local `showPin` state (`false` by default) and reset `showPin` to `false` whenever `open` becomes `false` (Review Focus #5).
  - When `canEdit && sessionPin`, render a compact **PIN Pencatat Sesi** card showing `showPin ? sessionPin : "••••"` with an Eye/EyeOff toggle button (`aria-label={showPin ? "Sembunyikan PIN" : "Lihat PIN"}`), a **Salin** button (`navigator.clipboard.writeText(sessionPin)` + `toast.success("PIN Pencatat disalin")`), and a **Salin Link + PIN** button that copies a short co-scorer message containing `${session.title}`, the full session URL (`${window.location.origin}/s/${session.code}`), and `PIN Pencatat: ${sessionPin}` + `toast.success("Link & PIN Pencatat disalin")`.
- In `src/components/SessionRoomClient.tsx`:
  - Store `sessionPin` state from `apiGetSessionAuth(session.id)` (also update `sessionPin` on unlock in `PinUnlockSheet` / reset in `AdminResetPinModal`, and clear on lock).
  - Remove the yellow one-time PIN banner (`visibleHostPin`, `dismissedPinBanner`, `resetBannerPin`, `justCreatedPinFromStorage`) and all `getJustCreatedPin` / `saveJustCreatedPin` / `clearJustCreatedPin` calls.
  - Pass `sessionPin={sessionPin}` to `<SessionSettingsSheet />`.
- In `src/components/HomeClient.tsx` and `src/lib/pin-storage.ts`:
  - Remove `saveJustCreatedPin`, `getJustCreatedPin`, `clearJustCreatedPin` and `JUST_CREATED_PREFIX` (keep `generateSecurePin` and `purgeLegacyLocalStoragePins`).

- [ ] **Step 6: Run tests**

Run: `npx vitest run`  
Expected: All existing + new tests PASS.

---

### Task 3: Supabase RPCs & API for Admin Session Rename and Force-Close

**Files:**
- Supabase migration: `admin_rename_and_close_session` (via `supabase_mcp:apply_migration` on project `ozohyhmsjcyrhngkffmh`)
- Modify: `src/lib/supabase.ts` (add `rpcAdminRenameSession`, `rpcAdminCloseSession`, map `TITLE_REQUIRED` / `TITLE_TOO_LONG`)
- Modify: `src/lib/supabase.test.ts` (test new error mappings if applicable)
- Modify: `src/app/api/admin/mutate/route.ts` (add `admin_rename_session` and `admin_close_session`, plus sync session cookie on `admin_reset_session_pin`)
- Test: `src/app/api/admin/mutate/route.test.ts`
- Modify: `src/lib/api-client.ts` (add `apiAdminRenameSession`, `apiAdminCloseSession`)

**Interfaces:**
- Produces:
  - SQL RPC `public.admin_rename_session(p_session_id uuid, p_admin_pin text, p_new_title text) returns void`
  - SQL RPC `public.admin_close_session(p_session_id uuid, p_admin_pin text) returns void`
  - `export async function rpcAdminRenameSession(sessionId: string, adminPin: string, newTitle: string): Promise<void>`
  - `export async function rpcAdminCloseSession(sessionId: string, adminPin: string): Promise<void>`
  - `export async function apiAdminRenameSession(sessionId: string, newTitle: string, adminPin?: string): Promise<void>`
  - `export async function apiAdminCloseSession(sessionId: string, adminPin?: string): Promise<void>`

- [ ] **Step 1: Apply Supabase migration `admin_rename_and_close_session`**

Read `supabase-postgres-best-practices` skill first, then apply migration creating:
- `public.admin_rename_session(p_session_id uuid, p_admin_pin text, p_new_title text)`: calls `private.assert_master_pin(p_admin_pin)`, trims `p_new_title`, raises `'TITLE_REQUIRED'` if empty, `'TITLE_TOO_LONG'` if `char_length > 80`, `'SESSION_NOT_FOUND'` if missing, updates `public.sessions set title = v_clean`.
- `public.admin_close_session(p_session_id uuid, p_admin_pin text)`: calls `private.assert_master_pin(p_admin_pin)`, checks session exists, updates `public.sessions set status = 'completed', completed_at = coalesce(completed_at, now())`.
- `grant execute on function public.admin_rename_session(uuid, text, text) to anon, authenticated;`
- `grant execute on function public.admin_close_session(uuid, text) to anon, authenticated;`

- [ ] **Step 2: Write failing tests for `/api/admin/mutate` new actions**

Create `src/app/api/admin/mutate/route.test.ts` mocking `@/lib/supabase` and `@/lib/server-auth`:
- Test 1 (Review Focus #2): `admin_rename_session` rejects blank/whitespace title or >80 chars with HTTP 400 before calling RPC.
- Test 2: `admin_rename_session` calls `rpcAdminRenameSession(sessionId, cookiePin, trimmedTitle)` and returns `{ ok: true }`.
- Test 3: `admin_close_session` calls `rpcAdminCloseSession(sessionId, cookiePin)` and returns `{ ok: true }`.
- Test 4: `admin_reset_session_pin` updates session cookie via `grantSessionCookie(sessionId, newPin)` if the user already has a session cookie for `sessionId`.
- Test 5 (Review Focus #4): `update_admin_pin` syncs `grantAdminCookie(newPin)` when cookie exists.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/app/api/admin/mutate/route.test.ts`  
Expected: FAIL because `admin_rename_session` and `admin_close_session` are not handled yet.

- [ ] **Step 4: Implement RPC wrappers, route handlers, and client helpers**

- Add `rpcAdminRenameSession` and `rpcAdminCloseSession` to `src/lib/supabase.ts`, plus map `TITLE_REQUIRED` → `"Nama sesi tidak boleh kosong."` and `TITLE_TOO_LONG` → `"Nama sesi maksimal 80 karakter."` in `mapRpcError`.
- Add `admin_rename_session` (trim & validate 1..80 chars) and `admin_close_session` to `src/app/api/admin/mutate/route.ts`. Also in `admin_reset_session_pin`, if `await getSessionPinFromCookie(body.sessionId)` is truthy, call `await grantSessionCookie(body.sessionId, body.newPin.trim())`.
- Add `apiAdminRenameSession` and `apiAdminCloseSession` to `src/lib/api-client.ts`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/app/api/admin/mutate/route.test.ts src/lib/supabase.test.ts`  
Expected: PASS.

---

### Task 4: Unified Master Admin Panel (`AdminPanelModal`)

**Files:**
- Create: `src/components/AdminPanelModal.tsx`
- Modify: `src/components/HomeClient.tsx` (swap `ManageMembersModal` for `AdminPanelModal`, pass `initialSessions`, `initialPlayers`, `initialPlayerMatchCounts`, update gear button aria-label/title to `"Admin Panel"`)
- Delete (if unused after swap): `src/components/ManageMembersModal.tsx`

**Interfaces:**
- Consumes:
  - `apiCheckAdminAuth`, `apiUnlockAdmin`, `apiLockAdmin`, `apiRenameOrMergePlayer`, `apiDeleteUnusedPlayer`, `apiAdminRenameSession`, `apiAdminResetSessionPin`, `apiAdminReopenSession`, `apiAdminCloseSession`, `apiDeleteSession`, `apiUpdateAdminPin` from `@/lib/api-client`
  - `generateSecurePin` from `@/lib/pin-storage`
  - `getSessionLockState` from `@/lib/session-lock`
- Produces:
  - `export function AdminPanelModal(props: { open: boolean; onClose: () => void; players: Player[]; playerMatchCounts: Record<string, number>; sessions: Session[]; onUpdated: () => void })`

- [ ] **Step 1: Build `src/components/AdminPanelModal.tsx`**

Use `ResponsiveSheet` (`title="Admin Panel"`, `maxWidthClass="max-w-lg landscape-nav:max-w-2xl"`):
- **Locked state:** Master PIN unlock form (reusing exact UX from `ManageMembersModal`).
- **Unlocked state:** 3 tabs using clean pill tabs (`Member`, `Sesi`, `Keamanan`):
  - **Tab Member:** Preserve all existing search, inline rename/merge preview badge, and delete-unused-player functionality from `ManageMembersModal`.
  - **Tab Sesi:** Search/filter sessions + compact list showing title, status badge (`LIVE` / `Selesai` / `Terkunci`), date, and inline action buttons per session:
    - Inline **Rename** (edit input + save/cancel, validates 1..80 chars)
    - Inline **Reset PIN** (4-digit input + shuffle button + save)
    - **Tutup paksa** (when `status === "active"`) or **Buka paksa** (when `status === "completed"`)
    - **Hapus** (two-step inline confirmation `"Yakin hapus?"` → `Hapus`)
  - **Tab Keamanan:**
    - **Ganti Master PIN** form: `Master PIN Baru` + `Konfirmasi PIN Baru` (validates min 4 chars and exact match before calling `apiUpdateAdminPin(newPin)`), clears form and shows toast `"Master PIN berhasil diperbarui"`.
    - **Kunci Akses Admin** button calling `apiLockAdmin()`, resets `isUnlocked` to `false`, shows toast `"Akses Admin dikunci"`.
- Every mutation catches `AuthRequiredError` to revert `isUnlocked` to `false` with error message, and calls `onUpdated()` (`router.refresh()`) on success.

- [ ] **Step 2: Wire `AdminPanelModal` into `HomeClient.tsx` and remove unused `ManageMembersModal.tsx`**

- Update dynamic import in `src/components/HomeClient.tsx` to `AdminPanelModal`.
- Pass `sessions={initialSessions}`, `players={initialPlayers}`, `playerMatchCounts={initialPlayerMatchCounts}`, `onUpdated={() => router.refresh()}`.
- Update gear button `aria-label` & `title` to `"Admin Panel (Master PIN)"`.
- Verify no other file imports `ManageMembersModal`, then delete `src/components/ManageMembersModal.tsx`.

- [ ] **Step 3: Verify TypeScript and lint**

Run: `npm run lint`  
Expected: 0 errors, 0 warnings.

---

### Task 5: Final Verification, Semver Bump & Commit

**Files:**
- Modify: `package.json`, `package-lock.json` (via `npm version minor --no-git-tag-version`)

- [ ] **Step 1: Bump version**

Run: `npm version minor --no-git-tag-version`  
Expected: Version bumps from `1.12.2` to `1.13.0`.

- [ ] **Step 2: Run full test, lint, and production build suite**

Run: `npm test; npm run lint; npm run build`  
Expected: All Vitest tests PASS, ESLint 0 errors, `next build` succeeds cleanly.

- [ ] **Step 3: Commit cleanly**

Commit spec, plan, and implementation with conventional commit message referencing `v1.13.0`.
