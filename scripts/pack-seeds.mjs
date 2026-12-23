// Quantises and compresses the raw seeds from Blender: node scripts/pack-seeds.mjs
// One small file per seed: positions int16, normals int8, colour with its cavity shading uint8, all meshopt.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const read = (file) => {
  const b = readFileSync(file);
  const n = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + n));
  const bin = b.subarray(28 + n);
  const view = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    const Type = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    const from = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const bytes = bin.buffer.slice(from, from + a.count * size * Type.BYTES_PER_ELEMENT);
    return new Type(bytes);
  };
  const p = json.meshes[0].primitives[0];
  return {
    position: view(p.attributes.POSITION),
    normal: view(p.attributes.NORMAL),
    color: view(p.attributes.COLOR_0),
    index: new Uint32Array(view(p.indices)),
    roughness: json.materials[0].pbrMetallicRoughness.roughnessFactor,
  };
};

const pack = (m, target) => {
  let index = m.index;
  if (target) [index] = MeshoptSimplifier.simplify(index, m.position, 3, target, 0.02);
  const [remap, count] = MeshoptEncoder.reorderMesh(index.slice(), true, true);
  const reach = m.position.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  const position = new Int16Array(count * 4);
  const normal = new Int8Array(count * 4);
  const color = new Uint8Array(count * 4);
  const order = index.map((i) => remap[i]);
  remap.forEach((to, from) => {
    if (to === 0xffffffff) return;
    for (let k = 0; k < 3; k++) {
      position[to * 4 + k] = Math.round((m.position[from * 3 + k] / reach) * 32767);
      normal[to * 4 + k] = Math.round(m.normal[from * 3 + k] * 127);
      // square root keeps the dark coats from banding in eight bits
      color[to * 4 + k] = Math.round(Math.sqrt(m.color[from * 4 + k] / 65535) * 255);
    }
    color[to * 4 + 3] = Math.round((m.color[from * 4 + 3] / 65535) * 255);
  });
  const bytes = (a) => new Uint8Array(a.buffer);
  const parts = [
    MeshoptEncoder.encodeVertexBuffer(bytes(position), count, 8),
    MeshoptEncoder.encodeVertexBuffer(bytes(normal), count, 4),
    MeshoptEncoder.encodeVertexBuffer(bytes(color), count, 4),
    MeshoptEncoder.encodeIndexBuffer(
      new Uint8Array(new Uint32Array(order).buffer),
      order.length,
      4,
    ),
  ];
  // header: vertices, indices, reach in mm, roughness, then the length of each part
  const head = new DataView(new ArrayBuffer(32));
  head.setUint32(0, count, true);
  head.setUint32(4, order.length, true);
  head.setFloat32(8, reach, true);
  head.setFloat32(12, m.roughness, true);
  parts.forEach((p, i) => head.setUint32(16 + i * 4, p.length, true));
  return Buffer.concat([Buffer.from(head.buffer), ...parts]);
};

for (const file of readdirSync('art').filter((f) => f.endsWith('.glb'))) {
  const mesh = read(`art/${file}`);
  const name = file.replace('.glb', '');
  const full = pack(mesh, 0);
  const light = pack(mesh, 96_000);
  writeFileSync(`public/models/${name}.seed`, full);
  writeFileSync(`public/models/${name}-s.seed`, light);
  console.log(name, Math.round(full.length / 1024), Math.round(light.length / 1024), 'KB');
}
