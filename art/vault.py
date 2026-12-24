"""The vault at minus eighteen: drawers, packets and wax. Lengths in metres.
blender -b -P art/vault.py -- <shot> [draft]
Shots: inside-w packet-w0..4 front-w (the open drawer seen from above, wide), the same with -t (tall),
wall front aisle seal seal-soft, seed-<name>. Output goes to .work/art/."""
import bpy, math, os, random, sys
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '.work', 'art'); os.makedirs(OUT, exist_ok=True)
A = sys.argv[sys.argv.index('--') + 1:]; DRAFT = 'draft' in A and not any(a.startswith('se') for a in A); SHOTS = [a for a in A if a != 'draft']


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'; s.cycles.samples = 16 if DRAFT else 44; s.cycles.use_denoising = True; s.cycles.max_bounces = 5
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
    box('lip', 0, y + .012, h - .0047, w - .01, .02, .008, steel, .002); f = y - .009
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


def packet(i, w, h, y, z, mats, seed, flap=.075):
    """A folded envelope: slightly buckled, a flap over the top, glue seam showing through."""
    r = random.Random(seed); n = 40; v = []; f = []
    for j in range(n + 1):
        for k in range(n + 1):
            a, b = k / n - .5, j / n; v.append((a * w, y - .003 * math.cos(a * 3.1) * (1 - b * .3) - .0016 * math.sin(a * 9 + seed) * b + b * h * .16, z + b * h))
    for j in range(n):
        for k in range(n): q = j * (n + 1) + k; f.append((q, q + 1, q + n + 2, q + n + 1))
    m = bpy.data.meshes.new('p'); m.from_pydata(v, [], f); o = bpy.data.objects.new('packet', m); bpy.context.collection.objects.link(o); m.materials.append(mats[i % len(mats)]); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .0022; s.offset = 1; bv = o.modifiers.new('b', 'BEVEL'); bv.width = .0006; bv.segments = 2; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=.6)
    # the flap is a second, shorter sheet folded over the front
    fv = []; ff = []; d = h * flap
    for j in range(9):
        for k in range(n + 1): a, b = k / n - .5, j / 8; taper = 1 - .10 * b; fv.append((a * w * taper, y - .0044 - .003 * math.cos(a * 3.1) * .8 + h * .16 - b * d * .16 - .0012 * math.sin(b * 3.1), z + h - b * d + .0008))
    for j in range(8):
        for k in range(n): q = j * (n + 1) + k; ff.append((q, q + n + 1, q + n + 2, q + 1))
    m = bpy.data.meshes.new('f'); m.from_pydata(fv, [], ff); q = bpy.data.objects.new('flap', m); bpy.context.collection.objects.link(q); m.materials.append(mats[i % len(mats)]); s = q.modifiers.new('s', 'SOLIDIFY'); s.thickness = .0008; bpy.context.view_layer.objects.active = q; q.select_set(True); bpy.ops.object.shade_smooth(); o.rotation_euler.y = q.rotation_euler.y = math.radians(r.uniform(-1.1, 1.1)); return [o, q]


