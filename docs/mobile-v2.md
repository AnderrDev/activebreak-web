# Diseño móvil v2.0 — ActiveBreak

Especificación de la experiencia móvil (< 576 px, PWA y app nativa con Capacitor). Es la fuente para:

- El diseño en Figma: archivo «ActiveBreak-UI», página «Móvil (PWA)», sección «v2.0 · Móvil · …».
- Las HU de la fase 8 de `docs/backlog.md`.

Parte de una auditoría de la app real (6-dic-2026), hecha en el navegador a 375 px y en el simulador de iOS (iPhone 17 Pro). Cada hallazgo tiene un código `M-xx` que citan las HU.

## 1. Principios

1. **Una mano, pulgar abajo.** La acción principal de cada pantalla queda al alcance del pulgar: botón a todo el ancho o barra de acción fija sobre la navegación inferior.
2. **Objetivos táctiles de 44 × 44 px como mínimo** (WCAG 2.5.5 / Apple HIG). En listas no se usa `btn-sm` para acciones; las acciones de cada fila van en un menú «⋯».
3. **Un patrón por tarea.** Crear o editar siempre en una hoja inferior (bottom sheet), filtrar siempre con chips desplazables, confirmar siempre con `ConfirmDialog`.
4. **Contenido antes que controles.** Ninguna pantalla de lista dedica la primera vista entera a filtros.
5. **Sin jerga técnica.** Nada de «API», «navegador», «endpoint» ni reglas internas en los textos.
6. **Mismo sistema que web.** Bootstrap 5.3 y los tokens de «Bootstrap 5 / Theme» ($primary #0d7068, Inter + Plus Jakarta Sans). Solo cambian la disposición y la escala.

## 2. Fundamentos móviles

| Token                     | Valor móvil                            | Nota                        |
| ------------------------- | -------------------------------------- | --------------------------- |
| Ancho de diseño           | 390 px (iPhone 14/15)                  | Probar también 360 y 430 px |
| Margen lateral            | 16 px                                  | `px-3`                      |
| Separación entre bloques  | 16 px; 24 px entre secciones           |                             |
| h1 (título de página)     | 28 px / 800                            | En web sigue en 32 px       |
| h2 (sección)              | 20 px / 800                            |                             |
| Título de tarjeta         | 17 px / 700                            |                             |
| Texto                     | 16 px; secundario 14 px `#4f6466`      | Nunca < 12 px               |
| Radio de tarjetas y hojas | 12 px; botones 8 px                    |                             |
| Barra superior            | 56 px + área segura superior           |                             |
| Navegación inferior       | 64 px + área segura inferior           |                             |
| Áreas seguras             | `--ab-safe-*` (notch, barra de gestos) |                             |

## 3. Componentes y patrones globales

- **G1 · Barra superior.**
  - Pantallas raíz (Inicio, Pausas, Avisos, Metas, Historial): marca a la izquierda y avatar a la derecha.
  - Pantallas hijas (detalle de pausa, Mi perfil, secciones de admin): botón «atrás» (chevron, 44 px) y el título de la pantalla en lugar de la marca.
  - El menú del avatar se abre alineado a la derecha y siempre entero dentro de la pantalla (`dropdown-menu-end`). **Bug M-01:** hoy sale cortado fuera de la pantalla.
- **G2 · Encabezado de página.**
  - Título h1 y una línea de subtítulo como máximo.
  - En listas, la acción de crear es un botón compacto «+ Nuevo» o «+ Nueva» alineado a la derecha del título (44 px de alto).
  - Un único botón primario a todo el ancho solo para el CTA principal de Inicio.
- **G3 · Navegación inferior.**
  - 5 destinos con icono y etiqueta de 12 px, y una píldora de fondo en el activo.
  - Se oculta en la sesión inmersiva y en las hojas a pantalla completa.
- **G4 · Menú de fila «⋯».** Botón de icono de 44 px que abre un dropdown alineado a la derecha con «Editar» y «Eliminar» (este en rojo). Reemplaza los `btn-sm` de Recordatorios, Metas, Historial y admin.
- **G5 · Hoja inferior para crear y editar.**
  - `offcanvas-bottom` con asa de arrastre, título, botón cerrar de 44 px y contenido desplazable.
  - Altura según el contenido, hasta un máximo de 90 dvh. **M-02:** hoy se abre al 30 % y obliga a desplazarse.
  - Pie fijo con la acción primaria a todo el ancho y «Cancelar» debajo.
  - Se usa en recordatorios, metas y formularios de admin. **M-03:** hoy la meta nueva sale como tarjeta incrustada en la lista.
  - Desde 576 px (FE-36) el mismo componente es un modal centrado, con el encabezado y el pie fijos; en admin sustituye a la columna del formulario junto a la tabla.
- **G6 · Chips de filtro.** Una sola fila desplazable en horizontal (sin salto de línea), de 36 px de alto con 44 px de área táctil. **M-04:** en Metas, «Vencidas» baja a una segunda línea.
- **G7 · Barra de acción fija.**
  - Contenedor fijo sobre la navegación inferior, que respeta el área segura, para la acción principal de una pantalla larga.
  - Detalle: «Empezar pausa». Perfil: «Guardar cambios», que solo aparece con cambios sin guardar.
- **G8 · Tarjetas.**
  - Título de tarjeta oscuro (17/700) y metadatos secundarios (14 px).
  - Las etiquetas de sección («Meta de la semana», «Próximo recordatorio») usan un solo estilo: overline de 12 px en mayúsculas, color secundario. **M-05:** hoy se mezclan títulos grises, verdes y oscuros.
- **G9 · Estados.**
  - Carga con esqueleto (no spinner a pantalla completa).
  - Vacío con icono, frase y CTA.
  - Error con alerta y «Reintentar».
  - Sin conexión: banda persistente bajo la barra superior.
  - Nueva versión: snackbar sobre la navegación inferior.
  - Toast a todo el ancho sobre la navegación inferior.
- **G10 · Teclado y formularios.**
  - `autocomplete`, `inputmode` y `enterkeyhint` correctos: `email`, `current-password`, `new-password`, `name`.
  - Botón para mostrar u ocultar la contraseña.
  - Los errores de un campo aparecen al enviar o al salir de un campo modificado, no al tocar un campo vacío. **M-06:** en el login, la contraseña se marca en rojo nada más tocarla.
  - Con el teclado abierto la barra superior no tapa el campo enfocado.
- **G11 · Textos sin jerga** (**M-07**):
  - Registro: «Solo se valida en el navegador; no se envía a la API.» → se elimina.
  - Recordatorios (web): «Los avisos los muestra tu navegador … La API no envía notificaciones.» → «Te avisaremos mientras ActiveBreak esté abierta o en segundo plano. Para recibir avisos con la app cerrada, instálala en tu teléfono.»
  - Perfil: «No hace falta la contraseña actual.» → se elimina.
  - Perfil: «El nombre de la organización solo lo ve un administrador.» → «Tu empresa la asigna un administrador.»
  - Historial: botón «Registrar una pausa» (en realidad lleva al catálogo) → «Hacer una pausa».

## 4. Pantallas

### Acceso

- **S1 · Login.**
  - Marca, «Inicia sesión», correo, contraseña con mostrar/ocultar y «Entrar» a todo el ancho.
  - «¿Aún no tienes cuenta? Regístrate».
  - Alerta de error arriba del formulario.
  - Tarjeta «Instala ActiveBreak» solo en web y si se puede instalar; nunca en la app nativa.
- **S2 · Registro.**
  - Nivel de actividad como 3 tarjetas seleccionables (radio cards: Bajo, Medio, Alto, con una línea de descripción) en lugar de un `select`.
  - Contraseña con mostrar/ocultar y ayuda en una línea.
  - Sin el texto técnico (M-07).

### Usuario

- **S3 · Inicio.**
  - Saludo y fecha.
  - CTA «Hacer una pausa» a todo el ancho. **M-08:** hoy es un botón pequeño a la izquierda.
  - Tarjeta de meta: «2 pausas completadas», «Meta: 1», insignia «Cumplida» y barra de progreso. **M-09:** «2 de 1 pausas» se lee mal cuando se supera la meta.
  - Fila de dos tiles: «Próximo aviso 14:15 · Hoy» y «Hoy: 2 pausas · 3 min».
  - «Sugerida para ti» y «Actividad reciente».
- **S4 · Catálogo.**
  - Buscador fijo bajo el encabezado y botón «Filtros» con contador que abre una hoja (categoría, duración máxima, intensidad).
  - Los filtros activos se muestran como chips con ×.
  - La lista empieza en la primera vista. **M-10:** hoy el panel de filtros ocupa toda la primera pantalla.
  - Tarjeta de pausa:
    - Miniatura de 64 px: póster del video, o tile con el icono de la categoría si no hay video. **M-11:** el tile «Sin video» con texto parece un error.
    - Título y chips de duración e intensidad.
    - Insignia «Video» si tiene video.
- **S5 · Detalle.**
  - Barra superior hija con atrás y título.
  - Video 16:9, o un bloque de instrucciones destacado si no hay video.
  - Chips, descripción y «Cómo hacerla».
  - Barra de acción fija «Empezar pausa · 3 min».
  - Se elimina «Volver al catálogo», que duplica el atrás. **M-12:** hoy el CTA queda a media pantalla.
- **S6 · Sesión inmersiva.**
  - Pantalla completa, sin barra superior ni navegación; en nativo la barra de estado también se oculta.
  - Arriba: título pequeño y botón «Salir» (×), que abre la confirmación de FE-29.
  - Centro: anillo de progreso grande con el tiempo **restante** (cuenta atrás) y «de 03:00».
  - Video arriba del anillo si existe, e instrucciones debajo.
  - Pie: «Se registra sola al terminar».
  - **M-13:** hoy el cronómetro cuenta hacia arriba en una tarjeta en la mitad superior, y la mitad inferior queda vacía.
- **S7 · Pausa completada.**
  - Icono de éxito, «¡Pausa completada!» y el resumen.
  - Progreso de la meta semanal («Llevas 3 de 5 esta semana»).
  - «Volver al inicio» (primario) y «Ver historial», apilados a todo el ancho.
  - **M-14:** hoy la tarjeta toca los bordes de la pantalla (sin margen) y los botones van en línea.
- **S8 · Registro fallido.** Alerta con el mensaje de la API y «Reintentar» a todo el ancho, sin salir de la sesión.
- **S9 · Recordatorios.**
  - Encabezado con «+ Nuevo» y contador «1 de 3 activos».
  - Aviso compacto según la plataforma, que se puede cerrar.
  - Si el permiso está denegado: alerta con «Abrir ajustes» (en nativo).
  - Tarjeta:
    - Título «Cada 15 min» y la línea «00:00 – 23:30 · M X J V D».
    - Interruptor a la derecha (44 px).
    - Menú «⋯» con Editar y Eliminar.
  - **M-15:** hoy cada tarjeta lleva un icono decorativo y botones pequeños.
  - Con el límite alcanzado: «+ Nuevo» deshabilitado y la explicación.
- **S10 · Hoja de recordatorio.**
  - Frecuencia, desde y hasta.
  - Días como círculos de 44 px en una fila (L M X J V S D).
  - Interruptor Activo y pie fijo.
- **S11 · Metas.**
  - Encabezado con «+ Nueva», chips desplazables (Todas, En curso, Cumplidas, Vencidas) y una tarjeta por meta:
    - Título «Meta: 1 pausa», rango de fechas e insignia de estado.
    - Barra de progreso y «2 completadas · 100 %».
    - Menú «⋯» con Eliminar.
  - **M-16:** hoy el título «1 pausa completada» se confunde con el avance.
  - Crear en una hoja (G5). La hoja usa los mismos campos que la API (pausas objetivo, inicio y fin); no hay un selector de «semana».
- **S12 · Historial.**
  - Chips 7 días, 30 días y Todo.
  - 3 tiles de resumen. **M-17:** la etiqueta «Completadas» se sale de su tile a 375 px.
  - Lista agrupada por día (Hoy, Ayer, fecha): pausa, hora · duración, insignia y menú «⋯» con Eliminar. **M-18:** hoy hay un botón «Eliminar» por fila.
  - Vacío con «Hacer una pausa».
- **S13 · Mi perfil.**
  - Cabecera con avatar, nombre, correo e insignias.
  - Secciones «Datos personales» y «Nivel de actividad».
  - «Cambiar contraseña» plegable.
  - «Cerrar sesión» como fila visible.
  - Zona de peligro al final.
  - Barra fija «Guardar cambios» solo con cambios. **M-19:** hoy los botones de guardar quedan perdidos a media página larga.

### Administración

- **S14 · Admin en móvil.**
  - Portada con una lista de secciones (Usuarios, Roles, Organizaciones, Categorías, Pausas y videos).
  - Cada lista se muestra como tarjetas en lugar de tablas, con las acciones en «⋯».
  - Formularios en una hoja inferior o en un modal a pantalla completa.
  - **Escritorio (FE-36):** desde 576 px el mismo componente (`ab-bottom-sheet`) se muestra como un modal centrado (`size` md, lg o xl; subtítulo opcional; sin asa; el fondo no lo cierra) y las tablas ocupan todo el ancho. Por debajo de 576 px no cambia nada.
  - **M-20:** hoy las tablas usan `table-responsive` y se desplazan en horizontal.

### Estados globales

- **S15 · Estados globales.**
  - Banda sin conexión y snackbar de nueva versión.
  - Toast, esqueleto de carga, vacío y error con «Reintentar».
  - Diálogo de sesión caducada y diálogo de confirmación como hoja.

## 5. Hallazgos de la auditoría

| Código | Pantalla      | Severidad | Resumen                                                                              |
| ------ | ------------- | --------- | ------------------------------------------------------------------------------------ |
| M-01   | Global        | Alta      | El menú del avatar sale fuera de la pantalla (opciones cortadas).                    |
| M-02   | Recordatorios | Media     | La hoja inferior se abre baja y obliga a desplazarse.                                |
| M-03   | Metas         | Media     | La meta nueva se crea en una tarjeta incrustada y no en una hoja.                    |
| M-04   | Metas         | Baja      | Los chips de filtro saltan de línea.                                                 |
| M-05   | Global        | Baja      | Los títulos de tarjeta usan estilos y colores distintos.                             |
| M-06   | Login         | Baja      | Marca error al tocar un campo vacío.                                                 |
| M-07   | Varias        | Media     | Textos con jerga técnica («API», «navegador»).                                       |
| M-08   | Inicio        | Baja      | El CTA principal es pequeño.                                                         |
| M-09   | Inicio        | Baja      | «2 de 1 pausas».                                                                     |
| M-10   | Catálogo      | Alta      | Los filtros ocupan toda la primera vista.                                            |
| M-11   | Catálogo      | Baja      | El tile «Sin video» parece un error.                                                 |
| M-12   | Detalle       | Media     | El CTA queda a media pantalla, junto a «Volver al catálogo».                         |
| M-13   | Sesión        | Media     | El cronómetro está en una tarjeta arriba, cuenta hacia arriba y deja la mitad vacía. |
| M-14   | Completada    | Media     | La tarjeta no tiene margen lateral.                                                  |
| M-15   | Recordatorios | Media     | Botones pequeños (< 44 px) e icono decorativo de relleno.                            |
| M-16   | Metas         | Baja      | El título de la meta se confunde con el avance.                                      |
| M-17   | Historial     | Media     | El texto se sale de los tiles de resumen.                                            |
| M-18   | Historial     | Media     | Botón «Eliminar» pequeño en cada fila.                                               |
| M-19   | Perfil        | Media     | «Guardar cambios» queda perdido en una página larga.                                 |
| M-20   | Admin         | Media     | Tablas con desplazamiento horizontal.                                                |
| M-21   | Nativo        | Media     | La sesión se pierde al reabrir la app (`sessionStorage`).                            |
| M-22   | Nativo iOS    | Baja      | Con el teclado abierto, la página sube y el contenido queda bajo la barra de estado. |
