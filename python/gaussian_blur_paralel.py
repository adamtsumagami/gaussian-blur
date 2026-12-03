import os

# Batas thread BLAS/NumPy WAJIB di-set sebelum import numpy agar mode serial
# tidak diam-diam multithreaded.
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
os.environ["NUMEXPR_NUM_THREADS"] = "1"

import argparse
import csv
import time
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import shared_memory

import numpy as np
import psutil
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image

# ============================================================================
# Konfigurasi eksperimen
# ============================================================================
SIGMA = 2.0
KERNEL_SIZES = [7, 11]
SINGLE_SIZE = (3840, 2160)   # Skenario 1: 4K Ultra HD (W, H)
BATCH_SIZE = (1920, 1080)    # Skenario 2: Full HD
BATCH_COUNT = 50
DATASET_DIR = "dataset"
OUTPUT_DIR = "output"
RNG_SEED = 42


# ============================================================================
# MODUL 1 - INPUT DATA
# Memuat citra (H, W, C) dan membangkitkan kernel Gaussian 2D (Persamaan 2.1)
# ============================================================================
def load_image(path):
    """Baca citra -> array NumPy (H, W, C) float32, C=3 (RGB)."""
    img = Image.open(path).convert("RGB")
    return np.asarray(img, dtype=np.float32)


def save_image(path, arr):
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    Image.fromarray(arr).save(path)


def gaussian_kernel_2d(kernel_size, sigma):
    """G(x, y) = [1 / (2*pi*sigma^2)] * exp(-(x^2 + y^2) / (2*sigma^2)), dinormalisasi sum=1."""
    r = kernel_size // 2
    ax = np.arange(-r, r + 1, dtype=np.float64)
    xx, yy = np.meshgrid(ax, ax)
    kernel = (1.0 / (2.0 * np.pi * sigma**2)) * np.exp(-(xx**2 + yy**2) / (2.0 * sigma**2))
    return (kernel / kernel.sum()).astype(np.float32)


def _synth_base(width, height, rng, phase_x=0.0, phase_y=0.0):
    """Citra sintetis deterministik: gradien sinusoidal + lingkaran acak."""
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    base = 127.0 + 60.0 * np.sin(xx / 220.0 + phase_x) + 50.0 * np.cos(yy / 170.0 + phase_y)
    for _ in range(6):
        cx, cy = rng.uniform(0, width), rng.uniform(0, height)
        rad = rng.uniform(min(width, height) * 0.05, min(width, height) * 0.18)
        val = rng.uniform(30, 230)
        mask = (xx - cx) ** 2 + (yy - cy) ** 2 < rad**2
        base[mask] = val
    return np.clip(base, 0, 255)


def _add_noise(img, rng, sp_amount=0.02, gauss_sigma=18.0):
    noisy = img.copy()
    # Salt-and-pepper (impulse noise)
    salt_pepper = rng.random(noisy.shape[:2])
    noisy[salt_pepper < sp_amount / 2] = 0.0
    noisy[salt_pepper > 1 - sp_amount / 2] = 255.0
    # Gaussian noise (sensor thermal noise)
    noisy = noisy + rng.normal(0.0, gauss_sigma, noisy.shape).astype(np.float32)
    return np.clip(noisy, 0, 255)


