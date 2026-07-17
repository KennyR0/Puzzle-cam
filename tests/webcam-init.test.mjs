import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("registers the webcam metadata listener before assigning the stream", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const listenerIndex = appSource.indexOf('videoEl.addEventListener("loadedmetadata"');
  const streamIndex = appSource.indexOf("videoEl.srcObject = stream");

  assert.ok(listenerIndex >= 0, "the metadata listener must be registered");
  assert.ok(listenerIndex < streamIndex, "the listener must be ready before the stream is assigned");
});

test("releases an unresponsive camera stream so retry can initialize it again", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");

  assert.match(appSource, /stream\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\);/);
  assert.match(appSource, /videoEl\.srcObject = null;/);
});

test("initializes HandLandmarker with the CPU delegate only", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");

  assert.match(appSource, /delegate: "CPU"/);
  assert.doesNotMatch(appSource, /delegate: "GPU"/);
});

test("reports the runtime and model initialization stages separately", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");

  assert.match(appSource, /cargando runtime MediaPipe/);
  assert.match(appSource, /creando detector de manos/);
});

test("loads the MediaPipe runtime and model from local assets", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");

  assert.match(appSource, /const MEDIAPIPE_WASM_ROOT = "\.\/assets\/mediapipe"/);
  assert.match(appSource, /const HAND_LANDMARKER_MODEL_PATH = "\.\/assets\/mediapipe\/hand_landmarker\.task"/);
});

test("loads the MediaPipe JavaScript module from a local asset", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");

  assert.match(appSource, /from "\.\/assets\/mediapipe\/tasks-vision\.js"/);
  assert.doesNotMatch(appSource, /cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision/);
});

test("uses JavaScript MIME-compatible extensions for browser module imports", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");

  assert.doesNotMatch(appSource, /from "\.\/[^\"]+\.mjs"/);
});
