import * as THREE from 'three';
import { assets } from '../core/Assets';
import { drawIcon } from '../ui/Icons';
import { GARAGE_LOT } from './Arena';
import { Beacon } from './Beacon';
import { DecalLayer, asDecal, decalOrder } from '../core/Decal';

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
    drawIcon(g, 'wrench', 64, 64, 60, '#ffc531');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff4e2';
    g.font = '600 40px Fredoka, system-ui, sans-serif';
    g.fillText('SHOP', 166, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  sprite.scale.set(6, 3, 1);
  return sprite;
}

/**
 * Garage pad: dashed-yellow zone ring and chevron stripes. The SHOP sign is the Blender
 * workshop's roof billboard (on the lot just south of the pad), or a floating sprite on a post.
 */
export class Garage {
  readonly root = new THREE.Group();
  readonly zone: Beacon;
  private readonly sign: THREE.Object3D;
  private readonly signY: number;
  private readonly isSprite: boolean;
  private t = 0;

  constructor(x: number, z: number, radius: number) {
    this.root.position.set(x, 0, z);
    this.zone = new Beacon(0xffc531, radius, false);
    this.zone.setVisible(true);
    this.root.add(this.zone.root);

    // Hazard stripes on the pad so it reads as "a place", not just a ring.
    const stripeMat = asDecal(new THREE.MeshBasicMaterial({ color: 0x3b3340, opacity: 0.35 }), DecalLayer.PadStripe);
    const stripe = new THREE.PlaneGeometry(0.6, radius * 1.2).rotateX(-Math.PI / 2);
    for (let i = -2; i <= 2; i++) {
      const m = new THREE.Mesh(stripe, stripeMat);
      m.position.set(i * 1.5, 0.028, 0);
      m.rotation.y = Math.PI / 5;
      m.renderOrder = decalOrder(DecalLayer.PadStripe);
      this.root.add(m);
    }
    const model = assets.has('Garage') ? assets.clone('Garage_Sign') : null;
    if (model) {
      // Authored relative to the garage lot centre; root sits on the pad.
      model.position.x += GARAGE_LOT.x - x;
      model.position.z += GARAGE_LOT.z - z;
      model.traverse((o) => (o.castShadow = true));
      this.sign = model;
      this.isSprite = false;
    } else {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 5.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b3340, roughness: 0.8 }),
      );
      post.position.set(radius + 0.6, 2.8, 0);
      post.castShadow = true;
      this.root.add(post);
      this.sign = makeSign();
      this.sign.position.set(radius + 0.6, 6.8, 0);
      this.isSprite = true;
    }
    this.signY = this.sign.position.y;
    this.root.add(this.sign);
  }

  update(dt: number, active: boolean, guided: boolean): void {
    this.t += dt;
    this.zone.update(dt, active);
    // Sign breathes gently, and pulses hard when you can afford something.
    const s = guided ? 1.04 + Math.sin(this.t * 6) * 0.1 : 1 + Math.sin(this.t * 2.2) * 0.025;
    if (this.isSprite) {
      this.sign.position.y = this.signY + Math.sin(this.t * 2.5) * 0.15;
      this.sign.scale.set(6 * s, 3 * s, 1);
    } else {
      this.sign.scale.setScalar(s);
    }
  }
}