def generate_dataset_if_missing(batch_count=BATCH_COUNT):
    """Skenario 3.3: 1 citra 4K bernoise + N citra batch Full HD. Skip jika sudah ada."""
    single_path = os.path.join(DATASET_DIR, "skenario1_4k.png")
    batch_dir = os.path.join(DATASET_DIR, "batch")
    os.makedirs(batch_dir, exist_ok=True)

    if not os.path.exists(single_path):
        print(f"[Dataset] Membangkitkan citra 4K {SINGLE_SIZE[0]}x{SINGLE_SIZE[1]} ...")
        rng = np.random.default_rng(RNG_SEED)
        base = _synth_base(SINGLE_SIZE[0], SINGLE_SIZE[1], rng)
        img = np.stack([base, np.roll(base, 80, axis=1), np.roll(base, 160, axis=0)], axis=-1)
        save_image(single_path, _add_noise(img, rng))

    existing = [f for f in os.listdir(batch_dir) if f.lower().endswith((".jpg", ".png"))]
    if len(existing) < batch_count:
        print(f"[Dataset] Membangkitkan {batch_count} citra batch {BATCH_SIZE[0]}x{BATCH_SIZE[1]} ...")
        for i in range(batch_count):
            p = os.path.join(batch_dir, f"batch_{i:03d}.jpg")
            if os.path.exists(p):
                continue
            rng = np.random.default_rng(RNG_SEED + 1000 + i)
            base = _synth_base(BATCH_SIZE[0], BATCH_SIZE[1], rng,
                               phase_x=rng.uniform(0, 6.28), phase_y=rng.uniform(0, 6.28))
            img = np.stack([base,
                            np.clip(base * 0.85 + 20, 0, 255),
                            np.clip(255 - base * 0.7, 0, 255)], axis=-1)
            save_image(p, _add_noise(img, rng))

    batch_paths = sorted(os.path.join(batch_dir, f) for f in os.listdir(batch_dir)
                         if f.lower().endswith((".jpg", ".png")))
    return single_path, batch_paths[:batch_count]


# ============================================================================
# MODUL 2 - PARTITIONING & HALO PADDING
# Pemotongan horizontal (image partitioning) + halo r = floor(kernel_width/2)
# ============================================================================
def add_halo(img, r):
    """Overlapping padding setebal radius kernel r pada setiap sisi (mode edge)."""
    return np.pad(img, ((r, r), (r, r), (0, 0)), mode="edge")


def partition_rows(h, n_parts):
    """Pembagian horizontal menjadi n_parts sub-matriks: list (row_start, row_end)."""
    bounds = np.linspace(0, h, n_parts + 1).astype(int)
    return [(int(bounds[i]), int(bounds[i + 1])) for i in range(n_parts) if bounds[i] < bounds[i + 1]]


def stitch_and_trim(parts):
    """Modul 4 (bagian stitching): halo tidak ikut dikembalikan worker, sehingga
    gabung kembali berurutan dengan np.vstack sudah menjadi bentuk final."""
    return np.vstack(parts)


def mse(a, b):
    return float(np.mean((a.astype(np.float64) - b.astype(np.float64)) ** 2))


# ============================================================================
# MODUL 3 - EXECUTION ENGINE
# Konvolusi 2D eksplisit O(k^2) per piksel. Mode serial (1 core) dan paralel
# (concurrent.futures.ProcessPoolExecutor).
# ============================================================================
def _convolve_core(padded_region, kernel, out_h, out_w, out=None, tile_rows=32):
    """
    Konvolusi eksplisit: untuk setiap elemen kernel (i, j), kalikan bobot dengan
    irisan bergeser dari citra ter-pad, akumulasi ke output. Kompleksitas O(k^2)
    per piksel. Urutan penjumlahan identik antara serial dan paralel -> MSE = 0.0.

    Loop tiling per `tile_rows` baris output agar irisan kernel tinggal di cache
    L2/L3 (tanpa tiling, array se-gambar di-stream dari RAM k^2 kali dan operasi
    jadi memory-bound sehingga multi-core tidak diskalakan). Tiling tidak mengubah
    urutan akumulasi per piksel.
    """
    k = kernel.shape[0]
    channels = padded_region.shape[2]
    if out is None:
        out = np.zeros((out_h, out_w, channels), dtype=np.float32)
    else:
        out[:] = 0.0
    for ts in range(0, out_h, tile_rows):
        te = min(ts + tile_rows, out_h)
        th = te - ts
        tile = np.zeros((th, out_w, channels), dtype=np.float32)
        tmp = np.empty_like(tile)
        for i in range(k):
            for j in range(k):
                np.multiply(padded_region[ts + i:te + i, j:j + out_w], kernel[i, j], out=tmp)
                tile += tmp
        out[ts:te] = tile
    return out


