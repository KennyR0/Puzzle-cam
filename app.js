import {
  FilesetResolver,
  HandLandmarker,
} from "./assets/mediapipe/tasks-vision.js";
import QRCode from "https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm";
import {
  isPinchStart,
  selectTopPieceAt,
  shouldReleaseDrag,
} from "./drag-logic.js";

let cloudConfig = null;
try {
  cloudConfig = (await import("./config.js")).default;
} catch {
  // La app sigue funcionando sin nube; config.js se crea a partir de config.example.js.
}

const LM = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_TIP: 8,
  MIDDLE_TIP: 12,
  RING_TIP: 16,
  PINKY_TIP: 20,
  MIDDLE_MCP: 9,
  RING_MCP: 13,
  PINKY_MCP: 17,
};

const PINCH_THRESHOLD = 0.055;
const FRAME_PADDING = 28;
const FREEZE_HOLD_MS = 250;
const COUNTDOWN_SECONDS = 3;
const FIST_HOLD_FRAMES = 12;
const SNAP_DISTANCE_RATIO = 0.45;
const GRID = 3;
const CAMERA_READY_TIMEOUT_MS = 15000;
const LOAD_TIMEOUT_MS = 20000;
const MEDIAPIPE_WASM_ROOT = "./assets/mediapipe";
const HAND_LANDMARKER_MODEL_PATH = "./assets/mediapipe/hand_landmarker.task";
const MAX_DETECTED_HANDS = 6;
const MAX_PLAYABLE_HANDS = 2;
const HAND_TRACK_MEMORY_MS = 650;
const HAND_TRACK_MAX_DISTANCE = 0.24;
const PINCH_TUTORIAL_KEY = "puzzlecam:pinch-tutorial-complete";
const PINCH_TUTORIAL_HOLD_MS = 550;
const DRAG_PINCH_GRACE_MS = 180;

const PHOTOBOOTH_CONTRAST_ALPHA = 1.3;
const PHOTOBOOTH_BRIGHTNESS_BETA = 10;
const PHOTOBOOTH_NOISE_STD = 15;

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const videoEl = document.getElementById("webcam");
const canvas = document.getElementById("sceneCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const loadingOverlay = document.getElementById("loadingOverlay");
const loaderText = document.getElementById("loaderText");
const loaderRetry = document.getElementById("loaderRetry");
const errorBanner = document.getElementById("errorBanner");
const progressBadge = document.getElementById("progressBadge");
const progressText = document.getElementById("progressText");
const pinchTutorial = document.getElementById("pinchTutorial");
const pinchTutorialMeter = document.getElementById("pinchTutorialMeter");
const pinchTutorialStatus = document.getElementById("pinchTutorialStatus");
const pinchTutorialSkip = document.getElementById("pinchTutorialSkip");

const galleryStrip = document.getElementById("galleryStrip");
const galleryEmpty = document.getElementById("galleryEmpty");
const galleryCount = document.getElementById("galleryCount");
const downloadStripBtn = document.getElementById("downloadStripBtn");
const resetAllBtn = document.getElementById("resetAllBtn");
const stripCompleteMsg = document.getElementById("stripCompleteMsg");
const sharePanel = document.getElementById("sharePanel");
const shareLoading = document.getElementById("shareLoading");
const shareReady = document.getElementById("shareReady");
const shareError = document.getElementById("shareError");
const shareErrorText = document.getElementById("shareErrorText");
const shareCountdown = document.getElementById("shareCountdown");
const retryShareBtn = document.getElementById("retryShareBtn");
const newStripBtn = document.getElementById("newStripBtn");
const qrCanvas = document.getElementById("qrCanvas");

let appState = "tracking";

const puzzle = {
  boardBox: null,
  pieces: [],
  solved: false,
  tileW: 0,
  tileH: 0,
  nextZIndex: 0,
};

const SHATTER_COLS = 6;
const SHATTER_ROWS = 6;
const SHATTER_DURATION_MS = 850;
const shatter = {
  active: false,
  startedAt: 0,
  fragments: [],
  pendingCanvas: null,
};

const STRIP_MAX_PHOTOS = 3;
const galleryEntries = [];
const SHARE_RESET_MS = 5 * 60 * 1000;
const CLOUD_MAX_WIDTH = 1200;
const CLOUD_JPEG_QUALITY = 0.88;

let shareTimerId = null;
let shareDeadline = 0;
let activeShareId = null;
let shareAbortController = null;

function addToGallery(snapshotCanvas) {
  if (galleryEntries.length >= STRIP_MAX_PHOTOS) return;

  galleryEntries.push({ canvas: snapshotCanvas, time: Date.now() });
  renderGalleryThumb(snapshotCanvas, galleryEntries.length);
  galleryCount.textContent = `${galleryEntries.length} / ${STRIP_MAX_PHOTOS}`;
  if (galleryEmpty) galleryEmpty.style.display = "none";

  if (galleryEntries.length >= STRIP_MAX_PHOTOS) {
    showStripComplete();
    beginShareFlow();
  }
}

function isStripFull() {
  return galleryEntries.length >= STRIP_MAX_PHOTOS;
}

function showStripComplete() {
  if (stripCompleteMsg) stripCompleteMsg.classList.add("visible");
  updateStripDownloadAvailability();
}

function hideStripComplete() {
  if (stripCompleteMsg) stripCompleteMsg.classList.remove("visible");
}

function updateStripDownloadAvailability() {
  if (!downloadStripBtn) return;
  downloadStripBtn.disabled = galleryEntries.length === 0;
}

const STRIP_FILE_BORDER = 24;
const STRIP_FILE_GAP = 16;
const STRIP_FILE_BG = "#ffffff";

function buildPhotoStripCanvas(entries = galleryEntries) {
  if (entries.length === 0) return null;
  const targetW = entries[0].canvas.width;
  const scaledHeights = entries.map((entry) =>
    Math.round(entry.canvas.height * (targetW / entry.canvas.width))
  );

  const totalH =
    STRIP_FILE_BORDER * 2 +
    scaledHeights.reduce((sum, h) => sum + h, 0) +
    STRIP_FILE_GAP * (entries.length - 1);
  const totalW = targetW + STRIP_FILE_BORDER * 2;

  const stripCanvas = document.createElement("canvas");
  stripCanvas.width = totalW;
  stripCanvas.height = totalH;
  const stripCtx = stripCanvas.getContext("2d");

  stripCtx.fillStyle = STRIP_FILE_BG;
  stripCtx.fillRect(0, 0, totalW, totalH);

  let cursorY = STRIP_FILE_BORDER;
  entries.forEach((entry, i) => {
    const h = scaledHeights[i];
    stripCtx.drawImage(entry.canvas, STRIP_FILE_BORDER, cursorY, targetW, h);
    cursorY += h + STRIP_FILE_GAP;
  });

  return stripCanvas;
}

function canvasToBlob(sourceCanvas, type, quality) {
  return new Promise((resolve, reject) => {
    sourceCanvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("No se pudo generar la imagen de la tira."));
    }, type, quality);
  });
}

