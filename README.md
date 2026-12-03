# Gaussian Blur Paralel Lab

Penerapan komputasi paralel pada filter Gaussian Blur untuk pengolahan citra digital.
Proyek UAS Komputasi Paralel, Program Studi Rekayasa Sistem Komputer, Fakultas MIPA, Universitas Tanjungpura.

Membandingkan eksekusi **serial (1 core)** dengan **paralel (multi-core)** langsung di browser memakai Web Worker.
Tanpa instalasi, backend, atau server khusus.

## Ringkasan
- **Skenario 1, citra tunggal** (hingga 4K): partisi horizontal, halo padding `r = floor(n/2)`, lalu stitching.
- **Skenario 2, batch** (8 sampai 50 citra): tiap worker mengambil citra utuh dari antrean.
- **Metrik:** waktu, speedup, efisiensi, estimasi utilisasi CPU, MSE/hash serial vs paralel.
- **Visual:** citra asli/serial/paralel, peta selisih, zoom sambungan, grafik, tabel, ekspor CSV, analisis otomatis.
- **Validasi:** hasil paralel harus identik dengan serial (MSE = 0).

## Menjalankan
Klik dua kali `index.html`. Jika Web Worker diblokir saat memakai `file://`:
```
python -m http.server 8000
```
lalu buka http://localhost:8000.

## Memakai Aplikasi
1. Pilih sumber citra Skenario 1 (kosongkan untuk citra sintetis bernoise) dan resolusinya.
2. Atur batch, sigma (bawaan 2.0), ukuran kernel (3x3/7x7/11x11), dan pengulangan.
3. Tekan **Jalankan Skenario 1**, **Skenario 2**, atau **Semua**.
4. Baca ringkasan, visual, grafik, tabel, lalu analisis otomatis.
5. Unduh CSV untuk laporan.

Cara membaca hasil: peta selisih harus hitam penuh, grafik waktu turun saat core bertambah, speedup dibandingkan
garis ideal, dan efisiensi umumnya turun karena overhead.

## Cara Kerja & Metrik
1. **Kernel** dari `G(x,y) = 1/(2 pi sigma^2) * exp(-(x^2 + y^2) / (2 sigma^2))`, dinormalisasi agar total bobot = 1.
2. **Partisi:** citra H x W dibagi P potongan baris horizontal, P = jumlah core.
3. **Halo:** tiap potongan diperluas `r = floor(n/2)` baris di sisi yang berbatasan.
4. **Paralel:** P Web Worker mengonvolusi baris intinya, lalu hasil di-stitch kembali.
5. **Serial** adalah kasus P = 1 dengan alur pengukuran yang sama, sehingga perbandingan adil.

| Metrik | Rumus |
|---|---|
| Speedup | `S = T_serial / T_paralel` |
| Efisiensi | `E = (S / P) x 100%` |
| MSE | rata-rata kuadrat selisih piksel serial dan paralel |
| Utilisasi CPU (estimasi) | `waktu komputasi worker / (P x waktu total) x 100%` |

## Struktur Proyek
```
index.html                        halaman utama
assets/style.css, tokens.css, base.css   tampilan
assets/app.js                     kernel, partisi + halo, worker, grafik, CSV
python/gaussian_blur_paralel.py   referensi ProcessPoolExecutor + matplotlib
```

## Kode Python (opsional)
```
cd python
pip install numpy pillow psutil matplotlib
python gaussian_blur_paralel.py --reps 1 --batch-count 10
```
Opsi: `--reps N`, `--batch-count N`, `--skip-4k`, `--skip-batch`. Keluaran ada di folder `output/`.

## Batasan
- Utilisasi CPU hanya estimasi; core mengikuti `navigator.hardwareConcurrency` (termasuk hyper-threading).
- Validasi batch memakai hash keluaran, bukan perbandingan piksel penuh.
- Waktu bergantung pada perangkat, browser, dan beban sistem.

## Tim
Adam Jhordy, Aditya Wicaksono, Agustinus Mario Risti P., Arjuna Raywa Defrian F.
