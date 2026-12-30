"""Car builder for the ASTYEXPRESS sample site.

A car starts as a small cage of points (stations along the car, rows around it).
Blender smooths the cage, then windows, lamps, doors and wheel arches are cut out
of the smooth skin and closed with their own materials.

Axes: x = right, y = forward, z = up. Metres. Only the right half is modelled.
"""
import bpy, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# ------------------------------------------------------------------ materials
MATERIALS = {
    #  name      colour (linear)         rough metal coat glow alpha
    'paint':   ((.45, .46, .48),         .30, .55, 1, 0, 1),
    'glass':   ((.010, .013, .015),      .03, 0,   0, 0, .72),
    'dark':    ((.012, .012, .013),      .45, 0,   0, 0, 1),
    'trim':    ((.030, .031, .034),      .30, .3,  0, 0, 1),
    'chrome':  ((.62, .63, .65),         .12, 1,   0, 0, 1),
    'alloy':   ((.50, .51, .53),         .24, 1,   0, 0, 1),
    'rubber':  ((.016, .016, .017),      .75, 0,   0, 0, 1),
    'seat':    ((.085, .070, .058),      .60, 0,   0, 0, 1),
    'plate':   ((.80, .80, .78),         .45, 0,   0, 0, 1),
    'cover':   ((.85, .92, 1.0),         .02, 0,   0, 0, .14),
    'red':     ((.36, .004, .005),       .10, 0,   1, .25, 1),
    'light':   ((.90, .95, 1.0),         .30, 0,   0, 3, 1),
    'amber':   ((.90, .28, .02),         .20, 0,   0, .4, 1),
}


# ------------------------------------------------------------------ small maths
def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def sdf(P, poly, r=0.0):
    """Distance from 2D points to a closed outline. Negative inside. r rounds the corners."""
    Q = np.array(poly, float)
    if r:  # pull the outline in by r, then grow the distance back by r
        Q = inset(Q, r)
    d = np.full(len(P), 1e9)
    inside = np.zeros(len(P), bool)
    for a, b in zip(Q, np.roll(Q, -1, 0)):
        e, w = b - a, P - a
        t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(*(w - t[:, None] * e).T))
        hit = (a[1] > P[:, 1]) != (b[1] > P[:, 1])
        x = (b[0] - a[0]) * (P[:, 1] - a[1]) / (b[1] - a[1] if b[1] != a[1] else 1e-12) + a[0]
        inside ^= hit & (P[:, 0] < x)
    return np.where(inside, -d, d) - r


def whole(poly):
    """An outline that starts and ends on the middle of the car gets its left half, so the middle has no corner."""
    p = [tuple(map(float, q)) for q in poly]
    if sum(abs(q[0]) < 1e-9 for q in p) != 2:
        return p
    while abs(p[0][0]) > 1e-9 or abs(p[-1][0]) > 1e-9:
        p = p[1:] + p[:1]
    return p[1:-1] + [(-x, z) for x, z in p[1:-1][::-1]]


def inset(Q, r):
    """Move every side of an outline inwards by r."""
    Q = np.array(Q, float)
    area = np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])
    s = 1 if area > 0 else -1
    out = []
    for p, a, b in zip(np.roll(Q, 1, 0), Q, np.roll(Q, -1, 0)):
        u, v = unit(a - p), unit(b - a)
        n, m = s * np.array([-u[1], u[0]]), s * np.array([-v[1], v[0]])
        k = unit(n + m)
        out.append(a + k * r / max(k @ n, .35))
    return np.array(out)


def line_distance(P, pts):
    """Distance from 2D points to an open line."""
    d = np.full(len(P), 1e9)
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float)
        e, w = b - a, P - a
        t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(*(w - t[:, None] * e).T))
    return d


def bend(pts, r=.05, n=6):
    """Round the corners of an open line."""
    P = [np.array(p[:2], float) for p in pts]
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]
        q = pts[i][2] if len(pts[i]) > 2 else r
        q = min(q, .48 * np.linalg.norm(a - b), .48 * np.linalg.norm(c - b))
        s, e = b + unit(a - b) * q, b + unit(c - b) * q
        out += [s * (1 - t) ** 2 + 2 * t * (1 - t) * b + e * t * t for t in np.linspace(0, 1, n)]
    return out + [P[-1]]


