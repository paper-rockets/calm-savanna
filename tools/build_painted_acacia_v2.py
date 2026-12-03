# Painted umbrella acacia v2 (2026-11-16), made to look like the big acacia in reference/savanna-painted/ref-6.png
# and Savanna Contemplation's art/layers/acacia.png: thick red-brown trunk that forks into a fan of limbs, ONE wide
# flat umbrella crown (about 2x wider than the tree is tall) built from overlapping flat leaf pads, frilly edge tufts,
# near-black green underside, olive sides, yellow-olive top with lighter dabs. Plain Python + numpy, no Blender.
#   python tools/build_painted_acacia_v2.py [out_dir=valley-clone/assets/savanna/painted] [prefix=acacia_v2]
# Writes <prefix>_1.glb, <prefix>_2.glb (two different trees) and low/<prefix>_1.glb, low/<prefix>_2.glb.
# GLB: Y up, ground at y=0, metres, one mesh, POSITION/NORMAL/COLOR_0 (linear) - the game's loader (savanna-trees.js).
import sys, os, math, json, struct
import numpy as np

OUT = sys.argv[1] if len(sys.argv) > 1 else 'valley-clone/assets/savanna/painted'
PREFIX = sys.argv[2] if len(sys.argv) > 2 else 'acacia_v2'

