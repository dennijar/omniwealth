# 💎 OmniWealth

Multi-asset wealth manager PWA — kas & bank, portofolio investasi dengan harga
pasar **live**, anggaran, wawasan finansial otomatis, dan pusat notifikasi
(in-app, push browser/HP, email).

Antarmuka memakai bahasa desain ala Apple: permukaan netral gelap, satu warna
aksen (biru), garis pemisah tipis, tipografi sistem, kontrol segmented, sheet
bawah di mobile, dan angka tabular untuk uang.

Stack: **React 19 + Vite + TypeScript (strict) + Tailwind 4 + Zustand + Supabase**.

> **Dua mode jalan:**
> - **Mode lokal (default, tanpa setup)** — langsung berfungsi: login
>   lokal/tamu, data tersimpan di `localStorage` perangkat.
> - **Mode cloud (Supabase)** — login email/Google sungguhan + database yang
>   sama untuk HP dan laptop (sinkron antar perangkat). Aktif otomatis begitu
>   `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` diisi di `.env.local`.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173 — mode lokal langsung jalan
```

Di halaman login klik **"Masuk sebagai Tamu"**, atau daftar dengan email +
password lokal (tersimpan di perangkat ini saja).

### Mengaktifkan mode cloud (sinkron HP ↔ laptop)

1. Buat project gratis di [supabase.com](https://supabase.com).
2. Jalankan isi [`schema.sql`](schema.sql) di **SQL Editor** (idempotent: RLS,
   CHECK constraints, composite FK, index). Jika database memakai schema lama,
   review migration-nya dulu.
3. Aktifkan provider **Email/Password** (dan Google bila mau).
4. Salin `.env.example` → `.env.local`, isi `VITE_SUPABASE_URL` dan
   `VITE_SUPABASE_ANON_KEY`.
5. Restart `npm run dev`, lalu login dengan akun yang sama di laptop dan HP
   (lewat URL HTTPS hasil deploy).
6. Deploy: `npm run build`, deploy ke Vercel (`api/` otomatis jadi serverless
   functions, `vercel.json` mengatur SPA fallback).

Sinkron berjalan saat data ditulis, saat tab kembali fokus/online, dan polling
60 detik selama tab terlihat.

> ⚠️ Jangan pakai ulang kredensial Supabase yang pernah bocor di riwayat Git.

---

## Data pasar live (saham, crypto, valas, komoditas)

Semua data pasar diambil lewat proxy same-origin **`/api/market`**:

| Kelas | Sumber | Catatan |
| --- | --- | --- |
| Saham IDX | Yahoo Finance | Tulis `BBCA` → otomatis `BBCA.JK` |
| Saham AS | Yahoo Finance | `AAPL`, `NVDA`, dst — harga asli USD |
| Crypto | CoinGecko (fallback Yahoo `SYMBOL-USD`) | Portofolio dikonversi ke IDR |
| Valas & komoditas | Yahoo Finance | `GC=F`, `CL=F`, `IDR=X`, `EURUSD=X`, dst |
| Berita | Marketaux API + RSS Yahoo Finance, MarketWatch, CNBC, Cointelegraph | Gagal semua → 503 → UI menampilkan feed **SIMULASI** berlabel jelas |

- `api/market.ts` mendukung batch (`?symbols=A,B,C`), validasi simbol,
  cache 20 detik, dan fallback host Yahoo (`query1` → `query2`).
- `vite.config.ts` menyertakan plugin dev yang menjalankan handler `api/*.ts`
  langsung di `vite dev`, jadi `/api/market`, `/api/news`, `/api/notify`
  berperilaku sama saat lokal dan di Vercel.
- Halaman **Pasar** menampilkan ticker live, tab Crypto / Saham (IDX & AS) /
  Forex & Komoditas, favorit (bintang, tersimpan di localStorage), refresh
  manual, dan auto-refresh tiap 30 detik.
- Halaman **Investasi** memperbarui harga portofolio saat dibuka, tiap 60 detik,
  dan lewat tombol refresh; aset yang gagal diambil memakai harga terakhir
  (badge `Cache`) dan ditampilkan peringatan.

---

## Notifikasi

Buka menu **Notifikasi** (ikon lonceng di top bar mobile / sidebar desktop).

| Kanal | Cara kerja | Syarat |
| --- | --- | --- |
| In-app | Selalu aktif: riwayat, filter belum dibaca, tandai dibaca, hapus. | — |
| Push browser / HP | Notification API + service worker PWA (`showNotification`). | Klik **Izinkan notifikasi browser**; di HP buka via **HTTPS** lalu *Add to Home Screen* |
| Email | `POST /api/notify` → Resend API. | Set `RESEND_API_KEY` + `NOTIFY_FROM_EMAIL` di server |

Notifikasi otomatis: anggaran kategori **≥ 80%** dan **terlampaui** saat
mencatat pengeluaran, aset ditambahkan / posisi ditambah, onboarding selesai,
dan notifikasi tes.

Batasan jujur: push & email dipicu saat aplikasi terbuka (belum background push
Web VAPID). Tanpa `RESEND_API_KEY`, email menampilkan pesan "belum
dikonfigurasi" dan notifikasi in-app tetap jalan. Selama domain pengirim belum
diverifikasi di Resend, alamat `onboarding@resend.dev` hanya bisa mengirim ke
email pemilik akun Resend; verifikasi domain di resend.com/domains untuk
mengirim ke penerima mana pun.

---

## Fitur

- Login lokal/tamu (offline) atau Supabase (cloud, sinkron antar perangkat).
- Onboarding 4 langkah (pemasukan bulanan, rekening utama, saldo awal).
- **Ringkasan**: kekayaan bersih, alokasi aset, arus kas bulan ini, anggaran,
  transaksi terbaru, skor & tip wawasan.
- **Kas & Bank**: tambah/hapus rekening, catat pemasukan/pengeluaran/transfer
  (transfer membuat pasangan baris dan terhapus berpasangan), anggaran bulanan
  per kategori (tambah/ubah/hapus), navigasi bulan, notifikasi anggaran.
- **Investasi**: tambah/hapus aset (saham, crypto, properti, komoditas, reksa
  dana), cek harga live sebelum simpan, badge sumber harga (Live/Cache/Manual),
  ubah valuasi manual, filter kelas, PnL & return.
- **Pasar**: harga live + berita pasar nyata + favorit.
- **Wawasan**: skor finansial, dana darurat, laju pengeluaran, proyeksi
  kekayaan, deteksi langganan berulang, inflasi gaya hidup.
- **Notifikasi**: pusat notifikasi + push browser/HP + email.
- **Pengaturan**: mata uang tampilan Rp/$ (benar-benar mengonversi angka),
  ekspor JSON, logout, reset data (lokal/server), info mode.
- PWA, aksesibilitas (fokus terlihat, aria, sheet Esc/backdrop), reduced
  motion, responsif mobile dengan bottom tab bar 5 item.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server + API lokal (`/api/*`) |
| `npm run build` | Production build (PWA + service worker) |
| `npm run preview` | Preview hasil build |
| `npm run typecheck` | `tsc --noEmit` strict |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run ci` | typecheck + lint + test + build |

---

## Struktur

```
api/            serverless handlers (juga jalan di vite dev)
                  market.ts  → Yahoo Finance (saham/valas/komoditas) + CoinGecko (crypto)
                  news.ts    → RSS Yahoo Finance, MarketWatch, CNBC, Cointelegraph
                  notify.ts  → email notifikasi via Resend
schema.sql      Supabase DDL: tables + RLS + CHECK + composite FK + indexes
src/
  components/   ui.tsx (design system), Layout, Sidebar, BottomNav, GlobalFAB,
                LoginScreen, OnboardingWizard, modals (transaksi/rekening/aset),
                SettingsDashboard, MarketNews
  pages/        Dashboard, FiatPage, InvestPage, MarketTerminal, InsightsPage,
                NotificationsPage
  hooks/        useMarketQuotes (polling + cache), useMoney (Rp/$), useNewsFeed
  store/        Zustand: app, auth, fiat, market, networth, insight, notification
  lib/          supabase (mode lokal/cloud), localAuth, validate, insightEngine,
                uiActions, supabase client
  services/     marketAggregator (EnrichedAsset, VWAP, fallback 3 tier)
  utils/        format, id, cn
```

## Environment variables

| Variable | Scope | Keterangan |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | client | Kosong = mode lokal. Isi untuk cloud sync. |
| `VITE_SUPABASE_ANON_KEY` | client | Anon/publishable key Supabase (aman untuk browser karena RLS). |
| `FINNHUB_API_KEY` | server | Opsional untuk `/api/market?source=finnhub`. |
| `MARKETAUX_API_KEY` | server | Opsional; menambah berita global + sentimen + simbol di `/api/news`. |
| `TOKEN_TERMINAL_API_KEY` | server | Opsional; fundamental crypto (rencana `/api/crypto-fundamentals`). |
| `RESEND_API_KEY` | server | Wajib untuk email notifikasi (`/api/notify`). |
| `NOTIFY_FROM_EMAIL` | server | Pengirim terverifikasi Resend. |

## Keamanan & batasan

1. **RLS** per aksi + CHECK constraints + composite FK di `schema.sql`.
2. Validasi input di `src/lib/validate.ts` sebelum menulis data.
3. Hanya `VITE_*` yang sampai browser; `FINNHUB_API_KEY`, `RESEND_API_KEY`
   tetap di server.
4. Mode lokal bukan batas keamanan — hash password lokal sederhana dan data
   perangkat dipakai bersama oleh akun lokal di browser yang sama.
5. Harga pasar bisa tertunda/berbeda antar sumber; bukan nasihat keuangan.

## Quality gates

CI (`.github/workflows/ci.yml`): `tsc --noEmit` → `eslint` → `vitest` →
`vite build` → audit report. Riwayat audit lama ada di `REPO_REVIEW.md` dan
`SECURITY_AUDIT_SQL_DB.md` (sebagian besar temuan sudah diperbaiki).