function buildCloudStripCanvas() {
  const source = buildPhotoStripCanvas();
  if (!source || source.width <= CLOUD_MAX_WIDTH) return source;

  const scale = CLOUD_MAX_WIDTH / source.width;
  const resized = document.createElement("canvas");
  resized.width = CLOUD_MAX_WIDTH;
  resized.height = Math.round(source.height * scale);
  resized.getContext("2d").drawImage(source, 0, 0, resized.width, resized.height);
  return resized;
}

function downloadPhotoStrip() {
  const stripCanvas = buildPhotoStripCanvas();
  if (!stripCanvas) return;

  stripCanvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `puzzlecam_tira_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, "image/png");
}

function hasCloudConfig() {
  return Boolean(
    cloudConfig?.projectUrl &&
    cloudConfig?.publishableKey &&
    cloudConfig?.uploadToken
  );
}

function setShareState(state, message = "") {
  shareLoading?.classList.toggle("hidden", state !== "loading");
  shareReady?.classList.toggle("hidden", state !== "ready");
  shareError?.classList.toggle("hidden", state !== "error");
  if (shareErrorText && message) shareErrorText.textContent = message;
}

function formatCountdown(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function updateShareCountdown() {
  const remaining = shareDeadline - Date.now();
  if (shareCountdown) shareCountdown.textContent = formatCountdown(remaining);
  if (remaining <= 0) resetEverything();
}

function startShareTimer() {
  clearInterval(shareTimerId);
  shareDeadline = Date.now() + SHARE_RESET_MS;
  updateShareCountdown();
  shareTimerId = setInterval(updateShareCountdown, 1000);
}

function stopShareFlow() {
  clearInterval(shareTimerId);
  shareTimerId = null;
  shareDeadline = 0;
  activeShareId = null;
  shareAbortController?.abort();
  shareAbortController = null;
  sharePanel?.classList.remove("visible");
  sharePanel?.setAttribute("aria-hidden", "true");
  galleryStrip?.classList.remove("hidden");
  newStripBtn?.classList.add("hidden");
  if (qrCanvas) qrCanvas.getContext("2d").clearRect(0, 0, qrCanvas.width, qrCanvas.height);
}

async function uploadCurrentStrip(shareId) {
  if (!hasCloudConfig()) {
    throw new Error("Configura Supabase en config.js para activar el QR.");
  }

  const cloudCanvas = buildCloudStripCanvas();
  if (!cloudCanvas) throw new Error("La tira está vacía.");
  const blob = await canvasToBlob(cloudCanvas, "image/jpeg", CLOUD_JPEG_QUALITY);
  const body = new FormData();
  body.append("strip_id", shareId);
  body.append("file", blob, `puzzlecam-tira-${shareId}.jpg`);

  shareAbortController?.abort();
  shareAbortController = new AbortController();
  const projectUrl = cloudConfig.projectUrl.replace(/\/$/, "");
  const response = await fetch(`${projectUrl}/functions/v1/upload-strip`, {
    method: "POST",
    headers: {
      apikey: cloudConfig.publishableKey,
      "x-puzzlecam-token": cloudConfig.uploadToken,
    },
    body,
    signal: shareAbortController.signal,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "La subida temporal falló.");
  }
  if (!payload.downloadUrl) throw new Error("El servidor no devolvió un enlace de descarga.");
  return payload;
}

async function shareCurrentStrip(shareId = activeShareId) {
  if (!shareId || shareId !== activeShareId) return;
  setShareState("loading");

  try {
    const result = await uploadCurrentStrip(shareId);
    if (shareId !== activeShareId) return;
    await QRCode.toCanvas(qrCanvas, result.downloadUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#1c1a16", light: "#ffffff" },
    });
    setShareState("ready");
    statusText.textContent = "QR listo — escanea para descargar";
  } catch (error) {
    if (error?.name === "AbortError" || shareId !== activeShareId) return;
    setShareState("error", error?.message || "Revisa la conexión e inténtalo de nuevo.");
    statusText.textContent = "no se pudo crear el QR";
  }
}

function beginShareFlow() {
  activeShareId = crypto.randomUUID();
  sharePanel?.classList.add("visible");
  sharePanel?.setAttribute("aria-hidden", "false");
  galleryStrip?.classList.add("hidden");
  newStripBtn?.classList.remove("hidden");
  startShareTimer();
  shareCurrentStrip(activeShareId);
}

function resetEverything() {
  stopShareFlow();
  galleryEntries.length = 0;
  galleryStrip.innerHTML = "";
  galleryCount.textContent = `0 / ${STRIP_MAX_PHOTOS}`;
  if (galleryEmpty) {
    galleryEmpty.style.display = "block";
    galleryStrip.appendChild(galleryEmpty);
  }
  hideStripComplete();
  updateStripDownloadAvailability();
  resetPuzzleOnly();
  statusText.textContent = "todo reiniciado";
}

function renderGalleryThumb(snapshotCanvas, index) {
  const print = document.createElement("div");
  print.className = "print";

  const thumbCanvas = document.createElement("canvas");
  const THUMB_W = 220;
  const scale = THUMB_W / snapshotCanvas.width;
  thumbCanvas.width = THUMB_W;
  thumbCanvas.height = Math.round(snapshotCanvas.height * scale);
  thumbCanvas.getContext("2d").drawImage(snapshotCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);

  const label = document.createElement("div");
  label.className = "print-label";
  label.textContent = `#${String(index).padStart(2, "0")}`;

  print.appendChild(thumbCanvas);
  print.appendChild(label);
  galleryStrip.insertBefore(print, galleryStrip.firstChild);
}

