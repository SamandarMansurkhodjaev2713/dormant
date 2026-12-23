"""The vault at minus eighteen: drawers, packets and wax. Lengths in metres.
blender -b -P art/vault.py -- <shot> [draft]
Shots: inside-w packet-w0..4 front-w (the open drawer seen from above, wide), the same with -t (tall),
wall front aisle seal seal-soft, seed-<name>. Output goes to .work/art/."""
import bpy, math, os, random, sys
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '.work', 'art'); os.makedirs(OUT, exist_ok=True)
A = sys.argv[sys.argv.index('--') + 1:]; DRAFT = 'draft' in A; SHOTS = [a for a in A if a != 'draft']


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'; s.cycles.samples = 16 if DRAFT else 56; s.cycles.use_denoising = True; s.cycles.max_bounces = 5
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.55, .68, .72, 1); b.inputs[1].default_value = .22
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; return s


def area(loc, to, e, sx, sy, c=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.energy = e; l.size = sx; l.size_y = sy; l.color = c; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(to) - o.location).to_track_quat('-Z', 'Y').to_euler(); return o


def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; return m, t, t.nodes, t.links, t.nodes['Principled BSDF']


def frosted(name, base, metal, r0, r1, amount=.5, brushed=True):
    """Metal, or enamel, with hoar frost that starts on the edges and on whatever faces up."""
    m, t, N, L, b = nodes(name); tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (6, 260, 260) if brushed else (40, 40, 40); L.new(tc.outputs['Object'], mp.inputs[0])
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3; n.inputs['Detail'].default_value = 5; L.new(mp.outputs[0], n.inputs[0])
    big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 9; big.inputs['Detail'].default_value = 7; go = N.new('ShaderNodeNewGeometry'); L.new(go.outputs['Position'], big.inputs[0])
    rr = N.new('ShaderNodeMapRange'); rr.inputs[3].default_value = r0; rr.inputs[4].default_value = r1; L.new(n.outputs[0], rr.inputs[0]); L.new(rr.outputs[0], b.inputs['Roughness'])
    b.inputs['Metallic'].default_value = metal; b.inputs['Base Color'].default_value = (*base, 1)
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .06; bump.inputs['Distance'].default_value = .0004; L.new(n.outputs[0], bump.inputs['Height']); L.new(bump.outputs[0], b.inputs['Normal'])
    ice = N.new('ShaderNodeBsdfPrincipled'); ice.inputs['Base Color'].default_value = (.80, .88, .90, 1); ice.inputs['Roughness'].default_value = .62; ice.inputs['Subsurface Weight'].default_value = .0
    fine = N.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 900; fine.inputs['Detail'].default_value = 3; L.new(tc.outputs['Object'], fine.inputs[0]); ib = N.new('ShaderNodeBump'); ib.inputs['Strength'].default_value = .9; ib.inputs['Distance'].default_value = .0012; L.new(fine.outputs[0], ib.inputs['Height']); L.new(ib.outputs[0], ice.inputs['Normal'])
    bev = N.new('ShaderNodeBevel'); bev.samples = 6; bev.inputs[0].default_value = .008; g = N.new('ShaderNodeNewGeometry'); d = N.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; L.new(bev.outputs[0], d.inputs[0]); L.new(g.outputs['Normal'], d.inputs[1])
    e = N.new('ShaderNodeMapRange'); e.inputs[1].default_value = 1.; e.inputs[2].default_value = .80; L.new(d.outputs['Value'], e.inputs[0]); up = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Normal'], up.inputs[0])
    s1 = N.new('ShaderNodeMath'); s1.operation = 'MULTIPLY_ADD'; s1.inputs[1].default_value = .55; L.new(e.outputs[0], s1.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = .30; L.new(up.outputs[2], mu.inputs[0]); L.new(big.outputs[0], mu.inputs[2]); L.new(mu.outputs[0], s1.inputs[2])
    s2 = N.new('ShaderNodeMath'); s2.operation = 'MULTIPLY_ADD'; s2.inputs[1].default_value = .30; L.new(fine.outputs[0], s2.inputs[0]); L.new(s1.outputs[0], s2.inputs[2])
    f = N.new('ShaderNodeMapRange'); f.inputs[1].default_value = 1.02 - amount * .5; f.inputs[2].default_value = 1.38 - amount * .5; f.inputs[4].default_value = .94; L.new(s2.outputs[0], f.inputs[0]); mx = N.new('ShaderNodeMixShader'); L.new(f.outputs[0], mx.inputs[0]); L.new(b.outputs[0], mx.inputs[1]); L.new(ice.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N['Material Output'].inputs[0]); return m


def paper(name, c, crease=.5):
    m, t, N, L, b = nodes(name); tc = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 340; n.inputs['Detail'].default_value = 6; L.new(tc.outputs['Object'], n.inputs[0]); k = N.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = 16; k.inputs['Detail'].default_value = 6; k.inputs['Roughness'].default_value = .62; L.new(tc.outputs['Object'], k.inputs[0])
    r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72; r.color_ramp.elements[0].color = (*[v * .84 for v in c], 1); r.color_ramp.elements[1].color = (*c, 1); L.new(k.outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .88
    b1 = N.new('ShaderNodeBump'); b1.inputs['Strength'].default_value = .35; b1.inputs['Distance'].default_value = .0006; L.new(n.outputs[0], b1.inputs['Height']); b2 = N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = crease; b2.inputs['Distance'].default_value = .006; L.new(k.outputs[0], b2.inputs['Height']); L.new(b1.outputs[0], b2.inputs['Normal']); L.new(b2.outputs[0], b.inputs['Normal']); return m


def box(name, x, y, z, sx, sy, sz, mat, bevel=.0015, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=rot); o = bpy.context.object; o.name = name; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'
    o.data.materials.append(mat); bpy.ops.object.shade_smooth_by_angle(angle=.6); return o


def crystals(edges, count, mat, size=.0024, seed=1):
    """Needles of hoar frost standing on the edges, the thing that makes cold metal look cold."""
    r = random.Random(seed); v = []; f = []
    for _ in range(count):
        a, b, out = r.choices(edges, weights=[(Vector(e[1]) - Vector(e[0])).length for e in edges])[0]; q = r.random(); clump = .35 + .65 * abs(math.sin(q * 19 + seed) * math.sin(q * 47)); p = Vector(a).lerp(Vector(b), q) + Vector((r.gauss(0, .0008), r.gauss(0, .0008), r.gauss(0, .0008)))
        d = (Vector(out) + Vector((r.gauss(0, .55), r.gauss(0, .55), r.gauss(0, .55)))).normalized(); l = size * r.uniform(.25, 1.1) * clump; w = l * .11; s = d.cross(Vector((.3, .5, .8))).normalized() * w; u = d.cross(s).normalized() * w; i = len(v)
        v += [p + s, p - s * .5 + u, p - s * .5 - u, p + d * l]; f += [(i, i + 1, i + 3), (i + 1, i + 2, i + 3), (i + 2, i, i + 3)]
    m = bpy.data.meshes.new('frost'); m.from_pydata(v, [], f); o = bpy.data.objects.new('frost', m); bpy.context.collection.objects.link(o); m.materials.append(mat); return o


def ice():
    m, t, N, L, b = nodes('ice'); b.inputs['Base Color'].default_value = (.86, .93, .95, 1); b.inputs['Roughness'].default_value = .3; b.inputs['Transmission Weight'].default_value = .35; return m


def front(w, h, y, mats, holder=True, frost=2600, seed=1):
    """One drawer front: folded steel, a card holder with its card, a cup handle."""
    steel, dark, card, icy = mats; box('front', 0, y, h / 2, w, .018, h, steel, .003)
    box('lip', 0, y + .012, h - .004, w - .01, .02, .008, steel, .002); f = y - .009
    cw, ch, cz = w * .34, h * .30, h * .66
    for x, z, sx, sz in ((-cw / 2, cz, .005, ch), (cw / 2, cz, .005, ch), (0, cz - ch / 2, cw + .005, .005), (0, cz + ch / 2, cw + .005, .004)): box('holder', x, f - .003, z, sx, .007, sz, dark, .0012)
    box('card', 0, f - .0012, cz, cw - .004, .0012, ch - .004, card, 0)
    for sx in (-1, 1): bpy.ops.mesh.primitive_uv_sphere_add(radius=.0032, location=(sx * (cw / 2 + .010), f - .001, cz)); bpy.context.object.data.materials.append(dark); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=.022, depth=w * .22, location=(0, f - .002, h * .24), rotation=(0, math.pi / 2, 0)); o = bpy.context.object; o.scale = (1, .85, 1); bpy.ops.object.transform_apply(scale=True)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, f - .002, h * .24 - .03)); c = bpy.context.object; c.scale = (w * .3, .1, .06); m = o.modifiers.new('cut', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='cut'); bpy.data.objects.remove(c); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .0018; o.data.materials.clear(); o.data.materials.append(dark); bpy.ops.object.shade_smooth_by_angle(angle=.7)
    e = [((-w / 2, f, h), (w / 2, f, h), (0, -.5, 1)), ((-w / 2, f, 0), (-w / 2, f, h), (-.6, -.8, 0)), ((w / 2, f, 0), (w / 2, f, h), (.6, -.8, 0)), ((-cw / 2, f - .007, cz - ch / 2), (cw / 2, f - .007, cz - ch / 2), (0, -.9, .5)), ((-w * .11, f - .012, h * .24 + .017), (w * .11, f - .012, h * .24 + .017), (0, -.6, .8))]
    if frost: crystals(e, frost, icy, seed=seed)