# ------------------------------------------------------------------ triangle sheets
class Sheet:
    """Triangles with smooth normals."""

    def __init__(self, V, N, F):
        self.V, self.N, self.F = np.asarray(V, float), np.asarray(N, float), np.asarray(F, int).reshape(-1, 3)

    def moved(self, d):
        """The same sheet, d further out along its normals."""
        return Sheet(self.V + self.N * d, self.N, self.F)

    def split(self, f):
        """Cut along f = 0. Returns (f < 0, f > 0)."""
        f = np.where(np.abs(f) < 1e-6, 1e-6, f)
        V, N, new = list(self.V), list(self.N), {}

        def mid(a, b):
            k = (a, b) if a < b else (b, a)
            if k not in new:
                t = f[a] / (f[a] - f[b])
                new[k] = len(V)
                V.append(self.V[a] * (1 - t) + self.V[b] * t)
                N.append(unit(self.N[a] * (1 - t) + self.N[b] * t))
            return new[k]

        neg = f < 0
        s = neg[self.F].sum(1)
        A, B = [self.F[s == 3]], [self.F[s == 0]]
        for tri, c in zip(self.F[(s == 1) | (s == 2)], s[(s == 1) | (s == 2)]):
            lone = neg[tri] if c == 1 else ~neg[tri]
            k = int(np.argmax(lone))
            a, b, d = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
            p, q = mid(a, b), mid(a, d)
            one, two = [[a, p, q]], [[p, b, d], [p, d, q]]
            (A if c == 1 else B).append(np.array(one))
            (B if c == 1 else A).append(np.array(two))
        V, N = np.array(V), np.array(N)
        return tuple(Sheet(V, N, np.concatenate(x)).tidy() for x in (A, B))

    def tidy(self):
        if not len(self.F):
            return Sheet(np.zeros((0, 3)), np.zeros((0, 3)), [])
        use, inv = np.unique(self.F, return_inverse=True)
        return Sheet(self.V[use], self.N[use], inv.reshape(-1, 3))

    def rim(self):
        """Open edges as pairs of point numbers, in the direction of the triangles. Skips the middle of the car."""
        E = np.concatenate([self.F[:, [0, 1]], self.F[:, [1, 2]], self.F[:, [2, 0]]])
        k = np.sort(E, 1)
        _, i, n = np.unique(k, axis=0, return_index=True, return_counts=True)
        E = E[i[n == 1]]
        return E[~((np.abs(self.V[E[:, 0], 0]) < 1e-4) & (np.abs(self.V[E[:, 1], 0]) < 1e-4))]

    def wall(self, depth, along=None):
        """A wall that goes inwards from the open edges."""
        E = self.rim()
        if not len(E):
            return self.tidy()
        a, b = self.V[E[:, 0]], self.V[E[:, 1]]
        da = -self.N[E[:, 0]] if along is None else np.tile(np.array(along, float), (len(E), 1))
        db = -self.N[E[:, 1]] if along is None else da
        V = np.concatenate([a, b, b + db * depth, a + da * depth])
        n = unit(np.cross(b - a, da))
        k = len(E)
        i = np.arange(k)
        F = np.concatenate([np.stack([i, i + 2 * k, i + k], 1), np.stack([i, i + 3 * k, i + 2 * k], 1)])
        return Sheet(V, np.tile(-n, (4, 1)), F)