function resetPuzzleOnly() {
  puzzle.boardBox = null;
  puzzle.pieces = [];
  puzzle.solved = false;
  puzzle.fullPhotoboothCanvas = null;
  appState = "tracking";
  countdown.active = false;
  drag.activeHand = null;
  drag.piece = null;
  drag.lastPinchAt = 0;
  drag.lastPointer = null;
  drag.pinchByHand.A = false;
  drag.pinchByHand.B = false;
  shatter.active = false;
  shatter.fragments = [];
  shatter.pendingCanvas = null;
  fistHoldCounter = 0;
  lastSeenFrame.box = null;
  lastSeenFrame.at = 0;
  updateProgressBadge();
}

function fitCanvasToWindow() {
  const stageEl = document.getElementById("stage");
  const vw = stageEl.clientWidth;
  const vh = stageEl.clientHeight;
  const videoAspect = canvas.width / canvas.height;
  const containerAspect = vw / vh;

  let cssWidth, cssHeight;
  if (containerAspect > videoAspect) {
    cssWidth = vw;
    cssHeight = vw / videoAspect;
  } else {
    cssHeight = vh;
    cssWidth = vh * videoAspect;
  }

  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
}

window.addEventListener("resize", fitCanvasToWindow);

async function initWebcam() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Este navegador no soporta getUserMedia.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
    audio: false,
  });
  const metadataReady = new Promise((resolve) => {
    videoEl.addEventListener("loadedmetadata", resolve, { once: true });
  });
  videoEl.srcObject = stream;

  try {
    await withTimeout(
      metadataReady,
      CAMERA_READY_TIMEOUT_MS,
      "La webcam no envió imagen a tiempo. Verifica que no esté siendo usada por otra aplicación y pulsa reintentar."
    );
    await videoEl.play();
  } catch (err) {
    stream.getTracks().forEach((track) => track.stop());
    videoEl.srcObject = null;
    throw err;
  }

  canvas.width = videoEl.videoWidth;
  canvas.height = videoEl.videoHeight;
  fitCanvasToWindow();
}

function withTimeout(promise, ms, timeoutMessage) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function setLoaderStage(message) {
  loaderText.textContent = message;
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

async function initHandLandmarker() {
  let vision;
  try {
    await setLoaderStage("cargando runtime MediaPipe…");
    vision = await withTimeout(
      FilesetResolver.forVisionTasks(
        MEDIAPIPE_WASM_ROOT
      ),
      LOAD_TIMEOUT_MS,
      "Tiempo de espera agotado cargando el runtime de MediaPipe (WASM). Comprueba los archivos locales de assets/mediapipe."
    );
  } catch (err) {
    throw err;
  }

  await setLoaderStage("creando detector de manos…");
  return withTimeout(
    HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          HAND_LANDMARKER_MODEL_PATH,
        delegate: "CPU",
      },
      runningMode: "video",
      numHands: MAX_DETECTED_HANDS,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    }),
    LOAD_TIMEOUT_MS,
    "Tiempo de espera agotado creando HandLandmarker. Comprueba el modelo local assets/mediapipe/hand_landmarker.task."
  );
}

function dist2D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function isPinching(landmarks) {
  return dist2D(landmarks[LM.THUMB_TIP], landmarks[LM.INDEX_TIP]) < PINCH_THRESHOLD;
}

function isFist(landmarks) {
  const wrist = landmarks[LM.WRIST];
  const pairs = [
    [LM.INDEX_TIP, LM.INDEX_MCP],
    [LM.MIDDLE_TIP, LM.MIDDLE_MCP],
    [LM.RING_TIP, LM.RING_MCP],
    [LM.PINKY_TIP, LM.PINKY_MCP],
  ];
  let curled = 0;
  for (const [tipIdx, mcpIdx] of pairs) {
    if (dist2D(landmarks[tipIdx], wrist) < dist2D(landmarks[mcpIdx], wrist)) curled++;
  }
  return curled >= 4;
}

function toPixel(landmarkNorm) {
  return { x: landmarkNorm.x * canvas.width, y: landmarkNorm.y * canvas.height };
}

function mirrorLandmarkX(landmark) {
  return { x: 1 - landmark.x, y: landmark.y };
}

const playableHandMemory = {
  A: null,
  B: null,
};

function analyzeHand(landmarks, index) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let zSum = 0;

  for (const pt of landmarks) {
    minX = Math.min(minX, pt.x);
    minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x);
    maxY = Math.max(maxY, pt.y);
    zSum += pt.z || 0;
  }

  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  const area = width * height;
  const diagonal = Math.hypot(width, height);
  const avgZ = zSum / landmarks.length;
  const center = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };
  const indexTip = landmarks[LM.INDEX_TIP] || center;

  return {
    landmarks,
    sourceIndex: index,
    area,
    diagonal,
    avgZ,
    center,
    anchor: {
      x: (center.x + indexTip.x) / 2,
      y: (center.y + indexTip.y) / 2,
    },
    score: area * 5 + diagonal + Math.max(0, -avgZ) * 0.35,
  };
}

