"""Draws the cold air that rolls off a frozen seed: python scripts/mist.py, with the Python inside Blender.
Curls of vapour are pulled through a slow whirl, so they have the torn edges of real mist and not of a blur."""
import os
import numpy as np
import OpenImageIO as oiio

W, H = 760, 420
q = np.random.default_rng(9)


def noise(x, y, n):
    grid = q.random((n + 1, n + 1)); grid[n], grid[:, n] = grid[0], grid[:, 0]; x, y = x % 1 * n, y % 1 * n; i, j = np.minimum(x.astype(int), n - 1), np.minimum(y.astype(int), n - 1); u, v = x - i, y - j
    u, v = u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10)
    return (grid[j, i] * (1 - u) + grid[j, i + 1] * u) * (1 - v) + (grid[j + 1, i] * (1 - u) + grid[j + 1, i + 1] * u) * v


def cloud(x, y, n, turns=5):
    return sum(noise(x + k * .17, y + k * .31, n * 2 ** k) * .5 ** (k + 1) for k in range(turns))


y, x = np.mgrid[0:H, 0:W].astype(float); x /= W; y /= H
a, b = cloud(x, y, 3) - .5, cloud(x, y, 3) - .5
u, v = x + a * .34, y * .55 + b * .30
c, d = cloud(u, v, 4) - .5, cloud(u, v, 4) - .5
body = cloud(u + c * .22, v + d * .22, 5, 6)
body = np.clip((body - .34) / .40, 0, 1) ** 1.3
# it is thickest in the middle, hangs low and thins out before the picture ends
far = np.hypot((x - .5) / .5, (y - .52) / .48); edge = np.clip((1 - far) / .62, 0, 1); edge = edge * edge * (3 - 2 * edge)
alpha = (body * edge * .82).astype(np.float32)
out = np.dstack([np.full((H, W), t, np.float32) * alpha for t in (.955, .985, .975)] + [alpha])
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'img', 'mist.webp')
spec = oiio.ImageSpec(W, H, 4, oiio.UINT8); spec.attribute('Compression', 'webp:52')
f = oiio.ImageOutput.create(path); f.open(path, spec); f.write_image(np.ascontiguousarray(out)); f.close()
print('mist', os.path.getsize(path) // 1024, 'KB', alpha.max())
dark = np.ascontiguousarray((out[..., :3] + np.array([.16, .13, .11], np.float32) * (1 - alpha[..., None])).astype(np.float32))
if os.environ.get('LOOK'): s = oiio.ImageSpec(W, H, 3, oiio.UINT8); g = oiio.ImageOutput.create(os.environ['LOOK']); g.open(os.environ['LOOK'], s); g.write_image(dark); g.close()
