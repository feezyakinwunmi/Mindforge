"""Saves one car as a .glb with soft shading baked in, plus its shadow on the floor.
python3 export.py saloon"""
import bpy, sys, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

name = sys.argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
import fleet
fleet.CARS[name]()
OUT = '/home/claude/asty/out/'
obs = [o for o in bpy.data.objects if o.type == 'MESH']

# everything solid, plus the ground
V, F, k = [], [], 0
for o in obs:
    if o.name.split('_')[-1] in ('glass', 'cover'):
        continue
    me = o.data
    v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v)
    f = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', f)
    V.append(v.reshape(-1, 3)); F.append(f.reshape(-1, 3) + k); k += len(me.vertices)
V, F = np.concatenate(V), np.concatenate(F)
tree = BVHTree.FromPolygons(V.tolist(), F.tolist())

rng = np.random.default_rng(3)
def rays(n):
    """directions over a half ball, more of them upright"""
    u, a = (np.arange(n) + .5) / n, np.arange(n) * 2.399963
    r = np.sqrt(u)
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - u)], -1)

def light(P, N, n, reach, ground=True, lift=.004):
    """how open each point is, 0 to 1"""
    D, out = rays(n), np.ones(len(P))
    cast = tree.ray_cast
    for i, (p, m) in enumerate(zip(P, N)):
        t = np.cross(m, (0, 0, 1) if abs(m[2]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9
        W = D[:, :1] * t + D[:, 1:2] * np.cross(m, t) + D[:, 2:] * m
        o, s = Vector(p + m * lift), 0
        for d in W:
            h = cast(o, Vector(d), reach)
            if h[0] is not None:
                s += .85 * (1 - (h[3] / reach) * .6)
            elif ground and d[2] < -.05 and -p[2] / d[2] < 1.6:
                s += .45
        out[i] = 1 - s / n
    return out

for o in obs:
    me = o.data
    n = len(me.vertices)
    P = np.empty(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    if o.name.split('_')[-1] in ('glass', 'cover', 'light'):
        ao = np.ones(n)
    else:
        loops = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', loops)
        cn = np.array([c.vector for c in me.corner_normals]); N = np.zeros((n, 3)); N[loops] = cn
        half = P[:, 0] >= -1e-6
        ao = np.ones(n)
        paint = o.name.split('_')[-1] in ('paint', 'red', 'chrome', 'plate')
        # paint ignores what lies almost on it (seams, handles, plates), or it gets dirty smudges
        ao[half] = light(P[half], N[half], 26, .9, lift=.05 if paint else .004)
        if paint: ao = np.clip(ao * 1.08, .3, 1)
        if (~half).any():
            from scipy.spatial import cKDTree
            ao[~half] = ao[half][cKDTree(P[half]).query(P[~half] * (-1, 1, 1))[1]]
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.stack([ao, ao, ao, np.ones(n)], -1).ravel())
    me.color_attributes.active_color = c

bpy.ops.export_scene.gltf(filepath=f'{OUT}{name}-full.glb', export_format='GLB', export_vertex_color='ACTIVE', export_yup=True)

# shadow on the floor: 7 x 3.6 metres
w, h = 224, 116
X, Y = np.meshgrid(np.linspace(-3.5, 3.5, w), np.linspace(-1.8, 1.8, h))
G = np.stack([Y.ravel(), X.ravel(), 0 * X.ravel()], -1)
half = G[:, 0] >= 0
s = np.zeros(len(G)); s[half] = light(G[half], np.tile([0, 0, 1.], (half.sum(), 1)), 48, 3, False)
s = s.reshape(h, w); s[:h // 2] = s[h // 2:][::-1]
from PIL import Image, ImageFilter
im = Image.fromarray((np.clip(s, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.4))
a = np.array(im).astype(float) / 255; edge = np.minimum.reduce([X + 3.5, 3.5 - X, Y + 1.8, 1.8 - Y]) / .5
a = 1 - (1 - a) * np.clip(edge, 0, 1)
im = Image.fromarray((a * 255).astype('uint8')).resize((448, 232), Image.LANCZOS)
im.save(f'{OUT}{name}-shadow.png', optimize=True)
L = V[:, 1]; print(name, 'length %.2f width %.2f height %.2f' % (np.ptp(L), np.ptp(V[:, 0]), V[:, 2].max()))