function assignStableHandLabels(candidates) {
  const now = performance.now();
  const selected = candidates.slice(0, MAX_PLAYABLE_HANDS);
  const remaining = [...selected];
  const assigned = [];

  for (const label of ["A", "B"]) {
    const previous = playableHandMemory[label];
    if (!previous || now - previous.at > HAND_TRACK_MEMORY_MS || remaining.length === 0) continue;

    let bestIndex = -1;
    let bestDistance = Infinity;
    remaining.forEach((candidate, i) => {
      const distance = Math.hypot(
        candidate.anchor.x - previous.anchor.x,
        candidate.anchor.y - previous.anchor.y
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    });

    if (bestIndex >= 0 && bestDistance <= HAND_TRACK_MAX_DISTANCE) {
      const [candidate] = remaining.splice(bestIndex, 1);
      assigned.push({ ...candidate, label });
    }
  }

  const unusedLabels = ["A", "B"].filter((label) => !assigned.some((hand) => hand.label === label));
  remaining
    .sort((a, b) => a.center.x - b.center.x)
    .forEach((candidate, i) => {
      assigned.push({ ...candidate, label: unusedLabels[i] });
    });

  assigned.forEach((hand) => {
    playableHandMemory[hand.label] = {
      anchor: hand.anchor,
      at: now,
    };
  });

  return assigned.sort((a, b) => a.label.localeCompare(b.label));
}

function selectPlayableHands(allLandmarks) {
  const candidates = allLandmarks
    .map((landmarks, index) => analyzeHand(landmarks, index))
    .sort((a, b) => b.score - a.score);

  return assignStableHandLabels(candidates);
}

function computeHandFrame(indexTipA, indexTipB) {
  const a = toPixel(indexTipA);
  const b = toPixel(indexTipB);

  const minX = Math.min(a.x, b.x) - FRAME_PADDING;
  const maxX = Math.max(a.x, b.x) + FRAME_PADDING;
  const minY = Math.min(a.y, b.y) - FRAME_PADDING;
  const maxY = Math.max(a.y, b.y) + FRAME_PADDING;

  const x = Math.max(0, minX);
  const y = Math.max(0, minY);
  const width = Math.min(canvas.width, maxX) - x;
  const height = Math.min(canvas.height, maxY) - y;

  return { x, y, width, height };
}

const freezeGate = { holding: false, since: 0 };

const FRAME_GRACE_MS = 450;
const lastSeenFrame = { box: null, at: 0 };

const countdown = {
  active: false,
  startedAt: 0,
};

function startCountdown(frameBox) {
  puzzle.boardBox = { ...frameBox };
  appState = "countdown";
  countdown.active = true;
  countdown.startedAt = performance.now();
}

function drawCountdownOverlay(box) {
  const elapsed = (performance.now() - countdown.startedAt) / 1000;
  const remaining = COUNTDOWN_SECONDS - elapsed;

  if (remaining <= 0) {
    finishCountdownAndCapture(box);
    return;
  }

  applyBWInsideBox(box);

  ctx.save();
  ctx.strokeStyle = "#f5c518";
  ctx.lineWidth = 3;
  ctx.strokeRect(box.x, box.y, box.width, box.height);

  const n = Math.ceil(remaining);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  ctx.fillStyle = "rgba(10,10,8,0.45)";
  ctx.fillRect(box.x, box.y, box.width, box.height);

  ctx.font = `${Math.max(48, Math.min(box.width, box.height) * 0.4)}px 'IBM Plex Mono', monospace`;
  ctx.fillStyle = "#f5c518";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(n), cx, cy);
  ctx.restore();

  statusText.textContent = `capturando en ${n}…`;
}

function gaussianNoise(std) {
  const u1 = Math.random() || 1e-6;
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z0 * std;
}

function applyPhotoboothEffect(imageData) {
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let v = gray * PHOTOBOOTH_CONTRAST_ALPHA + PHOTOBOOTH_BRIGHTNESS_BETA;
    v += gaussianNoise(PHOTOBOOTH_NOISE_STD);
    v = Math.max(0, Math.min(255, v));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  return imageData;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function finishCountdownAndCapture(box) {
  countdown.active = false;

  const mirroredFrame = document.createElement("canvas");
  mirroredFrame.width = canvas.width;
  mirroredFrame.height = canvas.height;
  const mirroredCtx = mirroredFrame.getContext("2d");
  mirroredCtx.save();
  mirroredCtx.translate(mirroredFrame.width, 0);
  mirroredCtx.scale(-1, 1);
  mirroredCtx.drawImage(videoEl, 0, 0, mirroredFrame.width, mirroredFrame.height);
  mirroredCtx.restore();

  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = Math.max(1, Math.round(box.width));
  cropCanvas.height = Math.max(1, Math.round(box.height));
  const cropCtx = cropCanvas.getContext("2d");
  cropCtx.drawImage(
    mirroredFrame,
    box.x, box.y, box.width, box.height,
    0, 0, cropCanvas.width, cropCanvas.height
  );

  const fullImageData = cropCtx.getImageData(0, 0, cropCanvas.width, cropCanvas.height);
  applyPhotoboothEffect(fullImageData);
  cropCtx.putImageData(fullImageData, 0, 0);

  puzzle.fullPhotoboothCanvas = cropCanvas;

  const tileW = Math.floor(cropCanvas.width / GRID);
  const tileH = Math.floor(cropCanvas.height / GRID);
  const pieces = [];

  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      const sx = col * tileW;
      const sy = row * tileH;
      const w = col === GRID - 1 ? cropCanvas.width - sx : tileW;
      const h = row === GRID - 1 ? cropCanvas.height - sy : tileH;

      const pieceCanvas = document.createElement("canvas");
      pieceCanvas.width = w;
      pieceCanvas.height = h;
      pieceCanvas.getContext("2d").drawImage(cropCanvas, sx, sy, w, h, 0, 0, w, h);

      pieces.push({
        row, col,
        canvas: pieceCanvas,
        w, h,
        x: 0, y: 0,
        placed: false,
        dragging: false,
        zIndex: pieces.length + 1,
      });
    }
  }

  const slots = [];
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      slots.push({ x: box.x + col * tileW, y: box.y + row * tileH });
    }
  }
  shuffle(slots);

  pieces.forEach((piece, i) => {
    piece.x = slots[i].x;
    piece.y = slots[i].y;
    if (isNearOwnCell(piece, box, tileW, tileH)) {
      snapPieceToCell(piece, box, tileW, tileH);
    }
  });

  puzzle.boardBox = box;
  puzzle.pieces = pieces;
  puzzle.tileW = tileW;
  puzzle.tileH = tileH;
  puzzle.nextZIndex = pieces.length;
  puzzle.solved = pieces.every((p) => p.placed);
  appState = "puzzle";
  fistHoldCounter = 0;
  updateProgressBadge();
}

const drag = {
  activeHand: null,
  piece: null,
  offsetX: 0,
  offsetY: 0,
  lastPinchAt: 0,
  lastPointer: null,
  pinchByHand: { A: false, B: false },
};

function isNearOwnCell(piece, box, tileW, tileH) {
  const correctX = box.x + piece.col * tileW;
  const correctY = box.y + piece.row * tileH;
  const dx = piece.x - correctX;
  const dy = piece.y - correctY;
  const tolerance = Math.min(tileW, tileH) * SNAP_DISTANCE_RATIO;
  return Math.sqrt(dx * dx + dy * dy) < tolerance;
}

function reconcilePlacedState(box, tileW, tileH) {
  if (!box || !puzzle.pieces.length) return false;
  for (const piece of puzzle.pieces) {
    if (piece.displacing || piece.dragging) continue;
    piece.placed = isNearOwnCell(piece, box, tileW, tileH);
  }
  return puzzle.pieces.every((p) => p.placed);
}

