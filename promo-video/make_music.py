"""合成电子氛围配乐（无外部素材），输出 audio/music.wav"""
import numpy as np
import wave

SR = 44100
DUR = 78.0
N = int(SR * DUR)
t = np.arange(N) / SR

# Am9 / Fmaj7 / Cadd9 / G，每和弦 8s，32s 一循环
CHORDS = [
    [110.0, 164.8, 220.0, 261.6, 493.9],   # A2 E3 A3 C4 B4
    [87.3, 130.8, 220.0, 329.6],           # F2 C3 A3 E4
    [130.8, 196.0, 261.6, 329.6, 587.3],   # C3 G3 C4 E4 D5
    [98.0, 146.8, 246.9, 392.0],           # G2 D3 B3 G4
]
SEG = 8.0
XF = 1.6  # 和弦间交叉淡化

def pad_tone(freq, n):
    tt = np.arange(n) / SR
    w = (np.sin(2 * np.pi * freq * tt)
         + 0.35 * np.sin(2 * np.pi * freq * 2 * tt + 0.3)
         + 0.12 * np.sin(2 * np.pi * freq * 3 * tt + 0.9)
         + 0.5 * np.sin(2 * np.pi * (freq + 0.6) * tt + 1.2))
    return w * 0.16

L = np.zeros(N)
R = np.zeros(N)

def add_region(buf, start_s, sig):
    s = int(start_s * SR)
    e = min(N, s + len(sig))
    if s < N:
        buf[s:e] += sig[: e - s]

n_segs = int(np.ceil(DUR / SEG)) + 1
for i in range(n_segs):
    freqs = CHORDS[i % 4]
    n = int((SEG + XF) * SR)
    env = np.ones(n)
    xf = int(XF * SR)
    env[:xf] = np.linspace(0, 1, xf)
    env[-xf:] = np.linspace(1, 0, xf)
    sigL = np.zeros(n)
    sigR = np.zeros(n)
    for k, f in enumerate(freqs):
        tone = pad_tone(f, n)
        sigL += tone * (1.0 - 0.12 * (k % 2))
        sigR += tone * (0.88 + 0.12 * (k % 2))
    # 低音根音（和弦第一频率减半）
    tt = np.arange(n) / SR
    sub = 0.22 * np.sin(2 * np.pi * (freqs[0] / 2) * tt)
    sigL += sub
    sigR += sub
    add_region(L, i * SEG - (XF / 2 if i else 0), sigL * env)
    add_region(R, i * SEG - (XF / 2 if i else 0), sigR * env)

# 稀疏点缀：每 2 秒一个柔和高音音符
rng = np.random.default_rng(7)
spark_notes = [261.6, 329.6, 392.0, 493.9, 587.3]
for k in range(int(DUR / 2)):
    f = spark_notes[int(rng.integers(0, len(spark_notes)))]
    n = int(1.1 * SR)
    tt = np.arange(n) / SR
    tone = 0.085 * np.sin(2 * np.pi * f * tt) * np.exp(-tt * 3.2)
    pan = 0.35 + 0.3 * rng.random()
    add_region(L, 1.0 + k * 2.0, tone * (1 - pan))
    add_region(R, 1.0 + k * 2.0, tone * pan)

# 整体淡入淡出
fade_in = int(2.5 * SR)
fade_out = int(4.0 * SR)
env = np.ones(N)
env[:fade_in] = np.linspace(0, 1, fade_in)
env[-fade_out:] = np.linspace(1, 0, fade_out)
L *= env
R *= env

# 软限幅 + 归一
L = np.tanh(L * 1.1)
R = np.tanh(R * 1.1)
peak = max(np.abs(L).max(), np.abs(R).max())
L = L / peak * 0.72
R = R / peak * 0.72

stereo = np.empty(N * 2, dtype=np.int16)
stereo[0::2] = (L * 32767).astype(np.int16)
stereo[1::2] = (R * 32767).astype(np.int16)

with wave.open("audio/music.wav", "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(stereo.tobytes())
print("music.wav written:", DUR, "s")
