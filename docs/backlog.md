# Backlog del frontend — ActiveBreak Web

Historias de usuario (HU) del frontend, agrupadas por las fases de `docs/frontend-architecture.md` (repo del backend).

Cada HU indica sus pantallas y su referencia en la guía de la API (`docs/frontend-api-guide.md` del backend). En la guía, §15.4 describe cada pantalla y §13 las validaciones.

## Definición de terminado (todas las HU)

1. La pantalla coincide con el diseño v2.0 en web y en móvil (< 576 px). Los PNG están en `docs/design/web` y `docs/design/movil` del repo del backend.
2. Usa los endpoints y reglas de la guía. Los `message` y `errors` de la API se muestran sin cambios.
3. Tiene estados de carga, vacío y error, y los textos están en español.
4. Tiene pruebas unitarias de stores, validadores, helpers y pipes nuevos.
5. Tiene al menos una prueba E2E (Playwright, `e2e/`) por criterio de aceptación verificable desde la UI.
6. `npm run format:check`, `npm run lint`, `npm run test:ci` y `npm run build` pasan sin avisos.
7. Respeta las reglas de `CLAUDE.md`:
   - Capas: las features no se importan entre sí.
   - Componentes `OnPush`.
   - Sin `any`, `::ng-deep`, `!important` ni `style=""`.
   - Código en inglés y textos en español.

Estados del flujo de cada HU: **Pendiente → En desarrollo → Revisión técnica → QA → Hecha**.

---

## Fase 1 — Núcleo y acceso

### FE-01 · Base técnica del núcleo

**Estado:** Hecha

**Como** equipo de desarrollo **quiero** una base común de HTTP, errores, estado y tiempo **para** que todas las features la reutilicen.

- **CA1:** `shared/models` tiene todos los tipos de la guía §9: modelos, cuerpos de petición, `AuthPayload` y enums. También las etiquetas en español de §13.3 y las constantes `VALIDATION` de §13.1.
- **CA2:** `Store<T>` base con `select()` y `patch()`, y su prueba.
- **CA3:** interceptores `apiUrl`, `auth` y `error`, registrados en ese orden con `provideHttpClient(withInterceptors(...))`, con `withXhr()` (desde Angular 22 el backend por defecto es fetch, sin progreso de subida).
  - `auth` no envía el token a `POST /login` ni a `POST /users`.
  - `error` convierte cualquier fallo en `ApiError { status, message, errors }`. Si el cuerpo no tiene el formato de la API, usa un mensaje genérico en español.
- **CA4:** puertos con su implementación, enlazados en `app.config.ts`:
  - `TokenStorage` → `SessionTokenStorage` (sessionStorage).
  - `Clock` → `SystemClock`.
  - `ConfirmDialog` → `NgbConfirmDialog`, que usa `NgbModal` y el diseño de `BS/Modal`.
  - `ReminderScheduler` → `BrowserReminderScheduler`. En esta HU solo es el esqueleto con métodos vacíos; FE-13 lo completa.
  - `ErrorHandler` → `GlobalErrorHandler`.
- **CA5:** helpers de hora de Bogotá en `core/time`, con pruebas que usan un reloj fijo:
  - `todayInBogota`, `toBogotaDateString`, `toBogotaDateTime`, `startOfWeek` y `currentWeek`.
  - `nextReminderAt(reminder, days, now)`.
- **CA6:** `ToastService` (signal) con `success`, `error` e `info`. También `InstallPromptService`, que guarda `beforeinstallprompt` como signal.

### FE-02 · Componentes, pipes y formularios compartidos

**Estado:** Hecha

**Como** equipo **quiero** los componentes `ab-*` del diseño **para** construir las pantallas sin repetir código.

- **CA1:** en `shared/ui`, todos los componentes de la tabla §8.1 de la arquitectura, presentacionales y con pruebas de entradas y salidas:
  - `ab-page-header`, `ab-stat-card`, `ab-empty-state`, `ab-loading`, `ab-badge`, `ab-progress`, `ab-segmented`.
  - `ab-search-input` (con _debounce_), `ab-form-field`, `ab-day-picker` (`ControlValueAccessor` de `Weekday[]`), `ab-video-player`.
  - `ab-file-drop`, `ab-api-alert` y `ab-break-card`.
- **CA2:** pipes `intensityLabel`, `intensityVariant`, `goalStatusLabel`, `goalStatusVariant`, `weekdayLabel` (largo y corto), `healthLevelLabel`, `roleLabel` y `minutes`, con pruebas.
- **CA3:** validadores en `shared/forms`, con pruebas, que replican las reglas de la API:
  - `nameValidator`, `passwordValidator`, `matchValidator` y `taxIdValidator` (dígito de verificación, §13.2).
  - `timeRangeValidator`, `goalDatesValidator` y `videoFileValidator`.
