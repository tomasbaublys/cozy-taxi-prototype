/** Axis-aligned box on the XZ ground plane. */
export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Push {
  nx: number;
  nz: number;
  depth: number;
}

/** Returns the push needed to move a circle out of a box, or null when not overlapping. */
export function pushCircleOutOfAABB(cx: number, cz: number, r: number, box: AABB): Push | null {
  const px = Math.min(Math.max(cx, box.minX), box.maxX);
  const pz = Math.min(Math.max(cz, box.minZ), box.maxZ);
  const dx = cx - px;
  const dz = cz - pz;
  const d2 = dx * dx + dz * dz;
  if (d2 > r * r) return null;

  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, nz: dz / d, depth: r - d };
  }
  // Center is inside the box: push out along the shallowest axis.
  const left = cx - box.minX;
  const right = box.maxX - cx;
  const back = cz - box.minZ;
  const front = box.maxZ - cz;
  const m = Math.min(left, right, back, front);
  if (m === left) return { nx: -1, nz: 0, depth: left + r };
  if (m === right) return { nx: 1, nz: 0, depth: right + r };
  if (m === back) return { nx: 0, nz: -1, depth: back + r };
  return { nx: 0, nz: 1, depth: front + r };
}

/**
 * Circle vs oriented box (e.g. the parked taxi). `yaw` uses the game convention:
 * local forward = (sin yaw, cos yaw), local side = (cos yaw, -sin yaw).
 */
export function pushCircleOutOfOBB(
  cx: number, cz: number, r: number,
  bx: number, bz: number, yaw: number, halfSide: number, halfLength: number,
): Push | null {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const dx = cx - bx;
  const dz = cz - bz;
  // Into box space (u = side axis, v = forward axis).
  const u = dx * c - dz * s;
  const v = dx * s + dz * c;
  const local = pushCircleOutOfAABB(u, v, r, { minX: -halfSide, maxX: halfSide, minZ: -halfLength, maxZ: halfLength });
  if (!local) return null;
  // Back to world: world = side * nu + forward * nv.
  return { nx: local.nx * c + local.nz * s, nz: -local.nx * s + local.nz * c, depth: local.depth };
}
