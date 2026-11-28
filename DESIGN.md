---
name: Lux
description: Sistema de hábitos y productividad con progresión tipo juego, hecho de vidrio oscuro sobre un fondo casi negro y luz de color por módulo.
colors:
  void: "#020204"
  glass-slate: "#111827"
  glass-fill: "rgba(17, 24, 39, 0.7)"
  glass-tint: "rgba(255, 255, 255, 0.05)"
  glass-tint-hover: "rgba(255, 255, 255, 0.1)"
  glass-rim: "rgba(255, 255, 255, 0.1)"
  text-primary: "#ffffff"
  text-dim: "rgba(255, 255, 255, 0.6)"
  text-faint: "rgba(255, 255, 255, 0.3)"
  prism-indigo: "#4f46e5"
  prism-pink: "#ec4899"
  prism-violet: "#8b5cf6"
  spectrum-cyan: "#06b6d4"
  spectrum-emerald: "#10b981"
  spectrum-amber: "#f59e0b"
  spectrum-rose: "#f43f5e"
typography:
  display:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 900
    lineHeight: "2.5rem"
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: "2rem"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: "1.75rem"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.25rem"
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "10px"
    fontWeight: 700
    lineHeight: "1rem"
    letterSpacing: "0.1em"
  readout:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "8px"
    fontWeight: 500
    lineHeight: "1rem"
    letterSpacing: "0.1em"
rounded:
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  tile: "20px"
  3xl: "24px"
  full: "9999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  glass-panel:
    backgroundColor: "{colors.glass-fill}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.2xl}"
    padding: "16px"
  button-secondary:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.text-dim}"
    typography: "{typography.body}"
    rounded: "{rounded.2xl}"
    padding: "12px 24px"
  button-secondary-hover:
    backgroundColor: "{colors.glass-tint-hover}"
    textColor: "{colors.text-primary}"
  icon-button:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.text-dim}"
    rounded: "{rounded.full}"
    size: "36px"
  icon-button-hover:
    backgroundColor: "{colors.glass-tint-hover}"
    textColor: "{colors.text-primary}"
  dock-item:
    textColor: "{colors.text-faint}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    width: "40px"
  dock-item-active:
    textColor: "{colors.text-primary}"
---

# Design System: Lux

## Overview

**Creative North Star: "El Prisma Nocturno"**

