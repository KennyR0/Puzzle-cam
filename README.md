# PuzzleCam — Gesture Capture

App de fotomatón controlada por gestos manuales que corre completamente en el navegador. Sin instalación, sin backend, sin dependencias que instalar.

---

## **DESCRIPCIÓN**

PuzzleCam captura una foto usando las manos como "marco", la convierte en un rompecabezas 3x3 con efecto fotográfico en blanco y negro, y permite armarlo usando gestos de pinch. Al completarlo, se guarda en una tira de fotos descargable.

---

## **REQUISITOS DEL SISTEMA**

- **Navegador:** Chrome o Edge (recomendado), Firefox
- **Hardware:** Cámara web
- **Conexión a internet:** Requerida para generar y descargar la tira mediante QR
- **Servidor local:** Requerido para ejecutar la app (no se puede abrir como archivo directamente)

---

## **INSTALACIÓN Y CONFIGURACIÓN**

### 1. Clonar el repositorio

```bash
git clone https://github.com/mishu006/Puzzle.git
cd Puzzle
```

### 2. Levantar un servidor local

La app usa módulos ES y acceso a cámara, por lo que necesita correr sobre HTTP.

Instala la extensión [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) en VS Code y haz clic en **Go Live**.

### 3. Abrir en el navegador

```
http://localhost:5500
```

Permite el acceso a la cámara cuando el navegador lo solicite.

---

## **ESTRUCTURA DEL PROYECTO**

```
Puzzle/
├── index.html        # Punto de entrada de la app
├── app.js            # Lógica completa (tracking, puzzle, galería)
├── gesture-logic.js  # Detección proporcional de palmas y tiempo de espera
├── css/
│   └── styles.css    # Estilos y layout
└── .gitignore
```

---

## **GESTOS DE CONTROL**

| Gesto | Acción |
|---|---|
| Ambas manos haciendo pinch | Congelar el área y comenzar cuenta regresiva |
| Una mano haciendo pinch sobre una pieza | Arrastrar la pieza del puzzle |
| Dos palmas abiertas durante 1 segundo | Resolver automáticamente las 9 piezas |
| Puño cerrado (mantener) | Guardar puzzle completado / Reiniciar tablero |

---

## **LÓGICA DE LA APLICACIÓN**

1. Muestra ambas manos a la cámara y haz pinch para definir el recuadro de captura
2. Mantén el pinch durante la cuenta regresiva — la foto se toma automáticamente
3. La foto se divide en un puzzle 3x3 con filtro de fotomatón en blanco y negro
4. Reorganiza las piezas con gestos de pinch o mantén dos palmas abiertas durante 1 segundo para resolverlas automáticamente
5. Al completarlo, cierra el puño para guardar en la tira con animación de fragmentación
6. Al completar 3 puzzles, escanea el QR para descargar la tira en tu teléfono o usa la descarga local

La copia compartida mediante QR se almacena de forma privada en Supabase. Su enlace vence a las 24 horas y el archivo se elimina automáticamente.

---

## **STACK TECNOLÓGICO**

- **[MediaPipe Tasks Vision](https://developers.google.com/mediapipe)** `v0.10.14` — detección de landmarks de la mano
- **Canvas 2D API** — renderizado, piezas del puzzle, efecto fotomatón
- **JavaScript (ES Modules)** — sin frameworks
- **CSS Custom Properties** — theming y layout

MediaPipe, su modelo y el runtime WASM se sirven desde `assets/mediapipe`. El generador de QR se carga con una versión fijada desde jsDelivr. No se requiere `npm install`.

Para activar el QR, sigue [SUPABASE_SETUP.md](SUPABASE_SETUP.md). Sin `config.js`, la captura y la descarga local siguen funcionando y el panel muestra una opción para configurar la nube.

---

## **GUIA DE SOLUCION DE PROBLEMAS**

### **La cámara no enciende**

Verifica que ninguna otra aplicación (Teams, Zoom, Discord, etc.) esté usando la cámara en segundo plano.

### **La app no carga el modelo**

MediaPipe se sirve desde los archivos locales del proyecto. Si el QR no aparece, comprueba el acceso a jsDelivr y a tu proyecto de Supabase; la descarga PNG local seguirá disponible.

### **La app muestra pantalla negra**

Asegúrate de estar abriendo la app desde un servidor local (HTTP), no directamente como archivo desde el explorador de archivos.

### **El gesto de pinch no se detecta**

Asegúrate de tener buena iluminación y que ambas manos sean visibles para la cámara. Acerca más el índice y el pulgar hasta que el punto amarillo en pantalla se active.

---

## **COMPATIBILIDAD DE NAVEGADORES**

| Navegador | Soporte |
|---|---|
| Chrome / Edge | Recomendado |
| Firefox | Compatible |
| Safari | Limitado (puede requerir permisos adicionales) |
| Movil | Limitado (recomendado en escritorio) |

---

## **LICENCIA**

MIT — libre para usar, modificar y compartir.
