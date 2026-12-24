"""The last screen: one small drawer pulled out of the wall at minus eighteen, with the seeds that were counted.
blender -b -P art/keep.py -- <shot> [draft]
Shots: pour-<seed> first, it needs no picture, then wall wall-lit front tray-<seed> all-<seed>. Output goes to .work/art/keep-*.png, and the numbers the page
needs to push the drawer home to src/content/keep.json.
The lens looks square at the wall and is shifted down, as for a photograph of a building. So the front of the
drawer only shrinks towards one point as it goes in, and its floor follows one simple matrix.
Lengths are in units of a wall drawer thirty centimetres wide; the real one is the width of a palm."""
import json, math, os, random, sys
import bpy
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from vault import area, camera, crystals, ice, nodes, paper, OUT
A = sys.argv[sys.argv.index('--') + 1:]; DRAFT = 'draft' in A; SHOTS = [a for a in A if a not in ('draft', 'check')]
W, H, DEEP, PULL = .30, .172, .56, .37     # the front, how long the tray is, how far it is pulled out
PW = W / 2 - .011; BED = -H / 2 + .040; LY0, LY1 = -PULL + .016, -PULL + .002 + DEEP   # the sheet of blotting paper
GX, GZ = W + .014, H + .014
EYE = Vector((0, -1.72, H / 2 + .66)); LOW = .66; FAR = -EYE.y; NEAR = FAR - PULL - .009
SIZE = {'faba': .030, 'triticum': .026, 'centaurea': .022, 'lathyrus': .025, 'fagopyrum': .025, 'malva': .019, 'linum': .021, 'papaver': .013, 'campanula': .013, 'silene': .015, 'adonis': .022, 'agrostemma': .0225}
COUNT = {'papaver': 130, 'campanula': 130, 'silene': 100, 'faba': 30, 'triticum': 44, 'malva': 60}


def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'; s.cycles.samples = 24 if DRAFT else 72; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.sample_clamp_indirect = 6
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.42, .56, .62, 1); b.inputs[1].default_value = .10
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; return s


def put(name, verts, faces, mat, at=(0, 0, 0), smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata(verts, [], faces); m.materials.append(mat); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); o.location = at
    m.polygons.foreach_set('use_smooth', [smooth] * len(m.polygons)); return o


def box(name, x, y, z, sx, sy, sz, mat, bevel=.0015, rot=(0, 0, 0)):
    """Same as in vault.py but without operators, which get slower with every object in the scene."""
    v = [(a * sx / 2, b * sy / 2, c * sz / 2) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]; o = put(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, (x, y, z)); o.data.set_sharp_from_angle(angle=.6); o.rotation_euler = rot
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'; b.harden_normals = True
    return o


def bead(x, y, z, r, flat, mat):
    """The head of a rivet."""
    n, k = 32, 9; v = [(math.cos(a / n * 2 * math.pi) * math.sin(b / k * math.pi / 2) * r, -math.cos(b / k * math.pi / 2) * r * flat, math.sin(a / n * 2 * math.pi) * math.sin(b / k * math.pi / 2) * r) for b in range(k + 1) for a in range(n)]
    return put('rivet', v, [(b * n + a, b * n + (a + 1) % n, (b + 1) * n + (a + 1) % n, (b + 1) * n + a) for b in range(k) for a in range(n)], mat, (x, y, z))


def math_(t, op, a, b=None, c=None):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if hasattr(v, 'links'): t.links.new(v, n.inputs[i])
        else: n.inputs[i].default_value = v
    return n.outputs[0]


def noise(t, at, scale, detail=4, stretch=None, rough=.5):
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    if stretch: m = t.nodes.new('ShaderNodeMapping'); m.inputs['Scale'].default_value = stretch; t.links.new(at, m.inputs[0]); at = m.outputs[0]
    t.links.new(at, n.inputs[0]); return n.outputs[0]


def span(t, v, a, b, c=0., d=1.):
    n = t.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; t.links.new(v, n.inputs[0])
    for i, q in enumerate((a, b, c, d)): n.inputs[i + 1].default_value = q
    return n.outputs[0]


