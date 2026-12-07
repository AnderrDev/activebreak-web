# Pruebas manuales — ActiveBreak Web

Guía para la revisión manual antes de la entrega. Complementa la suite E2E (`npm run e2e:prod`, 235 pruebas): aquí se revisa lo que una prueba automática no juzga bien (aspecto, textos, sensación de uso, móvil real, notificaciones e instalación).

Marca cada casilla al comprobarla. Si algo falla, anota: pantalla, pasos, qué esperabas y qué viste.

## 1. Preparación

1. Backend arriba (repo `ActiveBreak 2`): `docker compose up -d`. Comprueba `http://localhost:3000/api/health`.
2. Frontend en desarrollo: `npm start` → `http://localhost:4200`.
   - Para probar PWA, service worker e instalación hace falta el build de producción:
     ```bash
     npx ng build && PORT=4300 node scripts/serve-dist.mjs
     ```
     y abrir `http://localhost:4300`.
3. Usuarios:
   - Usuario normal y administrador de E2E: correos y contraseñas en `e2e/.env.e2e`.
   - Mejor aún, registra un usuario propio desde `/registro` para no mezclar datos con la suite.
4. Límites del backend (en memoria, se reinician con `docker compose restart backend`): 10 logins fallidos cada 15 min y 20 registros por hora por IP.
5. Videos: el backend no tiene las variables `S3_*` configuradas, así que subir o ver videos responde 503. Es el comportamiento esperado sin almacenamiento; para probar la subida real hay que configurar S3/Supabase en el `.env` del backend.
6. Revisa en dos tamaños: escritorio (≥ 1280 px) y móvil (DevTools → iPhone/Pixel, o un teléfono real en la misma red).

## 2. Acceso

### Login (`/login`)

- [ ] Se ve como el diseño: «Correo electrónico», «Contraseña», botón «Entrar», texto «Tu sesión dura 1 hora…» y enlace «Regístrate».
- [ ] Credenciales correctas → `/inicio`.
- [ ] Contraseña incorrecta (una sola vez) → alerta roja con «Credenciales inválidas».
- [ ] Entrar a `/metas` sin sesión → redirige a login y, tras entrar, vuelve a `/metas`.
- [ ] Móvil: la tarjeta tiene márgenes correctos y nada se corta.

### Registro (`/registro`)

- [ ] Validaciones en vivo: nombre solo letras, correo válido, contraseña con letra y número, confirmación igual, nivel de actividad obligatorio.
- [ ] Registro correcto → entra solo y llega a `/inicio`.
- [ ] Correo ya registrado → el campo correo queda en rojo con el mensaje de la API.

### Sesión

- [ ] «Cerrar sesión» en el menú de usuario → `/login`; el botón Atrás no devuelve a pantallas privadas.
- [ ] Sesión vencida (borra el token en DevTools → Application → Session Storage y navega) → aviso de sesión expirada y vuelta a login.

## 3. Navegación y errores

- [ ] Escritorio: navbar con Inicio, Pausas, Recordatorios, Metas, Historial y menú de usuario (Mi perfil, Cerrar sesión).
- [ ] «Administración» solo aparece con el admin.
- [ ] Entre 576 y 991 px el menú pasa a offcanvas; bajo 576 px aparece la barra inferior (Inicio, Pausas, Avisos, Metas, Historial) con el activo marcado.
- [ ] Usuario normal en `/admin/usuarios` → «No tienes permiso» con botón al inicio.
- [ ] Ruta inexistente (`/xyz`) → «No encontramos lo que buscas» con «Volver».
- [ ] Sin conexión (DevTools → Network → Offline) → banner oscuro «Sin conexión»; desaparece al volver.
- [ ] El título de la pestaña cambia en cada pantalla.

## 4. Pausas

### Catálogo (`/pausas`)

- [ ] Tarjetas como el diseño; en móvil son tarjetas horizontales compactas (miniatura a la izquierda).
- [ ] Filtros de categoría, intensidad y duración máxima cambian la lista; el buscador ignora tildes y mayúsculas.
- [ ] Filtros sin resultados → estado vacío con «Quitar filtros», que restablece todo.
- [ ] Al cargar se ven los placeholders (activa «Slow 3G» para verlos).

### Detalle (`/pausas/:id`)

- [ ] Breadcrumb, título, badges, descripción y tarjeta «¿Listo?» con el botón «Empezar pausa». Aquí no hay video: el texto dice que se reproduce junto al cronómetro.
- [ ] `/pausas/99999` → página 404.

### Pausa en curso (`/pausas/:id/en-curso`)

- [ ] Al pulsar «Empezar pausa» el navegador pasa a pantalla completa y la barra superior y la navegación inferior desaparecen. En iPhone (sin pantalla completa) la sesión ocupa toda la ventana, sin navegación ni botón extra.
- [ ] El cronómetro arranca solo y no hay botones «Pausar», «Reanudar» ni «Terminar y registrar». Minimizar la pestaña o bloquear el teléfono unos segundos no pierde tiempo (al volver el reloj está al día).
- [ ] Salir de la pantalla completa con Esc → aparece el botón discreto «Volver a pantalla completa» y funciona.
- [ ] Con video: se reproduce en bucle junto al cronómetro (en móvil, arriba), sin controles: clic, doble clic y menú contextual no lo pausan. Solo aparece «Activar sonido» si el navegador lo silenció. Sin S3 configurado → alerta roja (503) y el cronómetro sigue. Sin video → tarjeta «Instrucciones» con la descripción.
- [ ] Al llegar a 0 se registra sola: pantalla «¡Pausa completada!» con el resumen y los botones «Volver al inicio» y «Ver historial»; se sale de la pantalla completa y vuelve la navegación. En el historial hay un único registro, completado y con la duración de la pausa.
- [ ] Simular un fallo al registrar (red caída o API apagada al terminar): se muestra el error de la API con «Reintentar»; al reintentar queda un solo registro.
- [ ] Atrás del navegador (o enlace) mientras corre → diálogo «Si sales ahora, la pausa no se registra» con «Seguir con la pausa» (por defecto, también con Esc) y «Salir sin registrar». Cerrar o recargar la pestaña pide confirmación al navegador. Tras completar la pausa nada de esto aparece.