# ------------------------------------------------------------------ the car
class Car:
    def __init__(self, stations, rows, crease=(), level=4, fit=6):
        """stations: y of every ring, tail first.
        rows: 11 rows of (x, z) per station: 4 across the top (centre, inner, roof edge, window foot),
        3 down the side (shoulder, waist, sill), 4 across the bottom (corner ... centre).
        crease: (kind, number, sharpness): 'row' runs along the car, 'ring' across it."""
        self.parts = {}
        self.skin = self._smooth(np.array(stations, float), np.array(rows, float), crease, level, fit)
        self._bvh = BVHTree.FromPolygons([Vector(v) for v in self.skin.V], [tuple(map(int, f)) for f in self.skin.F])

    # ---- cage to smooth skin
    @staticmethod
    def _smooth(Y, R, crease, level, fit):
        m, n = R.shape[:2]
        dy = R[:, :, 2] if R.shape[2] > 2 else np.zeros((m, n))
        P = np.stack([R[:, :, 0], Y[:, None] + dy, R[:, :, 1]], -1)
        idx = np.arange(m * n).reshape(m, n)
        V = [tuple(p) for p in P.reshape(-1, 3)]
        faces = [(idx[i, j], idx[i + 1, j], idx[i + 1, j + 1], idx[i, j + 1]) for i in range(m - 1) for j in range(n - 1)]
        # nose and tail: a net of 4 columns by 5 rows inside the last ring
        for end, ring in ((0, idx[0]), (1, idx[-1])):
            top, side, low = ring[:4], ring[3:8], ring[7:][::-1]
            net = np.zeros((5, 4), int)
            net[0], net[4], net[:, 3] = top, low, side
            q = P.reshape(-1, 3)
            for r in range(1, 4):
                for c in range(3):
                    t = r / 4
                    z = q[side[r], 2]
                    x = q[top[c], 0] * (1 - t) + q[low[c], 0] * t
                    y = q[top[c], 1] + (q[side[r], 1] - q[side[0], 1]) + (q[low[c], 1] - q[side[4], 1] - q[top[c], 1] + q[side[0], 1]) * t
                    net[r, c] = len(V)
                    V.append((0 if c == 0 else x, y, z))
            for r in range(4):
                for c in range(3):
                    f = (net[r, c], net[r, c + 1], net[r + 1, c + 1], net[r + 1, c])
                    faces.append(f[::-1] if end else f)
        V = np.array(V, float)
        k = len(V)
        mirror = {i: i for i in range(k) if abs(V[i, 0]) < 1e-6}
        W = list(map(tuple, V))
        for i in range(k):
            if i not in mirror:
                mirror[i] = len(W)
                W.append((-V[i, 0], V[i, 1], V[i, 2]))
        faces = [tuple(map(int, f)) for f in faces]
        faces += [tuple(mirror[i] for i in f[::-1]) for f in faces]
        target = np.array(W, float)
        me = bpy.data.meshes.new('cage')
        me.from_pydata([tuple(v) for v in target], [], faces)
        me.update()
        sharp = {}
        for kind, no, s in crease:
            line = idx[:, no] if kind == 'row' else idx[no]
            for a, b in zip(line, line[1:]):
                for u, v in ((a, b), (mirror[a], mirror[b])):
                    sharp[frozenset((int(u), int(v)))] = s
        at = me.attributes.new('crease_edge', 'FLOAT', 'EDGE')
        for e in me.edges:
            at.data[e.index].value = sharp.get(frozenset(e.vertices), 0)
        ob = bpy.data.objects.new('cage', me)
        bpy.context.collection.objects.link(ob)
        mod = ob.modifiers.new('s', 'SUBSURF')
        mod.subdivision_type = 'CATMULL_CLARK'

        def run(lv):
            mod.levels = mod.render_levels = lv
            bpy.context.view_layer.update()
            return bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))

        # nudge the cage until the smooth skin passes through the points we asked for
        cage = target.copy()
        for _ in range(fit):
            got = run(3)
            co = np.array([v.co for v in got.vertices[:len(target)]])
            bpy.data.meshes.remove(got)
            cage += (target - co) * .8
            for v, c in zip(me.vertices, cage):
                v.co = c
            me.update()
        got = run(level)
        got.calc_loop_triangles()
        co = np.array([v.co for v in got.vertices])
        no = np.array([v.normal for v in got.vertices])
        F = np.array([t.vertices for t in got.loop_triangles])
        if no[np.argmax(co[:, 0]), 0] < 0:  # the cage was drawn inside out
            no, F = -no, F[:, ::-1]
        bpy.data.objects.remove(ob)
        s = Sheet(co, no, F)
        half = Sheet(co, no, F[(co[F][:, :, 0] > -1e-5).all(1)]).tidy()
        mid = np.abs(half.V[:, 0]) < 1e-5
        half.V[mid, 0] = 0
        half.N[mid, 0] = 0
        half.N = unit(half.N)
        return half

    # ---- finding the skin
    def hit(self, view, u, v):
        """Point and normal of the skin, seen from 'side' (y, z), 'front'/'back' (x, z) or 'top' (x, y)."""
        o, d = {'side': ((3, u, v), (-1, 0, 0)), 'front': ((u, 6, v), (0, -1, 0)), 'back': ((u, -6, v), (0, 1, 0)), 'top': ((u, v, 5), (0, 0, -1))}[view]
        p, n, _, _ = self._bvh.ray_cast(Vector(o), Vector(d))
        if p is None:
            raise ValueError(f'no skin at {view} {u:.2f} {v:.2f}')
        return np.array(p), np.array(n)

    def along(self, view, pts, d=0, n=24):
        """A line laid on the skin through points of a view."""
        P = np.array(pts, float)
        t = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        q = np.linspace(0, t[-1], n)
        got = [self.hit(view, a, b) for a, b in zip(np.interp(q, t, P[:, 0]), np.interp(q, t, P[:, 1]))]
        S, N = np.array([g[0] for g in got]), np.array([g[1] for g in got])
        return S + N * d, N

    # ---- collecting parts
    def add(self, mat, *sheets, mirror=True):
        for s in sheets:
            if len(s.F):
                self.parts.setdefault(mat, []).append((s, mirror))

    def view(self, s, view):
        """2D points of a sheet in a view, and which of its points face that view."""
        V, N = s.V, s.N
        if view == 'side':
            return V[:, [1, 2]], N[:, 0] > .12
        if view == 'top':
            return V[:, [0, 1]], N[:, 2] > .12
        return V[:, [0, 2]], (N[:, 1] if view == 'front' else -N[:, 1]) > .10

    def field(self, view, poly, r=.02, only=None):
        """Distance to an outline for every point of the skin. only(V) limits where it counts."""
        P, ok = self.view(self.skin, view)
        if only is not None:
            ok = ok & only(self.skin.V)
        return np.where(ok, sdf(P, poly, r), .5)

    def cut(self, view, poly, r=.02, only=None):
        """Take a piece out of the skin."""
        poly = whole(poly) if view != 'side' else poly
        piece, self.skin = self.skin.split(self.field(view, poly, r, only))
        return piece

    def split_piece(self, piece, view, poly, r):
        P, _ = self.view(piece, view)
        return piece.split(sdf(P, poly, r))

    # ---- openings
    def window(self, view, poly, r=.05, trim=None, seal=.014, only=None, posts=(), mat='glass'):
        """Glass with a black seal, and a chrome line outside it if trim is given."""
        poly = whole(poly) if view != 'side' else poly
        if trim:
            edge = self.cut(view, inset(poly, -trim), r + trim, only)
            hole, ring = self.split_piece(edge, view, poly, r)
            self.add('chrome', ring.moved(.0025), ring.moved(.0025).wall(.006))
        else:
            hole = self.cut(view, poly, r, only)
        glass, ring = self.split_piece(hole, view, inset(poly, seal), max(r - seal, .005))
        self.add('dark', ring.moved(-.002), ring.moved(-.002).wall(.012))
        for a, b, w in posts:  # upright bars between the panes
            P, _ = self.view(glass, view)
            bar, glass = glass.split(line_distance(P, [a, b]) - w)
            self.add('trim', bar.moved(-.0015))
        self.add(mat, glass.moved(-.004))

    def seam(self, view, pts, w=.0026, depth=.010, r=.05, only=None):
        """A shut line round a door, bonnet or boot: a narrow dark gap with a turned edge."""
        pts = bend(pts, r)
        P, ok = self.view(self.skin, view)
        if only is not None:
            ok = ok & only(self.skin.V)
        # look only close to the line, and not past its ends
        a, b, c, d = (np.array(p, float) for p in (pts[0], pts[1], pts[-2], pts[-1]))
        past = np.maximum((P - a) @ unit(a - b), (P - d) @ unit(d - c))
        close = np.where(ok, np.maximum(line_distance(P, pts) - .05, past), .5)
        near, self.skin = self.skin.split(close)
        left, rest = near.split(self._signed(near, view, pts) + w)
        gap, right = rest.split(self._signed(rest, view, pts) - w)
        self.skin = join([self.skin, left, right])
        self.add('dark', gap.moved(-depth))
        wall = gap.wall(depth)
        self.add('paint', Sheet(wall.V, wall.N, wall.F).facing())

    def _signed(self, s, view, pts):
        """Distance to a line, negative on one side of it."""
        P, _ = self.view(s, view)
        best, sign = np.full(len(P), 1e9), np.ones(len(P))
        for a, b in zip(pts, pts[1:]):
            e, q = b - a, P - a
            t = np.clip((q @ e) / max(e @ e, 1e-12), 0, 1)
            d = np.hypot(*(q - t[:, None] * e).T)
            k = d < best - 1e-9
            best = np.where(k, d, best)
            sign = np.where(k, np.sign(e[0] * q[:, 1] - e[1] * q[:, 0]), sign)
        return best * np.where(sign == 0, 1, sign)

    def pocket(self, end, poly, r=.02, depth=.07, cover=None, lip=0, lipmat='chrome', wall='dark', floor='dark'):
        """A box sunk into the front or back. cover closes it flush with the skin."""
        poly = whole(poly)
        piece = self.cut(end, poly, r)
        if lip:
            piece, ring = self.split_piece(piece, end, inset(poly, lip), max(r - lip, .004))
            self.add(lipmat, ring.moved(.003), ring.moved(.003).wall(.014))
        d = (0, -1, 0) if end == 'front' else (0, 1, 0)
        w = piece.wall(depth, along=d)
        w.N = -w.N
        w.F = w.F[:, ::-1]
        self.add(wall, w)
        back = Sheet(piece.V + np.array(d) * depth, piece.N, piece.F)
        self.add(floor, back)
        if cover:
            self.add(cover, piece.moved(-.0015))
        return piece

    def strip(self, view, pts, h, mat, d=0, thick=.010, n=24, taper=False):
        """A bar that follows the skin: chrome lines, light lines, grille bars. h: height."""
        S, N = self.along(view, pts, d, n)
        T = unit(np.gradient(S, axis=0))
        W = unit(np.cross(N, T))
        k = np.ones(n) if not taper else np.clip(np.sin(np.linspace(0, math.pi, n)) ** .4, .15, 1)
        prof = [(-thick, -.5), (-.0012, -.5), (0, -.38), (0, .38), (-.0012, .5), (-thick, .5)]
        rings = np.stack([S + N * u + W * (w * h * k)[:, None] for u, w in prof], 1)
        self.add(mat, tube_sheet(rings, closed=False, hard=True))

    def arch(self, y, z, r, lip=.018):
        """Wheel opening with a rolled edge and a dark house behind it."""
        P, ok = self.view(self.skin, 'side')
        f = np.hypot(P[:, 0] - y, P[:, 1] - z) - r
        f = np.where((self.skin.V[:, 0] > .30), f, .5)
        gone, self.skin = self.skin.split(f)
        E = gone.rim()
        # rolled edge
        a = np.linspace(-.25, math.pi + .25, 60)
        pts, nrm = [], []
        for t in a:
            yy, zz = y + math.cos(t) * (r + .0005), z + math.sin(t) * (r + .0005)
            p, n, _, _ = self._bvh.ray_cast(Vector((3, yy, zz)), Vector((-1, 0, 0)))
            if p is None or p[0] < .5:
                continue
            pts.append(np.array(p))
            nrm.append((0, -math.cos(t), -math.sin(t)))
        S, D = np.array(pts), np.array(nrm)
        X = np.array([1, 0, 0])
        rings = np.stack([S, S + X * .001 + D * .004, S - X * .004 + D * .007, S - X * lip + D * .007, S - X * .05 - D * .004], 1)
        self.add('paint', tube_sheet(rings, closed=False, caps=False, face=D[:, None] + X * .3))
        # the house: a half drum
        t = np.linspace(-.35, math.pi + .35, 40)
        o = float(S[:, 0].max()) - .03
        ring = lambda x, k: np.stack([np.full(40, x), y + np.cos(t) * r * k, z + np.sin(t) * r * k], -1)
        inner = float(o - .36)
        rings = np.stack([ring(o, 1.012), ring(o - .1, 1.012), ring(inner, 1.0), np.stack([np.full(40, inner), np.full(40, y), np.full(40, z)], -1)], 1)
        s = tube_sheet(rings, closed=False, caps=False)
        c = np.array([o - .2, y, z])
        s.N = np.where(((c - s.V) * s.N).sum(1, keepdims=True) < 0, -s.N, s.N)
        self.add('dark', s.facing())

    def lower(self, line, mat='trim'):
        """Black plastic below a line of (y, z) points."""
        V = self.skin.V
        ys, zs = zip(*sorted(line))
        low, self.skin = self.skin.split(V[:, 2] - np.interp(V[:, 1], ys, zs))
        self.add(mat, low)

    # ---- finish
    def build(self, name, paint=None):
        """Turn everything into Blender objects, one per material, both halves."""
        self.add('paint', self.skin)
        root = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(root)
        for mat, items in self.parts.items():
            V, N, F, k = [], [], [], 0
            for s, mirror in items:
                for sign in ((1, -1) if mirror else (1,)):
                    m = np.array([sign, 1, 1])
                    V.append(s.V * m)
                    N.append(s.N * m)
                    F.append((s.F if sign > 0 else s.F[:, ::-1]) + k)
                    k += len(s.V)
            ob = to_object(f'{name}_{mat}', np.concatenate(V), np.concatenate(N), np.concatenate(F), mat)
            ob.parent = root
        return root


