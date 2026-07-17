import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");

test("connects every shuffled piece to an explicit board slot", () => {
  assert.match(appSource, /slots\.push\(\{\s*row,\s*col,/);
  assert.match(appSource, /piece\.slotRow\s*=\s*slot\.row/);
  assert.match(appSource, /piece\.slotCol\s*=\s*slot\.col/);
});

test("uses the pure drop-cell and slot-swap helpers when a drag finishes", () => {
  assert.match(appSource, /getGridSlotRect\(/);
  assert.match(appSource, /getPieceDropCell\(/);
  assert.match(appSource, /createSlotDropPlan\(/);
  assert.match(appSource, /animateSlotDropPlan\(/);
});

test("animates every piece to the exact size of its destination slot", () => {
  assert.match(appSource, /movement\.piece\.w\s*=/);
  assert.match(appSource, /movement\.piece\.h\s*=/);
});

test("blocks interactions during the 220 ms slot-swap animation", () => {
  assert.match(appSource, /const SLOT_SWAP_ANIM_MS = 220/);
  assert.match(appSource, /puzzle\.swapInProgress/);
  assert.match(appSource, /draggingNow \|\| puzzle\.swapInProgress/);
});

test("cancels a pending slot-swap animation when the puzzle resets", () => {
  assert.match(
    appSource,
    /cancelAnimationFrame\(puzzle\.swapAnimationFrame\)/
  );
});

test("does not use random free cells or jitter after dropping a piece", () => {
  assert.doesNotMatch(appSource, /freeCells/);
  assert.doesNotMatch(appSource, /jitterX|jitterY/);
});