def camera(loc, to, lens, w, h, shift=(0, 0)):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; c.shift_x, c.shift_y = shift; s = bpy.context.scene; s.camera = o; s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 40 if DRAFT else 100; return o


def shoot(name):
    bpy.context.scene.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('SHOT', name, flush=True)


def packet(i, w, h, y, z, mats, seed):
    """A folded envelope: slightly buckled, a flap over the top, glue seam showing through."""
    r = random.Random(seed); n = 40; v = []; f = []
    for j in range(n + 1):
        for k in range(n + 1):
            a, b = k / n - .5, j / n; v.append((a * w, y - .003 * math.cos(a * 3.1) * (1 - b * .3) - .0016 * math.sin(a * 9 + seed) * b + b * h * .16, z + b * h))
    for j in range(n):
        for k in range(n): q = j * (n + 1) + k; f.append((q, q + 1, q + n + 2, q + n + 1))
    m = bpy.data.meshes.new('p'); m.from_pydata(v, [], f); o = bpy.data.objects.new('packet', m); bpy.context.collection.objects.link(o); m.materials.append(mats[i % len(mats)]); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .0022; s.offset = 1; bv = o.modifiers.new('b', 'BEVEL'); bv.width = .0006; bv.segments = 2; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=.6)
    # the flap is a second, shorter sheet folded over the front
    fv = []; ff = []; d = h * .16
    for j in range(9):
        for k in range(n + 1): a, b = k / n - .5, j / 8; taper = 1 - .10 * b; fv.append((a * w * taper, y - .0026 - .003 * math.cos(a * 3.1) * .7 + h * .16 - b * d * .16 - .0012 * math.sin(b * 3.1), z + h - b * d + .0008))
    for j in range(8):
        for k in range(n): q = j * (n + 1) + k; ff.append((q, q + n + 1, q + n + 2, q + 1))
    m = bpy.data.meshes.new('f'); m.from_pydata(fv, [], ff); q = bpy.data.objects.new('flap', m); bpy.context.collection.objects.link(q); m.materials.append(mats[i % len(mats)]); s = q.modifiers.new('s', 'SOLIDIFY'); s.thickness = .0008; bpy.context.view_layer.objects.active = q; q.select_set(True); bpy.ops.object.shade_smooth(); o.rotation_euler.y = q.rotation_euler.y = math.radians(r.uniform(-1.1, 1.1)); return [o, q]


