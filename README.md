# 💎 OmniWealth

Multi-asset wealth management PWA — fiat ledger, investment portfolio with live
market prices, budgeting, rule-based financial insights, and a notification
center (in-app, browser/mobile push, email).

Built with **React 19 + Vite + TypeScript (strict) + Tailwind + Zustand + Supabase**.

> **Dua mode jalan:**
> - **Mode lokal (default, tanpa setup)** — aplikasi langsung berfungsi: login
>   lokal/tamu, data tersimpan di `localStorage` perangkat. Cocok untuk mencoba
>   dan memakai offline.
> - **Mode cloud (Supabase)** — login email/Google sungguhan + database yang
>   sama untuk HP dan laptop (sinkron antar perangkat). Aktif otomatis begitu
>   `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` diisi di `.env.local`.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173 — mode lokal langsung jalan
```

Di halaman login kamu bisa langsung klik **"Masuk sebagai Tamu"**, atau
Sign Up dengan email + password lokal (disimpan di perangkat ini saja).

### Mengaktifkan mode cloud (sinkron HP ↔ laptop)

1. Buat project gratis di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, jalankan isi [`schema.sql`](schema.sql) (idempotent,
   termasuk RLS, CHECK constraints, composite FK, dan index).
   - Catatan: jika database pernah memakai revisi schema lama, review dulu
     migration-nya sebelum menjalankan ulang.
3. Aktifkan provider **Email/Password** (dan Google bila mau) di Authentication.
4. Salin `.env.example` → `.env.local`, isi:
   ```dotenv
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon/publishable key>
   ```
5. Restart `npm run dev`. Login/daftar dengan akun yang sama di laptop dan HP
   (lewat URL HTTPS hasil deploy) — keduanya membaca database yang sama.
6. Deploy: `npm run build` lalu deploy ke Vercel (folder `api/` otomatis jadi
   serverless functions; `vercel.json` sudah mengatur SPA fallback).

**Cara kerja sinkron:** setiap perubahan (rekening, transaksi, budget, aset)
ditulis ke Supabase; aplikasi menyegarkan data saat tab kembali fokus/online
dan setiap 60 detik saat tab terlihat, jadi perubahan di HP muncul di laptop
tanpa reload manual.

> ⚠️ Jangan pernah memakai ulang kredensial Supabase yang pernah bocor di
> riwayat Git. Buat project/key baru.

---

## Notifikasi (in-app, mobile/browser push, email)

Buka menu **Notifikasi** (ikon lonceng) atau `/notifications`.

| Kanal | Cara kerja | Syarat |
| --- | --- | --- |
| In-app | Selalu aktif. Notifikasi tersimpan di perangkat (riwayat, tandai dibaca, hapus). | — |
| Push browser / HP | `Notification API` + service worker PWA (`showNotification`). | Klik **Izinkan notifikasi browser**; di HP buka lewat **HTTPS** dan *Add to Home Screen* |
| Email | `POST /api/notify` → Resend API, dipicu saat notifikasi baru dibuat & email diaktifkan. | Set `RESEND_API_KEY` + `NOTIFY_FROM_EMAIL` di Environment Variables server |

Notifikasi otomatis yang tersedia saat ini:

- Anggaran kategori **≥ 80%** ("hampir habis") dan **terlampaui** saat mencatat pengeluaran.
- Aset investasi ditambahkan / posisi ditambah (VWAP).
- Onboarding selesai & notifikasi tes.

Batasan jujur: push & email dikirim dari aplikasi yang sedang terbuka (bukan
background push server-side). Untuk push latar belakang penuh dibutuhkan Web
Push (VAPID) + backend pengirim — bisa ditambahkan berikutnya di atas
subscription service worker yang sudah disiapkan. Tanpa `RESEND_API_KEY`, email
menampilkan pesan "belum dikonfigurasi" dan notifikasi in-app tetap jalan.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (http://localhost:5173) |
| `npm run build` | Production build (PWA + service worker) |
| `npm run preview` | Preview hasil build |
| `npm run typecheck` | `tsc --noEmit` under `strict` mode |
| `npm run lint` | ESLint (flat config, incl. react-hooks rules) |
| `npm test` | Vitest unit tests (validasi, news mapping, local auth, notifikasi) |
| `npm run ci` | typecheck + lint + test + build (what CI runs) |

---

## Architecture

```
api/            Vercel serverless proxies
                  market.ts  → Yahoo Finance / Binance quotes (keys server-side)
                  news.ts    → Yahoo Finance + CoinDesk RSS
                  notify.ts  → kirim email notifikasi via Resend (server-side key)
schema.sql      Supabase DDL: tables + RLS + CHECK constraints + indexes (idempotent)
src/
  lib/          supabase.ts (mode lokal/cloud), localAuth.ts, validate.ts, insightEngine.ts
  store/        Zustand stores — app (prefs/reset/logout), auth, fiat ledger,
                portfolio (Supabase-backed), live prices (Binance WS), notifications,
                computed views (net worth & insights are pure "DB views")
  hooks/        useNewsFeed (real /api/news → labelled SIMULASI fallback),
                useBinanceTicker (reconnecting WS with backoff+jitter)
  components/   UI — dashboards, modals, onboarding wizard, settings, MarketNews
  pages/        Route screens (Dashboard, MarketTerminal, Notifications, ...)
```

**Data flow:**

- Mode lokal: `browser ⇄ localStorage` (Zustand persist). Tidak ada request ke Supabase.
- Mode cloud: `browser ⇄ Supabase PostgREST (parameterized, RLS per user)` + auto-refresh.
- Pasar/berita/email: `same-origin /api/*` serverless proxies (kunci rahasia tetap di server).

## Security model (defence in depth)

1. **RLS** — per-action policies (`SELECT/INSERT/UPDATE/DELETE`), `auth.uid() = user_id`
2. **CHECK constraints** — positive amounts, type enums, `YYYY-MM` budgets
3. **Composite FKs** — transactions can only reference bank accounts owned by the same user
4. **App validation** — `src/lib/validate.ts` rejects bad payloads before PostgREST
5. **Secrets** — only `VITE_*` vars reach the browser; `FINNHUB_API_KEY`,
   `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL` stay server-side
6. **Mode lokal bukan batas keamanan** — akun lokal hanya kenyamanan offline
   (hash sederhana di localStorage). Gunakan Supabase untuk auth nyata.

> `.env.local` is gitignored. Use `.env.example` as the template. If you ever
> need to rotate keys: Supabase Dashboard → Settings → API.

## Environment variables

| Variable | Scope | Keterangan |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | client | Kosong = mode lokal. Isi untuk cloud sync. |
| `VITE_SUPABASE_ANON_KEY` | client | Anon/publishable key Supabase (aman untuk browser karena RLS). |
| `FINNHUB_API_KEY` | server | Opsional, fallback quote Finnhub. |
| `RESEND_API_KEY` | server | Wajib untuk email notifikasi (`/api/notify`). |
| `NOTIFY_FROM_EMAIL` | server | Pengirim terverifikasi Resend, mis. `OmniWealth <alerts@domainmu.com>`. |

---

## Quality gates

Every push runs `.github/workflows/ci.yml`:
`tsc --noEmit` → `eslint` → `vitest` → `vite build` → audit report.

Project reports & audits: `SECURITY_AUDIT_SQL_DB.md`, `REPO_REVIEW.md`
(sebagian temuan sudah diperbaiki; lihat riwayat commit).