def _shm_worker(task):
    shm_in_name, in_shape, shm_out_name, out_shape, kernel, s, e, r = task
    shm_in = shared_memory.SharedMemory(name=shm_in_name)
    shm_out = shared_memory.SharedMemory(name=shm_out_name)
    try:
        padded = np.ndarray(in_shape, np.float32, buffer=shm_in.buf)
        out_full = np.ndarray(out_shape, np.float32, buffer=shm_out.buf)
        halo = padded[s:e + 2 * r]  # zero-copy view: baris [s-r, e+r) dari citra ter-pad
        _convolve_core(halo, kernel, e - s, halo.shape[1] - 2 * r, out=out_full[s:e])
    finally:
        shm_in.close()
        shm_out.close()
    return s


def _batch_worker(task):
    path, kernel = task
    img = load_image(path)
    out = convolve_serial(img, kernel)  # full-image explicit conv per citra
    return np.clip(out, 0, 255).astype(np.uint8)


def convolve_serial(img, kernel):
    r = kernel.shape[0] // 2
    padded = add_halo(img, r)
    return _convolve_core(padded, kernel, img.shape[0], img.shape[1])


def convolve_parallel(img, kernel, n_proc, pool):
    """
    Citra di-pad sekali ke shared memory; tiap worker menempel ke region-nya dan
    menulis slab hasilnya langsung ke shared memory output (zero-copy, tanpa pickle
    data piksel). Penggabungan akhir adalah salinan dari buffer terurut baris.
    """
    r = kernel.shape[0] // 2
    h, w, c = img.shape
    padded = add_halo(img, r)
    out_shape = (h, w, c)

    shm_in = shared_memory.SharedMemory(create=True, size=padded.nbytes)
    shm_out = shared_memory.SharedMemory(create=True, size=int(np.prod(out_shape)) * 4)
    try:
        np.ndarray(padded.shape, np.float32, buffer=shm_in.buf)[:] = padded
        del padded
        tasks = [(shm_in.name, (h + 2 * r, w + 2 * r, c), shm_out.name, out_shape,
                  kernel, s, e, r)
                 for s, e in partition_rows(h, n_proc)]
        list(pool.map(_shm_worker, tasks))
        result = np.ndarray(out_shape, np.float32, buffer=shm_out.buf).copy()
    finally:
        shm_in.close()
        shm_in.unlink()
        shm_out.close()
        shm_out.unlink()
    return result


def batch_parallel(batch_paths, kernel, n_proc, pool):
    """Paralelisasi per-citra: wall-time total untuk seluruh batch."""
    tasks = [(p, kernel) for p in batch_paths]
    return list(pool.map(_batch_worker, tasks))  # uint8 results, urutan sama


# ============================================================================
# MODUL 4 - STITCHING & EVALUASI
# Gabung, validasi MSE, catat execution time, speedup, efisiensi, CPU utilization
# ============================================================================
def run_once(img, kernel, n_proc, pool):
    """Jalankan satu blur, kembalikan (runtime_s, cpu_util_pct, result)."""
    psutil.cpu_percent(interval=None)  # prime penghitung
    t0 = time.perf_counter()
    if n_proc == 1:
        out = convolve_serial(img, kernel)
    else:
        out = convolve_parallel(img, kernel, n_proc, pool)
    elapsed = time.perf_counter() - t0
    cpu_util = psutil.cpu_percent(interval=None)
    return elapsed, cpu_util, out


def run_batch_once(batch_paths, kernel, n_proc, pool):
    """Batch: wall-time total + uint8 outputs (untuk MSE vs baseline serial)."""
    psutil.cpu_percent(interval=None)
    t0 = time.perf_counter()
    if n_proc == 1:
        outs = [np.clip(convolve_serial(load_image(p), kernel), 0, 255).astype(np.uint8)
                for p in batch_paths]
    else:
        outs = batch_parallel(batch_paths, kernel, n_proc, pool)
    elapsed = time.perf_counter() - t0
    cpu_util = psutil.cpu_percent(interval=None)
    return elapsed, cpu_util, outs


