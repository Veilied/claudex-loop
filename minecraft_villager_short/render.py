"""Render "I Wished Myself Into Minecraft... As a Villager" - a 9:16 animated short.

Art is drawn procedurally at 540x960 (pixel-art scale), upscaled x2 with nearest
neighbour, then karaoke captions are drawn at full 1080x1920.
Usage: python3 render.py [scene_index ...]   (no args = all scenes)
"""
import json, math, os, random, subprocess, sys
from functools import lru_cache
from multiprocessing import Pool

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from script import LINES

W, H = 540, 960
FPS = 30
LEAD, TAIL = 0.25, 0.7
FONT = "/usr/share/fonts/opentype/inter/Inter-Black.otf"
OUTL = (20, 14, 10)
BS = 40  # block size

DURS = json.load(open("build/durations.json"))


def scene_len(i):
    extra = 2.2 if i == len(LINES) - 1 else 0
    return LEAD + DURS[i] + TAIL + extra


# --------------------------------------------------------------------------- utils
def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def seg(p, a, b):
    """0..1 progress of p within [a,b]."""
    return max(0.0, min(1.0, (p - a) / (b - a))) if b > a else float(p >= a)


def lerp(a, b, t):
    return a + (b - a) * t


def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c)


def box(d, x, y, w, h, fill, ol=OUTL, ow=3):
    d.rectangle([x, y, x + w, y + h], fill=fill, outline=ol, width=ow)


# --------------------------------------------------------------------------- textures
def _tex(seed, base, var=0.18, n=8, pattern=None):
    rnd = random.Random(seed)
    im = Image.new("RGB", (n, n))
    for yy in range(n):
        for xx in range(n):
            c = base
            if pattern:
                c = pattern(xx, yy, rnd) or base
            f = 1 + rnd.uniform(-var, var)
            im.putpixel((xx, yy), shade(c, f))
    return im.resize((BS, BS), Image.NEAREST)


@lru_cache(None)
def tex(name, seed=0):
    G = (96, 168, 58)
    D = (134, 96, 67)
    if name == "grass":
        return _tex(seed, D, pattern=lambda x, y, r: (G if y < 2 or (y == 2 and r.random() < .5) else D))
    if name == "dirt":
        return _tex(seed, D)
    if name == "stone":
        return _tex(seed, (125, 125, 125), .14)
    if name == "cobble":
        return _tex(seed, (118, 118, 118), .3)
    if name == "planks":
        return _tex(seed, (168, 132, 80), .08,
                    pattern=lambda x, y, r: (shade((168, 132, 80), .7) if y % 4 == 3 else None))
    if name == "log":
        return _tex(seed, (104, 80, 50), .12,
                    pattern=lambda x, y, r: (shade((104, 80, 50), .75) if x % 3 == 0 else None))
    if name == "leaves":
        return _tex(seed, (58, 130, 40), .35)
    if name == "lava":
        return _tex(seed, (230, 100, 20), .25,
                    pattern=lambda x, y, r: ((255, 190, 60) if r.random() < .25 else None))
    if name == "farmland":
        return _tex(seed, (100, 66, 40), .15,
                    pattern=lambda x, y, r: (shade((100, 66, 40), .7) if y % 2 == 0 else None))
    if name == "glass":
        im = Image.new("RGBA", (BS, BS), (190, 225, 240, 90))
        dd = ImageDraw.Draw(im)
        dd.rectangle([0, 0, BS - 1, BS - 1], outline=(230, 245, 255, 255), width=3)
        dd.line([8, 30, 16, 22], fill=(255, 255, 255, 200), width=3)
        return im
    raise KeyError(name)


def block(img, name, x, y, seed=None, dark=1.0):
    t = tex(name, (x * 7 + y * 13) % 5 if seed is None else seed)
    if dark != 1.0:
        t = t.point(lambda v: int(v * dark))
    if t.mode == "RGBA":
        img.paste(t, (int(x), int(y)), t)
    else:
        img.paste(t, (int(x), int(y)))
        ImageDraw.Draw(img).rectangle([x, y, x + BS - 1, y + BS - 1], outline=shade(t.getpixel((5, 20)), .78), width=1)


# --------------------------------------------------------------------------- backgrounds
def sky(img, top, bot):
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([0, y, W, y], fill=tuple(int(lerp(a, b, t)) for a, b in zip(top, bot)))


def blocky_clouds(img, y0, seed, alpha=235, col=(255, 255, 255)):
    rnd = random.Random(seed)
    ov = Image.new("RGBA", img.size)
    d = ImageDraw.Draw(ov)
    for _ in range(4):
        cx, cy = rnd.randint(-60, W), y0 + rnd.randint(0, 140)
        for _ in range(4):
            w, h = rnd.choice([60, 80, 100]), 20
            ox = rnd.choice([0, 20, 40, -20])
            d.rectangle([cx + ox, cy, cx + ox + w, cy + h], fill=col + (alpha,))
            cy += rnd.choice([0, 20])
    img.alpha_composite(ov) if img.mode == "RGBA" else img.paste(ov, (0, 0), ov)


def ground(img, top_y, dark=1.0, top="grass"):
    for x in range(-BS, W + BS, BS):
        block(img, top, x, top_y, dark=dark)
        for y in range(top_y + BS, H + BS, BS):
            block(img, "dirt" if y < top_y + 3 * BS else "stone", x, y, dark=dark)


def tree(img, x, base_y, h=4, dark=1.0):
    for k in range(h):
        block(img, "log", x, base_y - (k + 1) * BS, dark=dark)
    ly = base_y - h * BS - BS
    for dx in (-2, -1, 0, 1, 2):
        for dy in (0, 1):
            block(img, "leaves", x + dx * BS, ly + dy * BS, dark=dark)
    for dx in (-1, 0, 1):
        block(img, "leaves", x + dx * BS, ly - BS, dark=dark)
    block(img, "leaves", x, ly - 2 * BS, dark=dark)


