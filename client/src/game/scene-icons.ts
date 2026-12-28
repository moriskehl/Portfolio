/*
 * The one icon language of the slope: round strokes and flat fills.
 * TREE and FLAG are Phosphor Icons (tree-evergreen, flag-checkered, fill weight),
 * https://github.com/phosphor-icons/core, MIT. The skier is posed after the proportions
 * of Phosphor's person-simple-ski: round head, thick round limbs. See CREDITS.md.
 */

// 256 x 256 viewbox
export const TREE =
  "M231.19,195.51A8,8,0,0,1,224,200H136v40a8,8,0,0,1-16,0V200H32a8,8,0,0,1-6.31-12.91l46-59.09H48a8,8,0,0,1-6.34-12.88l80-104a8,8,0,0,1,12.68,0l80,104A8,8,0,0,1,208,128H184.36l45.95,59.09A8,8,0,0,1,231.19,195.51Z";
export const FLAG =
  "M227.32,48.75A8,8,0,0,0,218.76,50c-28,24.22-51.72,12.48-79.21-1.13C111.07,34.76,78.78,18.79,42.76,50h0A8,8,0,0,0,40,56V224a8,8,0,0,0,16,0V179.77c26.79-21.16,49.87-9.75,76.45,3.41,16.4,8.11,34.06,16.85,53,16.85,13.93,0,28.54-4.75,43.82-18a8,8,0,0,0,2.76-6V56A8,8,0,0,0,227.32,48.75ZM56,160.44V109.88c16.85-11.28,32.64-11.59,48-7.34v51.74C88.87,150.47,72.87,150.71,56,160.44ZM104,50.87c9.25,2.83,18.61,7.45,28.45,12.32,11.26,5.57,23.11,11.43,35.55,14.56v51.74c15.35,4.25,31.14,3.94,48-7.35v50.11c-16.87,13.32-32.27,13.72-48,8.91V129.49c-21.62-6-42.38-21-64-26.95Z";

export type Pose = { theta: number; lean: number; crouch: number };

// scratch space for one figure, so posing allocates nothing
const J = new Float32Array(64);
let sinT = 0;
let cosT = 1;

/** skier space (right, up, forward) in body heights -> screen offset, seen from the front and above.
 *  "Right" is right on screen, so steering right goes right. */
function put(i: number, x: number, y: number, z: number, roll: number) {
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const rx = x * c + y * s;
  const ry = y * c - x * s;
  J[i * 2] = rx * cosT + z * sinT;
  J[i * 2 + 1] = (z * cosT - rx * sinT) * 0.52 - ry * 0.9;
}

// joint numbers; right side is left + 1
const SKI_TAIL = 0,
  SKI_TIP = 2,
  FOOT = 4,
  KNEE = 6,
  HIP = 8,
  SHOULDER = 10,
  ELBOW = 12,
  HAND = 14,
  POLE = 16,
  CHEST = 18,
  HEAD = 19,
  PELVIS = 20,
  SKI_BEND = 21,
  BOOT = 23;

function heading(yaw: number) {
  sinT = Math.sin(yaw);
  cosT = Math.cos(yaw);
}

function pose({ theta, lean, crouch }: Pose) {
  const c = crouch;
  const hipY = 0.42 - 0.17 * c;
  const rise = 0.26 - 0.11 * c; // pelvis to shoulders as seen: the back flattens in Schuss
  // the skis show more of the heading, the body turns less and stays a readable figure
  heading(theta * 0.65);
  for (let side = 0; side < 2; side++) {
    const d = side ? 1 : -1;
    const x = d * 0.14;
    put(SKI_TAIL + side, x, 0, -0.58, 0);
    put(SKI_BEND + side, x, 0, 0.66, 0);
    put(SKI_TIP + side, x, 0.07, 0.77, 0);
    put(BOOT + side, x, 0, -0.08, 0);
    put(FOOT + side, x, 0.11, -0.02, 0);
  }
  heading(theta * 0.35);
  const hipX = Math.sin(lean) * hipY;
  const hipUp = Math.cos(lean) * hipY;
  // upper body: rolled about the pelvis and less than the legs, a racer keeps it quiet
  const body = lean * 0.45;
  const upper = (i: number, x: number, y: number, z: number) => {
    put(i, x, y, z, body);
    J[i * 2] += hipX * cosT;
    J[i * 2 + 1] -= hipUp * 0.9 + hipX * sinT * 0.52;
  };
  for (let side = 0; side < 2; side++) {
    const d = side ? 1 : -1;
    // in a turn the inside knee bends more and drives into it
    const inside = Math.max(0, d * lean);
    put(
      KNEE + side,
      d * (0.12 + 0.12 * c) + lean * 0.06,
      hipY * 0.55 - 0.04 * inside,
      0.08 + 0.08 * c + 0.05 * inside,
      lean * 0.8
    );
    put(HIP + side, d * 0.09, hipY, -0.03 - 0.08 * c, lean);
    upper(SHOULDER + side, d * 0.14, rise, 0.06);
    upper(
      ELBOW + side,
      d * (0.3 - 0.01 * c),
      rise - 0.12 - 0.07 * c,
      0.08 + 0.08 * c
    );
    upper(
      HAND + side,
      d * (0.37 - 0.3 * c),
      rise - 0.19 + 0.04 * c,
      0.27 + 0.1 * c
    );
    upper(
      POLE + side,
      d * (0.47 + 0.11 * c),
      -0.28 + 0.38 * c,
      -0.3 - 0.54 * c
    );
  }
  upper(PELVIS, 0, 0.02, -0.03 - 0.08 * c);
  upper(CHEST, 0, rise - 0.02, 0.05);
  upper(HEAD, 0, rise + 0.22 - 0.1 * c, 0.09 + 0.04 * c);
}

