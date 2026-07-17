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
