export function isPinchStart(wasPinching, isPinching) {
  return !wasPinching && isPinching;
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
