# PAPAFADHEL Padel — Americano 21 PWA

**English** · [Bahasa Indonesia](./README.id.md)

![PAPAFADHEL Padel Preview](./docs/preview.png)

A mobile-first Progressive Web App (PWA) built for the **PAPAFADHEL** padel community — fair Americano rotation, full-screen courtside scoreboard, and real-time multi-device scoring.

- **Live App:** [papafadhel-padel.vercel.app](https://papafadhel-padel.vercel.app)
- **Case Study:** [nadir.my.id](https://nadir.my.id)
- **Author:** [Nadir Nahdi (@5leepy)](https://github.com/5leepy)

## Key Ideas

- **Fair Americano Engine (Queue-First + Auto-Mix):** 4-tier rotation prioritizing rest queues (no double-rest, max 2 consecutive matches, fast entry for latecomers), *Light Auto-Mix* to prevent 8-player lock-ins, partner/opponent repeat minimization, and subtle team-strength balancing based on live session scores.
- **Full-Screen Courtside Scoreboard:** Supports portrait & landscape orientations, **Tap = +1**, **Swipe down = -1**, Screen Wake Lock, and **1-tap Quick Score 21**.
- **Collaborative PIN Mode:** Anyone courtside can join via WhatsApp session link and help record scores using a 4-digit PIN — synced in real time across phones via Supabase Realtime, with 1-tap **Copy Link + PIN**.
- **Master Admin Panel:** Unified management for Members (rename/merge/delete), Sessions (rename, reset PIN, force close/reopen, delete), Master PIN rotation, and a WIB-aware session name generator.
- **Standings, MVP & WhatsApp Recap:** Ranked by average points per match with minimum-round MVP threshold, cross-session Hall of Fame, and 1-click formatted WhatsApp recap.

## Stack

- Next.js (App Router) + React + TypeScript
- Tailwind CSS v4 + `@base-ui/react` + `motion` + `@number-flow/react`
- Supabase (Postgres + Realtime)
- Vitest (rotation & scoring engine unit tests)

## Local Development

```bash
npm install
cp .env.example .env.local # set NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

```bash
npm test
npm run build
```