def sweep_cores(max_logical):
    """1 (serial), 2, 4, ... hingga core logical maksimal; sertakan core fisik bila berbeda."""
    cores = {1}
    c = 2
    while c <= max_logical:
        cores.add(c)
        c *= 2
    phys = psutil.cpu_count(logical=False) or max_logical
    cores.add(max_logical)
    cores.add(min(phys, max_logical))
    return sorted(c for c in cores if 1 <= c <= max_logical)


def benchmark_scenario(label, images, paths, kernel_sizes, core_list, reps, pool):
    """
    Ukur setiap kombinasi (kernel, core).
    images=None untuk mode batch (worker membaca dari paths); paths=None untuk mode tunggal.
    """
    is_batch = images is None
    rows = []

    def as_u8(arr):
        return np.clip(arr, 0, 255).astype(np.uint8)

    for ksize in kernel_sizes:
        kernel = gaussian_kernel_2d(ksize, SIGMA)

        # --- baseline serial ---
        t0 = time.perf_counter()
        if is_batch:
            cpu_util0 = None
            serial_outs = []
            psutil.cpu_percent(interval=None)
            t_start = time.perf_counter()
            for p in paths:
                serial_outs.append(as_u8(convolve_serial(load_image(p), kernel)))
            t_serial = time.perf_counter() - t_start
            cpu_serial = psutil.cpu_percent(interval=None)
            if reps > 1:
                ts = [t_serial]
                for _ in range(reps - 1):
                    psutil.cpu_percent(interval=None)
                    ts_start = time.perf_counter()
                    for p in paths:
                        convolve_serial(load_image(p), kernel)
                    ts.append(time.perf_counter() - ts_start)
                t_serial = float(np.mean(ts))
        else:
            img = images[0]
            t_serial, cpu_serial, out_serial = run_once(img, kernel, 1, pool)
            if reps > 1:
                ts = [t_serial]
                for _ in range(reps - 1):
                    t2, _, _ = run_once(img, kernel, 1, pool)
                    ts.append(t2)
                t_serial = float(np.mean(ts))
            serial_outs = [as_u8(out_serial)]

        for p in core_list:
            if p == 1:
                outs, t_par, cpu_par = serial_outs, t_serial, cpu_serial
            elif is_batch:
                t_par, cpu_par, outs = run_batch_once(paths, kernel, p, pool)
                if reps > 1:
                    ts = [t_par]
                    for _ in range(reps - 1):
                        t2, _, _ = run_batch_once(paths, kernel, p, pool)
                        ts.append(t2)
                    t_par = float(np.mean(ts))
            else:
                t_par, cpu_par, out_par = run_once(images[0], kernel, p, pool)
                if reps > 1:
                    ts = [t_par]
                    for _ in range(reps - 1):
                        t2, _, _ = run_once(images[0], kernel, p, pool)
                        ts.append(t2)
                    t_par = float(np.mean(ts))
                outs = [as_u8(out_par)]

            mse_val = max(mse(serial_outs[i], outs[i]) for i in range(len(outs)))
            n_img = len(outs)
            speedup = t_serial / t_par if t_par > 0 else float("nan")
            efficiency = (speedup / p) * 100.0
            rows.append({
                "skenario": label,
                "kernel": f"{ksize}x{ksize}",
                "sigma": SIGMA,
                "core": p,
                "jumlah_citra": n_img,
                "waktu_detik": round(t_par, 4),
                "speedup": round(speedup, 4),
                "efisiensi_persen": round(efficiency, 2),
                "cpu_utilization_persen": round(float(cpu_par if cpu_par is not None else 0.0), 2),
                "mse": mse_val,
            })
            print(f"[{label}] kernel={ksize}x{ksize} core={p:>2} | "
                  f"waktu={t_par:8.3f}s speedup={speedup:6.2f}x "
                  f"efisiensi={efficiency:6.2f}% cpu={float(cpu_par or 0.0):5.1f}% mse={mse_val:.3e}")
    return rows


def write_csv(rows, path):
    fields = ["skenario", "kernel", "sigma", "core", "jumlah_citra", "waktu_detik",
              "speedup", "efisiensi_persen", "cpu_utilization_persen", "mse"]
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)