## 5. Recordatorios y avisos (`/recordatorios`)

- [ ] Contador «N de 3 activos».
- [ ] Crear un recordatorio con frecuencia, Desde/Hasta y días → aparece con sus días.
- [ ] «Hasta» anterior a «Desde» se rechaza; frecuencia fuera de 15–240 se rechaza.
- [ ] Editar cambiando días → se reflejan sin duplicados. Pulsar «Editar» justo después de guardar carga bien el formulario.
- [ ] Cuarto activo → aviso amarillo con el mensaje de la API.
- [ ] Desactivar pide confirmación.
- [ ] Notificaciones (build de producción): al guardar el primero se pide permiso; con un recordatorio cercano y la app abierta llega el aviso, y al tocarlo abre `/pausas`. Tras cerrar sesión no llegan más.
- [ ] Se ve el texto que explica que los avisos solo salen con la app abierta o en segundo plano reciente.
- [ ] Instalación (build de producción, Chrome): aparece la opción de instalar; el icono es el verde de ActiveBreak.

## 6. Progreso

### Inicio (`/inicio`)

- [ ] Tarjetas: meta de la semana, próximo recordatorio, pausas y minutos de hoy, nivel de actividad.
- [ ] Usuario nuevo → cada tarjeta muestra su estado vacío con enlace a su sección.
- [ ] Pausa sugerida acorde al nivel de actividad; «Actividad reciente» con los 3 últimos registros.

### Metas (`/metas`)

- [ ] Propone la semana actual al crear; rechaza más de 7 días o fin en el pasado; meta de 1 a 50 pausas.
- [ ] Pestañas Todas / En curso / Cumplidas / Vencidas filtran bien; el progreso sube al registrar pausas.
- [ ] Una meta que se solapa → error en el formulario. Solo las en curso tienen «Editar». Eliminar pide confirmación.

### Historial (`/historial`)

- [ ] Rangos 7 días / 30 días / Todo cambian lista y estadísticas.
- [ ] Fechas en hora de Bogotá; nombres de pausas correctos (también de pausas desactivadas).
- [ ] Eliminar pide confirmación y el registro desaparece.

### Mi perfil (`/perfil`)

- [ ] Guardar sin cambios avisa que no hay cambios; cambiar solo el nombre funciona.
- [ ] Correo ocupado → error en el campo. Cambiar el correo muestra el aviso del token.
- [ ] Cambiar contraseña exige confirmación; luego se entra con la nueva.
- [ ] Organización: «Asignada» o «Sin organización».
- [ ] «Desactivar cuenta» (usa un usuario propio, no los de E2E) pide confirmación y cierra sesión.

## 7. Administración (con el admin)

- [ ] **Usuarios:** buscador, «Solo activos», en móvil lista en vez de tabla. Editar: nombre y correo deshabilitados; rol, organización (solo activas) y estado editables. Prueba sobre un usuario creado por ti.
- [ ] **Roles:** crear `rol_prueba`; nombres inválidos rechazados; `user` y `admin` con badge «Sistema» y sin «Desactivar»; aviso de que los roles personalizados actúan como `user`.
- [ ] **Organizaciones:** NIT con dígito de verificación incorrecto rechazado; columna «Usuarios» cuenta activos; desactivar una con usuarios activos → mensaje de la API.
- [ ] **Categorías:** crear, editar, desactivar; «Pausas activas» correcta; la categoría nueva aparece en el filtro del catálogo sin recargar.
- [ ] **Pausas y videos:** tabla con inactivas y columna «Video»; formulario con validaciones; select de categoría solo con activas; a 1280 px nada se corta. Sin S3, la zona de carga queda deshabilitada con aviso. Con S3: archivo no MP4/WebM o > 50 MB rechazado antes de enviar; barra de progreso; «Retirar video» pide confirmación.
- [ ] En móvil, «Editar» en categorías y pausas lleva al formulario.

## 8. Calidad general

- [ ] Teclado: se puede recorrer cada pantalla con Tab, el foco se ve y vuelve al botón tras cerrar un diálogo.
- [ ] Textos en español y sin errores; los mensajes de la API se muestran tal cual.
- [ ] Un fallo de carga muestra una sola alerta (no alerta + toast).
- [ ] Consola del navegador sin errores en el uso normal.

## 9. Decisiones pendientes (para el equipo)

- Textos que difieren del diseño: «Rol: Usuario» (diseño: «user»), filtro «Solo activos» (diseño: select «Estado»), avisos 409 en amarillo (diseño: rojo).
- Varias pantallas usan formulario en panel apilado en lugar de offcanvas; el badge de video muestra «Con video» en vez del tamaño.
- Guía de la API §10.6: el ejemplo «Estiramiento (brazos).» no pasa la validación del backend; hay que corregir la guía.
- Datos de prueba sobrantes en la BD compartida: organizaciones `Qa …` y roles `qa_rol_*` aún activos; desactivarlos a mano si molestan.
