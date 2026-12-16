# Design — Entrelíneas

Derivado del código entregado (`src/styles.css`, `src/components/*`). Mundo propio: **"leche de fresa y lavanda"**. Una pareja leyendo de noche; la interfaz es suave, redondeada y casi comestible, pero la página manda: el libro es lo más claro y nítido de cada pantalla.

## Direction contract

- **Tesis:** leer es un ritual de dos; la app se siente como una libreta compartida, no como un lector de PDF.
- **Mundo propio:** lavanda de fondo (`#f3f1ff`), fresa de acento (`#ef4880`), papel blanco cálido para la lectura, animales kawaii como personas.
- **Historia:** abrir → racha viva → sala con tu pareja → los dos tocan «Pasar página» → la hoja gira.
- **Primer viewport:** saludo + tarjeta de racha con llama mascota + lectura en curso; nunca un panel de métricas.
- **Forma:** radios generosos (14/20/28/36), sombras lilas difusas (nunca duras), vidrio esmerilado solo en la barra de pestañas y el dock del lector.
- **Acabado:** selección, scrollbars y foco con el color de marca; movimiento con resortes suaves y reducción de movimiento respetada.

## Color

| Rol | Claro | Noche |
|---|---|---|
| Fondo | `#f3f1ff` | `#17142b` |
| Superficie | `#ffffff` / `#faf8ff` / `#f1eeff` | `#241f42` / `#2b2550` / `#332d5c` |
| Tinta | `#2a2347` · `#5c5580` · `#6f6892` | `#f6f3ff` · `#c3bce8` · `#a59ed0` |
| Fresa (acento) | `#ef4880` (suave `#ffe3ee`) | `#ff6b9d` |
| Cielo / Menta / Mantequilla / Lila / Durazno | `#5b82ff` `#2fbf98` `#ffc53d` `#9a78ff` `#ff8e66` | versiones más claras |
| Peligro | `#e5484d` | — |

Lectura: papel claro, sepia y noche (ajustes del lector), independientes del tema general.

## Tipografía

- **Fredoka** (display, 500–700): títulos, números grandes, botones. Redondeada, amable.
- **Nunito** (cuerpo, 400–900): texto corrido, etiquetas, datos.
- Ambas autoalojadas (`/fonts`, latin + latin-ext, `font-display: swap`). Sin kickers sobre los títulos ni texto con degradado.

## Componentes clave

- **Botones:** `btn-primary` (fresa con brillo), `btn-soft`, `btn-ghost`; altura táctil ≥ 48px; estado presionado con escala.
- **Tarjetas:** superficie blanca, radio 28, `--shadow-m`.
- **Portada de libro (`.bk`):** lomo con degradado, grosor de páginas, inclinación al pasar el cursor.
- **Lector (`PageFlip`):** hoja 3D que gira sobre el lomo, sombreado, página siguiente asomando, pila de páginas con grosor.
- **Hojas (`Sheet`):** modal inferior con asa, montada en `document.body` para quedar sobre la barra de pestañas.
- **Barra de pestañas:** vidrio flotante en móvil; riel lateral ≥ 900px.
- **Avatares:** ocho animales kawaii en SVG con color de tono.
- **Llama:** mascota de la racha que cambia de ánimo (apagada, encendida, celebrando).
- **Trofeos:** medallas con listón por categoría (21).

## Movimiento

- CSS: `--ease-out: cubic-bezier(.22,1,.36,1)`; sin rebotes elásticos en CSS.
- Framer Motion: resortes (`stiffness 300–400, damping 28–36`) para hojas, tarjetas y capas.
- Sonidos sintetizados (WebAudio) y hápticos de Capacitor, siempre opcionales.
- `prefers-reduced-motion`: se anulan giros, confeti y resortes.

## Accesibilidad

- Contraste de tinta secundaria ≥ 4.5:1 sobre fondo claro.
- Controles con etiqueta accesible, foco visible en fresa, hojas con trampa de foco, objetivos ≥ 44px.

## No hacer

Rayas laterales de acento, degradado en el texto, sombras duras desplazadas, emoji como sistema de iconos (iconos = lucide), tarjetas dentro de tarjetas, métricas decorativas sin significado.
