# Gaussian Blur Paralel Lab

Penerapan komputasi paralel pada algoritma filter Gaussian Blur untuk pengolahan citra digital.
Proyek UAS Komputasi Paralel, Program Studi Rekayasa Sistem Komputer, Universitas Tanjungpura.

Aplikasi web ini membandingkan eksekusi **serial (1 core)** dengan **paralel (multi-core)** langsung di browser
menggunakan Web Worker. Tidak perlu instalasi atau server khusus.

## Fitur
- Skenario 1: citra tunggal (hingga 4K), image partitioning horizontal + halo padding r = floor(n/2), stitching.
- Skenario 2: batch processing (8 sampai 50 citra), antrean tugas antar worker.
- Metrik: waktu eksekusi, speedup, efisiensi, estimasi utilisasi CPU, MSE serial vs paralel.
- Visual: citra asli, hasil serial, hasil paralel, peta selisih, zoom area sambungan chunk.
- Grafik waktu, speedup, efisiensi, utilisasi CPU; tabel data; ekspor CSV; analisis otomatis.

## Struktur
```
index.html          halaman utama
assets/style.css    tampilan
assets/app.js       logika (kernel Gaussian, partisi, worker, grafik)
python/             kode Python referensi (multiprocessing + matplotlib)
```

## Menjalankan
Buka `index.html` di browser. Jika Web Worker diblokir saat membuka lewat `file://`, jalankan server lokal:
```
python -m http.server 8000
```
lalu buka http://localhost:8000

## Publish ke GitHub Pages
1. Push semua berkas ke repositori GitHub.
2. Settings > Pages > Source: Deploy from a branch, pilih `main` dan folder `/ (root)`.
3. Situs aktif di `https://<username>.github.io/<nama-repo>/`.

## Catatan
Utilisasi CPU di web adalah estimasi (total waktu komputasi worker dibagi jumlah core x waktu total),
karena browser tidak dapat membaca beban sistem seperti `psutil`.

## Tim
Adam Jhordy, Aditya Wicaksono, Agustinus Mario Risti P., Arjuna Raywa Defrian F.
