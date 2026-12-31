<img src="public/icon-192.png" width="96" alt="" />

# Blood

App web para el móvil: rutina de tres días, registro de series, descanso, progreso y cada ejercicio en 3D.

```bash
npm install
npm run dev      # para programar
npm test         # pruebas de la lógica
npm run build    # deja la app lista en dist/ (unos 300 MB, casi todo modelos 3D)
npm run preview  # sirve dist/ en local
npm run imagenes # vuelve a dibujar las miniaturas y el mapa muscular (necesita Google Chrome)
npm run logo     # vuelve a dibujar el logo y los iconos (necesita Google Chrome)
```

## Dónde está cada cosa

| Archivo | Contenido |
| --- | --- |
| `src/routine.ts` | La rutina original: ejercicios, series, descansos y alternativas |
| `src/coach.ts` | Cuándo subir o bajar peso, récords, fuerza y series por músculo |
| `src/catalog.ts` | Búsqueda, textos en español y qué ejercicios exigen a la lumbar |
| `src/similar.ts` | Qué ejercicios pueden sustituir a otro |
| `src/data/*.txt` | Nombres y errores en español, y movimiento y material de cada ejercicio (`grupos.txt`). Se editan a mano |
| `src/data/propios.json` | Ejercicios que no son de TalktoFit. Por ahora, caminar al aire libre |
| `scripts/caminar.mjs` | Hace la animación de caminar al aire libre a partir de la de la cinta (`npm run caminar`) |
| `src/watch.ts` | Lee los entrenos del Apple Watch que copia el atajo y los reparte en el historial |
| `scripts/atajo.mjs` | Hace el atajo del iPhone, `public/Reloj a Blood.shortcut` (`npm run atajo`, necesita un Mac) |
| `src/store.ts` | Datos guardados en el navegador (`localStorage`) y copias de seguridad |
| `src/sw.js` | Funcionamiento sin conexión |
| `src/updates.ts` | Paso a una versión nueva: sola al abrir la app, o con un aviso si la estás usando |
| `src/ui/` | Pantallas. `history.tsx` es el historial y `edit.tsx`, el editor de entrenos pasados |
| `src/style.css` | Todo el aspecto: colores y medidas arriba del archivo |
| `src/player/` | Reproductor 3D de TalktoFit. `index.ts` está modificado: luz para fondo oscuro (`rim`) y encuadre (`focus`, `near`) |
| `public/data/` | Modelos y animaciones de TalktoFit 3D Exercises 2.4.1 |
| `scripts/logo.mjs` | El logo: una «b» que es una gota, con el agujero de un disco. Genera `public/logo.svg` y los iconos |
| `public/minis/`, `public/cuerpo/` | Miniaturas y mapa muscular, dibujados con esos modelos por `scripts/render.mjs` |

Si actualizas `public/data`, ejecuta `npm run caminar` y `npm run imagenes` y cambia también el nombre de `MODELS` en `src/sw.js`.

## Publicar

La app está en https://guilletruan-sys.github.io/blood/. Cada `git push` a `main` pasa las pruebas y la vuelve a publicar en GitHub Pages (`.github/workflows/publicar.yml`).

`dist/` es una web estática, así que también sirve cualquier otro hosting con HTTPS. Los datos de entrenamiento no salen del móvil.

## Apple Watch

Una web no puede leer la app Salud. Un atajo del iPhone copia los últimos entrenos del reloj como texto, y Blood los lee al pegarlos. Los datos no salen del teléfono.

Se instala una vez, desde el iPhone (hace falta iOS 26 o posterior):

1. Instala [Actions](https://apps.apple.com/app/id1586435171), gratuita. La app Atajos no sabe leer entrenos, y Actions sí.
2. Abre [este enlace](https://guilletruan-sys.github.io/blood/Reloj%20a%20Blood.shortcut) en Safari, descarga el atajo, ábrelo y toca «Añadir atajo».
3. Ejecútalo y acepta los permisos de Salud y del portapapeles.

Después de entrenar, con el iPhone desbloqueado: ejecuta «Reloj a Blood», abre Blood, toca el icono del reloj, arriba en Hoy, y pega.

Para montarlo a mano, estas son las acciones:

1. **Find Workout** (de Actions), con un límite de 200. Si solo trae los de la última semana, añade el filtro «Start Date está en los últimos 365 días».
2. **Repetir con cada**, sobre el resultado. Dentro, una acción **Texto** con cinco datos de «Elemento repetido» separados por `;`: inicio, fin, tipo, calorías activas y distancia. El inicio y el fin, con formato de fecha personalizado `yyyy-MM-dd'T'HH:mm:ssXXXXX`.
3. **Combinar texto**, con «Resultados de repetición» y líneas nuevas.
4. **Texto**: una primera línea que diga `blood-reloj`, y debajo el texto combinado.
5. **Copiar al portapapeles**.

## Licencias

El reproductor, los ejercicios y los cuerpos son de [TalktoFit 3D Exercises](https://github.com/cihataykas/talktofit-3d-exercises), con licencia MIT. Las miniaturas, el mapa muscular y la animación de caminar al aire libre salen de esos mismos modelos. Las máquinas son de [gym3d](https://github.com/devteamdrew/gym3d), también MIT. Los textos de las licencias están en `public/data/LICENSE.txt` y `public/data/equipment/gym3d-LICENSE.txt`, y tienen que publicarse con la app.
