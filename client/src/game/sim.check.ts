// Self-check of the simulation: node client/src/game/sim.check.ts
import assert from "node:assert/strict";
import {
  createBot,
  createRun,
  EVENT,
  TUNING,
  type Disc,
  type Input,
  type Tuning,
} from "./sim.ts";

function ride(
  disc: Disc,
  pilot: (i: Input) => Input,
  useSchuss: boolean,
  tuning: Tuning = TUNING
) {
  const run = createRun(disc, tuning);
  run.start();
  const s = run.state;
  const drive = createBot(run, useSchuss, tuning);
  let top = 0;
  let sum = 0;
  let steps = 0;
  let boosts = 0;
  let hits = 0;
  while (s.phase === "run" && steps < 120 * 200) {
    const events = run.step(pilot(drive()));
    top = Math.max(top, s.v + s.boost);
    sum += s.v + s.boost;
    boosts += events & EVENT.BOOST ? 1 : 0;
    hits += events & EVENT.HIT ? 1 : 0;
    steps++;
  }
  const kmh = (v: number) => Math.round(v * 36) / 10;
  return {
    phase: s.phase,
    time: s.time,
    gate: s.gate,
    gates: run.course.gates.length,
    length: Math.round(run.course.finishY),
    top: kmh(top),
    avg: kmh(sum / steps),
    boosts,
    hits,
  };
}

const same = (i: Input) => i;
for (const [disc, min, max, gateMin, gateMax] of [
  ["sl", 37, 44, 38, 46],
  ["gs", 55, 66, 32, 42],
] as const) {
  const good = ride(disc, same, true);
  const noBoost = ride(disc, same, true, { ...TUNING, boost: 0 });
  const noGlide = ride(disc, same, true, { ...TUNING, glide: 0 });
  const neither = ride(disc, same, true, { ...TUNING, boost: 0, glide: 0 });
  const noSchuss = ride(disc, same, false);
  const allSchuss = ride(disc, i => ({ dir: i.dir, schuss: true }), false);
  console.log(disc, good);
  console.log(disc, {
    noBoost: noBoost.time,
    noGlide: noGlide.time,
    neither: neither.time,
    noSchuss: [noSchuss.phase, noSchuss.time],
    allSchuss: `${allSchuss.phase} at gate ${allSchuss.gate}`,
  });
  assert.equal(good.phase, "finish", `${disc}: bot finishes`);
  assert.equal(good.gate, good.gates);
  assert.ok(
    good.gates >= gateMin && good.gates <= gateMax,
    `${disc}: ${good.gates} gates`
  );
  assert.ok(good.time >= min && good.time <= max, `${disc}: time ${good.time}`);
  assert.equal(
    allSchuss.phase,
    "out",
    `${disc}: Schuss through all turns misses gates`
  );
  assert.equal(noBoost.phase, "finish");
  assert.equal(noGlide.phase, "finish");
  assert.ok(noBoost.time > good.time, `${disc}: exit boost is faster`);
  assert.ok(noGlide.time > good.time, `${disc}: Schuss into turns is faster`);
  const gain = neither.time - good.time;
  assert.ok(gain >= 1 && gain <= 2.5, `${disc}: both together gain ${gain}`);
  assert.deepEqual(
    ride(disc, same, true),
    good,
    `${disc}: same inputs, same result`
  );
  assert.equal(
    ride(disc, () => ({ dir: 0, schuss: true }), true).phase,
    "out",
    `${disc}: a missed gate is detected`
  );
}

// the drawn line can be skied: the bot stays close to it from start to finish
for (const disc of ["sl", "gs"] as const) {
  const run = createRun(disc);
  const drive = createBot(run, true);
  run.start();
  let off = 0;
  while (run.state.phase === "run") {
    run.step(drive());
    off = Math.max(
      off,
      Math.abs(run.state.x - run.course.line[Math.floor(run.state.y)])
    );
  }
  console.log(disc, "max distance from the line", off.toFixed(2), "m");
  assert.ok(off < (disc === "sl" ? 1.5 : 3), `${disc}: line ${off}`);
}

// the start: a new press of Schuss, not a key that is already held
const run = createRun("sl");
assert.equal(run.step({ dir: 0, schuss: true }), 0);
run.step({ dir: 0, schuss: false });
assert.ok(run.step({ dir: 0, schuss: true }) & EVENT.START);
run.reset();
assert.equal(run.state.phase, "ready");
console.log("sim ok");
