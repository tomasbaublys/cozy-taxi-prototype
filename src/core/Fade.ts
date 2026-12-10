import * as THREE from 'three';
import { damp } from './MathUtils';
import { windify } from './Wind';

/** Opacity of something standing between the camera and the cab / player. */
const FADED = 0.28;

interface Entry {
  attr: THREE.InstancedBufferAttribute;
  boxes: THREE.Box3[];
}

/**
 * Screen-door (dithered) fade for instanced buildings and trees that hide the cab or player.
 * Stays an opaque material (Bayer-pattern discard), so there is no transparency sorting, and
 * shadows are unaffected.
 */
export class Fader {
  readonly material: THREE.MeshStandardMaterial;
  private readonly entries: Entry[] = [];
  private readonly ray = new THREE.Ray();
  private readonly hit = new THREE.Vector3();

  /** `wind`: plants also sway in the wind (see Wind.ts). */
  constructor(base: THREE.MeshStandardMaterial, wind = false) {
    const m = base.clone();
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;')
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if (vFade < 0.999) {
            const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
            ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
            if ((B[q.x + q.y * 4] + 0.5) / 16.0 > vFade) discard;
          }`,
        );
    };
    m.customProgramCacheKey = () => 'fade-dither';
    if (wind) windify(m, 'fade');
    this.material = m;
  }

  /** Track every instance of an InstancedMesh (matrices must be final). */
  add(mesh: THREE.InstancedMesh): void {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count).fill(1), 1);
    attr.setUsage(THREE.DynamicDrawUsage);
    mesh.geometry = mesh.geometry.clone(); // own attribute per mesh, shared vertex data
    mesh.geometry.setAttribute('aFade', attr);
    mesh.geometry.computeBoundingBox();
    const local = mesh.geometry.boundingBox ?? new THREE.Box3();
    const m = new THREE.Matrix4();
    const boxes: THREE.Box3[] = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      boxes.push(local.clone().applyMatrix4(m).applyMatrix4(mesh.matrixWorld));
    }
    this.entries.push({ attr, boxes });
  }

  /** Fade every instance whose box blocks the view of any target point. */
  update(dt: number, camera: THREE.Camera, targets: readonly THREE.Vector3[]): void {
    const cam = camera.position;
    for (const e of this.entries) {
      const arr = e.attr.array as Float32Array;
      let dirty = false;
      for (let i = 0; i < e.boxes.length; i++) {
        const box = e.boxes[i];
        if (!box) continue;
        let blocks = false;
        for (const t of targets) {
          this.ray.origin.copy(cam);
          this.ray.direction.copy(t).sub(cam);
          const len = this.ray.direction.length();
          this.ray.direction.divideScalar(len);
          if (this.ray.intersectBox(box, this.hit) && this.hit.distanceTo(cam) < len - 0.3) {
            blocks = true;
            break;
          }
        }
        const cur = arr[i] ?? 1;
        const next = damp(cur, blocks ? FADED : 1, blocks ? 10 : 5, dt);
        const v = Math.abs(next - 1) < 0.002 ? 1 : next;
        if (v !== cur) {
          arr[i] = v;
          dirty = true;
        }
      }
      if (dirty) e.attr.needsUpdate = true;
    }
  }
}