Lux es un cuarto oscuro con un prisma en el centro. El fondo es casi negro (#020204) y sobre él flotan paneles de vidrio translúcido; la luz entra de color: índigo y rosa como atmósfera, y un espectro (cian, esmeralda, ámbar, rosa) que da a cada módulo su propio tono, igual que el prisma del logo descompone la luz. La interfaz se lee como un instrumento: etiquetas diminutas en mayúsculas, lecturas en monoespaciada y una jerarquía que sube y baja con la opacidad del blanco.

La densidad es alta y pensada para el pulgar: todo lo tocable es suave y redondeado, responde al instante al toque (escala 0.95) y las etiquetas son compactas y firmes. La profundidad viene del vidrio, del borde de luz y del brillo de acento, que marca estado y progreso. Todo está sometido a un presupuesto de rendimiento móvil: el blur tiene tope, no hay capas de ruido ni animaciones pesadas.

El sistema es tematizable: el tema por defecto "Ether" convive con unos veinte temas alternativos (fondo, brillo primario/secundario, tinte del vidrio y color de texto cambian por variables CSS) y un solo tema claro, `modern_light`.

**Key Characteristics:**
- Fondo casi negro con vidrio translúcido, borde de luz de 10-15 % y brillo interior superior.
- Acento de color por módulo (cian, esmeralda, ámbar, rosa, índigo) en lugar de un único color de marca.
- Tipografía Inter muy pesada (bold y black) con microetiquetas en mayúsculas y lecturas en JetBrains Mono.
- Todo muy redondeado: pastillas completas, esquinas de 12-24 px.
- Respuesta táctil inmediata y movimiento de resorte; solo se anima `transform` y `opacity`.
- Rendimiento móvil como restricción de diseño (blur con tope, sin efectos costosos).

## Colors

Un vacío casi negro, vidrio gris pizarra y una luz de color que se reparte por módulo.

### Primary
- **Índigo Prisma** (#4f46e5): brillo primario del tema Ether, usado en la sombra ambiental de los paneles de vidrio y en el estado primario de progreso y foco. Es atmósfera más que botón.
- **Rosa Prisma** (#ec4899): brillo secundario del tema Ether; la segunda mitad de la luz de fondo y de los degradados de acento.

### Secondary
- **Violeta Aurora** (#8b5cf6): matiz intermedio de la aurora; refuerzo de fondos y degradados.

### Tertiary
- **Cian Espectro** (#06b6d4): el acento de módulo más frecuente (progreso, foco, información).
- **Esmeralda Espectro** (#10b981): éxito, constancia y logro; su glow marca avance (`shadow-neon-emerald`).
- **Ámbar Espectro** (#f59e0b): rachas, recompensas y advertencias suaves.
- **Rosa Rojo Espectro** (#f43f5e): pérdida, riesgo y alerta; su glow marca peligro (`shadow-neon-rose`).

### Neutral
- **Vacío Nocturno** (#020204): fondo base (`--color-bg-depth: 2 2 4`) y color de tema del navegador.
- **Pizarra de Vidrio** (#111827): base del panel de vidrio (`gray-900`), siempre translúcida.
- **Relleno de Vidrio** (rgba(17, 24, 39, 0.7)): superficie de panel estándar.
- **Tinte de Vidrio** (rgba(255, 255, 255, 0.05) a 0.1): fondo de botones, fichas y controles sobre un panel; sube a 0.1 en hover.
- **Borde de Luz** (rgba(255, 255, 255, 0.1)): contorno de casi todo (los paneles de mayor jerarquía usan 0.15).
- **Blanco Texto** (#ffffff): texto principal; el texto secundario baja a 60 % y el terciario a 30 % de opacidad.

### Named Rules
**The Earned Glow Rule.** El glow de color es estructural y significa algo: estado, progreso, logro o peligro. Una superficie que no comunica nada no brilla.
**The One Spectrum Hue Rule.** Cada módulo toma un solo matiz del espectro; no se mezclan varios acentos de color saturado en una misma tarjeta.
**The Opacity Hierarchy Rule.** La jerarquía de texto se hace bajando la opacidad del blanco (100 / 60 / 30 %), no inventando grises.

## Typography

**Display Font:** Inter (con -apple-system, Segoe UI, Roboto, sans-serif)
**Body Font:** Inter
**Label/Mono Font:** JetBrains Mono (lecturas y contadores)

**Character:** Inter en pesos bold y black, muy compacta y firme, que da seriedad deportiva a una interfaz de gran densidad. JetBrains Mono aparece solo en lecturas pequeñas (contadores, indicadores del dock) y refuerza el aire de instrumento.

### Hierarchy
- **Display** (900, 2.25rem / 2.5rem): números grandes, rangos y titulares de impacto (también `text-4xl` en momentos de logro).
- **Headline** (700, 1.5rem / 2rem): títulos de pantalla y de sección.
- **Title** (700, 1.125rem / 1.75rem): títulos de tarjeta y de modal.
- **Body** (500, 0.875rem / 1.25rem): texto corriente y botones; el cuerpo más habitual en la app es `text-xs` y `text-sm`.
- **Label** (700, 10px, tracking 0.1em, mayúsculas): etiquetas de dock, chips y títulos pequeños. Hay también tamaños de 8, 9, 11, 12, 13, 14 y 15 px fijados con valores arbitrarios.
- **Readout** (JetBrains Mono 500, 8px, tracking 0.1em): indicadores numéricos como "1/2" en el dock.

### Named Rules
**The Heavy Weight Rule.** El peso base de la interfaz es bold; los datos clave van en black. Los pesos light y normal casi no aparecen.
**The Micro Label Rule.** Las etiquetas auxiliares son diminutas, en mayúsculas y con tracking amplio; si necesitan leerse bien, suben de tamaño en lugar de cambiar de estilo.

## Layout

Una app de una sola pantalla sin scroll en el cuerpo (`overflow: hidden` en html, body y raíz): cada vista gestiona su propio scroll, y las barras de desplazamiento están ocultas. La navegación vive abajo, en un dock a la altura del pulgar, y se respetan las áreas seguras (`env(safe-area-inset-top)`, `--sab`). Pensada para móvil en vertical y un solo gesto; sin selección de texto ni rebote de desplazamiento.

El espaciado es la escala de Tailwind, con valores comunes de 6, 8, 12, 16 y 24 px. Los controles táctiles miden 32-44 px (36 y 40 son los más usados). La densidad es alta: muchas tarjetas pequeñas con microetiquetas por pantalla. A 768 px o menos se activa el modo móvil de rendimiento (blur reducido, transiciones de 0.2 s).

## Elevation & Depth

Híbrido de vidrio por capas y luz de acento. La profundidad no se hace con sombras negras pesadas sino con translucidez, un borde de luz blanco y un brillo interior en el borde superior; las sombras son ambientales y suaves, a veces teñidas de índigo. El glow de color (esmeralda, rosa, índigo) es estructural y comunica estado o progreso. El blur de fondo tiene tope por estabilidad: 13.3 px en escritorio y 6.6 px en móvil, con reglas propias para Android WebView (`.android-webview`).

### Shadow Vocabulary
- **Brillo interior** (`inset 0 1px 0 0 rgba(255, 255, 255, 0.12)`): reflejo especular en el borde superior de los paneles (0.08 en `.glass-panel`, 0.15 en `shadow-glass-inset`).
- **Panel de vidrio** (`0 8px 24px -8px rgba(0, 0, 0, 0.4)`): elevación estándar de `.glass-panel`.
- **Panel con atmósfera** (`0 12px 30px -16px rgba(79, 70, 229, 0.12)`): el `GlassPanel` de React, con halo índigo muy tenue.
- **Glow esmeralda** (`0 0 20px -5px rgba(16, 185, 129, 0.5)`): avance y logro.
- **Glow rosa** (`0 0 20px -5px rgba(244, 63, 94, 0.5)`): peligro o pérdida.

### Named Rules
**The Capped Blur Rule.** Ningún desenfoque supera el tope fijado (13.3 px en escritorio, 6.6 px en móvil); el rendimiento 60 fps es un requisito, no un extra.
**The Specular Edge Rule.** Todo panel translúcido lleva un borde de luz y un brillo interior arriba; sin ese borde, el vidrio se vuelve una mancha gris.

## Shapes

Redondeado y suave en todo. Las pastillas completas (`rounded-full`, la forma más repetida) son para botones, chips e indicadores; las tarjetas y modales usan 16 px (`rounded-2xl`), 12 px para controles medianos, 8 px para detalles y 20-24 px para tarjetas grandes o de héroe. Los contornos son de 1 px, nunca gruesos, y casi siempre blancos al 5-15 %. Las siluetas son simples: círculos, cápsulas y rectángulos suaves; las formas decorativas las aporta la luz, no la geometría.

## Components

Todo es vidrio y pastilla: el carácter del conjunto es táctil y confiado.

### Buttons
- **Shape:** pastilla o esquina de 16 px (`rounded-full` / `rounded-2xl`).
- **Primary / Secondary:** sobre vidrio, fondo blanco al 5 % y borde blanco al 10 %, texto blanco al 60-70 %; padding 12 px por 24 px, 14 px, peso bold.
- **Hover / Focus:** el fondo sube al 10 % y el texto a 100 %; el hover solo se aplica donde hay puntero (variante `desktop-hover`).
- **Press:** `scale(0.95)` y opacidad 0.7 en 50 ms en móvil, para una respuesta sin retraso.

### Icon Buttons
- **Style:** círculo de 32-44 px (36 el más común), fondo blanco al 5 %, ícono blanco al 60 %, borde blanco al 10 % en variantes con contorno; presión con `scale(0.9-0.95)`.

### Cards / Containers (Glass Panel)
- **Corner Style:** 16 px (`rounded-2xl`).
- **Background:** gris pizarra translúcido (gris-900 al 60-70 %) con un degradado blanco muy tenue arriba.
- **Shadow Strategy:** brillo interior superior más sombra ambiental, ver Elevation & Depth.
- **Border:** 1 px blanco al 10-15 %.
- **Internal Padding:** 16 px.
- **Entrada:** aparece con resorte (rigidez 450, amortiguación 25, masa 0.8), subiendo 20 px y saliendo con escala 0.95.

### Navigation (Dock)
- **Style:** barra inferior de íconos de 22 px (trazo 2, activo 2.5) con una etiqueta de 9 px en mayúsculas y un indicador mono de 8 px; el elemento activo escala a 1.1, toma el color de su módulo y lleva un resplandor desenfocado detrás.
- **Estados:** inactivo en blanco al 30 %, hover al 60-80 %, activo en blanco al 100 % con el ícono en el color del módulo; la presión escala a 0.75.
- **Móvil:** misma barra con área segura inferior; el toque tiene prioridad de rendimiento (las transiciones largas se acortan).

### Progress Bar (LiquidProgressBar)
- **Style:** barra líquida con color de espectro seleccionable (índigo, cian, esmeralda, rojo rosado, ámbar, azul, rosa, violeta o gris) y tamaños sm, md y lg; es el vehículo del progreso de rango y rachas.

## Do's and Don'ts

### Do:
- **Do** sostener cada superficie en vidrio translúcido con borde blanco de 1 px al 10-15 % y brillo interior superior.
- **Do** dar a cada módulo un matiz del espectro y reservar el glow para estado, progreso o logro.
- **Do** hacer jerarquía de texto con la opacidad del blanco (100 / 60 / 30 %) y pesos bold o black.
- **Do** usar pastillas (`rounded-full`) y esquinas de 12-16 px, y dar respuesta táctil inmediata (`scale(0.95)`, 50 ms).
- **Do** animar solo `transform` y `opacity`, con resorte para entradas (cubic-bezier(0.175, 0.885, 0.32, 1.275) o rigidez 450 / amortiguación 25).
- **Do** usar variables del tema (`--color-bg-depth`, `--color-primary-glow`, `--color-secondary-glow`, `--color-glass-tint`, `--color-text-primary`) para que todos los temas sigan funcionando, y revisar `modern_light`, que invierte el texto blanco.
- **Do** escribir todo texto con i18n (español primero, con claves de traducción).

### Don't:
- **Don't** superar el tope de blur (13.3 px en escritorio, 6.6 px en móvil) ni reintroducir efectos costosos: el rendimiento 60 fps es una restricción del producto.
- **Don't** aplicar `transform` al `body`; rompe los elementos `position: fixed` de los modales (ya se retiró por esa razón).
- **Don't** reactivar la capa de ruido (`body::after`) ni apilar capas de composición extra: provocó pantallas negras en móvil.
- **Don't** usar sombras negras pesadas ni bordes gruesos para dar profundidad.
- **Don't** mezclar varios acentos de color saturado en una misma tarjeta ni añadir glow a superficies que no comunican estado.
- **Don't** fijar colores sin pasar por las variables de tema ni texto sin traducir.
