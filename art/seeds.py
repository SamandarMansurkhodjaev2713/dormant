"""Twelve seeds as they look under a stereo microscope. Relief is real geometry, 1 unit = 1 mm.
blender -b -P seeds.py -- [sheet] [export]"""
import bpy, math, os, sys, time
import numpy as np
from mathutils import Vector, kdtree
HERE = os.path.dirname(os.path.abspath(__file__)); A = sys.argv[sys.argv.index('--') + 1:]; t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
C = lambda h: np.array([(lambda x: x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)])
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
nrm = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def ico(n):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=n, radius=1); o = bpy.context.object; me = o.data
    v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); f = np.empty(len(me.polygons) * 3, 'i'); me.polygons.foreach_get('vertices', f); bpy.data.objects.remove(o)
    return nrm(v.reshape(-1, 3).astype('d')), f.reshape(-1, 3)


D, F = ico(7)


def noise(p, s=1., o=5, seed=0):
    r = np.random.default_rng(seed); t = np.zeros(len(p)); a = 1.
    for k in range(o):
        for _ in range(5): d = nrm(r.normal(0, 1, 3)); t += a * np.sin(p @ d * s * 2 ** k * r.uniform(.7, 1.4) + r.uniform(0, 6.28)) / 5
        a *= .55
    return t


def rows(n, jitter=.10, seed=1, stretch=1.):
    """Points in staggered rings round the hilum (-Y), the way testa cells are laid down."""
    r = np.random.default_rng(seed); P = []
    for i in range(1, n):
        la = math.pi * i / n; m = max(3, round(2 * n * math.sin(la) / stretch))
        for j in range(m): q = 6.2832 * (j + .5 * (i % 2)) / m + r.normal(0, jitter) / m * 3; l = la + r.normal(0, jitter) / n; P.append((math.sin(l) * math.cos(q), -math.cos(l), math.sin(l) * math.sin(q)))
    return np.array(P)


def near(P, k=2):
    t = kdtree.KDTree(len(P)); [t.insert(p, i) for i, p in enumerate(P)]; t.balance(); d = np.empty((len(D), k))
    for i, q in enumerate(D):
        for j, h in enumerate(t.find_n(q, k)): d[i, j] = h[2]
    return d


def kidney(rx, ry, rz, notch, w):
    """Notch at -Y, where the seed was attached."""
    p = D * np.array([rx, ry, rz]); k = np.exp(-((D[:, 0] / w) ** 2)) * sm(.2, 1., -D[:, 1]); p[:, 1] += notch * ry * k; p[:, 2] *= 1 - .25 * k
    return p


def normals(p):
    n = np.zeros_like(p); fn = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]])
    for i in range(3): np.add.at(n, F[:, i], fn)
    return nrm(n)


mix = lambda a, b, t: a + (b - a) * np.asarray(t)[:, None]
extra = {}


def agrostemma():
    p = kidney(1.75, 1.55, 1.15, .42, .42); d = near(rows(15, .12)); h = np.clip(1 - d[:, 0] / .115, 0, 1); q = p + normals(p) * (.20 * h ** .85 * (1 - .15 * h) + .012 * noise(p, 14, 3))[:, None]
    return q, mix(C('#0f0c0b'), C('#4a3a30'), .75 * h ** 2 + .1), .42
def papaver():
    p = kidney(.46, .40, .30, .34, .45) * 3.2; d = near(rows(13, .16, 4, 1.35)); e = d[:, 1] - d[:, 0]; w = np.exp(-(e / .032) ** 2); q = p + normals(p) * (.085 * w + .010 * noise(p, 16, 3))[:, None]
    return q, mix(C('#3a3436'), C('#8f8680'), w * .9), .62
def lathyrus():
    p = D * 1.; pl = [((0, 0, 1), .56), ((0, 0, -1), .56), ((.85, .5, .1), .92), ((-.8, .6, -.1), .90), ((.1, -1, .05), .80), ((.95, -.35, -.1), .95), ((-.9, -.5, .15), .94), ((.1, 1, .1), .74)]
    s = np.stack([D @ nrm(np.array(n)) / d for n, d in pl], 1); r = 1 / (np.sum(np.clip(s, 0, None) ** 9, 1) ** (1 / 9)); p = D * r[:, None] * 2.9; q = p + normals(p) * (.045 * noise(p, 1.1, 4, 2) + .006 * noise(p, 14, 3))[:, None]
    m = sm(.15, .55, noise(p, 1.9, 5, 9)); hil = np.exp(-(((p - np.array([.3, -2.2, .2])) / np.array([.55, .5, .24])) ** 2).sum(1) ** 2); q -= normals(p) * (.10 * hil)[:, None]
    c = mix(C('#b8a27a'), C('#6e4e30'), m * .75); return q, mix(c, C('#efe2c4'), hil), .5
