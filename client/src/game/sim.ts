/*
 * Ski race simulation: no DOM, no drawing, fixed step, deterministic.
 * World in metres, x sideways, y downhill. theta is the heading, 0 = fall line, positive = right (+x).
 *
 * The turn model (eased edge pressure, carve charge, turning the velocity at
 * authority * v / (v² + v0²), Schuss push along the skis, skid scrub) is adapted from
 * SnowGlider, https://github.com/den-run-ai/snowglider, MIT licence, see CREDITS.md.
 */

export const DT = 1 / 120;
export const BRUSH = { sl: 0.9, gs: 1 }; // how far the skier may be on the wrong side of a pole
const THETA_MAX = (75 * Math.PI) / 180;
const SOFT = 0.5; // rad before the limit where a turn starts to ease off

export type Disc = "sl" | "gs";
export type Input = { dir: -1 | 0 | 1; schuss: boolean };

export const TUNING = {
  authority: { sl: 42, gs: 48 }, // turn radius is (v² + v0²) / authority
  lowSpeed: 3, // v0, where the angular response peaks
  pivot: 1.15, // a fresh edge turns this much tighter ...
  carve: 0.9, // ... than a carve that has built up
  carveBuild: 1.5,
  carveRelease: 3,
  response: { sl: 15, gs: 7 }, // edge pressure per second, 1 / time constant
  releaseBoost: 1.8, // letting go is faster than setting the edge
  aid: 0.45, // turning towards the ideal line grips this much more, away from it less
  schussRadius: { sl: 2.8, gs: 2.4 },
  tuckTau: 0.4, // Schuss alone brings the skis to the fall line
  gravity: { sl: 2.2, gs: 3.1 }, // along the fall line, m/s²
  drag: { sl: 0.017, gs: 0.0068 },
  tuckDrag: 0.75, // share of the drag left in Schuss (SnowGlider TUCK_DRAG_FACTOR)
  tuckPush: 0.7, // m/s² from Schuss
  alongSki: 0.45, // part of the push that follows the skis while edged
  skid: 0.13, // wash-out of a fresh edge, per second
  turnTax: 0.032, // per second, faded out by a carve
  loadScrub: { sl: 0.012, gs: 0.011 }, // times lateral acceleration
  schussScrub: 0.6,
  push: { sl: 5, gs: 8 }, // start speed
  boost: 0.04, // exit push, share of speed
  boostRamp: 0.3,
  boostFade: 0.6,
  boostWindow: 0.35,
  realTurn: (22 * Math.PI) / 180,
  glide: 0.18, // less scrub when Schuss goes into a turn
  glideFor: 0.5,
  glideHold: 0.15,
  glideGrace: 0.1,
};
export type Tuning = typeof TUNING;

export type SectionKind = "normal" | "wide" | "double" | "vertical";

export type Gate = {
  x: number; // turning pole
  y: number;
  side: -1 | 1; // side of the turning pole the skier passes on
  outer: number; // x of the outer pole
  red: boolean;
  section: SectionKind;
};

export type Course = {
  disc: Disc;
  gates: Gate[];
  finishY: number;
  splits: number[]; // y of the three intermediate times
  ref: { x: number; y: number; bulge: number }[]; // bot targets
  line: Float32Array; // ideal line, x for every metre of y
  center: Float32Array; // middle of the piste, x for every metre of y
};

type Section = [kind: SectionKind, count: number, drift?: number];

const COURSES: Record<Disc, Section[]> = {
  sl: [
    ["normal", 6],
    ["wide", 2, 0.7],
    ["normal", 2],
    ["vertical", 3],
    ["normal", 3, -0.6],
    ["double", 1],
    ["wide", 3, -0.7],
    ["vertical", 2],
    ["normal", 2],
    ["double", 1],
    ["normal", 2, 0.5],
    ["vertical", 5],
    ["wide", 2, 0.4],
    ["vertical", 4],
    ["normal", 2, -0.5],
  ],
  gs: [
    ["normal", 4],
    ["wide", 2, 2.7],
    ["normal", 1],
    ["double", 1],
    ["wide", 2, -1.8],
    ["vertical", 2],
    ["normal", 2, -2.2],
    ["double", 1],
    ["vertical", 3],
    ["wide", 2, 2.2],
    ["normal", 2, 1],
    ["vertical", 4],
    ["normal", 2, -1],
  ],
};

