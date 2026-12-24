import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type IUniform,
  type Texture,
} from 'three';
import type { SeedData } from './seed-file';

/** The same number for the same place every time, so the frost does not change between visits. */
function dice(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Hoarfrost: needles of ice standing on the raised parts of the coat, in small sheaves, each one a pyramid
 * of three faces. A needle remembers where it is rooted and melts back into that point.
 */
function needles(seed: SeedData, sheaves: number): BufferGeometry {
  const { position, normal, color } = seed;
  const total = position.length / 4;
  const place: number[] = [];
  const root: number[] = [];
  const out = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  const at = new Vector3();
  const tip = new Vector3();
  const over = new Vector3();
  const corner = [new Vector3(), new Vector3(), new Vector3()] as const;
  const stride = Math.max(1, Math.floor(total / (sheaves * 4)));
  for (let v = 0; v < total; v += stride) {
    const raised = (color[v * 4 + 3] ?? 0) / 255;
    at.fromArray(position, v * 4).divideScalar(32767);
    // frost comes in drifts, thicker on what faces the cold air above
    const drift =
      Math.sin(at.x * 5.1 + 1) * Math.sin(at.y * 6.3 + 2) * Math.sin(at.z * 5.7 + 4) * 0.5 + 0.5;
    if (raised < 0.55 || dice(v) > (raised - 0.4) * (0.35 + drift)) continue;
    out.fromArray(normal, v * 4).normalize();
    for (let k = 0; k < 4; k++) {
      const r = (n: number): number => dice(v * 7 + k * 31 + n) - 0.5;
      up.set(out.x + r(1) * 1.5, out.y + r(2) * 1.5, out.z + r(3) * 1.5).normalize();
      side
        .set(-up.y, up.x + 0.01, 0.3)
        .cross(up)
        .normalize();
      const long = (0.013 + 0.05 * dice(v + k * 13) ** 3) * (0.6 + 0.8 * drift);
      const wide = 0.0034 + long * 0.045;
      tip.copy(at).addScaledVector(up, long);
      over.crossVectors(up, side);
      const foot = (i: 0 | 1 | 2): Vector3 => {
        const turn = (i * Math.PI * 2) / 3;
        return corner[i]
          .copy(at)
          .addScaledVector(out, -0.006)
          .addScaledVector(side, Math.cos(turn) * wide)
          .addScaledVector(over, Math.sin(turn) * wide);
      };
      const ring = [foot(0), foot(1), foot(2)];
      for (let i = 0; i < 3; i++)
        for (const p of [ring[i], ring[(i + 1) % 3], tip]) {
          if (!p) continue;
          place.push(p.x, p.y, p.z);
          root.push(at.x, at.y, at.z);
        }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(place), 3));
  g.setAttribute('aRoot', new BufferAttribute(new Float32Array(root), 3));
  g.computeVertexNormals();
  return g;
}

export class Frost {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor(env: Texture, melt: Record<string, IUniform>) {
    const ice = new MeshStandardMaterial({
      color: 0xe9f3f7,
      roughness: 0.28,
      envMap: env,
      envMapIntensity: 1.1,
      // ice is lit from inside by whatever stands around it
      emissive: 0x9fb4bd,
      emissiveIntensity: 0.34,
    });
    ice.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, melt);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 aRoot; uniform float uRime; uniform vec4 uHandAt;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
float far = distance((modelMatrix * vec4(aRoot, 1.)).xy, uHandAt.xy) + sin(dot(aRoot, vec3(41., 67., 53.))) * .18;
float grown = smoothstep(uHandAt.z - .3, uHandAt.z + .3, far) * uRime;
transformed = mix(aRoot, transformed, grown);`,
        );
    };
    this.mesh = new Mesh(new BufferGeometry(), ice);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  grow(seed: SeedData, sheaves: number): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = needles(seed, sheaves);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
