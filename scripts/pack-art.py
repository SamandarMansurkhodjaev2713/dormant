"""Turns the renders in .work/art into what the page loads.
python scripts/pack-art.py [name ...], with the Python that comes inside Blender: it has numpy and OpenImageIO.
Layers of the drawer are cut to their edges, and src/content/layers.json remembers where each one sat."""
import json, os, re, sys
import numpy as np
import OpenImageIO as oiio

HERE = os.path.dirname(os.path.abspath(__file__))
FROM = os.path.join(HERE, "..", ".work", "art")
TO = os.path.join(HERE, "..", "public", "img")
BOXES = os.path.join(HERE, "..", "src", "content", "layers.json")

LAYER = re.compile(r"^(packet\d|inside|front)(-[wt])?$")
# the last screen: plates of one photograph. Every tray takes the same place, whatever lies in it
PLATE = {"keep-front": (.31, .49, .69, .88), "keep-lamp": (.31, .49, .69, .88), "keep-tray": (.31, .22, .69, .66)}
FADED = re.compile(r"^se(al|ed)")
RULES = (  # name, widest side of the finished picture, quality
    (r"^keep-(front|lamp|tray)", 2350, 88), (r"^keep-", 2200, 76), (r"^aisle$", 2200, 72), (r"^herbarium", 1900, 80), (r"^ajar", 1000, 82),
    (r"^seal", 336, 84), (r"^seed", 720, 84), (r"-t$", 1080, 80), (r"", 2000, 80),
)


def rule(name):
    return next((w, q) for r, w, q in RULES if re.search(r, name))


def pack(name, boxes):
    pixels = oiio.ImageBuf(os.path.join(FROM, name + ".png")).get_pixels(oiio.FLOAT)
    h, w = pixels.shape[:2]
    x0, y0, x1, y1 = 0, 0, w, h
    if name == "keep-wall-lit":
        return shade(pixels)
    plate = "-".join(name.split("-")[:2])
    if plate in PLATE:
        l, t, rr, bb = PLATE[plate]
        x0, x1, y0, y1 = round(l * w), round(rr * w), round(t * h), round(bb * h)
        boxes[plate] = [round(v * 100, 3) for v in (l, t * h / w, rr - l, (bb - t) * h / w)]
    if LAYER.match(name) and pixels.shape[2] == 4:
        solid = pixels[..., 3] > 6 / 255
        ys, xs = np.where(solid.any(1))[0], np.where(solid.any(0))[0]
        x0, x1, y0, y1 = int(xs[0]), int(xs[-1]) + 1, int(ys[0]), int(ys[-1]) + 1
        boxes[name] = [round(v / w * 100, 2) for v in (x0, y0, x1 - x0, y1 - y0)]
    cut = np.ascontiguousarray(pixels[y0:y1, x0:x1])
    if plate == "keep-tray":
        # the back of a drawer is dark, not black: cold air stands in it, and flat black breaks into steps when packed
        lit = cut[..., :3].mean(-1, keepdims=True)
        deep = np.clip(1 - lit / .2, 0, 1)
        grain = np.random.default_rng(4).normal(0, .004, lit.shape).astype(np.float32)
        grey = (lit + .042 * deep ** 2 + grain * deep) * np.array((.93, 1.03, 1.01), np.float32)
        haze = (grey - cut[..., :3]) * deep
        cut = np.concatenate([cut[..., :3] + haze * cut[..., 3:4], cut[..., 3:4]], -1).astype(np.float32)
    if FADED.match(name):
        # the shadow has to die before the edge of the picture does, and in a round pool, not in a box
        y, x = (np.linspace(-1, 1, n, dtype=np.float32) for n in cut.shape[:2])
        far = np.clip((1 - np.hypot(x[None, :], y[:, None])) / 0.42, 0, 1)
        far = far * far * (3 - 2 * far)
        solid = np.clip((cut[..., 3] - 0.86) / 0.12, 0, 1)
        haze = np.clip((cut[..., 3] - 0.012) / 0.05, 0, 1)
        cut = cut * np.maximum(far * haze, solid)[..., None].astype(np.float32)
    if np.min(cut[..., 3]) > 0.999 if cut.shape[2] == 4 else False:
        cut = np.ascontiguousarray(cut[..., :3])
    widest, quality = rule(name)
    k = min(1, widest / w)
    save(cut, name, k, quality)
    # what the light falls on is looked at from near, so a phone gets it in full
    if name.startswith("keep-") and plate not in ("keep-front", "keep-lamp"):
        save(cut, name + "-s", k * .6, quality - 6)
    print(name, boxes.get(plate if plate in PLATE else name, ""))


def shade(lit):
    """What the open drawer takes from the light on the wall: the same wall with and without it, as one soft shadow."""
    wall = oiio.ImageBuf(os.path.join(FROM, "keep-wall.png")).get_pixels(oiio.FLOAT)
    light = lambda p: np.maximum(p[..., :3] @ np.array([.3, .55, .15], np.float32), .004)
    left = np.clip(light(lit) / light(wall), .05, 1)
    dark = np.zeros((*left.shape, 4), np.float32)
    dark[..., 3] = 1 - left
    dark[..., :3] = np.array([.02, .028, .03], np.float32) * dark[..., 3:]
    save(dark, "keep-shade", 900 / dark.shape[1], 70)
    save(dark, "keep-shade-s", 480 / dark.shape[1], 66)
    print("keep-shade")


def save(cut, name, k, quality):
    size = (max(1, round(cut.shape[1] * k)), max(1, round(cut.shape[0] * k)))
    buf = oiio.ImageBuf(oiio.ImageSpec(cut.shape[1], cut.shape[0], cut.shape[2], oiio.FLOAT))
    buf.set_pixels(oiio.ROI(), cut)
    small = oiio.ImageBufAlgo.resize(buf, filtername="lanczos3", roi=oiio.ROI(0, size[0], 0, size[1], 0, 1, 0, cut.shape[2]))
    out = oiio.ImageSpec(size[0], size[1], cut.shape[2], oiio.UINT8)
    out.attribute("Compression", f"webp:{quality}")
    path = os.path.join(TO, name + ".webp")
    writer = oiio.ImageOutput.create(path)
    writer.open(path, out)
    writer.write_image(np.clip(small.get_pixels(oiio.FLOAT), 0, 1))
    writer.close()
    print(name, size, os.path.getsize(path) // 1024, "KB")


wanted = sys.argv[1:]
boxes = json.load(open(BOXES))
for file in sorted(os.listdir(FROM)):
    name = file[:-4]
    if file.endswith(".png") and (not wanted or name in wanted):
        pack(name, boxes)
json.dump(boxes, open(BOXES, "w"), indent=2)
open(BOXES, "a").write("\n")