def _facing(self):
    """Turn every triangle so that it looks the way its normals do."""
    a, b, c = (self.V[self.F[:, i]] for i in range(3))
    g = np.cross(b - a, c - a)
    flip = (g * self.N[self.F].mean(1)).sum(1) < 0
    F = self.F.copy()
    F[flip] = F[flip][:, ::-1]
    return Sheet(self.V, self.N, F)


Sheet.facing = _facing


# ------------------------------------------------------------------ simple solids
def tube_sheet(R, closed=True, hard=False, caps=True, face=None):
    """A sheet through rings of points R[i, j]. hard gives every side its own flat normals."""
    m, n = R.shape[:2]
    cols = [(j, (j + 1) % n) for j in range(n if closed else n - 1)]
    V, N, F = [], [], []
    mid = R.mean(1, keepdims=True)
    if hard:
        k = 0
        for a, b in cols:
            q = np.stack([R[:, a], R[:, b]], 1)
            t = np.gradient(q, axis=0) if m > 1 else q * 0
            nn = unit(np.cross(q[:, 1] - q[:, 0], t[:, 0]))
            s = np.sign(((q.mean(1) - mid[:, 0]) * nn).sum(1, keepdims=True))
            nn = nn * np.where(s == 0, 1, s)
            V.append(q.reshape(-1, 3))
            N.append(np.repeat(nn, 2, 0))
            for i in range(m - 1):
                p = k + 2 * i
                F += [[p, p + 1, p + 3], [p, p + 3, p + 2]]
            k += 2 * m
        V, N = np.concatenate(V), np.concatenate(N)
    else:
        du = np.gradient(R, axis=0)
        dv = (np.roll(R, -1, 1) - np.roll(R, 1, 1)) if closed else np.gradient(R, axis=1)
        nn = unit(np.cross(du, dv))
        out = (R - mid) if face is None else np.broadcast_to(face, R.shape)
        s = np.sign((nn * out).sum(-1, keepdims=True))
        if face is None:
            s = np.where(s.sum() >= 0, 1, -1)
        nn = nn * np.where(s == 0, 1, s)
        V, N = R.reshape(-1, 3), nn.reshape(-1, 3)
        for i in range(m - 1):
            for a, b in cols:
                p, q, r_, t = i * n + a, i * n + b, (i + 1) * n + b, (i + 1) * n + a
                F += [[p, q, r_], [p, r_, t]]
    s = Sheet(V, N, F).facing()
    if caps:
        s = join([s] + [cap(R[i], R[i].mean(0) - R[j].mean(0)) for i, j in ((0, 1), (-1, -2))])
    return s