def lin(hexs):   # '#rrggbb' screen colour -> linear (glTF COLOR_0 is linear)
    c = np.array([int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

# colours picked from the two pictures
LEAF_UNDER = lin('#1c2618')   # near-black green under the crown
LEAF_DEEP = lin('#34481a')    # shade olive
LEAF_MID = lin('#5f7a22')     # olive
LEAF_TOP = lin('#8ca42c')     # yellow-olive, lit top
LEAF_DAB = lin('#b4c24a')     # light dabs on the top
BARK_LIT = lin('#8a4a2c')
BARK_MID = lin('#62301e')
BARK_DARK = lin('#2e1610')
LIGHT = np.array([-0.45, 0.8, 0.4]); LIGHT /= np.linalg.norm(LIGHT)

def icosphere(sub):
    t = (1 + 5 ** 0.5) / 2
    v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    v = [np.array(p, float) / np.linalg.norm(p) for p in v]
    f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
         [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
    for _ in range(sub):
        cache, nf = {}, []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                m = v[a] + v[b]; v.append(m / np.linalg.norm(m)); cache[k] = len(v) - 1
            return cache[k]
        for a, b, c in f:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            nf += [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
        f = nf
    return np.array(v), np.array(f, np.uint32)

class Mesh:
    def __init__(self): self.p, self.n, self.c, self.f, self.k = [], [], [], [], 0
    def add(self, p, n, c, f):
        self.p.append(p); self.n.append(n); self.c.append(c); self.f.append(f + self.k); self.k += len(p)
    def arrays(self):
        return np.vstack(self.p), np.vstack(self.n), np.vstack(self.c), np.vstack(self.f).ravel()

def tube(mesh, pts, rad, sides, rng):
    # one tapered branch through the points pts (N x 3) with radii rad (N)
    pts = np.asarray(pts, float); N = len(pts)
    tang = np.gradient(pts, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    ref = np.array([1.0, 0, 0]) if abs(tang[0][1]) > 0.9 or True else np.array([0, 1.0, 0])
    P, Nn, C = [], [], []
    u = np.cross(tang[0], [0, 0, 1.0]);
    if np.linalg.norm(u) < 1e-3: u = np.cross(tang[0], [1.0, 0, 0])
    u /= np.linalg.norm(u)
    for i in range(N):
        u = u - tang[i] * np.dot(u, tang[i]); u /= np.linalg.norm(u)   # carry the frame along the branch
        w = np.cross(tang[i], u)
        for s in range(sides):
            a = 2 * math.pi * s / sides
            d = math.cos(a) * u + math.sin(a) * w
            P.append(pts[i] + d * rad[i]); Nn.append(d)
            lit = 0.5 + 0.5 * np.dot(d, LIGHT)
            under = np.clip((pts[i][1] - 3.5) / 2.5, 0, 1)   # darker high up, in the crown's shade
            k = lit * (1 - 0.6 * under)
            col = BARK_DARK + (BARK_MID - BARK_DARK) * min(1, k * 2) if k < 0.5 else BARK_MID + (BARK_LIT - BARK_MID) * (k - 0.5) * 2
            C.append(col)
    F = []
    for i in range(N - 1):
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            F += [[a, a + sides, b], [b, a + sides, b + sides]]
    mesh.add(np.array(P), np.array(Nn), np.array(C), np.array(F, np.uint32))

def curve(p0, p1, bend, n):
    # gentle arc from p0 to p1, bulging by `bend` (vector)
    t = np.linspace(0, 1, n)[:, None]
    return p0 + (p1 - p0) * t + bend * (4 * t * (1 - t))

def build(seed, low):
    rng = np.random.default_rng(seed)
    m = Mesh()
    sides = 5 if low else 8
    seg = 3 if low else 6
    # trunk: leans a little, forks at ~2.4 m
    lean = np.array([rng.uniform(-0.35, 0.35), 0, rng.uniform(-0.35, 0.35)])
    base, fork = np.array([0, -0.3, 0.0]), np.array([0, 1.9, 0.0]) + lean
    tube(m, curve(base, fork, np.array([0.12, 0, -0.08]), seg), np.linspace(0.62, 0.4, seg), sides, rng)
    crown_y = 5.6 + rng.uniform(-0.2, 0.2)
    R = 8.0 + rng.uniform(-0.3, 0.4)       # crown radius (13 m wide)
    limbs = 3 + int(rng.uniform() < 0.5)
    a0 = rng.uniform(0, 2 * math.pi)
    tips = []
    for i in range(limbs):
        a = a0 + 2 * math.pi * i / limbs + rng.uniform(-0.35, 0.35)
        d = np.array([math.cos(a), 0, math.sin(a)])
        mid = fork + d * rng.uniform(1.5, 2.1) + np.array([0, rng.uniform(1.4, 1.9), 0])
        tube(m, curve(fork, mid, np.array([0, -0.25, 0]), seg), np.linspace(0.46, 0.22, seg), sides, rng)
        for j in range(2 if low else 4):
            b = a + rng.uniform(-0.7, 0.7)
            e = np.array([math.cos(b), 0, math.sin(b)])
            rr = rng.uniform(1.8, 5.0)
            tip = mid + e * rr + np.array([0, crown_y - 0.2 - mid[1] + 0.25 * (1 - rr / 5.0) + rng.uniform(-0.15, 0.15), 0])
            tube(m, curve(mid, tip, np.array([0, -0.3, 0]), max(3, seg - 2)), np.linspace(0.2, 0.06, max(3, seg - 2)), max(4, sides - 2), rng)
            tips.append(tip)
    # crown: one solid dome core (no sky gaps, reads as one mass like the target) with round leaf clumps on its top
    # and drooping frilly tufts round the rim. Paint is decided by where a point sits on the WHOLE crown.
    core_sub, big_sub, tuft_sub = (2, 1, 1) if low else (3, 1, 1)
    Vc, Fc = icosphere(core_sub); V2, F2 = icosphere(big_sub); V1, F1 = icosphere(tuft_sub)
    cc = np.array([0, crown_y + 0.45, 0.0])
    core_s = np.array([R * 0.8, 1.9, R * 0.8])
    pads = [(cc, core_s, Vc, Fc, 0.0)]
    nb = 20 if low else 44
    for i in range(nb):
        a = rng.uniform(0, 2 * math.pi); q = math.sqrt(rng.uniform(0.0, 0.9))   # spot on the core's top, as a share of its radius
        y = cc[1] + core_s[1] * math.sqrt(max(0, 1 - q * q)) * 0.82
        pads.append((np.array([q * core_s[0] * math.cos(a), y, q * core_s[0] * math.sin(a)]),
                     np.array([rng.uniform(1.1, 1.8), rng.uniform(0.55, 0.85), rng.uniform(1.1, 1.8)]), V2, F2, 0.6))
    nt = 22 if low else 46
    for i in range(nt):
        a = 2 * math.pi * i / nt + rng.uniform(-0.1, 0.1); r = R * rng.uniform(0.8, 0.98)
        pads.append((np.array([r * math.cos(a), cc[1] - 0.35 + rng.uniform(-0.3, 0.15), r * math.sin(a)]),
                     np.array([rng.uniform(0.7, 1.2), rng.uniform(0.3, 0.5), rng.uniform(0.7, 1.2)]), V1, F1, 0.6))
    pal = np.array([LEAF_UNDER, LEAF_DEEP, LEAF_MID, LEAF_TOP, LEAF_DAB])
    for k, (c, s, V, F, ownw) in enumerate(pads):
        v = V.copy()
        v[v[:, 1] < 0, 1] *= 0.4 if k else 0.3          # flat bottoms
        ph = np.arctan2(v[:, 2], v[:, 0]); th = np.arccos(np.clip(v[:, 1], -1, 1))
        amp = 0.6 if k == 0 else 1.0
        wob = amp * (0.12 * np.sin(5 * ph + k) * np.sin(2 * th) + 0.08 * np.cos(9 * ph + 2 * k) * np.sin(th) + 0.05 * np.sin(13 * ph - k))
        v = v * (1 + wob[:, None])
        p = v * s + c
        dome = (p - np.array([0, crown_y - 1.0, 0])) * np.array([1, 2.2, 1])
        dome /= np.linalg.norm(dome, axis=1, keepdims=True)
        own = V * np.array([1 / s[0], 1 / s[1], 1 / s[2]]); own /= np.linalg.norm(own, axis=1, keepdims=True)
        n = dome * (1 - ownw) + own * ownw
        down = V[:, 1] < -0.3
        n[down] = n[down] * 0.3 + np.array([0, -1.0, 0]) * 0.7
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        # paint (5 flat colours): under = faces looking down, then shade / olive / lit top by sun and height in crown
        hf = np.clip((p[:, 1] - (cc[1] - 0.3)) / 2.8, 0, 1)
        t = np.clip(0.5 + 0.5 * (n @ LIGHT), 0, 1) * 0.65 + hf * 0.35
        band = np.where(n[:, 1] < -0.35, 0, np.where(t < 0.42, 1, np.where(t < 0.62, 2, 3)))
        dab = (np.sin(p[:, 0] * 4.3 + p[:, 2] * 1.9) * np.sin(p[:, 2] * 3.7 - p[:, 0] * 1.6) > 0.3) & (n[:, 1] > 0.35)
        band = np.where(dab & (band >= 2), np.minimum(band + 1, 4), band)
        m.add(p, n, pal[band], F.copy())
    return m.arrays()

def export_glb(pos, nor, col, idx, path):
    pos, nor, col = (np.ascontiguousarray(a, np.float32) for a in (pos, nor, col)); idx = np.ascontiguousarray(idx, np.uint32)
    blobs = [pos.tobytes(), nor.tobytes(), col.tobytes(), idx.tobytes()]
    views, off, data = [], 0, b''
    for b in blobs:
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(b)})
        b += b'\0' * ((4 - len(b) % 4) % 4); data += b; off += len(b)
    acc = [{"bufferView": i, "componentType": 5126, "count": len(a), "type": "VEC3", "min": a.min(0).tolist(), "max": a.max(0).tolist()} for i, a in enumerate((pos, nor, col))]
    acc.append({"bufferView": 3, "componentType": 5125, "count": len(idx), "type": "SCALAR"})
    g = {"asset": {"version": "2.0", "generator": "build_painted_acacia_v2.py"}, "scene": 0, "scenes": [{"nodes": [0]}],
         "nodes": [{"mesh": 0, "name": "acacia"}], "meshes": [{"name": "acacia", "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2}, "indices": 3}]}],
         "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(data)}]}
    j = json.dumps(g).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(data)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(data), 0x004E4942)); f.write(data)

os.makedirs(OUT + '/low', exist_ok=True)
for i, seed in enumerate((7, 23), 1):
    for low in (False, True):
        p, n, c, f = build(seed, low)
        path = f"{OUT}/{'low/' if low else ''}{PREFIX}_{i}.glb"
        export_glb(p, n, c, f, path)
        print(path, len(f) // 3, 'tris', 'size', (p.max(0) - p.min(0)).round(1))
