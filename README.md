# ActiveBreak Web

Frontend de **ActiveBreak**, la aplicación para gestionar pausas activas en el trabajo. Angular 22 (standalone, zoneless) con Bootstrap 5.3 y PWA.

La API, el contrato y el diseño viven en el repositorio del backend, [AnderrDev/ActiveBreak](https://github.com/AnderrDev/ActiveBreak):

- `docs/frontend-api-guide.md`: endpoints, modelos, errores y reglas.
- `docs/frontend-architecture.md`: arquitectura y plan por fases.
- `docs/design/README.md`: cómo usar el Figma v2.0.

## Requisitos

- Node.js 24 y npm 11.
- La API en marcha en `http://localhost:3000` (en el repo del backend: `docker compose up --build`).

## Cómo correrlo

1. Levanta la API (repositorio del backend, rama `dev`):

   ```bash
   git clone https://github.com/AnderrDev/ActiveBreak.git
   cd ActiveBreak && git switch dev
   cp .env.example .env        # pon un JWT_SECRET de al menos 32 caracteres
   docker compose up --build   # API en http://localhost:3000
   ```

2. Levanta la web (este repositorio):

   ```bash
   git clone https://github.com/AnderrDev/activebreak-web.git
   cd activebreak-web && git switch dev
   npm ci
   npm start
   ```

Abre `http://localhost:4200`. `ng serve` reenvía `/api` a `http://localhost:3000` (`proxy.conf.json`), así que no hace falta configurar CORS.

## Scripts

| Comando                                   | Qué hace                                                          |
| ----------------------------------------- | ----------------------------------------------------------------- |
| `npm start`                               | Servidor de desarrollo con proxy a la API                         |
| `npm run build`                           | Build de producción en `dist/activebreak-web/browser`             |
| `npm test`                                | Pruebas unitarias (Vitest) en modo watch                          |
| `npm run test:ci`                         | Pruebas unitarias en una pasada                                   |
| `npm run lint`                            | ESLint, incluidas las reglas de capas                             |
| `npm run format` / `npm run format:check` | Prettier                                                          |
| `npm run icons`                           | Regenera los iconos de Bootstrap Icons a partir de `icons.json`   |
| `npm run e2e`                             | Pruebas E2E (Playwright) contra `ng serve` y la API real          |
| `npm run e2e:prod`                        | Las mismas pruebas contra el build de producción servido estático |

## Pruebas E2E

Las pruebas de `e2e/` (Playwright, Chromium) usan la API real: no hay mocks de datos salvo para provocar errores.

### Requisitos

- La API del backend en marcha en `http://localhost:3000` (`docker compose up --build` en el repo del backend).
- `e2e/.env.e2e`, copiado de `e2e/.env.e2e.example`, con las credenciales de **dos usuarios que ya existen** en esa API:
  - `E2E_USER_EMAIL` / `E2E_USER_PASSWORD`: un usuario normal.
  - `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`: un usuario con el rol `admin` (se registra y se promueve cambiando su `role_id` en la base de datos).
- Chromium para Playwright: `npx playwright install chromium` (solo la primera vez).

El archivo `.env.e2e` no se sube al repositorio. Las pruebas crean sus propios datos (usuarios, categorías, pausas, organizaciones…) con prefijo `qa-` / `Qa` y los retiran al terminar.

### Ejecutar

```bash
npm run e2e                     # arranca ng serve en el puerto 4300 y lanza todo (escritorio + móvil)
npm run e2e:prod                # hace npm run build y sirve dist/ estático (scripts/serve-dist.mjs), sin recarga en vivo
E2E_PORT=4310 npm run e2e       # otro puerto, para varias ejecuciones a la vez
npx playwright test e2e/goals.spec.ts   # un solo archivo
npx playwright test -g "Metas" --project=desktop   # por nombre y proyecto
```

- Proyectos: `desktop` (Chrome de escritorio) y `mobile` (Pixel 7, solo las pruebas marcadas `@mobile`).
- `e2e:prod` es la opción más estable (sin recargas del servidor de desarrollo) y la que verifica lo mismo que se despliega. El proxy de `/api` va a `http://localhost:3000` (cámbialo con `API_UPSTREAM`).
- Si ya hay un servidor en el puerto elegido, Playwright lo reutiliza.
- La salida (trazas de fallos) queda en `test-results/<puerto>/`.

### Límites de la API

- Registro: 20 por hora y por IP. Las pruebas guardan los usuarios que crean en archivos `qa-*.json` del directorio temporal del sistema y los reutilizan en las siguientes ejecuciones; una ejecución completa registra unos 10 usuarios la primera vez y 1 después.
- Login fallido: 10 cada 15 minutos. Las pruebas solo hacen logins válidos (no cuentan) y como mucho uno fallido a propósito.
- Si aparece un `429`, espera a que pase la ventana en lugar de repetir la ejecución.

## Estructura

```
src/
├── environments/   # apiUrl
├── styles/         # Tema de Bootstrap y estilos globales
└── app/
    ├── core/       # Transversal: sesión, HTTP, avisos, layout
    ├── shared/     # Modelos, componentes ab-*, formularios, pipes
    └── features/   # Una carpeta por funcionalidad (las features no se importan entre sí)
```

ESLint hace cumplir las dependencias entre capas:

- `core` puede usar `shared`.
- `shared` solo se usa a sí mismo.
- Cada feature puede usar `core`, `shared` y su propia carpeta.

## Iconos

Para no cargar las ~2000 clases de Bootstrap Icons, solo se generan las que usa la app:

1. Añade el nombre del icono a `icons.json`.
2. Ejecuta `npm run icons`.
3. Úsalo con `<i class="bi bi-house" aria-hidden="true"></i>`.

## App nativa

Capacitor 9 empaqueta la misma PWA para Android e iOS (`appId` `com.activebreak.app`). Los proyectos `android/` e `ios/` están versionados; sus carpetas de build y los ficheros locales (`local.properties`, `public/`, `Pods/`) no.

### Requisitos

- Node 24.
- Android: Android Studio con el SDK (`ANDROID_HOME`) y **JDK 21** (Capacitor 9 compila con Java 21; con JDK 17 falla con `invalid source release: 21`). Android Studio trae su propio JDK.
- iOS: macOS con Xcode (Swift Package Manager, no hace falta CocoaPods).

### Generar y ejecutar

```bash
npm install
npm run build:native   # build de la configuración `native` + `npx cap sync`
npm run cap:android    # abre Android Studio: ejecuta en un emulador
npm run cap:ios        # abre Xcode: ejecuta en un simulador
```

Por línea de comandos: `cd android && ./gradlew assembleDebug` (APK en `android/app/build/outputs/apk/debug`) y `xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -configuration Debug build CODE_SIGNING_ALLOWED=NO`. Hay que repetir `npm run build:native` cada vez que cambie el código web.

La configuración `native` sustituye `environment.ts` por `environment.native.ts`, no registra el service worker y no muestra «Instalar app».

### Experiencia nativa

- Iconos y splash: las fuentes están en `assets/` y se dibujan con `node scripts/generate-native-assets.mjs` (usa `sharp`, que trae `@capacitor/assets`). Para regenerar los recursos de las plataformas: `npx capacitor-assets generate --android --ios --iconBackgroundColor '#0d7068' --splashBackgroundColor '#f4f7f6'`.
- `core/platform` arranca todo desde `provideNativeApp()` (no hace nada en el navegador): barra de estado de la marca con texto claro, splash que se oculta al resolverse la primera navegación (máximo 4 s), botón atrás de Android (cierra modales y menú, sale de la app en `/inicio` y `/login`, y en el resto retrocede por el router para respetar la guarda de la pausa guiada) y refresco de la sesión al volver a primer plano (también lanza `visibilitychange`, que ya escuchan los avisos y el reloj de la pausa). En nativo la pausa guiada no usa la Fullscreen API (cierra la app en iOS): se queda con el diseño inmersivo y oculta la barra de estado mientras corre.
- Áreas seguras: `viewport-fit=cover` y las variables `--ab-safe-*` (`env(safe-area-inset-*)`) en el `body`, la barra superior, el menú lateral y la navegación inferior.

### Apuntar a otra API

El `apiUrl` nativo es absoluto y se fija en el build, sin tocar código:

| Plataforma                     | `apiUrl`                    |
| ------------------------------ | --------------------------- |
| Emulador Android (por defecto) | `http://10.0.2.2:3000/api`  |
| Simulador iOS                  | `http://localhost:3000/api` |
| Otra API                       | cualquier URL               |

```bash
NATIVE_API_URL=http://localhost:3000/api npm run build:native   # simulador iOS
NATIVE_API_URL=https://api.ejemplo.com/api npm run build:native # API real
```

### HTTP en desarrollo y CORS

- La WebView de Android sirve la app desde `https://localhost` (`server.androidScheme: 'https'`). Hacia la API de desarrollo por `http` se permite el tráfico en claro **solo** para `10.0.2.2` y `localhost` (`android/app/src/main/res/xml/network_security_config.xml`) y `android.allowMixedContent` está activo. Para una versión de tienda usa una API `https`, quita ese bloque y ejecuta `CAP_RELEASE=1 npx cap sync` (desactiva el contenido mixto).
- En iOS la app se sirve desde `capacitor://localhost`.
- El backend debe incluir ambos orígenes en `CORS_ORIGINS`, junto con el de la web: `https://localhost` (Android) y `capacitor://localhost` (iOS). Es un cambio de configuración del backend (no se hace desde este repo). Sin ellos, las peticiones fallan por CORS.

### Recordatorios en la app nativa

En Android e iOS `NativeReminderScheduler` (`@capacitor/local-notifications`) sustituye al aviso del navegador y los avisos llegan con la app cerrada:

- El sistema necesita fechas concretas: se programan las alertas de los próximos 7 días (frecuencia, franja y días de cada recordatorio, hora de Bogotá), con un máximo de 64 pendientes en total (límite de iOS) repartidas entre los recordatorios activos. Se reprograma al cambiar los recordatorios, al volver a primer plano y se cancelan al cerrar sesión.
- El permiso se pide al guardar el primer recordatorio activo; si se niega, la pantalla de recordatorios lo avisa. Al tocar un aviso se abre `/pausas`.
- Android: canal «Recordatorios de pausas»; permiso `POST_NOTIFICATIONS` (Android 13+). Se usan alarmas inexactas con `allowWhileIdle` (el aviso puede retrasarse unos minutos en modo Doze), por eso se quita `SCHEDULE_EXACT_ALARM` que declara el plugin: así no hace falta el permiso especial «Alarmas y recordatorios» ni su revisión en Google Play.
- Si pasan más de 7 días sin abrir la app, los avisos se agotan hasta la siguiente apertura.

## Docker

```bash
docker build -t activebreak-web .
docker run -p 8080:80 -e API_UPSTREAM=http://host.docker.internal:3000 activebreak-web
```

nginx sirve la SPA y reenvía `/api` a `API_UPSTREAM`. Por defecto es `http://backend:3000`, el servicio del `docker-compose.yml` del backend. Navegador y API comparten origen, así que no hay CORS. Además, nginx acepta cuerpos de hasta 51 MB para la subida de videos.

Con nginx delante, `TRUST_PROXY` del backend debe contar ese proxy.

## CI

`.github/workflows/ci.yml` se ejecuta en cada PR hacia `main` o `dev` y en cada push a `main`:

- Pasos: formato, lint, pruebas, build y build de la imagen Docker.
- En `main` también publica `DOCKER_USERNAME/activebreak-web:latest` en Docker Hub.
- Secrets: `DOCKER_USERNAME` y `DOCKER_TOKEN`, los mismos que el backend.

**Ramas:** `main` es la versión estable y `dev` la de desarrollo. Los cambios entran a `dev` por pull request.

## Estado

Las historias FE-01 a FE-36 están hechas: app web, PWA, app nativa con Capacitor (Android e iOS), versión móvil v2.0 y formularios de administración en un modal centrado (hoja inferior en móvil). Detalle en [`docs/backlog.md`](docs/backlog.md). El bundle inicial pesa unos 554 kB sin comprimir (aviso a 560 kB).
