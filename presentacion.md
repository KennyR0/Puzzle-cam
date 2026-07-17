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
4. **Arma o resuelve el rompecabezas.** Con un pinch en una mano "agarras" una pieza y la arrastras a su lugar. Para acelerar la fila, también puedes mantener dos palmas abiertas durante 1 segundo y las 9 piezas se ordenan juntas.
5. **Guarda.** Al completar el puzzle, cierras el puño para guardarlo. La imagen se rearma y "cae" en una tira lateral, como una tira de fotomatón clásica.
6. **Repite y descarga.** Se pueden guardar hasta 3 fotos en la tira. Al llenarla, se puede descargar como una sola imagen para llevársela.

---

## Los gestos, resumidos

| Gesto | Qué hace |
|---|---|
| Pinch con ambas manos | Congela el recuadro y arranca la cuenta regresiva |
| Pinch con una mano sobre una pieza | Arrastra esa pieza del rompecabezas |
| Dos palmas abiertas durante 1 segundo | Ordena automáticamente las 9 piezas; todavía debes cerrar el puño para guardar |
| Puño cerrado (sostenido) | Guarda el puzzle armado en la tira / reinicia el tablero |

No hace falta tocar nada: cámara, manos, y listo.

---

## ¿Cómo "ve" las manos?

La app usa un modelo de inteligencia artificial llamado **HandLandmarker**, parte de una librería de Google llamada **MediaPipe**. Este modelo corre directamente en el navegador (no manda video a ningún servidor) y devuelve, muchas veces por segundo, la posición de 21 puntos clave de cada mano: la punta de cada dedo, los nudillos, la muñeca. Con esas coordenadas, la app calcula cosas simples como "¿el pulgar y el índice están juntos?" (pinch), "¿los dedos están todos doblados?" (puño) o "¿las dos palmas siguen abiertas?" (resolución automática).

Todo el resto — dibujar el puzzle, cortar la foto en piezas, aplicar el filtro blanco y negro, animar la tira — se hace con dibujo 2D estándar del navegador (Canvas), sin frameworks.

---

## Por qué es interesante para mostrar en una expo

- **Cero fricción:** no hay que instalar apps, crear cuentas ni tocar superficies (ideal para stands, ferias, eventos con mucha gente).
- **Corre en cualquier laptop con cámara** y un navegador moderno (Chrome/Edge recomendado).
- **La IA sigue siendo local:** el video nunca se transmite. Solo la tira terminada se sube temporalmente cuando se completa, para que el visitante pueda descargarla mediante QR.
- **Es lúdico:** combina algo técnico (seguimiento de manos con IA) con algo tangible y divertido (armar un rompecabezas con las manos).
- **Código abierto (MIT):** cualquiera puede clonarlo, modificarlo y usarlo libremente.

---

## Stack técnico (para quien pregunte detalles)

- **MediaPipe Tasks Vision v0.10.14** — detección de manos (IA) corriendo en el navegador.
- **Canvas 2D API** — todo el renderizado: video, puzzle, efectos, animaciones.
- **JavaScript puro (ES Modules)** — sin React, sin Vue, sin frameworks.
- **CSS con variables personalizadas** — para el theming visual.
- MediaPipe y su modelo se sirven desde archivos locales; solo el generador de QR se carga desde un CDN. No requiere `npm install` ni compilación.

---

## Preguntas frecuentes del público

**¿Sube mis fotos a internet?**
El video y el reconocimiento de manos nunca salen del computador. Al completar las 3 fotos, únicamente la tira final se sube a un almacenamiento privado; el enlace vence en 24 horas y el archivo se elimina automáticamente.

**¿Funciona en celular?**
Está pensado para escritorio/laptop con cámara web. En celular el soporte es limitado por ahora.

**¿Necesita internet?**
La cámara, el modelo de IA y el rompecabezas funcionan con archivos locales. Se necesita internet para cargar el generador de QR y publicar la tira temporal; si falla la red, todavía puede descargarse en el computador.

**¿Puedo quedarme con la foto?**
Sí. Al completar la tira puedes escanear el QR para descargar un JPEG en tu teléfono o guardar el PNG original desde el computador.
