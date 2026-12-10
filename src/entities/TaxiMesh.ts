import * as THREE from 'three';
import { assets, setShadows } from '../core/Assets';

/** Scene-graph handles the physics code animates. */
export interface TaxiRig {
  /** Positioned + yawed by physics. */
  root: THREE.Group;
  /** Pitch / roll / bounce for suspension feel (pivot near the axle height). */
  body: THREE.Group;
  /** Front wheel steering pivots (rotate Y). */
  frontPivots: THREE.Group[];
  /** All wheel meshes (rotate X to spin, scale X = tire width). */
  wheels: THREE.Mesh[];
  /** Upgrade cosmetics. */
  spoiler: THREE.Object3D;
  scoop: THREE.Mesh;
  sign: THREE.Mesh;
  signMaterial: THREE.MeshStandardMaterial;
  hubMaterial: THREE.MeshStandardMaterial;
}

const BODY_PIVOT_Y = 0.45;
export const WHEEL_RADIUS = 0.38;

const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0, flatShading: true, ...extra });

function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y - BODY_PIVOT_Y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const WHEELS = ['FL', 'FR', 'RL', 'RR'] as const;
const BODY_PARTS = ['Taxi_Body', 'Taxi_Lights', 'Taxi_Sign', 'Taxi_Spoiler', 'Taxi_Scoop'] as const;

/** Taxi rig: the Blender model when loaded, otherwise the greybox. Forward is local +Z, left is +X. */
export function buildTaxiMesh(): TaxiRig {
  return buildModelTaxi() ?? buildGreyboxTaxi();
}

/**
 * Same rig contract as the greybox: GLB nodes are authored at their in-game positions
 * (ground at y=0), so body parts just shift down by the body pivot and each wheel gets a pivot.
 */
function buildModelTaxi(): TaxiRig | null {
  const glow = assets.glow;
  if (!glow || !assets.has(...BODY_PARTS, ...WHEELS.map((w) => `Taxi_Wheel_${w}`))) return null;
  const take = (name: string): THREE.Mesh => assets.clone(name) as THREE.Mesh;

  const root = new THREE.Group();
  root.name = 'Taxi';
  const body = new THREE.Group();
  body.position.y = BODY_PIVOT_Y;
  root.add(body);
  const [hull, lights, sign, spoiler, scoop] = BODY_PARTS.map(take) as [
    THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh,
  ];
  for (const p of [hull, lights, sign, spoiler, scoop]) {
    p.position.y -= BODY_PIVOT_Y;
    body.add(p);
  }
  setShadows(hull, true, true);
  spoiler.castShadow = true;
  lights.material = glow;
  const signMaterial = glow.clone();
  signMaterial.emissive.setHex(0xffd27a);
  signMaterial.emissiveIntensity = 0.6;
  sign.material = signMaterial;
  spoiler.visible = false;
  scoop.visible = false;

  const hubMaterial = mat(0xf3e6cc);
  const wheels: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];
  for (const id of WHEELS) {
    const wheel = take(`Taxi_Wheel_${id}`);
    const pivot = new THREE.Group();
    pivot.position.copy(wheel.position);
    wheel.position.set(0, 0, 0);
    wheel.castShadow = true;
    const hub = wheel.getObjectByName(`Taxi_Hub_${id}`);
    if (hub instanceof THREE.Mesh) hub.material = hubMaterial;
    pivot.add(wheel);
    root.add(pivot);
    wheels.push(wheel);
    if (id === 'FL' || id === 'FR') frontPivots.push(pivot);
  }
  return { root, body, frontPivots, wheels, spoiler, scoop, sign, signMaterial, hubMaterial };
}

function buildGreyboxTaxi(): TaxiRig {
  const root = new THREE.Group();
  root.name = 'Taxi';

  const body = new THREE.Group();
  body.position.y = BODY_PIVOT_Y;
  root.add(body);

  const yellow = mat(0xffc531);
  const cream = mat(0xfff1cf);
  const glass = mat(0x3d4b5c, { roughness: 0.25 });
  const dark = mat(0x3b3340);
  const headlight = mat(0xfff6d8, { emissive: 0xffe7a8, emissiveIntensity: 0.8 });
  const taillight = mat(0xff5a4e, { emissive: 0xff3b2f, emissiveIntensity: 0.5 });
  const sign = mat(0xfff4d6, { emissive: 0xffd27a, emissiveIntensity: 0.6 });

  // Lower chassis + hood (front is visibly longer than the trunk for clear heading).
  body.add(box(1.84, 0.56, 3.7, yellow, 0, 0.62, 0.05));
  body.add(box(1.86, 0.12, 2.6, dark, 0, 0.55, 0.0)); // side stripe
  // Cabin: glass block + yellow roof, set toward the rear.
  body.add(box(1.56, 0.5, 1.75, glass, 0, 1.15, -0.35));
  body.add(box(1.62, 0.1, 1.85, yellow, 0, 1.44, -0.35));
  // Roof "TAXI" light.
  const signMesh = box(0.72, 0.24, 0.34, sign, 0, 1.6, -0.3);
  body.add(signMesh);
  // Engine upgrade: rear spoiler (scaled per level) + hood scoop at max.
  const spoiler = new THREE.Group();
  spoiler.position.set(0, 1.0 - BODY_PIVOT_Y, -1.72);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.4), dark);
  wing.position.y = 0.3;
  wing.castShadow = true;
  for (const x of [0.6, -0.6]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.12), dark);
    strut.position.set(x, 0.15, 0);
    spoiler.add(strut);
  }
  spoiler.add(wing);
  spoiler.visible = false;
  body.add(spoiler);
  const scoop = box(0.6, 0.16, 0.5, dark, 0, 0.98, 0.95);
  scoop.visible = false;
  body.add(scoop);
  // Bumpers.
  body.add(box(1.9, 0.22, 0.2, dark, 0, 0.42, 1.95));
  body.add(box(1.9, 0.22, 0.2, dark, 0, 0.42, -1.85));
  // Lights.
  body.add(box(0.36, 0.16, 0.06, headlight, 0.6, 0.72, 1.92));
  body.add(box(0.36, 0.16, 0.06, headlight, -0.6, 0.72, 1.92));
  body.add(box(0.34, 0.14, 0.06, taillight, 0.62, 0.72, -1.82));
  body.add(box(0.34, 0.14, 0.06, taillight, -0.62, 0.72, -1.82));
  // Hood arrow stripe — reinforces heading from far away.
  body.add(box(0.28, 0.04, 1.0, cream, 0, 0.92, 1.15));

  const tireGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.32, 14);
  tireGeo.rotateZ(Math.PI / 2); // axle along X
  const hubGeo = new THREE.BoxGeometry(0.34, 0.12, 0.42);
  const tireMat = mat(0x2a2430);
  const hubMat = mat(0xf3e6cc);

  const wheels: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];
  const spots: Array<[number, number, boolean]> = [
    [0.92, 1.2, true],
    [-0.92, 1.2, true],
    [0.92, -1.15, false],
    [-0.92, -1.15, false],
  ];
  for (const [x, z, front] of spots) {
    const pivot = new THREE.Group();
    pivot.position.set(x, WHEEL_RADIUS, z);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat); // asymmetric hub makes spin readable
    tire.add(hub);
    pivot.add(tire);
    root.add(pivot);
    wheels.push(tire);
    if (front) frontPivots.push(pivot);
  }

  return { root, body, frontPivots, wheels, spoiler, scoop, sign: signMesh, signMaterial: sign, hubMaterial: hubMat };
}
