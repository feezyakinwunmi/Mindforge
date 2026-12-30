"""Cut-out photo of each car for the fleet list."""
import bpy, sys, math
from mathutils import Vector
name = sys.argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
import fleet
fleet.CARS[name]()
PAINT = {'saloon': ((.50, .51, .53), .6), 'executive': ((.006, .006, .008), .4), 'suv': ((.018, .055, .15), .6), 'large': ((.050, .052, .058), .7), 'minibus': ((.74, .74, .73), 0)}
b = next(n for n in bpy.data.materials['paint'].node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
b.inputs['Base Color'].default_value = (*PAINT[name][0], 1); b.inputs['Metallic'].default_value = PAINT[name][1]
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
sc.render.resolution_x, sc.render.resolution_y = 1100, 620; sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.5, .5, .52, 1); bg.inputs[1].default_value = .55
def box(loc, size, power, to=(0, 0, .6)):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
box((0, 0, 5.5), (2.4, 7.5), 560); box((-7, 1.5, 2.6), (8, 1.2), 340); box((7, -1.5, 2.6), (8, 1.2), 240); box((-2, 8.5, 2.8), (5, 1.2), 260)
bpy.ops.mesh.primitive_plane_add(size=60); bpy.context.object.is_shadow_catcher = True
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(cam); sc.camera = cam; cd.lens = 62
h = {'minibus': .98, 'large': .86, 'suv': .80}.get(name, .66); pos = Vector((-6.4, 8.6, 1.9)); cam.location = pos; cam.rotation_euler = (Vector((0, 0, h)) - pos).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = f'/home/claude/asty/out/{name}.png'; bpy.ops.render.render(write_still=True)
