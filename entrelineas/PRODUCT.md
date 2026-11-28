# Product

<!-- impeccable:product-schema 1 -->

> Contexto inferido del brief del usuario (pidió explícitamente cero preguntas). Todo lo marcado [inferido] puede cambiarse.

## Platform

web

## Stack
delegated: Vite + React + TypeScript (PWA-ready) envuelto con Capacitor para Android/iOS; backend propio en Node (sin dependencias pesadas) + SQLite + SSE en el VPS del usuario, aislado de los demás proyectos del servidor.

## Users
Una pareja (el usuario y su novia) que quiere leer libros juntos aunque estén en lugares distintos, cada uno en su celular o en la web. Lo usan de noche, en la cama o en el sofá, con poca luz, en sesiones de 15-60 min. [inferido: extensible a más gente por sala]

## Product Purpose
Leer el mismo libro, a la misma página, al mismo tiempo. Cada quien sube sus PDF; al crear una sala las bibliotecas se juntan; el anfitrión elige libro y página de inicio y la lectura avanza solo cuando ambos pulsan "Pasar página". Además: prestar, duplicar y regalar libros, racha de lectura diaria, estadísticas solo/en pareja, trofeos y recordatorios nativos.

## Positioning
No es un lector de PDF ni un club de lectura masivo: es un ritual de dos. El ritmo de lectura lo marcan los dos a la vez (pasar página es un acuerdo), la biblioteca es de ambos y el progreso se celebra en conjunto.

## Operating Context
- Subida de libros únicamente por PDF (el lector renderiza el PDF original).
- Sala = biblioteca fusionada de sus miembros + libro activo + página compartida.
- Sincronización en tiempo real; presencia de cada lector; solo cuentan para "ambos pulsan" los lectores presentes.
- Android/iOS vía Capacitor: widgets de pantalla de inicio (sala/racha), notificaciones locales nativas y avisos tipo burbuja sobre otras apps (Android, permiso de superposición).

## Capabilities and Constraints
- Registro/login con correo y contraseña, datos persistentes en servidor propio.
- Compartir libros: prestar (con vencimiento), duplicar (copia al otro), regalar (transfiere propiedad).
- Racha de días seguidos, gráficas (libros, páginas, tiempo solo vs. en sala), trofeos.
- Tutorial de primer uso y ayuda siempre disponible.
- Interfaz en español.
- Los PDFs son contenido del usuario; no se inventan libros ni catálogos.

## Brand Commitments
- Nombre de trabajo: **Entrelíneas** [inferido, fácil de cambiar].
- Estética pinned por el usuario: muy cute, estilo iPhone, suave, animaciones de lujo, que se sienta como leer un libro de verdad.

## Evidence on Hand
Ningún libro, usuario ni métrica real todavía. Los datos de demostración deben etiquetarse como ejemplo.

## Product Principles
1. Leer juntos es el producto; todo lo demás sirve para llegar a ese momento más rápido.
2. El gesto de pasar página es compartido y se siente físico.
3. Celebrar sin presionar: la racha y los trofeos invitan, no castigan.
4. Un primer uso guiado, después la interfaz se explica sola.
5. Nativo discreto: avisos que se ven sin tapar lo que la otra persona está haciendo.

## Accessibility & Inclusion
Contraste AA, objetivos táctiles ≥44px, `prefers-reduced-motion` respetado (el pase de página degrada a fundido), tamaño de lectura ajustable.
