"""Final aftersong logos: Flourish (main) and Scrawl (secondary), each with a small-size cut."""
import inspect, os
import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union
import draw as d

OUT = os.path.dirname(d.OUT); os.makedirs(OUT, exist_ok=True)
COLORS = {'black': '#0b0a0b', 'white': '#f1efea', 'red': '#8a0d12'}

def printable(g, hole, speck):
    """Close holes and drop specks too small to print."""
    out = []
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        if p.area < speck: continue
        out.append(Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area >= hole]))
    return unary_union(out)

def export(name, g, tol=.06, pad=0, px=3000):
    g = g.simplify(tol); g = g if isinstance(g, MultiPolygon) else MultiPolygon([g])
    x0, y0, x1, y1 = g.bounds; w, h = x1 - x0 + 2 * pad, y1 - y0 + 2 * pad
    f = lambda r: [(x - x0 + pad, y1 - y + pad) for x, y in r.coords[:-1]]
    path = ''.join('M' + 'L'.join(f'{x:.2f} {y:.2f}' for x, y in f(r)) + 'Z' for p in g.geoms for r in [p.exterior, *p.interiors])
    k = px / w; size = (px, round(h * k)); mask = Image.new('L', (size[0] * 2, size[1] * 2)); dr = ImageDraw.Draw(mask)
    for p in sorted(g.geoms, key=lambda p: -Polygon(p.exterior).area):
        dr.polygon([(x * k * 2, y * k * 2) for x, y in f(p.exterior)], fill=255)
        for r in p.interiors: dr.polygon([(x * k * 2, y * k * 2) for x, y in f(r)], fill=0)
    mask = mask.resize(size, Image.LANCZOS)
    for c, hexv in COLORS.items():
        open(os.path.join(OUT, f'{name}-{c}.svg'), 'w', newline='\n').write(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.1f} {h:.1f}" role="img" aria-label="aftersong"><path fill="{hexv}" fill-rule="evenodd" d="{path}"/></svg>\n')
        im = Image.new('RGBA', size, hexv); im.putalpha(mask); im.save(os.path.join(OUT, f'{name}-{c}.png'), optimize=True)
    print(name, round(w), round(h), len(path) // 1024, 'KB')

def grab(fn):
    got = []; keep = d.save; d.save = lambda n, g, **k: got.append(g); fn(); d.save = keep
    return got[0]

def flourish(small=False):
    rng = np.random.default_rng(316)
    L = d.word('aftersong', d.font('lmroman10-bold.otf'), gap=1.2 if small else -1.2)
    A, F, _, E, R, S, O, N, G = [l.bounds for l in L]
    f, g, a, end = F[0], G[0], A[0], G[2]
    k = 1.35 if small else 1
    sw = [  # each curl leaves a stem and winds into a ball
        d.stroke([(f + 14, 52), (f + 9, 84), (f + 21, 108), (f + 47, 118), (f + 70, 107), (f + 73, 90), (f + 61, 81), (f + 50, 87)], 2.6 * k, 1.5 * k, 3.6 * k, 4.6 * k),
        d.stroke([(g + 17, 40), (g + 2, 62), (g + 5, 87), (g + 26, 101), (g + 47, 93), (g + 51, 77), (g + 40, 68), (g + 30, 74)], 2 * k, 1.4 * k, 3.4 * k, 4.3 * k)]
    if not small: sw += [
        d.stroke([(f + 13, 58), (f + 3, 82), (f - 15, 93), (f - 30, 84), (f - 28, 71), (f - 18, 71)], .8, .8, 1.6, 2.6),
        d.stroke([(a - 12, -7), (a - 27, 22), (a - 22, 52), (a - 2, 65), (a + 14, 60), (a + 15, 50), (a + 6, 49)], .7, .9, 2.6, 2.9),
        d.stroke([(E[0] - 6, 20), (E[0] + 22, 58), (R[0] + 16, 74), (S[2] + 2, 66), (O[0] + 16, 42)], .65, .7, 1.9),
        d.stroke([(S[0] + 2, 40), (S[0] + 4, 66), (S[0] + 28, 80), (O[0] + 30, 70), (O[2] + 4, 40)], 1.1, .7, 3),
        d.stroke([(N[0] + 8, 42), (O[0] + 32, 66), (O[0] + 12, 90), (O[0] + 3, 116)], 1.8, .65, 1.1),
        d.stroke([(G[2] - 4, 40), (G[2] + 7, 53), (G[2] + 30, 57)], 1.1, .65, .9),
        d.stroke([(g + 6, -18), (g - 30, -34), (O[0] - 10, -27), (S[0] - 6, -38), (S[0] - 25, -36), (S[0] - 29, -25), (S[0] - 19, -22)], 1.1, .9, 2.4, 2.9)]
    solid_g = Polygon(max(getattr(L[-1], 'geoms', [L[-1]]), key=lambda p: p.area).exterior)
    if small:
        rule = box(a - 6, -13, end + 20, -5.5).difference(solid_g.buffer(2.6))
        body = unary_union([l.buffer(.9) for l in L] + [Point(end + 12, 5.5).buffer(7)])
        return printable(unary_union([d.rough(body, rng, .4, 3), d.rough(unary_union(sw), rng, .2, 4), d.rough(rule, rng, .8, 3)]), 3, 4)
    body = d.wear(d.rough(unary_union(L + [Point(end + 9, 5).buffer(6)]), rng, .7, 2), rng, 330, (.4, 1.35))
    rule = d.wear(d.rough(box(a - 30, -10.4, end + 34, -4.2).difference(solid_g.buffer(1.7)), rng, 1.2, 2.4), rng, 200, (.4, 1.6))
    spl = [d.blob(rng, end + 18 + rng.normal(0, 12), -7 + rng.normal(0, 8), .55 + 2.4 * rng.random() ** 4) for _ in range(40)]
    spl += [d.blob(rng, a - 24 + rng.normal(0, 9), -8 + rng.normal(0, 7), .55 + 2 * rng.random() ** 4) for _ in range(26)]
    return printable(unary_union([body, d.rough(unary_union(sw), rng, .2, 4), rule] + spl), .5, .6)

export('flourish', flourish())
export('flourish-small', flourish(small=True))

s = grab(d.scrawl); x0, _, _, y1 = s.bounds
s = s.difference(box(x0 + 244, y1 - 91, x0 + 266, y1 - 82))   # stray peak made the o look accented
export('scrawl', printable(s, .5, .6))
export('scrawl-small', printable(s.buffer(1.5).buffer(-.3), 4, 4))

# optional: python final.py sheet.png writes a proof sheet
# close-ups and tiny sizes for checking
def paste(sheet, n, w, xy, c='black'):
    a = Image.open(os.path.join(OUT, f'{n}-{c}.png')); a = a.resize((w, round(a.height * w / a.width)), Image.LANCZOS); sheet.paste(a, xy, a)
import sys
S = Image.new('RGB', (1800, 1330), '#d9d9d5')
paste(S, 'flourish', 1050, (20, 20)); paste(S, 'scrawl', 660, (1110, 20)); paste(S, 'flourish-small', 1050, (20, 420)); paste(S, 'scrawl-small', 660, (1110, 440))
for col, y, names in ((20, 860, ('flourish', 'flourish-small')), (900, 860, ('scrawl', 'scrawl-small'))):
    for n in names:
        x = col
        for w in (320, 160, 90, 60): paste(S, n, w, (x, y)); x += w + 30
        y += 220
if len(sys.argv) > 1: S.save(sys.argv[1])