def drawer(shot):
    """The open drawer from above. Every layer is shot by the same camera so they fit without measuring."""
    kind, size = shot.split('-'); tall = size[0] == 't'; s = reset(); W = .30 if tall else .56; H = .13; D = .46 if not tall else .62
    steel = frosted('steel', (.40, .44, .45), 1, .24, .46, .50); dark = frosted('dark', (.20, .23, .235), 1, .28, .5, .34); card = paper('card', (.74, .79, .75), .1); icy = ice(); mats = (steel, dark, card, icy)
    white = [paper('p%d' % i, c) for i, c in enumerate([(.80, .85, .81), (.86, .89, .86), (.74, .81, .77)])]
    if kind == 'inside':
        box('floor', 0, D / 2, .004, W, D, .004, steel, 0); box('back', 0, D, H * .42, W, .004, H * .84, steel, .001)
        for x in (-1, 1): box('side', x * W / 2, D / 2, H * .42, .004, D, H * .84, steel, .001); crystals([((x * W / 2, 0, H * .845), (x * W / 2, D, H * .845), (0, 0, 1))], 1500, icy, .0028, 3)
        crystals([((-W / 2, D, H * .845), (W / 2, D, H * .845), (0, -.3, 1))], 1100, icy, .0028, 9)
    if kind == 'front': front(W + .012, H, -.010, mats, frost=5200)
    if kind.startswith('packet'):
        i = int(kind[6:]); k = 5; y = D * (.90 - i * .175); packet(i, W * (.93, .90, .94, .91, .93)[i], H * (1.10, 1.02, 1.08, .99, 1.05)[i], y, .008, white, 3 + i * 7)
    # one cold strip lamp over the aisle, a wide dim return from the open door
    area((-.25, .10, 1.0), (0, .22, .05), 9, .9, .12, (.93, 1, 1)); area((.9, -.9, .7), (0, .1, .05), 8, 1.2, .9, (.84, .94, 1)); area((-.9, -.7, .25), (0, 0, .05), 3, .5, .9, (1, .97, .92))
    if tall: camera((0, -.80, .98), (0, .245, .02), 71, 900, 1500, (0, -.12))
    else: camera((0, -.86, .92), (0, .185, .03), 71, 1800, 1125, (0, .006))
    if kind != 'inside': s.cycles.samples = int(s.cycles.samples * .8)
    shoot(shot)