# ============================================================================
# VISUALISASI (Bab III 3.8)
# ============================================================================
def plot_time(rows, path):
    fig, ax = plt.subplots(figsize=(9, 5))
    for label in sorted({r["skenario"] for r in rows}):
        for ksize in sorted({r["kernel"] for r in rows}):
            sub = [r for r in rows if r["skenario"] == label and r["kernel"] == ksize]
            sub.sort(key=lambda r: r["core"])
            ax.plot([r["core"] for r in sub], [r["waktu_detik"] for r in sub],
                    marker="o", label=f"{label} | {ksize}")
    ax.set_xlabel("Jumlah Core CPU")
    ax.set_ylabel("Waktu Eksekusi (detik)")
    ax.set_title("Waktu Eksekusi vs Jumlah Core CPU")
    ax.set_xticks(sorted({r["core"] for r in rows}))
    ax.grid(True, alpha=0.3)
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)


def plot_speedup_efficiency(rows, path):
    fig, axes = plt.subplots(1, 2, figsize=(11, 5))
    for label in sorted({r["skenario"] for r in rows}):
        for ksize in sorted({r["kernel"] for r in rows}):
            sub = [r for r in rows if r["skenario"] == label and r["kernel"] == ksize]
            sub.sort(key=lambda r: r["core"])
            axes[0].plot([r["core"] for r in sub], [r["speedup"] for r in sub],
                         marker="o", label=f"{label} | {ksize}")
            axes[1].plot([r["core"] for r in sub], [r["efisiensi_persen"] for r in sub],
                         marker="s", label=f"{label} | {ksize}")
    max_core = max(r["core"] for r in rows)
    xs = list(range(1, max_core + 1))
    axes[0].plot(xs, xs, "k--", alpha=0.4, label="Speedup ideal")
    axes[0].set_xlabel("Jumlah Core CPU")
    axes[0].set_ylabel("Speedup (S = T_serial / T_paralel)")
    axes[0].set_title("Speedup vs Jumlah Core CPU")
    axes[1].axhline(100.0, color="k", linestyle="--", alpha=0.4, label="Efisiensi ideal 100%")
    axes[1].set_xlabel("Jumlah Core CPU")
    axes[1].set_ylabel("Efisiensi Sistem (%)")
    axes[1].set_title("Efisiensi Sistem vs Jumlah Core CPU")
    for ax in axes:
        ax.grid(True, alpha=0.3)
        ax.legend(fontsize=7)
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)


