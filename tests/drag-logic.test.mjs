import assert from "node:assert/strict";
import test from "node:test";

import {
  isPinchStart,
  selectTopPieceAt,
  shouldReleaseDrag,
} from "../drag-logic.js";

test("selects the visible top piece when pieces overlap", () => {
  const bottomPiece = { id: "bottom", x: 100, y: 100, w: 80, h: 80, zIndex: 2 };
  const topPiece = { id: "top", x: 120, y: 120, w: 80, h: 80, zIndex: 3 };

  assert.equal(selectTopPieceAt([bottomPiece, topPiece], 140, 140), topPiece);
});

test("does not select a piece when the fingertip is outside every piece", () => {
  const piece = { id: "piece", x: 100, y: 100, w: 80, h: 80, zIndex: 1 };

  assert.equal(selectTopPieceAt([piece], 99, 140), null);
});

test("keeps a drag during the 180 ms pinch grace period", () => {
  assert.equal(shouldReleaseDrag(1000, 1180, 180), false);
  assert.equal(shouldReleaseDrag(1000, 1181, 180), true);
});

test("starts a drag only when pinch changes from open to closed", () => {
  assert.equal(isPinchStart(false, true), true);
  assert.equal(isPinchStart(true, true), false);
  assert.equal(isPinchStart(true, false), false);
});
