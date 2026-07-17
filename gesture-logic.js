const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const EXTENSION_RATIO = 1.15;
const THUMB_SEPARATION_RATIO = 0.55;

const FINGER_JOINTS = [
  { pip: 6, tip: 8 },
  { pip: 10, tip: 12 },
  { pip: 14, tip: 16 },
  { pip: 18, tip: 20 },
];

function isPoint(point) {
  return Number.isFinite(point?.x) && Number.isFinite(point?.y);
}

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function isOpenPalm(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 21) return false;

  const requiredIndexes = [
    WRIST,
    THUMB_TIP,
    INDEX_TIP,
    MIDDLE_MCP,
    ...FINGER_JOINTS.flatMap(({ pip, tip }) => [pip, tip]),
  ];
  if (requiredIndexes.some((index) => !isPoint(landmarks[index]))) return false;

  const wrist = landmarks[WRIST];
  const fingersExtended = FINGER_JOINTS.every(({ pip, tip }) =>
    dist2D(landmarks[tip], wrist) >=
      dist2D(landmarks[pip], wrist) * EXTENSION_RATIO
  );
  if (!fingersExtended) return false;

  const palmLength = dist2D(wrist, landmarks[MIDDLE_MCP]);
  if (palmLength === 0) return false;

  return (
    dist2D(landmarks[THUMB_TIP], landmarks[INDEX_TIP]) >=
    palmLength * THUMB_SEPARATION_RATIO
  );
}

export function updateGestureHold(startedAt, active, now, durationMs) {
  if (!active) {
    return { startedAt: null, progress: 0, triggered: false };
  }

  if (startedAt === null) {
    return { startedAt: now, progress: 0, triggered: false };
  }

  const elapsed = Math.max(0, now - startedAt);
  const progress = Math.min(1, elapsed / durationMs);
  return {
    startedAt,
    progress,
    triggered: progress >= 1,
  };
}