def triticum():
    t = D[:, 1]; w = (1 - np.abs(t) ** 2.6) ** .5; a = np.arctan2(D[:, 2], D[:, 0]); r = 1.12 * np.clip(w, 0, 1); p = np.stack([np.cos(a) * r, t * 3.7, np.sin(a) * r * 1.05], 1); p[:, 2] += .22 * (t ** 2)
    cr = np.exp(-(np.abs(np.angle(np.exp(1j * (a + math.pi / 2)))) / .16) ** 2) * sm(0, .5, w); p[:, 2] += cr * .62; em = np.exp(-(((t + .80) / .16) ** 2 + (np.angle(np.exp(1j * (a - math.pi / 2))) / .55) ** 2)); p[:, 2] += .16 * em - .08 * np.exp(-(((t + .60) / .05) ** 2 + (np.angle(np.exp(1j * (a - math.pi / 2))) / .7) ** 2))
    q = p + normals(p) * (.014 * np.sin(a * 46 + noise(p, 1.2, 2) * 2) * w + .035 * noise(p, 1.6, 4, 5))[:, None]; r = np.random.default_rng(2); n = 260; b = r.normal(0, 1, (n, 3)) * np.array([.30, 0, .30]); b = b + np.array([0, 3.52, .20]); b[:, 1] -= .8 * (b[:, 0] ** 2 + (b[:, 2] - .2) ** 2); extra['triticum'] = (b, nrm(np.c_[b[:, 0] * 1.2, np.full(n, .9), (b[:, 2] - .2) * 1.2] + r.normal(0, .16, (n, 3))), r.uniform(.35, .75, n), .010, '#d8c8a0')
    return q, mix(mix(C('#9a6a34'), C('#c89a5c'), sm(-.6, .6, noise(p, 2.2, 5, 3))), C('#4a2c14'), np.clip(cr * .9 + .35 * em, 0, 1)), .48
def campanula():
    p = D * np.array([.95, 1.45, .62]); a = np.arctan2(D[:, 2], D[:, 0]); q = p + normals(p) * (.014 * np.sin(a * 34 + 1.5 * noise(p, 2, 3)) * sm(0, .5, 1 - np.abs(D[:, 1])) + .02 * noise(p, 2.2, 3, 7))[:, None]; q *= 1.45
    return q, mix(C('#a8602a'), C('#5a2c10'), sm(.3, 1., np.abs(D[:, 1])) * .8), .22
def adonis():
    p = D * np.array([1.25, 1.65, 1.05]); p[:, 0] += .30 * sm(.1, 1, D[:, 1]) ** 2; bk = np.exp(-((D - nrm(np.array([.55, .85, 0]))) ** 2).sum(1) / .035); p += nrm(np.array([.75, .75, 0])) * (1.05 * bk)[:, None]; d = near(rows(9, .34, 8, 1.1)); e = d[:, 1] - d[:, 0]; w = np.exp(-(e / .05) ** 2)
    q = p + normals(p) * (.15 * w * (1 - bk) + .04 * noise(p, 3, 4, 4))[:, None]; return q, mix(C('#5e6038'), C('#b4ae7c'), w * .8), .7
def linum():
    t = D[:, 1]; p = D * np.array([1.18, 2.35, .52]); p[:, 0] *= 1 - .34 * sm(-.1, 1., t); hk = sm(.72, 1., t); p[:, 0] += .34 * hk ** 2; q = p + normals(p) * (.010 * noise(p, 4, 4, 2) + .0035 * noise(p, 22, 2))[:, None]; rim = np.exp(-(D[:, 2] / .16) ** 2)
    return q, mix(C('#7a3e18'), C('#a86a34'), rim * .7), .14
