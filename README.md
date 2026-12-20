# BTKV-FinAI 360 — Interactive Prototype (frontend-only)

> **Predicting Costs. Connecting Finance. Optimizing Surgery. Saving Lives.**
> AFTECH Innovator Competition 2027 · Track MedTech · Tema *Pilot to Impact*
> Innovator: Muhammad Sobri Maulana

Prototipe web interaktif untuk proposal BTKV-FinAI 360. **Seluruhnya berjalan di browser** — tanpa backend, tanpa database server, tanpa API key. Data demonstrasi bersifat **sintetis** dan disimpan di `localStorage` browser pengguna.

---

## 1. Fitur yang benar-benar berfungsi

| Modul | Yang bisa dilakukan |
|---|---|
| **Landing page** | Ringkasan masalah, 3 modul MVP, alur transaksi FinTech 6 langkah, contoh invoice financing (Rp500 jt → biaya Rp15,78 jt) |
| **Mode demo terpandu** | Tur 15 langkah dengan perpindahan peran otomatis, sorotan, aksi satu klik, narasi ID/EN, autoplay untuk rekam video (lihat bagian 1a) |
| **Login demo + RBAC** | 5 peran: eksekutif RS, dokter bedah BTKV, petugas klaim/keuangan, supplier alkes, mitra pembiayaan berizin. Menu & akses halaman berbeda per peran |
| **Executive dashboard** | KPI langsung dari data: sensus ICU/bangsal, gap reimbursement 6 bulan, piutang klaim, klaim bermasalah, puncak ICU 14 hari, invoice layak dibiayai |
| **Patient episodes** | Daftar/filter/cari episode, buat episode baru, catat operasi (CPB, perdarahan) → pindah bangsal → pulang (input biaya aktual) → klaim draf otomatis |
| **CABG SmartCost** | Prediksi biaya pra-operasi & update pasca-operasi (dipisah untuk mencegah *data leakage*), simulasi Monte-Carlo P10/P50/P90, peluang biaya > tarif, rincian biaya, **explainable prediction** (atribusi aditif — jumlahnya tepat sama dengan prediksi), perbandingan skenario, cek MAPE |
| **CardioClaim AI** | Checklist dokumen per penjamin, cek konsistensi kode ICD-10/ICD-9-CM, deteksi duplikat (CardioFraud-lite), outlier LOS, skor kelengkapan, kalkulator gap reimbursement, alur submit → dibayar/dikembalikan/ditolak |
| **CardioICU Finance** | Proyeksi kebutuhan tempat tidur ICU & ventilator 14 hari dari jadwal operasi, alert over-capacity, daftar kasus elektif yang perlu ditinjau (keputusan manusia), proyeksi biaya ICU |
| **Supply chain financing** | PO → penerimaan barang → invoice, **three-way match** otomatis, supplier ajukan *early payment*, mitra mencatat keputusan & pencairan, RS bayar invoice → status *settled*, simulator pembiayaan |
| **Cash flow forecast** | 12 minggu: penerimaan klaim vs pembayaran invoice, asumsi lag BPJS/asuransi dapat diubah, buffer kas |
| **5-year projection** | Asumsi dapat diedit & disimpan, skenario konservatif/moderat/optimistis, break-even, analisis sensitivitas (skenario moderat = tabel proposal: 510 / 1.550 / 2.900 / 5.800 / 9.050) |
| **Pilot & KPIs, Module roadmap** | Target pilot (MAPE ≤15%, −50% waktu verifikasi, −30% error), Gantt, safeguards, SDG, 22 modul dengan status jujur (berfungsi / sebagian / direncanakan) |
| **Reports & export** | Laporan bulanan, **Export PDF** (dialog print → Save as PDF), **Export CSV** (UTF-8 BOM, langsung terbuka di Excel) |
| **Audit trail** | Setiap login, perubahan data, keputusan, dan ekspor tercatat |
| **Data & settings** | Ubah tarif satuan biaya & tarif referensi, backup/restore JSON, reset data demo |

Semua angka klinis/biaya/tarif adalah **asumsi ilustratif**, bukan model terlatih dan bukan tarif INA-CBG resmi. Setiap halaman diberi label *SIMULATION*.

---

## 1a. Mode demo terpandu (untuk juri & video demo)

Tombol **▶ Guided demo** ada di landing page, halaman login, dan top bar. Demo memuat ulang data sintetis yang segar, lalu menjalankan **15 langkah** secara otomatis:

1. Dashboard eksekutif → 2–4. SmartCost (prediksi, explainability, skenario) → 5. Kapasitas ICU →
6. ⚡ operasi → pulang → klaim dibuat → 7. Antrean klaim → 8. ⚡ perbaiki kode ICD-9-CM & kirim ulang →
9. Arus kas → 10. ⚡ supplier mengajukan early payment → 11. ⚡ mitra menyetujui & mencairkan →
12. ⚡ RS membayar → *settled* → 13. Proyeksi 5 tahun → 14. Audit trail → 15. Rencana pilot & KPI

- Peran pengguna dan halaman berpindah otomatis, bagian penting disorot dengan bingkai emas.
- Langkah ⚡ menjalankan transaksi contoh lewat jalur normal aplikasi, jadi tercatat di audit trail.
- Narasi **ID / EN** (cocok untuk naskah voice-over).
- **▶ Auto** = autoplay (±10–12 detik per langkah) untuk merekam layar video demo.
- Keyboard: ← → pindah langkah, Esc keluar. Tombol – untuk memperkecil panel.

