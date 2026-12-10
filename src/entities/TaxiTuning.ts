/** All driving-feel knobs in one place (units: m, s, rad). */
export const TAXI_TUNING = {
  /** Base (un-upgraded) top speed: calm ~55 km/h cruise; Engine upgrades raise it to ~80 km/h. */
  maxSpeed: 61 / 3.6, // drag holds the cruise at ~55 km/h
  maxReverse: 8,
  accel: 19,
  reverseAccel: 18,
  brakeDecel: 48,
  coastDecel: 5,
  drag: 0.35,
  handbrakeDecel: 9,
  parkedDecel: 30,
  // Target assist (near pickup / drop-off): turning circle well inside the 6 m zone.
  assistSpeed: 35 / 3.6,
  assistSteerHigh: 0.45,
  assistBrake: 14,
  wheelBase: 2.3,
  maxSteerLow: 0.62,
  maxSteerHigh: 0.26,
  steerResponse: 12,
  /** Steering follows the wheel more slowly at top speed (thumb errors don't snap into walls). */
  steerResponseHigh: 6,
  yawResponse: 11,
  // Traction curve: full grip → drift grip as lateral slip builds.
  grip: 14.5, // +16%: base car stays planted, small steering errors recover quickly
  driftGrip: 6.5,
  handbrakeGrip: 1.8,
  driftSlipEnter: 5.2,
  driftSlipExit: 2.2,
  driftYawBoost: 0.25,
  driftScrub: 2.5,
  slideToForward: 0.35,
  // Natural slide (no button): only very sharp turns near top speed; amount comes from
  // perf.naturalSlide (Tires upgrades). Base 0.3 = gentle, below the "drifting" threshold.
  naturalDriftSpeed: 0.85, // × current top speed
  naturalDriftSteer: 0.9,
  /** A drift only sustains itself above this (natural slides never chain into a full drift). */
  driftSustain: 0.65,
  // Drift-reward boost (strength 0.5..1 from game/DriveFx): short push, at most +20% top speed.
  boostAccel: 9,
  boostTopSpeed: 0.2,
  // Gameplay auto-brake (pickup / drop-off / garage): soft, ~0.8 s from 45 km/h.
  holdBrakeBase: 4, // + coast drag ≈ 0.8 s from 45 km/h
  holdBrakePerSpeed: 0.6,
  // Suspension feel.
  pitchPerAccel: 0.0032,
  rollPerAccel: 0.0065,
  springK: 140,
  springC: 13,
  waterSpeed: 0.5, waterDrag: 0.25, waterSink: 0.12, // in water: top-speed ×, extra drag, body sink
  // Collision.
  radius: 1.0,
  circleOffset: 0.85,
  restitution: 0.35,
  /** Wall glance: yaw kick away from the wall + share of lost speed redirected along it. */
  glanceYaw: 0.22,
  glanceKeep: 0.3,
} as const;