def centaurea():
    t = D[:, 1]; w = (1 - np.abs(t) ** 3.2) ** .5; a = np.arctan2(D[:, 2], D[:, 0]); p = np.stack([np.cos(a) * w * .82, t * 1.75, np.sin(a) * w * .60], 1); nt = np.exp(-(((t + .78) / .15) ** 2 + (np.angle(np.exp(1j * (a - .2))) / .6) ** 2)); p[:, 0] -= .34 * nt; q = p + normals(p) * (.010 * np.sin(a * 22) + .012 * noise(p, 5, 3))[:, None]
    r = np.random.default_rng(5); n = 210; ph = r.uniform(0, 6.283, n); rr = r.uniform(.40, .62, n); b = np.stack([np.cos(ph) * rr, np.full(n, 1.62), np.sin(ph) * rr * .75], 1); extra['centaurea'] = (b, nrm(np.stack([np.cos(ph) * .55, np.full(n, 1.), np.sin(ph) * .5], 1) + r.normal(0, .10, (n, 3))), np.where(rr > .5, r.uniform(1.1, 2.1, n), r.uniform(.6, 1.2, n)), .020, '#a8622e')
    return q, mix(C('#8e9298'), C('#d8d6cc'), sm(-.5, .5, noise(p * np.array([3, .5, 3]), 2.5, 3))), .30
def faba():
    p = kidney(3.6, 2.7, 1.5, .12, .55); q = p + normals(p) * (.07 * noise(p, .8, 4, 6) + .006 * noise(p, 7, 4))[:, None]; hil = np.exp(-(((p - np.array([0, -2.36, 0])) / np.array([1.25, .8, .34])) ** 2).sum(1) ** 3); q -= normals(p) * (.14 * hil)[:, None]
    return q, mix(mix(C('#8a4a34'), C('#b07a52'), sm(-.5, .6, noise(p, .9, 5, 2))), C('#0c0908'), hil), .33
def silene():
    p = kidney(.80, .68, .52, .40, .42) * 2.3; d = near(rows(13, .06, 3, 1.25)); h = np.sqrt(np.clip(1 - (d[:, 0] / .125) ** 2, 0, 1)); q = p + normals(p) * (.095 * h + .006 * noise(p, 18, 3))[:, None]; return q, mix(C('#4a4442'), C('#9a9088'), h * .85), .55
def fagopyrum():
    t = D[:, 1]; a = np.arctan2(D[:, 2], D[:, 0]); k = np.cos(np.mod(a, 2 * math.pi / 3) - math.pi / 3); R = .5 / np.maximum(k, .5) * 1.; R = R * (1 - .06 * np.cos(np.mod(a, 2 * math.pi / 3) * 3 - math.pi)); w = np.clip((1 - np.clip((t + .38) / 1.38, 0, None) ** 1.7 - (((-.38 - t) / .62) ** 2) * (t <= -.38)), 0, 1) ** .72; p = np.stack([np.cos(a) * R * w * 2.35, t * 2.75, np.sin(a) * R * w * 2.35], 1)
    q = p + normals(p) * (.020 * noise(p * np.array([1, .35, 1]), 5, 4, 3) + .05 * noise(p, 1.1, 3, 4))[:, None]; ed = sm(.86, 1., R); return q, mix(mix(C('#33241c'), C('#6a4c34'), sm(-.6, .8, noise(p, 1.6, 5))), C('#a08058'), ed * .55), .5
def malva():
    p = kidney(1.35, 1.25, .60, .55, .34) * 1.35; r = np.hypot(p[:, 0], p[:, 1] + .3); a = np.arctan2(p[:, 0], p[:, 1] + .3); rim = sm(.42, .1, np.abs(D[:, 2])); q = p + normals(p) * (.055 * np.sin(a * 24) * rim * sm(-.9, -.3, D[:, 1]) - .16 * np.exp(-(r / .7) ** 2) + .018 * noise(p, 6, 4))[:, None]
    rg = np.random.default_rng(3); k = rg.choice(np.where((rim > .6) & (D[:, 1] > -.55))[0], 900); nn = normals(p)[k]; extra['malva'] = (q[k], nrm(nn + rg.normal(0, .25, (900, 3))), rg.uniform(.22, .48, 900), .009, '#c8baa0'); return q, mix(C('#2a201a'), C('#6a5442'), sm(-.5, .8, noise(p, 3, 4))), .6