def cap(ring, n):
    n = unit(n)
    c = ring.mean(0)
    k = len(ring)
    V = np.concatenate([ring, c[None]])
    F = [[i, (i + 1) % k, k] for i in range(k)]
    return Sheet(V, np.tile(n, (k + 1, 1)), F).facing()


def join(sheets):
    V, N, F, k = [], [], [], 0
    for s in sheets:
        V.append(s.V)
        N.append(s.N)
        F.append(s.F + k)
        k += len(s.V)
    return Sheet(np.concatenate(V), np.concatenate(N), np.concatenate(F))


def soft_box(c, s, round_=.45, tilt=0, m=11, n=28):
    """A cushion: middle c, size s, tilt leans it back."""
    v = np.linspace(-1, 1, m)
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    v = np.sin(v * math.pi / 2)
    p = lambda a: np.sign(a) * np.abs(a) ** round_
    k = np.maximum((1 - np.abs(v) ** 5) ** (1 / 5), .03)
    X = p(np.cos(t))[None] * k[:, None] * s[0] / 2
    Y = p(np.sin(t))[None] * k[:, None] * s[1] / 2
    Z = np.repeat(v[:, None], n, 1) * s[2] / 2
    ct, st = math.cos(tilt), math.sin(tilt)
    return tube_sheet(np.stack([X + c[0], Y * ct - Z * st + c[1], Y * st + Z * ct + c[2]], -1))


