"""Tổng hợp âm thanh hiệu ứng (không cần tải file có bản quyền).

- rooster.mp3: tiếng gà gáy "ò-ó-o-o" (4 âm tiết, âm cuối kéo dài)
- crickets.mp3: tiếng ve/dế kêu lúc trời tối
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


def bandpass(sig, lo, hi):
    """Lọc thông dải đơn giản bằng FFT."""
    spec = np.fft.rfft(sig)
    freqs = np.fft.rfftfreq(len(sig), 1 / SR)
    mask = np.exp(-((np.clip(lo - freqs, 0, None) / (lo * 0.25 + 1)) ** 2)) * np.exp(
        -((np.clip(freqs - hi, 0, None) / (hi * 0.25 + 1)) ** 2)
    )
    return np.fft.irfft(spec * mask, len(sig))


def crow_syllable(f_points, dur, rough=0.35, seed=0):
    """Âm tiết gà gáy: cao độ theo các điểm f_points, nhiều hài âm, rung mạnh, khàn."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    xp = np.linspace(0, n - 1, len(f_points))
    f = np.interp(np.arange(n), xp, f_points)
    f = f * (1 + 0.03 * np.sin(2 * np.pi * 11 * t) + 0.01 * rng.normal(0, 1, n).cumsum() / np.sqrt(n))
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.zeros(n)
    for k in range(1, 18):
        # 2 vùng cộng hưởng (formant) ~1.3 kHz và ~3 kHz → tiếng chói, "rát cổ"
        fk = k * f
        gain = 1.3 * np.exp(-((fk - 1300) / 500) ** 2) + 0.9 * np.exp(-((fk - 3000) / 800) ** 2) + 0.12
        sig += gain / k ** 0.6 * np.sin(k * phase)
    # độ nhám: điều biên ~ 90 Hz + nhiễu lọc dải
    sig *= 1 + rough * np.sin(2 * np.pi * 90 * t)
    noise = bandpass(rng.normal(0, 1, n), 900, 3500) * 0.25 * rough
    sig = sig / np.max(np.abs(sig)) + noise
    env = envelope(n, attack=0.015, release=min(0.12, dur * 0.3))
    return sig * env


def rooster():
    """Ò - ó - o - ooo: 3 tiếng ngắn đi lên, tiếng cuối dài, vút cao rồi hạ, khàn dần."""
    parts = [
        crow_syllable([480, 640, 620], 0.13, seed=1), silence(0.035),
        crow_syllable([620, 820, 790], 0.12, seed=2), silence(0.03),
        crow_syllable([780, 980, 960], 0.20, seed=3), silence(0.025),
        crow_syllable([940, 1080, 1060, 1000, 880, 640], 1.05, rough=0.5, seed=4),
    ]
    sig = np.concatenate(parts)
    # tiếng vọng xa ngoài sân
    out = sig.copy()
    for delay, gain in ((0.09, 0.22), (0.21, 0.12)):
        d = int(delay * SR)
        out[d:] += sig[:-d] * gain
    return np.concatenate([out, silence(0.3)])


def crickets(dur=3.6):
    """Tiếng ve/dế kêu ban đêm: nhiều con, mỗi tiếng kêu là chuỗi xung ~4-5 kHz."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    rng = np.random.default_rng(7)
    for carrier, pulse_rate, chirp_every, offset, gain in (
        (4600, 32, 0.62, 0.05, 1.0),
        (4150, 28, 0.81, 0.33, 0.7),
        (5100, 36, 0.47, 0.18, 0.45),
        (3900, 25, 1.05, 0.6, 0.35),
    ):
        tone = np.sin(2 * np.pi * carrier * t + rng.uniform(0, 6))
        pulses = (np.sin(2 * np.pi * pulse_rate * t) > 0.2).astype(float)
        cyc = ((t - offset) % chirp_every) / chirp_every
        gate = (cyc < 0.22).astype(float) * (t > offset)
        gate = np.convolve(gate * pulses, np.ones(80) / 80, mode="same")
        out += gain * tone * gate
    # nền đêm rất nhỏ (gió nhẹ)
    out += 0.04 * bandpass(rng.normal(0, 1, n), 200, 1200)
    return out * envelope(n, attack=0.4, release=0.6)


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
    save(crickets(), out / "crickets.mp3")
    print("ok")
