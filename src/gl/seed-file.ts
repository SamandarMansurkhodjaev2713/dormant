import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { SeedName } from '../content/accessions';

export interface SeedData {
  readonly name: SeedName;
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly color: Uint8Array<ArrayBuffer>;
  readonly index: Uint32Array<ArrayBuffer>;
  /** Half of the longest side, mm. */
  readonly reach: number;
  readonly roughness: number;
}

/** Reads the file written by scripts/pack-seeds.mjs. */
export async function readSeed(root: string, name: SeedName, light: boolean): Promise<SeedData> {
  const at = `${root}models/${name}${light ? '-s' : ''}.seed`;
  let answer = await fetch(at);
  // a server that stumbles is asked once more
  if (answer.status >= 500) {
    await new Promise((done) => setTimeout(done, 800));
    answer = await fetch(at);
  }
  if (!answer.ok) throw new Error(`seed ${name}: ${answer.status}`);
  const buffer = await answer.arrayBuffer();
  await MeshoptDecoder.ready;
  const head = new DataView(buffer, 0, 32);
  const vertices = head.getUint32(0, true);
  const indices = head.getUint32(4, true);
  let offset = 32;
  const part = (
    i: number,
    count: number,
    size: number,
    mode: 'ATTRIBUTES' | 'TRIANGLES',
  ): Uint8Array<ArrayBuffer> => {
    const length = head.getUint32(16 + i * 4, true);
    const out = new Uint8Array(count * size);
    MeshoptDecoder.decodeGltfBuffer(out, count, size, new Uint8Array(buffer, offset, length), mode);
    offset += length;
    return out;
  };
  return {
    name,
    position: new Int16Array(part(0, vertices, 8, 'ATTRIBUTES').buffer),
    normal: new Int8Array(part(1, vertices, 4, 'ATTRIBUTES').buffer),
    color: part(2, vertices, 4, 'ATTRIBUTES'),
    index: new Uint32Array(part(3, indices, 4, 'TRIANGLES').buffer),
    reach: head.getFloat32(8, true),
    roughness: head.getFloat32(12, true),
  };
}