def plate(c, w, h, d, r=.01, axis='y'):
    """A flat box with round corners, standing up (axis y) or on its side (axis x)."""
    q = []
    for sx, sz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for a in np.linspace(0, math.pi / 2, 4):
            q.append((sx * (w / 2 - r) + math.cos(a + a0 * math.pi / 2) * r, sz * (h / 2 - r) + math.sin(a + a0 * math.pi / 2) * r))
    q = np.array(q)
    ring = lambda e: (np.stack([q[:, 0], 0 * q[:, 0] + e, q[:, 1]], -1) if axis == 'y' else np.stack([0 * q[:, 0] + e, q[:, 0], q[:, 1]], -1)) + np.array(c)
    return tube_sheet(np.stack([ring(-d / 2), ring(d / 2)]), hard=False)


def lathe(c, axis, prof, n=40, sharp=True):
    """A turned part. prof: (radius, height along the axis)."""
    axis = unit(axis)
    u = unit(np.cross(axis, (0, 0, 1) if abs(axis[2]) < .9 else (0, 1, 0)))
    v = np.cross(axis, u)
    t = np.linspace(0, 2 * math.pi, n + 1)
    ring = lambda r, h: np.array(c) + axis * h + (np.cos(t)[:, None] * u + np.sin(t)[:, None] * v) * r
    out = []
    for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
        a, b = ring(r0, h0), ring(r1, h1)
        flat = np.array([-(h1 - h0), r1 - r0])  # normal of the slope in (radius, height)
        rad = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
        nn = unit(rad * -flat[0] * -1 * -1 + axis * flat[1] * -1 * -1) if False else unit(rad * (h1 - h0) - axis * (r1 - r0))
        V = np.concatenate([a, b])
        k = n + 1
        F = [[i, i + 1, i + k + 1] for i in range(n)] + [[i, i + k + 1, i + k] for i in range(n)]
        out.append(Sheet(V, np.concatenate([nn, nn]), F).facing())
    return join(out)


def rod(P, r, n=8):
    P = np.array(P, float)
    T = unit(np.gradient(P, axis=0))
    up = np.array([0, 0, 1.0]) if abs(T[0][2]) < .8 else np.array([1.0, 0, 0])
    A = unit(np.cross(T, up))
    B = np.cross(T, A)
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return tube_sheet(P[:, None] + r * (np.cos(t)[None, :, None] * A[:, None] + np.sin(t)[None, :, None] * B[:, None]))


def ring_solid(c, axis, R, r, n=36, k=8):
    axis = unit(axis)
    u = unit(np.cross(axis, (1, 0, 0)))
    v = np.cross(axis, u)
    t = np.linspace(0, 2 * math.pi, n + 1)
    a = np.linspace(0, 2 * math.pi, k, endpoint=False)
    rad = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
    return tube_sheet(np.array(c) + rad[:, None] * (R + np.cos(a)[None, :, None] * r) + axis * (np.sin(a)[None, :, None] * r), caps=False)


