import test from "node:test";
import assert from "node:assert/strict";

import { isOpenPalm, updateGestureHold } from "../gesture-logic.js";

function createOpenPalm(scale = 1) {
  const landmarks = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const positions = {
    0: [0, 0],
    4: [-1.2, 1.1],
    6: [-0.6, 1.6],
    8: [-0.8, 2.2],
    9: [0, 1],
    10: [0, 1.7],
    12: [0, 2.4],
    14: [0.5, 1.6],
    16: [0.7, 2.2],
    18: [0.9, 1.4],
    20: [1.3, 2],
  };

  for (const [index, [x, y]] of Object.entries(positions)) {
    landmarks[Number(index)] = { x: x * scale, y: y * scale, z: 0 };
  }

  return landmarks;
}

test("recognizes an open palm with four extended fingers and a separated thumb", () => {
  assert.equal(isOpenPalm(createOpenPalm()), true);
});

test("rejects a fist", () => {
  const landmarks = createOpenPalm();
  for (const tip of [8, 12, 16, 20]) {
    landmarks[tip] = { x: 0, y: 0.8, z: 0 };
  }

  assert.equal(isOpenPalm(landmarks), false);
});

test("rejects a pinch even when the other fingers are extended", () => {
  const landmarks = createOpenPalm();
  landmarks[4] = { ...landmarks[8] };

  assert.equal(isOpenPalm(landmarks), false);
});

test("rejects a partially closed hand", () => {
  const landmarks = createOpenPalm();
  landmarks[8] = { x: -0.2, y: 1, z: 0 };

  assert.equal(isOpenPalm(landmarks), false);
});

test("rejects incomplete landmark data", () => {
  assert.equal(isOpenPalm(createOpenPalm().slice(0, 10)), false);
  assert.equal(isOpenPalm(null), false);
});

test("recognizes the same palm at different scales", () => {
  assert.equal(isOpenPalm(createOpenPalm(0.25)), true);
  assert.equal(isOpenPalm(createOpenPalm(4)), true);
});

test("triggers a gesture only after one continuous second", () => {
  const started = updateGestureHold(null, true, 1000, 1000);
  const almostReady = updateGestureHold(started.startedAt, true, 1999, 1000);
  const ready = updateGestureHold(started.startedAt, true, 2000, 1000);

  assert.deepEqual(started, { startedAt: 1000, progress: 0, triggered: false });
  assert.equal(almostReady.progress, 0.999);
  assert.equal(almostReady.triggered, false);
  assert.deepEqual(ready, { startedAt: 1000, progress: 1, triggered: true });
});

test("resets gesture progress when the hold is interrupted", () => {
  const interrupted = updateGestureHold(1000, false, 1500, 1000);
  const restarted = updateGestureHold(interrupted.startedAt, true, 1600, 1000);

  assert.deepEqual(interrupted, { startedAt: null, progress: 0, triggered: false });
  assert.deepEqual(restarted, { startedAt: 1600, progress: 0, triggered: false });
});
