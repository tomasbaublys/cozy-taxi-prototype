import * as THREE from 'three';

const SUN_OFFSET = new THREE.Vector3(-17, 21, -12);

/**
 * Custom tone mapping = ACES filmic, then +12 % saturation and a gentle contrast curve around
 * mid-grey (in linear space). Runs in every material's fragment shader: no extra render pass.
 */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = ACESFilmicToneMapping( color );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = max( mix( vec3( l ), c, 1.12 ), 0.0 );
    c = 0.18 * pow( c / 0.18, vec3( 1.06 ) );
    return clamp( c, 0.0, 1.0 );
  }`,
);

/** Warm late-afternoon key light with soft shadows that follow the player. */
export class Lighting {
  readonly sun: THREE.DirectionalLight;

  constructor(scene: THREE.Scene) {
    // Warm afternoon haze, a little less orange than before so greys stay grey.
    scene.background = new THREE.Color(0xf3d2a8);
    scene.fog = new THREE.Fog(0xf3d2a8, 80, 160);

    scene.add(new THREE.HemisphereLight(0xfff0dc, 0x7f7a58, 1.2));

    this.sun = new THREE.DirectionalLight(0xffdcb4, 3.0);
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