- **CA4:** `applyServerErrors(form, apiError, matchers)` coloca cada mensaje de la API en su control y deja el resto para `ab-api-alert`.
- **CA5:** `ab-form-field` asocia el error del control con `aria-describedby` y muestra textos en español.

### FE-03 · Datos compartidos del catálogo

**Estado:** Hecha

**Como** usuario **quiero** que el catálogo se cargue una vez **para** que las pantallas sean rápidas.

- **CA1:** `shared/data-access` contiene `catalog.api.ts` y `break-video.api.ts`.
  - `catalog.api.ts`: `GET /active-breaks/active` con filtros, `/active-breaks`, `/active-breaks/:id`, `/break-categories` y `/break-categories/active`.
  - `break-video.api.ts`: `GET /active-breaks/:id/video`.
- **CA2:** `CatalogStore` en la raíz guarda en caché las pausas activas y las categorías activas.
  - Expone `categoryName(id)`, `breakById(id)` y `invalidate()`.
  - Una segunda petición no vuelve a llamar a la API hasta que se llama a `invalidate()`.
- **CA3:** `UsersApi` en `core`: `GET`, `PUT` y `DELETE /users/:id`.

### FE-04 · Sesión y guards

**Estado:** Hecha

**Como** usuario **quiero** que la app recuerde mi sesión mientras el token sea válido **para** no volver a entrar en cada recarga.

- **CA1:** `SessionStore` cumple la arquitectura §7.1:
  - Signals `payload`, `isAuthenticated`, `isAdmin`, `userId` y `user`.
  - Métodos `login()`, `logout()` y `expire()`.
  - Tras iniciar sesión carga `GET /users/:id`.
- **CA2:** al llegar `exp`, se cierra la sesión y se abre el modal «Tu sesión terminó». Lo mismo pasa con un 401 en una ruta protegida; el modal guarda la ruta de retorno.
- **CA3:** guards:
  - `authGuard`: sin sesión, redirige a `/login?returnUrl=…`.
  - `guestGuard`: con sesión, redirige a `/inicio`.
  - `adminGuard`: sin rol admin, muestra la página «No tienes permiso».
- **CA4:** un 403 no cierra la sesión.

### FE-05 · Login

**Estado:** Hecha

**Como** usuario registrado **quiero** iniciar sesión **para** usar la app. Pantalla 15.4.1, Figma 47-1323; móvil 52-543.

- **CA1:** campos «Correo electrónico» y «Contraseña» y botón «Entrar», según el diseño.
- **CA2:** si el login es correcto, va a `returnUrl` o a `/inicio`.
- **CA3:** un 401 muestra `alert-danger` con el `message` de la API.
- **CA4:** un 429 muestra `alert-warning` y deja el botón deshabilitado.
- **CA5:** en móvil aparece la tarjeta «Instala ActiveBreak» cuando `InstallPromptService` tiene el evento.
- **CA6:** muestra el texto «Tu sesión dura 1 hora…» y el enlace «Regístrate».

### FE-06 · Registro

**Estado:** Hecha

**Como** persona nueva **quiero** crear mi cuenta **para** empezar a hacer pausas. Pantalla 15.4.2, Figma 47-1367.

- **CA1:** campos nombre, correo, contraseña, confirmar contraseña y nivel de actividad (Bajo, Medio, Alto; obligatorio), con las validaciones de §13.1.
- **CA2:** envía solo `name`, `email`, `password` y `healthLevel`. Tras el 201 inicia sesión automáticamente.
- **CA3:** un 409 «El correo electrónico ya está registrado» marca el correo como `.is-invalid`.
- **CA4:** un 429 muestra `alert-warning` y deja el botón deshabilitado.

### FE-07 · Shell y navegación

**Estado:** Hecha

**Como** usuario **quiero** un menú claro **para** moverme entre secciones.

- **CA1:** navbar con Inicio, Pausas, Recordatorios, Metas e Historial, y menú de usuario con Mi perfil y Cerrar sesión.
  - El menú «Administración» solo aparece para administradores.
  - Por debajo de 992 px la navegación pasa a un offcanvas.
- **CA2:** barra inferior en móvil (< 576 px) con Inicio, Pausas, Avisos, Metas e Historial; el enlace activo está marcado.
- **CA3:** contenedor de toasts con `aria-live` y banner oscuro «Sin conexión» (status 0 o `navigator.onLine === false`).
- **CA4:** rutas completas de §14, cada una con su `title`.
  - Cada feature tiene su `<feature>.routes.ts` con una página provisional «Próximamente» que las fases 2–5 reemplazan.
  - Se elimina `/tema`.

### FE-08 · Páginas de error

**Estado:** Hecha

**Como** usuario **quiero** mensajes claros cuando algo falla **para** saber qué hacer. Pantalla 15.4.16.

