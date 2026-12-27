"""Draws the aftersong wordmark options as single-colour SVG outlines."""
import glob, math, os, sys
import numpy as np
from matplotlib.font_manager import FontProperties
from matplotlib.textpath import TextPath
from shapely import affinity as af
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union, transform

OUT = os.path.dirname(os.path.abspath(__file__))
MIK = os.path.join(os.environ['LOCALAPPDATA'], 'Programs', 'MiKTeX')
def font(n): return FontProperties(fname=glob.glob(os.path.join(MIK, '**', n), recursive=True)[0])

def glyph(ch, fp):
    tp = TextPath((0, 0), ch, size=100, prop=fp)
    g = Polygon()
    for p in tp.to_polygons(closed_only=True):
        if len(p) > 3: g = g.symmetric_difference(Polygon(p).buffer(0))
    return g

def word(text, fp, gap=0, jitter=0, rng=None):
    x, out = 0, []
    for ch in text:
        g = glyph(ch, fp)
        a, _, b, _ = g.bounds
        g = af.translate(g, x - a, rng.uniform(-jitter, jitter) if jitter else 0)
        if jitter: g = af.rotate(g, rng.uniform(-jitter, jitter) * .9)
        out.append(g); x += b - a + gap
    return out

def noise(rng, scale, n=14):
    k = rng.normal(0, 1 / scale, (n, 2)); ph = rng.uniform(0, 6.28, n)
    return lambda x, y: np.sin(np.outer(x, k[:, 0]) + np.outer(y, k[:, 1]) + ph).sum(1) / math.sqrt(n / 2)

def rough(g, rng, amp=.8, scale=2.2, seg=.7):
    a, b = noise(rng, scale), noise(rng, scale); c, d = noise(rng, scale * 4), noise(rng, scale * 4)
    def f(x, y, z=None):
        x, y = np.asarray(x), np.asarray(y)
        return x + amp * (.6 * a(x, y) + .6 * c(x, y)), y + amp * (.6 * b(x, y) + .6 * d(x, y))
    return transform(f, g.segmentize(seg)).buffer(0)

def blob(rng, x, y, r):
    t = np.linspace(0, 2 * math.pi, 14, endpoint=False); q = r * rng.uniform(.55, 1.3, 14)
    return Polygon(np.c_[x + q * np.cos(t), y + q * np.sin(t)]).buffer(r * .25).buffer(-r * .15)

def wear(g, rng, n, r=(.25, 1.3)):
    x0, y0, x1, y1 = g.bounds
    return g.difference(unary_union([blob(rng, rng.uniform(x0, x1), rng.uniform(y0, y1), r[0] + (r[1] - r[0]) * rng.random() ** 3) for _ in range(n)]))

def curve(pts, n=26):
    p = np.array(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-2]])

def stroke(pts, w0, w1=None, mid=None, ball=0):
    """Smooth stroke through pts; half-width runs w0 -> mid -> w1."""
    c = curve(pts); w1 = w0 if w1 is None else w1; mid = (w0 + w1) / 2 if mid is None else mid
    w = np.interp(np.linspace(0, 1, len(c)), [0, .5, 1], [w0, mid, w1])
    parts = [unary_union([Point(c[i]).buffer(w[i], 6), Point(c[i + 1]).buffer(w[i + 1], 6)]).convex_hull for i in range(len(c) - 1)]
    if ball: parts.append(Point(c[-1]).buffer(ball))
    return unary_union(parts)

