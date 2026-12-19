#!/usr/bin/env python3
"""
Train DocEnhanceNet on NVIDIA GPU (CUDA) for Omega Press PDF.
Learns to restore degraded scanned documents (uneven lighting, shadows,
noise, yellowing, low contrast, slight blur) into crisp high-contrast pages.
Exports compact weights to ../models/doc_enhance.json for 100% offline JS inference.
"""
import json
import math
import os
import random
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import Dataset, DataLoader

ROOT = Path(__file__).resolve().parent.parent
OUT_MODEL = ROOT / "models" / "doc_enhance.json"
OUT_CKPT = ROOT / "training" / "checkpoints" / "doc_enhance_best.pt"
OUT_METRICS = ROOT / "training" / "metrics.json"


def seed_all(seed=42):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def load_fonts():
    candidates = [
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\times.ttf",
        r"C:\Windows\Fonts\cour.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\calibri.ttf",
    ]
    paths = [p for p in candidates if os.path.exists(p)]
    fonts = []
    for p in paths:
        for sz in (11, 13, 16, 20, 26):
            try:
                fonts.append(ImageFont.truetype(p, sz))
            except OSError:
                pass
    if not fonts:
        fonts.append(ImageFont.load_default())
    return fonts


WORDS = [
    "INVOICE", "TOTAL", "DOCUMENT", "OMEGA", "PRESS", "PAGE", "REPORT", "AUDIT",
    "SUMMARY", "SECTION", "AMOUNT", "DATE", "NUMBER", "ADDRESS", "SIGNATURE",
    "APPROVED", "CONFIDENTIAL", "CONTRACT", "AGREEMENT", "CHAPTER", "TABLE",
    "PDF", "PRINT", "COLOUR", "OFFSET", "CMYK", "RESOLUTION", "SCAN", "OCR",
    "India", "Bengaluru", "Mumbai", "2026", "12,450.00", "98.5%", "300dpi",
    "the", "and", "for", "with", "that", "from", "this", "will", "have", "copy",
    "page", "text", "form", "data", "line", "mark", "crop", "trim", "bleed",
]


def render_clean_patch(size, fonts, rng):
    img = Image.new("L", (size, size), 252)
    draw = ImageDraw.Draw(img)

    # Random document elements: paragraphs, headings, tables, stamps, rules
    kind = rng.random()
    if kind < 0.72:
        y = rng.randint(6, 18)
        while y < size - 14:
            font = rng.choice(fonts)
            line = " ".join(rng.choices(WORDS, k=rng.randint(3, 8)))
            ink = rng.randint(5, 40)
            draw.text((rng.randint(6, 16), y), line, fill=ink, font=font)
            y += rng.randint(14, 30)
            if rng.random() < 0.25:
                draw.line((8, y - 4, size - 8, y - 4), fill=rng.randint(20, 90), width=rng.choice([1, 2]))
    else:
        # Table / form grid
        step_x = rng.randint(28, 52)
        step_y = rng.randint(20, 32)
        for x in range(8, size - 8, step_x):
            draw.line((x, 8, x, size - 8), fill=rng.randint(15, 65), width=1)
        for y in range(8, size - 8, step_y):
            draw.line((8, y, size - 8, y), fill=rng.randint(15, 65), width=1)
            font = rng.choice(fonts[: min(len(fonts), 8)])
            for x in range(12, size - 24, step_x):
                draw.text((x, y + 4), rng.choice(WORDS)[:6], fill=rng.randint(5, 35), font=font)

    return np.asarray(img, dtype=np.float32) / 255.0