// dy: distance to the gate before, amp: how far the line swings from the middle
const SHAPE = {
  sl: {
    clear: 1.2,
    width: 5,
    normal: { dy: 8.6, amp: 2.4 },
    wide: { dy: 9.9, amp: 3 },
    vertical: { dy: 5.6, amp: 0.7 },
    double: { dy: 9, amp: 2.05, pair: 6.2, bulge: 0.9 },
    first: 14,
    run: 14,
  },
  gs: {
    clear: 2.2,
    width: 8,
    normal: { dy: 30, amp: 8.5 },
    wide: { dy: 34, amp: 10.6 },
    vertical: { dy: 19, amp: 1.7 },
    double: { dy: 30, amp: 7.5, pair: 20, bulge: 2 },
    first: 35,
    run: 35,
  },
};

function layout(disc: Disc) {
  const shape = SHAPE[disc];
  const gates: Gate[] = [];
  const ref: Course["ref"] = [{ x: 0, y: 0, bulge: 0 }];
  const centers: [number, number][] = [[0, 0]];
  let y = 0;
  let cx = 0;
  let side: -1 | 1 = 1;
  const add = (
    section: SectionKind,
    amp: number,
    dy: number,
    bulge: number
  ) => {
    y += dy;
    const x = cx + side * (amp - shape.clear);
    gates.push({
      x,
      y,
      side,
      outer: x + side * shape.width,
      red: gates.length % 2 === 0,
      section,
    });
    ref.push({ x: cx + side * amp, y, bulge: side * bulge });
    centers.push([y, cx]);
  };
  let previous: SectionKind | undefined;
  for (const [kind, count, drift = 0] of COURSES[disc]) {
    for (let i = 0; i < count; i++) {
      side = side === 1 ? -1 : 1;
      cx += drift;
      // into a vertical and out of it the distance is a normal one
      const change =
        i === 0 && (kind === "vertical") !== (previous === "vertical");
      const dy = !gates.length
        ? shape.first
        : change
          ? shape.normal.dy
          : shape[kind].dy;
      add(kind, shape[kind].amp, dy, 0);
      // double: a second gate for the same turn, held as one long arc
      if (kind === "double")
        add(kind, shape.double.amp, shape.double.pair, shape.double.bulge);
    }
    previous = kind;
  }
  const finishY = y + shape.run;
  ref.push(
    { x: cx, y: finishY, bulge: 0 },
    { x: cx, y: finishY + 80, bulge: 0 }
  );
  centers.push([finishY, cx], [finishY + 80, cx]);
  return { gates, ref, finishY, centers };
}

function refX(ref: Course["ref"], y: number) {
  let i = 1;
  while (i < ref.length - 1 && ref[i].y < y) i++;
  const a = ref[i - 1];
  const b = ref[i];
  const t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
  return (
    a.x +
    ((b.x - a.x) * (1 - Math.cos(Math.PI * t))) / 2 +
    b.bulge * Math.sin(Math.PI * t)
  );
}

export type Phase = "ready" | "run" | "finish" | "out";

const newState = () => ({
  phase: "ready" as Phase,
  x: 0,
  y: 0,
  v: 0, // m/s without the exit push
  theta: 0,
  omega: 0,
  boost: 0, // extra m/s from a clean exit; shown speed is v + boost
  t: 0, // running clock in seconds
  time: 0, // final time
  gate: 0, // next gate, equal to the gates passed
  split: 0, // splits taken
  splits: [0, 0, 0],
  edge: 0, // eased edge pressure, -1 left to 1 right: lean the skier with this
  carve: 0, // 0 to 1, builds while a turn is held
  tuck: 0, // 0 to 1, how far the skier is down in Schuss
  hit: -1, // gate whose pole was touched last
  load: 0, // lateral acceleration, for spray and track width
  dir: 0, // applied input
  schuss: false,
  boostLeft: 0,
  boostAdd: 0,
  turned: 0, // heading change of the current turn
  exitLeft: 0,
  tucked: 0, // how long Schuss was held outside a turn
  sinceTuck: 1,
  glideLeft: 0,
  wasSchuss: true, // a key that is already held is not a new press
});
export type State = ReturnType<typeof newState>;

/* Bits returned by step(). HIT and GATE mean gate number state.gate - 1, SPLIT means state.split - 1. */
export const EVENT = {
  START: 1,
  GATE: 2,
  HIT: 4,
  BOOST: 8,
  SPLIT: 16,
  OUT: 32,
  FINISH: 64,
};

export type Run = {
  course: Course;
  state: State;
  prev: State; // the state one step earlier, for interpolation
  step: (input: Input) => number;
  start: () => number;
  reset: () => void;
};

