/*
 * The slope on a 2D canvas, seen from below and above at 60 degrees: the skier comes towards the
 * camera, which never turns. Downhill (sim +y) is down on screen. Icons and the skier figure are in scene-icons.ts.
 */
import alea from "alea";
import {
  drawPanel,
  drawPole,
  drawSkier,
  FLAG,
  TREE,
  type Pose,
} from "./scene-icons";
import { EVENT, type Course, type Disc, type State } from "./sim";

type Theme = "dark" | "light";

const TILT = Math.sin(Math.PI / 3); // ground distances shortened by the 60 degree view
const SKIER_Y = 0.38; // from the top: the rest of the height shows what is coming
const NEARER = 0.24; // the lower edge is this much closer to the camera than the skier
const AHEAD = { sl: 17, gs: 31 }; // metres visible ahead, before the speed zoom
const POINTS = 220; // track samples
const STEP = 0.4; // metres between them
const DOTS = 120;
const MARKS = [".", ",", ":", "~"]; // characters of the site's mountain
// race red and blue; on the dark snow both keep more than 4:1 contrast
const GATE = { dark: ["#f0413a", "#4d86e8"], light: ["#d8352a", "#1b479c"] };

const damp = (from: number, to: number, rate: number, dt: number) =>
  to + (from - to) * Math.exp(-rate * dt);
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
/** repeatable pseudo random for a snow cell */
const hash = (i: number, j: number) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export async function createScene(
  canvas: HTMLCanvasElement,
  first: Course,
  opts: { theme: Theme; reducedMotion: boolean; discipline: Disc }
) {
  const g = canvas.getContext("2d")!;
  const treePath = new Path2D(TREE);
  const flagPath = new Path2D(FLAG);

  let course = first;
  let disc = opts.discipline;
  let theme = opts.theme;
  let snow = "";
  let ink = "";
  let red = "";
  let blue = "";
  let wood = ""; // trees: the line colour stepped back towards the snow, solid so they do not add up

  let W = 0;
  let H = 0;
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let slow = 0; // seconds of slow frames

  // the view this frame
  let ppm = 1; // px per metre at the skier
  let persp = 0;
  let camX = 0;
  let camY = 0;
  let camV = 0;
  let pull = 0;
  let ahead = AHEAD[disc];
  let stretch = 0; // boost: a short widening of the view
  let fresh = true;
  let lastY = 0;
  let time = 0;
  let unit = 60; // skier height in px

  const pose: Pose = { theta: 0, lean: 0, crouch: 0.2 };
  let hitAt = new Float32Array(0);
  let half = 0; // half width of the set course, from its gates
  let trees = new Float32Array(0); // x, y, size; far ones first
  const track = new Float32Array(POINTS * 4); // left x, y, right x, y
  let samples = 0;
  let trackY = 0;
  let trackX = 0;
  const dots = new Float32Array(DOTS * 8); // x, y, height, vx, vy, vh, life, colour
  let dot = 0;
  let spray = 0;
  let themeFrame = 0;
  let lastPrev: State | null = null;
  let lastCur: State | null = null;
  let lastAlpha = 0;

  function colours() {
    const css = getComputedStyle(document.documentElement);
    snow =
      css.getPropertyValue("--bg").trim() ||
      (theme === "dark" ? "#131a22" : "#eff3f6");
    ink =
      css.getPropertyValue("--text").trim() ||
      (theme === "dark" ? "#eef3f8" : "#17212c");
    [red, blue] = GATE[theme];
    // the canvas resolves any CSS colour to #rrggbb, then mix
    const rgb = (colour: string) => {
      g.fillStyle = colour;
      return parseInt(String(g.fillStyle).slice(1), 16);
    };
    const a = rgb(snow);
    const b = rgb(ink);
    const k = theme === "dark" ? 0.2 : 0.36;
    wood = `rgb(${[16, 8, 0].map(n => Math.round(((a >> n) & 255) * (1 - k) + ((b >> n) & 255) * k)).join(",")})`;
  }

  function reset() {
    samples = 0;
    fresh = true;
    stretch = 0;
    dots.fill(0);
    hitAt.fill(-1);
  }

  function setCourse(next: Course, d: Disc) {
    course = next;
    disc = d;
    ahead = AHEAD[d];
    hitAt = new Float32Array(next.gates.length);
    const middle = (y: number) =>
      next.center[clamp(Math.round(y), 0, next.center.length - 1)];
    half = Math.max(...next.gates.map(it => Math.abs(it.outer - middle(it.y))));
    const edge = half * 1.3; // where the trees begin
    const random = alea(`trees-${d}`);
    const list: number[] = [];
    for (let y = -40; y < next.finishY + 90; y += 3.4) {
      for (const side of [-1, 1]) {
        if (random() > 0.3) continue;
        list.push(
          middle(y) + side * (edge + random() ** 2 * 9),
          y + random() * 2,
          0.7 + random() * 0.6
        );
      }
    }
    trees = new Float32Array(list);
    reset();
  }

  function resize(w: number, h: number) {
    W = w;
    H = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  // ground position -> screen; depth() is the size factor there
  const depth = (wy: number) => 1 / Math.max(0.5, 1 - (wy - camY) * persp);
  const sx = (wx: number, wy: number) => W / 2 + (wx - camX) * ppm * depth(wy);
  const sy = (wy: number) => H * SKIER_Y + (wy - camY) * TILT * ppm * depth(wy);

  function icon(path: Path2D, x: number, y: number, size: number) {
    g.save();
    g.translate(x - size / 2, y - size * 0.94);
    g.scale(size / 256, size / 256);
    g.fill(path);
    g.restore();
  }

  function emit(
    x: number,
    y: number,
    vx: number,
    vy: number,
    vh: number,
    life: number,
    colour: number
  ) {
    dots.set([x, y, 0.1, vx, vy, vh, life, colour], dot * 8);
    dot = (dot + 1) % DOTS;
  }

  function puff(x: number, y: number, count: number, colour: number) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const force = 2 + Math.random() * 3;
      emit(
        x,
        y,
        Math.cos(a) * force,
        Math.sin(a) * force,
        1 + Math.random() * 2.5,
        0.35 + Math.random() * 0.3,
        colour
      );
    }
  }

  function ground(yMin: number, yMax: number) {
    // a few characters fixed to the snow, denser towards the edges: they stream past and give the speed
    const cell = disc === "sl" ? 3.5 : 6;
    g.fillStyle = ink;
    g.font = `${Math.round(unit * 0.24)}px ui-monospace, Menlo, monospace`;
    g.textAlign = "center";
    const half = (W / 2 / ppm) * 1.4;
    for (let j = Math.floor(yMin / cell); j * cell < yMax; j++) {
      for (
        let i = Math.floor((camX - half) / cell);
        i * cell < camX + half;
        i++
      ) {
        const r = hash(i, j);
        const x = (i + hash(j, i)) * cell;
        const y = (j + hash(i + 7, j)) * cell;
        const edge =
          Math.abs(
            x - course.center[clamp(Math.round(y), 0, course.center.length - 1)]
          ) > half;
        if (r > (edge ? 0.6 : 0.2)) continue;
        g.globalAlpha = edge ? 0.34 : 0.22;
        g.fillText(
          MARKS[Math.floor(hash(i, j + 3) * MARKS.length)],
          sx(x, y),
          sy(y)
        );
      }
    }
  }

  /** the dyed blue line of a race course, dashed and faint */
  function guide(yMin: number, yMax: number) {
    g.strokeStyle = blue;
    g.globalAlpha = 0.4;
    g.lineWidth = Math.max(1.5, unit * 0.035);
    g.beginPath();
    const end = Math.min(yMax, course.finishY);
    for (let y = Math.max(0, Math.floor(yMin / 2.4) * 2.4); y < end; y += 2.4) {
      const a = Math.floor(y);
      const b = Math.min(course.line.length - 1, a + 1);
      const x = course.line[a] + (course.line[b] - course.line[a]) * (y - a);
      const x2 =
        course.line[a] + (course.line[b] - course.line[a]) * (y - a + 1.1);
      g.moveTo(sx(x, y), sy(y));
      g.lineTo(sx(x2, y + 1.1), sy(y + 1.1));
    }
    g.stroke();
  }

  function tracks(x: number, y: number, theta: number, load: number) {
    const off = (0.23 * unit) / ppm;
    const rx = Math.cos(theta) * off;
    const ry = -Math.sin(theta) * off * TILT;
    if (!samples || Math.hypot(x - trackX, y - trackY) >= STEP) {
      track.copyWithin(0, 4);
      track.set([x - rx, y - ry, x + rx, y + ry], (POINTS - 1) * 4);
      samples = Math.min(POINTS, samples + 1);
      trackX = x;
      trackY = y;
    }
    const shown = Math.min(samples, Math.round(90 + 110 * stretch));
    g.strokeStyle = ink;
    g.lineWidth = unit * 0.035 * (1 + Math.min(1, load / 20) * 0.7);
    // three pieces, older ones fainter
    for (let band = 0; band < 3; band++) {
      g.globalAlpha = 0.09 + band * 0.08;
      g.beginPath();
      const from = POINTS - shown + Math.floor((shown * band) / 3);
      const to = POINTS - shown + Math.floor((shown * (band + 1)) / 3);
      for (let side = 0; side < 4; side += 2) {
        for (let i = from; i <= Math.min(to, POINTS - 1); i++) {
          const wx = track[i * 4 + side];
          const wy = track[i * 4 + side + 1];
          if (i === from) g.moveTo(sx(wx, wy), sy(wy));
          else g.lineTo(sx(wx, wy), sy(wy));
        }
        if (band === 2) {
          const s = side ? 1 : -1;
          g.lineTo(sx(x + s * rx, y + s * ry), sy(y + s * ry));
        }
      }
      g.stroke();
    }
  }

  function gate(i: number, passed: number) {
    const it = course.gates[i];
    const d = depth(it.y);
    const y = sy(it.y);
    const age = hitAt[i] < 0 ? Infinity : time - hitAt[i];
    // passed gates fade, the coming ones are what counts
    const fade =
      i >= passed ? 1 : 0.35 + 0.65 * Math.exp(Math.min(0, it.y - camY) / 3);
    const colour = it.red ? red : blue;
    g.fillStyle = g.strokeStyle = colour;
    const size = unit * d;
    for (let outer = 1; outer >= 0; outer--) {
      const wx = outer ? it.outer : it.x;
      g.globalAlpha = (outer ? 0.42 : 1) * fade;
      if (disc === "sl") {
        // knocked flat away from the skier, then it swings back up
        let tip = 0;
        if (!outer && age < 3)
          tip =
            -it.side *
            1.45 *
            (age < 0.09
              ? age / 0.09
              : Math.exp(-(age - 0.09) * 2.6) * Math.cos((age - 0.09) * 7.5));
        const x = sx(wx, it.y);
        drawPole(
          g,
          x,
          y,
          size * (outer ? 0.6 : 0.85),
          size * (outer ? 0.06 : 0.12),
          tip
        );
        if (!outer)
          g.fillRect(
            x - size * 0.09,
            y - size * 0.03,
            size * 0.18,
            size * 0.06
          );
      } else {
        const height = size * (outer ? 0.68 : 0.8);
        const shake =
          !outer && age < 1.5
            ? Math.exp(-age * 4) * Math.sin(age * 28) * 0.45
            : 0;
        // the panel reaches from the turning pole away from the side the skier passes
        const x = sx(wx, it.y) + (outer ? 1 : -1) * it.side * height * 0.42;
        drawPanel(g, x, y, height, size * 0.11, shake);
      }
    }
    g.globalAlpha = 1;
  }

  function startAndFinish(yMin: number, yMax: number) {
    g.fillStyle = g.strokeStyle = ink;
    g.globalAlpha = 1;
    if (yMin < 0) {
      // start: two posts and the wand
      const d = depth(0);
      const w = Math.max(1.4, (unit * 0.95) / ppm);
      const h = unit * 0.5 * d;
      drawPole(g, sx(-w, 0), sy(0), h, unit * 0.11, 0);
      drawPole(g, sx(w, 0), sy(0), h, unit * 0.11, 0);
      g.lineWidth = unit * 0.035;
      g.beginPath();
      g.moveTo(sx(-w, 0), sy(0) - h * 0.35);
      g.lineTo(sx(w, 0), sy(0) - h * 0.35);
      g.stroke();
    }
    const fy = course.finishY;
    if (yMax < fy - 5) return;
    const mid =
      course.center[Math.min(course.center.length - 1, Math.round(fy))];
    const wide = half * 0.75;
    const cell = wide / 8;
    for (let row = 0; row < 2; row++) {
      const near = fy + row * cell;
      const far = near + cell;
      for (let i = row; i < 16; i += 2) {
        const x0 = mid - wide + i * cell;
        g.beginPath();
        g.moveTo(sx(x0, near), sy(near));
        g.lineTo(sx(x0 + cell, near), sy(near));
        g.lineTo(sx(x0 + cell, far), sy(far));
        g.lineTo(sx(x0, far), sy(far));
        g.fill();
      }
    }
    const size = unit * 1.3 * depth(fy);
    icon(flagPath, sx(mid - wide - cell, fy), sy(fy), size);
    icon(flagPath, sx(mid + wide + cell * 2, fy), sy(fy), size);
  }

  function forest(yMin: number, yMax: number) {
    g.fillStyle = wood;
    g.globalAlpha = 1;
    for (let i = 0; i < trees.length; i += 3) {
      const y = trees[i + 1];
      if (y > yMax || y < yMin) continue;
      const size = unit * 1.35 * trees[i + 2] * depth(y);
      const x = sx(trees[i], y);
      if (x > -size && x < W + size) icon(treePath, x, sy(y), size);
    }
  }

  function particles(dt: number) {
    const drag = Math.exp(-3 * dt);
    for (let i = 0; i < DOTS; i++) {
      const k = i * 8;
      if (dots[k + 6] <= 0) continue;
      dots[k + 6] -= dt;
      dots[k + 3] *= drag;
      dots[k + 4] *= drag;
      dots[k + 5] -= 9 * dt;
      dots[k] += dots[k + 3] * dt;
      dots[k + 1] += dots[k + 4] * dt;
      dots[k + 2] = Math.max(0, dots[k + 2] + dots[k + 5] * dt);
      const life = dots[k + 6];
      if (life <= 0) continue;
      const d = depth(dots[k + 1]);
      g.fillStyle = dots[k + 7] === 1 ? red : dots[k + 7] === 2 ? blue : ink;
      g.globalAlpha = Math.min(1, life * 3) * 0.6;
      g.beginPath();
      g.arc(
        sx(dots[k], dots[k + 1]),
        sy(dots[k + 1]) - dots[k + 2] * ppm * d * 0.8,
        unit * (0.025 + life * 0.05) * d,
        0,
        Math.PI * 2
      );
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function render(prev: State, cur: State, alpha: number, dt: number) {
    if (!W || !H) return;
    lastPrev = prev;
    lastCur = cur;
    lastAlpha = alpha;
    // a frame that takes long twice in a row and more: give up resolution, not smoothness
    if (dt > 1 / 25 && dt < 0.2) slow += dt;
    else slow = Math.max(0, slow - dt);
    if (slow > 1.5 && dpr > 1) {
      slow = 0;
      dpr = Math.max(1, dpr - 0.5);
      resize(W, H);
    }
    dt = Math.min(dt, 1 / 20);
    time += dt;

    const x = prev.x + (cur.x - prev.x) * alpha;
    const y = prev.y + (cur.y - prev.y) * alpha;
    const theta = prev.theta + (cur.theta - prev.theta) * alpha;
    if (y < lastY - 3) reset();
    lastY = y;

    const running = cur.phase === "run";
    const tuck = cur.schuss
      ? cur.dir
        ? 0.55
        : 1
      : 0.12 + 0.18 * Math.abs(cur.edge);
    const lean = clamp(cur.edge * 0.46, -0.29, 0.29); // restrained: never more than about 17 degrees
    if (fresh) {
      camX = x;
      camV = pull = 0;
    }
    pose.theta = theta;
    pose.lean = fresh ? lean : damp(pose.lean, lean, 11, dt);
    pose.crouch = fresh ? tuck : damp(pose.crouch, tuck, 9, dt);
    fresh = false;

    // view: a little wider with speed, and for a moment on a boost
    const speed = cur.v + cur.boost;
    ahead = damp(
      ahead,
      AHEAD[disc] * (1 + 0.14 * clamp((speed - 8) / 14, 0, 1)),
      1.2,
      dt
    );
    stretch = damp(
      stretch,
      cur.boostLeft > 0 ? 1 : 0,
      cur.boostLeft > 0 ? 7 : 2.5,
      dt
    );
    const zoom = opts.reducedMotion ? 1 : 1 + 0.07 * stretch;
    persp = NEARER / (ahead * zoom);
    ppm = (H * (1 - SKIER_Y) * (1 - NEARER)) / (ahead * zoom * TILT);
    unit = clamp(Math.min(H * 0.125, W * 0.17), 48, 84);
    camY = y;

    // sideways: still inside the window, then a soft critically damped spring back to the middle
    const off = x - camX;
    const px = Math.abs(off) * ppm;
    const out = px > W * 0.075 ? 1 : 0;
    pull = damp(pull, out, out ? 7 : 0.8, dt);
    const stiff = 4.5 * 4.5 * (pull + 40 * clamp(px / W - 0.14, 0, 0.2));
    camV += (stiff * off - 2 * 4.5 * camV) * dt;
    camX += camV * dt;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = snow;
    g.fillRect(0, 0, W, H);
    g.lineCap = "round";
    g.lineJoin = "round";

    const yMin = y - ahead * 1.5;
    const yMax = y + ahead * 1.5;
    ground(yMin, yMax);
    guide(yMin, yMax);
    tracks(x, y, theta, cur.load);
    startAndFinish(yMin, yMax);
    forest(yMin, y);

    // from far to near: what he has passed, then the skier, then the coming gates
    const gates = course.gates;
    let i = 0;
    for (; i < gates.length && gates[i].y <= y; i++)
      if (gates[i].y > yMin) gate(i, cur.gate);

    // snow off the outer ski, by edge and load
    if (running && Math.abs(cur.edge) > 0.3 && dt > 0) {
      spray += dt * clamp(cur.load / 16, 0, 1) * (opts.reducedMotion ? 8 : 55);
      const side = -Math.sign(cur.edge); // right turn: the left ski is outside
      const nx = Math.cos(theta) * side;
      const ny = -Math.sin(theta) * side;
      const reach = (0.25 * unit) / ppm;
      for (; spray >= 1; spray--) {
        const v = 1.5 + Math.random() * 3.5;
        const back = Math.random() * 1.2;
        emit(
          x + nx * reach - Math.sin(theta) * back,
          y + ny * reach - Math.cos(theta) * back,
          nx * v,
          ny * v + speed * 0.25,
          0.8 + Math.random() * 2,
          0.25 + Math.random() * 0.3,
          0
        );
      }
    }
    particles(dt);
    drawSkier(g, sx(x, y), sy(y), unit, pose, ink, snow);

    for (; i < gates.length && gates[i].y < yMax; i++) gate(i, cur.gate);
    forest(y, yMax);
  }

  colours();
  setCourse(course, disc);
  resize(canvas.clientWidth || 390, canvas.clientHeight || 560);

  return {
    render,
    onEvents(mask: number, state: State) {
      const i = state.gate - 1;
      if (mask & EVENT.HIT && course.gates[i]) {
        hitAt[i] = time;
        puff(
          course.gates[i].x,
          course.gates[i].y,
          opts.reducedMotion ? 4 : 14,
          course.gates[i].red ? 1 : 2
        );
      }
      if (mask & EVENT.BOOST)
        puff(state.x, state.y - 0.8, opts.reducedMotion ? 4 : 16, 0);
    },
    resize(w: number, h: number) {
      resize(w, h);
    },
    setTheme(next: string) {
      theme = next === "light" ? "light" : "dark";
      // the class on <html> changes after this call, so read the colours one frame later
      cancelAnimationFrame(themeFrame);
      themeFrame = requestAnimationFrame(() => {
        colours();
        if (lastPrev && lastCur) render(lastPrev, lastCur, lastAlpha, 0);
      });
    },
    setCourse,
    dispose() {
      cancelAnimationFrame(themeFrame);
      lastPrev = lastCur = null;
      samples = 0;
      trees = new Float32Array(0);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