- **CA1:** página «No tienes permiso» (403 y `adminGuard`) con botón para volver al inicio.
- **CA2:** página «No encontramos lo que buscas» (404 y rutas inexistentes) con botón «Volver».
- **CA3:** un 500 muestra un toast genérico y permite reintentar.

## Fase 2 — Pausas

### FE-09 · Catálogo de pausas

**Estado:** Hecha

**Como** usuario **quiero** ver y filtrar las pausas **para** elegir una que encaje conmigo. Pantalla 15.4.4, Figma 48-1401; móvil 52-650.

- **CA1:** los filtros de categoría, intensidad (`ab-segmented`) y duración máxima se envían a la API. El buscador por nombre filtra en el cliente.
- **CA2:** cada tarjeta muestra fondo oscuro con ▶ si `hasVideo` y fondo gris con «Sin video» si no.
- **CA3:** mientras carga se ven 6 placeholders. Sin resultados aparece un estado vacío con «Quitar filtros».
- **CA4:** al pulsar una tarjeta se abre `/pausas/:id`.

### FE-10 · Detalle de pausa

**Estado:** Hecha

**Como** usuario **quiero** ver los datos de una pausa antes de empezarla **para** decidir si la hago. Pantalla 15.4.5, Figma 48-1608; móvil 52-775.

- **CA1:** muestra los datos de la pausa y su descripción como guía. No hay reproductor de video ni se pide la URL firmada: el video se reproduce al iniciar la pausa (FE-11).
- **CA2:** la tarjeta «¿Listo?» avisa qué pasará al empezar:
  - Con `hasVideo`: «Al iniciar, el video guía se reproduce junto al cronómetro de N min.».
  - Sin video: «Esta pausa no tiene video: sigue las instrucciones en texto mientras corre el cronómetro de N min.».
- **CA3:** botón «Empezar pausa» (el mismo texto de la tarjeta del inicio) que lleva a `/pausas/:id/en-curso`. Un id inexistente muestra la página 404.

### FE-11 · Pausa en curso y registro

**Estado:** Hecha

> **Nota:** FE-29 (Pausa guiada sin interrupciones) reemplaza el flujo de sesión de esta HU: ya no hay «Pausar», «Reanudar» ni «Terminar y registrar», ni el modal «Registrar pausa»; la pausa se registra sola al llegar a 0. Lo que sigue valiendo de FE-11: cronómetro por marcas de tiempo, video guía y sus estados (CA2 y CA3, sin controles ni pausa en FE-29).

**Como** usuario **quiero** hacer la pausa con el video guía, cronometrarla y registrarla **para** que cuente en mis metas. Pantalla 15.4.6, Figma 48-1694; móvil 52-836.

- **CA1:** cronómetro en el navegador (`BreakSessionStore`) con iniciar, pausar y terminar. Arranca solo al cargar.
- **CA2:** si `hasVideo`, la página pide la URL firmada y muestra el video (16:9, `controls`, `playsinline`, `loop`) junto al cronómetro: en escritorio dos columnas (video a la izquierda, más ancho) y en móvil el video arriba.
  - El video se reproduce cuando corre el cronómetro. Si el navegador rechaza `play()` con sonido, se reintenta sin sonido y aparece «Activar sonido».
  - «Pausar» pausa el video y «Reanudar» reproduce ambos. Abrir el modal «Registrar pausa» pausa el video y cancelarlo deja cronómetro y video en pausa.
- **CA3:** estados del video (en todos el cronómetro sigue funcionando):
  - URL vencida (`expiresAt` o error de reproducción): se vuelve a pedir una sola vez, sin bucle.
  - 404: `alert-warning`. 503: `alert-danger`. Otro error: «No se pudo cargar el video…».
  - Sin video o con error: se muestran las instrucciones en texto (la descripción de la pausa) en lugar del video.
- **CA4:** al terminar se abre el modal «Registrar pausa» con el switch «La completé».
  - Encendido: envía `actualDurationMinutes` con un máximo de `durationMinutes + 5`.
  - Apagado: envía `completed: false` y `actualDurationMinutes: 0`.
- **CA5:** `POST /activity-history` usa el `userId` del token y no envía `performedAt`. Tras el éxito muestra un toast y va a Historial.
- **CA6:** los errores de la API se muestran en el modal.

## Fase 3 — Recordatorios y PWA

### FE-12 · Recordatorios

**Estado:** Hecha

**Como** usuario **quiero** configurar recordatorios **para** acordarme de hacer pausas. Pantalla 15.4.7, Figma 49-1567; móvil 52-872.

- **CA1:** lista los recordatorios del usuario con sus días y el contador «N de 3 activos».
- **CA2:** formulario con frecuencia (15–240 min), «Desde» y «Hasta» (`HH:mm`, el fin posterior al inicio), días (`ab-day-picker`) y switch «Activo».
- **CA3:** guardar hace dos pasos: primero el recordatorio y luego `POST /reminder-days`. Al editar, se sincronizan los días quitando y añadiendo los que cambien.
- **CA4:** el 409 del cuarto recordatorio activo muestra el aviso amarillo.
- **CA5:** desactivar pide confirmación (`ConfirmDialog`).

