import io, re, sys
import cairocffi as cairo
from PIL import Image
import svga

def path(ctx, d):
    toks = re.findall(r'[MLCZmlcz]|-?[\d.]+(?:e-?\d+)?', d)
    i = 0; cmd = None
    def num():
        nonlocal i; v = float(toks[i]); i += 1; return v
    while i < len(toks):
        t = toks[i]
        if t.isalpha(): cmd = t; i += 1
        if cmd in 'Zz': ctx.close_path(); continue
        if cmd == 'M': ctx.move_to(num(), num()); cmd = 'L'
        elif cmd == 'L': ctx.line_to(num(), num())
        elif cmd == 'C': ctx.curve_to(num(), num(), num(), num(), num(), num())
        else: raise ValueError(cmd)

def render(src, size, start=0, count=None, step=1):
    m = svga.parse(src); p = m['params']; W, H = p['w'], p['h']
    surfaces = {k: cairo.ImageSurface.create_from_png(io.BytesIO(v)) for k, v in m['images'].items() if v[:4] == b'\x89PNG'}
    total = p['frames']; count = count or total
    frames = []
    for fi in range(start, min(total, start + count), step):
        surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
        ctx = cairo.Context(surf); ctx.scale(size / W, size / H)
        for sp in m['sprites']:
            img = surfaces.get(sp['imageKey']); fr = sp['frames'][fi]
            if img is None or fr['alpha'] <= 0 or not fr['layout']: continue
            L = fr['layout']; T = fr['transform'] or {'a': 1, 'b': 0, 'c': 0, 'd': 1, 'tx': 0, 'ty': 0}
            if L['w'] <= 0 or L['h'] <= 0: continue
            ctx.save()
            ctx.transform(cairo.Matrix(T['a'], T['b'], T['c'], T['d'], T['tx'], T['ty']))
            if fr['clip']:
                path(ctx, fr['clip']); ctx.clip()
            ctx.translate(L['x'], L['y']); ctx.scale(L['w'] / img.get_width(), L['h'] / img.get_height())
            ctx.set_source_surface(img, 0, 0); ctx.get_source().set_filter(cairo.FILTER_GOOD)
            ctx.paint_with_alpha(fr['alpha'])
            ctx.restore()
        surf.flush()
        im = Image.frombuffer('RGBA', (size, size), bytes(surf.get_data()), 'raw', 'BGRa', 0, 1)
        frames.append(im.copy())
    return frames, p

if __name__ == '__main__':
    fr, p = render(sys.argv[1], 450, int(sys.argv[2]), 1)
    bg = Image.new('RGBA', fr[0].size, (40, 20, 60, 255)); bg.alpha_composite(fr[0]); bg.save(sys.argv[3])
