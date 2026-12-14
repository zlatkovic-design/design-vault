"""Render the Design Vault LinkedIn video frame by frame (1080 x 1080, 30 fps), then add the soundtrack.

Run from the project root:  python tools/render_vault_promo.py
Needs: site/assets/vault/vault-data.js and promo/vault-graph-data.js (python tools/build_vault.py), the Geist font installed,
and imageio_ffmpeg. Writes promo/vault-linkedin.mp4. The scene mirrors promo/vault-promo.html, but every frame is
drawn here at a fixed rate, so the timing is exact (screen-recording the heavy graph dropped frames).
"""
import json
import math
import os
import random
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = H = 1080
FPS = 30
LEN = 36.0
FONT = r"C:\Windows\Fonts\Geist-VariableFont_wght.ttf"
if not os.path.exists(FONT):
    FONT = os.path.join(os.environ["LOCALAPPDATA"], r"Microsoft\Windows\Fonts\Geist-VariableFont_wght.ttf")
BG = (10, 11, 10)
FG = (241, 243, 238)
MUTE = (139, 145, 137)
ACC = (140, 245, 166)
INK = (7, 19, 11)


def load(path, name):
    s = open(os.path.join(ROOT, path), encoding="utf-8").read()
    return json.loads(s[s.index("{"):s.rindex("}") + 1])


V = load("site/assets/vault/vault-data.js", "VAULT")
G = load("promo/vault-graph-data.js", "VAULT_GRAPH")
POSTS = [(t + " " + " ".join(V["tags"][i] for i in g)).lower() for _, t, _, g in V["posts"]]

_fonts = {}


def font(size, weight=400):
    k = (size, weight)
    if k not in _fonts:
        f = ImageFont.truetype(FONT, size)
        try:
            f.set_variation_by_axes([weight])
        except Exception:
            pass
        _fonts[k] = f
    return _fonts[k]


def ease(a):
    a = min(1, max(0, a))
    return 1 - (1 - a) ** 3


def fade(t, t_in, t_out=None, d_in=.6, d_out=.4):
    """0..1 visibility of something shown at t_in and hidden at t_out"""
    v = ease((t - t_in) / d_in)
    if t_out is not None:
        v *= 1 - ease((t - t_out) / d_out)
    return v


NOISE = "░▒▓#%*+=-:."


def scramble(t, t0, old, new, dur=.9):
    """text resolving left to right through block glyphs, like Mirno.scramble"""
    p = (t - t0) / dur
    if p <= 0:
        return old
    if p >= 1:
        return new
    n = max(len(old), len(new))
    rnd = random.Random(int(t * 22))
    out = ""
    for i in range(n):
        q = (p - i / n * .6) / .4
        if q >= 1:
            out += new[i] if i < len(new) else ""
        elif q <= 0:
            out += old[i] if i < len(old) else ""
        else:
            out += NOISE[rnd.randrange(len(NOISE))]
    return out


# ---------- the script: (time, caption parts) where a part is (text, emphasis) ----------
CAPS = [
    (0.3, [("I keep going back to one profile for ", 0), ("design", 1), (" resources.", 0)]),
    (5.4, [("Its search can't find them ", 0), ("again", 1), (".", 0)]),
    (8.0, [("So I pulled them into my own ", 0), ("vault", 1), (".", 0)]),
    (13.0, [("Every post, linked by ", 0), ("topic", 1), (".", 0)]),
    (17.6, [("Pull one thread…", 0)]),
    (24.8, [("…or search ", 0), ("all", 1), (" of it.", 0)]),
    (29.6, [("Next: more people I learn ", 0), ("from", 1), (".", 0)]),
]
FOCUS = [(17.6, "design-systems"), (20.4, "accessibility"), (22.6, "ai"), (24.8, None)]
MATCH = (26.6, 29.6, "tokens")
READS = [(17.6, "#design-systems · 343 posts"), (20.4, "#accessibility · 461 posts"), (22.6, "#ai · 244 posts"),
         (24.8, "search: tokens"), (26.6, None), (29.6, "2,528 posts · 182 topics · 1 vault")]
