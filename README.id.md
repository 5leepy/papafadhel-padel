# PAPAFADHEL Padel — Americano 21 PWA

[English](./README.md) · **Bahasa Indonesia**

![Preview PAPAFADHEL Padel](./docs/preview.png)

Aplikasi Progressive Web App (PWA) *mobile-first* untuk komunitas padel **PAPAFADHEL** — rotasi Americano yang adil, papan skor layar penuh di pinggir lapangan, dan pencatatan skor kolaboratif *real-time* antar HP.

- **Aplikasi Live:** [papafadhel-padel.vercel.app](https://papafadhel-padel.vercel.app)
- **Studi Kasus:** [nadir.my.id](https://nadir.my.id)
- **Pembuat:** [Nadir Nahdi (@5leepy)](https://github.com/5leepy)

## Konsep Utama

- **Fair Americano Engine (Queue-First + Auto-Mix):** Rotasi 4-tier yang memprioritaskan antrean istirahat (anti *double-rest*, batas maks 2 match beruntun, dan masuk cepat untuk pemain telat), *Light Auto-Mix* agar grup 8 pemain tidak terkunci, meminimalkan ulangan partner/lawan, serta penyeimbangan kekuatan tim tipis berbasis skor sesi berjalan.
- **Papan Skor Courtside Layar Penuh:** Mendukung orientasi vertikal & horizontal, **Tap layar = +1**, **Slide ke bawah = -1**, Screen Wake Lock agar layar tidak mati sendiri, dan **Quick Score 21 (1-tap)**.
- **Collaborative PIN Mode:** Siapa saja di pinggir lapangan bisa membuka link sesi dari grup WA dan membantu mencatat skor dengan PIN 4 digit — sinkron *real-time* antar HP lewat Supabase Realtime, lengkap dengan tombol 1-tap **Salin Link + PIN**.
- **Master Admin Panel:** Panel terpadu untuk kelola Member (rename/merge/hapus), Sesi (edit nama, reset PIN, tutup/buka paksa, hapus), ganti Master PIN, serta generator nama sesi santai sadar hari & waktu WIB.
- **Klasemen Avg Poin, MVP & Rekap WA:** Urut berdasarkan rata-rata poin per match dengan syarat minimal ronde untuk MVP, Hall of Fame lintas sesi, dan 1-klik salin rekap rapi ke WhatsApp.

## Stack

- Next.js (App Router) + React + TypeScript
- Tailwind CSS v4 + `@base-ui/react` + `motion` + `@number-flow/react`
- Supabase (Postgres + Realtime)
- Vitest (unit test engine rotasi & skor)

## Menjalankan Lokal

```bash
npm install
cp .env.example .env.local # isi NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

```bash
npm test
npm run build
```