def wall(shot):
    s = reset(); steel = frosted('steel', (.40, .44, .45), 1, .24, .46, .66); dark = frosted('dark', (.20, .23, .235), 1, .28, .5, .36); card = paper('card', (.74, .79, .75), .1); icy = ice(); mats = (steel, dark, card, icy); W, H = .30, .15; gx, gz = W + .012, H + .012
    def one(cx, cz, seed, frost=1500):
        before = set(bpy.data.objects); front(W, H, 0, mats, frost=frost, seed=seed)
        for o in set(bpy.data.objects) - before: o.location += Vector((cx, 0, cz))
    if shot == 'front': one(0, 0, 40, 4200); bpy.context.scene.render.film_transparent = True
    else:
        for i in range(-3, 4):
            for j in range(-3, 4):
                if (i, j) != (0, 0): one(i * gx, j * gz, i * 7 + j * 3 + 60, 900)
        for i in range(-4, 5): box('post', (i - .5) * gx, .012, 0, .010, .02, gz * 8, dark, .001)
        for j in range(-3, 5): box('rail', 0, .012, j * gz - .006, gx * 8, .02, .010, dark, .001)
        # the slot the open drawer came out of
        box('t', 0, .26, H + .004, W + .04, .5, .010, dark, 0); box('b', 0, .26, -.004, W + .04, .5, .010, steel, 0); [box('s', x * (W / 2 + .004), .26, H / 2, .010, .5, H + .04, dark, 0) for x in (-1, 1)]; box('e', 0, .5, H / 2, W + .04, .01, H + .04, dark, 0); [box('run', x * (W / 2 - .006), .25, H * .12, .012, .48, .006, steel, .001) for x in (-1, 1)]
    area((-.7, -.9, 1.15), (0, 0, .05), 16, 1.6, .16, (.93, 1, 1)); area((1.1, -1.2, .1), (0, 0, .05), 5, .5, 1.6, (.80, .92, 1)); area((0, -1.6, -.7), (0, 0, 0), 2, 1.6, .3, (.8, .9, 1))
    camera((0, -1.5, H / 2), (0, 0, H / 2), 50, 1920, 1200); shoot(shot)


