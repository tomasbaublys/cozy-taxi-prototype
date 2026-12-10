import * as THREE from 'three';
import { assets, setShadows } from '../core/Assets';
import type { Fader } from '../core/Fade';
import { type Placed, buildInstances } from '../core/Instancing';
import { SPOTS } from '../game/RideSpots';
import { TAXI_STAND } from './Layout';

/** Sign board height per landmark: just above its roof line (Chapel / Mill clear the steeple / sails). */
const SIGN_Y: Record<string, number> = {
  Cafe: 5.3, Bakery: 5.4, Hospital: 6.2, Library: 5.9, School: 7.8, Station: 6.1,
  PostOffice: 4.8, Market: 4.4, Farm: 6.8, Orchard: 4.5, Mill: 8.8, Chapel: 8.9,
};
const SAILS_HUB = new THREE.Vector3(0, 4.7, -0.75);

export interface Landmarks {
  group: THREE.Group;
  update(dt: number): void;
}

/**
 * The named buildings behind every stop (rotated to face their road), their name signs (never
 * rotated, so they always read toward the fixed camera), the Mill's turning sails and the small taxi
 * stand beside the start. Null when landmarks.glb is missing (Arena greyboxes the lots).
 */
export function buildLandmarks(fader: Fader): Landmarks | null {
  if (!assets.has(...SPOTS.map((s) => s.id), 'TaxiStand')) return null;
  const group = new THREE.Group();
  group.name = 'Landmarks';
  const buildings: Placed[] = SPOTS.map((s) => ({ name: s.id, x: s.lot.x, z: s.lot.z, rotY: s.lot.rotY, s: 1 }));
  // Small stand + board so the cab stays the hero of the opening frame.
  buildings.push({ name: 'TaxiStand', x: TAXI_STAND.x, z: TAXI_STAND.z, rotY: TAXI_STAND.rotY, s: 0.8 });
  group.add(buildInstances(buildings, { fader, castShadow: true }));

  // Signs: a little toward the camera (-Z) from the lot centre so they read over the roof.
  const signs: Placed[] = SPOTS.map((s) => {
    const side = Math.abs(Math.sin(s.lot.rotY)) > 0.5;
    const depth = side ? s.lot.w : s.lot.d;
    return { name: `Sign_${s.id}`, x: s.lot.x, z: s.lot.z - depth * 0.2, y: SIGN_Y[s.id] ?? 5.5, rotY: 0, s: 1 };
  });
  signs.push({ name: 'Sign_Taxi', x: TAXI_STAND.x, z: TAXI_STAND.z, y: 1.74, rotY: 0, s: 0.55 });
  group.add(buildInstances(signs, { fader, castShadow: false }));


  const mill = SPOTS.find((s) => s.id === 'Mill');
  const sails = assets.clone('Mill_Sails');
  if (mill && sails) {
    const hub = SAILS_HUB.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), mill.lot.rotY);
    sails.position.set(mill.lot.x + hub.x, hub.y, mill.lot.z + hub.z);
    sails.rotation.set(0, mill.lot.rotY, 0, 'YXZ');
    setShadows(sails, true, false);
    group.add(sails);
  }
  return {
    group,
    update(dt) {
      if (sails) sails.rotation.z += dt * 0.6;
    },
  };
}
