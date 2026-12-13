"""Synthesize music + SFX synced to timeline.json, polish the voice, and mux the final video.

Usage: python3 mix.py video_without_audio.mp4 output.mp4
"""
import json, subprocess, sys, wave
import numpy as np

SR = 44100
TL = json.load(open("build/timeline.json"))
TOTAL = TL[-1]["start"] + TL[-1]["dur"]
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(7)
S = {s["id"]: s for s in TL}


def cue(shot, word, n=0):
    k = 0
    for w in S[shot]["words"]:
        if "".join(c for c in w["w"].lower() if c.isalnum() or c == "'") == word.lower():
            if k == n:
                return S[shot]["start"] + w["a"]
            k += 1
    raise KeyError(word)


st = lambda shot: S[shot]["start"]
en = lambda shot: S[shot]["start"] + S[shot]["dur"]


def add(buf, sig, at, gain=1.0):
    i = int(at * SR)
    if i < 0:
        sig, i = sig[-i:], 0
    j = min(len(buf), i + len(sig))
    if j > i:
        buf[i:j] += sig[: j - i] * gain


def env(n, a=.005, d=None, curve=2.0):
    e = np.ones(n)
    k = max(1, min(n, int(a * SR)))
    e[:k] = np.linspace(0, 1, k)
    if d is None:
        e[k:] = np.linspace(1, 0, n - k) ** curve
    return e


def lp(x, cutoff):
    """one-pole low-pass via FFT brickwall-ish smooth rolloff"""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X, len(x))


def hp(x, cutoff):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (cutoff / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X, len(x))


def tone(freq, dur, kind="piano", vol=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == "piano":
        s = sum(a * np.sin(2 * np.pi * freq * h * t) * np.exp(-t * (1.6 + h * .9)) for h, a in [(1, 1), (2, .45), (3, .2), (4, .1)])
        s *= env(n, .004, None, 1.2)
    elif kind == "pad":
        s = sum(np.sin(2 * np.pi * freq * dt * t + p) for dt, p in [(1, 0), (1.004, 1), (.996, 2), (2.002, 3)]) * .3
        a = min(.8, dur / 3)
        e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / a)
        s *= e
    elif kind == "pluck":
        s = sum(a * np.sin(2 * np.pi * freq * h * t) for h, a in [(1, 1), (2, .3), (3, .12)]) * np.exp(-t * 5)
        s *= env(n, .002, None, 1)
    elif kind == "saw":
        ph = (freq * t) % 1
        s = (2 * ph - 1) * np.exp(-t * 3)
    elif kind == "brass":
        s = sum(np.sin(2 * np.pi * freq * h * t) / h ** 1.2 for h in range(1, 7))
        a = .12
        e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / .4)
        s *= e * .4
    return s * vol


def noise(dur, vol=1.0):
    return rng.standard_normal(int(dur * SR)) * vol


m2f = lambda m: 440 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ music
music = np.zeros(N)
# bedroom lo-fi chords (Fmaj7 Em7 Dm7 Cmaj7)
CH = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]]


def bedroom_theme(t0, t1, vol=.5):
    beat = 60 / 72
    t, k = t0, 0
    while t < t1:
        ch = CH[k % 4]
        dur = min(4 * beat, t1 - t + 1.5)
        for i, m in enumerate(ch):
            add(music, tone(m2f(m), dur, "piano", .22 * vol), t + i * .03)
        add(music, tone(m2f(ch[0] - 12), dur, "pad", .25 * vol), t)
        # little melody
        for b, m in enumerate([ch[3] + 12, ch[2] + 12, ch[1] + 12, ch[2] + 12]):
            if t + b * beat < t1:
                add(music, tone(m2f(m), beat * 1.5, "piano", .12 * vol), t + b * beat + beat * .5)
        t += 4 * beat
        k += 1


bedroom_theme(0, st("mc_wake") - .4)
# dreamy shimmer into the game
for i, m in enumerate([72, 76, 79, 83, 84, 88, 91]):
    add(music, tone(m2f(m), 1.6, "pluck", .18), st("mc_wake") - .9 + i * .09)
