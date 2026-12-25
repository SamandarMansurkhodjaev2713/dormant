"""The seed as it is before its photograph has come: forty-four pixels wide, written into the page itself.

python scripts/far.py   (needs numpy and OpenImageIO, both come with Blender)
Reads public/img/pose-*-w.webp, writes src/content/far.json
"""

import base64
import glob
import json
import os
import re
import tempfile

import numpy as np
import OpenImageIO as oiio

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PAPER = np.array((211, 220, 213), np.float32) / 255
SIDE = 44

far = {}
for path in sorted(glob.glob(os.path.join(HERE, "public/img/pose-*-w.webp"))):
    name = re.search(r"pose-(\d+)-w", path).group(1)
    image = oiio.ImageBuf(path)
    pixels = image.get_pixels(oiio.FLOAT)
    alpha = pixels[..., 3:4]
    # transparent edges are already multiplied in, so the sheet only has to be added behind them
    flat = np.ascontiguousarray(pixels[..., :3] + PAPER * (1 - alpha)).astype(np.float32)
    buf = oiio.ImageBuf(oiio.ImageSpec(flat.shape[1], flat.shape[0], 3, oiio.FLOAT))
    buf.set_pixels(oiio.ROI(), flat)
    small = oiio.ImageBufAlgo.resize(buf, filtername="gaussian", roi=oiio.ROI(0, SIDE, 0, SIDE, 0, 1, 0, 3))
    spec = oiio.ImageSpec(SIDE, SIDE, 3, oiio.UINT8)
    spec.attribute("Compression", "webp:64")
    with tempfile.TemporaryDirectory() as box:
        to = os.path.join(box, "far.webp")
        out = oiio.ImageOutput.create(to)
        out.open(to, spec)
        out.write_image(np.clip(small.get_pixels(oiio.FLOAT), 0, 1))
        out.close()
        far[name] = base64.b64encode(open(to, "rb").read()).decode()

with open(os.path.join(HERE, "src/content/far.json"), "w") as f:
    json.dump(far, f, indent=2)
    f.write("\n")
print({k: len(v) for k, v in far.items()}, sum(len(v) for v in far.values()))
