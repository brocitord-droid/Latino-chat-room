"""Decodificador mínimo de SVGA 2.x (protobuf + zlib) sin dependencias de .proto."""
import struct, zlib

def _varint(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1
        r |= (c & 0x7F) << s; s += 7
        if c < 0x80: return r, i

def fields(b):
    i = 0; out = []
    while i < len(b):
        key, i = _varint(b, i); f, w = key >> 3, key & 7
        if w == 0: v, i = _varint(b, i)
        elif w == 1: v = b[i:i+8]; i += 8
        elif w == 2:
            n, i = _varint(b, i); v = b[i:i+n]; i += n
        elif w == 5: v = struct.unpack('<f', b[i:i+4])[0]; i += 4
        else: raise ValueError(w)
        out.append((f, w, v))
    return out

def floats(b, names):
    d = {n: 0.0 for n in names}
    for f, w, v in fields(b):
        if w == 5 and 1 <= f <= len(names): d[names[f-1]] = v
    return d

def parse(path):
    raw = zlib.decompress(open(path, 'rb').read())
    movie = {'images': {}, 'sprites': [], 'params': {}}
    for f, w, v in fields(raw):
        if f == 1: movie['version'] = v.decode()
        elif f == 2:
            p = {}
            for ff, ww, vv in fields(v):
                p[{1: 'w', 2: 'h', 3: 'fps', 4: 'frames'}[ff]] = vv
            movie['params'] = p
        elif f == 3:
            k = val = None
            for ff, ww, vv in fields(v):
                if ff == 1: k = vv.decode()
                elif ff == 2: val = vv
            movie['images'][k] = val
        elif f == 4:
            sp = {'imageKey': '', 'frames': [], 'matteKey': ''}
            for ff, ww, vv in fields(v):
                if ff == 1: sp['imageKey'] = vv.decode()
                elif ff == 3: sp['matteKey'] = vv.decode()
                elif ff == 2:
                    fr = {'alpha': 0.0, 'layout': None, 'transform': None, 'clip': '', 'shapes': 0}
                    for f3, w3, v3 in fields(vv):
                        if f3 == 1: fr['alpha'] = v3
                        elif f3 == 2: fr['layout'] = floats(v3, ['x', 'y', 'w', 'h'])
                        elif f3 == 3: fr['transform'] = floats(v3, ['a', 'b', 'c', 'd', 'tx', 'ty'])
                        elif f3 == 4: fr['clip'] = v3.decode()
                        elif f3 == 5: fr['shapes'] += 1
                    sp['frames'].append(fr)
            movie['sprites'].append(sp)
    return movie