def house(img, x, base_y, w=4, h=3, dark=1.0, door=True):
    for i in range(w):
        for j in range(h):
            name = "log" if i in (0, w - 1) else "planks"
            block(img, name, x + i * BS, base_y - (j + 1) * BS, dark=dark)
    d = ImageDraw.Draw(img)
    if door:
        dx = x + (w // 2) * BS
        box(d, dx + 6, base_y - 2 * BS + 2, BS - 12, 2 * BS - 3, shade((120, 84, 46), dark), ow=2)
    gx = x + BS
    block(img, "glass", gx, base_y - 2 * BS)
    # roof
    for k in range(w // 2 + 1):
        for i in range(k, w - k):
            block(img, "cobble", x + i * BS, base_y - (h + 1 + k) * BS, dark=dark * .92)


def moon_stars(img, seed=3):
    d = ImageDraw.Draw(img)
    rnd = random.Random(seed)
    for _ in range(60):
        x, y = rnd.randint(0, W), rnd.randint(0, 520)
        d.rectangle([x, y, x + 2, y + 2], fill=(230, 230, 255))
    box(d, 380, 80, 70, 70, (240, 240, 220), ol=(200, 200, 180))
    d.rectangle([395, 95, 410, 110], fill=(210, 210, 190))
    d.rectangle([420, 120, 432, 132], fill=(210, 210, 190))


# --------------------------------------------------------------------------- characters
SKIN_V = (196, 150, 108)
ROBE = (110, 74, 44)


def villager(img, x, y, s=1.0, look=0, eyes="normal", sweat=0.0, shake=0.0, witch=0.0,
             hat=None, soot=0.0, nose_len=1.0, rot=0.0, blink=False):
    """Original villager-ish NPC. (x,y)=feet centre."""
    lay = Image.new("RGBA", (int(260 * s) + 40, int(420 * s) + 120), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, fy = lay.width // 2, lay.height - 10
    S = lambda v: int(v * s)
    robe = ROBE if witch < .5 else (88, 50, 120)
    skin = SKIN_V if witch < .5 else (150, 170, 110)
    if soot:
        robe = tuple(int(lerp(c, 40, soot)) for c in robe)
        skin = tuple(int(lerp(c, 55, soot)) for c in skin)
    # legs
    box(d, cx - S(30), fy - S(60), S(24), S(60), shade(robe, .6))
    box(d, cx + S(6), fy - S(60), S(24), S(60), shade(robe, .6))
    # robe body
    box(d, cx - S(52), fy - S(210), S(104), S(160), robe)
    d.line([cx, fy - S(150), cx, fy - S(55)], fill=shade(robe, .7), width=S(4))
    # folded arms
    box(d, cx - S(60), fy - S(175), S(120), S(40), shade(robe, 1.25))
    box(d, cx - S(22), fy - S(168), S(44), S(26), skin, ow=2)
    # head
    hx, hy = cx - S(48) + S(look), fy - S(320)
    box(d, hx, hy, S(96), S(110), skin)
    # unibrow
    d.rectangle([hx + S(14), hy + S(38), hx + S(82), hy + S(48)], fill=(60, 40, 30))
    # eyes
    ey = hy + S(52)
    for ex in (hx + S(16), hx + S(56)):
        if blink:
            d.rectangle([ex, ey + S(10), ex + S(24), ey + S(14)], fill=OUTL)
            continue
        ew = S(24) if eyes != "wide" else S(28)
        d.rectangle([ex, ey, ex + ew, ey + S(20)], fill=(250, 250, 250), outline=OUTL, width=2)
        px = ex + S(12) + int(S(4) * (look / 10))
        pc = (40, 140, 60) if witch < .5 else (120, 40, 160)
        ps = S(6) if eyes == "wide" else S(9)
        d.rectangle([px - ps // 2, ey + S(5), px + ps // 2, ey + S(5) + ps], fill=pc)
    # nose
    nl = S(46 * nose_len)
    box(d, hx + S(38), hy + S(62), S(20), nl, shade(skin, .88))
    if witch > .5:
        d.rectangle([hx + S(50), hy + S(62) + nl - S(12), hx + S(56), hy + S(62) + nl - S(6)], fill=(70, 110, 50))
    # hats
    if witch > .5:
        hc = (40, 30, 50)
        box(d, hx - S(16), hy - S(10), S(128), S(16), hc)
        box(d, hx + S(14), hy - S(60), S(68), S(52), hc)
        box(d, hx + S(30), hy - S(98), S(36), S(40), hc)
        d.rectangle([hx + S(14), hy - S(20), hx + S(82), hy - S(12)], fill=(80, 160, 60))
    elif hat == "straw":
        hc = (226, 196, 110)
        box(d, hx - S(24), hy + S(2), S(144), S(16), hc)
        box(d, hx + S(10), hy - S(26), S(76), S(30), hc)
        d.rectangle([hx + S(10), hy - S(4), hx + S(86), hy + S(2)], fill=(180, 60, 50))
    if sweat > 0:
        sx, sy = hx + S(96), hy + S(20) + int(S(20) * (sweat % 1))
        d.polygon([(sx, sy), (sx - S(9), sy + S(20)), (sx + S(9), sy + S(20))], fill=(110, 190, 255), outline=OUTL)
    if shake:
        lay = lay.transform(lay.size, Image.AFFINE, (1, 0, -shake, 0, 1, 0))
    if rot:
        lay = lay.rotate(rot, resample=Image.BICUBIC, center=(cx, fy - S(160)))
    img.paste(lay, (int(x - cx), int(y - fy)), lay)


def human(img, x, y, s=1.0, mood="calm", glow=0.0, nose=0.0, arm_up=0.0):
    """Original real-world stickman 'you'."""
    lay = Image.new("RGBA", (int(300 * s), int(440 * s)), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    S = lambda v: int(v * s)
    cx, fy = lay.width // 2, lay.height - 6
    # legs
    d.line([cx - S(14), fy - S(110), cx - S(22), fy], fill=OUTL, width=S(9))
    d.line([cx + S(14), fy - S(110), cx + S(22), fy], fill=OUTL, width=S(9))
    # hoodie body (rounded)
    d.rounded_rectangle([cx - S(50), fy - S(240), cx + S(50), fy - S(100)], S(40), fill=(70, 120, 200), outline=OUTL, width=4)
    # arm holding stone
    ax, ay = cx + S(40), fy - S(190)
    hx, hy = cx + S(80), fy - S(160) - S(70 * arm_up)
    d.line([ax, ay, hx, hy], fill=OUTL, width=S(8))
    if glow:
        g = Image.new("RGBA", lay.size, (0, 0, 0, 0))
        gd = ImageDraw.Draw(g)
        r = S(28 + 20 * glow)
        gd.ellipse([hx - r, hy - r, hx + r, hy + r], fill=(120, 255, 220, int(120 * glow)))
        g = g.filter(ImageFilter.GaussianBlur(S(10)))
        lay.alpha_composite(g)
        d = ImageDraw.Draw(lay)
        box(d, hx - S(12), hy - S(12), S(24), S(24), (110, 240, 210), ow=2)
    # head
    hr = S(62)
    hcx, hcy = cx, fy - S(300)
    d.ellipse([hcx - hr, hcy - hr, hcx + hr, hcy + hr], fill=(244, 196, 150), outline=OUTL, width=4)
    d.chord([hcx - hr, hcy - hr, hcx + hr, hcy + hr * .6], 180, 360, fill=(80, 50, 30), outline=OUTL, width=4)
    for ex in (hcx - S(24), hcx + S(24)):
        er = S(15)
        d.ellipse([ex - er, hcy - S(4) - er, ex + er, hcy - S(4) + er], fill="white", outline=OUTL, width=3)
        pr = S(5) if mood != "scared" else S(3)
        d.ellipse([ex - pr, hcy - S(4) - pr, ex + pr, hcy - S(4) + pr], fill=OUTL)
    if nose > 0:
        box(d, hcx - S(9), hcy + S(6), S(18), S(14 + 40 * nose), (225, 170, 125), ow=3)
    if mood == "smile":
        d.arc([hcx - S(22), hcy + S(14), hcx + S(22), hcy + S(40)], 10, 170, fill=OUTL, width=4)
    elif mood == "scared":
        d.rectangle([hcx - S(16), hcy + S(28), hcx + S(16), hcy + S(42)], fill="white", outline=OUTL, width=3)
    elif mood == "calm":
        d.line([hcx - S(12), hcy + S(32), hcx + S(12), hcy + S(32)], fill=OUTL, width=4)
    img.paste(lay, (int(x - cx), int(y - fy)), lay)


def player(img, x, y, s=1.0, swing=0.0, run=0.0, flip=False, carry=None, smirk=False):
    """Blocky player character (original: orange hoodie, goggles)."""
    lay = Image.new("RGBA", (int(220 * s), int(400 * s)), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    S = lambda v: int(v * s)
    cx, fy = lay.width // 2, lay.height - 6
    leg = math.sin(run * math.pi * 2) * S(18)
    box(d, cx - S(26) + int(leg), fy - S(110), S(24), S(110), (60, 70, 150))
    box(d, cx + S(2) - int(leg), fy - S(110), S(24), S(110), (50, 60, 135))
    box(d, cx - S(32), fy - S(230), S(64), S(122), (230, 120, 40))
    d.rectangle([cx - S(10), fy - S(230), cx + S(10), fy - S(200)], fill=(250, 240, 220))
    # arm
    ang = -0.3 - swing * 1.6
    ax, ay = cx + S(18), fy - S(220)
    ex, ey = ax + math.sin(-ang) * S(100) + S(20), ay + math.cos(ang) * S(100)
    d.line([ax, ay, ex, ey], fill=(200, 105, 35), width=S(22))
    d.rectangle([ex - S(10), ey - S(10), ex + S(10), ey + S(10)], fill=(214, 170, 128), outline=OUTL, width=2)
    # head
    hx, hy = cx - S(42), fy - S(318)
    box(d, hx, hy, S(84), S(84), (214, 170, 128))
    d.rectangle([hx, hy, hx + S(84), hy + S(22)], fill=(60, 40, 25), outline=OUTL, width=3)
    d.rectangle([hx + S(12), hy + S(34), hx + S(72), hy + S(52)], fill=(40, 40, 40))
    d.rectangle([hx + S(18), hy + S(38), hx + S(36), hy + S(48)], fill=(120, 220, 255))
    d.rectangle([hx + S(48), hy + S(38), hx + S(66), hy + S(48)], fill=(120, 220, 255))
    if smirk:
        d.line([hx + S(30), hy + S(68), hx + S(60), hy + S(62)], fill=OUTL, width=4)
    else:
        d.rectangle([hx + S(32), hy + S(64), hx + S(52), hy + S(70)], fill=OUTL)
    if carry == "bed":
        box(d, cx - S(70), fy - S(380), S(140), S(30), (200, 40, 40))
        box(d, cx - S(70), fy - S(380), S(44), S(30), (240, 240, 240))
        box(d, cx - S(70), fy - S(350), S(140), S(14), (168, 132, 80))
    if flip:
        lay = lay.transpose(Image.FLIP_LEFT_RIGHT)
    img.paste(lay, (int(x - cx), int(y - fy)), lay)


def zombie(img, x, y, s=1.0, t=0.0, flip=False, dark=1.0):
    lay = Image.new("RGBA", (int(260 * s), int(380 * s)), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    S = lambda v: int(v * s)
    cx, fy = lay.width // 2, lay.height - 6
    g = shade((80, 140, 70), dark)
    leg = math.sin(t * 6) * S(10)
    box(d, cx - S(26) + int(leg), fy - S(100), S(24), S(100), shade((60, 60, 110), dark))
    box(d, cx + S(2) - int(leg), fy - S(100), S(24), S(100), shade((55, 55, 100), dark))
    box(d, cx - S(32), fy - S(215), S(64), S(117), shade((70, 110, 110), dark))
    box(d, cx - S(30), fy - S(205), S(120), S(24), g)
    box(d, cx - S(30), fy - S(170), S(120), S(24), g)
    hx, hy = cx - S(40), fy - S(295)
    box(d, hx, hy, S(80), S(80), g)
    d.rectangle([hx + S(14), hy + S(30), hx + S(30), hy + S(42)], fill=(20, 20, 20))
    d.rectangle([hx + S(50), hy + S(30), hx + S(66), hy + S(42)], fill=(20, 20, 20))
    d.rectangle([hx + S(26), hy + S(58), hx + S(54), hy + S(64)], fill=(30, 50, 30))
    if flip:
        lay = lay.transpose(Image.FLIP_LEFT_RIGHT)
    img.paste(lay, (int(x - cx), int(y - fy)), lay)


@lru_cache(None)
def _sneaky_tex(w, h):
    rnd = random.Random(9)
    im = Image.new("RGB", (w // 10, h // 10))
    for yy in range(im.height):
        for xx in range(im.width):
            im.putpixel((xx, yy), rnd.choice([(84, 170, 70), (60, 140, 50), (110, 190, 90), (70, 155, 60), (150, 200, 140)]))
    return im.resize((w, h), Image.NEAREST)


def sneaky(img, x, y, s=1.0, flash=0.0, swell=0.0):
    """Green hissing block mob."""
    S = lambda v: int(v * s * (1 + 0.12 * swell))
    lay = Image.new("RGBA", (S(200), S(380)), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, fy = lay.width // 2, lay.height - 4
    parts = [(cx - S(50), fy - S(60), S(44), S(56)), (cx + S(6), fy - S(60), S(44), S(56)),
             (cx - S(36), fy - S(240), S(72), S(184)), (cx - S(56), fy - S(350), S(112), S(112))]
    for (px, py, pw, ph) in parts:
        lay.paste(_sneaky_tex(pw, ph), (px, py))
        d.rectangle([px, py, px + pw, py + ph], outline=OUTL, width=3)
    hx, hy = cx - S(56), fy - S(350)
    k = S(14)
    face = [(2, 2), (3, 2), (5, 2), (6, 2), (2, 3), (3, 3), (5, 3), (6, 3), (4, 4), (3, 5), (4, 5), (5, 5), (3, 6), (5, 6)]
    for (fx, fy2) in face:
        d.rectangle([hx + fx * k - k // 2, hy + fy2 * k - k // 2, hx + fx * k + k // 2, hy + fy2 * k + k // 2], fill=(15, 15, 15))
    if flash:
        a = lay.split()[3]
        rgb = Image.blend(lay.convert("RGB"), Image.new("RGB", lay.size, (255, 255, 255)), min(1, flash * .85))
        lay = rgb.convert("RGBA"); lay.putalpha(a)
    img.paste(lay, (int(x - cx), int(y - fy)), lay)


def golem(img, x, y, s=1.0, arms=0.0):
    lay = Image.new("RGBA", (int(360 * s), int(560 * s)), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    S = lambda v: int(v * s)
    cx, fy = lay.width // 2, lay.height - 6
    gr = (196, 190, 180)
    box(d, cx - S(60), fy - S(150), S(50), S(150), shade(gr, .9))
    box(d, cx + S(10), fy - S(150), S(50), S(150), shade(gr, .9))
    box(d, cx - S(100), fy - S(360), S(200), S(215), gr)
    for vx, vy in [(-80, -340), (-60, -300), (40, -320), (60, -260), (-40, -220)]:
        d.rectangle([cx + S(vx), fy + S(vy), cx + S(vx + 14), fy + S(vy + 40)], fill=(70, 130, 50))
    ay = fy - S(340) - S(200 * arms)
    for sx in (-1, 1):
        ax = cx + sx * S(120) - S(25)
        top, bot = sorted([fy - S(345), ay + S(260)])
        box(d, ax, min(top, ay), S(50), max(bot, ay + S(260)) - min(top, ay), shade(gr, .95))
    hx, hy = cx - S(48), fy - S(470)
    box(d, hx, hy, S(96), S(110), gr)
    d.rectangle([hx + S(14), hy + S(38), hx + S(82), hy + S(46)], fill=(100, 96, 90))
    d.rectangle([hx + S(18), hy + S(50), hx + S(32), hy + S(62)], fill=(200, 40, 40))
    d.rectangle([hx + S(64), hy + S(50), hx + S(78), hy + S(62)], fill=(200, 40, 40))
    box(d, hx + S(38), hy + S(62), S(20), S(40), shade(gr, .85))
    img.paste(lay, (int(x - cx), int(y - fy)), lay)
    return ay - (fy - (y - 0))  # unused


# --------------------------------------------------------------------------- HUD
def hud(img, hearts=10.0, hotbar=True, sel=0, items=(), xp=0.6):
    d = ImageDraw.Draw(img)
    if hotbar:
        bw = 44
        x0 = (W - bw * 9) // 2
        y0 = H - 120
        d.rectangle([x0 - 4, y0 - 4, x0 + bw * 9 + 4, y0 + bw + 4], fill=(30, 30, 30), outline=(10, 10, 10), width=3)
        for i in range(9):
            d.rectangle([x0 + i * bw, y0, x0 + i * bw + bw - 2, y0 + bw - 2], fill=(110, 110, 110), outline=(70, 70, 70), width=3)
        for i, it in enumerate(items):
            icon(d, it, x0 + i * bw + 8, y0 + 8, 26)
        d.rectangle([x0 + sel * bw - 4, y0 - 4, x0 + sel * bw + bw + 2, y0 + bw + 2], outline=(250, 250, 250), width=4)
        d.rectangle([x0, y0 - 18, x0 + bw * 9, y0 - 10], fill=(30, 30, 30))
        d.rectangle([x0, y0 - 18, x0 + int(bw * 9 * xp), y0 - 10], fill=(120, 220, 60))
        hy = y0 - 50
    else:
        x0, hy = 24, 40
    for i in range(10):
        hx = x0 + i * 22
        full = hearts - i
        col = (220, 30, 40) if full >= 1 else ((220, 30, 40) if full > 0 else (40, 40, 40))
        heart(d, hx, hy, col, half=0 < full < 1)


def heart(d, x, y, col, half=False):
    px = [(1, 0), (2, 0), (4, 0), (5, 0), (0, 1), (1, 1), (2, 1), (3, 1), (4, 1), (5, 1), (6, 1),
          (0, 2), (1, 2), (2, 2), (3, 2), (4, 2), (5, 2), (6, 2), (1, 3), (2, 3), (3, 3), (4, 3), (5, 3),
          (2, 4), (3, 4), (4, 4), (3, 5)]
    k = 3
    for (a, b) in px:
        c = col if not (half and a > 3) else (40, 40, 40)
        d.rectangle([x + a * k, y + b * k, x + a * k + k - 1, y + b * k + k - 1], fill=c)


def icon(d, it, x, y, s):
    if it == "emerald":
        d.polygon([(x + s / 2, y), (x + s, y + s / 2), (x + s / 2, y + s), (x, y + s / 2)], fill=(40, 200, 90), outline=(10, 90, 40))
        d.rectangle([x + s * .4, y + s * .3, x + s * .55, y + s * .45], fill=(180, 255, 200))
    elif it == "stick":
        d.line([x + 4, y + s - 4, x + s - 4, y + 4], fill=(120, 85, 40), width=max(3, s // 6))
    elif it == "carrot":
        d.polygon([(x + s * .2, y + s * .25), (x + s * .45, y + s * .1), (x + s * .9, y + s * .95)], fill=(245, 140, 30), outline=(150, 70, 10))
        d.rectangle([x + s * .1, y, x + s * .35, y + s * .2], fill=(60, 170, 50))
    elif it == "sword":
        d.line([x + 4, y + s - 4, x + s - 2, y + 2], fill=(110, 230, 230), width=max(4, s // 5))
        d.line([x + 2, y + s * .55, x + s * .45, y + s - 2], fill=(90, 60, 30), width=max(3, s // 7))
    elif it == "bed":
        d.rectangle([x, y + s * .3, x + s, y + s * .7], fill=(200, 40, 40), outline=OUTL)
        d.rectangle([x, y + s * .3, x + s * .35, y + s * .7], fill=(240, 240, 240), outline=OUTL)
    elif it == "log":
        d.rectangle([x + 2, y + 2, x + s - 2, y + s - 2], fill=(104, 80, 50), outline=(60, 45, 25), width=2)


# --------------------------------------------------------------------------- fx
def particles(img, cx, cy, p, n=24, seed=1, cols=((255, 255, 255),), spread=260, size=14, grav=300):
    d = ImageDraw.Draw(img)
    rnd = random.Random(seed)
    for _ in range(n):
        a = rnd.uniform(0, math.tau)
        v = rnd.uniform(.3, 1) * spread
        px = cx + math.cos(a) * v * p
        py = cy + math.sin(a) * v * p + grav * p * p
        sz = size * (1 - p * .6)
        d.rectangle([px - sz / 2, py - sz / 2, px + sz / 2, py + sz / 2], fill=rnd.choice(cols))


def bubble(img, x, y, text, size=46, scale=1.0, col=(255, 255, 255)):
    if scale <= 0:
        return
    f = ImageFont.truetype(FONT, max(8, int(size * scale)))
    d = ImageDraw.Draw(img)
    l, t, r, b = d.textbbox((0, 0), text, font=f)
    pw, ph = r - l + 40 * scale, b - t + 30 * scale
    d.rounded_rectangle([x - pw / 2, y - ph, x + pw / 2, y], 18 * scale, fill=col, outline=OUTL, width=4)
    d.polygon([(x - 14 * scale, y - 2), (x + 10 * scale, y - 2), (x - 18 * scale, y + 26 * scale)], fill=col, outline=OUTL)
    d.line([(x - 12 * scale, y - 2), (x + 8 * scale, y - 2)], fill=col, width=6)
    d.text((x - (r - l) / 2 - l, y - ph + 15 * scale - t), text, font=f, fill=OUTL)


def label(img, x, y, text, size=40, fill=(255, 255, 255), stroke=5, anchor="mm"):
    d = ImageDraw.Draw(img)
    d.text((x, y), text, font=ImageFont.truetype(FONT, size), fill=fill, stroke_width=stroke, stroke_fill=OUTL, anchor=anchor)


def flash(img, a, col=(255, 255, 255)):
    if a > 0:
        img.paste(Image.blend(img, Image.new("RGB", img.size, col), min(1, a)))


def vignette(img, a=0.35):
    m = _vig()
    img.paste(Image.composite(img, Image.new("RGB", img.size, (0, 0, 0)), m.point(lambda v: int(255 - (255 - v) * a / .35 if a else 255))))


@lru_cache(None)
def _vig():
    m = Image.new("L", (W // 4, H // 4), 0)
    d = ImageDraw.Draw(m)
    d.ellipse([-W // 8, -H // 12, W // 4 + W // 8, H // 4 + H // 12], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(14)).resize((W, H))
    return m.point(lambda v: int(165 + v * 90 / 255))


def camera(img, zoom=1.0, fx=W / 2, fy=H / 2, shake=0.0, t=0.0):
    sx = math.sin(t * 53) * shake
    sy = math.cos(t * 47) * shake
    cw, ch = W / zoom, H / zoom
    x0 = min(max(fx - cw / 2 + sx, 0), W - cw)
    y0 = min(max(fy - ch / 2 + sy, 0), H - ch)
    return img.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W, H), Image.BILINEAR)


# --------------------------------------------------------------------------- scenes
GY = 700  # ground top in most scenes


@lru_cache(None)
def bg(name):
    img = Image.new("RGB", (W, H))
    if name == "room":
        d = ImageDraw.Draw(img)
        d.rectangle([0, 0, W, H], fill=(70, 60, 110))
        for x in range(0, W, 60):
            d.line([x, 0, x, 720], fill=(78, 68, 120), width=20)
        d.rectangle([0, 720, W, H], fill=(120, 80, 60))
        for y in range(720, H, 40):
            d.line([0, y, W, y], fill=(100, 66, 50), width=3)
        box(d, 330, 210, 170, 220, (40, 40, 70))  # window
        d.rectangle([340, 220, 490, 420], fill=(30, 30, 60))
        for (sx, sy) in [(360, 250), (420, 300), (470, 240), (390, 380)]:
            d.rectangle([sx, sy, sx + 3, sy + 3], fill=(240, 240, 255))
        d.line([415, 220, 415, 420], fill=(40, 40, 70), width=6)
        # desk + monitor showing a grass block
        box(d, 20, 560, 230, 24, (150, 100, 60))
        box(d, 36, 584, 18, 136, (120, 80, 50))
        box(d, 216, 584, 18, 136, (120, 80, 50))
        box(d, 50, 420, 170, 120, (30, 30, 40))
        d.rectangle([62, 432, 208, 528], fill=(120, 190, 250))
        g = tex("grass").resize((50, 50), Image.NEAREST)
        img.paste(g, (110, 455))
        box(d, 120, 540, 30, 22, (30, 30, 40))
        return img
    if name in ("village", "night", "storm", "farm", "crater"):
        night = name == "night"
        if night:
            sky(img, (8, 10, 30), (30, 34, 70))
            moon_stars(img)
        elif name == "storm":
            sky(img, (50, 55, 70), (95, 100, 115))
        else:
            sky(img, (110, 170, 255), (190, 225, 255))
        rgba = img.convert("RGBA")
        if not night:
            blocky_clouds(rgba, 80, 4, col=(255, 255, 255) if name != "storm" else (70, 72, 85))
        img = rgba.convert("RGB")
        dk = .42 if night else (.7 if name == "storm" else 1.0)
        if name == "farm":
            ground(img, GY)
            for x in range(-BS, W + BS, BS):
                block(img, "farmland", x, GY)
            house(img, 360, GY, 4, 3)
            tree(img, 60, GY, 4)
        else:
            ground(img, GY, dark=dk)
            if name != "crater":
                house(img, 20, GY, 4, 3, dark=dk)
            tree(img, 450, GY, 5, dark=dk)
        return img
    if name == "lava":
        sky(img, (60, 20, 10), (180, 70, 20))
        for x in range(-BS, W + BS, BS):
            for y in range(GY - 80, H + BS, BS):
                edge = x < 40 or x > 460
                block(img, "stone" if edge and y < GY else "lava", x, y, dark=1.0 if not edge else .6)
        return img
    raise KeyError(name)


def caption_words(i):
    return LINES[i][0].split()


def s0(p, t, T):  # wish
    img = bg("room").copy()
    glow = .5 + .5 * math.sin(t * 5)
    human(img, 300, 830, 1.0, mood="smile" if p < .55 else "calm", glow=.6 + .4 * glow, arm_up=ease(seg(p, .1, .3)))
    if p > .6:
        bubble(img, 200, 420, "MINECRAFT PLS", 32, ease(seg(p, .6, .68)))
    img = camera(img, lerp(1.0, 1.25, ease(p)), 300, 600, t=t)
    flash(img, seg(p, .9, 1.0) ** 2)
    return img


def s1(p, t, T):  # poof village
    img = bg("village").copy()
    nose = 1.0 + .35 * ease(seg(p, .45, .55)) - .35 * ease(seg(p, .6, .7))
    villager(img, 270, GY + 10, 1.0, look=int(math.sin(t * 2) * 8), nose_len=nose,
             blink=(t % 3) < .12, eyes="wide" if .2 < p < .4 else "normal")
    if p < .3:
        particles(img, 270, GY - 160, seg(p, 0, .3), 40, 2, ((255, 255, 255), (220, 220, 220)), 300, 22, 0)
    hud(img, items=())
    zoom = lerp(1.0, 1.7, ease(seg(p, .4, .8)))
    img = camera(img, zoom, 270, GY - 220, t=t)
    flash(img, 1 - seg(p, 0, .12))
    return img


def s2(p, t, T):  # hrmm
    img = bg("village").copy()
    villager(img, 270, GY + 10, 1.0, look=-6 if p > .7 else 0, blink=(t % 2.5) < .12,
             eyes="wide" if p > .75 else "normal", sweat=t * .8 if p > .75 else 0)
    if p > .72:
        bubble(img, 330, GY - 360, "HRMM.", 52, ease(seg(p, .72, .8)))
    elif p > .1:
        bubble(img, 330, GY - 360, "HELLO!..", 40, ease(seg(p, .1, .2)) * (1 - ease(seg(p, .55, .6))))
    if p > .8:
        label(img, 120, GY - 400, "?", 70, (255, 230, 80))
    return camera(img, 1.55, 270, GY - 230, t=t)


def s3(p, t, T):  # player steals bed
    img = bg("village").copy()
    d = ImageDraw.Draw(img)
    bed_x, bed_y = 140, GY - 30
    vx = 400
    tree_x = 440
    # player path
    if p < .25:
        px = lerp(W + 100, 360, ease(seg(p, 0, .25)))
        player(img, px, GY + 6, .8, run=t * 3, flip=True)
    elif p < .55:
        # punching the tree trunk (tree from bg at 450). broken block particles
        px = 360
        sw = abs(math.sin(t * 14))
        player(img, px, GY + 6, .8, swing=sw)
        particles(img, 455, GY - 60, (t * 3) % 1, 10, int(t * 3), ((104, 80, 50), (70, 50, 30)), 80, 10, 200)
    else:
        q = seg(p, .55, 1)
        if q < .4:
            px = lerp(360, bed_x + 60, ease(q / .4))
            player(img, px, GY + 6, .8, run=t * 3, flip=True)
            box(d, bed_x - 40, bed_y, 120, 30, (200, 40, 40))
            box(d, bed_x - 40, bed_y, 40, 30, (240, 240, 240))
        else:
            px = lerp(bed_x + 60, -200, ease((q - .4) / .6))
            player(img, px, GY + 6, .8, run=t * 3, carry="bed", flip=True)
    if p < .55:
        box(d, bed_x - 40, bed_y, 120, 30, (200, 40, 40))
        box(d, bed_x - 40, bed_y, 40, 30, (240, 240, 240))
    villager(img, 270 if p < .55 else 290, GY + 10, .7, look=8 if p < .5 else -10,
             eyes="wide" if p > .5 else "normal", sweat=t if p > .6 else 0, blink=(t % 3) < .1)
    if p > .8:
        bubble(img, 330, GY - 260, "MY BED?!", 30, ease(seg(p, .8, .86)))
    hud(img, items=("sword", "log"), sel=1 if p > .3 else 0)
    return camera(img, 1.15, 280, GY - 220, t=t)


def s4(p, t, T):  # trapped in hole
    img = bg("village").copy()
    # dig a 1x2 hole: blocks around villager pop in
    hx = 250
    for y in range(GY - BS * 2, GY + BS * 2, BS):
        pass
    villager(img, hx + 20, GY + 2 * BS + 4, .42, eyes="wide" if p > .5 else "normal", sweat=t * .7 if p > .5 else 0,
             blink=(t % 2.6) < .1)
    order = [(hx - BS, GY - BS), (hx + BS, GY - BS), (hx - BS, GY - 2 * BS), (hx + BS, GY - 2 * BS),
             (hx, GY - 3 * BS), (hx - BS, GY), (hx + BS, GY), (hx - BS, GY + BS), (hx + BS, GY + BS)]
    for k, (bx, by) in enumerate(order):
        q = seg(p, .08 + k * .06, .12 + k * .06)
        if q > 0:
            sc = ease(q)
            t2 = tex("cobble", k % 5).resize((max(1, int(BS * sc)), max(1, int(BS * sc))), Image.NEAREST)
            img.paste(t2, (int(bx + BS / 2 - t2.width / 2), int(by + BS / 2 - t2.height / 2)))
    # hole floor
    block(img, "cobble", hx, GY + 2 * BS)
    player(img, 385, GY + 6, .7, swing=abs(math.sin(t * 12)) if p < .7 else 0, smirk=p > .7)
    if p > .65:
        sx, sy = 70, GY - 180
        d = ImageDraw.Draw(img)
        box(d, sx, sy, 140, 70, (180, 140, 80))
        box(d, sx + 62, sy + 70, 16, 110, (120, 85, 40))
        f = ImageFont.truetype(FONT, 18)
        d.text((sx + 70, sy + 22), "TRADING", font=f, fill=OUTL, anchor="mm")
        d.text((sx + 70, sy + 46), "HALL :)", font=f, fill=OUTL, anchor="mm")
    hud(img, items=("sword", "log"), sel=1)
    return camera(img, lerp(1.1, 1.5, ease(p)), 270, GY - 60, t=t)


def s5(p, t, T):  # trade UI
    img = bg("village").copy().filter(ImageFilter.GaussianBlur(4))
    img = Image.blend(img, Image.new("RGB", img.size, (0, 0, 0)), .45)
    d = ImageDraw.Draw(img)
    x0, y0, w, h = 40, 260, 460, 380
    d.rectangle([x0, y0, x0 + w, y0 + h], fill=(198, 198, 198), outline=(30, 30, 30), width=5)
    d.line([x0 + 4, y0 + 4, x0 + w - 4, y0 + 4], fill=(255, 255, 255), width=4)
    f = ImageFont.truetype(FONT, 26)
    d.text((x0 + w / 2, y0 + 34), "VILLAGER TRADES", font=f, fill=(60, 60, 60), anchor="mm")
    slot = lambda sx, sy: d.rectangle([sx, sy, sx + 84, sy + 84], fill=(139, 139, 139), outline=(55, 55, 55), width=4)
    slot(x0 + 40, y0 + 90)
    icon(d, "stick", x0 + 52, y0 + 102, 60)
    d.text((x0 + 116, y0 + 168), "16", font=ImageFont.truetype(FONT, 28), fill="white", stroke_width=3, stroke_fill=OUTL, anchor="rb")
    d.polygon([(x0 + 170, y0 + 115), (x0 + 250, y0 + 115), (x0 + 250, y0 + 100), (x0 + 290, y0 + 132),
               (x0 + 250, y0 + 164), (x0 + 250, y0 + 149), (x0 + 170, y0 + 149)], fill=(240, 240, 240), outline=(60, 60, 60))
    slot(x0 + 320, y0 + 90)
    icon(d, "emerald", x0 + 334, y0 + 104, 56)
    trades = int(1 + 3 * seg(p, .2, .95) ** .7 * 3)
    clicks = [.25, .45, .62, .8, .9]
    pulse = max((1 - abs(p - c) * 18) for c in clicks)
    bx, by = x0 + 100, y0 + 230
    col = (120, 200, 120) if pulse > 0 else (100, 170, 100)
    d.rectangle([bx, by, bx + 260, by + 70], fill=col, outline=(30, 30, 30), width=4)
    d.text((bx + 130, by + 35), "TRADE", font=f, fill="white", stroke_width=3, stroke_fill=OUTL, anchor="mm")
    d.text((x0 + w / 2, y0 + 340), f"Trades today: {sum(p > c for c in clicks) * 37 + 412}",
           font=ImageFont.truetype(FONT, 22), fill=(70, 70, 70), anchor="mm")
    # mouse cursor
    cx, cy = bx + 180 + 6 * math.sin(t * 4), by + 40 + (8 if pulse > 0 else 0)
    d.polygon([(cx, cy), (cx, cy + 44), (cx + 12, cy + 33), (cx + 22, cy + 52), (cx + 30, cy + 48),
               (cx + 20, cy + 30), (cx + 34, cy + 30)], fill="white", outline=OUTL)
    # tired villager in corner
    villager(img, 430, 250, .45, eyes="normal", blink=(t % 1.4) < .5, sweat=t * .6, look=-6)
    label(img, 460, 70, "zzz?", 30, (220, 220, 255), 4)
    return camera(img, lerp(1.0, 1.08, p), t=t)


def s6(p, t, T):  # night zombies
    img = bg("night").copy()
    n = 6
    for k in range(n):
        side = -1 if k % 2 == 0 else 1
        dist = 330 + (k // 2) * 110
        x = 270 + side * dist * (1 - .55 * ease(seg(p, .1, 1)))
        zombie(img, x, GY + 8 + (k // 2) * 4, .55 - (k // 2) * .06, t + k, flip=side < 0, dark=.75)
    villager(img, 270, GY + 10, .75, eyes="wide", shake=math.sin(t * 40) * 2.5, sweat=t * 1.2,
             blink=False)
    if p > .65:
        bubble(img, 330, GY - 270, "*standing still*", 22, ease(seg(p, .65, .72)))
    hud(img, hearts=10, items=())
    return camera(img, lerp(1.0, 1.25, ease(p)), 270, GY - 200, t=t)


def s7(p, t, T):  # hiss
    img = bg("village").copy()
    rise = ease(seg(p, .2, .55))
    sneaky(img, 400, GY + 10, 1.0, flash=(.5 + .5 * math.sin(t * 20)) * seg(p, .7, .8) if p > .7 else 0,
           swell=seg(p, .75, 1))
    villager(img, 220, GY + 10, 1.0, look=0, eyes="wide" if p > .6 else "normal",
             sweat=t if p > .6 else 0, blink=p < .6 and (t % 2) < .12)
    if p > .65:
        label(img, 420, GY - 430, "sss" + "s" * int(seg(p, .65, 1) * 6), 46, (120, 230, 100), 5)
    img = camera(img, lerp(1.2, 1.55, ease(p)), 300, GY - 230, shake=6 * seg(p, .8, 1), t=t)
    return img


def s8(p, t, T):  # boom
    q = seg(p, .0, .3)
    img = bg("crater").copy()
    d = ImageDraw.Draw(img)
    # crater
    for (bx, by) in [(160, GY), (200, GY), (240, GY), (280, GY), (320, GY), (200, GY + BS), (240, GY + BS), (280, GY + BS)]:
        d.rectangle([bx, by, bx + BS - 1, by + BS - 1], fill=(40, 30, 25))
    # flying house blocks
    rnd = random.Random(5)
    for k in range(14):
        a = rnd.uniform(-2.6, -.5)
        v = rnd.uniform(400, 900)
        tt = q * 1.6 + p
        bx = 120 + math.cos(a) * v * tt
        by = GY - 100 + math.sin(a) * v * tt + 900 * tt * tt
        if -BS < by < H:
            t2 = tex(rnd.choice(["planks", "log", "cobble"]), k % 5).rotate(tt * 400 * (k % 3 - 1))
            img.paste(t2, (int(bx), int(by)))
    villager(img, 270, GY + BS + 10, 1.0, soot=.85, eyes="wide", blink=(t % 1.7) < .15 and p > .5,
             look=int(math.sin(t * 2) * 6))
    particles(img, 270, GY - 120, q, 50, 8, ((255, 230, 120), (255, 140, 40), (90, 90, 90), (40, 40, 40)), 420, 26, 200)
    if p > .5:
        label(img, 120, GY - 420, "*cough*", 30, (200, 200, 200), 4)
    img = camera(img, lerp(1.4, 1.15, ease(p)), 270, GY - 160, shake=18 * (1 - q), t=t)
    flash(img, (1 - seg(p, 0, .12)) * .95, (255, 240, 200))
    return img


def s9(p, t, T):  # farmer, carrots stolen
    img = bg("farm").copy()
    d = ImageDraw.Draw(img)
    xs = list(range(0, W, BS))
    pxp = lerp(-200, W + 200, ease(seg(p, .45, .95)))
    for x in xs:
        if x + 20 > pxp:  # carrot still there
            d.rectangle([x + 12, GY - 26, x + 16, GY], fill=(60, 170, 50))
            d.rectangle([x + 20, GY - 34, x + 24, GY], fill=(70, 190, 60))
            d.rectangle([x + 26, GY - 22, x + 30, GY], fill=(60, 170, 50))
            d.rectangle([x + 15, GY - 4, x + 27, GY + 6], fill=(245, 140, 30))
    villager(img, 230, GY + 10, .85, hat="straw", eyes="wide" if p > .6 else "normal",
             sweat=t if p > .7 else 0, look=8 if p > .5 else 0, blink=(t % 3) < .12)
    if p > .45:
        player(img, pxp, GY + 6, .75, run=t * 3)
        k = sum(1 for x in xs if x + 20 <= pxp)
        if k:
            label(img, min(max(pxp, 150), 390), GY - 320, f"+{k} carrot" + ("s" if k > 1 else ""), 30, (255, 200, 80), 4)
    hud(img, items=("carrot",) * (2 if p > .9 else 0) + ("sword",))
    return camera(img, 1.12, 270, GY - 200, t=t)


def s10(p, t, T):  # lightning -> witch
    img = bg("storm").copy()
    d = ImageDraw.Draw(img)
    rnd = random.Random(int(t * 20))
    for _ in range(70):
        x, y = rnd.randint(0, W), rnd.randint(0, H)
        d.line([x, y, x - 6, y + 26], fill=(170, 180, 210), width=2)
    strike = seg(p, .28, .4)
    witch = 1.0 if p > .34 else 0.0
    villager(img, 270, GY + 10, 1.0, witch=witch, eyes="wide" if witch else "normal",
             blink=(t % 2.5) < .12 and not witch, soot=.4 * (1 - seg(p, .4, .6)) if witch else 0)
    if 0 < strike < 1:
        pts = [(270 + rnd.randint(-10, 10), 0)]
        y = 0
        while y < GY - 200:
            y += rnd.randint(50, 90)
            pts.append((270 + rnd.randint(-40, 40), y))
        d.line(pts, fill=(255, 255, 255), width=10)
        d.line(pts, fill=(200, 230, 255), width=4)
    if p > .55:
        for k, (qx, qy) in enumerate([(120, GY - 380), (420, GY - 420), (440, GY - 300)]):
            label(img, qx, qy + 6 * math.sin(t * 4 + k), "?", 60, (255, 230, 80), 5)
    img = camera(img, lerp(1.05, 1.4, ease(p)), 270, GY - 200, shake=14 * (strike > 0 and strike < 1), t=t)
    flash(img, (1 - seg(p, .3, .42)) * (p > .3) * .9, (230, 240, 255))
    return img


def s11(p, t, T):  # golem throws you
    img = bg("village").copy()
    lift = ease(seg(p, .1, .45))
    throw = seg(p, .72, 1)
    golem(img, 330, GY + 10, .8, arms=lift * .4 - .6 * ease(seg(p, .7, .76)))
    if throw <= 0:
        vy = GY + 10 - lift * 230
        villager(img, 220 + lift * 90, vy, .65, eyes="normal" if p < .5 else "wide",
                 look=8 if p < .6 else 0, blink=(t % 2) < .1, sweat=t if p > .6 else 0)
        if .45 < p < .7:
            bubble(img, 200, vy - 250, "my hero ♥" if False else "MY HERO!", 26, ease(seg(p, .45, .5)))
    else:
        vx = 310 - 180 * throw
        vy = GY - 220 - 1500 * ease(throw)
        villager(img, vx, vy, .65, eyes="wide", rot=throw * 720)
        label(img, 270, 200, "W H E E E", 44, (255, 255, 255), 5)
    hud(img, items=())
    return camera(img, 1.1, 270, GY - 260, t=t)


def s12(p, t, T):  # lava
    img = bg("lava").copy()
    fall = ease(seg(p, 0, .3))
    vy = lerp(-200, GY + 40, fall)
    if p < .3:
        villager(img, 270, vy, .7, eyes="wide", rot=p * 600)
    else:
        sink = seg(p, .3, .7)
        lay = Image.new("RGB", img.size)
        villager(img, 270, GY + 60 + sink * 260, .7, eyes="wide", soot=sink)
        for x in range(-BS, W + BS, BS):
            for y in range(GY + 40, H + BS, BS):
                if 40 <= x <= 460:
                    block(img, "lava", x, y, seed=(x // BS + int(t * 4)) % 5)
        particles(img, 270, GY + 40, seg(p, .3, .6), 30, 4, ((255, 200, 60), (255, 120, 20)), 260, 16, 500)
    if p > .7:
        ov = Image.new("RGB", img.size, (140, 0, 0))
        img = Image.blend(img, ov, .55 * ease(seg(p, .7, .8)))
        label(img, W / 2, 330, "GAME OVER", 62, (255, 255, 255), 6)
        d = ImageDraw.Draw(img)
        box(d, 120, 420, 300, 60, (110, 110, 110))
        d.text((270, 450), "Respawn", font=ImageFont.truetype(FONT, 28), fill=(70, 70, 70), anchor="mm")
        d.line([140, 450, 400, 450], fill=(200, 40, 40), width=6)
        label(img, W / 2, 530, "(villagers can't)", 28, (255, 200, 200), 4)
    return camera(img, 1.0, t=t, shake=8 * (0 < seg(p, .3, .45) < 1))


def s13(p, t, T):  # wake up, hrmm
    img = bg("room").copy()
    nose = ease(seg(p, .8, .9))
    mood = "scared" if p < .15 else ("smile" if p < .72 else "scared")
    human(img, 300, 830, 1.0, mood=mood, nose=nose)
    if .4 < p < .68:
        bubble(img, 380, 400, "THANK GOODNESS", 26, ease(seg(p, .4, .45)))
    if p > .72:
        bubble(img, 380, 400, "HRMM.", 52, ease(seg(p, .72, .78)))
    if p > .9:
        label(img, W / 2, 140, "...oh no.", 54, (255, 230, 80), 6)
    img = camera(img, lerp(1.0, 1.6, ease(seg(p, .7, .95))), 300, 560, t=t)
    flash(img, 1 - seg(p, 0, .08))
    return img


SCENES = [s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13]


# --------------------------------------------------------------------------- captions
CAP_FONT = ImageFont.truetype(FONT, 92)
TITLE_FONT = ImageFont.truetype(FONT, 64)


def word_times(i):
    words = caption_words(i)
    wts = [len(w.strip(".,:!?")) + 2.5 + (3 if w[-1] in ".,:!?" else 0) for w in words]
    tot = sum(wts)
    t, out = LEAD, []
    for w, k in zip(words, wts):
        dt = DURS[i] * k / tot
        out.append((w, t, t + dt))
        t += dt
    return out


def chunks(i):
    wt = word_times(i)
    groups, cur = [], []
    for w in wt:
        cur.append(w)
        if len(cur) == 3 or w[0][-1] in ".,:!?" or len(" ".join(x[0] for x in cur)) > 14:
            groups.append(cur)
            cur = []
    if cur:
        groups.append(cur)
    return groups


def draw_captions(big, i, t):
    groups = chunks(i)
    g = None
    for grp in groups:
        if grp[0][1] - .02 <= t:
            g = grp
    if g is None or t > g[-1][2] + 0.6:
        return
    d = ImageDraw.Draw(big)
    words = [w.upper() for w, _, _ in g]
    gap = 26
    widths = [d.textlength(w, font=CAP_FONT) for w in words]
    total = sum(widths) + gap * (len(words) - 1)
    scale_t = seg(t, g[0][1], g[0][1] + .1)
    font = CAP_FONT if scale_t >= 1 else ImageFont.truetype(FONT, int(92 * (0.82 + .18 * ease(scale_t))))
    if font is not CAP_FONT:
        widths = [d.textlength(w, font=font) for w in words]
        total = sum(widths) + gap * (len(words) - 1)
    x = (big.width - total) / 2
    y = big.height * 0.745
    if total > big.width - 60:  # shrink if too wide
        f2 = ImageFont.truetype(FONT, int(font.size * (big.width - 60) / total))
        widths = [d.textlength(w, font=f2) for w in words]
        total = sum(widths) + gap * (len(words) - 1)
        x, font = (big.width - total) / 2, f2
    for (w, a, b), ww, wu in zip(g, widths, words):
        active = a <= t < b or (t >= b and (w, a, b) == g[-1])
        col = (255, 222, 40) if active else (255, 255, 255)
        d.text((x, y), wu, font=font, fill=col, stroke_width=9, stroke_fill=(12, 10, 10), anchor="ls")
        x += ww + gap


def draw_title(big, t):
    if t > 3.2:
        return
    a = 1 - seg(t, 2.8, 3.2)
    d = ImageDraw.Draw(big)
    lines = ["I WISHED MYSELF", "INTO MINECRAFT...", "AS A VILLAGER"]
    y = 170
    for k, ln in enumerate(lines):
        col = (255, 255, 255) if k < 2 else (120, 230, 90)
        if a < 1:
            col = tuple(int(c * a + 0) for c in col)
        d.text((big.width / 2, y), ln, font=TITLE_FONT, fill=col, stroke_width=8, stroke_fill=(12, 10, 10), anchor="mm")
        y += 82


# --------------------------------------------------------------------------- render
def render_scene(i):
    T = scene_len(i)
    n = int(round(T * FPS))
    out = f"build/seg{i:02d}.mp4"
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1080x1920",
           "-r", str(FPS), "-i", "-", "-i", f"build/audio/line{i:02d}.wav",
           "-filter_complex", f"[1:a]adelay={int(LEAD*1000)}|{int(LEAD*1000)},apad=whole_dur={T}[a]",
           "-map", "0:v", "-map", "[a]", "-t", f"{n / FPS:.3f}",
           "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-ac", "2", out]
    pr = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(n):
        t = f / FPS
        p = t / T
        img = SCENES[i](p, t, T)
        big = img.resize((1080, 1920), Image.NEAREST)
        draw_captions(big, i, t)
        if i == 0:
            draw_title(big, t)
        pr.stdin.write(big.tobytes())
    pr.stdin.close()
    pr.wait()
    return out


def still(i, p):
    T = scene_len(i)
    t = p * T
    img = SCENES[i](p, t, T).resize((1080, 1920), Image.NEAREST)
    draw_captions(img, i, t)
    if i == 0:
        draw_title(img, t)
    return img


if __name__ == "__main__":
    if sys.argv[1:2] == ["stills"]:
        os.makedirs("build/stills", exist_ok=True)
        for i in range(len(SCENES)):
            ims = [still(i, p).resize((270, 480)) for p in (.15, .5, .85)]
            sheet = Image.new("RGB", (810, 480))
            for k, im in enumerate(ims):
                sheet.paste(im, (k * 270, 0))
            sheet.save(f"build/stills/s{i:02d}.jpg", quality=85)
        print("stills done")
        sys.exit()
    idx = [int(a) for a in sys.argv[1:]] or list(range(len(SCENES)))
    with Pool(4) as pool:
        for o in pool.imap_unordered(render_scene, idx):
            print("done", o, flush=True)