def steel(name, tone=1., half=None, rime=.0, worn=1., up=False):
    """Rolled sheet steel: the grain of the rolling, handling marks, a bright worn edge, and rime that is made of
    grains and not of cloud. `half` is half the width and height of the face the rime grows in from."""
    m, t, N, L, b = nodes(name); tc = N.new('ShaderNodeTexCoord').outputs['Object']; geo = N.new('ShaderNodeNewGeometry'); own = N.new('ShaderNodeObjectInfo').outputs['Random']
    grain = noise(t, tc, 1, 6, (5, 420, 420)); fine = noise(t, tc, 1, 3, (22, 1900, 1900)); hands = noise(t, tc, 11, 5, None, .62); mark = noise(t, tc, 1, 2, (3, 95, 95))
    c = N.new('ShaderNodeValToRGB'); e = c.color_ramp.elements; e[0].position, e[1].position = .30, .74; e[0].color = (.21 * tone, .235 * tone, .24 * tone, 1); e[1].color = (.37 * tone, .405 * tone, .41 * tone, 1); L.new(grain, c.inputs[0])
    edge = span(t, geo.outputs['Pointiness'], .515, .60, 0, .75 * worn); mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; L.new(edge, mix.inputs[0]); L.new(c.outputs[0], mix.inputs[6]); mix.inputs[7].default_value = (.62, .67, .68, 1); L.new(mix.outputs[2], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 1; b.inputs['Anisotropic'].default_value = .55
    rough = math_(t, 'ADD', math_(t, 'MULTIPLY_ADD', grain, .20, .20), math_(t, 'ADD', span(t, hands, .46, .70, 0, .17), math_(t, 'MULTIPLY', span(t, mark, .62, .72), -.10))); L.new(rough, b.inputs['Roughness'])
    # sheet is never flat: it is slack in the middle and pulled at the welds
    slack = noise(t, tc, 7, 2); h = math_(t, 'ADD', math_(t, 'MULTIPLY', fine, .10), math_(t, 'MULTIPLY', slack, 6.)); bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .32; bump.inputs['Distance'].default_value = .0012; L.new(h, bump.inputs['Height']); L.new(bump.outputs[0], b.inputs['Normal'])
    if not rime: return m
    ib = N.new('ShaderNodeBsdfPrincipled'); ib.inputs['Base Color'].default_value = (.84, .90, .92, 1); ib.inputs['Roughness'].default_value = .5; ib.inputs['Subsurface Weight'].default_value = 0
    sand = noise(t, tc, 1500, 2); sb = N.new('ShaderNodeBump'); sb.inputs['Strength'].default_value = 1; sb.inputs['Distance'].default_value = .0016; L.new(sand, sb.inputs['Height']); L.new(sb.outputs[0], ib.inputs['Normal'])
    big = noise(t, tc, 14, 6, None, .68)
    if up: reach = span(t, big, .30, .66)
    else:
        x = N.new('ShaderNodeSeparateXYZ'); L.new(tc, x.inputs[0]); dx = math_(t, 'SUBTRACT', half[0], math_(t, 'ABSOLUTE', x.outputs[0])); top = math_(t, 'SUBTRACT', half[1], x.outputs[2]); low = math_(t, 'MULTIPLY_ADD', math_(t, 'ADD', half[1], x.outputs[2]), 1.8, .006)
        near = math_(t, 'MINIMUM', math_(t, 'MULTIPLY', dx, 1.5), math_(t, 'MINIMUM', top, low)); reach = span(t, math_(t, 'ADD', near, math_(t, 'MULTIPLY_ADD', big, .085, -.040)), .030 * rime, -.004)
    # a grain is either there or not
    cut = math_(t, 'MULTIPLY', span(t, math_(t, 'ADD', math_(t, 'MULTIPLY', reach, .62), math_(t, 'MULTIPLY', sand, .85)), .66, .80), .93); mx = N.new('ShaderNodeMixShader'); L.new(cut, mx.inputs[0]); L.new(b.outputs[0], mx.inputs[1]); L.new(ib.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N['Material Output'].inputs[0]); return m


def face(cx, cz, y, seed, mats, frost, hero=False):
    """A drawer front of folded sheet: the lip, two welds, a pressed holder on rivets, a card, a cup pull."""
    q = random.Random(seed); had = set(bpy.data.objects); st, dk, cards, icy = mats; f = y - .0045
    box('front', 0, y, 0, W, .009, H, st, .0032); box('lip', 0, y + .014, H / 2 - .003, W - .012, .022, .0042, st, .0014)
    cw, ch, cz0 = W * .46, H * .30, H * .17
    for x, z, sx, sz in ((-cw / 2, cz0, .0066, ch + .0066), (cw / 2, cz0, .0066, ch + .0066), (0, cz0 - ch / 2, cw, .0066)): box('holder', x, f - .0030, z, sx, .0060, sz, dk, .0021)
    for x in (-1, 1): box('ear', x * (cw / 2 + .013), f - .0010, cz0, .022, .0020, ch * .55, dk, .0009)
    box('back', 0, f - .0004, cz0, cw, .0010, ch, dk, 0); tilt = math.radians(q.gauss(0, .5)); o = box('card', q.gauss(0, .0012), f - .0017, cz0 + .0010 + q.random() * .002, cw - .011, .0011, ch - .003, cards[q.randrange(len(cards))], .0003); o.rotation_euler.y = tilt
    for x in (-1, 1): bead(x * (cw / 2 + .0165), f - .0016, cz0, .0040, .55, dk)
    # the pull is a half bowl drawn from one piece of sheet: open below, with a rolled edge
    pw, pr, pz = W * .115, .0215, -H * .25; v = []; g = []; n, k = 64, 22
    for i in range(n + 1):
        a = i / n * 2 - 1; side = (1 - abs(a) ** 6) ** .5
        for j in range(k + 1):
            b = j / k * math.pi * .62; v.append((a * pw, f - .0002 - math.sin(b) * pr * (.30 + .70 * side) * (1 if j else 0), pz + math.cos(b) * pr * (.45 + .55 * side)))
    for i in range(n):
        for j in range(k): p = i * (k + 1) + j; g.append((p, p + 1, p + k + 2, p + k + 1))
    o = put('pull', v, g, dk); so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = .0024; so.offset = -1; bv = o.modifiers.new('b', 'BEVEL'); bv.width = .0010; bv.segments = 3
    for x in (-1, 1): box('foot', x * (pw + .008), f - .0008, pz + .004, .018, .0018, .019, dk, .0009); bead(x * (pw + .010), f - .0014, pz + .004, .0032, .5, dk)
    scratch = bpy.data.materials.get('bright') or nodes('bright')[0]; pr_ = scratch.node_tree.nodes['Principled BSDF']; pr_.inputs['Metallic'].default_value = 1; pr_.inputs['Base Color'].default_value = (.66, .70, .71, 1); pr_.inputs['Roughness'].default_value = .28
    for _ in range(q.randrange(5, 12)): box('scratch', q.gauss(0, W * .12), f - .00004, pz + q.gauss(.02, .022), q.uniform(.004, .026), .0003, q.uniform(.00012, .0003), scratch, 0, (0, q.gauss(0, .6), 0))
    if frost:
        F = f - .0002; e = [((-W / 2, F, H / 2), (W / 2, F, H / 2), (0, -.35, 1)), ((-W / 2, F, H / 2), (W / 2, F, H / 2), (0, -.35, 1)), ((-W / 2, F, -H / 2), (-W / 2, F, H / 2), (-1, -.6, .1)), ((W / 2, F, -H / 2), (W / 2, F, H / 2), (1, -.6, .1)), ((-W / 2, F, -H / 2), (W / 2, F, -H / 2), (0, -.9, -.4)),
             ((-cw / 2, f - .0060, cz0 - ch / 2 + .002), (cw / 2, f - .0060, cz0 - ch / 2 + .002), (0, -.6, .9)), ((-cw / 2 - .002, f - .0060, cz0 - ch / 2), (-cw / 2 - .002, f - .0060, cz0 + ch / 2), (-.4, -.9, .2)), ((cw / 2 + .002, f - .0060, cz0 - ch / 2), (cw / 2 + .002, f - .0060, cz0 + ch / 2), (.4, -.9, .2)), ((-pw * .9, f - pr * .55, pz + pr * .86), (pw * .9, f - pr * .55, pz + pr * .86), (0, -.5, 1)), ((-pw * .9, f - pr * .8, pz + pr * .5), (pw * .9, f - pr * .8, pz + pr * .5), (0, -.8, .7))]
        crystals(e, frost, icy, .0046 if hero else .0034, seed)
    for o in set(bpy.data.objects) - had: o.location += Vector((cx, 0, cz))
    return set(bpy.data.objects) - had


def rise(x, y):
    """The blotting paper stands up a little along the steel, and lies in waves."""
    e = max(0, abs(x) / PW - .86) / .14; k = max(0, (LY0 + .045 - y) / .045); return BED + .034 * e ** 2.2 + .030 * k ** 2.2 + .0022 * math.sin(x * 31 + y * 9) + .0016 * math.sin(y * 37 - x * 14)


def tray(name, st, icy, liner):
    """The body behind the front: three folded walls, a sheet of blotting paper, and what was counted into it."""
    had = set(bpy.data.objects); y0 = -PULL + .006; y1 = y0 + DEEP; top = H / 2 - .014; low = -H / 2 + .010; hw = W / 2 - .008
    box('floor', 0, (y0 + y1) / 2, low, hw * 2, DEEP, .003, st, 0); box('rear', 0, y1, (top + low) / 2, hw * 2, .003, top - low, st, .0008)
    for x in (-1, 1): box('side', x * hw, (y0 + y1) / 2, (top + low) / 2, .003, DEEP, top - low, st, .0012); box('fold', x * (hw - .0035), (y0 + y1) / 2, top, .010, DEEP, .0030, st, .0013)
    crystals([((x * hw, y0, top + .001), (x * hw, y1, top + .001), (x * .1, -.1, 1)) for x in (-1, 1)], 6400, icy, .0048, 3)
    n = 90; v = []; g = []
    for i in range(n + 1):
        for j in range(n + 1): x = (i / n * 2 - 1) * PW; y = LY0 + (LY1 - LY0) * j / n; v.append((x, y, rise(x, y)))
    for i in range(n):
        for j in range(n): p = i * (n + 1) + j; g.append((p, p + n + 1, p + n + 2, p + 1))
    m = bpy.data.meshes.new('liner'); m.from_pydata(v, [], g); sheet = bpy.data.objects.new('liner', m); bpy.context.collection.objects.link(sheet); m.materials.append(liner)
    for p in m.polygons: p.use_smooth = True
    # the seeds were poured by `pour`, and lie where they came to rest
    src = seed(name)
    for i, rows in enumerate(json.load(open(os.path.join(OUT, 'pour-' + name + '.json')))): c = bpy.data.objects.new('seed', src.data); bpy.context.collection.objects.link(c); c.matrix_world = Matrix(rows)
    bpy.data.objects.remove(src); return set(bpy.data.objects) - had


def seed(name):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, name + '.glb')); src = [o for o in set(bpy.data.objects) - before if o.type == 'MESH'][0]; src.parent = None; src.matrix_world = Matrix(); r = max(max(abs(c) for c in p.co) for p in src.data.vertices); src.data.transform(Matrix.Scale(SIZE[name] / r, 4)); return src


