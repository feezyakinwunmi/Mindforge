"""Test pictures of one car. python3 shoot.py saloon front,rear,side 900x506 16"""
import bpy, sys, math
from mathutils import Vector

name = sys.argv[1]
views = sys.argv[2].split(',') if len(sys.argv) > 2 else ['front', 'rear', 'side']
w, h = map(int, (sys.argv[3] if len(sys.argv) > 3 else '900x506').split('x'))
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 16

bpy.ops.wm.read_factory_settings(use_empty=True)
import fleet
fleet.CARS[name]()
PAINT = {'executive': (.006, .007, .009), 'suv': (.030, .060, .13), 'large': (.045, .047, .052), 'minibus': (.72, .72, .71)}
if name in PAINT:
    next(n for n in bpy.data.materials['paint'].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (*PAINT[name], 1)
    if name == 'minibus':
        next(n for n in bpy.data.materials['paint'].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Metallic'].default_value = 0

sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = samples
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 6
sc.render.resolution_x, sc.render.resolution_y = w, h
sc.render.image_settings.file_format = 'JPEG'
sc.view_settings.view_transform = 'AgX'

world = bpy.data.worlds.new('w')
sc.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value = (.30, .32, .36, 1)
bg.inputs[1].default_value = .55


def softbox(loc, size, power, to=(0, 0, .6)):
    l = bpy.data.lights.new('l', 'AREA')
    l.shape, l.size, l.size_y, l.energy = 'RECTANGLE', size[0], size[1], power
    o = bpy.data.objects.new('l', l)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False


softbox((0, 0, 5.5), (2.4, 7.5), 480)
softbox((-7, 1.5, 2.6), (8, 1.2), 300)
softbox((7, -1.5, 2.6), (8, 1.2), 230)
softbox((-2, 8.5, 2.8), (5, 1.2), 230)
softbox((-2, -8.5, 2.8), (5, 1.2), 230)
bpy.ops.mesh.primitive_plane_add(size=80)
m = bpy.data.materials.new('floor')
m.use_nodes = True
b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
b.inputs['Base Color'].default_value = (.30, .31, .33, 1)
b.inputs['Roughness'].default_value = .35
bpy.context.object.data.materials.append(m)

cd = bpy.data.cameras.new('c')
cam = bpy.data.objects.new('c', cd)
bpy.context.collection.objects.link(cam)
sc.camera = cam
VIEWS = {'front': ((-4.6, 6.2, 1.55), (0, .1, .62), 46), 'rear': ((-4.4, -6.2, 1.85), (.1, -.3, .68), 45), 'side': ((-12, 0, 1.0), (0, 0, .7), 66),
         'nose': ((0, 9, 1.1), (0, 0, .7), 88), 'back': ((0, -9, 1.2), (0, 0, .7), 88), 'top': ((-3.6, 4.5, 5), (0, .2, .5), 48), 'face': ((-1.9, 5.0, 1.05), (-.35, 2.0, .62), 62)}
for v in views:
    pos, to, lens = VIEWS[v]
    cam.location, cd.lens = pos, lens
    cam.rotation_euler = (Vector(to) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'/home/claude/asty/cars/pics/{name}-{v}.jpg'
    bpy.ops.render.render(write_still=True)
tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('triangles', tris)
