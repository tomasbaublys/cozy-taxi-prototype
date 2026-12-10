import * as THREE from 'three';

const TILE_M = 4; // world size of one paving tile

/** Two-tone paving tile drawn once to a canvas and repeated (one texture, no extra draw calls). */
function makeTileTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const half = size / 2;
  const shades = ['#ead5b3', '#e3cba6', '#e5cea9', '#ecd8b8'];
  shades.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect((i % 2) * half, Math.floor(i / 2) * half, half, half);
  });
  g.strokeStyle = '#cdb08a';
  g.lineWidth = 3;
  g.strokeRect(0, 0, size, size);
  g.beginPath();
  g.moveTo(half, 0); g.lineTo(half, size);
  g.moveTo(0, half); g.lineTo(size, half);
  g.lineWidth = 1.5;
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

interface RoadDef {
  /** Center line start / end (axis-aligned). */
  x0: number; z0: number; x1: number; z1: number;
  width: number;
}

/**
 * Paved ground plus a couple of asphalt roads with dashed center lines and edge lines.
 * High-frequency markings passing under the car are the main speed cue.
 */
export function buildGround(halfSize: number, roads: RoadDef[]): THREE.Group {
  const group = new THREE.Group();
  const extent = halfSize * 4;

  const tex = makeTileTexture();
  tex.repeat.set(extent / TILE_M, extent / TILE_M);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(extent, extent),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x6f6470, roughness: 0.95 });
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.8 });

  const dashLen = 2.2;
  const dashGap = 2.2;
  const paint: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const addPaint = (x: number, z: number, w: number, l: number, yaw: number, y: number): void => {
    q.setFromAxisAngle(up, yaw);
    paint.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, 1, l)));
  };

  roads.forEach((r, i) => {
    const dx = r.x1 - r.x0;
    const dz = r.z1 - r.z0;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const y = 0.012 + i * 0.002; // stagger crossing roads to avoid z-fighting

    const road = new THREE.Mesh(flat, asphaltMat);
    road.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
    road.rotation.y = yaw;
    road.scale.set(r.width, 1, len);
    road.receiveShadow = true;
    group.add(road);

    // Edge lines (side offset is perpendicular to the road).
    const edge = r.width / 2 - 0.35;
    for (const s of [1, -1]) {
      addPaint((r.x0 + r.x1) / 2 + uz * edge * s, (r.z0 + r.z1) / 2 - ux * edge * s, 0.18, len, yaw, y + 0.004);
    }
    // Dashed center line.
    for (let d = dashLen; d < len - dashLen; d += dashLen + dashGap) {
      const t = d + dashLen / 2;
      addPaint(r.x0 + ux * t, r.z0 + uz * t, 0.22, dashLen, yaw, y + 0.004);
    }
  });

  const dashes = new THREE.InstancedMesh(flat, paintMat, paint.length);
  paint.forEach((m, i) => dashes.setMatrixAt(i, m));
  dashes.receiveShadow = true;
  group.add(dashes);

  return group;
}