### FE-13 · Avisos locales y PWA

**Estado:** Hecha

**Como** usuario **quiero** recibir avisos de mis recordatorios e instalar la app **para** no tener que abrirla.

- **CA1:** `BrowserReminderScheduler` cumple la arquitectura §16.2:
  - Pide permiso al guardar el primer recordatorio.
  - Programa con `setTimeout` según `nextReminderAt`.
  - Reprograma en `visibilitychange` y al cambiar los recordatorios, y cancela al cerrar sesión.
  - Al tocar el aviso se abre `/pausas`.
- **CA2:** la pantalla de recordatorios explica la limitación: los avisos solo salen con la app abierta o en segundo plano reciente.
- **CA3:** `ngsw-config.json` y el manifiesto cumplen la arquitectura §16.
  - El build de producción genera `ngsw.json`.
  - Los iconos de la PWA usan la marca (verde `#0d7068` con el pulso de ActiveBreak).

## Fase 4 — Progreso y perfil

### FE-15 · Metas semanales

**Estado:** Hecha

**Como** usuario **quiero** fijar metas semanales **para** mantener el hábito. Pantalla 15.4.8, Figma 49-1711; móvil 52-978.

- **CA1:** pestañas Todas, En curso, Cumplidas y Vencidas, que filtran en el cliente. Cada meta muestra su progreso con `ab-progress`.
- **CA2:** formulario con `targetBreaks` (1–50), inicio y fin (máximo 7 días, sin terminar en el pasado). Propone la semana actual.
- **CA3:** solo las metas en curso muestran «Editar». El 409 por solape se muestra en el formulario.
- **CA4:** eliminar pide confirmación y recarga la lista.

### FE-16 · Historial

**Estado:** Hecha

**Como** usuario **quiero** ver las pausas que hice **para** conocer mi avance. Pantalla 15.4.9, Figma 49-1838; móvil 52-1055.

- **CA1:** rangos «7 días», «30 días» y «Todo», y las cuatro estadísticas, calculados en el cliente.
- **CA2:** los nombres de las pausas se cruzan con `GET /active-breaks`, que incluye las inactivas. Las fechas se muestran en hora de Bogotá.
- **CA3:** eliminar es un borrado físico y pide confirmación.

### FE-17 · Inicio

**Estado:** Hecha

**Como** usuario **quiero** un resumen de mi día **para** saber qué me falta. Pantalla 15.4.3, Figma 47-1419; móvil 52-580.

- **CA1:** tarjetas con la meta de la semana (en curso), el próximo recordatorio (`nextReminderAt`), las pausas y minutos de hoy (hora de Bogotá) y el nivel de actividad.
- **CA2:** pausa sugerida según `healthLevel`: low → intensidad baja, medium → media, high → alta. Si no hay ninguna de esa intensidad, se elige cualquiera.
- **CA3:** «Actividad reciente» muestra los 3 últimos registros con su nombre.
- **CA4:** cada tarjeta tiene su estado vacío, con un enlace a la sección correspondiente.

### FE-18 · Mi perfil

**Estado:** Hecha

**Como** usuario **quiero** gestionar mis datos **para** mantenerlos al día. Pantalla 15.4.10, Figma 49-1976.

- **CA1:** edita nombre, correo, contraseña (con confirmación) y nivel de actividad física, y envía solo los campos que cambian.
- **CA2:** un 409 por correo ocupado se marca en el campo. Tras cambiar el correo se avisa de que el token conserva el anterior hasta el siguiente login.
- **CA3:** la organización solo aparece como «asignada» o «sin organización».
- **CA4:** «Desactivar cuenta» pide confirmación, llama a `DELETE /users/:id` y cierra la sesión.

## Fase 5 — Administración

### FE-19 · Admin · Usuarios

**Estado:** Hecha

**Como** administrador **quiero** gestionar los usuarios **para** asignar roles y organizaciones. Pantalla 15.4.11, Figma 50-1781.

- **CA1:** tabla de usuarios con buscador en el cliente y filtro «solo activos». En móvil la tabla pasa a `list-group`.
- **CA2:** al editar, solo cambian `roleId`, `organizationId` (organizaciones activas) y `active`. Nombre y correo aparecen deshabilitados.
- **CA3:** los 409 («no puede desactivarse a sí mismo», «al menos un administrador activo») se muestran tal cual.

### FE-20 · Admin · Roles

**Estado:** Hecha

**Como** administrador **quiero** gestionar los roles. Pantalla 15.4.12, Figma 50-1939.

