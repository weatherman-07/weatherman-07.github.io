// Shared dimensions/tuning for the rickshaw (physics + model agree on these). Chassis frame: +Y up, car faces -Z, origin = body centre
// (the ground is at y = -0.51 when the car stands still). Units: metres, seconds, radians.
export const SPEC = {
  mass: 360, gravityScale: 1.45,
  com: { x: 0, y: -0.14, z: 0.1 },
  inertia: { x: 230, y: 250, z: 120 },        // principal moments (pitch about X, yaw about Y, roll about Z)
  wheelR: 0.39,
  // front steering wheel first, then rear left/right
  wheels: [{ x: 0, z: -1.1, front: true, w: 0.27 }, { x: -0.76, z: 0.82, w: 0.31 }, { x: 0.76, z: 0.82, w: 0.31 }],
  hardY: 0.12, rest: 0.34, travel: 0.30,
  stiffness: 46, damping: 4.4,                // controller spring (accel per metre) and damping
  // collision shapes: cuboids (half extents + centre) or convex hulls ({hull: [[x,y,z],...]}). The first one carries the mass properties.
  // The lowest parts are chamfered / kept >= 0.35 m above the ground so kerbs and ledges up to ~0.3 m are climbed instead of hit.
  boxes: [
    { hull: [[-0.58, 0.24, -1.2], [0.58, 0.24, -1.2], [-0.58, 0.24, 1.2], [0.58, 0.24, 1.2], [-0.58, -0.3, -0.8], [0.58, -0.3, -0.8], [-0.58, -0.3, 0.8], [0.58, -0.3, 0.8],
      [-0.58, -0.08, -1.2], [0.58, -0.08, -1.2], [-0.58, -0.08, 1.2], [0.58, -0.08, 1.2]] },       // belly / floor (chamfered front and back)
    { hx: 0.6, hy: 0.5, hz: 0.6, x: 0, y: 0.45, z: 0.7 },                                          // passenger cab
    { hull: [[-0.42, 0.42, -1.34], [0.42, 0.42, -1.34], [-0.42, 0.42, -0.5], [0.42, 0.42, -0.5], [-0.42, -0.18, -0.5], [0.42, -0.18, -0.5], [-0.42, -0.18, -0.85], [0.42, -0.18, -0.85],
      [-0.42, 0.12, -1.34], [0.42, 0.12, -1.34]] },                                                  // nose / cowl (sloped lower front)
    { hx: 0.17, hy: 0.14, hz: 0.3, x: -0.76, y: 0.0, z: 0.82 },                                    // rear fenders (keep the wheels out of walls)
    { hx: 0.17, hy: 0.14, hz: 0.3, x: 0.76, y: 0.0, z: 0.82 },
    { hx: 0.13, hy: 0.12, hz: 0.3, x: 0, y: 0.12, z: -1.1 },                                       // front fender
    { hx: 0.62, hy: 0.05, hz: 1.0, x: 0, y: 1.12, z: 0.4 },                                        // roof
  ],
  // drive
  vTop: 21.5, vRev: 7, accel: 10.5, boostTop: 31, boostAccel: 19, brake: 15,
  maxSteer: 0.6, minSteer: 0.2,
  handling: {
    muFront: 0.9, muRear: 1.0,                // lateral friction coefficients (x load) at the grip limit
    downforce: 0.4,                           // extra grip at 20 m/s (+40%)
    slideFriction: 0.8,                       // fraction of peak grip once a tyre slides
    slipPeak: 0.32, slipSlide: 0.75,          // tan(slip angle) where grip starts to fall / has fallen to slideFriction
    slipV0: 2.2,                              // low-speed forgiveness for the slip ratio
    hbRearGrip: 0.42,                         // rear grip left while the handbrake is held
    hbAttack: 14, hbRelease: 2.6,             // rear grip change rates (1/s)
    driftAngle: 0.62,                         // nose-in slip angle (rad) the drift assist steers towards at full lock
    driftGain: 5.0, driftTorque: 12,          // assist response
    driftCurl: 0.8,                           // extra path curvature (rad/s at full lock) while drifting
    driftThrust: 3.2,                         // extra push along the velocity while drifting under throttle (m/s^2)
  },
};
