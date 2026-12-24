import {
  BufferAttribute,
  BufferGeometry,
  type Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type IUniform,
  type Texture,
} from 'three';
import type { Rime } from './needles';

/** The ice on the frozen seed. The needles are cut on another thread, see needles.ts. */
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

  grow({ position, normal, root }: Rime): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(normal, 3));
    g.setAttribute('aRoot', new BufferAttribute(root, 3));
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  tips(count: number, placed: Matrix4): Vector3[] {
    const at = this.mesh.geometry.getAttribute('position');
    const middle = new Vector3().setFromMatrixPosition(placed);
    const lamp = new Vector3(-0.45, 0.5, 0.74);
    const out: Vector3[] = [];
    const total = Math.floor(at.count / 9);
    // the golden ratio walks over the whole coat before it comes near the same place again
    for (let i = 1; i < 900 && out.length < count && total; i++) {
      const p = new Vector3().fromBufferAttribute(
        at,
        Math.floor((i * 0.61803398875 * total) % total) * 9 + 2,
      );
      p.applyMatrix4(placed);
      if (p.clone().sub(middle).normalize().dot(lamp) > 0.5) out.push(p);
    }
    return out;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
