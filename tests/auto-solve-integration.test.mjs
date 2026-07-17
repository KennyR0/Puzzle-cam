import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");

test("imports the open-palm detector, hold timer, and automatic solve planner", () => {
  assert.match(
    appSource,
    /import\s*\{[^}]*isOpenPalm[^}]*updateGestureHold[^}]*\}\s*from\s*"\.\/gesture-logic\.js"/s
  );
  assert.match(appSource, /createPuzzleSolvePlan,/);
});

test("requires two open palms to be held for one second while interaction is idle", () => {
  assert.match(appSource, /const OPEN_PALMS_HOLD_MS = 1000/);
  assert.match(appSource, /trackedHands\.length === 2/);
  assert.match(
    appSource,
    /trackedHands\.every\(\(hand\) => isOpenPalm\(hand\.landmarks\)\)/
  );
  assert.match(appSource, /!interactionBusy/);
  assert.match(appSource, /updateGestureHold\(/);
});

test("resets the open-palm hold together with the puzzle", () => {
  assert.match(appSource, /function resetOpenPalmsHold\(\)/);
  assert.match(
    appSource,
    /function resetPuzzleOnly\(\)[\s\S]*?resetOpenPalmsHold\(\)/
  );
});

test("animates all pieces to their solved slots without saving automatically", () => {
  const start = appSource.indexOf("function startAutomaticSolve()");
  const end = appSource.indexOf("\nfunction ", start + 1);
  const functionSource = appSource.slice(start, end);

  assert.notEqual(start, -1);
  assert.match(
    functionSource,
    /animateSlotDropPlan\(\s*createPuzzleSolvePlan\(puzzle\.pieces\)/
  );
  assert.doesNotMatch(functionSource, /startShatter|addToGallery/);
});

test("shows hold progress and automatic-solving feedback while keeping fist save", () => {
  assert.match(appSource, /mantén ambas palmas abiertas/);
  assert.match(appSource, /resolviendo automáticamente/);
  assert.match(
    appSource,
    /¡rompecabezas completo! cierra el puño para guardarlo/
  );
  assert.match(
    appSource,
    /if \(reallySolved && puzzle\.fullPhotoboothCanvas\)[\s\S]*?startShatter\(/
  );
});