function snapPieceToCell(piece, box, tileW, tileH) {
  displaceCellOccupant(piece, piece.row, piece.col, box, tileW, tileH);
  piece.x = box.x + piece.col * tileW;
  piece.y = box.y + piece.row * tileH;
  piece.placed = true;
}

function displaceCellOccupant(piece, targetRow, targetCol, box, tileW, tileH) {
  const cellX = box.x + targetCol * tileW;
  const cellY = box.y + targetRow * tileH;

  const occupant = puzzle.pieces.find((p) => {
    if (p === piece || p.displacing) return false;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    return (
      cx >= cellX && cx < cellX + tileW &&
      cy >= cellY && cy < cellY + tileH
    );
  });
  if (!occupant) return;

  if (occupant.row === targetRow && occupant.col === targetCol && occupant.placed) {
    return;
  }

  occupant.placed = false;

  const freeCells = [];
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      if (row === targetRow && col === targetCol) continue;
      const cx0 = box.x + col * tileW;
      const cy0 = box.y + row * tileH;
      const taken = puzzle.pieces.some((p) => {
        if (p === occupant || p === piece || p.displacing) return false;
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        return cx >= cx0 && cx < cx0 + tileW && cy >= cy0 && cy < cy0 + tileH;
      });
      if (!taken) freeCells.push({ row, col });
    }
  }

  let targetSlot;
  if (freeCells.length > 0) {
    targetSlot = freeCells[Math.floor(Math.random() * freeCells.length)];
  } else {
    targetSlot = { row: occupant.row, col: occupant.col };
  }

  const jitterX = (Math.random() - 0.5) * tileW * 0.5;
  const jitterY = (Math.random() - 0.5) * tileH * 0.5;
  const targetX = box.x + targetSlot.col * tileW + jitterX;
  const targetY = box.y + targetSlot.row * tileH + jitterY;

  animateDisplacement(occupant, targetX, targetY, box);
}

const DISPLACE_ANIM_MS = 220;

function animateDisplacement(piece, targetX, targetY, box) {
  const startX = piece.x;
  const startY = piece.y;
  const startedAt = performance.now();

  piece.displacing = true;

  function step() {
    const t = Math.min(1, (performance.now() - startedAt) / DISPLACE_ANIM_MS);
    const eased = 1 - Math.pow(1 - t, 3);

    piece.x = startX + (targetX - startX) * eased;
    piece.y = startY + (targetY - startY) * eased;

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      piece.x = targetX;
      piece.y = targetY;
      piece.displacing = false;
      clampPieceToBoard(piece);
    }
  }

  requestAnimationFrame(step);
}

function finishDrag() {
  if (!drag.piece) return;

  const piece = drag.piece;
  piece.dragging = false;
  if (isNearOwnCell(piece, puzzle.boardBox, puzzle.tileW, puzzle.tileH)) {
    snapPieceToCell(piece, puzzle.boardBox, puzzle.tileW, puzzle.tileH);
  } else {
    clampPieceToBoard(piece);
    const box = puzzle.boardBox;
    const cx = piece.x + piece.w / 2;
    const cy = piece.y + piece.h / 2;
    const dropCol = Math.min(
      GRID - 1,
      Math.max(0, Math.floor((cx - box.x) / puzzle.tileW))
    );
    const dropRow = Math.min(
      GRID - 1,
      Math.max(0, Math.floor((cy - box.y) / puzzle.tileH))
    );
    displaceCellOccupant(piece, dropRow, dropCol, box, puzzle.tileW, puzzle.tileH);
  }

  drag.activeHand = null;
  drag.piece = null;
  drag.lastPinchAt = 0;
  drag.lastPointer = null;
  puzzle.solved = reconcilePlacedState(puzzle.boardBox, puzzle.tileW, puzzle.tileH);
  updateProgressBadge();
}

function handleDragForHand(handLabel, pinching, indexPx, now) {
  const wasPinching = drag.pinchByHand[handLabel] === true;
  drag.pinchByHand[handLabel] = pinching;

  if (drag.piece) {
    if (drag.activeHand !== handLabel) return;

    if (pinching) {
      drag.lastPinchAt = now;
      drag.lastPointer = indexPx;
      drag.piece.x = indexPx.x - drag.offsetX;
      drag.piece.y = indexPx.y - drag.offsetY;
    } else if (shouldReleaseDrag(drag.lastPinchAt, now, DRAG_PINCH_GRACE_MS)) {
      finishDrag();
    }
    return;
  }

  if (!isPinchStart(wasPinching, pinching)) return;

  const candidate = selectTopPieceAt(puzzle.pieces, indexPx.x, indexPx.y);
  if (!candidate) return;

  drag.activeHand = handLabel;
  drag.piece = candidate;
  drag.offsetX = indexPx.x - candidate.x;
  drag.offsetY = indexPx.y - candidate.y;
  drag.lastPinchAt = now;
  drag.lastPointer = indexPx;
  candidate.dragging = true;
  candidate.placed = false;
  candidate.zIndex = ++puzzle.nextZIndex;
}

function handleMissingActiveDrag(now) {
  if (!drag.activeHand || !drag.piece) return;
  if (shouldReleaseDrag(drag.lastPinchAt, now, DRAG_PINCH_GRACE_MS)) {
    finishDrag();
  }
}

function clampPieceToBoard(piece) {
  const box = puzzle.boardBox;
  piece.x = Math.min(Math.max(piece.x, box.x), box.x + box.width - piece.w);
  piece.y = Math.min(Math.max(piece.y, box.y), box.y + box.height - piece.h);
}

