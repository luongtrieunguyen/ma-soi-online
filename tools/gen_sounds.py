"""Tổng hợp âm thanh hiệu ứng (không cần tải file có bản quyền).

- rooster.mp3: tiếng gà gáy "ò-ó-o-o" (4 âm tiết, âm cuối kéo dài)
- owl.mp3:     tiếng cú "hú-hù" lúc trời tối
Chạy: python gen_sounds.py <thư-mục-đầu-ra>   (cần numpy + ffmpeg)
Muốn tiếng thật hơn: thay file bằng bản ghi CC0 (pixabay.com/sound-effects) cùng tên.
"""
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

SR = 44100


def envelope(n, attack=0.02, release=0.08):
    env = np.ones(n)
    a = max(1, int(attack * SR))
    r = max(1, int(release * SR))
    env[:a] = np.linspace(0, 1, a)
    env[-r:] *= np.linspace(1, 0, r)
    return env


def voiced(f_start, f_peak, f_end, dur, brightness=1.0, rasp=0.15):
    """Âm có cao độ: đường cao độ lên rồi xuống + nhiều hài âm + chút khàn."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    half = n // 3
    f = np.concatenate([
        np.linspace(f_start, f_peak, half),
        np.linspace(f_peak, f_end, n - half),
    ])
    f = f * (1 + 0.012 * np.sin(2 * np.pi * 28 * t))  # rung
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.zeros(n)
    for k in range(1, 14):
        amp = (1 / k) ** (1.2 / brightness)
        # formant quanh 1.5-2.5 kHz cho tiếng "chói" kiểu gà
        formant = np.exp(-((k * f - 2000) / 1100) ** 2) * 1.6 + 0.35
        sig += amp * formant * np.sin(k * phase)
    noise = np.random.default_rng(1).normal(0, 1, n)
    sig += rasp * noise * (np.abs(np.sin(phase / 2)))
    return sig * envelope(n)


def silence(d):
    return np.zeros(int(d * SR))


def rooster():
    parts = [
        voiced(520, 760, 700, 0.16), silence(0.04),
        voiced(700, 900, 860, 0.17), silence(0.04),
        voiced(860, 1050, 980, 0.20), silence(0.03),
        voiced(980, 1120, 620, 0.95, rasp=0.22),
    ]
    sig = np.concatenate(parts)
    # vang nhẹ
    echo = np.zeros_like(sig)
    d = int(0.11 * SR)
    echo[d:] = sig[:-d] * 0.25
    return sig + echo


def owl():
    def hoot(f0, dur):
        n = int(dur * SR)
        t = np.arange(n) / SR
        f = np.linspace(f0 * 1.05, f0 * 0.92, n)
        ph = 2 * np.pi * np.cumsum(f) / SR
        s = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.05 * np.random.default_rng(2).normal(0, 1, n)
        s *= np.sin(np.pi * np.minimum(1, t / dur)) ** 1.5
        return s
    return np.concatenate([
        hoot(380, 0.35), silence(0.12), hoot(360, 0.22), silence(0.06), hoot(350, 0.6),
    ])


def save(sig, path: Path):
    sig = sig / (np.max(np.abs(sig)) + 1e-9) * 0.85
    pcm = (sig * 32767).astype(np.int16)
    wav = path.with_suffix(".wav")
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav),
                    "-codec:a", "libmp3lame", "-b:a", "96k", str(path)], check=True)
    wav.unlink()


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    save(rooster(), out / "rooster.mp3")
    save(owl(), out / "owl.mp3")
    print("ok")