def pour(name):
    """Drops the seeds on the paper one after another, as from a hand, and writes down how they came to lie."""
    s = start(); src = seed(name); q = random.Random(5); step = max(1, len(src.data.vertices) // 90); hull = bpy.data.meshes.new('hull'); hull.from_pydata([v.co[:] for v in list(src.data.vertices)[::step]], [], []); bpy.data.objects.remove(src)
    bpy.ops.rigidbody.world_add(); s.rigidbody_world.point_cache.frame_end = 260; s.rigidbody_world.substeps_per_frame = 10; reach = SIZE[name]; n = 36; v = []; g = []; m = .0004
    for i in range(n + 1):
        for j in range(n + 1): x = (i / n * 2 - 1) * PW; y = LY0 + (LY1 - LY0) * j / n; v.append((x, y, rise(x, y)))
    for i in range(n):
        for j in range(n): p = i * (n + 1) + j; g.append((p, p + n + 1, p + n + 2, p + 1))
    grains = []
    def body(o, kind, shape):
        bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.rigidbody.object_add(type=kind); b = o.rigid_body; b.collision_shape = shape; b.friction = .9; b.restitution = .04; b.use_margin = True; b.collision_margin = m; return b
    mat = bpy.data.materials.new('x'); body(put('sheet', v, g, mat), 'PASSIVE', 'MESH')
    for x in (-1, 1): body(put('side', [(x * PW, LY0 - .1, BED - .1), (x * PW, LY1 + .1, BED - .1), (x * PW, LY1 + .1, BED + 2), (x * PW, LY0 - .1, BED + 2)], [(0, 1, 2, 3)], mat), 'PASSIVE', 'MESH')
    for y in (LY0, LY1): body(put('end', [(-PW, y, BED - .1), (PW, y, BED - .1), (PW, y, BED + 2), (-PW, y, BED + 2)], [(0, 1, 2, 3)], mat), 'PASSIVE', 'MESH')
    for i in range(COUNT.get(name, 52)):
        o = bpy.data.objects.new('g', hull); bpy.context.collection.objects.link(o); a = q.random() * 6.28; k = q.random() ** .6 * PW * .55; o.location = (math.cos(a) * k * 1.15 - .012, -.180 + math.sin(a) * k * .95, BED + .05 + i * reach * .5); o.rotation_euler = [q.random() * 6.28 for _ in range(3)]
        b = body(o, 'ACTIVE', 'CONVEX_HULL'); b.linear_damping = .25; b.angular_damping = .6; b.mass = .1; grains.append(o)
    for f in range(1, 261): s.frame_set(f)
    out = [[list(r) for r in o.matrix_world] for o in grains if BED - .02 < o.matrix_world.translation.z < H / 2]
    json.dump(out, open(os.path.join(OUT, 'pour-' + name + '.json'), 'w')); print('POURED', name, len(out), 'of', len(grains), flush=True)


def scene(name):
    s = start(); icy = ice(); st = [steel('st%d' % i, k, (W / 2, H / 2), r) for i, (k, r) in enumerate(((1, 1.), (.88, .7), (1.08, 1.3), (.95, .5)))]; dk = steel('dk', .62, None, 0, .8); inner = steel('inner', .9, None, 0)
    cards = [paper('c%d' % i, c, .1) for i, c in enumerate([(.76, .79, .74), (.80, .80, .72), (.70, .73, .68), (.66, .70, .67)])]
    for i in range(-2, 3):
        for j in range(-3, 3):
            if (i, j) != (0, 0): seed = i * 7 + j * 3 + 60; q = random.Random(seed); face(i * GX + q.gauss(0, .0005), j * GZ + q.gauss(0, .0005), -.0045 - (q.uniform(.004, .010) if seed % 11 == 4 else 0), seed, (st[seed % 4], dk, cards, icy), 1500)
    for i in range(-3, 5): box('post', (i - .5) * GX, .014, GZ, .0125, .02, GZ * 10, dk, .001)
    for j in range(-4, 5): box('rail', 0, .0145, (j - .5) * GZ, GX * 10, .02, .0125, dk, .001)
    for x in (-1, 1): box('cheek', x * (W / 2 + .005), .33, 0, .006, .62, H + .02, dk, 0); box('run', x * (W / 2 - .003), .31, -H * .33, .008, .60, .006, inner, .001)
    box('ceil', 0, .33, H / 2 + .005, W + .02, .62, .006, dk, 0); box('bed', 0, .33, -H / 2 - .005, W + .02, .62, .006, dk, 0); box('end', 0, .64, 0, W + .02, .006, H + .02, dk, 0)
    hero = face(0, 0, -PULL - .0045, 40, (st[0], dk, [cards[0]], icy), 9000, True); body = tray(name, inner, icy, paper('blot', (.80, .83, .79), .35)) if name else set()
    # one narrow lamp above the aisle, a door left open far to the left, and the paper of the sheet giving back a little warmth
    area((-.42, -.62, 1.25), (.02, -PULL * .6, 0), 18, .70, .10, (.90, .97, 1)); area((-1.9, -1.5, .5), (0, -.1, 0), 13, .5, 1.5, (.78, .90, 1)); area((1.2, -1.35, -.35), (0, -.3, 0), 2.6, .7, .5, (1, .86, .70)); area((.10, -.12, .92), (0, -.20, 0), 5.2, .5, .06, (.92, 1, 1))
    lens = 50; o = camera(EYE, EYE + Vector((0, 1, 0)), lens, 2560, 1600, (0, -LOW)); o.data.dof.use_dof = True; o.data.dof.focus_distance = NEAR + .03; o.data.dof.aperture_fstop = 4; s.render.resolution_percentage = 40 if DRAFT else 100; return s, hero, body


def shoot(s, name):
    if 'check' in A: return print('BUILT', name, len(bpy.data.objects), flush=True)
    s.render.filepath = os.path.join(OUT, 'keep-' + name + '.png'); bpy.ops.render.render(write_still=True); print('SHOT', name, flush=True)


def window(s, l, r, t, b, k):
    """A closer print of one part of the same photograph: left, right, top and bottom in parts of the frame."""
    s.render.use_border = True; s.render.use_crop_to_border = False; s.render.border_min_x, s.render.border_max_x, s.render.border_max_y, s.render.border_min_y = l, r, 1 - t, 1 - b; s.render.resolution_percentage = int(k * (40 if DRAFT else 100))


def numbers():
    """Where things are, in parts of the width of the frame, measured from its centre and down from the horizon."""
    c = bpy.context.scene.camera.data; f = c.lens / c.sensor_width; z = EYE.z
    out = {'centre': LOW, 'f': round(f, 5), 'near': round(NEAR, 5), 'far': round(FAR, 5), 'pull': PULL, 'plane': round(z - (H / 2 - .040), 5), 'rim': round(z - (H / 2 - .014), 5), 'slot': [round(W / 2 * f / FAR, 5), round((z - H / 2) * f / FAR, 5), round((z + H / 2) * f / FAR, 5)],
           'card': [round(W * .23 * f / NEAR, 5), round((z - H * .32) * f / NEAR, 5), round((z - H * .02) * f / NEAR, 5)], 'label': [round(W * .23 * f / FAR, 5), round((z - H * .17) * f / FAR, 5)], 'pitch': [round(GX * f / FAR, 5), round(GZ * f / FAR, 5)]}
    json.dump(out, open(os.path.join(HERE, '..', 'src', 'content', 'keep.json'), 'w'), indent=2); print(out, flush=True)


if __name__ == '__main__':
    for shot in SHOTS:
        if shot.startswith('pour-'): pour(shot[5:]); continue
        kind, _, name = shot.partition('-'); lit = shot == 'wall-lit'; s, hero, body = scene('agrostemma' if lit or kind in ('front', 'lamp') or not name else name) if not (kind == 'wall' and not lit) else scene('')
        if kind == 'wall' and not lit:
            for o in hero: bpy.data.objects.remove(o)
        if lit:
            for o in hero | body: o.visible_camera = False
        if kind == 'lamp':
            # the drawer is home, and one narrow beam looks for the name on it
            d = bpy.data.lights.new('beam', 'SPOT'); d.energy = 150; d.color = (1, .955, .87); d.spot_size = math.radians(13); d.spot_blend = .7; d.shadow_soft_size = .012; beam = bpy.data.objects.new('beam', d); bpy.context.collection.objects.link(beam); beam.location = (-.62, -PULL - 1.02, .62); beam.rotation_euler = (Vector((0, -PULL - .005, -H * .15)) - beam.location).to_track_quat('-Z', 'Y').to_euler()
        if kind in ('front', 'lamp', 'tray'):
            keep = body if kind == 'tray' else hero
            for o in set(bpy.data.objects) - keep:
                if o.type == 'MESH': o.visible_camera = False
            window(s, .31, .69, *((.22, .66) if kind == 'tray' else (.49, .88)), 1.6)
        numbers(); shoot(s, shot)