- **CA1:** crear, editar y desactivar roles. El nombre va en minúsculas con guion bajo.
- **CA2:** `user` y `admin` llevan el badge «Sistema», con el nombre y el switch deshabilitados y sin «Desactivar».
- **CA3:** un aviso informa de que los roles personalizados se comportan como `user`.

### FE-21 · Admin · Organizaciones

**Estado:** Hecha

**Como** administrador **quiero** gestionar las organizaciones. Pantalla 15.4.13, Figma 50-2064.

- **CA1:** crear, editar y desactivar organizaciones. El NIT se valida en el cliente con el dígito de verificación.
- **CA2:** la columna «Usuarios» se cuenta en el cliente.
- **CA3:** los 409 (NIT repetido, organización con usuarios activos) se muestran tal cual.

### FE-22 · Admin · Categorías

**Estado:** Hecha

**Como** administrador **quiero** gestionar las categorías del catálogo. Pantalla 15.4.14, Figma 50-2200.

- **CA1:** crear, editar y desactivar categorías. La columna «Pausas activas» se cuenta en el cliente.
- **CA2:** los 409 (nombre repetido, categoría con pausas activas) se muestran tal cual.
- **CA3:** cada cambio llama a `CatalogStore.invalidate()`.

### FE-23 · Admin · Pausas y videos

**Estado:** Hecha

**Como** administrador **quiero** gestionar las pausas y sus videos. Pantalla 15.4.15, Figma 50-2334.

- **CA1:** la tabla incluye las inactivas y una columna «Video» (`hasVideo`).
  - El formulario valida nombre, duración (1–30), intensidad y categoría; el select de categoría solo lista las activas.
  - Cada cambio llama a `CatalogStore.invalidate()`.
- **CA2:** subida de video:
  - Valida tipo (MP4/WebM) y tamaño (≤ 50 MB) antes de enviar.
  - Hace `PUT` con el archivo como cuerpo binario y una barra de progreso (`reportProgress`).
  - Una pausa nueva se guarda primero, porque hace falta su id.
- **CA3:** «Retirar video» pide confirmación. Con un 503 la zona de carga queda deshabilitada y se muestra el aviso.

## Fase 6 — Cierre

### FE-24 · Cierre y calidad

**Estado:** Hecha

**Como** equipo **quiero** la app lista para entregar.

- **CA1:** las pruebas E2E de todas las HU pasan juntas (`npm run e2e`) contra la API en Docker.
- **CA2:** revisión de accesibilidad: etiquetas, foco, contraste y `aria-live`. Pasa la regla `templateAccessibility`.
- **CA3:** el bundle inicial queda por debajo del aviso de 550 kB de `angular.json` (hoy 522,9 kB sin comprimir, ≈ 110 kB transferidos). Todas las features tienen carga diferida.
- **CA4:** el README documenta la ejecución E2E, y `CLAUDE.md`/`AGENTS.md` reflejan el estado final.

> FE-14 no existe: se fusionó con FE-13.

## Fase 7 — PWA completa y app nativa (Capacitor)

La app sigue siendo la misma PWA. Capacitor la empaqueta para Android e iOS sin cambiar las features: lo propio de cada plataforma vive en `core/` detrás de puertos (`ReminderScheduler`, `PlatformService`).

Además de la definición de terminado general, cada HU nativa cumple esto:

- `npm run build:native` y `npx cap sync` terminan sin errores.
- El proyecto Android compila (`./gradlew assembleDebug` en `android/`).
- El proyecto iOS compila para el simulador (`xcodebuild ... -sdk iphonesimulator`).
- La versión web y las pruebas E2E no cambian de comportamiento.

### FE-25 · Base de Capacitor (Android e iOS)

**Estado:** Hecha

**Como** equipo **quiero** empaquetar la PWA con Capacitor **para** publicarla como app en Android e iOS.

- **CA1:** dependencias:
  - Capacitor en su última versión estable: `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` y `@capacitor/ios`.
  - `capacitor.config.ts` con `appId: 'com.activebreak.app'`, `appName: 'ActiveBreak'` y `webDir: 'dist/activebreak-web/browser'`.
  - Las carpetas `android/` e `ios/` creadas con `npx cap add`, sin archivos generados ni secretos versionables. Se añaden al `.gitignore` las rutas de build que recomienda Capacitor.
- **CA2:** configuración de build `native` en `angular.json`:
  - Sustituye `environment.ts` por `environment.native.ts`.
  - El `apiUrl` es absoluto y se puede cambiar sin tocar código: valor por defecto `http://10.0.2.2:3000/api` (emulador Android); en iOS se documenta `http://localhost:3000/api`.
  - Scripts nuevos: `build:native` (build `native` + `cap sync`), `cap:android` y `cap:ios` (abren el IDE).
