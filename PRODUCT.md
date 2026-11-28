# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Dos audiencias por igual, ambas confirmadas: personas jóvenes que buscan disciplina y constancia (motivadas por rangos, rachas y competir con amigos) y personas que organizan su vida con seriedad (tareas, notas, rutina, enfoque) y quieren un único sistema. Lo usan en el móvil, en el día a día, entre sesiones cortas: registrar un hábito, mirar la rutina, entrar a enfocarse, ver su progreso.

## Product Purpose
Lux es un sistema personal de productividad y hábitos en español (con i18n): notas en árbol, tareas inteligentes, rutina con calendario, temporizador de enfoque y hábitos, unidos por una capa de progresión. Existe para que la disciplina deje de ser un checklist plano y se mida y se sienta como avance real. El éxito es constancia sostenida: el usuario vuelve cada día y su rango, ELO y racha reflejan lo que hace.

## Positioning
La progresión tipo juego es el diferencial confirmado: la disciplina se mide con rangos, ELO, rachas, "super hábitos" temáticos y duelos con amigos. Una app de hábitos o tareas común no mide ni compara disciplina de esa forma.

## Operating Context
- Se distribuye como app Android (Capacitor, `com.luxresilient.app`, nombre "Lux") empaquetando una web React + Vite; el código vive en `web-app/`. Un envoltorio de una web no la hace nativa: la plataforma se registra como `web`.
- Backend: Supabase auto-alojado. Pagos: RevenueCat (plan Deluxe).
- Hay widgets nativos de Android (rutina, calendario, proyectos) con temas "glass" compartidos.
- Español por defecto, con traducciones: ningún texto debe quedar fijo en un solo idioma.

## Capabilities and Constraints
- Módulos existentes: hábitos y super hábitos, rutina y calendario, tareas y proyectos, notas, enfoque, progresión (rangos/ELO/informe), rachas y recuperación, social (amigos/duelos/rivales), tienda y temas, coach con nombre, onboarding y tutorial.
- Modelo gratis + Deluxe: algunas funciones son de pago; el diseño no debe romper ese embudo. (Observado en el repositorio; no reconfirmado en init.)
- Rendimiento 60 fps en móvil (confirmado): hay trabajo previo de optimización (blur limitado, animaciones pausadas en secciones ocultas). El diseño nuevo no debe reintroducir efectos costosos.

## Brand Commitments
Nombre "Lux"; el símbolo es un prisma que descompone la luz (según `index.html`). La app es oscura (`color-scheme: dark`). No se confirmaron en init otras restricciones de marca o voz.

## Evidence on Hand
Producto real en producción con módulos y datos propios, y capturas/APK de versiones previas. No hay testimonios, métricas de usuarios ni benchmarks confirmados: no inventarlos.

## Product Principles
1. La progresión es el corazón: rangos, ELO y rachas deben sentirse ganados y legibles de un vistazo.
2. Un solo sistema: hábitos, tareas, notas, rutina y enfoque se sienten de la misma app, no módulos sueltos.
3. Constancia por encima de espectáculo: en un uso diario, la interfaz debe ser rápida y clara antes que vistosa.
4. El rendimiento móvil es un requisito de producto, no un extra.
5. Español primero, sin textos fijos en un idioma.
