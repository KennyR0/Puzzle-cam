export const EXPERIENCE_MODES = Object.freeze({
  strip: Object.freeze({ id: "strip", targetPhotos: 3, title: "Tira de 3", description: "Tres rompecabezas, una tira final", privacy: "Al completar 3 fotos, la tira se sube temporalmente para que puedas descargarla. Se elimina en 24 horas.", completeMessage: "tira completa", downloadPrefix: "puzzlecam-tira", downloadLabel: "descargar tira" }),
  single: Object.freeze({ id: "single", targetPhotos: 1, title: "Foto rápida", description: "Un rompecabezas, una descarga", privacy: "Al completar 1 foto, se sube temporalmente para que puedas descargarla. Se elimina en 24 horas.", completeMessage: "foto completa", downloadPrefix: "puzzlecam-foto", downloadLabel: "descargar foto" }),
});

export function getExperienceMode(modeId) {
  return EXPERIENCE_MODES[modeId] ?? null;
}
