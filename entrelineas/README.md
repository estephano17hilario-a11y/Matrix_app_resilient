# Entrelíneas

Leer juntos, página a página. Web + Android/iOS (Capacitor) con backend propio.

## En local

```powershell
npm install
npm run build
npm run server      # http://localhost:8787 (sirve dist/ y la API; datos en ./data)
```

Desarrollo con recarga: `npm run dev` (Vite en :5173, proxy de `/api` a :8787, así que deja `npm run server` corriendo).

## App Android

La app nativa apunta al servidor de `.env.native` (`VITE_API`).

```powershell
npm run apk         # compila web en modo native, sincroniza y genera android/app/build/outputs/apk/debug/app-debug.apk
```

Necesita JDK 21 (`JAVA_HOME`, el de Android Studio sirve) y `android/local.properties` con `sdk.dir=...`.
Incluye: 3 widgets (Racha, Sala, Lectura), aviso flotante sobre otras apps (permiso «Mostrar sobre otras apps», se pide en Perfil), vigilante de salas con la app cerrada y recordatorios locales.

iOS: `npx cap add ios` en un Mac (Xcode). Los widgets de iOS (WidgetKit) no están escritos todavía; el JS ya les manda los datos con `setWidgetData`.

## Servidor (VPS)

- Código: `/opt/entrelineas` (`server/index.js` + `dist/`), sin dependencias (Node 22, `node:sqlite`).
- Datos: `/var/lib/entrelineas` (SQLite + PDFs + portadas). **Haz copia de esa carpeta.**
- Servicio: `systemctl status entrelineas` (usuario propio, `127.0.0.1:3410`).
- nginx: `/etc/nginx/sites-enabled/entrelineas` + certificado Let's Encrypt de `entrelineas.89.117.73.97.sslip.io`.

Actualizar: `npm run build`, empaquetar `server` y `dist`, extraer en `/opt/entrelineas` y `systemctl restart entrelineas`.

Variables del servidor: `PORT`, `HOST`, `DATA_DIR`, `DIST_DIR`, `JWT_SECRET` (si no, se genera `.secret` en `DATA_DIR`).