GRAPH_IN = 13.4
END = 32.6
CUES = [[0.56, "caption"], [4.4, "select"], [5.66, "caption"], [8.26, "caption"], [8.8, "switch"], [10.2, "morph"],
        [13.26, "caption"], [13.4, "summon"], [17.6, "hover"], [17.86, "caption"], [20.4, "hover"], [22.6, "hover"],
        [24.8, "switch"], [25.06, "caption"], [26.6, "select"], [29.6, "morph"], [29.86, "caption"], [32.6, "end"]]
CUES += [[2.6 + i * .14, "key"] for i in range(len("dashboard tables")) if i % 2 == 0]

# ---------- graph ----------
hubs = G["hubs"]
T = len(hubs)
xy = np.array(G["xy"], dtype=np.float32).reshape(-1, 2)
P = len(xy)
base = np.vstack([np.array([G["root"]], dtype=np.float32), np.array([h[1] for h in hubs], dtype=np.float32), xy])
N = len(base)
kind = np.array([0] + [1] * T + [2] * P)
rad0 = np.array([7.0] + [2.8 + math.sqrt(len(h[2])) * .45 for h in hubs] + [1.8] * P, dtype=np.float32)
links = [(0, 1 + k) for k in range(T)] + [(1 + k, 1 + T + m) for k, h in enumerate(hubs) for m in h[2]]
L = np.array(links, dtype=np.int32)
nbrs = {1 + k: set([0] + [1 + T + m for m in h[2]]) for k, h in enumerate(hubs)}
hub_of = {h[0]: 1 + k for k, h in enumerate(hubs)}
idx = np.arange(N)
delay = np.where(kind == 2, .3, 0) + np.hypot(base[:, 0], base[:, 1]) * .00075
phase = (idx * 1.7) % 6.283
start = np.stack([np.cos((idx * 2.399) % 6.283), np.sin((idx * 2.399) % 6.283)], 1).astype(np.float32) * 8
ext = float(np.sort(np.hypot(base[:, 0], base[:, 1]))[int(N * .985)])
S0 = 900 / (2 * ext)
match_idx = set(1 + T + i for i, low in enumerate(POSTS) if MATCH[2] in low)


def graph_layer(t, cam, pos, hot, hot_amt, match_on):
    img = np.zeros((H, W, 3), np.float32)
    sx = W / 2 + (pos[:, 0] - cam[0]) * cam[2]
    sy = H / 2 + 40 + (pos[:, 1] - cam[1]) * cam[2]
    pts = np.stack([sx, sy], 1)
    dim = max(hot_amt, 1.0 if match_on else 0.0)
    # links, faint
    lay = np.zeros((H, W), np.uint8)
    a = (pts[L[:, 0]] * 16).astype(np.int32); b = (pts[L[:, 1]] * 16).astype(np.int32)
    for p, q in zip(a, b):
        cv2.line(lay, tuple(p), tuple(q), 255, 1, cv2.LINE_AA, 4)
    img += (lay[..., None] / 255.0) * (0.075 - 0.05 * dim) * 255
    if hot >= 0 and hot_amt > .01:
        lay2 = np.zeros((H, W), np.uint8)
        hp = tuple((pts[hot] * 16).astype(np.int32))
        for j in nbrs[hot]:
            cv2.line(lay2, hp, tuple((pts[j] * 16).astype(np.int32)), 255, 1, cv2.LINE_AA, 4)
        img += (lay2[..., None] / 255.0) * .6 * hot_amt * np.array(ACC, np.float32)
    # nodes
    r = rad0 * min(2.6, max(.9, math.sqrt(cam[2] * 2.6)))
    lit = np.ones(N, bool)
    if hot >= 0:
        lit[:] = False; lit[hot] = True; lit[list(nbrs[hot])] = True
    elif match_on:
        lit[:] = False; lit[list(match_idx)] = True
    order = np.argsort(kind == 2)[::-1]  # posts first, then hubs on top
    dimlay = np.zeros((H, W, 3), np.uint8)      # dimmed dots, added faintly
    litlay = np.zeros((H, W, 3), np.uint8)      # full-strength dots, laid over everything
    litmask = np.zeros((H, W), np.uint8)
    for i in order:
        X, Y = sx[i], sy[i]
        if X < -30 or Y < -30 or X > W + 30 or Y > H + 30:
            continue
        col = FG if kind[i] == 0 else ACC if kind[i] == 1 else ((241, 243, 238) if (lit[i] and dim > 0) else MUTE)
        rr = r[i] * (1 + .6 * hot_amt if i == hot else (2.2 if match_on and lit[i] and kind[i] == 2 else 1))
        c = (int(X * 16), int(Y * 16)); R = max(1, int(rr * 16))
        if lit[i] or dim < .01:
            cv2.circle(litlay, c, R, col[::-1], -1, cv2.LINE_AA, 4)
            cv2.circle(litmask, c, R, 255, -1, cv2.LINE_AA, 4)
        else:
            cv2.circle(dimlay, c, R, col[::-1], -1, cv2.LINE_AA, 4)
    img += dimlay.astype(np.float32) * (1 - .84 * dim)
    m = litmask[..., None] / 255.0
    img = img * (1 - m) + litlay.astype(np.float32) * m
    # labels: hub names fade in by size and zoom; the focused hub always shows
    labels = []
    for i in range(1, 1 + T):
        n = len(hubs[i - 1][2])
        al = max(0, min(1, (math.sqrt(n) * cam[2] - 10) / 5))
        if hot >= 0:
            al = 1 if i == hot else al * (1 - .85 * hot_amt)
        if al > .03:
            labels.append((sx[i], sy[i] - r[i] - 10, "#" + hubs[i - 1][0], al))
    return img, labels