function drawBoardAndPieces() {
  const box = puzzle.boardBox;

  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(box.x, box.y, box.width, box.height);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(245,197,24,0.18)";
  ctx.lineWidth = 1;
  for (let i = 1; i < GRID; i++) {
    ctx.beginPath();
    ctx.moveTo(box.x + i * puzzle.tileW, box.y);
    ctx.lineTo(box.x + i * puzzle.tileW, box.y + box.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + i * puzzle.tileH);
    ctx.lineTo(box.x + box.width, box.y + i * puzzle.tileH);
    ctx.stroke();
  }
  ctx.restore();

  const sorted = [...puzzle.pieces].sort((a, b) => a.zIndex - b.zIndex);

  for (const piece of sorted) {
    ctx.save();
    if (piece.dragging) {
      ctx.shadowColor = "rgba(245,197,24,0.9)";
      ctx.shadowBlur = 14;
    }
    ctx.drawImage(piece.canvas, piece.x, piece.y, piece.w, piece.h);
    ctx.strokeStyle = piece.dragging
      ? "#f5c518"
      : (piece.placed ? "#5fae6e" : "rgba(234,229,214,0.5)");
    ctx.lineWidth = piece.dragging ? 3 : 1.5;
    ctx.strokeRect(piece.x, piece.y, piece.w, piece.h);
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = puzzle.solved ? "#5fae6e" : "#f5c518";
  ctx.lineWidth = 3;
  ctx.strokeRect(box.x, box.y, box.width, box.height);
  ctx.restore();

  if (puzzle.solved) {
    ctx.save();
    ctx.fillStyle = "rgba(95,174,110,0.15)";
    ctx.fillRect(box.x, box.y, box.width, box.height);
    ctx.font = `${Math.max(20, box.width * 0.07)}px 'IBM Plex Mono', monospace`;
    ctx.fillStyle = "#5fae6e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("¡COMPLETO! — puño para guardar", box.x + box.width / 2, box.y + box.height / 2);
    ctx.restore();
  }
}

function updateProgressBadge() {
  if (appState !== "puzzle") {
    progressBadge.classList.remove("visible", "solved");
    return;
  }
  const placedCount = puzzle.pieces.filter((p) => p.placed).length;
  progressText.textContent = `${placedCount} / ${puzzle.pieces.length} piezas colocadas`;
  progressBadge.classList.add("visible");
  progressBadge.classList.toggle("solved", puzzle.solved);
}

function drawVideoFrame() {
  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

function applyBWInsideBox(box) {
  const x = Math.max(0, Math.round(box.x));
  const y = Math.max(0, Math.round(box.y));
  const w = Math.min(canvas.width - x, Math.round(box.width));
  const h = Math.min(canvas.height - y, Math.round(box.height));
  if (w <= 0 || h <= 0) return;

  const region = ctx.getImageData(x, y, w, h);
  applyPhotoboothEffect(region);
  ctx.putImageData(region, x, y);
}

function drawLiveFrameOverlay(box) {
  ctx.save();
  ctx.strokeStyle = "#f5c518";
  ctx.lineWidth = 3;
  ctx.strokeRect(box.x, box.y, box.width, box.height);

  const cornerLen = 18;
  ctx.lineWidth = 4;
  const corners = [
    [box.x, box.y, 1, 1],
    [box.x + box.width, box.y, -1, 1],
    [box.x, box.y + box.height, 1, -1],
    [box.x + box.width, box.y + box.height, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + cornerLen * dy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + cornerLen * dx, cy);
    ctx.stroke();
  }
  ctx.restore();
}

function isPointInBoard(px, py, box) {
  if (!box) return false;
  return (
    px >= box.x &&
    px <= box.x + box.width &&
    py >= box.y &&
    py <= box.y + box.height
  );
}

function drawHandSkeleton(landmarksPx) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(255,255,255,0.85)";
  ctx.shadowBlur = 10;
  ctx.strokeStyle = "white";
  ctx.lineWidth = 3;

  for (const [iA, iB] of HAND_CONNECTIONS) {
    const a = landmarksPx[iA];
    const b = landmarksPx[iB];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  ctx.shadowBlur = 6;
  ctx.fillStyle = "white";
  for (const p of landmarksPx) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHandSkeletonsOverBoard(handsLandmarks, box) {
  if (!box || !handsLandmarks || handsLandmarks.length === 0) return;

  for (const lm of handsLandmarks) {
    const landmarksPx = lm.map((pt) => toPixel(mirrorLandmarkX(pt)));
    const overBoard = landmarksPx.some((p) => isPointInBoard(p.x, p.y, box));
    if (overBoard) {
      drawHandSkeleton(landmarksPx);
    }
  }
}

function startShatter(sourceCanvas, box) {
  const cols = SHATTER_COLS;
  const rows = SHATTER_ROWS;
  const fragW = sourceCanvas.width / cols;
  const fragH = sourceCanvas.height / rows;
  const fragments = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const sx = col * fragW;
      const sy = row * fragH;

      const fragCanvas = document.createElement("canvas");
      fragCanvas.width = Math.ceil(fragW);
      fragCanvas.height = Math.ceil(fragH);
      fragCanvas.getContext("2d").drawImage(
        sourceCanvas,
        sx, sy, fragW, fragH,
        0, 0, fragCanvas.width, fragCanvas.height
      );

      const cx = box.x + sx + fragW / 2;
      const cy = box.y + sy + fragH / 2;

      const boardCx = box.x + box.width / 2;
      const boardCy = box.y + box.height / 2;
      const dirX = cx - boardCx;
      const dirY = cy - boardCy;
      const dirLen = Math.max(1, Math.hypot(dirX, dirY));
      const speed = 90 + Math.random() * 160;

      fragments.push({
        canvas: fragCanvas,
        x: cx,
        y: cy,
        w: fragW,
        h: fragH,
        vx: (dirX / dirLen) * speed + (Math.random() - 0.5) * 40,
        vy: (dirY / dirLen) * speed + (Math.random() - 0.5) * 40 - 60,
        rotation: 0,
        rotationSpeed: (Math.random() - 0.5) * 6,
        gravity: 220 + Math.random() * 80,
      });
    }
  }

  shatter.fragments = fragments;
  shatter.active = true;
  shatter.startedAt = performance.now();
  appState = "shattering";
}

function updateAndDrawShatter() {
  const elapsedMs = performance.now() - shatter.startedAt;
  const t = Math.min(1, elapsedMs / SHATTER_DURATION_MS);

  if (t >= 1) {
    finishShatter();
    return;
  }

  const dt = 1 / 60;
  const fadeStart = 0.45;

  ctx.save();
  for (const frag of shatter.fragments) {
    frag.x += frag.vx * dt;
    frag.y += frag.vy * dt;
    frag.vy += frag.gravity * dt;
    frag.rotation += frag.rotationSpeed * dt;

    const alpha = t < fadeStart ? 1 : Math.max(0, 1 - (t - fadeStart) / (1 - fadeStart));
    const scale = 1 - t * 0.25;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(frag.x, frag.y);
    ctx.rotate(frag.rotation);
    ctx.scale(scale, scale);
    ctx.drawImage(frag.canvas, -frag.w / 2, -frag.h / 2, frag.w, frag.h);
    ctx.restore();
  }
  ctx.restore();
}

function finishShatter() {
  shatter.active = false;
  shatter.fragments = [];
  if (shatter.pendingCanvas) {
    addToGallery(shatter.pendingCanvas);
    statusText.textContent = "¡guardado en la tira!";
    shatter.pendingCanvas = null;
  }
  resetPuzzleOnly();
}

function handleFistReset() {
  if (appState !== "puzzle") {
    statusText.textContent = "reiniciado (puño)";
    resetPuzzleOnly();
    return;
  }

  const reallySolved = reconcilePlacedState(puzzle.boardBox, puzzle.tileW, puzzle.tileH);
  puzzle.solved = reallySolved;

  if (reallySolved && puzzle.fullPhotoboothCanvas) {
    shatter.pendingCanvas = puzzle.fullPhotoboothCanvas;
    startShatter(puzzle.fullPhotoboothCanvas, puzzle.boardBox);
  } else {
    statusText.textContent = "reiniciado (puño)";
    resetPuzzleOnly();
  }
}

let handLandmarker = null;
let fistHoldCounter = 0;
let pinchTutorialActive = false;
let pinchTutorialHoldStart = 0;

function isPinchTutorialComplete() {
  try {
    return localStorage.getItem(PINCH_TUTORIAL_KEY) === "1";
  } catch (err) {
    return false;
  }
}

function setPinchTutorialComplete() {
  try {
    localStorage.setItem(PINCH_TUTORIAL_KEY, "1");
  } catch (err) {
    console.warn("[PuzzleCam] No se pudo guardar la calibracion de pinch.", err);
  }
}

function showPinchTutorialIfNeeded() {
  if (!pinchTutorial || isPinchTutorialComplete()) {
    pinchTutorialActive = false;
    return;
  }

  pinchTutorialActive = true;
  pinchTutorialHoldStart = 0;
  pinchTutorial.classList.remove("hidden");
  if (pinchTutorialMeter) pinchTutorialMeter.style.width = "0%";
  if (pinchTutorialStatus) pinchTutorialStatus.textContent = "esperando pinch...";
  statusText.textContent = "calibra el gesto de pinch";
}

function completePinchTutorial(message = "pinch calibrado") {
  pinchTutorialActive = false;
  pinchTutorialHoldStart = 0;
  setPinchTutorialComplete();
  if (pinchTutorial) pinchTutorial.classList.add("hidden");
  if (pinchTutorialMeter) pinchTutorialMeter.style.width = "100%";
  statusText.textContent = message;
}

function handlePinchTutorial(trackedHands, rawHandCount) {
  statusDot.className = "status-dot armed";

  const now = performance.now();
  const hasPinch = trackedHands.some((hand) => isPinching(hand.landmarks));
  if (!hasPinch) {
    pinchTutorialHoldStart = 0;
    if (pinchTutorialMeter) pinchTutorialMeter.style.width = "0%";
    if (pinchTutorialStatus) {
      pinchTutorialStatus.textContent = rawHandCount > MAX_PLAYABLE_HANDS
        ? "acerca tu mano; manos extra ignoradas"
        : "esperando pinch...";
    }
    statusText.textContent = "calibra el gesto de pinch";
    return;
  }

  if (!pinchTutorialHoldStart) pinchTutorialHoldStart = now;
  const progress = Math.min(1, (now - pinchTutorialHoldStart) / PINCH_TUTORIAL_HOLD_MS);
  if (pinchTutorialMeter) pinchTutorialMeter.style.width = `${Math.round(progress * 100)}%`;
  if (pinchTutorialStatus) pinchTutorialStatus.textContent = "pinch detectado...";
  statusText.textContent = "mantén el pinch";

  if (progress >= 1) {
    completePinchTutorial();
  }
}

function processResults(result) {
  const now = performance.now();

  if (appState === "shattering") {
    updateAndDrawShatter();
    statusText.textContent = "guardando…";
    return;
  }

  const rawHandsLandmarks = result.landmarks || [];
  const trackedHands = selectPlayableHands(rawHandsLandmarks);
  const handsLandmarks = trackedHands.map((hand) => hand.landmarks);
  const extraHandsIgnored = Math.max(0, rawHandsLandmarks.length - trackedHands.length);
  const noHands = trackedHands.length === 0;

  if (pinchTutorialActive) {
    handlePinchTutorial(trackedHands, rawHandsLandmarks.length);
    return;
  }

  if (noHands) {
    statusDot.className = puzzle.solved ? "status-dot solved" : "status-dot";
    fistHoldCounter = 0;
    freezeGate.holding = false;

    handleMissingActiveDrag(now);

    if (appState === "tracking") {
      const sinceLastSeen = performance.now() - lastSeenFrame.at;
      if (lastSeenFrame.box && sinceLastSeen < FRAME_GRACE_MS) {
        applyBWInsideBox(lastSeenFrame.box);
        drawLiveFrameOverlay(lastSeenFrame.box);
      }
      statusText.textContent = isStripFull()
        ? "tira completa — descarga o reinicia"
        : "buscando manos…";
      return;
    }

    if (appState === "countdown") {
      drawCountdownOverlay(puzzle.boardBox);
      return;
    }

    if (appState === "puzzle") {
      puzzle.solved = reconcilePlacedState(puzzle.boardBox, puzzle.tileW, puzzle.tileH);
      updateProgressBadge();
      drawBoardAndPieces();
      statusText.textContent = puzzle.solved
        ? "¡rompecabezas completo! cierra el puño para guardarlo"
        : "arma el rompecabezas con pinch";
      return;
    }

    return;
  }

  statusDot.className = puzzle.solved ? "status-dot solved" : "status-dot live";

  const anyFist = trackedHands.some((hand) => isFist(hand.landmarks));
  const draggingNow = drag.activeHand !== null && drag.piece !== null;
  if (anyFist && !draggingNow && appState !== "tracking") {
    fistHoldCounter++;
    if (fistHoldCounter >= FIST_HOLD_FRAMES) {
      fistHoldCounter = 0;
      handleFistReset();
      return;
    }
  } else {
    fistHoldCounter = 0;
  }

  if (appState === "tracking") {
    if (isStripFull()) {
      statusText.textContent = "tira completa — descarga o reinicia";
      return;
    }
    if (trackedHands.length === 2) {
      const [handA, handB] = trackedHands;
      const indexA = mirrorLandmarkX(handA.landmarks[LM.INDEX_TIP]);
      const indexB = mirrorLandmarkX(handB.landmarks[LM.INDEX_TIP]);
      const frameBox = computeHandFrame(indexA, indexB);

      if (frameBox.width > 4 && frameBox.height > 4) {
        applyBWInsideBox(frameBox);
        drawLiveFrameOverlay(frameBox);
        lastSeenFrame.box = frameBox;
        lastSeenFrame.at = performance.now();
      }

      const bothPinching = isPinching(handA.landmarks) && isPinching(handB.landmarks);
      if (bothPinching && frameBox.width > 40 && frameBox.height > 40) {
        if (!freezeGate.holding) {
          freezeGate.holding = true;
          freezeGate.since = performance.now();
        }
        statusDot.className = "status-dot armed";
        statusText.textContent = "sostén el pinch…";

        if (performance.now() - freezeGate.since > FREEZE_HOLD_MS) {
          freezeGate.holding = false;
          startCountdown(frameBox);
        }
      } else {
        freezeGate.holding = false;
        statusText.textContent = extraHandsIgnored > 0
          ? "manos en seguimiento - manos extra ignoradas"
          : "manos en seguimiento";
      }
    } else {
      freezeGate.holding = false;
      const sinceLastSeen = performance.now() - lastSeenFrame.at;
      if (lastSeenFrame.box && sinceLastSeen < FRAME_GRACE_MS) {
        applyBWInsideBox(lastSeenFrame.box);
        drawLiveFrameOverlay(lastSeenFrame.box);
        statusText.textContent = extraHandsIgnored > 0
          ? "manos en seguimiento - manos extra ignoradas"
          : "manos en seguimiento";
      } else {
        statusText.textContent = extraHandsIgnored > 0
          ? "manos en seguimiento - manos extra ignoradas"
          : "manos en seguimiento";
      }
    }
    return;
  }

  if (appState === "countdown") {
    drawCountdownOverlay(puzzle.boardBox);
    return;
  }

  if (appState === "puzzle") {
    const labelsPresent = new Set();
    trackedHands.forEach((hand) => {
      const { label, landmarks: lm } = hand;
      labelsPresent.add(label);
      const pinching = isPinching(lm);
      const indexPx = toPixel(mirrorLandmarkX(lm[LM.INDEX_TIP]));
      handleDragForHand(label, pinching, indexPx, now);
    });

    if (drag.activeHand && !labelsPresent.has(drag.activeHand)) {
      handleMissingActiveDrag(now);
    }

    if (!drag.piece) {
      puzzle.solved = reconcilePlacedState(puzzle.boardBox, puzzle.tileW, puzzle.tileH);
      updateProgressBadge();
    }

    drawBoardAndPieces();
    drawHandSkeletonsOverBoard(handsLandmarks, puzzle.boardBox);

    statusText.textContent = puzzle.solved
      ? (fistHoldCounter > 0
          ? `guardando… sostén el puño (${fistHoldCounter}/${FIST_HOLD_FRAMES})`
          : "¡rompecabezas completo! cierra el puño para guardarlo")
      : (extraHandsIgnored > 0
          ? "arma el rompecabezas con pinch - manos extra ignoradas"
          : "arma el rompecabezas con pinch");
  }
}

function renderLoop() {
  if (videoEl.readyState >= 2 && handLandmarker) {
    drawVideoFrame();
    const nowMs = performance.now();
    const result = handLandmarker.detectForVideo(videoEl, nowMs);
    processResults(result);
  }
  requestAnimationFrame(renderLoop);
}

function showError(message) {
  errorBanner.textContent = message;
  errorBanner.style.display = "block";
}

function showLoaderError(message) {
  loaderText.textContent = message;
  loaderText.style.color = "#e0533d";
  loaderRetry.classList.remove("hidden");
}

function resetLoaderUI() {
  loadingOverlay.classList.remove("hidden");
  loaderText.style.color = "";
  loaderText.textContent = "activando cámara…";
  loaderRetry.classList.add("hidden");
  errorBanner.style.display = "none";
}

async function boot() {
  resetLoaderUI();

  let settled = false;
  const watchdogMs = (LOAD_TIMEOUT_MS * 2) + 5000;
  const watchdog = setTimeout(() => {
    if (!settled) {
      showLoaderError("La carga está tardando demasiado. Pulsa reintentar o revisa tu conexión.");
    }
  }, watchdogMs);

  try {
    if (!videoEl.srcObject) {
      await initWebcam();
    }

    handLandmarker = await initHandLandmarker();

    settled = true;
    clearTimeout(watchdog);
    loadingOverlay.classList.add("hidden");
    statusText.textContent = "listo";
    showPinchTutorialIfNeeded();
    requestAnimationFrame(renderLoop);
  } catch (err) {
    settled = true;
    clearTimeout(watchdog);
    if (err && err.name === "NotAllowedError") {
      showLoaderError("Permiso de cámara denegado. Habilítalo en la configuración del navegador y pulsa reintentar.");
    } else if (err && err.name === "NotFoundError") {
      showLoaderError("No se encontró ninguna webcam disponible.");
    } else {
      showLoaderError((err && err.message) || "Error iniciando la app.");
    }
  }
}

loaderRetry.addEventListener("click", () => {
  boot();
});

if (pinchTutorialSkip) {
  pinchTutorialSkip.addEventListener("click", () => {
    completePinchTutorial("tutorial omitido");
  });
}

if (downloadStripBtn) {
  downloadStripBtn.addEventListener("click", downloadPhotoStrip);
  updateStripDownloadAvailability();
}

if (retryShareBtn) {
  retryShareBtn.addEventListener("click", () => shareCurrentStrip());
}

if (newStripBtn) {
  newStripBtn.addEventListener("click", resetEverything);
}

if (resetAllBtn) {
  resetAllBtn.addEventListener("click", () => {
    const confirmed = window.confirm(
      "¿Seguro que quieres borrar toda la tira de fotos y empezar de nuevo?"
    );
    if (confirmed) resetEverything();
  });
}

boot();