def drawer(shot):
    """The open drawer from above. Every layer is shot by the same camera so they fit without measuring."""
    kind, size = shot.split('-'); tall = size[0] == 't'; s = reset(); W = .30 if tall else .50; H = .13; D = .46 if not tall else .62
    steel = frosted('steel', (.40, .44, .45), 1, .24, .46, .50); dark = frosted('dark', (.20, .23, .235), 1, .28, .5, .34); card = paper('card', (.74, .79, .75), .1); icy = ice(); mats = (steel, dark, card, icy)
    white = [paper('p%d' % i, c) for i, c in enumerate([(.80, .84, .79), (.90, .92, .88), (.72, .79, .74)])]
    if kind == 'inside':
        box('floor', 0, D / 2, .004, W, D, .004, steel, 0); box('back', 0, D, H * .42, W, .004, H * .84, steel, .001)
        for x in (-1, 1): box('side', x * W / 2, D / 2, H * .42, .004, D, H * .84, steel, .001); crystals([((x * W / 2, 0, H * .845), (x * W / 2, D, H * .845), (0, 0, 1))], 1500, icy, .0028, 3)
        crystals([((-W / 2, D, H * .845), (W / 2, D, H * .845), (0, -.3, 1))], 1100, icy, .0028, 9)
    if kind == 'front': front(W + .012, H, -.005, mats, frost=5200)
    if kind.startswith('packet'):
        i = int(kind[6:]); k = 5; y = .044 + (4 - i) * (.086 if tall else .060); packet(i, W * (.93, .90, .94, .91, .93)[i], H * (1.07, 1.05, 1.08, 1.04, 1.06)[i], y, .008, white, 3 + i * 7)
    # one cold strip lamp over the aisle, a wide dim return from the open door
    area((-.25, .10, 1.0), (0, .22, .05), 13, .9, .12, (.93, 1, 1)); area((.9, -.9, .7), (0, .1, .05), 12, 1.2, .9, (.84, .94, 1)); area((-.9, -.7, .25), (0, 0, .05), 5, .5, .9, (1, .97, .92))
    if tall: camera((0, -.80, .98), (0, .245, .02), 76, 1080, 1800, (0, .04))
    else: camera((0, -.86, .92), (0, .185, .03), 71, 2560, 1600, (0, .041))
    if kind != 'inside': s.cycles.samples = int(s.cycles.samples * .8)
    shoot(shot)


AJAR = -1 * 7 + 1 * 3 + 60   # the drawer somebody did not quite push home