# calm day piano (C major pentatonic, sparse) with pads
day0, day1 = st("mc_wake"), st("mc_sunset") + .5
pent = [60, 62, 64, 67, 69, 72, 74, 76, 79]
PADS = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]]
t, k = day0, 0
r = np.random.default_rng(3)
while t < day1:
    dur = 3.2
    for m in PADS[k % 4]:
        add(music, tone(m2f(m), dur + 1.2, "pad", .09), t)
    for j in range(5 if st("mc_explore") <= t < st("mc_loot") else 3):
        add(music, tone(m2f(r.choice(pent)), 2.2, "piano", .14), t + j * dur / (5 if st("mc_explore") <= t < st("mc_loot") else 3) + r.uniform(0, .15))
    t += dur
    k += 1
# loot sparkle + heroic chord on "You've never felt so ready"
rd = cue("mc_loot", "you've")
for i, m in enumerate([60, 64, 67, 72, 76, 79]):
    add(music, tone(m2f(m), 2.4, "brass", .16), rd + i * .04)
# sunset: minor pad swell
add(music, tone(m2f(45), S["mc_sunset"]["dur"] + 1.5, "pad", .3), st("mc_sunset"))
add(music, tone(m2f(52), S["mc_sunset"]["dur"] + 1.5, "pad", .22), st("mc_sunset") + .3)
add(music, tone(m2f(60), S["mc_sunset"]["dur"] + 1.5, "pad", .16), st("mc_sunset") + .6)
# night: tense pulse + toms
n0, n1 = st("mc_mobs") - .2, st("mc_victory") + .2
beat = 60 / 120
t = n0
i = 0
while t < n1:
    add(music, lp(tone(m2f(33), beat / 2 * .9, "saw", .5), 900), t)
    if i % 2 == 0:
        add(music, lp(tone(m2f(45 + (3 if (i // 8) % 2 else 0)), beat * .45, "saw", .18), 1400), t)
    if t > st("mc_fight") - .1 and i % 4 == 0:   # toms during the fight
        tt = np.arange(int(.35 * SR)) / SR
        add(music, np.sin(2 * np.pi * (90 * np.exp(-tt * 6) + 50) * tt) * np.exp(-tt * 9) * .7, t)
    t += beat / 2
    i += 1
for m in [45, 48, 52]:
    add(music, tone(m2f(m), n1 - n0, "pad", .07), n0)
# victory chord
v = cue("mc_victory", "actually") - .2
for i, m in enumerate([48, 55, 60, 64, 67]):
    add(music, tone(m2f(m), 2.6, "brass", .15), v + i * .03)
# (creeper: silence)  boom: ringing
add(music, np.sin(2 * np.pi * 3100 * np.arange(int(3 * SR)) / SR) * np.exp(-np.arange(int(3 * SR)) / SR * 1.2) * .03, st("mc_boom") + .3)
# wake & end: piano reprise, resolve on Cmaj9
bedroom_theme(st("bedroom_wake") + .5, en("bedroom_end") - 3.5, .45)
for i, m in enumerate([48, 55, 62, 64, 71]):
    add(music, tone(m2f(m), 4.5, "piano", .22), en("bedroom_end") - 3.6 + i * .06)
    add(music, tone(m2f(m), 4.5, "pad", .06), en("bedroom_end") - 3.6)

# ------------------------------------------------------------------ SFX
sfx = np.zeros(N)


def thud(f=110, dur=.18, vol=.6):
    tt = np.arange(int(dur * SR)) / SR
    return (np.sin(2 * np.pi * f * tt * (1 - tt)) * np.exp(-tt * 22) + lp(noise(dur), 1200) * np.exp(-tt * 30) * .4) * vol


def swish(dur=.25, vol=.4, f0=600, f1=3500):
    x = noise(dur)
    n = len(x)
    out = np.zeros(n)
    for k in range(6):  # moving band
        a, b = k * n // 6, (k + 1) * n // 6
        out[a:b] = lp(hp(x[a:b], lerp(f0, f1, k / 5) * .6), lerp(f0, f1, k / 5) * 1.6)
    return out * np.sin(np.linspace(0, np.pi, n)) * vol


lerp = lambda a, b, t: a + (b - a) * t


def blip(f0, f1, dur, vol=.3):
    tt = np.arange(int(dur * SR)) / SR
    f = np.linspace(f0, f1, len(tt))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 8) * vol


def metal(vol=.35, base=1800):
    tt = np.arange(int(.6 * SR)) / SR
    return sum(np.sin(2 * np.pi * base * r * tt) * np.exp(-tt * (6 + 3 * r)) for r in [1, 1.37, 2.1, 2.76, 3.9]) * vol * .3


def groan(at, f=95, dur=1.1, vol=.25):
    tt = np.arange(int(dur * SR)) / SR
    fr = f * (1 + .08 * np.sin(2 * np.pi * 5 * tt)) * np.linspace(1, .8, len(tt))
    ph = np.cumsum(fr) / SR
    s = ((ph % 1) * 2 - 1)
    s = lp(s, 700) * np.sin(np.linspace(0, np.pi, len(tt))) * vol
    add(sfx, s, at)


# keyboard clicks in the bedroom
r = np.random.default_rng(11)
t = .6
while t < 3.2:
    add(sfx, hp(noise(.02, .08), 2500) * env(int(.02 * SR), .001), t)
    t += r.uniform(.07, .22)
# dream whoosh into minecraft
wd = 1.6
add(sfx, swish(wd, .22, 300, 6000), st("mc_wake") - 1.0)
# birds during the day
for k in range(10):
    at = st("mc_wake") + 1 + k * 2.6 + r.uniform(0, 1)
    if at > st("mc_loot"):
        break
    for c in range(3):
        add(sfx, blip(3200 + r.uniform(-300, 300), 4200, .08, .05), at + c * .11)
# punch: footsteps, hits, break, pickup
ps = cue("mc_punch", "you", 1) + .1
brk = cue("mc_punch", "tree") + .55
for k in range(int((ps - st("mc_punch")) / .3)):
    add(sfx, thud(70, .1, .18), st("mc_punch") + .1 + k * .3)
t = ps + .12
while t < brk:
    add(sfx, thud(160, .12, .45), t)
    t += np.pi / 10
add(sfx, lp(noise(.35, .5), 2500) * env(int(.35 * SR), .002), brk)
add(sfx, thud(120, .2, .4), brk)
add(sfx, blip(900, 1700, .12, .3), brk + 1.05)
# explore: running steps
t = st("mc_explore") + .1
vil = cue("mc_explore", "quiet") - .35
while t < vil + st("mc_explore") * 0:
    if t > vil:
        break
    add(sfx, thud(80, .08, .14), t)
    t += .23
# loot
c0 = cue("mc_loot", "chest") - .2
add(sfx, lp(noise(.5, .25), 900) * np.linspace(.3, 1, int(.5 * SR)) * np.linspace(1, 0, int(.5 * SR)), c0)
for i, m in enumerate([84, 88, 91, 96]):
    add(sfx, tone(m2f(m), .9, "pluck", .1), c0 + .3 + i * .07)
add(sfx, metal(.4, 2600), cue("mc_loot", "iron"))
add(sfx, swish(.3, .15, 2000, 8000), cue("mc_loot", "iron") - .05)
add(sfx, thud(140, .22, .5), cue("mc_loot", "shield"))
ca = cue("mc_loot", "full")
for i in range(5):
    add(sfx, metal(.3, 1400 + i * 120), ca + i * .22)
add(sfx, swish(.45, .25, 400, 3000), cue("mc_loot", "you've"))
# crickets at night
cr0, cr1 = st("mc_sunset") + 2, st("mc_creeper") + 3
tt = np.arange(int((cr1 - cr0) * SR)) / SR
crick = np.sin(2 * np.pi * 4300 * tt) * (np.sin(2 * np.pi * 28 * tt) > .6) * (np.sin(2 * np.pi * .9 * tt) > 0) * .02
add(sfx, crick * np.minimum(1, tt / 1.5), cr0)
# mobs
zc = cue("mc_mobs", "zombies") - .15
groan(zc - .1); groan(zc + .5, 82)
add(sfx, lp(noise(.8, .2), 600) * env(int(.8 * SR), .05), zc - .2)
sk = cue("mc_mobs", "skeletons")
for k in range(7):
    add(sfx, hp(noise(.03, .25), 1800) * env(int(.03 * SR), .001), sk + k * .09 + r.uniform(0, .03))
sp = cue("mc_mobs", "spider")
for k in range(10):
    add(sfx, hp(noise(.02, .2), 3000) * env(int(.02 * SR), .001), sp + k * .06)
add(sfx, hp(noise(.6, .12), 3000) * np.sin(np.linspace(0, np.pi, int(.6 * SR))), sp + .7)
# fight
s1, bl, s2 = cue("mc_fight", "slash"), cue("mc_fight", "block"), cue("mc_fight", "slash", 1)
for s in (s1, s2):
    add(sfx, swish(.22, .5), s - .18)
    add(sfx, thud(90, .2, .7), s)
    add(sfx, lp(noise(.3, .3), 3000) * env(int(.3 * SR), .01), s + .4)  # poof
add(sfx, swish(.4, .2, 1500, 5000), bl - .5)  # arrow
add(sfx, thud(200, .2, .7), bl)
add(sfx, metal(.15, 900), bl)
groan(s1 - .02, 120, .4, .2)
# victory
fall = cue("mc_victory", "falls")
add(sfx, thud(70, .3, .5), fall + .2)
add(sfx, lp(noise(.3, .3), 3000) * env(int(.3 * SR), .01), fall + .45)
# creeper hiss
snd = cue("mc_creeper", "sound") + .3
hl = en("mc_creeper") - snd
h = hp(lp(noise(hl, .45), 9000), 2500) * np.linspace(.3, 1, int(hl * SR))
add(sfx, h, snd)
# boom
b0 = st("mc_boom")
tt = np.arange(int(3 * SR)) / SR
boom = lp(noise(3, 1.0), 500) * np.exp(-tt * 1.6) + np.sin(2 * np.pi * (60 * np.exp(-tt * 2) + 28) * tt) * np.exp(-tt * 2.2) * 1.2 + hp(noise(3, .5), 1500) * np.exp(-tt * 6)
add(sfx, boom * .9, b0)
# wake: heartbeat + breathing
w0 = st("bedroom_wake")
for k in range(5):
    add(sfx, thud(55, .15, .5), w0 + .3 + k * .55)
    add(sfx, thud(48, .15, .35), w0 + .3 + k * .55 + .16)
br = cue("bedroom_wake", "breathing")
for k in range(3):
    seg = lp(noise(.45, .12), 1800) * np.sin(np.linspace(0, np.pi, int(.45 * SR)))
    add(sfx, seg, br - .1 + k * .55)
# end: monitor + lamp click
add(sfx, hp(noise(.03, .3), 2000) * env(int(.03 * SR), .001), cue("bedroom_end", "shut") + .35)
add(sfx, blip(400, 120, .15, .12), cue("bedroom_end", "shut") + .38)
add(sfx, hp(noise(.04, .35), 1500) * env(int(.04 * SR), .001), cue("bedroom_end", "lamp") - .1)

# ------------------------------------------------------------------ reverb
def reverb(x, secs=1.8, wet=.25, damp=3000):
    n = int(secs * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * (6.9 / secs))
    ir = lp(ir, damp)
    ir /= np.sqrt((ir ** 2).sum())
    L = len(x) + n
    nfft = 1 << (L - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(ir, nfft), nfft)[: len(x)]
    return x * (1 - wet) + y * wet * 3


music = reverb(lp(music, 9000), 2.4, .35)
sfx = reverb(sfx, 1.0, .12)


def wav(path, x):
    x = np.clip(x, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32000).astype(np.int16).tobytes())


wav("build/music.wav", music / (np.abs(music).max() + 1e-9) * .8)
wav("build/sfx.wav", sfx / (np.abs(sfx).max() + 1e-9) * .9)

# voice polish: resample, gentle EQ, compression, light room reverb
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "build/voice.wav", "-ar", str(SR), "-af",
                "highpass=f=80,lowpass=f=11000,equalizer=f=180:t=q:w=1:g=2,equalizer=f=3200:t=q:w=1.5:g=1.5,"
                "acompressor=threshold=0.12:ratio=3:attack=8:release=120:makeup=1.6,aecho=0.8:0.5:28:0.12",
                "build/voice44.wav"], check=True)
vid, out = sys.argv[1], sys.argv[2]
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", vid, "-i", "build/voice44.wav", "-i", "build/music.wav", "-i", "build/sfx.wav",
                "-filter_complex",
                "[1:a]volume=1.5,asplit=2[v][vk];"
                "[2:a]volume=0.36[m];[3:a]volume=0.55[s];"
                "[m][vk]sidechaincompress=threshold=0.04:ratio=5:attack=30:release=350[md];"
                "[v][md][s]amix=inputs=3:normalize=0,afade=t=out:st=%.2f:d=1.2,alimiter=limit=0.93,loudnorm=I=-14:TP=-1.2:LRA=11[a]" % (TOTAL - 1.2),
                "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
                "-movflags", "+faststart", "-shortest", out], check=True)
print("done", out, round(TOTAL, 2))