- **CA3:** `PlatformService` en `core/platform` expone `isNative()` y `platform()` (`web` | `android` | `ios`) usando `Capacitor`. Ninguna feature importa `@capacitor/*` directamente; una política de `boundaries/dependencies` lo impide.
- **CA4:** el service worker solo se registra en web (`enabled: !isDevMode() && !Capacitor.isNativePlatform()`). El aviso de «Instalar app» (`InstallPromptService`) no aparece en nativo.
- **CA5:** HTTP en desarrollo:
  - Android permite tráfico en claro solo hacia la API de desarrollo (`server.androidScheme: 'https'` y `cleartext` documentado).
  - El README explica que el backend debe incluir en `CORS_ORIGINS` los orígenes `https://localhost` (Android) y `capacitor://localhost` (iOS).
- **CA6:** README, sección «App nativa»: requisitos (Android Studio/JDK 17, Xcode), cómo generar, ejecutar en emulador/simulador y apuntar a otra API.

### FE-26 · Experiencia nativa

**Estado:** Hecha

**Como** usuario de la app móvil **quiero** que se sienta nativa **para** usarla con comodidad.

- **CA1:** iconos y splash generados con `@capacitor/assets` desde la marca (verde `#0d7068` con el pulso; fondo `#f4f7f6`).
- **CA2:** `@capacitor/status-bar`: barra de estado del color de la marca con texto claro. El contenido respeta las áreas seguras (`env(safe-area-inset-*)`) en la barra superior y en la navegación inferior del móvil.
- **CA3:** `@capacitor/app`, botón atrás de Android:
  - Navega hacia atrás en el historial.
  - En `/inicio` o `/login`, sale de la app.
  - Con un modal o diálogo abierto, lo cierra primero.
- **CA4:** `@capacitor/splash-screen` se oculta cuando la app termina de arrancar (sesión resuelta), sin parpadeo blanco.
- **CA5:** al volver la app a primer plano (`appStateChange`) se refrescan la sesión y los recordatorios, como ya ocurre con `visibilitychange` en web.

### FE-27 · Recordatorios con notificaciones nativas

**Estado:** Hecha (verificada en iOS: avisos programados y entregados con la app en segundo plano; Android sin probar)

**Como** usuario de la app móvil **quiero** recibir los avisos de mis recordatorios aunque la app esté cerrada.

- **CA1:** `NativeReminderScheduler` (implementa el puerto `ReminderScheduler`) usa `@capacitor/local-notifications`. En nativo se provee en lugar de `BrowserReminderScheduler`, elegido en `app.config.ts` según `PlatformService`.
- **CA2:** programa las notificaciones de los recordatorios activos para los próximos días (frecuencia, franja «Desde–Hasta» y días de la semana, hora de Bogotá), respetando el límite de notificaciones pendientes de iOS (64). Reprograma al cambiar los recordatorios y al volver a primer plano; cancela todas al cerrar sesión.
- **CA3:** pide el permiso al guardar el primer recordatorio. Si se niega, la pantalla de recordatorios lo indica con un aviso y cómo activarlo en los ajustes.
- **CA4:** al tocar una notificación se abre `/pausas`.
- **CA5:** en nativo, el texto de la limitación de CA2 de FE-13 se sustituye por uno que diga que los avisos llegan aunque la app esté cerrada.
- **CA6:** pruebas unitarias del cálculo de horarios (días, franja, zona horaria, límite de 64) con el plugin simulado.

### FE-28 · Revisión de la PWA

**Estado:** Hecha

**Como** usuario web **quiero** instalar la app y usarla con mala conexión.

- **CA1:** la app pasa los criterios de instalación de Chrome: manifiesto válido, iconos `any` y `maskable`, `id`, `start_url`, `scope` y capturas (`screenshots`, ancho y estrecho) para el diálogo de instalación enriquecido.
- **CA2:** actualizaciones: con `SwUpdate`, cuando hay una versión nueva se muestra un aviso «Hay una nueva versión» con un botón «Actualizar» que recarga. Un estado `unrecoverable` recarga la página.
- **CA3:** sin conexión:
  - El shell de la app carga.
  - Un aviso persistente «Sin conexión» aparece mientras `navigator.onLine` sea falso.
  - Las acciones que escriben muestran el error de red de siempre, sin toasts duplicados.
- **CA4:** `index.html` tiene `theme-color`, `apple-touch-icon` y las metas `apple-mobile-web-app-*` para instalarla en iOS (Safari).
- **CA5:** prueba E2E con el build de producción (`E2E_PROD=1`, service worker permitido solo en ese spec) que comprueba el registro de `ngsw-worker.js` y el aviso «Sin conexión» con `context.setOffline(true)`.

### FE-29 · Pausa guiada sin interrupciones

**Estado:** Hecha

**Como** usuario **quiero** que la pausa corra de principio a fin sin poder pausarla ni cortarla **para** hacerla completa. Al acabar el tiempo se registra sola. Sustituye el flujo de FE-11 (pausar, reanudar y «Terminar y registrar» con diálogo).