def plot_visual_comparison(original, serial_out, parallel_out, boundary_row, path):
    h, w = original.shape[:2]
    fig, axes = plt.subplots(1, 3, figsize=(17, 6))
    for ax, img, title in zip(
        axes,
        [original, serial_out, parallel_out],
        ["Citra Asli (Bernoise)", "Hasil Gaussian Blur - Serial", "Hasil Gaussian Blur - Paralel"],
    ):
        ax.imshow(np.clip(img, 0, 255).astype(np.uint8))
        ax.set_title(title)
        ax.axis("off")
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)

    zoom = 160  # setengah tinggi jendela zoom di sekitar boundary
    y0, y1 = max(0, boundary_row - zoom), min(h, boundary_row + zoom)
    x0, x1 = max(0, w // 2 - 200), min(w, w // 2 + 200)
    fig, axes = plt.subplots(1, 3, figsize=(17, 5))
    for ax, img, title in zip(
        axes,
        [original, serial_out, parallel_out],
        ["Zoom Asli", "Zoom Serial", "Zoom Paralel"],
    ):
        ax.imshow(np.clip(img[y0:y1, x0:x1], 0, 255).astype(np.uint8))
        ax.axhline(boundary_row - y0, color="red", linestyle="--", linewidth=1.5, alpha=0.8)
        ax.set_title(f"{title} (garis merah = batas chunk)")
        ax.axis("off")
    fig.tight_layout()
    zoom_path = path.replace(".png", "_zoom.png")
    fig.savefig(zoom_path, dpi=150)
    plt.close(fig)
    return zoom_path


# ============================================================================
# MAIN
# ============================================================================
def main():
    parser = argparse.ArgumentParser(description="Benchmark Gaussian Blur paralel vs serial (proposal penelitian)")
    parser.add_argument("--reps", type=int, default=2, help="repetisi per konfigurasi (rata-rata), default 2")
    parser.add_argument("--batch-count", type=int, default=BATCH_COUNT, help="jumlah citra batch, default 50")
    parser.add_argument("--skip-batch", action="store_true", help="lewati Skenario 2 (batch)")
    parser.add_argument("--skip-4k", action="store_true", help="lewati Skenario 1 (4K)")
    args = parser.parse_args()

    os.makedirs(OUTPUT_DIR, exist_ok=True)

    phys = psutil.cpu_count(logical=False)
    logical = psutil.cpu_count(logical=True)
    core_list = sweep_cores(logical)
    print(f"Core fisik : {phys}")
    print(f"Core logical: {logical}")
    print(f"Konfigurasi pengujian core: {core_list}")
    print(f"Kernel: {KERNEL_SIZES}, sigma={SIGMA}, reps={args.reps}\n")

    single_path, batch_paths = generate_dataset_if_missing(args.batch_count)
    batch_paths = batch_paths[:args.batch_count]

    rows = []
    with ProcessPoolExecutor(max_workers=max(core_list)) as pool:
        if not args.skip_4k:
            print("=== Skenario 1: Citra Tunggal 4K ===")
            img_4k = load_image(single_path)
            rows += benchmark_scenario("Skenario 1 - 4K", [img_4k], None,
                                       KERNEL_SIZES, core_list, args.reps, pool)
            del img_4k

        if not args.skip_batch:
            print("\n=== Skenario 2: Batch Processing ===")
            rows += benchmark_scenario("Skenario 2 - Batch", None, batch_paths,
                                       KERNEL_SIZES, core_list, args.reps, pool)

        csv_path = os.path.join(OUTPUT_DIR, "hasil_metrik.csv")
        write_csv(rows, csv_path)
        print(f"\nCSV tersimpan: {csv_path}")

        if rows:
            plot_time(rows, os.path.join(OUTPUT_DIR, "grafik_waktu_eksekusi.png"))
            plot_speedup_efficiency(rows, os.path.join(OUTPUT_DIR, "grafik_speedup_efisiensi.png"))
            print(f"Grafik tersimpan: {OUTPUT_DIR}/grafik_waktu_eksekusi.png")
            print(f"Grafik tersimpan: {OUTPUT_DIR}/grafik_speedup_efisiensi.png")

        # Perbandingan visual + zoom area sambungan (citra 4K, kernel 7x7, core maksimal)
        if not args.skip_4k:
            print("\nMembuat perbandingan visual + zoom stitching artifact ...")
            img_4k = load_image(single_path)
            kernel = gaussian_kernel_2d(7, SIGMA)
            serial_out = convolve_serial(img_4k, kernel)
            max_p = core_list[-1]
            parallel_out = convolve_parallel(img_4k, kernel, max_p, pool)
            h = img_4k.shape[0]
            bounds = np.linspace(0, h, max_p + 1).astype(int)
            boundary_row = int(bounds[1])  # sambungan chunk pertama
            save_image(os.path.join(OUTPUT_DIR, "hasil_serial_4k.jpg"), serial_out)
            save_image(os.path.join(OUTPUT_DIR, "hasil_paralel_4k.jpg"), parallel_out)
            zoom_path = plot_visual_comparison(
                img_4k, serial_out, parallel_out, boundary_row,
                os.path.join(OUTPUT_DIR, "perbandingan_stitching.png"))
            print(f"Perbandingan visual: {OUTPUT_DIR}/perbandingan_stitching.png")
            print(f"Zoom sambungan     : {zoom_path}")
            print(f"MSE serial vs paralel (kernel 7x7, {max_p} core): "
                  f"{mse(serial_out, parallel_out):.3e}")

    print("\nSelesai. Kolom CSV: skenario, kernel, sigma, core, jumlah_citra,")
    print("waktu_detik, speedup, efisiensi_persen, cpu_utilization_persen, mse")


if __name__ == "__main__":
    main()
