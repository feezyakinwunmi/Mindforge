"""The dark showroom: long ceiling lights, polished floor, one or many cars.
python3 studio.py test saloon 215 900x562 24       one picture, the car turned 215 degrees"""
import bpy, sys, math, time
from mathutils import Vector

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    c = sc.cycles
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 7; c.diffuse_bounces = 2; c.glossy_bounces = 5; c.transmission_bounces = 2; c.transparent_max_bounces = 8
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 6
    c.use_adaptive_sampling = True; c.adaptive_threshold = .03
    sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = .35
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.012, .013, .016, 1); b.inputs[1].default_value = 1
    return sc

def shader(name, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for a, v in k.items(): b.inputs[a.replace('_', ' ')].default_value = v
    return m, b

def tube(loc, size, power, colour=(1, .97, .93)):
    """a light you can see: ceiling strips"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = (size[0], size[1], .03)
    m = bpy.data.materials.new('tube'); m.use_nodes = True; n = m.node_tree; n.nodes.clear()
    e = n.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*colour, 1); e.inputs[1].default_value = power
    n.links.new(e.outputs[0], n.nodes.new('ShaderNodeOutputMaterial').inputs[0]); o.data.materials.append(m)
    return o

def panel(loc, size, power, to, soft=(.5, .5)):
    """a softbox with fading edges, so its reflection on the paint fades too. The camera can't see it"""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc); o = bpy.context.object; o.scale = (size[0], size[1], 1)
    o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('Z', 'Y').to_euler(); o.visible_camera = False; o.visible_shadow = False
    m = bpy.data.materials.new('soft'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new
    uv, sep = N('ShaderNodeTexCoord'), N('ShaderNodeSeparateXYZ'); t.links.new(uv.outputs['Generated'], sep.inputs[0])
    fall = []
    for axis, w in ((0, soft[0]), (1, soft[1])):
        a = N('ShaderNodeMath'); a.operation = 'SUBTRACT'; t.links.new(sep.outputs[axis], a.inputs[0]); a.inputs[1].default_value = .5
        b = N('ShaderNodeMath'); b.operation = 'ABSOLUTE'; t.links.new(a.outputs[0], b.inputs[0])
        r = N('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHERSTEP'; r.inputs['From Min'].default_value = .5; r.inputs['From Max'].default_value = .5 - w; t.links.new(b.outputs[0], r.inputs['Value']); fall.append(r)
    x = N('ShaderNodeMath'); x.operation = 'MULTIPLY'; t.links.new(fall[0].outputs[0], x.inputs[0]); t.links.new(fall[1].outputs[0], x.inputs[1])
    y = N('ShaderNodeMath'); y.operation = 'MULTIPLY'; t.links.new(x.outputs[0], y.inputs[0]); y.inputs[1].default_value = power
    e = N('ShaderNodeEmission'); t.links.new(y.outputs[0], e.inputs[1]); t.links.new(e.outputs[0], N('ShaderNodeOutputMaterial').inputs[0]); o.data.materials.append(m)
    return o

def wall(y, width=60, height=9, power=60, n=5, gap=4.2):
    """a dark concrete wall with light falling down it"""
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, y, height / 2), rotation=(math.radians(90), 0, 0)); o = bpy.context.object; o.scale = (width, height, 1)
    m, b = shader('wall', Base_Color=(.05, .05, .055, 1), Roughness=.75); t = m.node_tree
    k = t.nodes.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = 1.1; k.inputs['Detail'].default_value = 9; c = t.nodes.new('ShaderNodeTexCoord'); a = t.nodes.new('ShaderNodeVectorMath'); a.operation = 'ABSOLUTE'
    g = t.nodes.new('ShaderNodeNewGeometry'); t.links.new(g.outputs['Position'], a.inputs[0]); t.links.new(a.outputs[0], k.inputs['Vector'])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = .030; r.inputs['To Max'].default_value = .075; t.links.new(k.outputs[0], r.inputs['Value']); t.links.new(r.outputs[0], b.inputs['Base Color']); o.data.materials.append(m)
    for i in range(n):
        l = bpy.data.lights.new('w', 'SPOT'); l.energy = power; l.spot_size = math.radians(84); l.spot_blend = 1; l.shadow_soft_size = .15; l.color = (1, .93, .86)
        p = bpy.data.objects.new('w', l); bpy.context.collection.objects.link(p); p.location = ((i - (n - 1) / 2) * gap, y - 1.0, 5.2); p.rotation_euler = (math.radians(24), 0, 0)

def floor(size=70):
    bpy.ops.mesh.primitive_plane_add(size=size); o = bpy.context.object
    m, b = shader('floor', Base_Color=(.012, .012, .014, 1), Roughness=.16, Specular_IOR_Level=.45)
    t = m.node_tree; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.6; n.inputs['Detail'].default_value = 8
    c = t.nodes.new('ShaderNodeTexCoord'); a = t.nodes.new('ShaderNodeVectorMath'); a.operation = 'ABSOLUTE'; t.links.new(c.outputs['Object'], a.inputs[0]); t.links.new(a.outputs[0], n.inputs['Vector'])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .75; r.inputs['To Min'].default_value = .10; r.inputs['To Max'].default_value = .20
    t.links.new(n.outputs['Fac'] if 'Fac' in n.outputs else n.outputs[0], r.inputs['Value']); t.links.new(r.outputs[0], b.inputs['Roughness'])
    o.data.materials.append(m); return o

def look(cam, pos, to, lens):
    cam.data.lens = lens; cam.location = pos; cam.rotation_euler = (Vector(to) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()

def camera(sc):
    o = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(o); sc.camera = o; return o

def tune(paint=None, metal=.0):
    """how the car materials behave in this light"""
    def put(name, **k):
        m = bpy.data.materials.get(name)
        if m:
            b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            for a, v in k.items(): b.inputs[a.replace('_', ' ')].default_value = v
    if paint: put('paint', Base_Color=(*paint, 1), Metallic=metal, Roughness=.32, Coat_Weight=1, Coat_Roughness=.015)
    put('glass', Base_Color=(.004, .005, .006, 1), Alpha=.80, Roughness=.10, Specular_IOR_Level=.28)
    put('light', Emission_Strength=9); put('red', Base_Color=(.16, .001, .001, 1), Emission_Color=(.6, .004, .002, 1), Emission_Strength=.22, Roughness=.04); put('chrome', Roughness=.07); put('cover', Alpha=.10, Roughness=0)

def plates(root, words='HA 808 AH'):
    """Letters on both number plates. These words read the same in a mirror, which lets us flip pictures."""
    import numpy as np
    o = next(c for c in root.children if c.name.endswith('_plate')); v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    ink, _ = shader('ink', Base_Color=(.01, .02, .09, 1), Roughness=.4)
    for s in (1, -1):
        q = v[v[:, 1] * s > 0]; y = q[:, 1].max() if s > 0 else q[:, 1].min(); z = (q[:, 2].max() + q[:, 2].min()) / 2
        t = bpy.data.curves.new('t', 'FONT'); t.body = words; t.size = .080; t.align_x = 'CENTER'; t.align_y = 'CENTER'; t.extrude = .0008; t.offset = .0022; t.space_character = 1.05
        b = bpy.data.objects.new('t', t); bpy.context.collection.objects.link(b); b.location = (0, y + s * .0015, z); b.rotation_euler = (math.radians(90), 0, math.radians(180) if s > 0 else 0); t.materials.append(ink); b.parent = root

def quiet_wall(y):
    """a dim wall that glows by itself: much quicker to render than lamps"""
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, y, 5), rotation=(math.radians(90), 0, 0)); o = bpy.context.object; o.scale = (60, 10, 1); o.visible_diffuse = False; o.visible_glossy = False
    m = bpy.data.materials.new('quiet'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; g, sep = N('ShaderNodeNewGeometry'), N('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Position'], sep.inputs[0])
    dist = N('ShaderNodeVectorMath'); dist.operation = 'DISTANCE'; t.links.new(g.outputs['Position'], dist.inputs[0]); dist.inputs[1].default_value = (0, y, 1.2)
    r = N('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHERSTEP'; r.inputs['From Min'].default_value = 0; r.inputs['From Max'].default_value = 6.5; r.inputs['To Min'].default_value = .085; r.inputs['To Max'].default_value = .010; t.links.new(dist.outputs['Value'], r.inputs['Value'])
    e = N('ShaderNodeEmission'); e.inputs[0].default_value = (1, .96, .95, 1); t.links.new(r.outputs[0], e.inputs[1]); t.links.new(e.outputs[0], N('ShaderNodeOutputMaterial').inputs[0]); o.data.materials.append(m)

def turntable_lights():
    for x in (-3.6, -1.2, 1.2, 3.6): tube((x, 0, 4.6), (.14, 8), 14)
    for x in (-1, 1): panel((x * 7.5, 0, 2.2), (11, 2.6), 5.5, (0, 0, .75), (.5, .5))
    panel((0, -9, 3.0), (11, 2.2), 3.2, (0, 0, .7)); panel((0, 6.4, 5.4), (9, 2.2), 4, (0, 0, .5)); quiet_wall(7.2)

if __name__ == '__main__' and sys.argv[1] == 'test':
    import fleet
    PAINT = {'saloon': (.42, .43, .45), 'executive': (.004, .004, .005), 'suv': (.012, .045, .15), 'large': (.045, .047, .052), 'minibus': (.70, .70, .69)}
    name, turn, res, spp = sys.argv[2], float(sys.argv[3]), sys.argv[4], int(sys.argv[5])
    sc = fresh(); root = fleet.CARS[name](); plates(root); tune(PAINT[name], .6 if name in ('saloon', 'suv', 'large') else 0); root.rotation_euler[2] = math.radians(turn)
    floor(); turntable_lights(); cam = camera(sc); h = {'minibus': .95, 'large': .82, 'suv': .76}.get(name, .62)
    look(cam, (0, -10.5, 1.75), (0, 0, h - .06), 64)
    sc.render.resolution_x, sc.render.resolution_y = map(int, res.split('x')); sc.cycles.samples = spp
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 92
    t = time.time(); sc.render.filepath = f'/home/claude/asty/cars/pics/st-{name}-{int(turn)}.jpg'; bpy.ops.render.render(write_still=True); print('seconds', round(time.time() - t, 1))

if __name__ == '__main__' and sys.argv[1] == 'row':
    """python3 studio.py row 1200x600 24 : all five cars"""
    import fleet
    PAINT = {'saloon': (.42, .43, .45), 'executive': (.004, .004, .005), 'suv': (.012, .045, .15), 'large': (.045, .047, .052), 'minibus': (.70, .70, .69)}
    sc = fresh()
    for i, name in enumerate(('saloon', 'executive', 'suv', 'large', 'minibus')):
        root = fleet.CARS[name](); plates(root, {'saloon': 'KMP 214', 'executive': 'KMP 001', 'suv': 'KMP 530', 'large': 'KMP 777', 'minibus': 'KMP 146'}[name]); tune(PAINT[name], .6 if name in ('saloon', 'suv', 'large') else 0)
        for o in root.children:  # every car keeps its own paint
            if o.name.endswith('_paint'): p = bpy.data.materials['paint'].copy(); p.name = 'paint_' + name; o.data.materials.clear(); o.data.materials.append(p)
        x = (i - 2) * 2.95; root.location = (x + .1, .5 if name == 'minibus' else 0, 0); root.rotation_euler[2] = math.radians(180 - 20)
    floor(90)
    for x in (-8.2, -5.5, -2.75, 0, 2.75, 5.5, 8.2): tube((x, -.2, 5.1), (.13, 7.4), 13)
    for x in (-1, 1): panel((x * 12, -1, 2.4), (11, 2.6), 6, (0, 0, .75))
    panel((0, -11, 3.4), (26, 3.2), 7, (0, 0, .7)); wall(5.2, 80, 9, 330, 9, 2.7)
    line, _ = shader('line', Base_Color=(.7, .7, .68, 1), Roughness=.5)
    for i in range(6):
        bpy.ops.mesh.primitive_plane_add(size=1, location=((i - 2.5) * 2.95 + .1, 0, .002), rotation=(0, 0, math.radians(-20))); o = bpy.context.object; o.scale = (.07, 5.4, 1); o.data.materials.append(line)
    cam = camera(sc); look(cam, (-.62, -13.4, 1.55), (-.62, 0, 1.62), 29.8)
    sc.render.resolution_x, sc.render.resolution_y = map(int, sys.argv[2].split('x')); sc.cycles.samples = int(sys.argv[3])
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 95
    t = time.time(); sc.render.filepath = '/home/claude/asty/cars/pics/row.jpg'; bpy.ops.render.render(write_still=True); print('seconds', round(time.time() - t, 1))
    # a mask of the wall, so the website can paint it in any brand colour
    bpy.data.objects.remove(next(o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'wall'))
    sc.render.film_transparent = True; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.cycles.use_adaptive_sampling = False; sc.cycles.max_bounces = 0
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = '/home/claude/asty/cars/pics/row-mask.png'; bpy.ops.render.render(write_still=True)

if __name__ == '__main__' and sys.argv[1] == 'turn':
    """python3 studio.py turn 1040x650 26 saloon executive ... : 21 pictures, 9 degrees apart. The other side is a mirror"""
    import os, fleet
    PAINT = {'saloon': (.42, .43, .45), 'executive': (.004, .004, .005), 'suv': (.012, .045, .15), 'large': (.045, .047, .052), 'minibus': (.70, .70, .69)}
    for name in sys.argv[4:]:
        out = f'/home/claude/asty/out/turn/{name}'; os.makedirs(out, exist_ok=True)
        sc = fresh(); root = fleet.CARS[name](); plates(root); tune(PAINT[name], .6 if name in ('saloon', 'suv', 'large') else 0)
        floor(); turntable_lights(); cam = camera(sc); h = {'minibus': .95, 'large': .82, 'suv': .76}.get(name, .62)
        look(cam, (0, -10.5, 1.75), (0, 0, h - .06), 58 if name == 'minibus' else 63)
        sc.render.resolution_x, sc.render.resolution_y = map(int, sys.argv[2].split('x')); sc.cycles.samples = int(sys.argv[3]); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
        for k in [4, 0, 2, 6, 8, 10, 12, 14, 16, 18, 20] + list(range(1, 21, 2)):
            f = f'{out}/{k:02d}.png'
            if os.path.exists(f): continue
            root.rotation_euler[2] = math.radians(180 + 9 * k); t = time.time(); sc.render.filepath = f; bpy.ops.render.render(write_still=True); print(name, k, round(time.time() - t, 1), flush=True)
