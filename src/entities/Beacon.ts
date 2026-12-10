import * as THREE from 'three';
import { DecalLayer, asDecal, decalOrder } from '../core/Decal';

/** Ground zone ring (radius = zone size; thick enough to read from the zoomed-out camera) with an optional soft light pillar for destinations. */
export class Beacon {
  readonly root = new THREE.Group();
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly pillar: THREE.Mesh | null;
  private t = 0;
  private glow = 0;
  private dimK = 0;

  constructor(color: number, radius: number, withPillar: boolean) {
    this.ringMat = asDecal(new THREE.MeshBasicMaterial({ color, opacity: 0.55 }), DecalLayer.ZoneRing);
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.55, radius, 48).rotateX(-Math.PI / 2), this.ringMat);
    ring.position.y = 0.035;
    ring.renderOrder = decalOrder(DecalLayer.ZoneRing);
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.55, 48).rotateX(-Math.PI / 2),
      asDecal(new THREE.MeshBasicMaterial({ color, opacity: 0.18 }), DecalLayer.ZoneFill),
    );
    fill.position.y = 0.03;
    fill.renderOrder = decalOrder(DecalLayer.ZoneFill);
    this.root.add(fill, ring);

    if (withPillar) {
      const geo = new THREE.CylinderGeometry(0.3, 0.45, 12, 14, 1, true).translate(0, 6, 0);
      this.pillar = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        }),
      );
      this.root.add(this.pillar);
    } else {
      this.pillar = null;
    }
    this.root.visible = false;
  }

  place(x: number, z: number): void {
    this.root.position.set(x, 0, z);
  }

  setVisible(v: boolean): void {
    this.root.visible = v;
  }

  /** `active` = the cab is inside the zone (brightens). */
  /** `dim` = visible but not the current guidance target. */
  update(dt: number, active: boolean, dim = false): void {
    if (!this.root.visible) return;
    this.t += dt;
    this.glow += ((active ? 1 : 0) - this.glow) * (1 - Math.exp(-8 * dt));
    this.dimK += ((dim ? 1 : 0) - this.dimK) * (1 - Math.exp(-5 * dt));
    this.ringMat.opacity = (0.62 + 0.3 * this.glow + Math.sin(this.t * 4) * 0.08) * (1 - 0.55 * this.dimK);
    const s = 1 + Math.sin(this.t * 3) * 0.025 * (1 - this.glow);
    this.root.scale.set(s, 1, s);
    if (this.pillar) this.pillar.rotation.y = this.t * 0.6;
  }
}