def aisle(shot):
    """Two banks of drawers, a wet floor gone to ice, one lamp in three still on."""
    s = reset(); s.render.film_transparent = False; s.world.node_tree.nodes['Background'].inputs[1].default_value = .05; steel = frosted('steel', (.40, .44, .45), 1, .24, .46, .60); dark = frosted('dark', (.17, .20, .205), 1, .3, .5, .4); card = paper('card', (.74, .79, .75), .1); mats = (steel, dark, card, ice())
    front(.30, .15, 0, mats, frost=1100); proto = [o for o in bpy.data.objects]; col = bpy.data.collections.new('drawer'); [(bpy.context.collection.objects.unlink(o), col.objects.link(o)) for o in proto]
    r = random.Random(4)
    for side in (-1, 1):
        for i in range(26):
            for j in range(13):
                e = bpy.data.objects.new('i', None); e.instance_type = 'COLLECTION'; e.instance_collection = col; bpy.context.collection.objects.link(e); pull = .16 if (side, i, j) == (1, 7, 6) else (.012 * (r.random() < .06)); e.location = (side * (.72 - pull), .5 + i * .312, .12 + j * .162); e.rotation_euler = (0, 0, -side * math.pi / 2)
        if side == 1: box('body', .72 - .16 + .13, .5 + 7 * .312, .12 + 6 * .162 + .055, .24, .28, .10, steel, .002)
        box('bank', side * .80, 4.6, 1.15, .12, 8.4, 2.3, dark, 0)
    fl = frosted('floor', (.075, .09, .095), 0, .12, .34, .10, False); box('floor', 0, 4.5, -.01, 3, 10, .02, fl, 0); box('ceil', 0, 4.5, 2.42, 3, 10, .02, dark, 0); box('end', 0, 8.9, 1.2, 1.7, .04, 2.5, steel, 0); box('door', 0, 8.86, 1.02, .8, .03, 2.0, dark, .01)
    for k, y in enumerate((1.4, 3.6, 5.8, 8.0)): area((0, y, 2.36), (0, y, 0), (26, 7, 24, 34)[k], .12, 1.2, (.90, 1, 1))
    c = camera((-.30, .15, 1.30), (.16, 6, 1.10), 24, 1920, 1200); c.data.dof.use_dof = True; c.data.dof.focus_distance = 2.7; c.data.dof.aperture_fstop = 2.0
    v = bpy.data.materials.new('mist'); v.use_nodes = True; N = v.node_tree.nodes; q = N.new('ShaderNodeVolumePrincipled'); q.inputs['Density'].default_value = .035; q.inputs['Color'].default_value = (.85, .95, 1, 1); v.node_tree.links.new(q.outputs[0], N['Material Output'].inputs['Volume']); N.remove(N['Principled BSDF']); box('mist', 0, 4.4, 1.2, 1.5, 8.6, 2.4, v, 0); shoot(shot)