def caption_at(t):
    cur, nxt = None, None
    for k, (t0, parts) in enumerate(CAPS):
        if t >= t0:
            cur = (t0, parts, CAPS[k + 1][0] if k + 1 < len(CAPS) else END)
    return cur


def render():
    out = os.path.join(ROOT, "promo", "vault-video-only.mp4")
    ff = __import__("imageio_ffmpeg").get_ffmpeg_exe()
    proc = subprocess.Popen([ff, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                             "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
    pos = start.copy()
    cam = [0.0, 60.0, S0]
    hot, hot_amt = -1, 0.0
    bgimg = np.zeros((H, W, 3), np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    glow = np.clip(1 - np.hypot((xx - W / 2) / (W * .65), (yy - H * .55) / (H * .6)), 0, 1)[..., None]
    bgimg[:] = np.array(BG, np.float32) + glow * np.array([7, 11, 7], np.float32)
    frames = int(LEN * FPS)
    for f in range(frames):
        t = f / FPS
        img = bgimg.copy()
        labels = []
        # ---------- graph ----------
        g_on = fade(t, GRAPH_IN, None, 1.2)
        if g_on > 0:
            age = t - GRAPH_IN
            aim = [0.0, 60.0, S0]
            hot_name = None
            for t0, name in FOCUS:
                if t >= t0:
                    hot_name = name
            hot = hub_of[hot_name] if hot_name else -1
            if hot >= 0:
                aim = [float(base[hot, 0]) * .7, float(base[hot, 1]) * .7, S0 * 1.9]
            for k in range(3):
                cam[k] += (aim[k] - cam[k]) * .088
            hot_amt += ((1.0 if hot >= 0 else 0.0) - hot_amt) * .23
            a = np.clip((age - delay) / 1.5, 0, 1); e = (1 - (1 - a) ** 3)[:, None]
            tgt = base + np.stack([np.sin(t / 2.6 + phase), np.cos(t / 3.1 + phase)], 1) * 2.4
            pos += (tgt * e - pos) * .294
            match_on = MATCH[0] <= t < MATCH[1]
            gimg, labels = graph_layer(t, cam, pos, hot, hot_amt, match_on)
            img = img * (1 - g_on) + np.maximum(img, gimg) * g_on if g_on < 1 else np.maximum(img, gimg)
        frame = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)[..., ::-1])
        d = ImageDraw.Draw(frame, "RGBA")
        for (lx, ly, txt, al) in labels:
            fnt = font(17, 500); w_ = d.textlength(txt, font=fnt)
            d.text((lx - w_ / 2, ly - 17), txt, font=fnt, fill=FG + (int(255 * al * g_on),))
        # ---------- act 1: the search that finds nothing ----------
        s_vis = fade(t, 0, 8.0, .01, .6)
        if s_vis > 0:
            shake = 0
            if 4.4 <= t < 4.85:
                p = (t - 4.4) / .45; shake = math.sin(p * math.pi * 6) * 12 * (1 - p)
            y0 = 470 - (1 - s_vis) * 30 * (t > 8)
            d.rounded_rectangle([140 + shake, y0, W - 140 + shake, y0 + 84], radius=42, fill=(23, 26, 23, int(255 * s_vis)), outline=(255, 255, 255, int(26 * s_vis)), width=2)
            cx, cy = 140 + 30 + 15 + shake, y0 + 42
            d.ellipse([cx - 11, cy - 11, cx + 7, cy + 7], outline=MUTE + (int(255 * s_vis),), width=2)
            d.line([cx + 5, cy + 5, cx + 13, cy + 13], fill=MUTE + (int(255 * s_vis),), width=2)
            typed = "dashboard tables"[:max(0, min(16, int((t - 2.6) / .14) + 1))] if t >= 2.6 else ""
            fnt = font(30, 400)
            d.text((cx + 32, cy - 19), typed, font=fnt, fill=FG + (int(255 * s_vis),))
            if int(t * 2) % 2 == 0:
                tx = cx + 32 + d.textlength(typed, font=fnt) + 4
                d.rectangle([tx, cy - 17, tx + 2, cy + 17], fill=ACC + (int(255 * s_vis),))
            nv = fade(t, 4.4, 8.0, .5, .6)
            if nv > 0:
                fnt = font(20, 400); txt = "no way to search one person's posts by topic"
                d.text(((W - d.textlength(txt, font=fnt)) / 2, 590), txt, font=fnt, fill=MUTE + (int(255 * nv),))
        # ---------- act 2: the export ----------
        pv = fade(t, 8.8, 13.0)
        if pv > 0:
            items = [("LinkedIn posts", 0), ("→", 2), ("Apify", 1), ("→", 2), ("Obsidian", 0)]
            fnt, fa = font(30, 500), font(30, 400)
            widths = [d.textlength(s, font=fa if k == 2 else fnt) + (0 if k == 2 else 60) for s, k in items]
            x = (W - sum(widths) - 26 * 4) / 2; y = 440 + (1 - pv) * 20
            for (s, k), w_ in zip(items, widths):
                if k == 2:
                    d.text((x, y + 22), s, font=fa, fill=MUTE + (int(255 * pv),))
                else:
                    d.rounded_rectangle([x, y, x + w_, y + 78], radius=22, fill=(ACC if k == 1 else (23, 26, 23)) + (int(255 * pv),))
                    d.text((x + 30, y + 20), s, font=fnt, fill=(INK if k == 1 else FG) + (int(255 * pv),))
                x += w_ + 26
        bv = fade(t, 10.2, 13.0)
        if bv > 0:
            num = scramble(t, 10.2, "0", "2,528", 1.1)
            fnt = font(150, 300); w_ = d.textlength(num, font=fnt)
            d.text(((W - w_) / 2, 580 + (1 - bv) * 20), num, font=fnt, fill=FG + (int(255 * bv),))
            fnt = font(18, 400); txt = "POSTS, ONE NOTE EACH"
            d.text(((W - d.textlength(txt, font=fnt)) / 2, 760), txt, font=fnt, fill=MUTE + (int(255 * bv),))
        # ---------- frame chrome ----------
        fnt = font(15, 500)
        d.text((64, 50), "DESIGN VAULT", font=fnt, fill=FG)
        d.text((64 + d.textlength("DESIGN VAULT  ", font=fnt), 50), "·  SIDE PROJECT", font=font(15, 400), fill=MUTE)
        d.text((W - 64 - d.textlength("OBSIDIAN", font=font(15, 400)), 50), "OBSIDIAN", font=font(15, 400), fill=MUTE)
        # caption: each line fades and rises in, then out before the next
        c = caption_at(t)
        if c:
            t0, parts, t1 = c
            v = fade(t, t0 + .26, t1, .6, .26)
            if v > 0:
                fnt = font(60, 400); x, y = 64, 108 + (1 - v) * 24
                words = [(w, em) for s, em in parts for w in s.replace(" ", "\0 ").split("\0") if w]
                for w, em in words:          # wrap word by word inside the 64 px margins
                    ww = d.textlength(w, font=fnt)
                    if x + ww > W - 64 and x > 64 and w.strip():
                        x, y = 64, y + 64
                        w = w.lstrip(); ww = d.textlength(w, font=fnt)
                    d.text((x, y), w, font=fnt, fill=(ACC if em else FG) + (int(255 * v),))
                    x += ww
        # read line under the graph
        rt, prev = None, ""
        for k, (t0, s) in enumerate(READS):
            if t >= t0:
                cur = s if s else "search: tokens · %d posts" % len(match_idx)
                rt = scramble(t, t0, prev, cur, .7); prev = cur
            else:
                prev = (s if s else "search: tokens · %d posts" % len(match_idx)) if False else prev
        if rt and t < END:
            d.text((64, H - 78), rt, font=font(18, 400), fill=ACC + (int(255 * g_on),))
        # ---------- end card ----------
        ev = fade(t, END, None, .9)
        if ev > 0:
            d.rectangle([0, 0, W, H], fill=BG + (int(255 * ev),))
            a_ = int(255 * ev)
            cx, cy = W / 2, 420
            d.rounded_rectangle([cx - 36, cy - 26, cx + 36, cy + 26], radius=9, outline=ACC + (a_,), width=4)
            d.line([cx - 36, cy - 8, cx + 36, cy - 8], fill=ACC + (a_,), width=4)
            d.line([cx - 20, cy - 26, cx - 20, cy - 8], fill=ACC + (a_,), width=4)
            fnt = font(104, 400); t1, t2 = "Design ", "Vault"
            w_ = d.textlength(t1, font=fnt) + d.textlength(t2, font=fnt); x = (W - w_) / 2
            d.text((x, 480), t1, font=fnt, fill=FG + (a_,)); d.text((x + d.textlength(t1, font=fnt), 480), t2, font=fnt, fill=ACC + (a_,))
            for k, (txt, col) in enumerate([("A SIDE PROJECT BY NIKOLA ZLATKOVIĆ", FG), ("ZLATKOVIC.DESIGN", MUTE)]):
                fnt = font(18, 500 if k == 0 else 400)
                d.text(((W - d.textlength(txt, font=fnt)) / 2, 630 + k * 32), txt, font=fnt, fill=col + (a_,))
        # gentle fade in and out of the whole video
        arr = np.asarray(frame).astype(np.float32)
        k = min(1, t / .4, (LEN - t) / .6)
        proc.stdin.write((arr * max(0, k)).astype(np.uint8).tobytes())
        if f % 90 == 0:
            print(f"frame {f}/{frames}", flush=True)
    proc.stdin.close(); proc.wait()
    return out


if __name__ == "__main__":
    video = render()
    with open(os.path.join(ROOT, "promo", "vault-cues.json"), "w") as fh:
        json.dump(sorted(CUES), fh)
    subprocess.run([sys.executable, os.path.join(ROOT, "tools", "promo_audio.py"), "promo/vault-cues.json", "promo/vault-soundtrack.wav", str(LEN)], check=True, cwd=ROOT)
    ff = __import__("imageio_ffmpeg").get_ffmpeg_exe()
    subprocess.run([ff, "-y", "-loglevel", "error", "-i", video, "-i", os.path.join(ROOT, "promo", "vault-soundtrack.wav"),
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
                    os.path.join(ROOT, "promo", "vault-linkedin.mp4")], check=True)
    print("promo/vault-linkedin.mp4")