def degrade_patch(clean, rng):
    h, w = clean.shape
    arr = clean.copy()

    # 1. Slight defocus blur
    if rng.random() < 0.55:
        radius = rng.uniform(0.3, 0.95)
        pil = Image.fromarray((arr * 255).clip(0, 255).astype(np.uint8))
        arr = np.asarray(pil.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255.0

    # 2. Contrast reduction & paper tint/darkening
    bg = rng.uniform(0.68, 0.96)
    ink = rng.uniform(0.12, 0.42)
    arr = ink + (bg - ink) * arr

    # 3. Uneven lighting / shadow gradient
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    angle = rng.uniform(0, 2 * math.pi)
    grad = ((xx / w - 0.5) * math.cos(angle) + (yy / h - 0.5) * math.sin(angle))
    strength = rng.uniform(0.08, 0.28)
    arr = arr * (1.0 - strength * (grad + 0.5))

    # 4. Soft local shadow blob
    if rng.random() < 0.45:
        cx, cy = rng.uniform(0, w), rng.uniform(0, h)
        rad = rng.uniform(w * 0.25, w * 0.75)
        blob = np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * rad * rad))
        arr = arr * (1.0 - rng.uniform(0.08, 0.22) * blob)

    # 5. Sensor Gaussian noise
    sigma = rng.uniform(0.015, 0.055)
    arr = arr + rng.normal(0.0, sigma, arr.shape).astype(np.float32)

    # 6. Occasional salt-and-pepper scanner dust
    if rng.random() < 0.35:
        mask = rng.random(arr.shape)
        arr[mask < 0.002] = rng.uniform(0.05, 0.25)
        arr[mask > 0.9985] = rng.uniform(0.88, 1.0)

    return np.clip(arr, 0.0, 1.0).astype(np.float32)


class SyntheticDocDataset(Dataset):
    def __init__(self, count=1200, size=128, seed=123):
        rng_np = np.random.default_rng(seed)
        rng_py = random.Random(seed)
        fonts = load_fonts()
        self.clean = []
        self.degraded = []
        for _ in range(count):
            c = render_clean_patch(size, fonts, rng_py)
            d = degrade_patch(c, rng_np)
            self.clean.append(c)
            self.degraded.append(d)

    def __len__(self):
        return len(self.clean)

    def __getitem__(self, idx):
        x = torch.from_numpy(self.degraded[idx]).unsqueeze(0)
        y = torch.from_numpy(self.clean[idx]).unsqueeze(0)
        return x, y


class DocEnhanceNet(nn.Module):
    """Compact 3-layer residual CNN designed for fast GPU training & offline JS inference."""
    def __init__(self, hidden=12):
        super().__init__()
        self.conv1 = nn.Conv2d(1, hidden, kernel_size=3, padding=1)
        self.conv2 = nn.Conv2d(hidden, hidden, kernel_size=3, padding=1)
        self.conv3 = nn.Conv2d(hidden, 1, kernel_size=3, padding=1)

    def forward(self, x):
        h = F.relu(self.conv1(x))
        h = F.relu(self.conv2(h))
        return torch.clamp(x + self.conv3(h), 0.0, 1.0)


def edge_loss(pred, target):
    dx_p = pred[:, :, :, 1:] - pred[:, :, :, :-1]
    dx_t = target[:, :, :, 1:] - target[:, :, :, :-1]
    dy_p = pred[:, :, 1:, :] - pred[:, :, :-1, :]
    dy_t = target[:, :, 1:, :] - target[:, :, :-1, :]
    return F.l1_loss(dx_p, dx_t) + F.l1_loss(dy_p, dy_t)


def psnr(mse):
    if mse <= 1e-10:
        return 100.0
    return float(10.0 * math.log10(1.0 / mse))