ORDER = ['agrostemma', 'papaver', 'lathyrus', 'triticum', 'campanula', 'adonis', 'linum', 'centaurea', 'faba', 'silene', 'fagopyrum', 'malva']


def build(name):
    q, c, rough = globals()[name](); q = q - (q.max(0) + q.min(0)) / 2; V, FF, CC = q, F, c
    n = normals(q); lap = np.zeros(len(q)); cnt = np.zeros(len(q))   # cheap cavity shading, kept in alpha
    for a, b in ((0, 1), (1, 2), (2, 0)):
        d = ((q[F[:, b]] - q[F[:, a]]) * n[F[:, a]]).sum(1) / (np.linalg.norm(q[F[:, b]] - q[F[:, a]], axis=1) + 1e-9); np.add.at(lap, F[:, a], d); np.add.at(cnt, F[:, a], 1)
    ao = np.clip(1 - 1.6 * np.clip(lap / np.maximum(cnt, 1), 0, .6), .15, 1)
    me = bpy.data.meshes.new(name); V, FF, CC, AO = [V], [FF], [CC], [ao]
    if name in extra:
        b, d, L, r, col = extra[name]; off = (globals()[name]()[0]); b = b - (off.max(0) + off.min(0)) / 2; k = len(b); s = nrm(np.cross(d, np.array([.3, .2, 1.]))); u = np.cross(d, s); base = len(q)
        rings = [(0, 1), (.5, .8), (1, .15)]; P = np.stack([b + d * (L * t)[:, None] + (s * math.cos(g) + u * math.sin(g)) * r * w + np.array([0, -.02, 0]) * t for t, w in rings for g in (0, 2.094, 4.189)], 1).reshape(-1, 3); f = []
        for z in (0, 3):
            for g in range(3): h = (g + 1) % 3; f += [(z + g, z + h, z + 3 + h), (z + g, z + 3 + h, z + 3 + g)]
        V.append(P); FF.append((np.array(f)[None] + np.arange(k)[:, None, None] * 9 + base).reshape(-1, 3)); CC.append(np.repeat(C(col)[None], len(P), 0)); AO.append(np.ones(len(P)))
    V, FF, CC, AO = np.concatenate(V), np.concatenate(FF), np.concatenate(CC), np.concatenate(AO); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype('f').ravel()); me.loops.add(FF.size); me.loops.foreach_set('vertex_index', FF.astype('i').ravel()); me.polygons.add(len(FF)); me.polygons.foreach_set('loop_start', np.arange(0, FF.size, 3)); me.update(calc_edges=True)
    me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[CC * (.45 + .55 * AO[:, None]), AO].astype('f').ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(FF), bool)); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'Color'; nt.links.new(at.outputs['Color'], b.inputs['Base Color']); me.materials.append(m); return o, float(np.abs(q).max())


obs = []
for i, n in enumerate(ORDER):
    o, r = build(n); obs.append((o, r)); print(n, 'half size mm', round(r, 2), len(o.data.vertices), flush=True)
    if 'export' in A:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.export_scene.gltf(filepath=HERE + '/' + n + '.glb', use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True)
if 'sheet' in A:
    for i, (o, r) in enumerate(obs): o.scale = [1.0 / r] * 3; o.location = ((i % 4) * 2.5, 0, -(i // 4) * 2.5); o.rotation_euler = (math.radians(78), math.radians(14), math.radians(-24))
    S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    S.cycles.device = 'GPU'; S.cycles.samples = 48; S.cycles.use_denoising = True; W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.75, .82, .86, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .30
    for loc, e, s in (((-6, -5, 7), 1100, 2.2), ((13, -3, -2), 240, 4), ((3.7, 6, -2), 200, 5)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s; q = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(q); q.location = loc; q.rotation_euler = (Vector((3.75, 0, -2.5)) - q.location).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 10.4; q = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(q); q.location = (3.75, -20, -2.5); q.rotation_euler = (math.pi / 2, 0, 0); S.camera = q; S.render.resolution_x, S.render.resolution_y = 1600, 1200; S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .4; S.render.image_settings.file_format = 'JPEG'; S.render.filepath = HERE + '/look.jpg'; bpy.ops.render.render(write_still=True)
print('DONE', round(time.time() - t0, 1))