def seal(shot):
    """Bottle-green sealing wax. The matrix leaves a corn cockle seed cut in two, so the seed leaves show."""
    s = reset(); n = 220; v = []; f = []; soft = shot == 'seal-soft'; r = random.Random(5); ph = [r.uniform(0, 6.28) for _ in range(6)]
    def edge(a): return 1 + .050 * math.sin(2 * a + ph[0]) + .042 * math.sin(3 * a + ph[1]) + .026 * math.sin(5 * a + ph[2]) + .016 * math.sin(8 * a + ph[3])
    for j in range(n + 1):
        for k in range(n + 1):
            x, y = (k / n - .5) * 2.5, (j / n - .5) * 2.5; a = math.atan2(y, x); q = math.hypot(x, y) / edge(a); h = max(0, 1 - q ** 5) ** .5 * .22 if q < 1 else -.05
            if soft: h = (max(0, 1 - q ** 2.6) ** .55) * .34 if q < 1 else -.05
            elif q < 1:
                R = math.hypot(x, y); pool = 1 / (1 + math.exp((R - .73) * 60)); h = h * (1 - pool) + pool * .11; h += .035 * math.exp(-((R - .79) / .045) ** 2) + pool * .020 * math.exp(-((R - .64) / .013) ** 2)
                # kidney outline, the curled embryo inside it, dots for the coat
                kx, ky = x / .47, (y + .02) / .40; t = math.atan2(ky, kx); kr = math.hypot(kx, ky) / (1 - .34 * math.exp(-((t + 1.571) / .42) ** 2)); m = 1 / (1 + math.exp((kr - 1) * 42)); h += .060 * m * (1 - .35 * kr ** 2)
                c = abs(kr - .56); h -= .034 * math.exp(-(c / .05) ** 2) * m * (1 if t > -1.2 or t < -1.9 else 0); h += .012 * m * max(0, math.sin(t * 22)) * max(0, 1 - abs(kr - .82) / .10)
            v.append((x, y, h + .004 * math.sin(x * 9 + ph[4]) * math.sin(y * 8 + ph[5])))
    for j in range(n):
        for k in range(n):
            q = j * (n + 1) + k; ids = (q, q + 1, q + n + 2, q + n + 1)
            if max(v[i][2] for i in ids) > -.02: f.append(ids)
    m = bpy.data.meshes.new('s'); m.from_pydata(v, [], f); o = bpy.data.objects.new('s', m); bpy.context.collection.objects.link(o); [setattr(p, 'use_smooth', True) for p in m.polygons]; so = o.modifiers.new('sub', 'SUBSURF'); so.levels = so.render_levels = 1
    w, t, N, L, b = nodes('wax'); b.inputs['Base Color'].default_value = (.010, .046, .036, 1); b.inputs['Roughness'].default_value = .16 if soft else .30; b.inputs['Subsurface Weight'].default_value = .25; b.inputs['Subsurface Radius'].default_value = (.03, .09, .07); b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .12; tc = N.new('ShaderNodeTexCoord'); no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 7; no.inputs['Detail'].default_value = 8; L.new(tc.outputs['Object'], no.inputs[0]); bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .05 if soft else .14; bu.inputs['Distance'].default_value = .03; L.new(no.outputs[0], bu.inputs['Height']); L.new(bu.outputs[0], b.inputs['Normal']); m.materials.append(w)
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0)); bpy.context.object.is_shadow_catcher = True
    area((-2.6, 2.8, 3.0), (0, 0, 0), 260, 2.6, .8); area((3, 1, 2), (0, 0, 0), 60, .6, 2.4, (.8, .95, 1)); area((0, -3, 1.6), (0, 0, 0), 30, 2, .5)
    c = camera((0, 0, 9), (0, 0, 0), 50, 420, 420); c.data.type = 'ORTHO'; c.data.ortho_scale = 2.75; shoot(shot)


def seed(shot):
    s = reset(); name = shot.split('-')[1]; bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, name + '.glb')); o = [q for q in bpy.context.selected_objects if q.type == 'MESH'][0]; r = max(max(abs(c) for c in p.co) for p in o.data.vertices); o.rotation_mode = 'XYZ'; o.scale = [1 / r] * 3; o.rotation_euler = (math.radians(78), math.radians(14), math.radians(-24)); m = o.data.materials[0]; m.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = .15
    s.world.node_tree.nodes['Background'].inputs[1].default_value = .35; area((-6, -5, 7), (0, 0, 0), 700, 2.2, 2.2, (1, .98, .95)); area((7, -3, 0), (0, 0, 0), 160, 3, 5, (.8, .92, 1)); area((1, 6, -1), (0, 0, 0), 130, 5, 2, (.85, .95, 1))
    c = camera((0, -20, 0), (0, 0, 0), 50, 640, 640); c.data.type = 'ORTHO'; c.data.ortho_scale = 2.5; shoot(shot)


for q in SHOTS:
    k = q.split('-')[0]; (drawer if '-' in q and k.rstrip('01234') in ('inside', 'front', 'packet') else wall if q in ('wall', 'front') else aisle if q == 'aisle' else seal if k == 'seal' else seed)(q)