Naskah langkah ada di `src/lib/demo.js` — teks, urutan, dan aksi bisa diedit di sana.

---

## 2. Menjalankan di komputer

Butuh **Node.js 18.18+** (disarankan Node 20 atau 22).

```bash
npm install
npm run dev        # buka http://localhost:5173
npm test           # 8 unit test (kalkulasi pembiayaan, proyeksi, aturan klaim, model)
npm run build      # hasil di folder dist/
npm run preview    # cek hasil build
```

## 3. Deploy ke Vercel

**Cara A — lewat GitHub (disarankan)**
1. Buat repository baru di GitHub, upload seluruh isi folder ini (tanpa `node_modules` dan `dist`).
2. Buka https://vercel.com/new → *Import* repository tersebut.
3. Vercel otomatis mendeteksi **Vite**. Pengaturan sudah ada di `vercel.json`:
   - Build command: `npm run build`
   - Output directory: `dist`
4. Klik **Deploy**. Tidak perlu environment variable apa pun.
5. Salin URL `https://<nama-proyek>.vercel.app` → tempel ke kolom **Prototype / demo link** di formulir AIC.

**Cara B — Vercel CLI**
```bash
npm i -g vercel
vercel          # preview
vercel --prod   # production
```

Routing memakai hash (`#/app/...`) sehingga semua tautan dalam aplikasi tetap jalan di hosting statis mana pun (Vercel, Netlify, GitHub Pages).

---

## 4. Struktur proyek

```
btkv-finai-360/
├─ index.html
├─ vercel.json            # konfigurasi build + security headers
├─ vite.config.js
├─ public/favicon.svg
├─ tests/core.test.js     # node --test, tanpa dependensi tambahan
└─ src/
   ├─ main.jsx, App.jsx   # entry + router hash + RBAC
   ├─ styles.css          # identitas visual: navy, medical teal, emerald, putih, aksen emas
   ├─ lib/
   │  ├─ util.js          # PRNG deterministik, tanggal, format Rupiah
   │  ├─ models.js        # CABG SmartCost & CardioICU: prediksi, explainability, Monte-Carlo, tarif sintetis
   │  ├─ claims.js        # CardioClaim AI: checklist & aturan R1–R8
   │  ├─ finance.js       # invoice financing, three-way match, cash flow, ICU forecast, proyeksi 5 tahun
   │  ├─ seed.js          # generator dataset sintetis (141 episode, ±119 klaim, 16 PO, invoice, pembiayaan)
   │  ├─ store.jsx        # "database" di localStorage + audit trail + sesi
   │  ├─ derived.js       # perhitungan turunan per episode/klaim
   │  └─ export.js        # CSV, JSON, print-to-PDF
   ├─ components/         # UI kit, grafik SVG (tanpa library), logo, layout, DemoTour
   └─ pages/              # 15 halaman
```

Dependensi produksi hanya `react` dan `react-dom`. Grafik dibuat dengan SVG sendiri (tanpa library) agar bundle kecil.

## 5. Mengganti data demo dengan data sendiri

- **Biaya satuan & tarif**: menu *Data & settings* (peran eksekutif) — tersimpan di browser.
- **Dataset**: *Export JSON backup* → edit file → *Import JSON backup*.
- **Generator**: ubah `src/lib/seed.js` (jumlah episode, distribusi pasien, supplier, PO), lalu naikkan `DATA_VERSION` agar browser memuat ulang data.
- **Koefisien model**: `src/lib/models.js` (`predictResources`, `DEFAULT_RATES`, `DEFAULT_TARIFFS`).

Jangan memasukkan data pasien nyata ke prototipe ini: tidak ada enkripsi server, autentikasi sungguhan, maupun persetujuan (consent) — semua itu bagian dari desain produksi.

## 6. Batasan & langkah produksi

| Prototipe ini | Desain produksi (belum dibuat) |
|---|---|
| Login demo tanpa password | OAuth 2.0 / SSO rumah sakit + MFA |
| Data di `localStorage` | Backend FastAPI + PostgreSQL, enkripsi at-rest & in-transit |
| Koefisien ilustratif | Model ML (regresi, XGBoost/LightGBM) dilatih & divalidasi pada data retrospektif yang sah, kalibrasi, SHAP, monitoring drift |
| Tarif sintetis | Tabel tarif INA-CBG resmi sesuai kelas & regional RS |
| Input manual respons penjamin & mitra | Integrasi API mitra berizin, HL7 FHIR / SATUSEHAT |
| Audit trail di browser | Log append-only, tahan manipulasi, di server |

## 7. Safeguards

- Platform **tidak** memberi pinjaman, tidak menjadi asuransi, dan tidak memproses pembayaran — keputusan pembiayaan ada pada mitra berizin.
- Risiko klinis atau kemampuan finansial **tidak pernah** dipakai untuk menolak layanan medis yang diperlukan.
- Setiap temuan (klaim, anomali, kapasitas ICU) adalah saran untuk **ditinjau manusia**.
- Tidak ada klaim pendanaan, hasil klinis, traction, atau kemitraan.

---

© 2026 Muhammad Sobri Maulana · Prototype for competition review · Synthetic data only
