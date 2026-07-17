export function isPinchStart(wasPinching, isPinching) {
  return !wasPinching && isPinching;
}

export function createPuzzleSolvePlan(pieces) {
  return pieces.map((piece) => ({
    piece,
    from: { row: piece.slotRow, col: piece.slotCol },
    to: { row: piece.row, col: piece.col },
  }));
}

export function selectTopPieceAt(pieces, x, y) {
  let topPiece = null;

  for (const piece of pieces) {
    if (piece.displacing) continue;

    const containsPoint =
      x >= piece.x &&
      x <= piece.x + piece.w &&
      y >= piece.y &&
      y <= piece.y + piece.h;

    if (containsPoint && (!topPiece || piece.zIndex > topPiece.zIndex)) {
      topPiece = piece;
    }
  }

  return topPiece;
}

export function shouldReleaseDrag(lastPinchAt, now, graceMs) {
  return now - lastPinchAt > graceMs;
}

export function getGridSlotRect(row, col, board, tileW, tileH, gridSize) {
  return {
    x: board.x + col * tileW,
    y: board.y + row * tileH,
    w: col === gridSize - 1 ? board.width - col * tileW : tileW,
    h: row === gridSize - 1 ? board.height - row * tileH : tileH,
  };
}

export function getPieceDropCell(piece, board, tileW, tileH, gridSize) {
  const centerX = piece.x + piece.w / 2;
  const centerY = piece.y + piece.h / 2;
  const col = Math.floor((centerX - board.x) / tileW);
  const row = Math.floor((centerY - board.y) / tileH);

  return {
    row: Math.min(gridSize - 1, Math.max(0, row)),
    col: Math.min(gridSize - 1, Math.max(0, col)),
  };
}

export function createSlotDropPlan(pieces, draggedPiece, targetRow, targetCol) {
  const source = { row: draggedPiece.slotRow, col: draggedPiece.slotCol };
  const target = { row: targetRow, col: targetCol };
  const plan = [{ piece: draggedPiece, from: source, to: target }];

  if (source.row === target.row && source.col === target.col) {
    return plan;
  }

  const occupant = pieces.find(
    (piece) =>
      piece !== draggedPiece &&
      piece.slotRow === target.row &&
      piece.slotCol === target.col
  );

  if (occupant) {
    plan.push({ piece: occupant, from: target, to: source });
  }

  return plan;
}
