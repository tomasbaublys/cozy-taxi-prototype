import * as THREE from 'three';

const SUN_OFFSET = new THREE.Vector3(-14, 26, -10);

/** Warm late-afternoon key light with soft shadows that follow the player. */
export class Lighting {
  readonly sun: THREE.DirectionalLight;

  constructor(scene: THREE.Scene) {
    scene.background = new THREE.Color(0xf4d9b8);
    scene.fog = new THREE.Fog(0xf4d9b8, 45, 95);

    scene.add(new THREE.HemisphereLight(0xfff0d6, 0xb08866, 1.35));

    this.sun = new THREE.DirectionalLight(0xffd9a6, 2.6);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = -22; cam.right = 22; cam.top = 22; cam.bottom = -22;
    cam.near = 1; cam.far = 80;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 4;
    scene.add(this.sun, this.sun.target);
  }

  follow(target: THREE.Vector3): void {
    // Snap to shadow-map texels to avoid shimmering as the camera moves.
    const texel = 44 / 1024;
    const x = Math.round(target.x / texel) * texel;
    const z = Math.round(target.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + SUN_OFFSET.x, SUN_OFFSET.y, z + SUN_OFFSET.z);
  }
}