- **CA1:** controles de la pantalla `/pausas/:id/en-curso`:
  - No hay botones «Pausar», «Reanudar» ni «Terminar y registrar».
  - El cronómetro corre desde que empieza hasta el final de `durationMinutes`.
  - El tiempo se calcula con marcas de tiempo, así que sigue bien aunque la pestaña quede en segundo plano.
- **CA2:** al llegar a 0 se registra automáticamente la pausa (`POST /activity-history`, completada, duración real = `durationMinutes`). Luego se muestra una pantalla de éxito («¡Pausa completada!») con el resumen y los botones «Volver al inicio» y «Ver historial».
  - Si el registro falla, se muestra el error de la API con «Reintentar», sin perder la pausa hecha.
  - Se envía un único registro aunque haya reintentos o recargas del componente.
- **CA3:** pantalla completa.
  - Al empezar, la sesión pide pantalla completa (Fullscreen API, desde el gesto «Empezar pausa») y oculta la barra superior y la navegación inferior.
  - Si el navegador no la permite (iPhone) o el usuario sale con Esc, la sesión sigue ocupando toda la ventana sin navegación. En el segundo caso aparece un botón discreto «Volver a pantalla completa».
  - Al terminar se sale de la pantalla completa.
  - En la app nativa no se usa la Fullscreen API (WKWebView de iOS se cierra al entrar en pantalla completa y el WebView de Android no la soporta): `Fullscreen` queda sin efecto y su lugar lo ocupa el diseño inmersivo (la ruta oculta barra superior y navegación) más la barra de estado oculta mientras corre la pausa. «Volver a pantalla completa» no se muestra.
- **CA4:** salida bloqueada mientras corre:
  - Un `canDeactivate` intercepta cualquier navegación dentro de la app (enlaces, atrás del navegador y, en nativo, el botón atrás de Android, FE-26). Pide confirmación con `ConfirmDialog`: «Si sales ahora, la pausa no se registra», con «Seguir con la pausa» (por defecto) y «Salir sin registrar».
  - `beforeunload` avisa al cerrar o recargar la pestaña.
  - Tras completarse la pausa, nada de esto está activo.
- **CA5:** el video (FE-11) se reproduce en bucle durante toda la pausa, sin controles de pausa ni de búsqueda: solo «Activar sonido» si el navegador lo silenció. Se detiene al terminar.
- **CA6:** el diálogo `register-break-dialog` deja de usarse en la sesión. Si «Registrar una pausa» del historial lo usa, se mantiene ahí; si queda sin uso, se elimina.
- **CA7:** pruebas unitarias del store (fin automático, registro único, reintento, guard) y E2E con el reloj de Playwright (`page.clock`):
  - Completar una pausa de 1 min y ver el registro en el historial.
  - Intentar salir y cancelar.
  - Salir sin registrar.

## Fase 8 — Móvil v2.0

Especificación y hallazgos de la auditoría (M-xx): `docs/mobile-v2.md`. Además de la DoD general, cada HU se verifica a 360, 390 y 430 px (y en el simulador de iOS si toca nativo) con estos criterios:

- Sin desplazamiento horizontal.
- Objetivos táctiles de 44 px o más.
- Textos sin jerga.

### FE-30 · Diseño móvil v2.0 en Figma

**Estado:** Hecha (revisada)

**Como** equipo **quiero** el diseño móvil v2.0 completo **para** implementar la app móvil sin dudas.

- **CA1:** nueva sección en la página «Móvil (PWA)» con todas las pantallas de `docs/mobile-v2.md` (S1–S15) a 390 × 844, reutilizando los componentes y variables de «Fundamentos». La sección anterior se renombra como sustituida y se eliminan las insignias sueltas.
- **CA2:** componentes móviles nuevos en Fundamentos: barra superior (raíz e hija), menú «⋯», hoja inferior, chips de filtro, barra de acción fija, tarjeta de lista y anillo de progreso.
- **CA3:** estados por pantalla: vacío, carga, error y, en Recordatorios, el límite alcanzado y el permiso denegado.
- **CA4:** flujos anotados: hacer una pausa (catálogo → detalle → sesión → completada), crear recordatorio y crear meta.

### FE-31 · Base móvil y patrones compartidos

**Estado:** Hecha

**Como** usuario móvil **quiero** una app consistente y cómoda con una mano.

- **CA1:** G1. Barra superior con «atrás» en las pantallas hijas. El menú del avatar se abre alineado a la derecha y entero (M-01).
- **CA2:** componentes compartidos en `shared/ui`:
  - `row-menu`: menú «⋯» (G4).
  - `bottom-sheet`: hoja con pie fijo, altura según el contenido y un máximo de 90 dvh (G5).
  - `filter-chips`: chips desplazables en una línea (G6, para sustituir o ampliar `segmented`).
  - `sticky-action-bar` (G7).