# ------------------------------------------------------------------ Blender side
def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    c, rough, metal, coat, glow, alpha = MATERIALS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for k, v in {'Base Color': (*c, 1), 'Roughness': rough, 'Metallic': metal, 'Coat Weight': coat, 'Coat Roughness': .03,
                 'Emission Color': (*c, 1), 'Emission Strength': glow, 'Alpha': alpha}.items():
        b.inputs[k].default_value = v
    return m


def to_object(name, V, N, F, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], [tuple(map(int, f)) for f in F])
    me.update()
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices([tuple(n) for n in unit(N)])
    me.materials.append(material(mat))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


# ------------------------------------------------------------------ wheels
def wheel(car, x, y, R=.34, width=.215, rim=.232, spokes=5, style='pair', face='alloy'):
    """Tyre, rim, spokes and brake at (x, y). x is the outer face."""
    X = np.array([1.0, 0, 0])
    c = np.array([x - width / 2, y, R])
    h = width / 2
    tyre = [(rim, -h * .82), (rim + .012, -h * .96), (R - .045, -h), (R - .016, -h * .92), (R - .004, -h * .76), (R, -h * .5), (R, -h * .30), (R - .007, -h * .29),
            (R - .007, -h * .22), (R, -h * .21), (R, h * .21), (R - .007, h * .22), (R - .007, h * .29), (R, h * .30), (R, h * .5), (R - .004, h * .76),
            (R - .016, h * .92), (R - .045, h), (rim + .012, h * .96), (rim, h * .82)]
    car.add('rubber', lathe(c, X, tyre, 56))
    car.add(face, lathe(c, X, [(rim + .003, h * .80), (rim + .002, h * .90), (rim - .006, h * .90), (rim - .013, h * .80), (rim - .016, h * .4)], 56))
    car.add('trim', lathe(c, X, [(rim - .016, h * .4), (rim - .022, -h * .7), (rim, -h * .82)], 48))
    car.add('dark', lathe(c, X, [(rim - .02, -h * .3), (.0, -h * .3)], 32))
    car.add('alloy', lathe(c, X, [(.155, -h * .1), (.155, h * .02), (.075, h * .02)], 40))  # brake disc
    a = np.radians(np.linspace(20, 75, 8))
    q = [np.stack([np.full(8, c[0] + d), y + np.cos(a) * r, R + np.sin(a) * r], -1) for r, d in ((.115, h * .16), (.118, h * .24), (.160, h * .24), (.166, h * .14), (.166, -h * .15), (.115, -h * .15))]
    car.add('trim', tube_sheet(np.stack(q, 1), hard=True))
    z = lambda r: h * .74 - .024 * (1 - min(1, r / rim)) ** 1.4  # the spokes lie in a shallow dish
    n = 9
    for k in range(spokes):
        t0 = 2 * math.pi * k / spokes + math.pi / 2
        for s in ((-1, 1) if style in ('pair', 'fork') else (0,)):
            rings = []
            for f in np.linspace(0, 1, n):
                r = .035 + (rim - .010 - .035) * f
                off = {'pair': .012 + .016 * f, 'fork': .010 + .062 * f ** 1.5, 'wide': 0}[style] * s
                w = {'pair': .010 + .004 * f, 'fork': .014 + .003 * f, 'wide': .030 + .022 * f ** 2}[style]
                e, g = np.array([0, math.cos(t0), math.sin(t0)]), np.array([0, -math.sin(t0), math.cos(t0)])
                r2 = math.sqrt(max(r * r - off * off, 1e-6))
                o = c + e * r2 + g * off + X * z(r)
                rings.append([o + g * a * w + X * b for a, b in ((-.85, -.040), (-1, -.007), (-.72, 0), (.72, 0), (1, -.007), (.85, -.040))])
            car.add(face, tube_sheet(np.array(rings), hard=True))
    zc = z(0)
    car.add(face, lathe(c + X * zc, X, [(.062, -.03), (.062, -.004), (.056, .002), (.034, .003)], 36))
    car.add('trim', lathe(c + X * zc, X, [(.034, .001), (.034, .006), (.028, .009), (0, .009)], 30))
    for k in range(5):
        t = 2 * math.pi * (k + .5) / 5
        car.add('chrome', lathe(c + X * (zc + .001) + np.array([0, math.cos(t), math.sin(t)]) * .047, X, [(.0065, 0), (.0065, .005), (.0045, .008), (0, .008)], 6))


