import { draw } from '../drawing/plant';
import type { Answer, Order } from './nursery';
import { needles } from './needles';
import { readSeed } from './seed-file';

addEventListener('message', (e: MessageEvent<Order>) => {
  const { key, a, root, light } = e.data;
  readSeed(root, a.seed, light)
    .then((seed) => {
      const drawing = draw(a);
      const rime = needles(seed, light ? 2000 : 3600);
      postMessage({ key, plant: { seed, drawing, rime } } satisfies Answer, {
        transfer: [
          drawing.vertices.buffer,
          drawing.indices.buffer,
          seed.position.buffer,
          seed.normal.buffer,
          seed.color.buffer,
          seed.index.buffer,
          rime.position.buffer,
          rime.normal.buffer,
          rime.root.buffer,
        ],
      });
    })
    .catch((error: unknown) => postMessage({ key, error: String(error) } satisfies Answer));
});
