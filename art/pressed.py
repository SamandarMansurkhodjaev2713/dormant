"""A corn cockle dried between newspapers and gummed to a sheet, the way botanists have kept plants for 400 years.
blender -b -P art/pressed.py -- sheet [draft]
Lengths in metres. vault.py borrows `flower` for the one somebody tucked behind a drawer card."""
import bpy, math, os, random, sys
from mathutils import Vector, noise
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '.work', 'art')
V3 = Vector


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def way(p, i):
    a, b = p[max(0, i - 1)], p[min(len(p) - 1, i + 1)]; d = V3((b[0] - a[0], b[1] - a[1], 0)); return d.normalized()


def sweep(x, y, a, length, bend, n, wob=0, seed=0):
    p = [(x, y)]
    for i in range(1, n + 1):
        b = a + bend * i / n + wob * noise.noise((i * .35, seed * 3.7, 1.3)); x += math.cos(b) * length / n; y += math.sin(b) * length / n; p.append((x, y))
    return p


def mesh(name, v, f, uv, mat, thick=0):
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], f); layer = m.uv_layers.new(name='uv')
    for loop in m.loops: layer.data[loop.index].uv = uv[loop.vertex_index]
    m.materials.append(mat); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    for q in m.polygons: q.use_smooth = True
    if thick: s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick; s.offset = 0
    return o


def tex(t, kind, scale, detail=4, src=None, vec=None, rough=.55):
    n = t.nodes.new(kind); n.inputs['Scale'].default_value = scale
    if 'Detail' in n.inputs: n.inputs['Detail'].default_value = detail
    if 'Roughness' in n.inputs: n.inputs['Roughness'].default_value = rough
    if src is not None:
        if vec: m = t.nodes.new('ShaderNodeMapping'); m.inputs['Scale'].default_value = vec; t.links.new(src, m.inputs[0]); src = m.outputs[0]
        t.links.new(src, n.inputs['Vector'])
    return n.outputs[0]


def ramp(t, fac, stops):
    r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (at, c) in zip(e, stops): q.position = at; q.color = (*c, 1)
    t.links.new(fac, r.inputs[0]); return r.outputs[0]


def mixc(t, fac, a, b, kind='MIX'):
    m = t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = kind
    for sock, v in ((m.inputs[0], fac), (m.inputs[6], a), (m.inputs[7], b)):
        if isinstance(v, (int, float)): sock.default_value = v
        elif isinstance(v, tuple): sock.default_value = (*v, 1)
        else: t.links.new(v, sock)
    return m.outputs[2]


def math_(t, op, a, b=0., c=0.):
    m = t.nodes.new('ShaderNodeMath'); m.operation = op
    for i, v in enumerate((a, b, c)):
        if isinstance(v, (int, float)): m.inputs[i].default_value = v
        else: t.links.new(v, m.inputs[i])
    return m.outputs[0]


def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; return m, t, t.nodes['Principled BSDF']


def bump(t, b, layers):
    last = None
    for h, strength, dist in layers:
        n = t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist; t.links.new(h, n.inputs['Height'])
        if last: t.links.new(last, n.inputs['Normal'])
        last = n.outputs[0]
    t.links.new(last, b.inputs['Normal'])


def split_uv(t):
    u = t.nodes.new('ShaderNodeUVMap'); u.uv_map = 'uv'; s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(u.outputs[0], s.inputs[0]); return u.outputs[0], s.outputs[0], s.outputs[1]


