import * as THREE from 'three';

const SUN_OFFSET = new THREE.Vector3(-17, 21, -12);

/** Warm late-afternoon key light with soft shadows that follow the player. */
export class Lighting {
  readonly sun: THREE.DirectionalLight;

  constructor(scene: THREE.Scene) {
    scene.background = new THREE.Color(0xf7cfa0);
    scene.fog = new THREE.Fog(0xf7cfa0, 75, 150);

    scene.add(new THREE.HemisphereLight(0xffe6c2, 0x8f7a52, 1.25));

    this.sun = new THREE.DirectionalLight(0xffc583, 2.9);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = -24; cam.right = 24; cam.top = 24; cam.bottom = -24;
    cam.near = 1; cam.far = 90;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 4;
    scene.add(this.sun, this.sun.target);
  }

  follow(target: THREE.Vector3): void {
    // Snap to shadow-map texels to avoid shimmering as the camera moves.
    const texel = 48 / 1024;
    const x = Math.round(target.x / texel) * texel;
    const z = Math.round(target.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + SUN_OFFSET.x, SUN_OFFSET.y, z + SUN_OFFSET.z);
  }
}
