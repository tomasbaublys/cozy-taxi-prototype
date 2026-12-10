import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** GLBs exported from art/cozy_taxi.blend (see art/scripts/). */
const FILES = ['taxi', 'characters', 'buildings', 'props', 'nature', 'landmarks'] as const;
/** A slow / hung request must never block the intro: whatever isn't in by then uses greybox. */
const TIMEOUT_MS = 8000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error(`timeout after ${ms} ms`)), ms);
    p.then(
      (v) => { window.clearTimeout(id); resolve(v); },
      (e: unknown) => { window.clearTimeout(id); reject(e instanceof Error ? e : new Error(String(e))); },
    );
  });
}

/**
 * Preloads every GLB once, swaps all palette materials for ONE shared flat-shaded material
 * (one shader, one texture), and hands out named nodes. Every getter returns null when a model
 * is missing, so callers fall back to their greybox mesh.
 */
class AssetStore {
  private readonly nodes = new Map<string, THREE.Object3D>();
  /** Shared palette material (null until a GLB with the palette texture loads). */
  palette: THREE.MeshStandardMaterial | null = null;
  /** Same palette, self-lit (headlights, lamps): emissive = palette colour. */
  glow: THREE.MeshStandardMaterial | null = null;

  async preload(): Promise<void> {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL;
    const results = await Promise.allSettled(
      FILES.map((f) => withTimeout(loader.loadAsync(`${base}models/${f}.glb`), TIMEOUT_MS)),
    );
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') this.register(r.value.scene);
      else console.warn(`[assets] ${FILES[i] ?? '?'}.glb failed, using greybox:`, r.reason);
    });
  }

  private register(scene: THREE.Object3D): void {
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const src = o.material as THREE.MeshStandardMaterial;
        if (!this.palette && src.map) this.createMaterials(src.map);
        if (this.palette) o.material = this.palette;
        else return; // no palette texture -> unusable, leave unregistered
      }
      if (o.name && o !== scene) this.nodes.set(o.name, o);
    });
  }

  private createMaterials(map: THREE.Texture): void {
    map.magFilter = THREE.NearestFilter;
    map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    this.palette = new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0, flatShading: true });
    this.glow = this.palette.clone();
    this.glow.emissiveMap = map;
    this.glow.emissive.setHex(0xffffff);
    this.glow.emissiveIntensity = 0.8;
  }

  has(...names: string[]): boolean {
    return names.every((n) => this.nodes.has(n));
  }

  /** Clone of a named node (geometry + material shared, children included), or null. */
  clone(name: string): THREE.Object3D | null {
    const n = this.nodes.get(name);
    return n ? n.clone(true) : null;
  }

  /** Geometry of a single-mesh node, for InstancedMesh. */
  geometry(name: string): THREE.BufferGeometry | null {
    const n = this.nodes.get(name);
    return n instanceof THREE.Mesh ? (n.geometry as THREE.BufferGeometry) : null;
  }
}

export const assets = new AssetStore();

/** Shadow flags for a whole cloned subtree. */
export function setShadows(o: THREE.Object3D, cast: boolean, receive: boolean): void {
  o.traverse((c) => {
    c.castShadow = cast;
    c.receiveShadow = receive;
  });
}