def export_json_weights(model, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    def rnd(t):
        return [round(float(v), 6) for v in t.detach().cpu().reshape(-1).tolist()]

    payload = {
        "name": "DocEnhanceNet",
        "version": "1.0",
        "hidden": int(model.conv1.out_channels),
        "kernel": 3,
        "layers": [
            {"w": rnd(model.conv1.weight), "b": rnd(model.conv1.bias)},
            {"w": rnd(model.conv2.weight), "b": rnd(model.conv2.bias)},
            {"w": rnd(model.conv3.weight), "b": rnd(model.conv3.bias)},
        ],
    }
    path.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")


def main():
    seed_all(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    gpu_name = torch.cuda.get_device_name(0) if device.type == "cuda" else "CPU"
    print(f"[DocEnhanceNet] Device: {device} ({gpu_name})")

    t0 = time.time()
    print("[DocEnhanceNet] Generating synthetic PDF document dataset (1600 train, 240 val)...")
    train_ds = SyntheticDocDataset(count=1600, size=128, seed=42)
    val_ds = SyntheticDocDataset(count=240, size=128, seed=999)
    train_dl = DataLoader(train_ds, batch_size=32, shuffle=True, pin_memory=(device.type == "cuda"))
    val_dl = DataLoader(val_ds, batch_size=32, shuffle=False, pin_memory=(device.type == "cuda"))

    model = DocEnhanceNet(hidden=12).to(device)
    params = sum(p.numel() for p in model.parameters())
    print(f"[DocEnhanceNet] Parameters: {params:,}")

    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-4)
    epochs = 28
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
    use_amp = device.type == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    # Baseline degraded PSNR
    base_mse = 0.0
    for x, y in val_dl:
        base_mse += F.mse_loss(x, y, reduction="sum").item()
    base_mse /= len(val_ds) * 128 * 128
    base_psnr = psnr(base_mse)
    print(f"[DocEnhanceNet] Baseline degraded val PSNR: {base_psnr:.2f} dB (MSE={base_mse:.5f})")

    OUT_CKPT.parent.mkdir(parents=True, exist_ok=True)
    best_psnr = -1.0
    history = []

    train_start = time.time()
    for epoch in range(1, epochs + 1):
        model.train()
        tr_loss = 0.0
        for x, y in train_dl:
            x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda", enabled=use_amp):
                pred = model(x)
                loss = F.l1_loss(pred, y) + 0.35 * edge_loss(pred, y) + 0.25 * F.mse_loss(pred, y)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            tr_loss += loss.item() * x.size(0)
        sched.step()
        tr_loss /= len(train_ds)

        model.eval()
        val_mse = 0.0
        with torch.no_grad():
            for x, y in val_dl:
                x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
                with torch.amp.autocast("cuda", enabled=use_amp):
                    pred = model(x)
                val_mse += F.mse_loss(pred.float(), y.float(), reduction="sum").item()
        val_mse /= len(val_ds) * 128 * 128
        val_psnr = psnr(val_mse)
        history.append({"epoch": epoch, "loss": round(tr_loss, 5), "val_psnr": round(val_psnr, 2)})

        if val_psnr > best_psnr:
            best_psnr = val_psnr
            torch.save(model.state_dict(), OUT_CKPT)

        if epoch == 1 or epoch % 4 == 0 or epoch == epochs:
            print(f"  Epoch {epoch:02d}/{epochs} | loss={tr_loss:.4f} | val_psnr={val_psnr:.2f} dB | best={best_psnr:.2f} dB")

    train_secs = time.time() - train_start
    peak_vram_mb = (torch.cuda.max_memory_allocated() / (1024 * 1024)) if device.type == "cuda" else 0.0

    # Reload best and export JSON weights for offline JS inference
    model.load_state_dict(torch.load(OUT_CKPT, map_location="cpu", weights_only=True))
    export_json_weights(model, OUT_MODEL)

    metrics = {
        "model": "DocEnhanceNet",
        "device": gpu_name,
        "torch_version": torch.__version__,
        "cuda_available": torch.cuda.is_available(),
        "parameters": params,
        "epochs": epochs,
        "train_samples": len(train_ds),
        "val_samples": len(val_ds),
        "baseline_psnr_db": round(base_psnr, 2),
        "best_val_psnr_db": round(best_psnr, 2),
        "psnr_gain_db": round(best_psnr - base_psnr, 2),
        "train_seconds": round(train_secs, 2),
        "peak_vram_mb": round(peak_vram_mb, 1),
        "weights_bytes": OUT_MODEL.stat().st_size,
        "history": history,
    }
    OUT_METRICS.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"[DocEnhanceNet] DONE in {train_secs:.2f}s | Peak VRAM: {peak_vram_mb:.1f} MB | PSNR gain: +{metrics['psnr_gain_db']:.2f} dB")
    print(f"[DocEnhanceNet] Exported weights -> {OUT_MODEL} ({metrics['weights_bytes']:,} bytes)")


if __name__ == "__main__":
    main()
