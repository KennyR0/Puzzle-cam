# PuzzleCam — Guía de Presentación

*Fotomatón controlado con las manos, sin instalar nada.*

---

## ¿Qué es esto, en una frase?

PuzzleCam convierte tu cámara web en un fotomatón mágico: usas tus manos para "enmarcar" una foto, la app la transforma en un rompecabezas de 9 piezas en blanco y negro, y tú lo armas moviendo las piezas con gestos, sin tocar el teclado ni el mouse.

Corre 100% en el navegador. No hay backend, no hay base de datos, no hay nada que instalar: se abre en Chrome y ya está.

---

## La experiencia, paso a paso

1. **Enmárcate.** Pones ambas manos frente a la cámara y haces un gesto de "pinch" (juntar el pulgar y el índice) con cada una. Eso define un recuadro — como si estuvieras haciendo un marco con los dedos.
2. **Cuenta regresiva.** Mantienes el pinch un momento y arranca una cuenta de 3 segundos.
3. **Captura.** La app toma la foto dentro de ese recuadro y la convierte automáticamente en un puzzle 3x3 con un efecto de foto vieja en blanco y negro (contraste, grano).
4. **Arma el rompecabezas.** Con un pinch en una mano "agarras" una pieza y la arrastras a su lugar — todo con gestos, en el aire.
5. **Guarda.** Al completar el puzzle, cierras el puño para guardarlo. La imagen se rearma y "cae" en una tira lateral, como una tira de fotomatón clásica.
6. **Repite y descarga.** Se pueden guardar hasta 3 fotos en la tira. Al llenarla, se puede descargar como una sola imagen para llevársela.

---

## Los gestos, resumidos

| Gesto | Qué hace |
|---|---|
| Pinch con ambas manos | Congela el recuadro y arranca la cuenta regresiva |
| Pinch con una mano sobre una pieza | Arrastra esa pieza del rompecabezas |
| Puño cerrado (sostenido) | Guarda el puzzle armado en la tira / reinicia el tablero |

No hace falta tocar nada: cámara, manos, y listo.

---

## ¿Cómo "ve" las manos?

La app usa un modelo de inteligencia artificial llamado **HandLandmarker**, parte de una librería de Google llamada **MediaPipe**. Este modelo corre directamente en el navegador (no manda video a ningún servidor) y devuelve, muchas veces por segundo, la posición de 21 puntos clave de cada mano: la punta de cada dedo, los nudillos, la muñeca. Con esas coordenadas, la app calcula cosas simples como "¿el pulgar y el índice están juntos?" (pinch) o "¿los dedos están todos doblados?" (puño).

Todo el resto — dibujar el puzzle, cortar la foto en piezas, aplicar el filtro blanco y negro, animar la tira — se hace con dibujo 2D estándar del navegador (Canvas), sin frameworks.

---

## Por qué es interesante para mostrar en una expo

- **Cero fricción:** no hay que instalar apps, crear cuentas ni tocar superficies (ideal para stands, ferias, eventos con mucha gente).
- **Corre en cualquier laptop con cámara** y un navegador moderno (Chrome/Edge recomendado).
- **Toda la IA es local:** nada de tu cámara se sube a ningún servidor; la privacidad está resuelta por diseño.
- **Es lúdico:** combina algo técnico (seguimiento de manos con IA) con algo tangible y divertido (armar un rompecabezas con las manos).
- **Código abierto (MIT):** cualquiera puede clonarlo, modificarlo y usarlo libremente.

---

## Stack técnico (para quien pregunte detalles)

- **MediaPipe Tasks Vision v0.10.14** — detección de manos (IA) corriendo en el navegador.
- **Canvas 2D API** — todo el renderizado: video, puzzle, efectos, animaciones.
- **JavaScript puro (ES Modules)** — sin React, sin Vue, sin frameworks.
- **CSS con variables personalizadas** — para el theming visual.
- Todo se carga por CDN; no requiere `npm install` ni compilación.

---

## Preguntas frecuentes del público

**¿Sube mis fotos a internet?**
No. La foto se procesa y se guarda solo en la memoria del navegador, en esa sesión. Si cierras o recargas la página, se pierde (a menos que la hayas descargado).

**¿Funciona en celular?**
Está pensado para escritorio/laptop con cámara web. En celular el soporte es limitado por ahora.

**¿Necesita internet?**
Solo la primera vez, para descargar el modelo de IA (~10MB). Después de eso podría funcionar sin conexión, aunque en la versión actual las librerías se cargan siempre desde un CDN.

**¿Puedo quedarme con la foto?**
Sí, al completar la tira (3 fotos) se puede descargar como una sola imagen PNG.