- **CA3:** escala tipográfica móvil (h1 28 px, h2 20 px) y estilo único de overline para las etiquetas de tarjeta (G8, M-05).
- **CA4:** formularios con `autocomplete`, `inputmode`, `enterkeyhint` y botón para mostrar u ocultar la contraseña. Los errores solo aparecen en campos modificados o al enviar (G10, M-06).

### FE-32 · Pausas en móvil

**Estado:** Hecha

- **CA1:** catálogo (S4) con el buscador, la hoja «Filtros» con contador y los chips de filtros activos. La lista empieza en la primera vista (M-10). Miniatura con el icono de la categoría si no hay video (M-11).
- **CA2:** detalle (S5) con la barra de acción fija «Empezar pausa · N min». Se quita «Volver al catálogo» (M-12).
- **CA3:** sesión (S6): el anillo con la cuenta atrás centrado, el botón «Salir» (×) que abre la confirmación de FE-29 y el pie «Se registra sola al terminar» (M-13).
- **CA4:** pausa completada (S7) con margen lateral, el progreso de la meta y los botones apilados (M-14). El registro fallido (S8) muestra «Reintentar» a todo el ancho.

### FE-33 · Inicio, Avisos y Metas en móvil

**Estado:** Hecha

- **CA1:** inicio (S3) con el CTA a todo el ancho (M-08), el texto de la meta corregido (M-09) y los tiles de próximo aviso y de hoy.
- **CA2:** recordatorios (S9–S10):
  - Tarjeta con interruptor y menú «⋯» (M-15).
  - Hoja inferior G5 (M-02).
  - Avisos de plataforma sin jerga (M-07).
- **CA3:** metas (S11) con chips en una línea (M-04), el título «Meta: N pausas» (M-16), creación en una hoja (M-03) y menú «⋯».

### FE-34 · Historial, Perfil y Acceso en móvil

**Estado:** Hecha

- **CA1:** historial (S12):
  - Tiles de resumen sin desbordes (M-17).
  - Lista agrupada por día con menú «⋯» (M-18).
  - El botón «Hacer una pausa».
- **CA2:** perfil (S13) con la cabecera, «Cambiar contraseña» plegable, «Cerrar sesión» visible y la barra «Guardar cambios», que solo aparece con cambios (M-19).
- **CA3:** login y registro (S1–S2): el nivel de actividad como tarjetas seleccionables y sin textos técnicos (M-07). La tarjeta de instalación no se muestra en la app nativa.

### FE-35 · Administración en móvil

**Estado:** Hecha

- **CA1:** por debajo de 576 px, las listas de admin (usuarios, roles, organizaciones, categorías y pausas) se muestran como tarjetas con menú «⋯». En escritorio siguen las tablas (M-20).
- **CA2:** los formularios de admin en móvil usan la hoja inferior o un modal a pantalla completa.

### FE-36 · Formularios de administración en modal

**Historia:** como administrador, quiero crear y editar usuarios, roles, organizaciones, categorías y pausas en un modal completo y centrado, para trabajar sin que el formulario ocupe una columna a la derecha de la lista.

**Estado:** Hecha

- **CA1:** desde 576 px, el formulario de cada pantalla de admin se abre en un modal centrado con el mismo componente `ab-bottom-sheet` que se usa en móvil. Por debajo de 576 px sigue siendo la hoja inferior.
- **CA2:** las tablas ocupan todo el ancho. «Nuevo …» y «Editar» abren el modal; se quita la columna del formulario y «Cancelar edición».
- **CA3:** el modal tiene tamaño `md`, `lg` o `xl` (unos 560, 800 y 1100 px), un título («Nueva X» o «Editar X») y un subtítulo útil. El encabezado y el pie quedan fijos y el cuerpo se desplaza (máximo 90 dvh).
- **CA4:** el pie lleva «Cancelar» y la acción principal a la derecha, con un indicador mientras guarda. En móvil la acción principal ocupa todo el ancho y «Cancelar» va debajo.
- **CA5:** en «Pausas y videos» el formulario y el video demostrativo van en dos columnas; «Retirar video» pasa a la zona del video.
- **CA6:** los errores del servidor se ven dentro del modal. Si se guarda bien, el modal se cierra y la lista se actualiza; si falla, sigue abierto. Una pausa nueva sigue abierta tras guardarla para subir su video.
- **CA7:** con cambios sin guardar, «×», Esc y «Cancelar» preguntan «¿Descartar los cambios?». En escritorio, un clic en el fondo no cierra el modal.
- **CA8:** accesibilidad: foco al abrir y al cerrar, foco atrapado, `aria-labelledby` y `aria-describedby`, animación de entrada que respeta `prefers-reduced-motion` y la página de fondo sin desplazamiento.
