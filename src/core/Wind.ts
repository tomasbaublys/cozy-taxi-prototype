import type * as THREE from 'three';

/** Shared wind uniforms: time (s) and strength (0 calm .. ~2 gusty), driven by Weather. */
export const WIND = { time: { value: 0 }, strength: { value: 1 } };

/**
 * Gentle vertex sway for plants: displacement grows with height above the base (trunks stay put),
 * phase varies per instance position so a grove ripples instead of moving in lockstep.
 * Chains any existing onBeforeCompile (the dithered fade). GPU only: no per-frame CPU cost.
 */
export function windify(m: THREE.Material, key: string): THREE.Material {
  const prev = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uWindTime = WIND.time;
    shader.uniforms.uWind = WIND.strength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 wBase = instanceMatrix[3].xyz;
        #else
          vec3 wBase = vec3(0.0);
        #endif
        float wH = max(transformed.y - 0.15, 0.0);
        float wPh = uWindTime * 1.6 + wBase.x * 0.23 + wBase.z * 0.19;
        float wS = (sin(wPh) * 0.65 + sin(wPh * 2.7 + 1.3) * 0.25 + 0.35) * uWind * wH * wH * 0.014;
        transformed.x += wS;
        transformed.z += wS * 0.45;`,
      );
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${prevKey()}|wind-${key}`;
  return m;
}
