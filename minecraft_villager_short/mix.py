"""Concatenate scene segments, add a synthesized chiptune bed + SFX, write final mp4."""
import json, subprocess, wave
import numpy as np

import render

SR = 44100
lens = [render.scene_len(i) for i in range(len(render.SCENES))]
starts = np.cumsum([0] + lens[:-1])
TOTAL = sum(lens)
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(1)


def env(n, a=0.005, r=None):
    e = np.ones(n)
    k = max(1, int(a * SR))
    e[:k] = np.linspace(0, 1, k)
    r = r or n - k
    e[-r:] *= np.linspace(1, 0, r) ** 2
    return e


def square(f, dur, vol=1.0, duty=.5):
    t = np.arange(int(dur * SR)) / SR
    return vol * np.where((t * f) % 1 < duty, 1.0, -1.0) * env(len(t), .004)


def tri(f, dur, vol=1.0):
    t = np.arange(int(dur * SR)) / SR
    return vol * (2 * np.abs(2 * ((t * f) % 1) - 1) - 1) * env(len(t), .004)


def noise(dur, vol=1.0, lp=1.0):
    x = rng.standard_normal(int(dur * SR))
    if lp < 1:
        y = np.zeros_like(x)
        acc = 0.0
        a = lp
        # simple one-pole low-pass (vectorised via lfilter-ish cumulative approach)
        y = np.convolve(x, np.ones(int(1 / a)) / int(1 / a), mode="same")
        x = y / (np.abs(y).max() + 1e-9)
    return vol * x * env(len(x), .002)


def add(buf, sig, at):
    i = int(at * SR)
    j = min(len(buf), i + len(sig))
    if i < len(buf):
        buf[i:j] += sig[: j - i]


# ---------------------------------------------------------------- music bed
music = np.zeros(N)
bpm = 112
beat = 60 / bpm
note = lambda m: 440 * 2 ** ((m - 69) / 12)
prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [55, 60, 64]), (55, [55, 59, 62])]  # Am F C G
bar = 4 * beat
t = 0.0
k = 0
while t < TOTAL:
    root, chord = prog[k % 4]
    add(music, tri(note(root - 12), bar * .95, .55), t)
    for s in range(8):
        m = chord[[0, 1, 2, 1, 0, 2, 1, 2][s]] + 12
        add(music, square(note(m), beat / 2 * .8, .10, .25), t + s * beat / 2)
    for b in range(4):  # soft hat
        add(music, noise(.03, .06), t + b * beat + beat / 2)
    t += bar
    k += 1
music *= 0.32

# ---------------------------------------------------------------- SFX
sfx = np.zeros(N)
S = lambda i, p: starts[i] + p * lens[i]


def sweep(f0, f1, dur, vol):
    n = int(dur * SR)
    f = np.linspace(f0, f1, n)
    ph = np.cumsum(f) / SR
    return vol * np.sin(2 * np.pi * ph) * env(n, .005)


add(sfx, sweep(300, 1400, .6, .25), S(0, .1))                  # glow rising
add(sfx, noise(.5, .5, .2), S(0, .9))                          # whoosh into game
add(sfx, noise(.35, .6, .25), S(1, 0))                         # poof
add(sfx, sweep(160, 110, .5, .5) * np.sign(np.sin(np.arange(int(.5 * SR)) / SR * 2 * np.pi * 9)) * .6, S(2, .74))  # hrmm buzz
for k in range(8):                                             # punches
    add(sfx, noise(.07, .4, .1), S(3, .27 + k * .035))
for k in range(9):                                             # block placing
    add(sfx, noise(.08, .45, .12), S(4, .08 + k * .06))
for c in [.25, .45, .62, .8, .9]:                              # trade clicks
    add(sfx, square(1800, .03, .25), S(5, c))
    add(sfx, sweep(900, 1500, .12, .2), S(5, c) + .04)
add(sfx, sweep(200, 140, 1.2, .18) * np.sin(np.arange(int(1.2 * SR)) / SR * 2 * np.pi * 3) ** 2, S(6, .2))  # zombie groan
add(sfx, noise(lens[7] * .35, .35) * np.linspace(.2, 1, int(lens[7] * .35 * SR)), S(7, .65))  # hiss
add(sfx, noise(1.6, 1.0, .02), S(8, 0))                        # boom
add(sfx, sweep(80, 30, 1.0, .9), S(8, 0))
add(sfx, noise(2.2, .9, .03), S(10, .3))                        # thunder
add(sfx, square(500, .08, .2), S(10, .55))
add(sfx, sweep(200, 900, .9, .3), S(11, .72))                   # throw whoosh
add(sfx, noise(.6, .7, .05), S(12, .3))                         # lava splash
add(sfx, sweep(600, 150, .9, .25), S(12, .7))                   # game over
add(sfx, sweep(160, 110, .5, .5) * np.sign(np.sin(np.arange(int(.5 * SR)) / SR * 2 * np.pi * 9)) * .6, S(13, .73))
add(sfx, sweep(400, 200, .5, .25), S(13, .9))
sfx *= 0.5

for name, buf in (("music", music), ("sfx", sfx)):
    x = np.clip(buf, -1, 1)
    with wave.open(f"build/{name}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32000).astype(np.int16).tobytes())

with open("build/concat.txt", "w") as f:
    for i in range(len(lens)):
        f.write(f"file 'seg{i:02d}.mp4'\n")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "build/concat.txt",
                "-c", "copy", "build/joined.mp4"], check=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "build/joined.mp4", "-i", "build/music.wav", "-i", "build/sfx.wav",
                "-filter_complex",
                "[0:a]volume=1.6,asplit=2[v][vk];[1:a]volume=0.55,afade=t=out:st=%.2f:d=1.5[m];[2:a]volume=0.9[s];"
                "[m][vk]sidechaincompress=threshold=0.05:ratio=6:attack=20:release=300[md];"
                "[v][md][s]amix=inputs=3:normalize=0,alimiter=limit=0.95[a]" % (TOTAL - 1.5),
                "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                "-movflags", "+faststart", "-t", f"{TOTAL:.2f}", "I_Wished_Myself_Into_Minecraft_As_A_Villager.mp4"], check=True)
print("total", round(TOTAL, 2), "s")