def leaf_mat():
    m, t, b = material('leaf'); uv, u, v = split_uv(t); info = t.nodes.new('ShaderNodeObjectInfo'); g = t.nodes.new('ShaderNodeTexCoord').outputs['Object']
    big = tex(t, 'ShaderNodeTexNoise', 60, 6, g); own = math_(t, 'MULTIPLY_ADD', info.outputs['Random'], .42, -.21)
    # what stays green lies near the midrib, tips and edges go first
    side = math_(t, 'ABSOLUTE', math_(t, 'SUBTRACT', v, .5)); fade = math_(t, 'ADD', math_(t, 'MULTIPLY_ADD', big, 1., own), math_(t, 'MULTIPLY_ADD', side, .34, math_(t, 'MULTIPLY', math_(t, 'POWER', u, 5.), .22)))
    c = ramp(t, fade, ((.30, (.105, .125, .050)), (.47, (.150, .150, .062)), (.62, (.215, .165, .072)), (.80, (.205, .118, .045)), (.95, (.110, .058, .024))))
    fine = tex(t, 'ShaderNodeTexNoise', 1., 3, uv, (7, 46, 1)); c = mixc(t, math_(t, 'MULTIPLY', fine, .55), c, (.30, .26, .13))
    rib = math_(t, 'SMOOTH_MAX', math_(t, 'SUBTRACT', 1., math_(t, 'MULTIPLY', side, 13.)), 0., .1); c = mixc(t, math_(t, 'MULTIPLY', rib, .62), c, (.36, .31, .165))
    spots = tex(t, 'ShaderNodeTexNoise', 420, 2, g); c = mixc(t, math_(t, 'MULTIPLY', math_(t, 'GREATER_THAN', spots, .70), .5), c, (.07, .04, .018))
    t.links.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .62; b.inputs['Subsurface Weight'].default_value = 0; b.inputs['Sheen Weight'].default_value = .12
    bump(t, b, ((fine, .55, .00025), (rib, .8, .0004), (big, .5, .0009))); return m


def petal_mat():
    m, t, b = material('petal'); uv, u, v = split_uv(t); info = t.nodes.new('ShaderNodeObjectInfo'); g = t.nodes.new('ShaderNodeTexCoord').outputs['Object']
    big = tex(t, 'ShaderNodeTexNoise', 130, 6, g); own = math_(t, 'MULTIPLY_ADD', info.outputs['Random'], .30, -.15)
    fan = tex(t, 'ShaderNodeTexNoise', 1., 3, uv, (2.2, 34, 1)); fine = tex(t, 'ShaderNodeTexNoise', 1., 2, uv, (5, 90, 1))
    along = math_(t, 'ADD', math_(t, 'MULTIPLY_ADD', big, .55, own), math_(t, 'MULTIPLY', u, .62))
    c = ramp(t, along, ((.14, (.60, .47, .40)), (.27, (.40, .10, .20)), (.46, (.27, .012, .092)), (.70, (.185, .007, .078)), (.96, (.095, .006, .060))))
    c = mixc(t, math_(t, 'MULTIPLY', math_(t, 'SMOOTH_MIN', math_(t, 'MULTIPLY', math_(t, 'SUBTRACT', fan, .42), 3.2), 1., .1), .74), c, (.040, .002, .026)); c = mixc(t, math_(t, 'MULTIPLY', fine, .22), c, (.42, .09, .22))
    t.links.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .50; b.inputs['Sheen Weight'].default_value = .25; b.inputs['Subsurface Weight'].default_value = 0
    bump(t, b, ((fine, .45, .00016), (fan, .7, .0004), (big, .6, .0011))); return m


def stem_mat(name='stem', stops=((.34, (.150, .140, .058)), (.55, (.235, .180, .080)), (.8, (.165, .098, .040)))):
    m, t, b = material(name); uv, u, v = split_uv(t); g = t.nodes.new('ShaderNodeTexCoord').outputs['Object']; big = tex(t, 'ShaderNodeTexNoise', 46, 6, g); c = ramp(t, big, stops); fine = tex(t, 'ShaderNodeTexNoise', 1., 3, uv, (9, 26, 1))
    c = mixc(t, math_(t, 'MULTIPLY', fine, .5), c, (.40, .33, .19)); t.links.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .66; bump(t, b, ((fine, .8, .0004), (big, .4, .0008))); return m


def hair_mat():
    m, t, b = material('hair'); b.inputs['Base Color'].default_value = (.66, .60, .46, 1); b.inputs['Roughness'].default_value = .4; return m


