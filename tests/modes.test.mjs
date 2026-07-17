import assert from "node:assert/strict";
import test from "node:test";
import { EXPERIENCE_MODES, getExperienceMode } from "../modes.js";

test("defines the strip and single experience targets", () => {
  assert.equal(EXPERIENCE_MODES.strip.targetPhotos, 3);
  assert.equal(EXPERIENCE_MODES.single.targetPhotos, 1);
  assert.equal(getExperienceMode("invalid"), null);
});

test("uses mode-specific local and cloud download prefixes", () => {
  assert.equal(EXPERIENCE_MODES.strip.downloadPrefix, "puzzlecam-tira");
  assert.equal(EXPERIENCE_MODES.single.downloadPrefix, "puzzlecam-foto");
});

test("upload function validates mode and chooses its filename", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../supabase/functions/upload-strip/index.ts", import.meta.url), "utf8"));
  assert.match(source, /mode in DOWNLOAD_PREFIXES/);
  assert.match(source, /DOWNLOAD_PREFIXES\[mode as keyof typeof DOWNLOAD_PREFIXES\]/);
});

test("central QR can be dismissed into the side phase without changing its deadline", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app.js", import.meta.url), "utf8"));
  assert.match(source, /const centralPhase = !centralQrDismissed/);
  assert.match(source, /centralQrDismissed = true;\s+updateShareCountdown\(\);/);
  assert.match(source, /width: 360/);
});

test("renders the supplied Club ULEAM IA logo and an accessible QR close control", async () => {
  const html = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../index.html", import.meta.url), "utf8"));
  assert.match(html, /src="\.\/clubia\.webp" alt="Club ULEAM IA"/);
  assert.match(html, /id="closeQrOverlayBtn"[^>]+aria-label="Cerrar QR central y mostrarlo en la barra lateral"/);
});
