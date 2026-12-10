import * as THREE from 'three';

/** Scene-graph handles the physics code animates. */
export interface TaxiRig {
  /** Positioned + yawed by physics. */
  root: THREE.Group;
  /** Pitch / roll / bounce for suspension feel (pivot near the axle height). */
  body: THREE.Group;
  /** Front wheel steering pivots (rotate Y). */
  frontPivots: THREE.Group[];
  /** All wheel meshes (rotate X to spin). */
  wheels: THREE.Mesh[];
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

/** Greybox taxi: forward is local +Z, left is local +X. */
export function buildTaxiMesh(): TaxiRig {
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
  body.add(box(0.72, 0.24, 0.34, sign, 0, 1.6, -0.3));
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

  return { root, body, frontPivots, wheels };
}
