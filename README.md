# PAPAFADHEL Padel — Americano 21 PWA

Aplikasi mobile-first (PWA) untuk komunitas padel **PAPAFADHEL**:

- **Fair Americano (Queue-First + Auto-Mix)**: Rotasi 4-tier yang memprioritaskan antrean istirahat (anti-double-rest, batas maks 2 match beruntun, dan masuk cepat untuk pemain telat), *Light Auto-Mix* agar grup 8 pemain tidak terkunci, minimalkan ulangan partner/lawan, serta *subtle team-strength balancing* berbasis skor sesi berjalan.
- **Full-Screen Courtside Scoreboard**: Mendukung orientasi **Vertikal & Horizontal**, **Tap layar = +1**, **Slide ke bawah = -1**, Screen Wake Lock (layar tidak mati sendiri), dan **Quick Score 21 (1-tap)**.
- **Collaborative PIN Mode**: Siapa saja yang sedang duduk di pinggir lapangan bisa membuka link sesi dari grup WA dan membantu mencatat skor dengan PIN 4 digit — sinkron *real-time* antar HP via Supabase Realtime. Host/pencatat yang sudah *unlock* juga bisa mengintip ulang PIN, menyalin PIN, atau 1-tap **Salin Link + PIN** lewat menu Pengaturan Sesi (`...`).
- **Master Admin Panel & Nama Sesi Kreatif**: Panel admin terpadu (Member, Sesi, Keamanan) di halaman utama untuk rename/merge/hapus member, edit nama sesi, reset PIN, tutup/buka paksa sesi, hapus sesi, serta ganti Master PIN—ditambah generator nama sesi santai sadar hari & waktu WIB dengan tombol acak.
- **Klasemen Avg Poin, MVP & Rekap WA**: Urut berdasarkan rata-rata poin per match dengan syarat minimal ronde untuk MVP, Hall of Fame lintas sesi, dan 1-klik copy rekap rapi ke WhatsApp.