type Part = [width: number, gap: boolean, ...joints: number[]];
// back to front; "gap" cuts a thin line of snow around a part where it crosses another, as the icon set does
const PARTS: Part[] = [
  [0.034, false, HAND, POLE],
  [0.034, false, HAND + 1, POLE + 1],
  [0.052, false, SKI_TAIL, SKI_BEND, SKI_TIP],
  [0.052, false, SKI_TAIL + 1, SKI_BEND + 1, SKI_TIP + 1],
  [0.12, true, BOOT, FOOT],
  [0.12, true, BOOT + 1, FOOT + 1],
  [0.11, true, FOOT, KNEE, HIP],
  [0.11, true, FOOT + 1, KNEE + 1, HIP + 1],
  [0.16, false, PELVIS, CHEST],
  [0.1, false, SHOULDER, SHOULDER + 1],
  [0.09, false, SHOULDER, ELBOW],
  [0.09, false, SHOULDER + 1, ELBOW + 1],
  [0.09, true, ELBOW, HAND],
  [0.09, true, ELBOW + 1, HAND + 1],
];

/** x, y: between the feet on the snow. size: body height in px. */
export function drawSkier(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  p: Pose,
  ink: string,
  snow: string
) {
  pose(p);
  g.lineCap = g.lineJoin = "round";
  const hx = x + J[HEAD * 2] * size;
  const hy = y + J[HEAD * 2 + 1] * size;
  const halo = Math.max(3, size * 0.09);
  const line = (part: Part) => {
    g.beginPath();
    g.moveTo(x + J[part[2] * 2] * size, y + J[part[2] * 2 + 1] * size);
    for (let i = 3; i < part.length; i++) {
      const j = part[i] as number;
      g.lineTo(x + J[j * 2] * size, y + J[j * 2 + 1] * size);
    }
    g.stroke();
  };
  // a knockout under the whole figure keeps him clear of poles, tracks and the guide line
  g.strokeStyle = snow;
  for (const part of PARTS) {
    g.lineWidth = part[0] * size + halo;
    line(part);
  }
  for (const part of PARTS) {
    if (part[1]) {
      g.strokeStyle = snow;
      g.lineWidth = part[0] * size + Math.max(2, size * 0.035);
      g.lineCap = "butt"; // no cut beyond the joints
      line(part);
      g.lineCap = "round";
    }
    g.strokeStyle = ink;
    g.lineWidth = part[0] * size;
    line(part);
  }
  g.beginPath();
  g.arc(hx, hy, 0.125 * size + Math.max(1.5, size * 0.03), 0, Math.PI * 2);
  g.fillStyle = snow;
  g.fill();
  g.beginPath();
  g.arc(hx, hy, 0.125 * size, 0, Math.PI * 2);
  g.fillStyle = ink;
  g.fill();
  // goggles: he looks at you
  g.strokeStyle = snow;
  g.lineWidth = size * 0.06;
  g.beginPath();
  g.moveTo(hx - size * 0.055, hy + size * 0.02);
  g.lineTo(hx + size * 0.055, hy + size * 0.02);
  g.stroke();
}

/** Upright pole standing at (x, y); tip is the knock-over angle. */
export function drawPole(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  width: number,
  tip: number
) {
  g.lineWidth = width;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + Math.sin(tip) * height, y - Math.cos(tip) * height);
  g.stroke();
}

/** Giant slalom gate: two thin poles with a flag panel between them, centred on x. */
export function drawPanel(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  width: number,
  shake: number
) {
  const half = height * 0.42;
  g.save();
  g.translate(x, y);
  g.transform(1, 0, shake, 1, 0, 0); // the panel shears, the feet stay
  drawPole(g, -half, 0, height, width * 0.6, 0);
  drawPole(g, half, 0, height, width * 0.6, 0);
  g.beginPath();
  g.roundRect(-half, -height, half * 2, height * 0.52, width * 0.4);
  g.fill();
  g.restore();
}
