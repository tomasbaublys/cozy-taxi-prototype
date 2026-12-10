import * as THREE from 'three';
import { Beacon } from './Beacon';

/** Canvas-drawn floating sign (always faces the camera). */
function makeSign(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#2b2230';
    g.beginPath();
    g.roundRect(8, 8, 240, 112, 28);
    g.fill();
    g.strokeStyle = '#ffc531';
    g.lineWidth = 8;
    g.stroke();
    g.font = '56px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🔧', 64, 66);
    g.fillStyle = '#fff4e2';
    g.font = 'bold 40px system-ui, sans-serif';
    g.fillText('SHOP', 166, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  sprite.scale.set(6, 3, 1);
  return sprite;
}

/** Garage pad: dashed-yellow zone ring, chevron stripes and a floating shop sign. */
export class Garage {
  readonly root = new THREE.Group();
  readonly zone: Beacon;
  private readonly sign: THREE.Sprite;
  private t = 0;

  constructor(x: number, z: number, radius: number) {
    this.root.position.set(x, 0, z);
    this.zone = new Beacon(0xffc531, radius, false);
    this.zone.setVisible(true);
    this.root.add(this.zone.root);

    // Hazard stripes on the pad so it reads as "a place", not just a ring.
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x3b3340, transparent: true, opacity: 0.35, depthWrite: false });
    const stripe = new THREE.PlaneGeometry(0.6, radius * 1.2).rotateX(-Math.PI / 2);
    for (let i = -2; i <= 2; i++) {
      const m = new THREE.Mesh(stripe, stripeMat);
      m.position.set(i * 1.5, 0.028, 0);
      m.rotation.y = Math.PI / 5;
      m.renderOrder = 2;
      this.root.add(m);
    }
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 5.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b3340, roughness: 0.8 }),
    );
    post.position.set(radius + 0.6, 2.8, 0);
    post.castShadow = true;
    this.root.add(post);
    this.sign = makeSign();
    this.sign.position.set(radius + 0.6, 6.8, 0);
    this.root.add(this.sign);
  }

  update(dt: number, active: boolean, guided: boolean): void {
    this.t += dt;
    this.zone.update(dt, active);
    // Sign bobs, and pulses when you can afford something.
    this.sign.position.y = 6.8 + Math.sin(this.t * 2.5) * 0.15;
    const s = guided ? 1 + Math.sin(this.t * 6) * 0.08 : 1;
    this.sign.scale.set(6 * s, 3 * s, 1);
  }
}