export function createRun(disc: Disc | Course, T: Tuning = TUNING): Run {
  const course = typeof disc === "string" ? makeCourse(disc) : disc;
  const run: Run = {
    course,
    state: newState(),
    prev: newState(),
    step: input => step(run, input, T),
    start: () => {
      if (run.state.phase !== "ready") return 0;
      run.state.phase = "run";
      run.state.v = T.push[course.disc];
      return EVENT.START;
    },
    reset: () => {
      Object.assign(run.state, newState());
      Object.assign(run.prev, newState());
    },
  };
  return run;
}

function step(run: Run, input: Input, T: Tuning) {
  const { course, state: s, prev } = run;
  const disc = course.disc;
  Object.assign(prev, s); // splits is shared, everything else is a number
  let events = 0;
  if (s.phase === "ready") {
    if (input.schuss && !s.wasSchuss) events = run.start();
    s.wasSchuss = input.schuss;
    if (!events) return 0;
  }
  const running = s.phase === "run";
  const dir = running ? input.dir : 0;
  const schuss = running && input.schuss;

  // exit push: Schuss pressed right after a real turn
  const steered = s.dir;
  if (dir !== s.dir) {
    if (s.dir !== 0 && s.turned > T.realTurn) s.exitLeft = T.boostWindow;
    if (dir !== 0) {
      if (s.sinceTuck <= T.glideGrace && s.tucked >= T.glideHold)
        s.glideLeft = T.glideFor;
      s.turned = 0;
    }
    s.dir = dir;
  }
  if (schuss && !s.wasSchuss && s.exitLeft > 0) {
    s.exitLeft = 0;
    s.turned = 0;
    s.boostLeft = T.boostRamp;
    s.boostAdd = (T.boost * s.v) / T.boostRamp;
    if (T.boost) events |= EVENT.BOOST;
  }
  s.wasSchuss = schuss;
  s.schuss = schuss;
  s.tuck += ((schuss ? 1 : 0) - s.tuck) * (DT / 0.12);
  if (schuss && dir === 0) {
    s.tucked += DT;
    s.sinceTuck = 0;
  } else {
    s.sinceTuck += DT;
    if (s.sinceTuck > T.glideGrace) s.tucked = 0;
  }

  // edge pressure moves continuously through neutral on a reversal
  const response = T.response[disc] * (dir === 0 ? T.releaseBoost : 1);
  const filtered = dir + (s.edge - dir) * Math.exp(-response * DT);
  s.edge = Math.abs(filtered) < 1e-4 ? 0 : filtered;
  if (dir === 0) s.carve = Math.max(0, s.carve - DT * T.carveRelease);
  else if (dir === steered) s.carve = Math.min(1, s.carve + DT * T.carveBuild);
  else s.carve = 0;

  let v = s.v;
  let theta = s.theta;
  // turn the direction of travel, which keeps the speed
  if (s.edge !== 0) {
    const fresh = dir * s.edge > 0 ? 1 - s.carve : 0;
    let authority = T.authority[disc] * (T.carve + (T.pivot - T.carve) * fresh);
    // a quiet help for people: nobody should feel it, but late keys are forgiven
    const ahead = refX(course.ref, s.y + v * 0.5) - s.x - v * 0.5 * theta;
    const wanted = Math.max(-1, Math.min(1, (ahead * s.edge) / 0.8));
    authority *= 1 + T.aid * wanted;
    if (schuss) authority /= T.schussRadius[disc];
    const rate = (authority * v) / (v * v + T.lowSpeed * T.lowSpeed);
    const room = Math.max(0, THETA_MAX - Math.sign(s.edge) * theta);
    theta +=
      Math.sign(s.edge) *
      Math.min(room, Math.abs(s.edge) * rate * DT * Math.min(1, room / SOFT));
  }
  if (dir === 0 && (schuss || !running)) theta -= theta * (DT / T.tuckTau);
  s.load = (Math.abs(theta - s.theta) / DT) * v;
  if (dir !== 0 && dir * (theta - s.theta) > 0)
    s.turned += dir * (theta - s.theta);

  // gravity and the Schuss push act on the velocity, so they also bring it downhill
  let vx = v * Math.sin(theta);
  let vy = v * Math.cos(theta);
  vy += T.gravity[disc] * DT;
  if (schuss) {
    const impulse = T.tuckPush * DT;
    const along = T.alongSki * Math.abs(s.edge);
    vx += impulse * along * Math.sin(theta);
    vy += impulse * (along * Math.cos(theta) + 1 - along);
  }
  v = Math.hypot(vx, vy);
  theta = Math.min(THETA_MAX, Math.max(-THETA_MAX, Math.atan2(vx, vy)));

  // a skidding edge loses speed, a carve that has built up holds it
  let scrub = 0;
  if (dir !== 0) {
    const skid =
      (T.skid * (1 - 0.92 * s.carve) + T.turnTax * (1 - s.carve)) *
      (1 - 0.85 * Math.abs(s.edge));
    scrub = skid * v + T.loadScrub[disc] * s.load * (1 - 0.3 * s.carve);
    if (schuss) scrub *= T.schussScrub;
    if (s.glideLeft > 0) scrub *= 1 - T.glide;
  }
  const drag = T.drag[disc] * v * v * (schuss && dir === 0 ? T.tuckDrag : 1);
  s.v = Math.max(3, v - (drag + scrub) * DT);
  s.omega = (theta - s.theta) / DT;
  s.theta = theta;

  if (s.boostLeft > 0) {
    s.boost += s.boostAdd * DT;
    s.boostLeft -= DT;
  } else s.boost -= (s.boost * DT) / T.boostFade;
  s.exitLeft -= DT;
  s.glideLeft -= DT;

  if (!running) {
    // glide out after the finish, stop quickly after missing a gate
    s.v = Math.max(0, prev.v - (s.phase === "out" ? 16 : 7) * DT - 0.008);
    s.boost = 0;
  }

  const speed = s.v + s.boost;
  s.x += speed * Math.sin(s.theta) * DT;
  s.y += speed * Math.cos(s.theta) * DT;
  if (!running) return events;

  const t0 = s.t;
  s.t += DT;
  const crossed = (y: number) => (y - prev.y) / (s.y - prev.y);
  const gate = course.gates[s.gate];
  if (gate && s.y >= gate.y) {
    const x = prev.x + (s.x - prev.x) * crossed(gate.y);
    const brush = BRUSH[disc];
    const offset = gate.side * (x - gate.x); // positive on the correct side of the pole
    if (offset < -brush || offset > Math.abs(gate.outer - gate.x) + brush) {
      s.phase = "out";
      return events | EVENT.OUT;
    }
    events |= EVENT.GATE;
    if (offset < brush) {
      s.hit = s.gate;
      events |= EVENT.HIT;
    }
    s.gate++;
  }
  if (s.split < 3 && s.y >= course.splits[s.split]) {
    s.splits[s.split] = t0 + DT * crossed(course.splits[s.split]);
    s.split++;
    events |= EVENT.SPLIT;
  }
  if (s.y >= course.finishY) {
    s.time = t0 + DT * crossed(course.finishY);
    s.phase = "finish";
    events |= EVENT.FINISH;
  }
  return events;
}