def wall(shot):
    s = reset(); steel = frosted('steel', (.40, .44, .45), 1, .24, .46, .66); dark = frosted('dark', (.20, .23, .235), 1, .28, .5, .36); card = paper('card', (.74, .79, .75), .1); icy = ice(); mats = (steel, dark, card, icy); W, H = .30, .15; gx, gz = W + .012, H + .012
    r = random.Random(11); cards = [paper('c%d' % i, c, .1 + .3 * r.random()) for i, c in enumerate([(.74, .79, .75), (.82, .84, .78), (.70, .72, .62), (.62, .69, .66), (.80, .80, .70)])]
    steels = [frosted('st%d' % i, tuple(v * k for v in (.40, .44, .45)), 1, a, b, f) for i, (k, a, b, f) in enumerate(((1, .24, .46, .66), (.86, .30, .54, .58), (1.1, .20, .40, .74), (.94, .34, .5, .62)))]
    worn = nodes('worn')[0]; worn.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.62, .66, .66, 1); worn.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 1; worn.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .30
    def one(cx, cz, seed, frost=1500):
        before = set(bpy.data.objects); q = random.Random(seed); front(W, H, 0, (steels[q.randrange(4)], dark, cards[q.randrange(5)], icy) if shot == 'wall' else mats, frost=frost, seed=seed); out = 0
        # forty years of keys and rings: short scratches round the handle, never the same twice
        for _ in range(q.randrange(3, 10)):
            a = q.gauss(0, .5); l = q.uniform(.006, .034); o = box('scratch', q.gauss(0, W * .17), -.0092, q.uniform(.01, H * .5), l, .0004, q.uniform(.0002, .0005), worn, 0, (0, a, 0))
        if shot == 'wall' and seed % 9 == 4: out = q.uniform(.004, .009)
        if shot == 'wall' and seed == AJAR: out = .055; box('body', 0, .035, H * .42, W - .012, .06, H * .8, steel, .001)
        for o in set(bpy.data.objects) - before: o.location += Vector((cx + q.gauss(0, .0006), -out, cz + q.gauss(0, .0006))); o.rotation_euler.y += 0
    if shot == 'front': one(0, 0, 40, 4200); bpy.context.scene.render.film_transparent = True
    else:
        for i in range(-3, 4):
            for j in range(-3, 4):
                if (i, j) != (0, 0): one(i * gx, j * gz, i * 7 + j * 3 + 60, 900)
        for i in range(-4, 5): box('post', (i - .5) * gx, .012, 0, .010, .02, gz * 8, dark, .001)
        for j in range(-3, 5):
            box('rail', 0, .0112, j * gz - .006, gx * 8, .02, .011, dark, .001)
            for i in range(-4, 5): box('plate', (i - .5) * gx, .0006, j * gz - .006, .0105, .0016, .0105, steels[(i * j) % 4], .0006); bpy.ops.mesh.primitive_uv_sphere_add(radius=.0022, location=((i - .5) * gx, -.0004, j * gz - .006)); bpy.context.object.scale.y = .5; bpy.context.object.data.materials.append(worn)
        # somebody tucked last summer's flower behind the card above the open drawer
        sys.path.insert(0, HERE); import pressed; q = random.Random(3); petal, leafy, hair, stemm = pressed.petal_mat(), pressed.leaf_mat(), pressed.hair_mat(), pressed.stem_mat(); had = set(bpy.data.objects)
        pressed.flower(0, 0, .021, .002, (petal, leafy, hair), q, .3, .86); e, a = pressed.calyx(0, -.0135, 1.5, .013, .0, (petal, leafy, hair), q); stalk = pressed.sweep(0, -.0135, -1.45, .072, -.22, 30, .1, 2); pressed.tube('stalk', stalk, lambda t: .0011, .0, stemm); pressed.ribbon('leaf', pressed.sweep(*stalk[14], -.9, .036, .8, 24), lambda t: .0018 * (1 - t) ** .5, .0015, leafy); pressed.ribbon('leaf', pressed.sweep(*stalk[14], -2.2, .030, -.6, 24), lambda t: .0017 * (1 - t) ** .5, .0012, leafy)
        from mathutils import Matrix; M = Matrix.Translation((W * .118, -.0165, gz + H * .845)) @ Matrix.Rotation(math.radians(-16), 4, 'Y') @ Matrix.Rotation(math.pi / 2, 4, 'X')
        for o in set(bpy.data.objects) - had: o.matrix_world = M @ o.matrix_world
        # the slot the open drawer came out of
        box('t', 0, .26, H + .004, W + .04, .5, .010, dark, 0); box('b', 0, .26, -.004, W + .04, .5, .010, steel, 0); [box('s', x * (W / 2 + .004), .26, H / 2, .010, .5, H + .04, dark, 0) for x in (-1, 1)]; box('e', 0, .5, H / 2, W + .04, .01, H + .04, dark, 0); [box('run', x * (W / 2 - .006), .25, H * .12, .012, .48, .006, steel, .001) for x in (-1, 1)]
    area((-.7, -.9, 1.15), (0, 0, .05), 16, 1.6, .16, (.93, 1, 1)); area((1.1, -1.2, .1), (0, 0, .05), 5, .5, 1.6, (.80, .92, 1)); area((0, -1.6, -.7), (0, 0, 0), 2, 1.6, .3, (.8, .9, 1))
    camera((0, -1.5, H / 2), (0, 0, H / 2), 50, 2560, 1600); shoot(shot)


def glass():
    m, t, N, L, b = nodes('glass'); b.inputs['Base Color'].default_value = (.93, .98, .97, 1); b.inputs['Roughness'].default_value = .03; b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.46; return m


def lathe(name, profile, mat, n=48):
    v, f = [], []
    for r, z in profile: v += [(r * math.cos(6.2832 * k / n), r * math.sin(6.2832 * k / n), z) for k in range(n)]
    for i in range(len(profile) - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; f.append((a, b, b + n, a + n))
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], f); m.materials.append(mat); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); [setattr(p, 'use_smooth', True) for p in m.polygons]; return o