def save(name, g, tol=.07, pad=3):
    polys = [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > .12]
    g = unary_union(polys).simplify(tol); x0, y0, x1, y1 = g.bounds
    d = ''
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        for r in [p.exterior, *p.interiors]:
            if Polygon(r).area < .1: continue
            d += 'M' + 'L'.join(f'{x - x0 + pad:.2f} {y1 - y + pad:.2f}' for x, y in r.coords[:-1]) + 'Z'
    w, h = x1 - x0 + 2 * pad, y1 - y0 + 2 * pad
    for suf, col in (('', '#0b0a0b'), ('-white', '#f1efea')):
        with open(os.path.join(OUT, name + suf + '.svg'), 'w', newline='\n') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.1f} {h:.1f}" role="img" aria-label="aftersong"><path fill="{col}" fill-rule="evenodd" d="{d}"/></svg>\n')
    print(name, round(w), round(h), len(d) // 1024, 'KB')

def flourish():
    rng = np.random.default_rng(316)
    L = word('aftersong', font('lmroman10-bold.otf'), gap=-1.2)
    c = [((g.bounds[0] + g.bounds[2]) / 2, g.bounds) for g in L]
    a, f, t, e, r, s, o, n, g = [b for _, b in c]
    end = g[2]
    sw = [
        stroke([(f[2] - 6, 66), (f[0] + 14, 84), (f[0] + 20, 106), (f[0] + 48, 119), (f[0] + 76, 110), (f[0] + 74, 95), (f[0] + 63, 97)], 2, 1, 3.7, 5),
        stroke([(f[0] + 12, 74), (f[0] + 2, 92), (f[0] - 16, 95), (f[0] - 22, 82), (f[0] - 12, 77)], .4, .6, 1.5, 2.6),
        stroke([(a[0] + 10, 36), (a[0] - 6, 60), (a[0] - 24, 52), (a[0] - 27, 26), (a[0] - 10, -4)], .4, .5, 2.8, 0),
        stroke([(a[0] - 6, 57), (a[0] + 10, 63), (a[0] + 19, 54), (a[0] + 12, 48)], .5, .8, 1.7, 3.6),
        stroke([(e[0] - 6, 20), (e[0] + 22, 58), (r[0] + 16, 74), (s[2] + 2, 66), (o[0] + 16, 42)], .3, .5, 1.9),
        stroke([(s[0] + 2, 40), (s[0] + 4, 66), (s[0] + 28, 80), (o[0] + 30, 70), (o[2] + 4, 40)], 1, .4, 3.1),
        stroke([(n[0] + 8, 42), (o[0] + 32, 66), (o[0] + 12, 90), (o[0] + 3, 116)], 1.8, .3, 1),
        stroke([(g[0] + 14, 40), (g[0] - 4, 70), (g[0] + 6, 98), (g[0] + 34, 104), (g[0] + 48, 90), (g[0] + 37, 82)], 1.6, .8, 3.6, 4.8),
        stroke([(g[2] - 4, 42), (g[2] + 6, 56), (g[2] + 28, 58)], 1, .3, .8),
        stroke([(g[0] + 6, -18), (g[0] - 30, -34), (o[0] - 10, -27), (s[0] - 8, -36), (s[0] - 20, -28)], 1, .6, 2.4, 3.2),
    ]
    rule = box(a[0] - 30, -10, end + 34, -4.2)
    rule = rule.difference(L[-1].buffer(1.6))
    dot = Point(end + 9, 5).buffer(6)
    body = rough(unary_union(L + [dot]), rng, .75, 2)
    body = wear(body, rng, 420)
    swirl = rough(unary_union(sw), rng, .22, 4)
    rule = wear(rough(rule, rng, 1.2, 2.4), rng, 260, (.2, 1.6))
    spl = [blob(rng, end + 16 + rng.normal(0, 13), -7 + rng.normal(0, 9), .3 + 2.4 * rng.random() ** 4) for _ in range(46)]
    spl += [blob(rng, a[0] - 22 + rng.normal(0, 10), -8 + rng.normal(0, 8), .3 + 2 * rng.random() ** 4) for _ in range(30)]
    save('1-flourish', unary_union([body, swirl, rule] + spl))

def typewriter():
    rng = np.random.default_rng(7)
    L = word('aftersong', font('lmmonolt10-bold.otf'), gap=17, jitter=1.6, rng=rng)
    x = L[-1].bounds[2]
    g = unary_union([l.buffer(1.5) for l in L])
    g = wear(rough(g, rng, 1.0, 1.7), rng, 620, (.25, 1.5))
    specks = [blob(rng, rng.uniform(0, x + 26), rng.uniform(-24, 74), .2 + .9 * rng.random() ** 4) for _ in range(90)]
    g = unary_union([g] + specks)
    # the copier dragged: horizontal strips slip sideways
    ys = [-40, 9, 14, 31, 33.5, 120]; dx = [0, 5.5, 0, -7, 0]
    dot = wear(rough(Point(x + 20, 5.5).buffer(7), rng, 1, 1.7), rng, 8, (.25, .9))
    save('2-typewriter', unary_union([dot] + [af.translate(g.intersection(box(-50, ys[i] + .35, x + 80, ys[i + 1] - .35)), dx[i]) for i in range(5)]))

def scrawl():
    rng = np.random.default_rng(23)
    G = {
     'a': [[(30, 35), (16, 41), (3, 22), (11, 1), (26, 12), (32, 40)], [(32, 42), (30, 12), (40, -2)]],
     'f': [[(34, 86), (22, 98), (13, 74), (12, 30), (6, -34)], [(-7, 41), (12, 46), (35, 52)]],
     't': [[(15, 82), (12, 34), (14, 4), (30, 1)], [(-9, 50), (14, 55), (44, 63)]],
     'e': [[(3, 19), (29, 26), (25, 42), (9, 38), (3, 15), (14, -1), (35, 8)]],
     'r': [[(5, 44), (8, 20), (6, -4)], [(8, 20), (17, 38), (32, 40)]],
     's': [[(31, 43), (12, 42), (9, 27), (27, 17), (23, -1), (-1, 1)]],
     'o': [[(20, 44), (3, 28), (7, 3), (27, 1), (35, 26), (21, 45), (10, 37)]],
     'n': [[(4, 44), (7, 20), (6, -3)], [(7, 19), (18, 42), (28, 33), (31, -4)]],
     'g': [[(30, 36), (15, 41), (3, 23), (11, 3), (26, 12), (32, 40)], [(33, 43), (31, 0), (24, -34), (-14, -40), (-70, -26), (-150, -30)]],
    }
    adv = dict(a=43, f=30, t=36, e=41, r=36, s=38, o=43, n=42, g=40)
    x, parts = 0, []
    for i, ch in enumerate('aftersong'):
        s, r, dy = rng.uniform(.92, 1.14), math.radians(rng.uniform(-11, 9)), rng.uniform(-6, 6)
        for st in G[ch]:
            for k in range(4):   # go over every line four times, like a biro
                j = .6 if k == 0 else 2.3
                p = [(x + s * (u * math.cos(r) - v * math.sin(r)) + rng.normal(0, j), dy + 1.3 * s * (u * math.sin(r) + v * math.cos(r)) + rng.normal(0, j)) for u, v in st]
                parts.append(stroke(p, 2.7 if k == 0 else 1.2, .4, 2.1 if k == 0 else 1.05))
        x += adv[ch] * s
    save('3-scrawl', rough(unary_union(parts), rng, .3, 1.6))

def echo():
    rng = np.random.default_rng(11)
    main = unary_union(word('aftersong', font('eufb10.pfb'), gap=3.2)).buffer(.9)
    out, mask = [main], main.buffer(1.5)
    x0, y0, x1, y1 = main.bounds
    for i, (dx, duty) in enumerate(((11, .62), (22, .42), (33, .24))):
        gh = af.translate(main, dx, 0)
        lines = unary_union([box(x0 - 5, y, x1 + 60, y + 2.3 * duty) for y in np.arange(y0 - 3, y1 + 3, 2.3)])
        out.append(gh.difference(mask).intersection(lines)); mask = mask.union(gh.buffer(.8))
    out[0] = wear(rough(main, rng, .35, 2), rng, 160, (.2, .9))
    save('4-echo', unary_union(out), tol=.05)

if __name__ == '__main__':
    for f in (flourish, typewriter, scrawl, echo): f()
