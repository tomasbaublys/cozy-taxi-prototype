import * as THREE from 'three';
import { assets, setShadows } from '../core/Assets';

/** Animated parts the Player code drives (feet origins at their rest position). */
export interface PlayerParts {
  body: THREE.Object3D;
  footL: THREE.Object3D;
  footR: THREE.Object3D;
}

/** One passenger look: body (origin at feet) + waving arm (origin at the right shoulder). */
export interface PassengerParts {
  body: THREE.Object3D;
  arm: THREE.Object3D;
}

/** Right-shoulder pivot shared by every passenger variant (character's right = local -X). */
export const SHOULDER = new THREE.Vector3(-0.36, 1.05, 0);
export const PASSENGER_VARIANTS = 3;

const flat = (color: number): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });

function part(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function shadowed<T extends THREE.Object3D>(o: T): T {
  setShadows(o, true, false);
  return o;
}

export function buildPlayerParts(): PlayerParts {
  const body = assets.clone('Player_Body');
  const footL = assets.clone('Player_FootL');
  const footR = assets.clone('Player_FootR');
  if (body && footL && footR) return { body: shadowed(body), footL: shadowed(footL), footR: shadowed(footR) };

  // Greybox fallback.
  const skin = 0xf2c6a0;
  const g = new THREE.Group();
  g.add(part(new THREE.CapsuleGeometry(0.34, 0.5, 3, 8), flat(0x4f9d8f), 0, 0.72, 0)); // sweater
  g.add(part(new THREE.IcosahedronGeometry(0.3, 1), flat(skin), 0, 1.38, 0)); // head
  g.add(part(new THREE.CylinderGeometry(0.3, 0.31, 0.16, 10), flat(0xe8604c), 0, 1.6, 0)); // cap
  g.add(part(new THREE.BoxGeometry(0.4, 0.05, 0.26), flat(0xe8604c), 0, 1.55, 0.3)); // brim
  g.add(part(new THREE.BoxGeometry(0.08, 0.08, 0.1), flat(skin), 0, 1.36, 0.3)); // nose
  const footGeo = new THREE.BoxGeometry(0.17, 0.12, 0.3);
  const shoe = flat(0x3b3340);
  return { body: g, footL: part(footGeo, shoe, 0.15, 0.06, 0.02), footR: part(footGeo, shoe, -0.15, 0.06, 0.02) };
}

/** All passenger looks (3 from the model, or the single greybox one). */
export function buildPassengerVariants(): PassengerParts[] {
  const out: PassengerParts[] = [];
  for (let i = 0; i < PASSENGER_VARIANTS; i++) {
    const body = assets.clone(`Passenger${i}_Body`);
    const arm = assets.clone(`Passenger${i}_Arm`);
    if (!body || !arm) continue;
    arm.position.set(0, 0, 0); // the caller's arm group sits at SHOULDER
    out.push({ body: shadowed(body), arm: shadowed(arm) });
  }
  return out.length > 0 ? out : [greyboxPassenger()];
}

function greyboxPassenger(): PassengerParts {
  const coat = flat(0x8e6fd8);
  const skin = flat(0xe0a878);
  const body = new THREE.Group();
  body.add(part(new THREE.CapsuleGeometry(0.33, 0.55, 3, 8), coat, 0, 0.74, 0));
  body.add(part(new THREE.IcosahedronGeometry(0.29, 1), skin, 0, 1.42, 0));
  body.add(part(new THREE.BoxGeometry(0.56, 0.14, 0.5), flat(0x4a3630), 0, 1.62, -0.04)); // hair
  body.add(part(new THREE.BoxGeometry(0.4, 0.3, 0.16), flat(0xf2c14e), 0, 0.82, -0.36)); // bag
  const armGeo = new THREE.BoxGeometry(0.13, 0.55, 0.13).translate(0, -0.27, 0);
  return { body, arm: part(armGeo, coat, 0, 0, 0) };
}