def jars(origin, r):
    """Working stock: a glass jar for each accession, a third of it eaten by tests over the years."""
    g = glass(); lid = nodes('lid')[0]; lid.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.30, .33, .33, 1); lid.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 1; lid.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .34; tag = paper('tag', (.80, .82, .74), .1); proto = {}
    TINT = dict(linum=(.46, .13, .020), triticum=(.62, .30, .075), faba=(.30, .060, .026), agrostemma=(.030, .018, .013), adonis=(.22, .24, .09), centaurea=(.60, .62, .56), campanula=(.52, .15, .03))
    for n in TINT:
        had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, n + '.glb')); o = [q for q in bpy.data.objects if q not in had and q.type == 'MESH'][0]; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .05; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d'); R = max(max(abs(c) for c in v.co) for v in o.data.vertices); o.parent = None; o.hide_render = True; o.location = (0, 0, -5)
        m = nodes('coat ' + n)[0]; b = m.node_tree.nodes['Principled BSDF']; at = m.node_tree.nodes.new('ShaderNodeObjectInfo'); h = m.node_tree.nodes.new('ShaderNodeHueSaturation'); h.inputs['Color'].default_value = (*TINT[n], 1); mr = m.node_tree.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .62; mr.inputs[4].default_value = 1.45; m.node_tree.links.new(at.outputs['Random'], mr.inputs[0]); m.node_tree.links.new(mr.outputs[0], h.inputs['Value']); m.node_tree.links.new(h.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .28; o.data.materials.clear(); o.data.materials.append(m); proto[n] = (o, R)
    names = ['linum', 'triticum', 'faba', 'agrostemma', 'linum', 'campanula', 'triticum', 'centaurea', 'faba', 'adonis', 'linum', 'campanula']
    x0, y0, z0 = origin
    for i, n in enumerate(names):
        cx = x0 + (i // 2) * .058 + r.gauss(0, .0015); cy = y0 + (i % 2) * .110 + r.gauss(0, .003); rad = .0245; hgt = .098; level = r.uniform(.052, .078)
        j = lathe('jar', [(0, .001), (rad - .004, 0), (rad, .003), (rad, hgt * .80), (rad * .84, hgt * .90), (rad * .84, hgt), (rad * .78, hgt), (rad * .78, hgt * .9), (rad - .0022, hgt * .79), (rad - .0022, .006), (0, .005)], g); j.location = (cx, cy, z0)
        c = lathe('lid', [(0, hgt + .009), (rad * .86, hgt + .009), (rad * .93, hgt + .007), (rad * .93, hgt - .008), (rad * .88, hgt - .008)], lid); c.location = (cx, cy, z0)
        o, R = proto[n]; size = .0021 if n not in ('faba', 'triticum') else .0034; k = size / R; bed = lathe('bed', [(0, level - .002), (rad - .0052, level - .002), (rad - .0052, .007), (0, .007)], o.data.materials[0]); bed.location = (cx, cy, z0)
        for q in range(520 if size < .003 else 300):
            top = q % 4 == 0; a = r.uniform(0, 6.2832); rr = rad - .0024 - size * .62 if not top else (rad - .005) * r.random() ** .5; z = r.uniform(.007 + size * .5, level) if not top else level + r.uniform(-.001, .0014); e = bpy.data.objects.new('s', o.data); bpy.context.collection.objects.link(e); e.scale = [k] * 3; e.rotation_euler = (r.uniform(0, 6.3), r.uniform(0, 6.3), r.uniform(0, 6.3)); e.location = (cx + math.cos(a) * rr, cy + math.sin(a) * rr, z0 + z)
        box('tag', cx - rad - .0004, cy, z0 + hgt * .42, .0006, .026, .020, tag, 0)


def aisle(shot):
    """Two banks of drawers, a floor somebody mops, one lamp in three still on, and one drawer pulled out for work."""
    s = reset(); s.render.film_transparent = False; s.cycles.max_bounces = 9; s.cycles.transmission_bounces = 8; s.world.node_tree.nodes['Background'].inputs[1].default_value = .05; steel = frosted('steel', (.40, .44, .45), 1, .24, .46, .54); dark = frosted('dark', (.17, .20, .205), 1, .3, .5, .4); icy = ice(); protos = []
    for k, c in enumerate(((.74, .79, .75), (.80, .82, .74), (.66, .70, .62))):   # three drawers that aged differently, so the bank never repeats itself in step
        had = set(bpy.data.objects); front(.30, .15, 0, (frosted('steel%d' % k, tuple(v * (1, .84, 1.12)[k] for v in (.40, .44, .45)), 1, .22 + .05 * k, .46 + .04 * k, (.60, .48, .66)[k]), dark, paper('card%d' % k, c, .1), icy), frost=1100, seed=k + 1); col = bpy.data.collections.new('drawer%d' % k); [(bpy.context.collection.objects.unlink(o), col.objects.link(o)) for o in set(bpy.data.objects) - had]; protos.append(col)
    r = random.Random(4); OPEN = (1, 3, 4)
    for side in (-1, 1):
        for i in range(26):
            for j in range(13):
                e = bpy.data.objects.new('i', None); e.instance_type = 'COLLECTION'; e.instance_collection = protos[r.choice((0, 0, 1, 2))]; bpy.context.collection.objects.link(e); pull = .40 if (side, i, j) == OPEN else r.uniform(.004, .022) * (r.random() < .10); e.location = (side * (.72 - pull) + r.gauss(0, .0006), .5 + i * .312, .12 + j * .162); e.rotation_euler = (r.gauss(0, .002), 0, -side * math.pi / 2)
        box('bank', side * .80, 4.6, 1.15, .12, 8.4, 2.3, dark, 0)
        box('plinth', side * .755, 4.6, .02, .05, 8.4, .085, dark, .004)
    # the drawer on the bench of your own hip: thin folded sides, jars two deep
    y, z = .5 + OPEN[1] * .312, .12 + OPEN[2] * .162; box('bottom', .52, y, z + .006, .40, .284, .003, steel, .0006); [box('side', .52, y + q * .142, z + .036, .40, .0022, .062, steel, .0006) for q in (-1, 1)]; [box('roll', .52, y + q * .142, z + .068, .40, .005, .004, steel, .001) for q in (-1, 1)]; box('hole', .725, y, z + .075, .02, .292, .15, nodes('void')[0], 0); jars((.355, y - .055, z + .009), r)
    fl, t, N, L, b = nodes('floor'); g = N.new('ShaderNodeNewGeometry'); chip = N.new('ShaderNodeTexVoronoi'); chip.inputs['Scale'].default_value = 130; L.new(g.outputs['Position'], chip.inputs[0]); cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (.045, .058, .056, 1); cr.color_ramp.elements[1].color = (.125, .150, .142, 1); L.new(chip.outputs['Color'], cr.inputs[0]); L.new(cr.outputs[0], b.inputs['Base Color']); wear = N.new('ShaderNodeTexNoise'); wear.inputs['Scale'].default_value = 1.7; wear.inputs['Detail'].default_value = 6; L.new(g.outputs['Position'], wear.inputs[0]); wr = N.new('ShaderNodeMapRange'); wr.inputs[1].default_value = .35; wr.inputs[2].default_value = .7; wr.inputs[3].default_value = .10; wr.inputs[4].default_value = .36; L.new(wear.outputs[0], wr.inputs[0]); L.new(wr.outputs[0], b.inputs['Roughness'])
    box('floor', 0, 4.5, -.01, 3, 10, .02, fl, 0); box('ceil', 0, 4.5, 2.42, 3, 10, .02, dark, 0); box('end', 0, 8.9, 1.2, 1.7, .04, 2.5, dark, 0)
    door = frosted('door', (.46, .50, .50), .2, .3, .5, .42, False); box('frame', 0, 8.875, 1.04, .98, .05, 2.12, dark, .006); box('door', 0, 8.84, 1.02, .84, .05, 1.98, door, .02); box('seal', 0, 8.862, 1.02, .90, .03, 2.04, nodes('rubber')[0], .01); bpy.data.materials['rubber'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.012, .014, .014, 1)
    [box('hinge', -.44, 8.80, q, .10, .05, .12, steel, .008) for q in (.42, 1.62)]; box('lever', .28, 8.76, 1.02, .22, .035, .045, steel, .012); box('keep', .38, 8.79, 1.02, .06, .06, .16, steel, .008); box('kick', 0, 8.812, .16, .80, .004, .24, steel, .001)
    for k, y in enumerate((1.4, 3.6, 5.8, 8.0)):
        area((0, y, 2.36), (0, y, 0), (30, 7, 24, 34)[k], .12, 1.2, (.90, 1, 1)); box('lamp', 0, y, 2.395, .17, 1.3, .03, steel, .004)
    area((-.05, 1.05, 1.75), (.46, 1.44, .82), 5.4, .22, .16, (1, .88, .70))   # the clip-on lamp of whoever is working here
    c = camera((-.30, .15, 1.30), (.16, 6, 1.10), 24, 2560, 1600); c.data.dof.use_dof = True; c.data.dof.focus_distance = 1.75; c.data.dof.aperture_fstop = 2.8
    v = bpy.data.materials.new('mist'); v.use_nodes = True; N = v.node_tree.nodes; q = N.new('ShaderNodeVolumePrincipled'); q.inputs['Density'].default_value = .028; q.inputs['Color'].default_value = (.85, .95, 1, 1); v.node_tree.links.new(q.outputs[0], N['Material Output'].inputs['Volume']); N.remove(N['Principled BSDF']); box('mist', 0, 5.4, 1.2, 1.5, 6.6, 2.4, v, 0); shoot(shot)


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
            if shot == 'seal-cracked' and h > 0:   # old wax does not bend: it splits, and the halves shift
                w = x * .94 + y * .34 + .10 * math.sin(y * 7) + .05 * math.sin(y * 19 + 1); gap = .022 + .016 * math.sin(y * 5 + 2)
                if abs(w - .06) < gap: h = -.05
                else: h += .035 * (1 if w > .06 else -.4) * (1 - min(1, abs(w - .06) * 1.6)); x += .045 if w > .06 else -.02; y += .03 if w > .06 else 0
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


TILT = dict(triticum=(80, 4, -38), centaurea=(80, 10, -34), fagopyrum=(84, 24, -18), linum=(82, 10, -30), lathyrus=(66, 22, -20))
CLEAR = dict(linum=.30, triticum=.34, campanula=.40, faba=.16, centaurea=.45, lathyrus=.22, adonis=.10, malva=.08, silene=.10, fagopyrum=.06)


def seed(shot):
    """One seed, two centimetres from the front glass of a macro lens."""
    s = reset(); name = shot.split('-')[1]; bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, name + '.glb')); o = [q for q in bpy.context.selected_objects if q.type == 'MESH'][0]; r = max(max(abs(c) for c in p.co) for p in o.data.vertices); o.rotation_mode = 'XYZ'; o.scale = [1 / r] * 3; o.rotation_euler = [math.radians(v) for v in TILT.get(name, (78, 14, -24))]
    m = o.data.materials[0]; t = m.node_tree; N, L = t.nodes, t.links; b = N['Principled BSDF']; tc = N.new('ShaderNodeTexCoord').outputs['Object']; wet = b.inputs['Roughness'].default_value
    bpy.context.view_layer.update(); back = max((o.matrix_world @ v.co).y for v in o.data.vertices)
    def tex(scale, detail=4): n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale / r; n.inputs['Detail'].default_value = detail; L.new(tc, n.inputs[0]); return n.outputs[0]
    def fit(src, a, b_, c, d): n = N.new('ShaderNodeMapRange'); L.new(src, n.inputs[0]); n.inputs[1].default_value, n.inputs[2].default_value, n.inputs[3].default_value, n.inputs[4].default_value = a, b_, c, d; return n.outputs[0]
    # no two square millimetres of a dry coat have the same colour, and every hollow keeps some dust
    coat = b.inputs['Base Color'].links[0].from_socket if b.inputs['Base Color'].links else None; hsv = N.new('ShaderNodeHueSaturation'); L.new(coat, hsv.inputs['Color']); L.new(fit(tex(3.2, 7), .3, .7, .66, 1.36), hsv.inputs['Value']); L.new(fit(tex(2.1, 5), .3, .7, .488, .512), hsv.inputs['Hue']); L.new(fit(tex(5, 6), .3, .7, .82, 1.18), hsv.inputs['Saturation'])
    freck = N.new('ShaderNodeMix'); freck.data_type = 'RGBA'; freck.blend_type = 'MULTIPLY'; L.new(fit(tex(46, 3), .58, .70, 0, .55), freck.inputs[0]); L.new(hsv.outputs[0], freck.inputs[6]); freck.inputs[7].default_value = (.36, .24, .17, 1)
    dust = N.new('ShaderNodeMix'); dust.data_type = 'RGBA'; ge = N.new('ShaderNodeNewGeometry'); po = fit(ge.outputs['Pointiness'], .40, .50, .55, .0); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L.new(po, mu.inputs[0]); L.new(fit(tex(60, 4), .42, .62, 0, 1), mu.inputs[1]); L.new(mu.outputs[0], dust.inputs[0]); L.new(freck.outputs[2], dust.inputs[6]); dust.inputs[7].default_value = (.40, .37, .31, 1); L.new(dust.outputs[2], b.inputs['Base Color'])
    clear = CLEAR.get(name, 0); b.inputs['Subsurface Weight'].default_value = clear; b.inputs['Subsurface Radius'].default_value = (.34, .15, .06); b.inputs['Subsurface Scale'].default_value = .5
    L.new(fit(tex(7, 6), .3, .7, max(.10, wet * .72), min(.95, wet * 1.55)), b.inputs['Roughness']); b.inputs['Coat Weight'].default_value = .28 if wet < .4 else .06; b.inputs['Coat Roughness'].default_value = .22
    k = dict(lathyrus=.42, triticum=.5, campanula=.4, linum=.16, centaurea=.4, faba=.24, silene=.55, fagopyrum=.7, malva=.8).get(name, .9); h = None
    for sc, w in ((120, .004), (34, .010), (9, .020)):   # cell walls, single cells, then the slow unevenness of something that dried
        q = N.new('ShaderNodeBump'); q.inputs['Strength'].default_value = min(1, k + .1); q.inputs['Distance'].default_value = w * k; L.new(tex(sc, 3), q.inputs['Height'])
        if h: L.new(h.outputs[0], q.inputs['Normal'])
        h = q
    L.new(h.outputs[0], b.inputs['Normal'])
    bpy.ops.mesh.primitive_plane_add(size=9, location=(0, back + .004, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.is_shadow_catcher = True
    s.world.node_tree.nodes['Background'].inputs[1].default_value = .30; area((-3.4, -6.2, 6.4), (0, 0, 0), 780, 2.6, 1.7, (1, .97, .92)); area((6, -5, -1), (0, 0, 0), 90, 1.2, 5, (.78, .90, 1)); area((.8, -7, -4.5), (0, 0, 0), 26, 4, 1, (.9, .96, 1)); area((3.4, 1.2, 4.2), (0, 0, 0), 90, 1.0, 1.0, (1, .95, .86))
    c = camera((0, -9, 0), (0, 0, 0), 116, 900, 900); c.data.dof.use_dof = True; c.data.dof.focus_distance = 9 - .62; c.data.dof.aperture_fstop = .30; s.cycles.max_bounces = 7; shoot(shot)


for q in SHOTS if __name__ == '__main__' else ():
    k = q.split('-')[0]; (drawer if '-' in q and k.rstrip('01234') in ('inside', 'front', 'packet') else wall if q in ('wall', 'front') else aisle if q == 'aisle' else seal if k == 'seal' else seed)(q)