# ------------------------------------------------------------------ everyday parts
def mirror_pod(car, y, z, w=.20, h=.135):
    """Door mirror: painted shell, glass on the back, dark foot."""
    p, _ = car.hit('side', y, z)
    o = p + np.array([.125, -.01, .065])
    rows = []
    a = np.linspace(0, 2 * math.pi, 24, endpoint=False)
    cc, ss = np.cos(a), np.sin(a)
    q = lambda v: np.sign(v) * np.abs(v) ** .65
    for t, k in ((-1, .50), (-.88, .80), (-.55, .97), (0, 1), (.5, .97), (.82, .84), (1, .55)):
        rows.append(np.stack([0 * a + o[0] + t * w / 2, o[1] + np.where(cc > 0, q(cc) * .085 * k, q(cc) * .022), o[2] + q(ss) * h / 2 * k], -1))
    car.add('paint', tube_sheet(np.array(rows)))
    car.add('chrome', plate(o + np.array([0, -.023, 0]), w * .84, h * .78, .004, .025))
    car.add('dark', rod([p + np.array([-.02, 0, -.005]), p + np.array([.03, 0, .012]), o + np.array([-w * .28, .01, -.035])], .020))
    car.add('amber', plate(o + np.array([.035, .078, .012]), .07, .009, .012, .003))


def door_pull(car, y, z, w=.19, mat='paint'):
    """A handle over a dark cup."""
    cup = car.cut('side', [(y - w * .28, z - .026), (y + w * .28, z - .026), (y + w * .28, z + .020), (y - w * .28, z + .020)], .018)
    car.add('dark', cup.moved(-.012))
    S, N = car.along('side', [(y - w / 2, z), (y + w / 2, z)], 0, 13)
    k = np.sin(np.linspace(0, math.pi, 13)) ** .5
    up = np.array([0, 0, 1.0])
    prof = [(-.004, -.010), (.007, -.011), (.012, -.006), (.012, .006), (.007, .011), (-.004, .010)]
    R = np.stack([S + N * (.004 + .014 * k)[:, None] + N * a + up * b for a, b in prof], 1)
    car.add(mat, tube_sheet(R))


def number_plate(car, z, end='front', w=.46, h=.115):
    p, _ = car.hit(end, 0, z)
    s = 1 if end == 'front' else -1
    car.add('dark', plate(p + np.array([0, s * .010, 0]), w + .024, h + .024, .018, .012), mirror=False)
    car.add('plate', plate(p + np.array([0, s * .020, 0]), w, h, .005, .008), mirror=False)


def lamp_eye(car, x, z, r=.028, sink=.035, end='front', mat='light'):
    """A round projector lamp behind the cover."""
    p, _ = car._start(end, x, z)
    s = 1 if end == 'front' else -1
    o, d = p - np.array([0, s * sink, 0]), np.array([0, s, 0.0])
    car.add('chrome', lathe(o, d, [(r * 1.30, -.02), (r * 1.30, .006), (r * 1.15, .009), (r, .002)], 32))
    car.add(mat, lathe(o, d, [(r, .000), (r * .85, .008), (r * .5, .014), (0, .016)], 28))


def seat(car, x, y, z, w=.50, back=.60, both=True):
    """Cushion, backrest and headrest. z: top of the cushion."""
    for c, s, t in (((x, y, z - .07), (w, .52, .16), .08), ((x, y - .31, z + back / 2 - .05), (w * .95, .15, back), .22), ((x, y - .405, z + back + .055), (w * .52, .10, .17), .16)):
        car.add('seat', soft_box(c, s, tilt=t), mirror=both)


def cabin(car, dash, belt, rows, floor=.34, half=.70, back=None, wheel_y=None):
    """Everything you see through the glass."""
    back = back if back is not None else rows[-1][0] - .55
    L, mid = dash - back, (dash + back) / 2
    car.add('dark', soft_box((0, mid, floor), (half * 2, L, .04)), mirror=False)
    car.add('dark', soft_box((half, mid, (floor + belt) / 2), (.05, L, belt - floor)))
    car.add('dark', soft_box((0, back, (floor + belt) / 2), (half * 2, .06, belt - floor)), mirror=False)
    car.add('trim', soft_box((0, dash, belt - .13), (half * 2, .50, .28)), mirror=False)
    c = np.array([-.37, wheel_y or dash - .33, belt - .02])
    ax = unit((0, -1, .45))
    car.add('trim', ring_solid(c, ax, .185, .015), rod([c - (.18, 0, 0), c + (.18, 0, 0)], .014), rod([c, c - ax * .30], .032), soft_box(c - ax * .01, (.13, .05, .11)), mirror=False)
    for y, z, xs, w in rows:
        for x in xs:
            seat(car, x, y, z, w, both=x > .01)


def wiper(car, a, b):
    """a, b: (x, y) seen from above."""
    for side in (1, -1):
        S, N = [], []
        for t in np.linspace(0, 1, 9):
            p, n = car._start('top', side * (a[0] + (b[0] - a[0]) * t), a[1] + (b[1] - a[1]) * t)
            S.append(p + n * .010)
            N.append(n)
        car.add('dark', rod(S, .006, 6), mirror=False)


def _start(self, view, u, v):
    """Like hit(), but on the untouched skin of either half."""
    p, n = self.hit(view, abs(u), v)
    if u < 0:
        p, n = p * (-1, 1, 1), n * (-1, 1, 1)
    return p, n


Car._start = _start
