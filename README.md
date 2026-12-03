# Gaussian Blur Paralel Lab

Penerapan komputasi paralel pada algoritma filter Gaussian Blur untuk pengolahan citra digital.
Proyek UAS Komputasi Paralel, Program Studi Rekayasa Sistem Komputer, Fakultas MIPA, Universitas Tanjungpura.

Aplikasi web ini membandingkan eksekusi **serial (1 core)** dengan **paralel (multi-core)** langsung di browser
menggunakan Web Worker. Tidak perlu instalasi, backend, atau server khusus.

---

## Daftar Isi
1. [Gambaran Singkat](#1-gambaran-singkat)
2. [Fitur](#2-fitur)
3. [Struktur Proyek](#3-struktur-proyek)
4. [Persiapan](#4-persiapan)
5. [Langkah 1: Mengambil Proyek](#5-langkah-1-mengambil-proyek)
6. [Langkah 2: Menjalankan Web](#6-langkah-2-menjalankan-web)
7. [Langkah 3: Memakai Aplikasi (Awal sampai Selesai)](#7-langkah-3-memakai-aplikasi-awal-sampai-selesai)
8. [Langkah 4: Membaca dan Menafsirkan Hasil](#8-langkah-4-membaca-dan-menafsirkan-hasil)
9. [Langkah 5: Menyimpan Hasil untuk Laporan](#9-langkah-5-menyimpan-hasil-untuk-laporan)
10. [Langkah 6: Menjalankan Kode Python (Opsional)](#10-langkah-6-menjalankan-kode-python-opsional)
11. [Langkah 7: Publish ke GitHub Pages](#11-langkah-7-publish-ke-github-pages)
12. [Cara Kerja Algoritma](#12-cara-kerja-algoritma)
13. [Rumus Metrik](#13-rumus-metrik)
14. [Pemecahan Masalah](#14-pemecahan-masalah)
15. [Batasan](#15-batasan)
16. [Tim](#16-tim)

---

## 1. Gambaran Singkat
Filter Gaussian Blur adalah konvolusi 2D dengan kompleksitas O(n^2) per piksel untuk kernel n x n. Pada citra
beresolusi tinggi, eksekusi serial menjadi lambat. Karena nilai tiap piksel hasil dihitung mandiri
(embarrassingly parallel), pekerjaan dapat dibagi ke beberapa core. Proyek ini membuktikan bahwa:
- pembagian citra (image partitioning) dengan halo padding menghasilkan keluaran **identik** dengan serial (MSE = 0),
- waktu eksekusi turun seiring bertambahnya core, dengan efisiensi yang dianalisis lewat speedup dan efisiensi.

## 2. Fitur
- **Skenario 1, citra tunggal** (hingga 4K): partisi horizontal, halo padding r = floor(n/2), stitching.
- **Skenario 2, batch** (8 sampai 50 citra): setiap worker mengambil citra utuh dari antrean.
- **Metrik:** waktu eksekusi, speedup, efisiensi, estimasi utilisasi CPU, MSE serial vs paralel.
- **Visual:** citra asli, hasil serial, hasil paralel, peta selisih, zoom area sambungan chunk.
- **Grafik:** waktu, speedup (dengan garis ideal), efisiensi, utilisasi CPU terhadap jumlah core.
- **Tabel data**, **ekspor CSV**, dan **analisis otomatis**.

## 3. Struktur Proyek
```
index.html                  halaman utama
assets/style.css            tampilan
assets/app.js               logika: kernel Gaussian, partisi + halo, worker, grafik, CSV
python/gaussian_blur_paralel.py   kode Python referensi (ProcessPoolExecutor + matplotlib)
.nojekyll                   agar GitHub Pages menyajikan berkas apa adanya
.gitignore
README.md
```

## 4. Persiapan
| Kebutuhan | Keterangan |
|---|---|
| Browser | Chrome, Edge, Firefox, atau Safari versi terbaru |
| Git (opsional) | untuk clone dan publish |
| Python 3.10+ (opsional) | hanya jika ingin menjalankan kode Python |
| RAM | minimal 8 GB disarankan untuk citra 4K |

## 5. Langkah 1: Mengambil Proyek
Pilih salah satu:
- **Download ZIP:** ekstrak ke satu folder.
- **Git:**
```
git clone https://github.com/<username>/<nama-repo>.git
cd <nama-repo>
```

## 6. Langkah 2: Menjalankan Web
**Cara A (paling mudah):** klik dua kali `index.html`.

**Cara B (jika Web Worker diblokir saat memakai `file://`):**
```
python -m http.server 8000
```
lalu buka http://localhost:8000 di browser.

Jika berhasil, halaman menampilkan judul dan chip "N core logis terdeteksi" (jumlah core komputer Anda).

## 7. Langkah 3: Memakai Aplikasi (Awal sampai Selesai)
1. **Pilih sumber citra Skenario 1.** Biarkan kosong untuk citra sintetis bernoise (sama seperti kode Python), atau klik
   area unggah untuk memakai gambar sendiri. Untuk gambar sendiri, centang opsi noise bila ingin meniru gangguan
   salt-and-pepper dan Gaussian.
2. **Atur resolusi Skenario 1.** 4K Ultra HD sesuai laporan; Full HD atau HD untuk uji cepat.
3. **Atur batch (Skenario 2).** Pilih jumlah citra (8, 12, 25, 50) dan resolusinya.
4. **Pilih parameter filter.** Sigma bawaan 2.0. Centang ukuran kernel (3x3, 7x7, 11x11).
5. **Pilih pengulangan** (1 sampai 3). Makin banyak, makin stabil rata-ratanya, tetapi makin lama.
6. **Jalankan.** Tekan "Jalankan Skenario 1", "Jalankan Skenario 2", atau "Jalankan Semua".
7. **Tunggu progres.** Bilah progres dan teks status menunjukkan kernel, jumlah core, dan ulangan yang sedang berjalan.
   Aplikasi menguji 1 core (serial) lalu 2, 4, ..., hingga core maksimum.
8. **Lihat hasil.** Halaman otomatis menggulir ke ringkasan, lalu gulir ke bawah untuk visual, grafik, dan tabel.
9. **Unduh CSV** dengan tombol "Unduh CSV".

Estimasi lama: Full HD kernel 7x7 hanya beberapa detik per konfigurasi, sedangkan 4K kernel 11x11 dapat memakan
satu sampai beberapa menit untuk seluruh sweep core.

## 8. Langkah 4: Membaca dan Menafsirkan Hasil
| Bagian | Cara membaca |
|---|---|
| Kartu ringkasan | Speedup tertinggi, efisiensi tertinggi, waktu tercepat, dan status MSE |
| Citra asli, serial, paralel | Hasil blur serial dan paralel harus tampak sama |
| Peta selisih | Harus hitam penuh. Setiap titik terang berarti ada perbedaan piksel |
| Zoom sambungan chunk | Garis merah putus-putus adalah batas chunk. Tidak boleh ada garis atau lompatan nilai di sana |
| Grafik waktu | Seharusnya turun saat core bertambah |
| Grafik speedup | Dibandingkan dengan garis ideal (speedup = jumlah core) |
| Grafik efisiensi | Umumnya turun saat core bertambah karena overhead |
| Grafik utilisasi CPU | Estimasi, bukan pembacaan sistem |
| Tabel data | Seluruh metrik per skenario, kernel, dan core |
| Analisis otomatis | Narasi hasil dan kesimpulan yang dibuat dari data |

Status MSE: **0 (identik)** berarti validasi sukses. Di Skenario 2 validasi memakai hash keluaran.

## 9. Langkah 5: Menyimpan Hasil untuk Laporan
- **Tabel dan grafik:** unduh CSV, lalu tempel ke Excel atau Word. Grafik dapat di-screenshot.
- **Gambar blur:** klik kanan pada gambar hasil lalu "Simpan gambar sebagai".
- **Bukti stitching:** screenshot bagian zoom sambungan dan peta selisih.
- Jalankan Skenario 1 dan 2 dengan 4K dan batch 50 untuk data final sesuai Tabel 3.2 pada proposal.

## 10. Langkah 6: Menjalankan Kode Python (Opsional)
Kode di folder `python/` memakai `concurrent.futures.ProcessPoolExecutor` dan menghasilkan CSV serta grafik PNG.
```
cd python
pip install numpy pillow psutil matplotlib
python gaussian_blur_paralel.py
```
Opsi:
| Opsi | Fungsi |
|---|---|
| `--reps N` | jumlah pengulangan per konfigurasi (bawaan 2) |
| `--batch-count N` | jumlah citra batch (bawaan 50) |
| `--skip-4k` | lewati Skenario 1 |
| `--skip-batch` | lewati Skenario 2 |

Contoh uji cepat: `python gaussian_blur_paralel.py --reps 1 --batch-count 10`.
Keluaran ada di folder `output/` (misalnya `hasil_metrik.csv`, grafik waktu, serta speedup dan efisiensi).
Nilai utilisasi CPU dari `psutil` pada kode Python adalah pengukuran sistem yang sebenarnya.

## 11. Langkah 7: Publish ke GitHub Pages
1. Buat repositori baru di GitHub (public).
2. Dari folder proyek:
```
git init
git add .
git commit -m "Gaussian Blur Paralel Lab"
git branch -M main
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```
3. Di GitHub: **Settings > Pages > Build and deployment > Source: Deploy from a branch**,
   pilih branch `main` dan folder `/ (root)`, lalu **Save**.
4. Tunggu 1 sampai 2 menit. Situs aktif di `https://<username>.github.io/<nama-repo>/`.
5. Tempel tautan tersebut di bagian atas README dan di laporan.

## 12. Cara Kerja Algoritma
1. **Kernel Gaussian** dibangkitkan dari
   `G(x, y) = [1 / (2 pi sigma^2)] * exp(-(x^2 + y^2) / (2 sigma^2))` lalu dinormalisasi sehingga jumlahnya 1 (Persamaan 2.1).
2. **Partisi (Skenario 1):** citra H x W dibagi menjadi P potongan baris horizontal, P = jumlah core.
3. **Halo padding:** tiap potongan diperluas sebanyak `r = floor(n / 2)` baris di sisi atas dan bawah yang berbatasan (Persamaan 2.2).
4. **Eksekusi paralel:** potongan beserta halo dikirim ke P Web Worker. Tiap worker mengonvolusi baris intinya.
5. **Stitching:** hasil tiap worker ditempatkan kembali pada posisi barisnya menjadi satu citra utuh.
6. **Validasi:** hasil paralel dibandingkan dengan serial memakai MSE. Target MSE = 0.
7. **Skenario 2:** tiap worker mengambil citra utuh berikutnya dari antrean (paralelisme tugas), sehingga tidak perlu halo.
8. **Serial** adalah kasus P = 1 dengan alur pengukuran waktu yang sama, sehingga perbandingan adil.

## 13. Rumus Metrik
| Metrik | Rumus |
|---|---|
| Speedup | `S = T_serial / T_paralel` |
| Efisiensi | `E = (S / P) x 100%` |
| MSE | rata-rata kuadrat selisih piksel serial dan paralel |
| Utilisasi CPU (estimasi) | `jumlah waktu komputasi worker / (P x waktu total) x 100%` |

## 14. Pemecahan Masalah
| Masalah | Solusi |
|---|---|
| Muncul "Worker gagal dibuat" | Jalankan lewat server lokal (`python -m http.server 8000`) atau publish ke GitHub Pages |
| Browser lambat atau memori habis | Turunkan resolusi atau jumlah citra batch, dan tutup tab lain |
| Speedup di bawah 1x | Gambar terlalu kecil sehingga overhead lebih besar dari komputasi. Pakai resolusi lebih besar atau kernel lebih besar |
| Hasil antar run berbeda-beda | Wajar. Tutup aplikasi lain, naikkan pengulangan, dan gunakan rata-rata |
| Halaman tidak muncul di GitHub Pages | Pastikan `index.html` ada di root dan Pages memakai folder `/ (root)` |

## 15. Batasan
- Utilisasi CPU hanya estimasi karena browser tidak dapat membaca beban sistem seperti `psutil`.
- Jumlah core mengikuti `navigator.hardwareConcurrency` (core logis, termasuk hyper-threading).
- Validasi batch memakai hash keluaran, bukan perbandingan piksel penuh, untuk menghemat memori.
- Hasil waktu bergantung pada perangkat, browser, dan beban sistem saat pengujian.

## 16. Tim
Adam Jhordy, Aditya Wicaksono, Agustinus Mario Risti P., Arjuna Raywa Defrian F.
