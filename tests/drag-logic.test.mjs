import assert from "node:assert/strict";
import test from "node:test";

import {
  createPuzzleSolvePlan,
  createSlotDropPlan,
  getGridSlotRect,
  getPieceDropCell,
  isPinchStart,
  selectTopPieceAt,
  shouldReleaseDrag,
} from "../drag-logic.js";

test("plans every puzzle piece toward its original slot", () => {
  const pieces = Array.from({ length: 9 }, (_, index) => ({
    id: index,
    row: Math.floor(index / 3),
    col: index % 3,
    slotRow: Math.floor((index + 4) % 9 / 3),
    slotCol: (index + 4) % 3,
  }));

  const plan = createPuzzleSolvePlan(pieces);

  assert.equal(plan.length, 9);
  for (const [index, entry] of plan.entries()) {
    assert.equal(entry.piece, pieces[index]);
    assert.deepEqual(entry.from, {
      row: pieces[index].slotRow,
      col: pieces[index].slotCol,
    });
    assert.deepEqual(entry.to, {
      row: pieces[index].row,
      col: pieces[index].col,
    });
  }
});

test("gives the automatic solve plan one unique destination per piece", () => {
  const pieces = Array.from({ length: 9 }, (_, index) => ({
    row: Math.floor(index / 3),
    col: index % 3,
    slotRow: Math.floor((8 - index) / 3),
    slotCol: (8 - index) % 3,
  }));

  const destinations = createPuzzleSolvePlan(pieces).map(
    ({ to }) => `${to.row}:${to.col}`
  );

  assert.equal(new Set(destinations).size, 9);
});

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

test("calculates the drop cell from the piece center", () => {
  const board = { x: 100, y: 50 };
  const piece = { x: 205, y: 155, w: 90, h: 90 };

  assert.deepEqual(getPieceDropCell(piece, board, 100, 100, 3), { row: 1, col: 1 });
});

test("clamps a drop cell to the board limits", () => {
  const board = { x: 100, y: 50 };

  assert.deepEqual(
    getPieceDropCell({ x: 20, y: -40, w: 80, h: 80 }, board, 100, 100, 3),
    { row: 0, col: 0 }
  );
  assert.deepEqual(
    getPieceDropCell({ x: 450, y: 400, w: 80, h: 80 }, board, 100, 100, 3),
    { row: 2, col: 2 }
  );
});

test("gives the last row and column the board remainder without overlap", () => {
  const board = { x: 10, y: 20, width: 302, height: 305 };

  assert.deepEqual(getGridSlotRect(0, 0, board, 100, 101, 3), {
    x: 10,
    y: 20,
    w: 100,
    h: 101,
  });
  assert.deepEqual(getGridSlotRect(2, 2, board, 100, 101, 3), {
    x: 210,
    y: 222,
    w: 102,
    h: 103,
  });
});

test("plans an occupied-cell drop as a slot swap", () => {
  const dragged = { id: "dragged", slotRow: 0, slotCol: 0 };
  const occupant = { id: "occupant", slotRow: 1, slotCol: 2 };
  const pieces = [dragged, occupant];

  assert.deepEqual(createSlotDropPlan(pieces, dragged, 1, 2), [
    {
      piece: dragged,
      from: { row: 0, col: 0 },
      to: { row: 1, col: 2 },
    },
    {
      piece: occupant,
      from: { row: 1, col: 2 },
      to: { row: 0, col: 0 },
    },
  ]);
});

test("keeps every other piece unchanged when dropped in its current cell", () => {
  const dragged = { id: "dragged", slotRow: 2, slotCol: 1 };
  const neighbor = { id: "neighbor", slotRow: 2, slotCol: 2 };

  assert.deepEqual(createSlotDropPlan([dragged, neighbor], dragged, 2, 1), [
    {
      piece: dragged,
      from: { row: 2, col: 1 },
      to: { row: 2, col: 1 },
    },
  ]);
});

test("a slot swap preserves unique cells for all nine pieces", () => {
  const pieces = Array.from({ length: 9 }, (_, index) => ({
    id: index,
    slotRow: Math.floor(index / 3),
    slotCol: index % 3,
  }));
  const dragged = pieces[0];
  const plan = createSlotDropPlan(pieces, dragged, 2, 2);
  const resultingPieces = pieces.map((piece) => {
    const assignment = plan.find((entry) => entry.piece === piece);
    return assignment
      ? { ...piece, slotRow: assignment.to.row, slotCol: assignment.to.col }
      : piece;
  });
  const occupiedCells = new Set(
    resultingPieces.map((piece) => `${piece.slotRow}:${piece.slotCol}`)
  );

  assert.equal(occupiedCells.size, 9);
});