/*
 * A racer that only uses the three inputs: it tries each pair of the next two moves on a copy
 * of the run and keeps the one closest to the ideal line. It is what checks the courses.
 */
export function createBot(
  run: Run,
  useSchuss: boolean,
  T: Tuning = TUNING
): () => Input {
  const probe = createRun(run.course, T);
  const moves: Input[] = [0, -1, 1].map(d => ({
    dir: d as Input["dir"],
    schuss: useSchuss && d === 0,
  }));
  let input = moves[0];
  let wait = 0;
  return () => {
    if (wait-- > 0) return input;
    wait = 5;
    let best = Infinity;
    for (const first of moves)
      for (const second of moves) {
        Object.assign(probe.state, run.state);
        probe.state.splits = [0, 0, 0];
        const p = probe.state;
        let cost = 0;
        const hold = run.course.disc === "sl" ? 24 : 40;
        for (let i = 1; i <= hold * 4 && p.phase === "run"; i++) {
          probe.step(i <= hold ? first : second);
          if (i % 6 === 0) cost += (p.x - refX(run.course.ref, p.y)) ** 2;
        }
        if (p.phase === "out") cost += 1e6;
        // small preference for keeping the current input, so it does not chatter
        cost *= first.dir === input.dir ? 1 : 1.03;
        if (cost < best) {
          best = cost;
          input = first;
        }
      }
    return input;
  };
}

export function makeCourse(disc: Disc): Course {
  const { gates, ref, finishY, centers } = layout(disc);
  const length = Math.ceil(finishY + 80);
  const course: Course = {
    disc,
    gates,
    finishY,
    ref,
    splits: [0.25, 0.5, 0.75].map(f => f * finishY),
    line: new Float32Array(length),
    center: new Float32Array(length),
  };
  // the ideal line is what the bot aims for; sim.check.ts makes sure it can be skied
  for (let y = 0; y < length; y++) course.line[y] = refX(ref, y);
  for (let y = 0, i = 1; y < length; y++) {
    while (i < centers.length - 1 && centers[i][0] < y) i++;
    const [y0, x0] = centers[i - 1];
    const [y1, x1] = centers[i];
    course.center[y] =
      x0 + (x1 - x0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
  }
  return course;
}
