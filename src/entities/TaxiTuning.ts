/** All driving-feel knobs in one place (units: m, s, rad). */
export const TAXI_TUNING = {
  maxSpeed: 21,
  maxReverse: 8,
  accel: 30,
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
  yawResponse: 11,
  // Traction curve: full grip → drift grip as lateral slip builds.
  grip: 12.5,
  driftGrip: 6.5,
  handbrakeGrip: 1.8,
  driftSlipEnter: 5.2,
  driftSlipExit: 2.2,
  driftYawBoost: 0.25,
  driftScrub: 2.5,
  slideToForward: 0.35,
  // Natural slide (no button): sharp turns above ~45 km/h get a light drift.
  naturalDriftSpeed: 45 / 3.6,
  naturalDriftSteer: 0.75,
  naturalDriftAmount: 0.6,
  // Drift-reward boost (strength 0.6..1.2 from game/DriveFx): extra push + top-speed headroom.
  boostAccel: 18,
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