def paper_mat(name, c, age=.5, fibre=1.):
    m, t, b = material(name); g = t.nodes.new('ShaderNodeTexCoord').outputs['Object']; a = tex(t, 'ShaderNodeTexNoise', 7, 7, g, rough=.62); f = tex(t, 'ShaderNodeTexNoise', 900, 4, g); long_ = tex(t, 'ShaderNodeTexNoise', 1, 5, g, (240, 34, 40))
    base = ramp(t, a, ((.30, tuple(v * w for v, w in zip(c, (1 - .10 * age, 1 - .14 * age, 1 - .26 * age)))), (.62, c), (.8, tuple(v * w for v, w in zip(c, (1 - .04 * age, 1 - .06 * age, 1 - .12 * age))))))
    fox = tex(t, 'ShaderNodeTexNoise', 150, 3, g); base = mixc(t, math_(t, 'MULTIPLY', math_(t, 'MULTIPLY', math_(t, 'SMOOTH_MAX', math_(t, 'SUBTRACT', fox, .70), 0., .01), 9.), age), base, (.36, .22, .10))
    base = mixc(t, math_(t, 'MULTIPLY', long_, .16 * fibre), base, (.46, .45, .38), 'MULTIPLY')
    t.links.new(base, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .86; bump(t, b, ((f, .5 * fibre, .00022), (long_, .35 * fibre, .0004), (a, .3, .004))); return m


def ribbon(name, mid, width, lift, mat, n=8, curl=0., fold=0., thick=.00016):
    """A blade that was alive once: it never dried quite flat."""
    v, f, uv = [], [], []; N = len(mid)
    for i, (x, y) in enumerate(mid):
        t = i / (N - 1); d = way(mid, i); nx, ny = -d.y, d.x; w = width(t)
        for k in range(n + 1):
            s = k / n * 2 - 1; q = noise.noise((x * 55 + s * .8, y * 55, lift * 900)); z = lift + .0011 * (q + .35) * smooth(0, .25, t) + curl * abs(s) ** 2.4 * w * .55 - .00026 * math.exp(-(s / .12) ** 2) + fold * max(0, s) * w * .3; edge = 1 + .05 * noise.noise((t * 16, s * 3, lift * 500))
            v.append((x + nx * w * s * edge, y + ny * w * s * edge, max(z, .00025))); uv.append((t, k / n))
    for i in range(N - 1):
        for k in range(n): a = i * (n + 1) + k; f.append((a, a + 1, a + n + 2, a + n + 1))
    return mesh(name, v, f, uv, mat, thick)


def tube(name, mid, radius, z, mat, flat=.55, n=10):
    v, f, uv = [], [], []; N = len(mid); along = 0
    for i, (x, y) in enumerate(mid):
        t = i / (N - 1); d = way(mid, i); r = radius(t); h = z(t) if callable(z) else z
        if i: along += math.hypot(x - mid[i - 1][0], y - mid[i - 1][1])
        for k in range(n):
            a = 6.2832 * k / n; c, s = math.cos(a), math.sin(a); rr = r * (1 + .07 * math.sin(5 * a)); v.append((x - d.y * c * rr, y + d.x * c * rr, h + r * flat + s * rr * flat)); uv.append((along * 60, k / n))
    for i in range(N - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; f.append((a, b, b + n, a + n))
    f.append(tuple(range(n))[::-1]); f.append(tuple((N - 1) * n + k for k in range(n))); return mesh(name, v, f, uv, mat)


def hairs(points, mat, r, length=(.0012, .0032), width=.000035):
    v, f = [], []
    for p, d in points:
        l = r.uniform(*length); q = V3((d.x + r.gauss(0, .3), d.y + r.gauss(0, .3), r.uniform(0, .35))).normalized(); s = V3((-q.y, q.x, 0)).normalized() * width; i = len(v); p = V3(p); m = p + q * l * .55 + V3((r.gauss(0, .1), r.gauss(0, .1), 0)) * l; v += [p + s, p - s, m + s * .7, m - s * .7, p + q * l]; f += [(i, i + 1, i + 3, i + 2), (i + 2, i + 3, i + 4)]
    m = bpy.data.meshes.new('hair'); m.from_pydata(v, [], f); m.materials.append(mat); o = bpy.data.objects.new('hair', m); bpy.context.collection.objects.link(o); return o


def flower(x, y, size, z, mats, r, turn=0., squash=.72, side=False):
    """Five petals pressed open. `squash` is how far it fell sideways under the weight."""
    petal, leafy, hair = mats; order = [0, 2, 4, 1, 3]
    for n, i in enumerate(order):
        a = turn + i * 1.2566 + r.gauss(0, .06); 
        if side: a = turn + (i - 2) * .40 + r.gauss(0, .04)
        L = size * r.uniform(.94, 1.05); v, f, uv = [], [], []; A, B = 18, 16; wave = r.uniform(0, 6.28)
        for j in range(A + 1):
            u = j / A
            for k in range(B + 1):
                s = k / B * 2 - 1; half = (.055 + .50 * max(0, math.sin(math.pi * .60 * u)) ** 1.45) * L; notch = 1 - .075 * math.exp(-(s / .20) ** 2) - .16 * abs(s) ** 3.4 + .018 * noise.noise((s * 5, wave, 2.)); l = u * L * notch; c = half * s * (1 + .05 * noise.noise((u * 6, wave, s)))
                px = math.cos(a) * l - math.sin(a) * c; py = math.sin(a) * l + math.cos(a) * c
                fold = .0009 * u * (1 + noise.noise((px * 130 + wave, py * 130, 1.))) + .0011 * u ** 2 * abs(math.sin(s * 4.2 + wave)) ** 5; v.append((x + px, y + py * (1 if side else squash), z + .00022 * n + fold)); uv.append((u, k / B))
        for j in range(A):
            for k in range(B): q = j * (B + 1) + k; f.append((q, q + 1, q + B + 2, q + B + 1))
        o = mesh('petal', v, f, uv, petal, .00007)
    for i in range(5):   # the long teeth of the calyx come out between the petals
        a = turn + .628 + i * 1.2566 if not side else turn + (i - 2) * .52; L = size * r.uniform(1.25, 1.6); mid = sweep(x, y, a, L, r.gauss(0, .5), 16); mid = [(px, y + (py - y) * (1 if side else squash)) for px, py in mid]; ribbon('tooth', mid, lambda t: .0013 * math.sin(math.pi * min(1, .12 + t * .88)) ** .8 + .00005, z - .0002 if i % 2 else z + .0016, leafy, 4)
    if not side:
        for i in range(10): a = r.uniform(0, 6.28); tube('stamen', sweep(x, y, a, size * r.uniform(.12, .26), r.gauss(0, .6), 6), lambda t: .00012, z + .0021, hair, 1, 5); e = V3((math.cos(a), math.sin(a) * squash)) * size * .2; tube('anther', sweep(x + e.x, y + e.y, a + 1.2, .0011, 0, 3), lambda t: .00030 * math.sin(math.pi * (.15 + .7 * t)), z + .0021, leafy, .8, 6)


def calyx(x, y, a, L, z, mats, r):
    petal, leafy, hair = mats; w = lambda t: L * (.10 + .30 * math.sin(math.pi * (.04 + t * .80)) ** 1.1); mid = sweep(x, y, a, L, r.gauss(0, .1), 16); ribbon('cup', mid, w, z, leafy, 12, .0, .0, .0005); d = way(mid, 8)
    for i in range(-3, 4): s = i / 3.4; tube('rib', [(p[0] - d.y * w(j / 16) * s, p[1] + d.x * w(j / 16) * s) for j, p in enumerate(mid)], lambda t: .00020, z + .0010, leafy, .8, 6)
    pts = []
    for _ in range(420): j = r.randrange(1, 15); s = r.choice((-1, 1)) * r.uniform(.6, 1); e = r.random(); p = [mid[j][q] + (mid[j + 1][q] - mid[j][q]) * e for q in (0, 1)]; pts.append(((p[0] - d.y * w(j / 16) * s, p[1] + d.x * w(j / 16) * s, z + .0008), V3((-d.y * s * .8 + d.x * .7, d.x * s * .8 + d.y * .7, 0))))
    hairs(pts, hair, r); return mid[-1], math.atan2(d.y, d.x)


def specimen(mats, r):
    petal, leafy, hair, stemm, root = mats; fl = (petal, leafy, hair); pts = []
    def hairy(mid, rad, z, k):
        for _ in range(k): i = r.randrange(1, len(mid) - 2); e = r.random(); d = way(mid, i); s = r.choice((-1, 1)); t = (i + e) / (len(mid) - 1); X, Y = (mid[i][q] + (mid[i + 1][q] - mid[i][q]) * e for q in (0, 1)); pts.append(((X - d.y * rad(t) * s, Y + d.x * rad(t) * s, z + rad(t) * .5), V3((-d.y * s + d.x * .55, d.x * s + d.y * .55, 0))))
    def leaf(x, y, a, L, w, z, bend, fold=False):
        mid = sweep(x, y, a, L, bend, 34, .10, r.random() * 90); cut = r.uniform(.93, 1.) if r.random() > .18 else r.uniform(.6, .8)
        if fold:   # one that was caught folded over when the press closed
            k = int(34 * r.uniform(.45, .62)); p, d = mid[k], way(mid, k); mid2 = sweep(p[0], p[1], math.atan2(d.y, d.x) + 2.3 * fold, L * .42, bend, 16); ribbon('leaf', mid[:k + 1], lambda t: w * smooth(-.12, .3, t * .5) * 1., z, leafy); ribbon('leaf', mid2, lambda t: w * (1 - t) ** .6, z + .0011, leafy); return
        rad = lambda t: w * min(1, .34 + t * 3.2) * (1 - smooth(.35, 1.02, t * cut) ** 1.35) + .00012; ribbon('leaf', mid, rad, z, leafy, 8, r.uniform(-.02, .10), r.uniform(-.05, .12)); hairy(mid, rad, z, int(L * 1500))
    main = sweep(-.004, -.128, 1.63, .285, -.20, 70, .10, 3); rad = lambda t: .00165 * (1 - .42 * t); tube('stem', main, rad, .0006, stemm); hairy(main, rad, .0008, 900)
    at = lambda m, t: m[min(len(m) - 1, int(t * (len(m) - 1)))]
    for n, t in enumerate((.10, .21, .325, .44, .555, .665, .775)):
        x, y = at(main, t); d = way(main, int(t * 70)); a = math.atan2(d.y, d.x); L = (.062, .088, .098, .094, .080, .062, .044)[n]; tube('node', sweep(x - d.x * .002, y - d.y * .002, a, .004, 0, 6), lambda q: .0016 + .0011 * math.sin(math.pi * q), .0005, stemm)
        for s in (1, -1):
            drop = r.uniform(.35, .62) + .10 * (n < 2); leaf(x, y, a - s * drop, L * r.uniform(.86, 1.08), L * .043, .0008 + .0014 * (s > 0), s * -r.uniform(.05, .75), fold=(1 if (n, s) == (2, 1) else 0))
    tips = []
    for t, s, L, b in ((.555, 1, .112, .55), (.665, -1, .092, .5), (.44, -1, .070, .62)):
        x, y = at(main, t); d = way(main, int(t * 70)); a = math.atan2(d.y, d.x) - s * .62; q = sweep(x, y, a, L, s * b, 34, .08, t * 40); ra = lambda t: .00105 * (1 - .35 * t); tube('shoot', q, ra, .0012, stemm); hairy(q, ra, .0012, 380); x, y = at(q, .5); d = way(q, 17); a = math.atan2(d.y, d.x)
        for e in (1, -1): leaf(x, y, a - e * r.uniform(.4, .7), .040, .0017, .0022 if e > 0 else .0010, -e * r.uniform(.1, .6))
        d = way(q, 33); tips.append((q[-1], math.atan2(d.y, d.x)))
    d = way(main, 69); top, a = calyx(*main[-1], math.atan2(d.y, d.x), .0145, .0010, fl, r); flower(top[0], top[1] + .001, .0205, .0017, fl, r, .32, .80)
    (p, a) = tips[0]; e, a = calyx(*p, a, .0140, .0012, fl, r); flower(*e, .0205, .0014, fl, r, a, 1, True)
    (p, a) = tips[1]; e, a = calyx(*p, a, .0145, .0012, fl, r); flower(e[0], e[1], .0185, .0020, fl, r, .9, .66)
    (p, a) = tips[2]; e, a = calyx(*p, a, .0165, .0012, fl, r)   # still a bud, only the teeth are out
    for i in range(5): ribbon('tooth', sweep(e[0], e[1], a + (i - 2) * .13, .019 * r.uniform(.85, 1.1), r.gauss(0, .25), 14), lambda t: .0011 * (1 - t) ** .6 + .00005, .0012 + .0003 * i, leafy, 4)
    ribbon('roll', sweep(e[0] - math.cos(a) * .003, e[1] - math.sin(a) * .003, a, .009, .1, 10), lambda t: .0026 * math.sin(math.pi * (.30 + .66 * t)), .0021, petal, 8)
    # the root was washed in a stream and never quite came clean
    tap = sweep(-.004, -.127, -1.50, .056, -.35, 30, .5, 8); tube('root', tap, lambda t: .0019 * (1 - t) ** .8 + .00012, .0006, root); hr = []
    for i in range(34):
        t = r.uniform(.06, .92); x, y = at(tap, t); s = r.choice((-1, 1)); q = sweep(x, y, -1.5 + s * r.uniform(.4, 1.25), r.uniform(.008, .030) * (1.1 - t * .6), -s * r.uniform(0, 1.1), 14, 1.1, i); tube('rootlet', q, lambda t: .00036 * (1 - t) + .00006, .0005 + .0004 * r.random(), root, .7, 6)
        for _ in range(3): x, y = at(q, r.uniform(.3, .95)); tube('fibril', sweep(x, y, r.uniform(-2.7, -.4), r.uniform(.003, .010), r.gauss(0, 1), 7, 1.2, r.random() * 60), lambda t: .00013 * (1 - t) + .00004, .0006, root, .8, 5)
    hairs(pts, hair, r); return main


def tape(x, y, a, L, w, mat, over, r):
    """Gummed linen: flat on the sheet, up over the stem, down again."""
    v, f, uv = [], [], []; A, B = 60, 6; d = V3((math.cos(a), math.sin(a), 0)); n = V3((-d.y, d.x, 0))
    for i in range(A + 1):
        t = i / A * 2 - 1; s = t * L / 2; z = .00032 + over * math.exp(-(s / .0030) ** 4) * (1 - .0)
        for k in range(B + 1): c = (k / B - .5) * w; e = r.uniform(-.0001, .0001) if i in (0, A) else 0; p = V3((x, y, 0)) + d * (s + e) + n * c; v.append((p.x, p.y, z + .00008 * noise.noise((s * 300, c * 300, a)))); uv.append((i / A * L * 1000, k / B * w * 1000))
    for i in range(A):
        for k in range(B): q = i * (B + 1) + k; f.append((q, q + 1, q + B + 2, q + B + 1))
    return mesh('tape', v, f, uv, mat, .00018)


def tape_mat():
    m, t, b = material('linen'); uv, u, v = split_uv(t); ws = []
    for vec in ((3.1, 0, 0), (0, 3.1, 0)):
        w = t.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 1; w.inputs['Distortion'].default_value = .5; mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = vec; t.links.new(uv, mp.inputs[0]); t.links.new(mp.outputs[0], w.inputs[0]); w.bands_direction = 'X' if vec[0] else 'Y'; ws.append(w.outputs[1])
    k = math_(t, 'MULTIPLY', ws[0], ws[1]); c = ramp(t, k, ((0., (.42, .39, .28)), (1., (.66, .61, .46)))); t.links.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .8; bump(t, b, ((k, .5, .00012),)); return m


def sheet_scene(draft):
    s = bpy.context.scene; W, H = .270, .400; r = random.Random(17)
    paper = paper_mat('sheet', (.70, .70, .585), 1.5, 1.5); label = paper_mat('label', (.80, .765, .63), .8, 1.1); mats = (petal_mat(), leaf_mat(), hair_mat(), stem_mat(), stem_mat('root', ((.3, (.090, .058, .032)), (.55, (.190, .125, .070)), (.8, (.27, .20, .125)))))
    # the sheet: a little cockled by a hundred damp winters, one corner has been turned and flattened again
    v, f, uv = [], [], []; A, B = 90, 60
    for j in range(A + 1):
        for i in range(B + 1):
            x = (i / B - .5) * W; y = (j / A - .5) * H; z = -.0007 + .0006 * noise.noise((x * 9, y * 9, 4.)); c = (x / W + .5) + (.5 - y / H); q = max(0, .085 - (1 - x / W - .5) - (.5 - y / H)); z += q * .05
            if i in (0, B): x += .00022 * noise.noise((y * 170, i, 0.))
            if j in (0, A): y += .00022 * noise.noise((x * 170, j, 0.))
            v.append((x, y, z)); uv.append((i / B, j / A))
    for j in range(A):
        for i in range(B): q = j * (B + 1) + i; f.append((q, q + 1, q + B + 2, q + B + 1))
    mesh('sheet', v, f, uv, paper, .0005)
    main = specimen(mats, r); lin = tape_mat(); at = lambda t: main[int(t * 70)]
    for t, a, L in ((.045, .10, .030), (.27, -.16, .026), (.50, .12, .025), (.845, -.10, .021)): x, y = at(t); tape(x, y, a, L, .0042, lin, .0030, r)
    tape(-.010, -.166, .16, .022, .0036, lin, .0016, r)
    # label, glued by its four corners, and the fold of paper for loose seeds
    def card(x, y, w, h, a, mat, z=.0005, lift=.0004):
        v, f, uv = [], [], []; n = 24
        for j in range(n + 1):
            for i in range(n + 1): p, q = i / n - .5, j / n - .5; c, s_ = math.cos(a), math.sin(a); X, Y = p * w, q * h; v.append((x + c * X - s_ * Y, y + s_ * X + c * Y, z + lift * (1 - (2 * p) ** 6) * (1 - (2 * q) ** 6) * .4 + .0006 * max(0, p + q - .72))); uv.append((i / n, j / n))
        for j in range(n):
            for i in range(n): k = j * (n + 1) + i; f.append((k, k + 1, k + n + 2, k + n + 1))
        return mesh('card', v, f, uv, mat, .00012)
    card(.071, -.157, .106, .058, .006, label)
    fold = paper_mat('packet', (.60, .525, .37), 1., 1.6); card(-.094, -.150, .052, .066, -.05, fold, .0005, .0009); card(-.0945, -.134, .053, .030, -.05, fold, .0012, .0008); card(-.093, -.176, .052, .017, -.05, fold, .0012, .0006)
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'agrostemma.glb')); seed = [o for o in bpy.data.objects if o not in before and o.type == 'MESH'][0]; seed.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .5
    for i, (x, y) in enumerate(((-.0585, -.1525), (-.0535, -.1610), (-.0600, -.1665), (-.0490, -.1490), (-.0555, -.1745), (-.0440, -.1660))):
        o = seed if not i else seed.copy(); 
        if i: bpy.context.collection.objects.link(o)
        o.parent = None; o.rotation_mode = 'XYZ'; o.scale = [.001] * 3; o.location = (x, y, .0013); o.rotation_euler = (r.uniform(-.5, .5), r.uniform(-.5, .5), r.uniform(0, 6))
    # a strip of printed scale, so nobody has to trust the camera
    rule = paper_mat('rule', (.80, .77, .64), .5, .6); card(-.121, .085, .011, .102, 0, rule, .0004, .0002); ink, t, b = material('ink'); b.inputs['Base Color'].default_value = (.02, .025, .022, 1); b.inputs['Roughness'].default_value = .7
    for i in range(101):
        l = .0062 if i % 10 == 0 else .0042 if i % 5 == 0 else .0026; y = .035 + i * .001; bpy.ops.mesh.primitive_plane_add(size=1, location=(-.1163 - l / 2, y, .00088)); o = bpy.context.object; o.scale = (l, .00013 if i % 10 else .00022, 1); o.data.materials.append(ink)
    return W, H


def light(loc, to, e, sx, sy, c):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.energy = e; l.size = sx; l.size_y = sy; l.color = c; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (V3(to) - o.location).to_track_quat('-Z', 'Y').to_euler()


def main(draft):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'; s.cycles.samples = 24 if draft else 72; s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.render.film_transparent = True; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .35; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.72, .84, .88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
    W, H = sheet_scene(draft)
    light((-.62, .50, .92), (0, 0, 0), 17, .26, .20, (1, .97, .915)); light((.8, -.2, .6), (0, 0, 0), 2.2, .5, .7, (.82, .93, 1))
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = H * 1.012; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); o.location = (0, 0, 1); s.camera = o
    s.render.resolution_x, s.render.resolution_y = 1660, 2420; s.render.resolution_percentage = 38 if draft else 100; s.render.filepath = os.path.join(OUT, 'herbarium.png'); bpy.ops.render.render(write_still=True); print('SHOT herbarium', flush=True)


if __name__ == '__main__':
    A = sys.argv[sys.argv.index('--') + 1:]; main('draft' in A)
