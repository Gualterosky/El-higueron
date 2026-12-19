# Arquitectura del sistema — El Higuerón

> **Este documento es la fuente de verdad de la arquitectura.**
> Ver la directiva obligatoria para agentes de IA en `AGENTS.md`: antes de tocar
> Usuarios, Reservas o Comentarios/Publicaciones hay que leer este archivo, y
> después de cualquier cambio significativo hay que actualizarlo.

**Por dónde empezar**
- **Todos los pendientes, en una sola lista:** sección 24.13. Ideas de contenido: 24.14.
- **Cambios de diciembre (ya publicados):** sección 32. **Rediseño de escalada, muro, boulder y fichas:** sección 40.
- Reglas de seguridad, errores, copias y accesibilidad: sección 24 (auditoría 2026-12-02).
- **Variables de Vercel:** ya están configuradas (confirmado el 2026-12-04). Solo avisar al
  usuario si una función nueva necesita una variable nueva o si hay que cambiar una existente.

**Índice por tema**
- Tarifas y parqueadero editables: 6.1. Reservas: 6 y 20. Usuarios: 5, 12 y 27. Publicaciones: 7.
- Límite de envíos: 23. Verificación del correo: 25. Contraseña, sesiones y cierre de cuenta: 27.
- Fotos y diseño de las páginas públicas: 26. Letras del sitio: "Tipografías del sitio".
- Colores y diseño que cambian con la temporada del logo (plan, sin hacer): 46.
- Sitemap, robots y la regla para cada página nueva: 28.
- Borradores y páginas con interruptor (historia, talleres, evento): sección 9; historia en 29; mapa ilustrado (plan) en 30; theCrag (enlaces hechos, resto ideas) en 17.
- Páginas Beta del panel (solo administradores): clima y cielo, 44; libreta, consejos en la línea, ¿quién va?, plan y bono, 45.
- Auditorías anteriores (historial): 2.1 (2026-09-06), 13 (2026-09-15), 14 (2026-09-18), 22 (2026-12-02).

---

## 1. Visión general

Next.js 16 (App Router, Turbopack) + TypeScript + Neon Postgres (serverless) vía
Drizzle ORM + Better Auth (sesiones por cookie) + next-intl (es/en) + Tailwind v4
+ shadcn/Radix. Despliegue objetivo: Vercel.

```
Navegador
   │  (Server Components / Server Actions / fetch a /api/*)
   ▼
Next.js App Router (app/[locale]/**, app/api/**)
   │  server actions "use server" en lib/**/actions.ts
   │  queries de solo lectura en lib/**/queries.ts
   ▼
Drizzle ORM (lib/db/index.ts) ── HTTP ──▶ Neon Postgres (DATABASE_URL)
   ▲
   └─ Better Auth (lib/auth.ts) gestiona user/session/account/verification
      sobre las mismas tablas Drizzle (drizzleAdapter)
```

Solo hay **un** servidor/app en el repo (raíz): todo lo descrito en este
documento. El chatbot que ven los visitantes es `components/chat-bot.tsx` +
`app/api/chat/route.ts` (sección 8).

---

## 2. Estructura del proyecto

```
app/
  [locale]/                 Rutas públicas + paneles, todas bajo prefijo de idioma (/es, /en)
    admin/                  Panel administrador (requiere role="administrador")
    staff/                  Panel staff (role="staff"|"administrador"): rutas operativas
                            y dos vistas en borrador (ver sección 9)
    cuenta/                 Panel visitante (role="visitante"): listados reales,
                            portada con contadores reales (ver sección 31.2)
                              (boulder/ y muro/ tienen layout.tsx con assertSectionVisible)
  muro/, boulder/, camping/  Páginas públicas de contenido + formularios de publicación
    reservas/               Formulario público de reservas
    login/, registro/, cambiar-contrasena/, recuperar-contrasena/  Flujo de autenticación
  api/
    auth/[...all]/route.ts  Handler de Better Auth (todas las rutas /api/auth/*, incluida la
                            vuelta de Google /api/auth/callback/google; no hay app/auth/)
    chat/route.ts           Endpoint del chatbot (OpenAI) con persistencia opcional
    cron/                   Tareas programadas: reservation-sync (cada hora) y db-backup (semanal)
components/
  admin/, staff/, cuenta/, panel/   Paneles por rol (client components)
  muro/, camping/, boulder/, posts/ UI de publicaciones y respuestas (comentarios)
  auth/                    Formularios de login/registro/cambio de contraseña
  media/progressive-image.tsx  Imagen con anillo de % real de descarga + unload al salir del viewport (15.7)
  ui/                      Primitivas shadcn/Radix (no editar salvo necesidad real)
lib/
  fonts/                    Letras del sitio; un archivo por zona (sección "Tipografías del sitio")
  date.ts                   Fechas de calendario en hora de Colombia (bogotaToday, isoDateSchema…)
  format-date.ts            Cómo se muestran fechas y horas en pantalla (sección 22.12)
  auth.ts, auth-client.ts   Instancia de Better Auth (servidor) y su cliente
  auth/                     session.ts (guardas de página), guards.ts (guardas de
                            Server Actions), roles.ts, actions.ts, user-actions.ts
  db/                       schema.ts (Drizzle) + index.ts (cliente Neon)
  muro/bitacora/            Bitácora de mantenimiento del muro (types, queries, actions; solo admin, sección 18)
  muro/, camping/, boulder/ post-actions.ts (mutaciones)
  posts/                    public-feed.ts (listas públicas por páginas), sql.ts (orden y categorías),
                            feed-types.ts, admin-queries.ts (lista del panel)
  replies/                  Comentarios/respuestas a publicaciones (todas las familias)
  reservas/                 actions.ts, queries.ts, jobs.ts, occupancy.ts (Neon), pricing.ts (puro)
  calendar/                 Calendar institucional por OAuth o cuenta de servicio (solo servidor)
  monitoring/               Errores: limpieza de datos, guardado y avisos (sección 24.5)
  backup/                   Copia y restauración de la base (24.7) y copia semanal (27.6)
  cron/authorize.ts         Comprueba CRON_SECRET; toda ruta de api/cron debe usarlo
  client/run-action.ts      Server Actions con aviso si falla internet (sección 24.5)
  rate-limit/               Límite de envíos: rules.ts (puro), store.ts (Neon), guard.ts (sección 23)
  posts/shared.ts           Vocabulario y validación compartida entre las 3 familias de posts
  site-settings*.ts         Modo mantenimiento, secciones ocultas, tarifas de ingreso y temporada
  chat/                     Server actions/queries del historial del chatbot; openai.ts (cliente único de OpenAI)
  clima/                    Beta: pronóstico bajo demanda, luna, reglas y textos con IA (sección 44)
  beta/                     Beta: libreta, consejos, ¿quién va?, plan, bono, pase y ocho ideas más (sección 45)
  eventos/                  Sistema de eventos configurable para /evento
  email/                    Resend: resend.ts, templates.ts (HTML puro es/en), labels.ts, post-notifications.ts, reply-notifications.ts y reservation-notifications.ts
  storage/upload-image.ts   Subida de imágenes única (equipos, guías, novedades); solo servidor
  storage/panel-images.ts   Qué archivos de R2 se pueden borrar (sección 15.8)
  storage/unused-images.ts  Borra una imagen de R2 si nada la usa (sección 15.8)
  storage/r2.ts             Cliente de Cloudflare R2 (imágenes estáticas del sitio, sección 15)
  media/photos.ts           Catálogo de fotos de las páginas (sección 26.1)
  media/gallery.ts          Lista dinámicamente las fotos de /galeria desde R2 (sección 15.6)
  media/next-image-url.ts   URL del Image Optimizer de Next para fetch manual con progreso (15.7)
hooks/
  use-in-viewport.ts        IntersectionObserver con mount/unmount según viewport (15.7)
i18n/                       Configuración de next-intl (routing, request, navigation) y
                            client-messages.ts (qué textos viajan al navegador, sección 22.4)
messages/                   es.json / en.json — todos los textos de la UI
drizzle/                    Migraciones SQL generadas + snapshot de metadatos
tests/                      Pruebas con base en memoria (sección 24.6)
instrumentation*.ts         Registro de errores del servidor y del navegador (sección 24.5)
proxy.ts                    Middleware: locale routing + guard de cookie de sesión
```

---

## 2.1 Detección de idioma (i18n)

Rutas siempre con prefijo (`localePrefix: "always"` en `i18n/routing.ts`): toda
página vive bajo `/es/...` o `/en/...`.

**Prioridad de resolución de idioma** (implementada en `proxy.ts`, que envuelve
al middleware de `next-intl`):

1. Prefijo explícito ya presente en la URL (`/es/...`, `/en/...`).
2. Cookie propia `USER_LOCALE` (constante `USER_LOCALE_COOKIE` en
   `i18n/routing.ts`) — **solo se escribe cuando el usuario elige manualmente**
   un idioma (hook `useLocaleSwitch` + `rememberUserLocale` en
   `components/language-switcher.tsx`, usado por el botón ES/EN móvil y por el
   desplegable de usuario del navbar de escritorio). Si existe, `proxy.ts` redirige a esa versión antes de
   invocar el middleware de `next-intl`. Con una cuenta, la elección también se guarda en la
   cuenta y se aplica al iniciar sesión en otro dispositivo (sección 38).
3. Si no hay prefijo ni cookie propia, el middleware de `next-intl` detecta por
   el header `Accept-Language` del navegador/SO (`localeDetection: true`,
   default).
4. `defaultLocale: "es"` como último recurso.

⚠️ **Importante**: `i18n/routing.ts` tiene `localeCookie: false` a propósito.
Por defecto, `next-intl` guarda automáticamente una cookie `NEXT_LOCALE` la
primera vez que resuelve un idioma (aunque sea por detección automática), y esa
cookie queda fija para siempre en ese navegador, ignorando cambios futuros del
idioma real del dispositivo. Esto causaba el bug reportado: un usuario
colombiano con teléfono en español que alguna vez abría un link que caía en
`/en/...` (link compartido desde un navegador en inglés, resultado de Google
indexado en `/en`, navegador in-app de WhatsApp/Instagram con
`Accept-Language` poco confiable, etc.) quedaba con el sitio en inglés para
siempre, y viceversa con turistas extranjeros. Al desactivar
`localeCookie` y manejar la persistencia nosotros mismos solo en la elección
manual, cualquier visita nueva sin idioma en la URL siempre vuelve a confiar en
el idioma real del sistema operativo/navegador, salvo que el usuario haya
elegido explícitamente lo contrario.

---

## 3. Modelos de datos (`lib/db/schema.ts`)

Todas las tablas son Postgres `pgTable` vía Drizzle. Los `id` son `text` (uuid
generado con `crypto.randomUUID()`), no hay `serial`.

| Tabla | Rol | Relaciones / notas |
|---|---|---|
| `user` | Cuenta de usuario (Better Auth + campos propios) | `role` (`administrador`\|`staff`\|`visitante`), `banned`, `mustChangePassword`, `twoFactorEnabled` (segundo paso, sección 33) |
| `twoFactor` | Clave de la app de autenticación y códigos de respaldo (sección 33). Solo la escribe el plugin `twoFactor` de Better Auth | FK única `userId → user.id` (cascade); `secret` y `backupCodes` cifrados con `BETTER_AUTH_SECRET`; `verified` = false mientras no se escribe el primer código; `failedVerificationCount`/`lockedUntil` bloquean 15 min tras 10 códigos malos |
| `session` | Sesión activa (Better Auth) | FK `userId → user.id` (cascade) |
| `sessionLabel` | Nombre que la persona le pone a una de sus sesiones ("Motorola 24"), sección 27.3. Tabla aparte porque Better Auth lee todas las columnas de `session` | PK y FK `sessionId → session.id` (cascade: se borra al cerrar la sesión); CHECK de 1 a 40 caracteres (migración 0049) |
| `account` | Credenciales por proveedor (Better Auth) | FK `userId → user.id` (cascade) |
| `verification` | Tokens de verificación (Better Auth) | — |
| `contactVerification` | Códigos de un solo uso enviados por correo (sección 25) | `target` (correo), `purpose` (`registro`\|`ingreso`\|`perfil`), `tokenHash`, `attempts`; FK `userId → user.id` (cascade). `contactId` sin uso todavía |
| `siteSettings` | Fila única (`id = "default"`) con `maintenanceMode`, `season` (logo, sección 4.2), flags `hide*` y tarifas `climbingPrice` (COP/persona/día), `campingPrice` (COP/persona/noche) | — |
| `siteAnnouncement` | Fila única (`id = "default"`) con el pop-up de noticias: `enabled`, textos es/en (título, subtítulo, cuerpo, CTA), `ctaUrl`/`ctaNewTab`, `imageUrl`/`imageAlt`, ventana `startsAt`/`endsAt`, `frequency`, `delaySeconds`, `version` | `version` se auto-incrementa al cambiar el contenido para volver a mostrar el pop-up a quien ya lo cerró |
| `climbPost` | Publicación de ascenso en el Muro | `routeId` referencia lógica a `MURO_ROUTES` (no FK real) |
| `campingPost` | Publicación de experiencia de camping | — |
| `boulderPost` | Publicación de ascenso en Boulder | `problemIds` (array) es la fuente de verdad desde 2026-09; `boulderName`/`routeName` son legacy (texto libre en filas viejas, ids crudos en filas nuevas) — ver sección 7 |
| `postReply` | Comentario/respuesta a **cualquier** publicación | `postType` (`muro`\|`camping`\|`boulder`) + `postId` — clave lógica compuesta, sin FK real (las publicaciones viven en 3 tablas distintas) |
| `reservation` | Solicitud de reserva (camping/muro/boulder) | `type`, `status` (`pending`\|`confirmed`\|`cancelled`) |
| `chatSession` / `chatMessage` | Historial del chatbot público | FK `chatMessage.sessionId → chatSession.id` (cascade) |
| `guide` | Guía/agencia profesional de la sección "Guías Profesionales" de `/escalada` | `position` ordena; `logoUrl` vive en R2 (opcional); `phone` = WhatsApp |
| `wallMaintenanceLog` | Bitácora de mantenimiento del muro (cambios en chapas por ruta) | `routeId` referencia lógica a `MURO_ROUTES`; `createdByUserId` → `user.id` (set null); ver sección 18 |
| `errorEvent` | Errores inesperados, sin datos privados (sección 24.5) | `fingerprint` identifica el tipo de error; `hits` cuenta cuántas veces pasó |
| `rateLimit` | Contador de envíos (sección 23) | `key` es un hash: nunca guarda IP, correo ni teléfono; las filas vencidas se borran solas |
| `weatherCache` | Última copia del pronóstico y textos de IA compartidos (sección 44.2) | PK `key` (`forecast` o `ai:…`); `version` = de qué pronóstico salió; `lockedUntil` deja pasar a una sola consulta |
| `weatherNight` | Pronóstico de cada noche y lo que vio el equipo (sección 44.5) | PK `date`; sin datos de personas |
| `betaClimbLog` | Libreta de escalada (Beta, sección 45, migración 0058): líneas del muro que una cuenta marcó como hechas o como proyecto | PK `(user_id, route_id)`; `route_id` es una línea (`MBS07` o `MBS14-5.9`, como `getMuroRouteOptions`); FK `userId → user.id` (cascade) |
| `betaRouteTip` | Beta sobre la línea (sección 45): un consejo puesto en un punto de la ruta | `kind` (`tip`\|`safety`), `position` 0–100 (suelo a reunión, medido sobre la línea del topo); FK `userId → user.id` (cascade: no queda ni el nombre de quien cerró su cuenta); índice por `route_id` |
| `communityJoin` | ¿Quién va? (sección 45): quien pide sumarse a un plan de Comunidad | PK `(post_id, user_id)`; `status` (`pending`\|`accepted`\|`declined`); FK a `community_post` y `user` (cascade) |
| `betaSetting`, `betaParkingVehicle` | Cupos de carro (Beta, 45.10, migración 0060): capacidad del parqueadero y vehículos esperados por día | `beta_setting` PK `key`; `beta_parking_vehicle` PK `id`, índice por `date` |
| `betaMinga`, `betaMingaJoin` | Mingas del lugar (Beta, 45.10): jornadas de voluntarios y quién se anotó | `beta_minga_join` PK (`minga_id`, `user_id`), FK en cascada; `attended` lo marca el equipo |
| `betaNearbyPlace`, `betaShortTrail`, `betaFamilyAnswer` | Cerca de aquí, Caminatas cortas (puntos GPS en `jsonb`) y respuestas del Plan familiar (Beta, 45.10) | PK `id`, `id` y `key` |
| `arrivalPass` | Pase de llegada (Beta, sección 45.9, migración 0059): viaje, contacto de emergencia y aceptación de términos hechos antes de llegar | PK `code` (`PAS-XXXX-XXXX`); `status` (`issued`\|`used`\|`cancelled`); FK `userId → user.id` (cascade) y `entryId → visitor_entry.id` (set null); índices por `user_id` y `arrival_date` |
| `giftVoucher` | Bono de regalo (sección 45): día de escalada o noches de camping pagados de antemano | PK `code` (`HIG-XXXX-XXXX`); `kind` (`climb_day`\|`camping_night`), `amount` fijado al crear, `status` (`pending`→`paid`→`redeemed`, o `cancelled`); `createdBy → user.id` (set null); índice por `status` |
| `guideLink` | Botón extra por guía (Instagram, web, Facebook…) | FK `guideId → guide.id` (cascade); `icon` (`instagram`\|`facebook`\|`youtube`\|`tiktok`\|`linkedin`\|`web`\|`mail`\|`other`), `position` ordena los botones |
| `visitorEntry` | Un grupo que llegó al parque ("Ingresos", sección 6.c): actividad, personas, cuántos escalaron, día y hora de entrada, salida y noches (camping), tarifa del momento, total según tarifa y precio pagado | `activity` (`escalada`\|`boulder`\|`camping`, validado en la app); `registeredByUserId → user.id` (set null); CHECK `people > 0` y `climbers` entre 0 y `people`; índice por `entry_date` |
| `equipmentCategory` | Categoría de equipos editada o agregada desde el panel (sección 6.b.4, migración 0057): nombre, nombre en inglés y si sus objetos tienen talla | PK `id`, el mismo texto que guardan `equipment_item.category` y `equipment_combo_part.category` (referencia lógica, sin FK). Las categorías que trae el sitio solo tienen fila después de editarlas |
| `equipmentCombo` | Combo de equipos (sección 6.b.3): nombre, precio del combo por día, foto, detalles, `active`, `showInReservations`, `deletedAt` | CHECK `price >= 0`. Con rentas se oculta (`deletedAt`); sin rentas se borra |
| `equipmentComboPart` | Una parte del combo: un **modelo** (categoría + nombre) × cantidad, con el precio por unidad que le toca | FK `comboId → equipment_combo.id` (cascade); CHECK `quantity` 1–10 y `unit_price >= 0`. No apunta a un objeto: el modelo se compara normalizado (6.b.3) |
| `equipmentComboRental` | Una renta de combo: agrupa las rentas de sus objetos | FK `comboId → equipment_combo.id` (set null); `price` = suma de las partes; `registeredByUserId → user.id` (set null). Las filas de `equipment_item_rental` lo apuntan con `combo_rental_id` (cascade) |

**Nota de diseño importante:** `climbPost`/`campingPost`/`boulderPost`/`postReply`
usan columnas `text` para `status`/`postType`/`type` en vez de `pgEnum`. Esto es
intencional (Better Auth y Drizzle push/generate son más simples así), pero
significa que **la validez de esos valores se garantiza solo en la capa de
aplicación** (`lib/posts/shared.ts`, `lib/reservas/types.ts`), nunca en la BD.
Cualquier función que lea estas columnas debe tratarlas como `string` no
confiable y usar los type guards (`isReservationStatus`, `postStatusSchema`,
etc.) antes de usarlas como si fueran el union type — así se evita que un valor
inesperado en BD rompa el render (ver `admin-reservations-panel.tsx`).

**Índices:** `schema.ts` los declara en el tercer argumento de `pgTable`. Entre ellos:
- `postReply(post_type, post_id)` + `postReply(status)`.
- `climbPost(route_id)` + `climbPost(status)`.
- `boulderPost(boulder_name)` + `boulderPost(status)`.
- `campingPost(status)`, `reservation(status)`.
- `chatMessage(session_id)`, `session(user_id)`.
- Los 12 de `drizzle/0022_glossy_maverick.sql` (sección 22.5).

---

## 4. Autorización — cómo proteger código nuevo

Hay **dos capas independientes** y ambas son necesarias:

1. **Guardas de página** (`lib/auth/session.ts`): `requireRole(locale, roles)`
   **redirige** si no corresponde. Va en el `layout.tsx` **y también en cada
   `page.tsx`** de `/admin`, `/staff` y `/cuenta`: Next puede pedir una página
   sin volver a ejecutar su layout, así que el layout solo no basta. Llamarla
   dos veces no cuesta: `getSession` usa `cache()` de React y lee la BD una vez
   por petición. `getSession` devuelve `null` si la cuenta está bloqueada.
   Protege la navegación, no las Server Actions. Si la BD no responde, muestra
   un aviso en vez de enviar a `/login` (sección 22.13).
2. **Guardas de Server Action** (`lib/auth/guards.ts`): `getModeratorSession()`
   (admin+staff) y `getAdminSession()` (solo admin) — devuelven `null` si no
   autorizado, **sin redirigir** (una Server Action no puede redirigir al
   caller, debe devolver un resultado de error).

   ⚠️ **Regla crítica:** una Server Action exportada (`"use server"`) es un
   endpoint HTTP público independiente del árbol de componentes que la
   importa. Que solo se use desde una página protegida **no la protege**.
   Toda Server Action que lea datos sensibles o mute contenido debe empezar
   verificando `getModeratorSession()`/`getAdminSession()`. Antes de esta
   auditoría, `updatePostStatusAction`, `deletePostAction` y sus equivalentes
   en camping/boulder/replies, además de `getChatMessagesAction`, no tenían
   ninguna verificación — corregido en este refactor.

- Moderación de contenido (aprobar/ocultar/borrar publicaciones y respuestas):
  **administrador y staff** (`MODERATOR_ROLES` en `lib/auth/guards.ts`).
- Bitácora del Muro (`lib/muro/bitacora/actions.ts`, sección 18): **solo
  administrador** (`getAdminSession()`).
- Gestión de usuarios (`lib/auth/user-actions.ts`) y configuración del sitio
  (`lib/site-settings/actions.ts`): **solo administrador**.
- **Segundo paso (sección 33):** un administrador sin segundo paso activo no pasa ninguna de
  las dos capas: `requireRole` lo envía a `/segundo-paso` y `getAuthorizedSession` devuelve
  `null`. La regla vive en `needsTwoFactorSetup` (`lib/auth/two-factor-policy.ts`). Las acciones
  para activarlo (`lib/auth/two-factor-actions.ts`) usan su propia guarda, `getTeamSession`.
- **Cuándo usar `"use server"`:** solo en archivos de Server Actions que llama
  el navegador. Los archivos de lectura interna llevan `import "server-only"`.
- Contactos (listar y borrar): **solo administrador**.
- Historial del chatbot (`getChatMessagesAction`): **solo administrador**
  (puede contener datos de contacto de visitantes).

### 4.1 Navegación y portada administrativa

- `components/layout-shell.tsx` no monta el navbar público en `/admin`,
  `/staff` ni `/cuenta`. El panel administrativo usa la variante
  `panel="admin"` de `components/panel/panel-shell.tsx`, invocada desde
  `app/[locale]/admin/layout.tsx` después de `requireRole`. Muestra el mismo
  logo (`SiteLogo`, sección 4.2) y nombre del navbar público; el logo enlaza a `/` mediante
  `@/i18n/navigation` y conserva el idioma actual. `Inicio del panel` es un
  enlace distinto a `/admin`.
- `components/panel/admin-navigation.ts` es la fuente única de destinos y
  agrupaciones: Operación (reservas, equipos, guías, bitácora), Comunidad
  (publicaciones, comunidad, reseñas), Personas (usuarios, contactos), Sitio
  y comunicación (contenido, chatbot, errores) y Beta (páginas en prueba, sección 44). Lo consumen tanto el menú lateral
  (menú `Sheet` en móvil) como `components/admin/admin-home-panel.tsx`; no
  mantener una segunda lista de enlaces en la portada. La ruta legacy
  `/admin/configuracion` sigue redirigiendo a `/admin/contenido`.
- La portada `/admin` es un directorio de todas las secciones, sin contadores ni
  consultas nuevas. Las traducciones de navegación y descripciones viven en
  `messages/{es,en}.json` (`Panel.adminNav`, `Panel.home`).
- **Marco compartido (2026-12-02):** `components/panel/panel-frame.tsx` dibuja el
  logo, el menú lateral, el menú móvil y el cierre de sesión. Lo usan `/admin`
  (`panel-shell.tsx`) y `/cuenta` (`cuenta-shell.tsx`): un cambio de diseño ahí
  afecta a los dos. Solo recibe enlaces y textos; no da permisos.
- **Menú de `/cuenta`:** Inicio de mi cuenta, Mis datos (Mi perfil), Mi
  actividad (reservas, publicaciones), Explorar (reservar camping, equipos, comunidad) y Ayuda
  (contacto, política de privacidad). El layout pasa `getHiddenSections()` y el
  menú omite las secciones ocultas, que responden 404. Textos: `Cuenta.menu`,
  `Cuenta.nav` y `Nav`.
- La variante staff del `PanelShell` usa `STAFF_ITEMS` sin mezclar los enlaces
  exclusivos de admin. La navegación no sustituye las guardas de página ni
  añade permisos: las lecturas y acciones de cada subruta siguen protegidas
  como antes (sección 4). Reservas permite confirmar/cancelar solicitudes de
  camping desde la tabla compartida con admin (secciones 6 y 20); Reseñas
  solo está en admin y es de lectura analítica (sección 11.b).

### 4.2 Logo según la temporada

El administrador elige el logo en `/admin/contenido`. Se guarda en
`site_settings.season` (texto, migración `0027`, valor inicial `invierno`).
El logo se explica a los visitantes en `/nuestro-logo` (26.10, 26.11); lo que falta, en 24.14, punto 7.
Hoy la temporada solo cambia el logo; el plan para que cambien también los colores y el diseño
del sitio está en la sección 46 (sin hacer).

| Temporada | Logo | Buen momento | Menos recomendable |
|---|---|---|---|
| `invierno` | Verde | Senderismo, cascadas, lagunas | Acampar, escalar |
| `verano` | Amarillo | Acampar, ver estrellas, escalar | Caminatas que pasan por cuerpos de agua |

```
components/admin/admin-season-section.tsx
   ▼
lib/site-settings/actions.ts::setSeasonAction (solo administrador)
   ▼
lib/site-settings.ts::setSeason → updateTag
   ▼
getSiteSettings().season
   ├─ app/layout.tsx::generateMetadata → ícono de la pestaña
   └─ app/[locale]/layout.tsx → SeasonProvider → SiteLogo
        (menú, pie de página, /admin y /cuenta)
```

- **Archivos:** `public/logos/` tiene `logo-*.svg` (logo) e `icono-*.svg` (mismo
  dibujo, cuadrado, para la pestaña). `lib/site-settings/season-logo.ts` los asocia.
- **Originales:** `Logo-verde.png` y `Logo.png` siguen en R2. El sitio ya no los usa.
- **No crear `app/icon.svg`:** Next le da prioridad y la pestaña dejaría de cambiar.
- **Mostrar el logo en otro lugar:** usar `SiteLogo` (`components/site-logo.tsx`).
- **Leer la temporada:** siempre con `toSeason`; la base acepta cualquier texto.
- **Pie de página:** el logo va sobre un círculo blanco para que se distinga del fondo.
- **Si se usa otra base:** aplicar la migración `0027` **antes** de publicar el código.
  Sin la columna, `getSiteSettings()` falla y usa los valores por defecto: tarifas
  iniciales, secciones visibles y mantenimiento apagado.

---

## 5. Flujo de datos — Usuarios

```
components/admin/admin-users-panel.tsx (client)
   │ createUserAction / updateUserAction / deleteUserAction / resetUserPasswordAction
   ▼
lib/auth/user-actions.ts ("use server")
   │ getAdminSession() + zod en todas las acciones
   │ - createUserAction  → auth.api.createUser SIN headers (llamada de servidor) → devuelve la fila creada
   │ - updateUserAction  → no deja el sitio sin admin activo; bloquear también borra sus sesiones
   │ - resetUserPasswordAction → lib/auth/password-recovery.ts: contraseña temporal al azar
   │                             + mustChangePassword=true + cierra sus sesiones (sección 24.2)
   │ - deleteUserAction  → bloquea borrar administradores; desvincula sus rentas y borra la fila
   │ - removeUserTwoFactorAction → solo staff: quita el segundo paso y cierra sus sesiones (sección 33)
   ▼
Neon Postgres: tabla `user` (+ `session`/`account`/`two_factor` en cascade)
```

- ⚠️ El plugin `admin` de Better Auth solo da permisos al rol literal `"admin"`,
  que este sitio no usa. Por eso `auth.api.createUser`/`setUserPassword` con los
  headers de la petición respondían siempre FORBIDDEN (bug hasta 2026-12-02). No
  volver a pasar `headers`: así `/api/auth/admin/*` sigue cerrado por HTTP y el
  permiso lo decide `getAdminSession()`.
- El login/registro/cambio de contraseña usan `authClient` (`lib/auth-client.ts`,
  cliente de Better Auth) directamente desde `components/auth/*`, sin pasar por
  Server Actions propias, excepto el registro, los códigos por correo (sección 25)
  y el cambio de contraseña forzado
  (`lib/auth/actions.ts::completeForcedPasswordChange`).
- **Ingreso con Google (solo visitantes):** `signIn.social` desde el login y el registro; el
  registro primero guarda el consentimiento con `startGoogleSignUp`. Reglas en la sección 34.
- `proxy.ts` (middleware) es la primera línea de defensa: si la cookie de
  sesión de Better Auth no existe y la ruta empieza por `/admin`, `/staff`,
  `/cuenta` o `/cambiar-contrasena`, redirige a `/login` **antes** de que se
  renderice cualquier Server Component.
- La página ya renderizada vuelve a verificar con `requireRole` (defensa en
  profundidad: cookies pueden ser manipuladas, el middleware solo revisa que
  exista, no que sea válida).

---

## 6. Flujo de datos — Reservas

**Desde 2026-11 `/reservas` es SOLO camping** (la escalada y la renta de equipos
no requieren reserva; se eliminó el selector de escalada/muro/boulder y el CTA
`/reservas?type=escalada`).

```
app/[locale]/reservas/page.tsx (server)
   │ assertSectionVisible("reservas") + getSiteSettings().prices.camping
   │ + getCampingTentInfo() (lib/equipos/item-queries.ts)
   ▼
components/reservation-form.tsx (client)
   │ react-hook-form + zod. Campos: nombre, correo y/o teléfono (al menos uno),
   │ fecha de visita (mínimo mañana), noches (1–30), personas, carpa opcional
   │ (checkbox + cantidad), notas. Fecha de salida = calcDepartureDate(llegada, noches)
   │ solo de lectura. Resumen del pedido en vivo (calcReservationTotals usando
   │ la tarifa actual proporcionada por el servidor).
   │ submitReservationAction(input)
   ▼
lib/reservas/actions.ts ("use server")
   │ reservationSchema (zod) — fuente de verdad, no confía en el cliente:
   │   fechas ISO válidas, llegada no pasada, noches/personas acotadas,
   │   contacto con normalizeEmail/normalizePhone, tentCount <= min(carpas en
   │   inventario, personas). Recalcula salida y TOTALES en el servidor
   │   (precio de carpa leído de la BD, tarifa camping leída de site_settings;
   │   nunca se confía en un precio enviado por el cliente). Compara la tarifa
   │   mostrada por el formulario con la vigente: si cambió, no inserta y
   │   solicita revisar el nuevo total antes de volver a enviar.
   │ upsertContactFromSubmission (email y teléfono) + db.batch:
   │ insert reservation pending + privacy_consent + claim_camping_nights(id)
   │ + reservation_notification (admin y, si hay email, cliente)
   │ Neon decide disponibilidad por NOCHE, no Google Calendar (ver sección 20).
   │ processReservationJobs(id): Resend después del commit; Calendar queda inactivo (borrador)
   ▼
Neon Postgres: tabla `reservation`
   │
   ├─▶ lib/email/reservation-notifications.ts → Resend
   │     · Admin (ADMIN_NOTIFICATION_EMAIL): solo si está configurado. Si el cliente solo dejó
   │       teléfono, el correo lleva badge "SOLO TELÉFONO", aviso destacado y
   │       enlace a WhatsApp. `replyTo` = correo del cliente si existe.
   │     · Cliente: solo si dejó correo (resumen con desglose y total).
   │     · Plantillas puras es/en: lib/email/templates.ts::buildReservationEmails.
   ▲
   │ lib/reservas/queries.ts::getReservationsPage() (paginada, filtros e historial)
   │
app/[locale]/{admin,staff}/reservas/page.tsx → components/reservas/reservations-table.tsx
   (confirmar/cancelar admin y staff, con guarda en Server Action; véase sección 20)
```

- **Precios:** la única fuente de verdad de las tarifas vigentes es
  `site_settings` (`climbing_price`, `camping_price`, `parking_car_price`,
  `parking_motorcycle_price`, en COP). Los valores por defecto (8.000
  escalada/persona/día, 16.000 camping/persona/noche con la escalada incluida,
  5.000 carro y 2.000 moto por toda la estadía) están en
  `lib/site-settings/types.ts::DEFAULT_SITE_PRICES`, pero el administrador puede
  modificarlos (ver sección 6.1). `lib/reservas/pricing.ts::calcReservationTotals`
  es pura: recibe la tarifa explícitamente, la multiplica por personas y noches
  y devuelve el desglose. Al enviar se vuelve a leer la tarifa de la BD;
  `reservation.entryPricePerPersonNight` y `estimatedTotal` conservan el precio
  vigente al solicitar la reserva, y los correos usan ese mismo valor capturado,
  no la tarifa que pueda regir después. Renta de carpa:
  `getCampingTentInfo()` toma el **precio mínimo definido** entre los items
  `category="carpa"` y `maxTents` = carpas que no están en `mantenimiento`; si no
  hay precio definido se muestra/envía "por confirmar" y el total lo excluye; si
  no hay carpas la opción se oculta. No se valida disponibilidad por fecha
  de *carpas*; el aforo de personas por noche sí se controla al configurarlo
  (sección 20). La reserva sigue siendo una solicitud pendiente de confirmación.
- Columnas nuevas de `reservation` (migración `drizzle/0017_lying_blindfold.sql`,
  aditiva): `nights`, `contactEmail`, `contactPhone`, `tentCount`,
  `entryPricePerPersonNight`, `tentPricePerNight` (snapshot; null = por
  confirmar), `estimatedTotal`. `contactInfo` (legacy NOT NULL) = `email ?? phone`;
  `mayStayExtra` queda en `false` (ya no se pregunta). Filas históricas tienen
  esas columnas en null y pueden ser de tipo `muro`/`boulder`.
- Migración 0017 aplicada a Neon en la solicitud anterior del usuario (2026-11).
- Botones de acceso a `/reservas` (respetan `siteSettings.hideReservas`): navbar
  (botón naranja `Nav.cta`, reemplazó a "Planifica tu visita"), hero del Inicio,
  hero y CTA final de `/camping`, y footer.
- `lib/reservas/types.ts` centraliza `RESERVATION_TYPES` (se conservan `muro` y
  `boulder` solo para filas antiguas) y `RESERVATION_STATUSES` — es el único lugar
  que hay que tocar si se agrega un nuevo tipo de reserva o estado.
- `staff/reservas` ya comparte el panel real de admin. `cuenta/reservas`
  consulta `getMyReservations` por contacto; permanece limitada a lectura.

### 6.1 Tarifas de ingreso y parqueadero editables (2026-11; parqueadero 2026-12-06)

```
app/[locale]/admin/contenido/page.tsx → getSiteSettings()
   ▼
components/admin/admin-content-panel.tsx → admin-prices-section.tsx (client)
   │ setSitePricesAction({ climbing, camping, parkingCar, parkingMotorcycle })  [solo administrador]
   ▼
lib/site-settings/actions.ts (getSession + zod: COP enteros 0..1.000.000)
   │ lib/site-settings.ts::setSitePrices (upsert que no altera los flags hide*)
   ▼
Neon: site_settings (fila id="default", climbing_price, camping_price,
                     parking_car_price, parking_motorcycle_price)
    │ updateTag("site-settings")
   ▼
getSiteSettings() → /escalada, /reservas, /tarifas, /visita, preguntas frecuentes,
                    submitReservationAction, /api/chat y /admin/contenido
```

- **Parqueadero (migración `0036_parqueadero_editable`, 2026-12-06):** se cobra **una sola
  vez por toda la estadía**, por vehículo. Las dos columnas se leen en una consulta aparte
  (`readParkingPrices`): sin la migración, el sitio muestra 5.000 y 2.000 y el resto de los
  ajustes no cambia, pero **guardar tarifas en el panel falla** hasta aplicarla (escribe las
  cuatro columnas a la vez). `lib/parking.ts` se eliminó.
- **El camping incluye la escalada** (dueño, 2026-12-06): quien escala de día y acampa en la
  noche paga solo el camping. Lo dicen `/tarifas`, los términos (fecha 6 de diciembre de 2026),
  la memoria del chatbot y `rateRule` de `/api/chat`. `calcReservationTotals` nunca sumó la
  escalada, así que el cálculo de reservas no cambió.

- `/admin/configuracion` redirige a `/admin/contenido`; los precios se editan
  ahí, **solo admin**, no en el panel staff ni desde el navegador público.
  La Server Action verifica la sesión y los límites aunque se la llame sin UI.
- La fila antigua conserva flags de visibilidad y modo mantenimiento; las nuevas
  columnas son aditivas, `NOT NULL` con defaults 8000/16000.
  `drizzle/0019_worthless_hobgoblin.sql` aplicada a Neon en 2026-11 a petición
  del usuario: se ejecutaron exclusivamente los dos `ALTER TABLE ... ADD COLUMN`
  de la migración en una transacción. Verificación posterior: ambas columnas
  `NOT NULL`, con defaults 8000/16000, y la fila `id="default"` conserva ambos
  valores.
- `/escalada` y `/reservas` son rutas dinámicas; leen las tarifas cacheadas
  (`getSiteSettings`, tag `site-settings`) y se invalidan al editar. Las
  traducciones `messages/es.json` / `en.json` contienen textos y unidades,
  **no números de tarifa**. `/reservas` pasa `prices.camping` al formulario;
  el servidor rechaza un envío si cambió respecto al precio mostrado y recalcula
  el importe con la tarifa nueva, sin confiar en el navegador.
- Si falla la lectura de BD (p. ej., por interrupción de conexión),
  `getSiteSettings()` devuelve defaults temporalmente **sin cachear el fallback**
  para que la lectura normal se recupere al estar disponible el esquema.
- `lib/email/templates.ts::buildReservationEmails` usa la tarifa histórica
  capturada en la reserva, no una constante ni el precio actualizado después.
  La renta de carpa sigue teniendo precio propio en `equipment_item.price`.
- `public/Memoria_Camping_El_Higueron*.md` ya no contiene cifras para ingreso
  escalada/camping; `/api/chat` inserta ambas tarifas actuales de
  `getSiteSettings()` en las instrucciones del sistema por cada consulta. La
  memoria en archivo se sigue cacheando; **nunca cachear en ella los precios**.

**Verificación para publicación (2026-11):** comparadas las columnas de las
22 tablas declaradas por Drizzle contra Neon (`information_schema.columns`),
sin tablas ni columnas faltantes; confirmados por lectura `climbing_price=8000`
y `camping_price=16000` en la fila `default`. `next.config.mjs` ya no usa
`typescript.ignoreBuildErrors`: `pnpm build` valida TypeScript y compila con
la BD sincronizada. `pnpm exec tsc --noEmit`, pruebas puras de tarifas/correos y
`pnpm lint` pasan (lint conserva warnings ajenos a tarifas). En servidor local
con `next start`, `/es` y `/en` de escalada/reservas devuelven HTTP 200 con sus
tarifas; `/es/admin/contenido` sin sesión redirige al login.

En Vercel (Production y, si se usa, Preview) configurar según `.env.example`:
`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` y
`NEXT_PUBLIC_APP_URL` con el dominio real, `RESEND_API_KEY` + dominio remitente
verificado y `ADMIN_NOTIFICATION_EMAIL` para que lleguen los avisos; para
imágenes `R2_PUBLIC_URL` (también al construir `next/image`) y
`NEXT_PUBLIC_R2_PUBLIC_URL` con **el mismo host**. `OPENAI_API_KEY` es necesaria
si el chatbot debe responder. Las claves locales no indican qué secretos hay
configurados en Vercel: comprobar allí antes del despliegue. No se envían
emails de prueba reales ni se modifica la configuración remota desde este repo.

---

## 7. Flujo de datos — Comentarios y publicaciones (Muro / Camping / Boulder)

Hay dos conceptos relacionados pero distintos:
- **Publicación** ("post"): reseña con calificación de 1-5 estrellas, enviada
  desde la página de una ruta/experiencia (`climbPost`, `campingPost`,
  `boulderPost`).
- **Respuesta/comentario** ("reply"): comentario sin calificación, enviado como
  respuesta a una publicación concreta (`postReply`, compartida entre las 3
  familias vía `postType` + `postId`).

```
components/muro/ascent-form.tsx (o camping-post-form / boulder-post-form)
   │ submit*PostAction(data)     [público, sin auth — cualquier visitante puede publicar]
   ▼
lib/{muro,camping,boulder}/post-actions.ts ("use server")
   │ zod (lib/posts/shared.ts: experiencePostFields + refineExperiencePost):
   │   fecha real y no futura (hora de Colombia), ruta/problema existente,
   │   fotos y video SOLO de la cuenta de Cloudinary del sitio
   │ db.insert(*Post) con status="pending"; correos con after() tras responder
   ▼
Neon Postgres: climbPost / campingPost / boulderPost
   ▲
    │ lib/posts/public-feed.ts::get*Feed() (20 por página, sección 41.5)
    │   WHERE status != 'hidden'   (pendientes SÍ se muestran públicamente hoy;
    │   solo lo "hidden" se oculta — comportamiento intencional existente)
   ▼
components/{muro,camping,boulder}/*-publications.tsx (Server Component, noStore())
    │ + components/posts/feed-pages.tsx (arma cada página; "Ver más" la pide con loadFeedAction)
   │ + lib/replies/reply-queries.ts::getPublicRepliesByPosts(postType, postIds)
   │   (una sola query SQL con `inArray` + `eq(postType)`, no trae toda la tabla;
   │   devuelve PublicReply: NUNCA incluye contactInfo)
   ▼
components/posts/post-reply-section.tsx (client)
   │ submitReplyAction(data)     [público, sin auth]
   ▼
lib/replies/reply-actions.ts ("use server")
   │ isReplyablePost(): el post debe existir y no estar oculto
   ▼
postReply
```

**Notificaciones por email (Resend, añadido 2026-11):** tras el `db.insert` exitoso
de cada `submit*PostAction` (muro, camping, boulder, equipos, comunidad) y de
`submitReplyAction` se envían emails. Nunca lanzan ni bloquean la acción: sin
`RESEND_API_KEY` o si Resend falla, se loguea y el post/respuesta queda guardado.
Remitente `El Higuerón <notificaciones@elhigueron.xyz>`; idioma es/en según el campo
opcional `locale` que envían los formularios (`useLocale()`, default `es`).

Capas (`lib/email/`):
- `resend.ts`: cliente perezoso, `sendEmail` (no lanza), `getAdminNotificationEmail`
  (`ADMIN_NOTIFICATION_EMAIL`, sin destino personal predeterminado), `getSiteUrl`.
- `templates.ts`: plantillas **puras** (sin BD ni next-intl) `buildPostEmails` y
  `buildReplyEmails`. Todo texto del visitante se escapa; solo se enlazan URLs http(s).
- `labels.ts`: resuelve etiquetas con `getTranslations` reutilizando los JSON
  (`PostCategories.*`, `MuroRoute.*.routeName`, `BoulderRoute.*.name`, `Comunidad.*`).
- `post-notifications.ts` / `reply-notifications.ts`: orquestan datos + envío.

**Posts:** aviso al admin cuando `ADMIN_NOTIFICATION_EMAIL` está configurado
(con `replyTo` = email del visitante si lo dejó) y
copia al visitante solo si `contactInfo` es un email válido (`normalizeEmail`). El
mensaje cambia según el tipo:

| Tipo | Admin | Visitante |
|---|---|---|
| `incident` | Asunto `[URGENTE/ALERTA · urgencia]` (URGENTE solo high/critical), banda de color por urgencia | Gracias por avisar, el equipo lo revisará |
| `review` (y equipos) | Nueva reseña + estrellas | Gracias por tu experiencia |
| `tip` | Nuevo tip técnico | Gracias por tu consejo |
| `question` | Nueva pregunta (responder escribiéndole) | Te avisaremos cuando alguien responda |
| plan (comunidad) | Actividad, fecha, lugar, nivel, personas | Tu plan fue publicado |

Extras en todos: ruta(s)/problema(s) etiquetados, calificación (solo reseñas), links a
fotos/video/URL social y botón al panel (`/admin/publicaciones`, o `/admin/comunidad`).

**Respuestas (`postReply`):** `reply-notifications.ts` busca el post original según
`postType` (`findOriginalPost`) y envía: aviso al admin (con contacto de quien responde),
aviso al **autor del post** si su contacto es email y distinto del de quien responde (nunca
se le revela el contacto de quien responde) y copia a quien responde si dejó email. Si el
post original ya no existe, solo se omite el contexto.

**Límite de envíos:** por IP y por correo/teléfono (sección 23). Captcha aplazado: sección 23.1.
Las reservas de camping también envían emails (sección 6) y tienen su propio límite.

Moderación (solo administrador/staff, ver sección 4):

```
components/admin/admin-posts-panel.tsx
   │ update*PostStatusAction(id, status) / delete*PostAction(id)
   │ updateReplyStatusAction(id, status) / deleteReplyAction(id)
   ▼
lib/{muro,camping,boulder}/post-actions.ts y lib/replies/reply-actions.ts
   │ getModeratorSession() → si null, aborta (ver sección 4)
   │ zod postStatusSchema valida el status recibido
   ▼
Neon Postgres → updateTag("public-reviews") al moderar una publicación, refresh() en las
                respuestas (sección 41.6)
```

**Vocabulario compartido:** `lib/posts/shared.ts` define `POST_STATUSES`,
`POST_TYPES` y los schemas zod reutilizados por las 3 familias de posts y por
replies. Si se agrega una 4ª familia de contenido moderable, debe usar este
archivo en vez de redefinir su propio enum de status.

**Categorías de publicación (`category` + `urgencyLevel`, añadido 2026-09):**
Las 3 tablas de posts (`climbPost`/`campingPost`/`boulderPost`) tienen además
`category` (`text`, default `"review"`) y `urgencyLevel` (`text`, nullable).
`lib/posts/shared.ts` centraliza:
- `POST_CATEGORIES` = `incident | review | tip | question` — se elige en el
  formulario público (`components/posts/post-category-field.tsx`, reutilizado
  por `ascent-form.tsx`, `camping-post-form.tsx` y `boulder-post-form.tsx`).
  ⚠️ **Cambio 2026-09:** existía una 5ª categoría, `"suggestion"`, con su
  propio botón en el selector. Se fusionó dentro de `"review"` (reseña y
  sugerencia son la misma retroalimentación del visitante — el formulario de
  reseña ahora invita explícitamente a incluir sugerencias de mejora en el
  comentario) y se eliminó el botón. Como `category` es una columna `text`
  sin `CHECK` (ver nota de diseño arriba), cualquier fila antigua que ya
  tenga `category = "suggestion"` sigue en la base de datos; para no
  romper su renderizado, `lib/posts/shared.ts::normalizePostCategory(value)`
  es la única forma correcta de leer `category` desde la BD — mapea
  `"suggestion"` (y cualquier valor inesperado) a `"review"`. Se usa en los
  4 Server Components de publicaciones (`route-publications.tsx`,
  `camping-publications.tsx`, `boulder-publications.tsx`,
  `boulder-block-publications.tsx`) y en `admin-posts-panel.tsx`, en vez del
  cast `as PostCategory` que había antes. Los formularios y el zod del
  servidor (`postCategorySchema`) ya no aceptan `"suggestion"` como valor de
  entrada nuevo.
- `CATEGORY_REQUIRES_RATING` (`"review"`) y `CATEGORY_REQUIRES_URGENCY`
  (`"incident"`) — solo esas categorías muestran/exigen, respectivamente, el
  selector de estrellas o el selector de urgencia (`UrgencyLevelField`); el
  resto guarda `rating = 0` y `urgencyLevel = null`. La validación condicional
  vive tanto en el zod del cliente (cada formulario) como en el zod del
  servidor (`lib/{muro,camping,boulder}/post-actions.ts`, vía `superRefine`) —
  nunca confiar solo en el cliente.
- `URGENCY_LEVELS` (`low | medium | high | critical`) + `URGENCY_RANK` — usado
  para ordenar los incidentes de mayor a menor urgencia.

**Feed público con prioridad de incidentes:** `components/posts/post-feed.tsx`
(`PostFeed`, client component) es el listado compartido por
`route-publications.tsx`, `camping-publications.tsx`, `boulder-publications.tsx`
y `boulder-block-publications.tsx`. Cada Server Component sigue haciendo el
fetch (`getApproved*`) y arma un array de `FeedPost` (con `meta`/`media`/
`replies` ya renderizados como JSX) que le pasa a `PostFeed`. `PostFeed`
agrega tabs de filtro por categoría y, en la vista "todas", ordena los
incidentes primero (por `URGENCY_RANK`) manteniendo el resto en el orden que
ya trae la query (`createdAt desc`). `admin-posts-panel.tsx` aplica la misma
lógica de orden (`sortPostsByPriority`) y muestra un badge de
categoría/urgencia junto al badge de estado, para que administración y staff
vean los reportes urgentes primero.

**Filtro por categoría en el panel de administración (añadido 2026-09):**
`admin-posts-panel.tsx` reutiliza el mismo vocabulario (`PostCategories` en
`messages/*.json`) que el feed público para exponer el mismo filtrado en el
panel de moderación:
- El hook interno `useCategoryFilter(posts)` calcula conteos por categoría
  (normalizando con `normalizePostCategory`) y filtra + ordena por prioridad
  (`sortPostsByPriority`) según la categoría activa. Se usa igual en las 3
  listas (`MuroPostsList`/`CampingPostsList`/`BoulderPostsList`).
- `CategoryFilterBar` (chips "Todas/Incidente/Reseña/Tip/Pregunta" con
  conteo) se renderiza arriba de cada lista, igual que en `PostFeed`.
- Cada `TabsTrigger` de nivel superior (Muro/Camping/Boulder) muestra además
  un `IncidentCountBadge` (ícono de alerta + número) cuando esa familia tiene
  incidentes pendientes de revisar, para que el admin note prioridad sin
  necesidad de abrir la pestaña.
- No hubo cambios de esquema ni de Server Actions: es solo UI/filtrado en el
  cliente sobre datos que ya llegaban con `category`/`urgencyLevel`.

**Recomendaciones de rutas/bloques por dificultad (añadido 2026-09):** cada
página de detalle de una ruta del Muro (`/muro/[routeId]`) y de un bloque de
Boulder (`/boulder/[boulderId]`) muestra, **debajo de las publicaciones y
antes del formulario de registro**, un bloque de hasta 3 categorías de
sugerencias — "nivel similar", "sube de nivel" (progresión) y "para
descansar" (relax) — calculadas en el servidor a partir del grado de
dificultad, sin ningún dato de usuario:

- **Muro** (`lib/muro/route-recommendations.ts` +
  `components/muro/route-recommendations.tsx`): parsea el grado YDS de cada
  `MuroRouteMeta.level` (`parseGradeRank`, letra a/b/c/d como fracción del
  tier) y agrupa por tier entero. Rutas con `subLevels` (`MBS14`, `MBS15`)
  usan el más fácil de sus sub-niveles para compararse (`getEffectiveRank`).
  Las rutas `level: "Proyecto"` (`MBS03`, `MBS06`) no tienen grado numérico:
  se tratan como el tier más difícil pero indefinido — solo hacen match
  "similar" entre sí, y son la sugerencia de "progresión" para quien esté en
  la ruta numerada más difícil (`5.13a`). `getRouteRecommendations(routeId)`
  se llama desde `RoutePageLayout` (`RouteRecommendations` justo después de
  `RoutePublications`).
- **Boulder** (`lib/boulder/boulder-recommendations.ts` +
  `components/boulder/boulder-recommendations.tsx`): a diferencia de una
  ruta del Muro, un bloque de boulder (`BoulderMeta`) agrupa varios
  problemas que pueden tener grados V distintos (ej. `BLDR04` tiene
  V4/V6/V8), así que no hay un solo grado por bloque sino un **rango**
  (`getBoulderGradeRange` = mín/máx de los V-grades parseables de sus
  `problems`, vía `parseVGrade`). "Similar" = otros bloques cuyo rango se
  solapa con el actual; "progresión" = bloques cuyo mínimo está por encima
  del máximo actual (el más cercano primero); "relax" = bloques cuyo máximo
  está por debajo del mínimo actual. Se llama desde `BoulderPageLayout`
  (`BoulderRecommendations` dentro de la misma columna que
  `BoulderBlockPublications`, justo debajo).
- **Sin historial de usuario:** no existe ninguna tabla que vincule un
  usuario/sesión con ascensos completados (las publicaciones son anónimas,
  ver sección 7). Ambas funciones (`getRouteRecommendations`/
  `getBoulderRecommendations`) aceptan un parámetro opcional
  `completedRouteIds`/`completedBoulderIds` que, si se pasa, empuja esos ids
  al final de cada categoría en vez de excluirlos — la firma queda lista
  para una futura función de historial, pero **ningún caller la usa hoy**.
  Implementar esa personalización real requeriría relacionar `user`/sesión
  con ascensos, lo cual es un cambio de flujo de Usuarios/Reservas que debe
  decidirse explícitamente antes de tocarlo (ver directiva en `AGENTS.md`).
- Sin cambios de esquema ni de Server Actions: toda la lógica es derivada en
  memoria de `MURO_ROUTES`/`BOULDERS` (datos estáticos en `lib/`), no de la
  base de datos.

**Vista agregada de publicaciones del muro + selector multi-ruta (añadido
2026-09):** hasta ahora cada publicación de `climbPost` estaba atada a
exactamente una ruta (`routeId`, `NOT NULL`), y la única forma de ver
publicaciones era entrar a la página de esa ruta específica
(`/muro/[routeId]`). Se agregó una vista agregada en la página principal
`/muro` que muestra **todas** las publicaciones de las 15 rutas en un solo
lugar, con filtro por tipo (igual que en cada ruta) y además filtro por
ruta, e indica en cada publicación a qué ruta(s) pertenece (con link directo
a esa ruta). Esto requirió permitir que una publicación pueda etiquetar
0, 1 o varias rutas a la vez:

- **Esquema:** `climbPost` ganó una columna nueva `routeIds` (`text[]`,
  nullable). La columna `routeId` (legacy, `NOT NULL`) se conserva por
  compatibilidad: sigue guardando la primera ruta seleccionada (o `""` si
  el visitante no marcó ninguna), pero **ya no es la fuente de verdad** — es
  `routeIds` quien guarda el conjunto completo. Cualquier código nuevo que
  necesite saber a qué rutas pertenece un post debe usar `routeIds` con
  fallback a `[routeId]` si `routeIds` es null (ver
  `getMuroFeed` y `muroFeedPage` para el patrón). Los
  valores son ids de `MURO_ROUTES`, opcionalmente con sufijo `-<subLevel>`
  (ej. `"MBS14-5.9"`) para las rutas con niveles (`MBS14`, `MBS15`).
  - ⚠️ La migración se generó con `pnpm db:generate` pero `pnpm db:migrate`
    falló en este entorno porque el migrador de `drizzle-kit` usa un driver
    por websocket que requiere el paquete `ws` (no instalado). Se aplicó con
    `pnpm db:push` en su lugar (mismo resultado para este cambio aditivo de
    una sola columna). Si se necesita `db:migrate` en el futuro, instalar
    `ws` como dependencia de desarrollo.
- **Formulario (`components/muro/ascent-form.tsx`):** el campo de ruta pasó
  de un `<Select>` de una sola ruta obligatoria a un multi-select opcional
  (`routeIds: string[]`, puede quedar vacío = "comentario general"). La UI es
  un dropdown (`components/posts/multi-select-popover.tsx`, Popover + Command
  con checkboxes) donde el visitante puede marcar varias rutas sin que la
  lista se cierre en cada clic; al cerrarla, las rutas elegidas quedan como
  chips removibles debajo. Este mismo componente se reutiliza para el filtro
  por ruta en la vista agregada.
  - Cuando el formulario se usa dentro de una página de ruta específica
    (`RoutePageLayout` → `/muro/[routeId]`), se le pasa
    `defaultRouteIds={[routeId]}` para preseleccionar esa ruta (el visitante
    puede añadir más o quitarla). En la página agregada `/muro` se usa sin
    `defaultRouteIds` (arranca vacío).
  - `lib/muro/routes.ts::getMuroRouteOptions()` centraliza la lista de
    valores seleccionables (una entrada por ruta, o por sub-nivel en
    `MBS14`/`MBS15`); `getRouteBaseId`/`getRouteSubLevel` separan el id base
    del sufijo de sub-nivel para volver a armar links/traducciones.
- **Validación (`lib/muro/post-actions.ts`):** `submitSchema.routeIds` es un
  array opcional (`.default([])`, máx. 20). Al insertar, `routeId` (legacy)
  se rellena con `routeIds[0] ?? ""` y `routeIds` se guarda completo (o
  `null` si el array quedó vacío).
- **Queries (`lib/posts/public-feed.ts::getMuroFeed`):** el filtro por ruta hace
  `EXISTS (SELECT 1 FROM unnest(route_ids) ...)` además del match legacy sobre
  `route_id`, para que una ruta siga mostrando tanto posts viejos (un solo
  `routeId`) como nuevos (con varias `routeIds`). Sin ids trae la vista agregada.
- **Vista agregada (`components/muro/all-routes-publications.tsx` +
  `app/[locale]/muro/page.tsx`):** sigue el mismo patrón que ya usaban
  `/boulder` y `/camping` (sección con `<PostFeed>` a la izquierda y el
  formulario a la derecha), pero es la primera en pasarle a `<PostFeed>` las
  nuevas props opcionales `routeFilters`/`routeFilterLabel`/
  `routeFilterPlaceholder`. El filtro por ruta lo resuelve la base (41.5). Cada publicación
  muestra un link (`next-intl` `<Link>`) por cada ruta etiquetada hacia
  `/muro/<baseId>`; si no tiene ninguna, muestra la etiqueta
  "Comentario general" (`Muro.posts.noRoute`).
  - `components/posts/post-feed.tsx` (compartido por muro/camping/boulder)
    ganó ese segundo filtro de forma **opt-in**: si el caller no pasa
    `routeFilters`, el comportamiento es idéntico al de antes (camping no lo
    usa). Cuando sí se pasa, se renderiza el mismo `MultiSelectPopover`
    arriba de los tabs de categoría, y el filtrado es por intersección de
    conjuntos (`post.routeIds` ∩ rutas activas). Boulder reutiliza este mismo
    mecanismo (ver más abajo).
- **Panel de administración:** `admin-posts-panel.tsx` muestra ahora todas
  las rutas etiquetadas de un post de muro (`formatPostRoutes`, con fallback
  a `routeId` legacy y a "Sin ruta específica" si no hay ninguna), en vez de
  solo `post.routeId`.

**Lo mismo para boulder — vista agregada en /boulder + selector multi-problema
(añadido 2026-09):** aplica el mismo patrón que en muro, con una diferencia
importante de punto de partida: `boulderPost` **nunca tuvo una lista fija**
de bloques/problemas — `boulderName`/`routeName` siempre fueron campos de
texto libre que el visitante escribía a mano (a diferencia de `climbPost`,
que siempre tuvo `routeId` como id válido de `MURO_ROUTES`). Por eso este
cambio no es 100% sin pérdida hacia atrás:

- **Esquema:** `boulderPost` ganó `problemIds` (`text[]`, nullable), con
  valores tipo `"BLDR01-PP01"` (`boulderId-problemId`, ids de `BOULDERS` en
  `lib/boulder/boulders.ts`). `boulderName`/`routeName` (legacy, `NOT NULL`)
  se conservan: para filas nuevas ahora guardan los ids crudos del primer
  problema etiquetado (`"BLDR01"` / `"PP01"`, no el texto libre de antes), o
  `""` si no se etiquetó ninguno. **Las filas anteriores a este cambio siguen
  con texto libre** (ej. `boulderName = "El Higuerón"`) que no necesariamente
  coincide con ningún id real de `BOULDERS` — esas filas antiguas no se
  pueden filtrar/enlazar por bloque de forma confiable, pero **sí siguen
  apareciendo** en la vista agregada (como comentario sin bloque enlazable,
  mostrando su texto libre original tal cual).
- **Formulario (`components/boulder/boulder-post-form.tsx`):** los dos
  `Input` de texto libre (`boulderName`, `routeName`) fueron reemplazados por
  un único `MultiSelectPopover` (`problemIds: string[]`, opcional) con todas
  las combinaciones bloque+problema (`lib/boulder/boulders.ts::
  getBoulderProblemOptions()`). Las etiquetas se resuelven con
  `useTranslations("BoulderRoute")` (`${boulderId}.name` +
  `${boulderId}.problems[index].name`, igual que ya hacía
  `boulder-page-layout.tsx`). `getBoulderBaseId`/`getBoulderProblemId`
  separan el id de bloque del id de problema.
  - En la página de un bloque específico (`BoulderPageLayout` →
    `/boulder/[boulderId]`) el formulario **no preselecciona nada**
    (a diferencia de muro): un bloque puede tener varios problemas y no hay
    un default obvio, así que se deja vacío y el visitante elige libremente
    de la lista completa (puede etiquetar problemas de otros bloques
    también). El prop `defaultProblemIds` existe para paridad de API con
    `AscentForm` pero hoy ningún caller lo usa.
- **Validación (`lib/boulder/post-actions.ts`):** `submitSchema.problemIds`
  es un array opcional (`.default([])`, máx. 20); `boulderName`/`routeName`
  se derivan de `problemIds[0]` vía `getBoulderBaseId`/`getBoulderProblemId`.
- **Queries (`lib/posts/public-feed.ts::getBoulderFeed`):** un bloque se busca por
  `boulderName = boulderId` (filas nuevas) o `EXISTS (SELECT 1 FROM
  unnest(problem_ids) ...)`, nunca por el nombre *traducido*. Sin ids trae la vista
  agregada.
- **Vistas:**
  - `boulder-block-publications.tsx` (página de un bloque) y
    `boulder-publications.tsx` (vista agregada en `/boulder`, ahora con
    `routeFilters` por bloque + link a `/boulder/<boulderId>` por cada
    problema etiquetado) resuelven las etiquetas vía `BoulderRoute` y
    solo enlazan bloques que existen en `BOULDERS`; cualquier valor que no
    matchee (texto libre antiguo) se muestra como texto plano no enlazable.
  - `BoulderPageLayout`/`BoulderBlockPublications` pasan `boulderId` en vez
    de `boulderName` (el nombre traducido ya no se usa como parámetro de
    query, solo para mostrar el hero de la página).
- **Panel de administración:** `admin-posts-panel.tsx` gana
  `formatPostProblems`, mismo patrón que `formatPostRoutes` en muro.

**Renombre de ids de bloque `HIG0X` → `BLDR0X` (añadido 2026-09):** los 4
bloques de boulder cambiaron de id, ej. `/boulder/HIG01` → `/boulder/BLDR01`.
Cambió: las carpetas de ruta (`app/[locale]/boulder/HIG0X` →
`.../BLDR0X`, con su `page.tsx` pasando `boulderId="BLDR0X"`), los ids en
`BOULDERS` (`lib/boulder/boulders.ts`, incluyendo el tipo `` `BLDR${string}` ``
y las claves de traducción `BoulderRoute.HIG0X` →
`BoulderRoute.BLDR0X` en `messages/es.json`/`en.json`. La tabla `boulder_post`
estaba vacía al hacer este cambio, así que no hubo que migrar datos; si en el
futuro ya existen filas con `problemIds`/`boulderName` en formato `"HIG0X"`,
habría que actualizarlas a mano (`UPDATE boulder_post SET ...`) para que
sigan enlazando correctamente.

---

## 6.b Flujo de datos — Inventario y rentas de equipos (actualizado 2026-11)

Sistema de inventario para equipo rentable (cascos, arneses, crash pads, pies
de gato, botas, carpas...). El **modelo legacy de catálogo** (`equipment`,
`equipment_variant`, `equipment_rental`) se **eliminó** en 2026-11: se quitaron
las tablas (migración `0014_military_venom.sql`), el código legacy
(`lib/equipos/queries.ts`, las acciones de catálogo/renta de
`lib/equipos/actions.ts`, `scripts/seed-equipment.ts`) y la página pública se
reescribió sobre el nuevo modelo de objetos individuales.

### 6.b.1 Modelo de items individuales (añadido 2026-11 — nuevo modelo)

El panel de administración/staff ahora gestiona **objetos físicos individuales**
en vez del catálogo con cantidades. Cada fila es un objeto real con su propio
ID secuencial `001, 002, …` (editable desde el formulario; si se deja vacío al
crear se autoasigna `max+1`) y su estado propio.

**Esquema nuevo (`lib/db/schema.ts`):**
- `equipmentItem` (tabla `equipment_item`): un objeto físico. `seq` entero
  único (el ID visible es `String(seq).padStart(3, "0")` → `001`, `002`, …),
  `name`, `category` (el `id` de una categoría, 6.b.4), `talla`
  (solo en categorías con tallas), `price` (entero, COP por día, nullable —
  precio no definido aún), `imageUrl`, `status`
  (`disponible|rentado|mantenimiento`). El `status` se mantiene en sync desde
  las acciones de renta/devolución/mantenimiento.
- `equipmentItemRental` (tabla `equipment_item_rental`): historial de
  movimientos. `itemId` (FK cascade), `rentedAt` (fecha ISO `YYYY-MM-DD`),
  `returnedAt` (null = renta activa), `price` (precio por día al rentar),
  `registeredByUserId`.
- `equipmentItemRental.listPrice` y `comboRentalId` (añadidos 2026-12-07, migración
  `0042_combos_equipos.sql`): en una renta de combo, `price` es la parte del precio del
  combo que le tocó al objeto y `listPrice` su precio propio ese día (para medir el
  descuento); `comboRentalId` apunta a `equipment_combo_rental`. En rentas sueltas
  ambos son null (6.b.3).
- `equipmentItem.deletedAt`: objeto eliminado que conserva sus rentas (22.11).
- `equipmentItem.details` (añadido 2026-12-07, migración `0040_detalles_equipos.sql`):
  texto libre nullable con información que se debe tener siempre en cuenta
  (ej. las medidas de una carpa para el colchón). Solo se ve en el panel
  admin/staff (no en la página pública). Tope `ITEM_DETAILS_MAX_LENGTH = 5000`
  (`lib/equipos/types.ts`), compartido por el `<Textarea maxLength>` y el zod de
  `item-actions.ts`. En el formulario va debajo de la foto y el cuadro crece con
  el texto (`field-sizing: content` del `Textarea` de shadcn); en la lista se
  muestra bajo el nombre recortado a 3 líneas (texto completo en el `title`).

**Estados (por item):** `disponible` (En inventario) → `rentado` (lo tiene el
cliente) → de vuelta a `disponible` al devolverlo; `mantenimiento` (fuera de
inventario, p. ej. limpieza) se marca manualmente.

**Acciones** (`lib/equipos/item-actions.ts`, todas verifican
`getModeratorSession()`): `createEquipmentItemAction` (acepta `seq` opcional;
si no viene calcula `seq = max+1` y valida que no esté en uso),
`updateEquipmentItemAction` (puede cambiar el `seq`, validando unicidad),
`deleteEquipmentItemAction` (rechaza objetos rentados; ver 22.11),
`setEquipmentItemMaintenanceAction`, `createEquipmentItemRentalAction` (solo
items `disponible`), `markEquipmentItemRentalReturnedAction`,
`cancelEquipmentItemRentalAction`. Las cuatro cambian el estado en **una sola
sentencia SQL** (CTE o `UPDATE` condicional): no se puede rentar dos veces el
mismo objeto ni liberar uno que ya se volvió a rentar (sección 22.3). La subida de imagen reutiliza
`uploadEquipmentImageAction` (`lib/equipos/actions.ts` — ese archivo ahora solo
contiene esta Server Action de subida de imagen; el resto de acciones legacy se
eliminó).

**Queries** (`lib/equipos/item-queries.ts`): `getAllEquipmentItems()` (con
`code` y `price`), `getAllEquipmentItemRentals()` (join al item para el
historial) y `getEquipmentCategoryPriceRanges()` (min/max de precio por
categoría, solo items con precio definido — usado por la página pública).

**Panel** (`components/admin/admin-equipment-panel.tsx`): 3 tabs. Desde
2026-12-07 las antiguas pestañas Inventario y Rentas están **fusionadas** en una
sola, **Inventario** (pestaña por defecto): arriba el botón grande "Agregar
renta" (acción diaria, verde sólido) y el pequeño "Agregar objeto" (verde claro,
uso raro, para no confundirlos); luego "Rentas activas" (marcar devuelto /
cancelar) y "Estado del inventario", donde cada objeto se pone en
mantenimiento/disponible, se edita o se elimina (doble confirmación). La key
`Panel.equipment.tabs.rentals` se eliminó. El botón pequeño "Categorías" junto a "Estado del inventario" abre los ajustes de 6.b.4. Las otras pestañas: Historial (agrupado por
día con foto y detalles) y Datos (`components/admin/equipment-data-dashboard.tsx` +
`lib/equipos/analytics.ts`, dashboard analítico con filtros por fecha/múltiples categorías/equipo/estado,
KPIs, evolución histórica mensual, comparativa por categoría y día de semana,
ranking de equipos más y menos rentados —incluyendo 0 rentas— con foto del objeto, meses más/menos
viables y exportación CSV). "Agregar renta" muestra una lista con buscador,
filtros y foto de cada objeto (22.11).

**Convención de nombre (2026-11):** `equipmentItem.name` guarda **solo el
modelo** (ej. `"Sportiva Nago"`, `"Black Diamond Azul"`), sin la categoría. La
UI del panel muestra el nombre visible como **"Categoría + Nombre"** (ej.
`"Gatos Sportiva Nago"`, `"Arnés Black Diamond Azul"`) mediante el helper
`combinedName()` y ya **no muestra la categoría como campo separado**. Los
nombres existentes se normalizaron el 2026-11 para quitar el prefijo de
categoría duplicado que tenían antes.

### 6.b.2 Página pública `/equipos` (reescrita 2026-11)

La página pública ya no lee el catálogo legacy. Desde 2026-12-17 las tarjetas salen
del inventario del panel: `getPublicEquipmentItems()` (`lib/equipos/item-queries.ts`)
lee los objetos y `buildPublicCatalog()` (`lib/equipos/public-catalog.ts`, función
pura, pruebas en `public-catalog.test.ts`) arma **una tarjeta por categoría que tenga
al menos un objeto fuera de mantenimiento**. Una categoría sin objetos, o con todos en
mantenimiento, no aparece. Los nombres y el orden son los de `getEquipmentCategories()`
(6.b.4), así que una categoría agregada en el panel sale sola. `otros` no se muestra
(decisión del dueño), salvo como parte de un combo.

- Imagen de cada tarjeta: **al azar en cada visita** entre las fotos de los objetos
  disponibles; si ninguno tiene foto, entre las de los rentados; si tampoco, la foto
  fija de `EQUIPMENT_CATEGORY_IMAGES`. Nunca la de un objeto en mantenimiento.
  **`gatos` siempre usa su foto fija** (`Equipos/Gatos Full.png`). El inicio y el
  chatbot siguen usando las fotos fijas.
- Disponibilidad por categoría (2026-11): se listan **solo los objetos con
  `status = "disponible"`**; si todos están rentados, la tarjeta dice "Sin disponibilidad":
  - Categorías sin tallas (`casco`, `arnes`, `crashpad`, `carpa`): se muestran
    los **nombres** de los objetos disponibles.
  - Categorías con tallas (`gatos`, `botas` y las que se marquen) con al menos una talla
    escrita: en vez de nombres se muestran las **tallas disponibles
    con su cantidad**; las tallas `"ID-…"` (tallas únicas) se agrupan como
    `"Talla única ×N"` (`Equipos.uniqueSizeCount`).
  - Si una categoría no tiene objetos disponibles se muestra
    `Equipos.noAvailability` ("Sin disponibilidad").
- Rediseño de tarjetas (2026-11): la UI de cada categoría vive en
  `components/equipos/equipment-category-card.tsx` (server component sin
  estado). Imagen 4:3 con zoom en hover, badge superpuesto de disponibilidad
  (`Equipos.availableCount` / `noAvailability`), precio destacado, y altura
  uniforme (`h-full`). `gatos`/`botas`: tallas en cuadrícula de chips
  cuadrados con insignia `×N` si hay repetidas y chip aparte "Talla única ×N".
  Categorías normales: items **agrupados por nombre** con conteo (`×N`) y tope
  de 6 chips + `Equipos.moreItems` ("+N más"). La agrupación y el cálculo de
  `totalAvailable` se hacen en `app/[locale]/equipos/page.tsx`. Keys nuevas:
  `Equipos.availableCount`, `sizesLabel`, `itemsLabel`, `moreItems` (es/en).
- Precio por categoría (2026-11): se muestra el **rango "mín - máx"** de los
  items con precio definido, o **un solo precio** si todos coinciden
  (`Equipos.priceRange` / `Equipos.pricePerDay`). Lo calcula `buildPublicCatalog()` sin
  los objetos en mantenimiento; si ninguno tiene precio, no se muestra precio.
  `getEquipmentCategoryPriceRanges()` quedó solo para `/tarifas`.
- **Combos** (2026-12-17): debajo de las categorías, una tarjeta por combo
  (`components/equipos/equipment-combo-card.tsx`) con foto, lo que incluye, precio y, si
  sale más barato, el precio por separado y el ahorro. Cada objeto muestra su precio
  normal (`partListPrice`, el del inventario) tachado y su precio en el combo. Este último
  lo calcula `comboPartPrices` (`lib/equipos/combos.ts`): reparte el **ahorro real** del
  combo entre todas las partes según su precio normal, en pasos de $500, y la suma da
  exactamente el precio del combo. Es solo presentación: lo que le toca a cada objeto en
  las cuentas sigue siendo `unit_price`, el del panel, y puede ser distinto. Los precios
  normales son los reales: no se escriben precios de referencia a mano, para que el
  ahorro anunciado siempre sea cierto. `getPublicCombos()` devuelve los
  que están `active`, sin borrar y que se pueden armar sin contar objetos en
  mantenimiento. No depende de `showInReservations`. La disponibilidad
  (`availableNow`) cuenta solo objetos `disponible`. Los `details` del combo no se
  muestran aquí. Sin combos, la sección no aparece.
- "Gatos Full.png" se movió de la raíz de `public/` a `public/media/Equipos/`
  y se subió a R2 con `pnpm media:sync` (la carpeta `public/media/` es una
  copia local gitignored; R2 es la fuente de verdad, ver sección 15).

- Rutas duplicadas admin/staff (`app/[locale]/admin/equipos/page.tsx` y
  `app/[locale]/staff/equipos/page.tsx`) reutilizan el mismo
  `AdminEquipmentPanel`. El destino admin "Equipos" se define en
  `components/panel/admin-navigation.ts` y alimenta el menú y la portada;
  el destino staff sigue en `STAFF_ITEMS`/`staff-home-panel.tsx`.
- El flag `siteSettings.hideEquipos` sigue controlando la visibilidad de la
  sección pública (`assertSectionVisible("equipos", locale)` en
  `app/[locale]/equipos/page.tsx`).
- Después de cualquier mutación del inventario se llama `refresh()`: las páginas que
  muestran equipos no se guardan en caché, así que basta redibujar la que está abierta (41.6).
- Los comentarios de la página (`equipmentPost` + `postReply` con
  `postType = "equipos"`) no cambian: siguen en `lib/equipos/post-actions.ts`
  y `getEquipmentFeed` (`lib/posts/public-feed.ts`) y son independientes del inventario.

### 6.b.3 Combos de equipos (añadido 2026-12-07, migración 0042)

Un **combo** junta dos o más unidades de equipo a un precio menor que por
separado (ej. carpa + colchoneta). Decisiones del dueño:

- Se llama **combo**. En el panel aparece como una categoría más ("Combo", en
  `useEquipmentCategories().options(true)`, antes de "Otros"), pero **no se guarda en
  `equipment_item.category`**: elegirla en "Agregar objeto" abre el formulario de
  combo. No se agregaron categorías de objetos (la colchoneta va en "Otros").
- No hay combos ni precios cargados de fábrica: los crea el dueño desde el panel.
- Un combo puede tener varias partes y varias unidades (mínimo 2 unidades en total,
  `COMBO_MIN_UNITS`; hasta 10 partes y 10 unidades por parte).
- Las partes son **por modelo**: categoría + nombre del objeto (ej. carpa "Simond
  MT500"). Al rentar, el staff elige qué objeto físico de ese modelo sale.
- Los montos son editables: el combo guarda cuánto le toca a cada parte (la suma
  debe dar el precio del combo, `combo_price_mismatch`), y al registrar cada renta
  se puede cambiar el monto de cada objeto.
- El formulario de reserva de camping ofrece un combo **solo si** está `active` y
  `showInReservations` (dos interruptores en la tarjeta del combo).
- **`active`** es el interruptor general: apagado, el combo no se puede rentar desde el
  panel, no sale en `/equipos` ni en reservas, y conserva sus datos y su historial.

**Modelo (comparación).** `normalizeModelName` (trim, espacios colapsados,
minúsculas) y `modelKey(categoria, nombre)` en `lib/equipos/combos.ts`. Si se cambia
el nombre o la categoría de un objeto, `updateEquipmentItemAction` actualiza las
partes de combo que apuntaban al modelo viejo, **solo si** ningún otro objeto activo
sigue con ese modelo (si quedan otros, la parte sigue apuntando a ellos). El SQL usa
`regexp_replace(lower(btrim(...)), '[[:space:]]+', ' ', 'g')` — no `\s`, que el
template de drizzle pierde.

**Funciones puras** (`lib/equipos/combos.ts`, compartidas con el cliente, pruebas en
`combos.test.ts`): `validateComboDefinition`, `splitComboPrice` (reparte el precio
en proporción al precio normal, en pesos enteros; botón "Repartir según el precio
normal"), `comboAvailableUnits` (cuántos combos completos se pueden armar con los
objetos dados), `comboListPrice` (precio por separado: el menor precio de cada
modelo; null si algún modelo no tiene precio), `comboTentsPerUnit` (partes de
categoría `carpa`), `comboPartLabel` ("otros" muestra solo el nombre),
`comboPartImages` (fotos de lo que incluye: una por parte, la del primer objeto de
ese modelo que tenga foto, sin repetir, máximo `COMBO_MOSAIC_MAX` = 4).

**Foto del combo** (añadido 2026-12-07). `components/equipos/combo-image.tsx`
(`ComboImage`): si el combo tiene foto propia (`imageUrl`) muestra esa; si no,
un **mosaico** con las fotos de `comboPartImages` (1 foto entera, 2 lado a lado,
3 = una alta a la izquierda y dos a la derecha, 4 en cuadrícula); sin ninguna,
el ícono de capas. Se usa en la tarjeta del combo del panel, en la vista previa
del formulario (con la ayuda `combos.autoImageHint`), en el selector de "Agregar
renta" y en el formulario de reservas. El panel calcula las fotos con los objetos
que ya carga; `getReservableCombos()` las manda en `partImages` (vacío si el combo
tiene foto propia). El mosaico no se guarda: cambia solo si cambian las fotos de
los objetos.

**Lecturas** (`lib/equipos/combo-queries.ts`): `getAllEquipmentCombos()` (panel,
sin borrados, con partes y número de rentas), `getPublicCombos()` (`/equipos`, ver
6.b.2) y `getReservableCombos()` (reservas:
activos, visibles en reservas, sin borrar, con `maxUnits` > 0 contando objetos sin
borrar y fuera de mantenimiento, `listPrice`, `tentsPerUnit` y `partImages`).

**Acciones** (`lib/equipos/combo-actions.ts`, todas con `getModeratorSession()`):
- `createEquipmentComboAction` / `updateEquipmentComboAction` (borra y vuelve a
  insertar las partes en un `db.batch`; borra la foto vieja de R2 si nada más la usa),
  `setEquipmentComboFlagsAction` (interruptores), `deleteEquipmentComboAction`
  (con rentas → `deletedAt`; sin rentas → se borra).
- `createComboRentalAction({comboId, rentedAt, lines})`: una línea por unidad con
  `partId`, `itemId` y `price`. Revisa que cada parte reciba exactamente su
  cantidad, que el objeto sea del modelo y que no se repita, y llama
  `rent_equipment_combo(...)`.
- `markComboRentalReturnedAction` y `cancelComboRentalAction`: una sola sentencia
  (CTE) para todos los objetos del combo. Cancelar borra las rentas de sus objetos,
  libera los que no se habían devuelto y borra la renta del combo.
- `cancelEquipmentItemRentalAction` rechaza una renta que es parte de un combo
  (`in_combo`): se cancela el combo entero. "Marcar devuelto" sí funciona objeto
  por objeto, y además hay "Devolver combo completo".

**`rent_equipment_combo`** (plpgsql, en la 0042): revisa que el combo exista, esté
activo y sin borrar, y que los arreglos tengan el mismo largo (≥ 2); pone los
objetos en `rentado` con un `UPDATE ... WHERE status = 'disponible'` y si
`ROW_COUNT` no coincide falla con `equipment_not_available` (se deshace todo:
**todo o nada**). Luego inserta la renta del combo (precio = suma) y una renta por
objeto con `list_price` = su precio actual. Errores: `equipment_combo_unavailable`,
`equipment_combo_invalid`, `equipment_not_available`. Desde drizzle los arreglos se
pasan como `ARRAY[${sql.join(...)}]::text[]` (drizzle expande un arreglo de JS en
varios parámetros).

**Panel** (`components/admin/equipment-combos.tsx` + `admin-equipment-panel.tsx`):
en "Estado del inventario" los combos salen como tarjetas (filtro de categoría
"Combo" o "Todas", sin filtro de talla ni estado), con aviso si un modelo ya no
tiene objetos. El formulario muestra lo asignado frente al precio del combo, el
precio por separado y el ahorro. "Agregar renta" tiene un selector Objeto / Combo
(solo si hay combos); en modo combo se elige un objeto por cada unidad y se puede
cambiar el monto de cada uno. En Rentas activas e Historial cada objeto de un
combo lleva la etiqueta "En combo" con su parte y su precio propio.

**Datos** (`lib/equipos/analytics.ts`): filtro "Tipo de renta" (todas / sueltas /
combos) y tarjeta Combos (rentas de combo, objetos en combo y su porcentaje,
ingresos, descuento frente al precio propio, tabla por combo). Cada objeto cuenta
la parte del precio que le tocó.

**Reservas de camping:**
- `/reservas` lee `getReservableCombos()` (si falla, sigue sin combos) y arma en el
  servidor el texto de contenido (con `categoryName`, porque el formulario público
  no carga las categorías).
- El formulario permite pedir cantidad por combo (hasta `maxUnits`) y lo suma al
  total por noche (`calcReservationTotals({ combos })`).
- `submitReservationAction` vuelve a leer los combos: si uno ya no se ofrece, cambió
  de precio o no alcanza, responde `combos_changed` y el formulario recarga.
- Guarda una copia en `reservation.combos` (jsonb, `ReservationComboLine[]`: nombre,
  cantidad, precio por noche, precio por separado, carpas por unidad y partes) y
  `reservation.combo_tent_count`. Las carpas de los combos cuentan como carpas
  apartadas por noche (32.3).
- El correo de la reserva y la tabla de reservas del panel muestran los combos.

**Pendiente / límites conocidos:**
- Los combos de una reserva no se enlazan con las rentas del panel: al llegar el
  cliente, el staff registra la renta del combo a mano.
- Solo las carpas se apartan por noche. Las demás partes de un combo en una reserva
  solo se limitan por cuántos objetos hay en el inventario (`maxUnits`), no por
  fecha.
- **PARA MÁS ADELANTE — textos que piden traer colchoneta (anotado 2026-12-07).**
  Varios textos dicen que cada persona debe traer su colchoneta, pero en el lugar
  también se rentan (sueltas en "Otros" o dentro de un combo). Hay que reescribirlos
  para que digan que se puede traer o rentar. Keys (es y en):
  `Reservas.form.importantText`, `Reservas.steps.arrive.body`,
  `Faq.items.tent.answer`, `Camping.bring.items.2`, `Tarifas.camping.tent` y
  `Tarifas.camping.tentPrice`. Revisar también el JSON-LD y `llms.txt` (32.5) por
  si repiten la idea. Las frases de "colchonetas de boulder" (crashpads) no cuentan.
  No se cambió todavía: el dueño lo deja anotado.
- Pruebas: `lib/equipos/combos.test.ts`, `lib/equipos/analytics.test.ts`,
  `lib/reservas/pricing.test.ts` y `tests/equipos/combos.test.ts` (función SQL, todo
  o nada, cancelación y carpas por noche).

---

### 6.b.4 Categorías de equipos editables (añadido 2026-12-17, migración 0057)

En **Equipos > Inventario**, el botón pequeño **Categorías** (junto a "Estado del
inventario") abre una ventana donde el equipo (admin y staff) cambia el nombre de cualquier
categoría y agrega nuevas. Antes eran listas fijas en el código.

- **El `id` nunca cambia; solo el nombre.** Objetos, partes de combo, historial, analítica
  y las funciones SQL guardan el `id`. Por eso un nombre nuevo se ve en todas partes sin
  tocar otras filas. Las agregadas usan un UUID.
- **Las que trae el sitio** están en `DEFAULT_EQUIPMENT_CATEGORIES`
  (`lib/equipos/categories.ts`): `casco, arnes, crashpad, gatos, botas, carpa, otros`. Se
  pueden renombrar, no borrar, porque algunas tienen reglas propias: `carpa` cuenta como
  carpa de camping en las reservas, `gatos` usa una foto fija y `otros` no es pública.
  Esas reglas dependen del `id` y siguen iguales aunque cambie el nombre.
- **Lectura:** `getEquipmentCategories()` (`category-queries.ts`) une las filas con las del
  código (`mergeCategories`: primero las del sitio, luego las agregadas, `otros` al final).
  Si la tabla no se puede leer (por ejemplo, sin la 0057), usa las del código y el sitio
  sigue funcionando (si la tabla no existe solo deja un aviso en la consola; otro fallo sí
  sale como error); en ese caso agregar o renombrar responde "Ocurrió un error".
- **Nombre:** español obligatorio e inglés opcional (vacío = se muestra el español). Lo da
  `categoryName()`; en el panel, `useEquipmentCategories()` (contexto de React). Ya no hay
  nombres de categorías en `messages`. Lo usan el panel, `/equipos`, `/tarifas`,
  `/reservas`, el inicio, el chatbot y el correo de la reserva.
- **Tallas:** `hasSizes` decide si el formulario pide la talla y si `/equipos` muestra
  tallas. Al guardar un objeto en una categoría sin tallas, su talla se borra.
- **Acciones** (`category-actions.ts`, con `getModeratorSession()`): crear, editar y borrar.
  No se repite un nombre (sin contar tildes ni mayúsculas) ni se usa "Combo". Borrar solo
  funciona en las agregadas y si ningún objeto (tampoco los eliminados con historial) ni
  combo la usa; la condición va en el mismo `DELETE` (`categoryUnused`).
- **Caché:** `getEquipmentCategories()` usa la etiqueta `equipment-categories` (41.6). Las
  acciones hacen `updateTag`, que también renueva el inicio, la única página con estos
  nombres que se guarda como HTML estático.
- Pruebas: `lib/equipos/categories.test.ts` y `tests/equipos/categories.test.ts`.
- La migración 0057 solo crea la tabla `equipment_category`, vacía. Se aplica en Neon antes
  de subir el código.

## 6.c Flujo de datos — Ingresos de visitantes (añadido 2026-12-06)

Registro diario de los grupos que llegan al parque, con historial y análisis de
datos, siguiendo el mismo esquema que las rentas de equipos (sección 6.b).
**No es una reserva**: las reservas (sección 6) son solicitudes previas de
camping; un ingreso es lo que pasó en la puerta. Todavía no se vinculan entre sí.

**Reglas de cobro (decididas por el dueño, 2026-12-06):**
- `escalada` (solo escalada): `personas × tarifa de escalada` (COP por persona,
  todo el día). Duración: 1 día; `nights = 0`; `climbers = people` siempre.
- `camping`: `personas × noches × tarifa de camping`. **La escalada va incluida**:
  quien acampa y escala paga lo mismo. Por eso el formulario solo pregunta
  "¿Escalaron?" y "¿Cuántos?" (`climbers`, de 1 a `people`; 0 = nadie escaló).
  Sirve para medir qué porcentaje de campistas escala.
- Noches = día de salida − día de ingreso (mínimo 1, máximo 60), igual que en
  las reservas: no importa la hora de llegada o salida.
- Un grupo mixto (unos acampan y otros solo escalan) se registra en **dos
  ingresos**; el formulario lo indica.

```
app/[locale]/{admin,staff}/ingresos/page.tsx (server)
   │ requireRole (admin | staff+admin) + getAllVisitorEntries() + getSiteSettings().prices
   ▼
components/admin/admin-visitors-panel.tsx (client) — 3 pestañas
   │ Registro: hoy (visitantes, cobrado, grupos) + "Acampando ahora" + lista del día
   │ Historial: agrupado por día (festivos y fines de semana marcados), filtros
   │            por actividad y fechas, de 20 en 20 días
   │ Datos: components/admin/visitors-data-dashboard.tsx + lib/ingresos/analytics.ts
   │ EntryFormDialog → create/updateVisitorEntryAction(input)
   ▼
lib/ingresos/actions.ts ("use server")
   │ create/update: getModeratorSession() (admin + staff); delete: getAdminSession()
   │ zod + normalize(): fecha de ingreso ≤ hoy (Bogotá), hora "HH:MM", reglas de
   │ cada actividad. El total se recalcula SIEMPRE en el servidor
   │ (lib/ingresos/pricing.ts::calcVisitorTotal) con la tarifa de site_settings.
   │ El navegador solo manda `amountPaid` cuando difiere (null = pagó la tarifa).
   ▼
Neon: tabla `visitor_entry` (migración drizzle/0037_ingresos_visitantes.sql)
```

**Boulder aparte e historial del Excel (2026-12-07):**
- Nueva actividad `boulder`: mismas reglas y tarifa que `escalada` (no tiene tarifa
  propia), `climbers = people`. Se cuenta aparte en la mezcla, las gráficas, los
  filtros y lo cobrado. No necesitó migración (`activity` es texto).
- `entry_time = ""` significa hora desconocida: solo en filas importadas. Crear un
  ingreso exige hora; al editar uno importado puede seguir vacía. La gráfica de
  hora de llegada no las cuenta.
- Se importaron 80 ingresos (29/11/2025 a 29/11/2026) de la Hoja1 de
  «Ingreso finca.xlsx»: 68 escalada, 10 camping, 2 boulder. Ids
  `excel-ingreso-finca-fila-N`, sin `registeredByUserId`. `amountPaid` es lo que
  dice el Excel. Camping quedó con `climbers = 0` porque el Excel no lo registra
  (afecta el % de campistas que escalan). No se importaron parqueadero, gastos
  ni rentas de equipos.
- **Migración 0037:** aditiva (solo `CREATE TABLE`, RLS, FK e índice). Se
  escribió a mano junto con `drizzle/meta/0037_snapshot.json` (copia de 0036
  más la tabla nueva) porque en el equipo donde se hizo no había Node para
  `pnpm db:generate`. Verificada el 2026-12-06 con Node instalado:
  `drizzle-kit check` sin problemas, cadena de snapshots 0036 → 0039 enlazada y
  `pnpm db:generate` sin cambios (31 tablas). `pnpm test` (243), `check:i18n`,
  `tsc`, `lint` y `build` pasan. **Aplicada a Neon el 2026-12-06** junto con
  0036, 0038 y 0039 (Neon llegaba hasta 0035), después de la copia
  `backups/higueron-2026-12-06T20-57-02-627Z.bak` (29 tablas, 114 filas,
  revisada con `pnpm db:backup --check`). Revisado en Neon después: últimas
  migraciones 0036–0039, `visitor_entry` con sus 15 columnas, RLS, CHECK, FK e
  índice; columnas nuevas de parqueadero, `booked_tents`, `ban_*` e
  `impersonated_by` presentes; precios sin cambios.

- **Tarifa congelada:** `unitPrice` guarda la tarifa vigente al registrar;
  `expectedTotal` es lo que dice la tarifa y `amountPaid` lo que se cobró
  (descuentos, cortesías). Al editar se conserva la tarifa del registro; solo un
  cambio de actividad toma la tarifa vigente de la nueva actividad.
- **Permisos:** staff registra y edita (pedido del dueño); solo el administrador
  borra (borrado físico con confirmación). La página de staff pasa
  `canDelete` según el rol, y la Server Action lo vuelve a verificar.
- **Análisis (`lib/ingresos/analytics.ts`, puro, con pruebas):** filtros por
  fechas, actividad y "¿escalaron?"; visitantes (= personas, no registros),
  ingresos cobrados y por persona, % de campistas que escalan, personas-noche,
  noches promedio, mezcla solo escalada / camping + escalada / solo camping,
  serie mensual continua (meses vacíos incluidos), comparación con el mes
  anterior y el mismo mes del año pasado, día de la semana, entre semana frente
  a fines de semana y festivos, hora de llegada, noches por estadía, tamaño de
  grupo, descuentos y exportación CSV.
- **Festivos:** `lib/colombia-holidays.ts` calcula los festivos de Colombia (Ley
  Emiliani + Semana Santa) sin depender de servicios externos; se prueba con
  la lista oficial de 2026.
- **Volumen:** el panel carga todas las filas y filtra en el navegador (como
  equipos). Con ~10 grupos al día son unas 3.600 filas al año; si crece mucho,
  paginar `getAllVisitorEntries()` por rango de fechas.
- **Pendiente (idea, no implementado):** vincular un ingreso de camping con su
  reserva confirmada (reservas frente a llegadas sin reserva) y cruzar con las
  rentas de equipos (qué porcentaje de visitantes renta algo).

---

## 7.b Flujo de datos — Pop-up de noticias/novedades

```
components/admin/admin-announcement-section.tsx (client, dentro de AdminContentPanel)
  → lib/announcement/actions.ts ("use server", getAdminSession)
      setAnnouncementEnabledAction / saveAnnouncementAction
        → lib/announcement/queries.ts (saveAnnouncement)
            → tabla site_announcement (fila única "default")
            → updateTag("site-announcement")
      uploadAnnouncementImageAction → R2, prefijo Novedades/ (lib/storage/upload-image.ts)
      listMediaImagesAction → lista imágenes existentes del bucket R2

app/[locale]/layout.tsx (server)
  → getLiveAnnouncement(locale)  // enabled + contenido mínimo + no terminado
      → components/layout-shell.tsx → components/announcement-modal.tsx (solo rutas públicas)
```

Notas:
- El texto se guarda duplicado es/en; `toAnnouncementPayload` resuelve el idioma
  y hace fallback al otro si uno está vacío.
- La frecuencia (`always` | `once` | `daily`) se aplica en el cliente con
  `localStorage` bajo la clave `higueron:announcement:v<version>`.
- La ventana de fechas se comprueba en el navegador
  (`isWithinAnnouncementWindow`): las páginas estáticas no se vuelven a generar
  cuando llega la fecha de inicio. Consecuencia: el texto programado ya viaja en
  el HTML antes de mostrarse; no usar el pop-up para información confidencial.

---

## 8. Flujo del Chatbot (contexto, no forma parte del alcance de Usuarios/Reservas/Comentarios pero comparte infraestructura)

```
components/chat-bot.tsx (client) → POST /api/chat
   ▼
app/api/chat/route.ts
   │ lib/chat/request.ts::validateChatRequest valida consentimiento,
   │ longitud/formato de mensaje, sesión e historial; descarta entradas
   │ inválidas y roles no permitidos antes de llamar al proveedor
   │ getSystemInstructions(locale, prices) — lee public/Memoria_Camping_El_Higueron*.md
   │   una sola vez por locale y lo cachea en memoria (knowledgeCache);
   │   consulta tarifas actuales con getSiteSettings() por petición y las
   │   agrega al prompt (ver sección 6.1), nunca cachea tarifas en el archivo
   │   + buildChatClimbingFacts(locale) añade grados/longitudes/chapas y
   │     problemas de boulder vigentes desde lib/muro/routes.ts,
   │     lib/boulder/boulders.ts y messages/*.json
   │ getOpenAiClient() — cliente OpenAI singleton (no se recrea por request)
   │ Promise.all([
   │   chat.completions.create(CHAT_MODEL)         — respuesta en texto,
   │   selectChatCards(...)                        — 2ª llamada con
   │     response_format json_schema que elige ≤2 ids de tarjeta; si falla
   │     (formato no soportado, error de red, JSON inválido) devuelve []
   │     sin afectar la respuesta principal
   │ ])
   │ resolveChatCards() — convierte ids → {title, href, imageUrl, ctaLabel}
   │   SOLO contra el catálogo curado; descarta ids desconocidos, duplicados
   │   y secciones ocultas (site_settings.hiddenSections). El modelo nunca
   │   puede inyectar URLs, imágenes ni HTML.
    │ after(logChatMessage) — upsert de sesión + insert de mensaje DESPUÉS de
    │   responder; best-effort, nunca rompe la respuesta al usuario
   ▼
Neon Postgres: chatSession / chatMessage
   ▲
   │ lib/chat/chat-queries.ts::getChatSessionsPage(page) (admin, 50 por página, con conteo de mensajes)
   │ lib/chat/chat-actions.ts::getChatMessagesAction(sessionId) — SOLO ADMIN
   ▼
components/admin/admin-chat-panel.tsx
```

**Tarjetas interactivas (añadido 2026-11-29):** cada respuesta puede llevar
hasta `MAX_CHAT_CARDS` (2) tarjetas visuales — imagen de R2 + título + botón a
la página del sitio — que el cliente renderiza dentro de la burbuja del bot.
El modelo solo devuelve `cardIds` en una llamada de selección aparte
(`selectChatCards` en `app/api/chat/route.ts`, con `response_format`
json_schema y ejecutada en paralelo con la respuesta principal); todo se
resuelve en el servidor contra el catálogo curado
`lib/chat/interactive-content.ts`, que deriva nombres reales de
`MURO_ROUTES`/`BOULDERS` + `messages/*.json` (`MuroRoute`, `BoulderRoute`,
`Nav`/`Footer`), de las categorías de equipos (6.b.4) y fotos ya publicadas en R2:

- `route-mbsXX` → `/muro/MBSXX-H` (15 fichas; `getMuroRoutePath`, sección 17.0.1). Las rutas no tienen foto propia
  (`MURO_ROUTES[].image` sigue siendo placeholder): usan una foto del sector
  `Muro bendito sea/Img02.jpg`, no una foto atribuida a otra vía.
- `boulder-bldrXX` → `/boulder/BLDRXX` (4 bloques, con su imagen real). Los
  nombres de problemas (Mi Primer Pegue, Sálgale, etc.) también aparecen en el
  listado del modelo para que "¿cómo es el problema X?" resuelva a su bloque.
- `equipo-<cat>` → `/equipos` (todas las categorías menos `otros`, con su nombre actual;
  imágenes compartidas con la página vía `lib/equipos/category-images.ts`, las agregadas
  van sin foto).
- `sec-*` → secciones públicas (escalada, muro, boulder, camping, equipos,
  reservas, visita, galeria, comunidad, guías `/escalada#guias-profesionales`,
  contacto, el-lugar). /historia, /talleres y /evento no tienen tarjeta.
  Contacto/comunidad van sin imagen.

Otras reglas: deduplicación por `href` (una tarjeta de categoría y la sección
genérica no duplican `/equipos`), filtro por `hiddenSections` (las secciones
ocultas tampoco aparecen en el listado que ve el modelo), el historial que se
envía a OpenAI sigue siendo solo texto de mensajes reales (ni tarjetas ni
mensajes de error locales se reenvían al modelo) y `chatMessage.botResponse`
guarda únicamente el texto — sin
migración de BD. `ChatCard` (tipos compartidos API↔cliente) vive en
`lib/chat/types.ts`; CTAs localizados en `messages/*.json::Chat.cards`. Tests
de catálogo/resolución: `lib/chat/interactive-content.test.ts`
(`pnpm exec tsx --test lib/chat/interactive-content.test.ts`).

Los mensajes de error devueltos al navegador son genéricos (`chatErrors`
localizados); no se reenvían mensajes internos de la API de OpenAI ni stack
traces al cliente.

**Aviso de consentimiento en el chat:** `components/chat-bot.tsx` muestra
`PrivacyConsentField` solo antes del primer mensaje de la conversación actual.
El botón de envío permanece deshabilitado hasta marcar el check, y el
`handleSubmit` también impide enviar mediante Enter sin autorización. Tras
enviar el primer mensaje autorizado, el aviso se oculta; el estado
`privacyConsent` permanece en `true` para los siguientes turnos (el cliente
lo envía en cada petición y `validateChatRequest` lo exige siempre). Al
recargar la página comienza una conversación visual nueva y el check vuelve
a aparecer desmarcado. No se almacena el consentimiento en el navegador.

### 8.1 Auditoría de bugs de ejecución (2026-11-29)

- **Configuración no detectable con `lint`/`build`:** `OPENAI_API_KEY` puede
  estar declarada pero vacía en `.env.local`. Si falta en el servidor,
  `/api/chat` registra un aviso sin revelar el secreto y devuelve 503 con
  mensaje público genérico. Se requiere una clave real en `.env.local` para
  `pnpm dev` (reiniciar el servidor al cambiarla) y en las variables del
  entorno correspondiente de Vercel; nunca `NEXT_PUBLIC_OPENAI_API_KEY` ni
  una clave en el repositorio. No se prueba la autenticación del proveedor
  con una clave real desde los tests.
- **Errores que se confundían:** los mensajes vacíos, demasiado largos y
  solicitudes inválidas no indican ya incorrectamente que falta una clave;
  `lib/chat/request.ts` devuelve error/estado específico en ES/EN, limita el
  historial y descarta entradas malformadas sin provocar un 500. La UI agrega
  el error sin borrar los mensajes previos; estos errores no entran en el
  historial enviado a OpenAI en el siguiente turno. El estado de la UI ya no
  promete "en línea" si el proveedor está sin configurar.
- **Errores del proveedor y tiempo de espera:** el chat público ya no muestra
  detalles de cuota/facturación ni de credenciales inválidas (solo los logs
  privados del servidor lo hacen). La selección secundaria de tarjetas tiene
  timeout de 5 s sin reintentos para no retener la respuesta principal por
  un servicio lento; la respuesta principal tiene timeout de 30 s y un
  reintento como máximo. Una tarjeta que falle se omite sin perder el texto.
- **Persistencia:** antes se hacía `select` de la sesión seguido de `insert`
  sin conflicto y se lanzaba el log con `void`; dos mensajes concurrentes
  podían competir por la misma PK y un proceso serverless podía terminar sin
  esperar el log. Ahora hay un upsert de sesión con `onConflictDoUpdate`
  seguido de la inserción de mensaje, y se espera el guardado best-effort
  antes de responder. No son una transacción; un fallo entre ambos pasos
  aún puede dejar una sesión sin mensaje. No cambia el esquema de datos.
- **Datos de rutas en la memoria:** las alturas y chapas de
  `public/Memoria_Camping_El_Higueron*.md` coinciden con `MURO_ROUTES` desde
  2026-12-02. Por si vuelven a diferir, el prompt
  coloca datos vigentes al final y aclara que prevalecen sobre los de la
  memoria; tarifas de ingreso siguen viniendo de `site_settings` y el
  precio/stock de renta no se promete desde la memoria. Tests puros:
  `lib/chat/request.test.ts` y `lib/chat/interactive-content.test.ts`.
- **Límite de mensajes:** por IP, contado en Neon (sección 23). Responde 429.
  No usar un contador en memoria del proceso: no se comparte entre instancias.

---

## 9. Estado de paneles y borradores (no completar borradores sin pedir confirmación)

Estado contrastado con las rutas y componentes actuales; esta revisión solo
actualiza la documentación, no la lógica de negocio:

- **Staff operativo:** `/staff` ofrece la navegación; `/staff/reservas` usa
  `getReservationsPage` y comparte `ReservationsTable` con admin (confirmar/
  cancelar camping y reintentar trabajos, con guarda de moderador en las
  Server Actions). `/staff/comunidad`, `/staff/equipos`, `/staff/guias` e
  `/staff/ingresos` cargan datos reales y reutilizan los paneles de admin (en
  ingresos, staff no ve el botón de borrar). Ver secciones 4, 6.c y 20.
- **Staff en borrador:** `/staff/publicaciones` y `/staff/contenido` muestran
  avisos "próximamente" y esqueletos estáticos; no consultan datos ni permiten
  moderar publicaciones o editar la configuración desde esas vistas.
- **Cuenta operativa (solo role="visitante"):** `/cuenta/publicaciones`
  consulta `getMyPublications` (muro, camping, boulder y respuestas) y
  `/cuenta/reservas` consulta `getMyReservations` mediante `contact.userId`
  (`lib/cuenta/queries.ts`). Ambas listas muestran filas reales o un estado
  vacío si no hay contactos vinculados (sección 12.5). Las publicaciones son de solo
  lectura; las reservas de camping se pueden cancelar (sección 27.4).
- **Mi perfil (2026-12-02):** `/cuenta/perfil`, `/staff/perfil` y `/admin/perfil`
  usan `components/panel/profile-panel.tsx`. Cada quien ve y edita **solo** su nombre,
  correo y teléfono. El rol no se muestra. Flujo: `updateMyProfileAction`
  (`lib/auth/profile-actions.ts`, el id sale de la sesión) → `parseProfile` → límite
  `perfil` → `updateProfile` (`lib/auth/profile.ts`) → fila `user`.
  - Debe quedar al menos un correo o un teléfono, y ninguno puede ser de otra cuenta.
  - **Un correo nuevo exige un código** (sección 25). Un teléfono nuevo pasa por la
    verificación por WhatsApp que revisa el equipo (sección 35, uso `perfil`): la cuenta
    sigue con el anterior hasta que se verifica.
  - La misma página tiene contraseña, sesiones abiertas y cierre de cuenta (sección 27).
  - **Cambiar el correo o teléfono no vincula contactos:** si lo hiciera, bastaría
    escribir el correo de otra persona para ver sus reservas. Las que ya estaban
    vinculadas se conservan.
  - Las cuentas sin correo tienen uno técnico que **no se muestra**
    (`lib/auth/phone-account.ts`) y que se actualiza al cambiar el teléfono.
  - Si el administrador principal cambia su correo, hay que cambiar `ADMIN_EMAIL` en
    `.env.local` antes de volver a correr `pnpm db:seed-admin`; si no, crea otro
    administrador.
  - El enlace del menú de admin es `ADMIN_PROFILE`, fuera de `ADMIN_NAV_GROUPS` para no
    salir en la portada.
- **Cuenta:** la portada `/cuenta` muestra el nombre de sesión, enlaces a los
  dos listados y contadores reales de publicaciones y reservas (desde 2026-12-05,
  sección 31.2); no hay seguimiento detallado de reservas desde este panel.
- **Admin operativo:** `/admin/reservas` comparte `ReservationsTable` con
  staff. `updateReservationStatusAction` requiere `getModeratorSession()` y
  la transacción SQL controla la doble cancelación; ver sección 20.
- **Aviso legal: sin página aparte (decisión del dueño).** Lo que pide la Ley 1480 de
  2011, art. 50 (razón social, NIT, dirección, teléfono y correo) se muestra en el pie y en
  `/contacto` desde `lib/legal-info.ts`, junto con el RNT, y las condiciones están en
  los cuatro documentos legales (sección 19). RNT, razón social y NIT quedan a la vista.
- **Historia, Talleres y Evento: páginas públicas** (decisión del dueño, 2026-12-08: ya no se
  tratan como borradores). El dueño decide si se ven con su interruptor en Panel > Contenido >
  Secciones del sitio (columnas `hide_historia`, `hide_talleres` y `hide_evento`, migración
  `0033`). Apagada, la ruta lleva al inicio y los metadatos no dicen nada de la página.
  - `/historia` (`app/[locale]/historia/page.tsx`, `Historia.*`): línea de tiempo (secciones
    26.10 y 29). No tiene entrada en el menú; el botón "Conoce nuestra historia" de `el-lugar`
    sale solo si la página está visible.
  - `/talleres` (`app/[locale]/talleres/page.tsx`, `Talleres.*`): todavía muestra la franja
    `DraftBanner` con `Talleres.draft` y tarjetas con "por definir".
  - `/evento` (`lib/eventos/*`): cada evento puede llevar `esBorrador`, que muestra la franja
    `DraftBanner`; el Festival de Escalada (`lib/eventos/config.ts`) aún lo tiene en `true`.
    Antes la página dependía de la constante `PAGINA_EVENTO_VISIBLE`, ya eliminada. No eliminar
    `lib/eventos/*` como código muerto.
- **Integración con theCrag:** la Fase A (enlaces) del muro está implementada
  (2026-12-12). Faltan los boulders, que todavía no tienen ids, y las fases
  B se descartó, la E la hizo el dueño en theCrag y C–D siguen como ideas.
  Ver sección 17.

---

## 10. Glosario rápido — dónde está la lógica de negocio

| Necesito... | Está en... |
|---|---|
| Cambiar reglas de quién puede moderar contenido | `lib/auth/guards.ts` (`MODERATOR_ROLES`) |
| Cambiar validación de un formulario público (reservas, posts, replies) | `lib/reservas/actions.ts`, `lib/{muro,camping,boulder}/post-actions.ts`, `lib/replies/reply-actions.ts` — el zod schema en cada archivo es la fuente de verdad del servidor |
| Agregar un nuevo tipo/estado de reserva | `lib/reservas/types.ts` |
| Agregar un nuevo status/tipo de publicación | `lib/posts/shared.ts` |
| Cambiar qué secciones del sitio se pueden ocultar / modo mantenimiento | `lib/site-settings/types.ts` (lista) + `lib/site-settings.ts` (lógica) + `lib/site-settings/actions.ts` (Server Actions, solo admin) |
| Cambiar el pop-up de noticias/novedades | `lib/announcement/types.ts` (forma y reglas de visibilidad) + `lib/announcement/queries.ts` (lectura cacheada y guardado) + `lib/announcement/actions.ts` (Server Actions admin, incluida la subida de imagen) + `components/announcement-modal.tsx` (UI pública) + `components/admin/admin-announcement-section.tsx` (panel) |
| Cambiar el esquema de la base de datos | `lib/db/schema.ts` → `pnpm db:generate` → `pnpm db:migrate` |
| Cambiar el registro, historial o análisis de ingresos de visitantes | `lib/ingresos/types.ts` (actividades/límites) + `lib/ingresos/pricing.ts` (cobro) + `lib/ingresos/actions.ts` (mutaciones: admin+staff, borrar solo admin) + `lib/ingresos/queries.ts` + `lib/ingresos/analytics.ts` + `lib/colombia-holidays.ts` + `components/admin/admin-visitors-panel.tsx` + `components/admin/visitors-data-dashboard.tsx` — ver sección 6.c |
| Cambiar el inventario, rentas o analítica de equipos (nuevo modelo) | `lib/equipos/types.ts` (estados) + `lib/equipos/item-actions.ts` (mutaciones, solo admin+staff) + `lib/equipos/item-queries.ts` (lecturas) + `lib/equipos/analytics.ts` (métricas) + `components/admin/admin-equipment-panel.tsx` + `components/admin/equipment-data-dashboard.tsx` |
| Cambiar las categorías de equipos (nombres, agregar, tallas) | Desde el panel, Equipos > Inventario > botón Categorías. Código: `lib/equipos/categories.ts` (las que trae el sitio y reglas puras) + `lib/equipos/category-queries.ts` + `lib/equipos/category-actions.ts` (admin+staff) + `components/admin/equipment-categories.tsx` y `equipment-categories-context.tsx` — ver sección 6.b.4 |
| Cambiar los combos de equipos (definición, renta, reservas) | `lib/equipos/combos.ts` (reglas puras: modelo, validación, reparto, disponibilidad) + `lib/equipos/combo-actions.ts` (mutaciones admin+staff) + `lib/equipos/combo-queries.ts` (panel y reservas) + función SQL `rent_equipment_combo` (migración 0042) + `components/admin/equipment-combos.tsx` (UI) + `lib/reservas/actions.ts` (combos en la reserva) — ver sección 6.b.3 |
| Cambiar el catálogo público de `/equipos` (categorías, imágenes, combos) | `lib/equipos/public-catalog.ts` (qué categorías salen, foto y precio) + `lib/equipos/category-images.ts` (fotos fijas) + `getPublicCombos()` en `lib/equipos/combo-queries.ts` + `components/equipos/equipment-category-card.tsx` y `equipment-combo-card.tsx` (tarjetas) + `app/[locale]/equipos/page.tsx` + `messages/{es,en}.json` (`Equipos.*`) |
| Cambiar las guías/agencias de la sección "Guías Profesionales" de `/escalada` | `lib/guias/types.ts` (íconos de botón extra + `formatWhatsappUrl`) + `lib/guias/actions.ts` (mutaciones admin+staff, subida de logo a R2) + `lib/guias/queries.ts` (lecturas) + `components/admin/admin-guides-panel.tsx` (panel) + `components/guias/professional-guides.tsx` (sección pública) |
| Ver/modificar contactos acumulados y su vínculo con cuentas | `lib/contacts/*` (normalización, upsert, link, queries) + `components/admin/admin-contacts-panel.tsx` + `scripts/backfill-contacts.ts` |
| Cambiar las direcciones de las rutas del muro (`-H`, QR) o la ventana theCrag / El Higuerón | `lib/muro/routes.ts` (`getMuroRoutePath`, `parseMuroRouteSlug`) + `app/[locale]/muro/[routeSlug]/page.tsx` + `components/muro/route-qr-choice.tsx` — sección 17.0.1 |
| Cambiar los enlaces a theCrag (id del área, ids de las rutas, formato de URL) | `lib/thecrag.ts` (`THECRAG_AREAS`, `getTheCragUrl`, `getTheCragAreaUrl`) + `components/thecrag/thecrag-area-banner.tsx` (recuadro de `/muro` y `/boulder`) + `theCragId` en `lib/muro/routes.ts` + `components/thecrag/thecrag-link.tsx` + `messages/{es,en}.json` (`TheCrag.*`) — sección 17 |
| Cambiar el algoritmo de recomendaciones por dificultad (Muro/Boulder) | `lib/muro/route-recommendations.ts` / `lib/boulder/boulder-recommendations.ts` |
| Cambiar reglas de acceso a rutas por rol | `lib/auth/roles.ts` (`homePathForRole`) + `requireRole` en cada `page.tsx` + `proxy.ts` (prefijos protegidos) |
| Ver todos los textos/traducciones de la UI | `messages/es.json`, `messages/en.json` + `pnpm check:i18n` |
| Cambiar los límites de envíos de formularios, chat e ingreso | `lib/rate-limit/rules.ts` (`RATE_LIMITS`); ingreso en `lib/auth.ts` (`rateLimit`) — sección 23 |
| Saber qué textos llegan al navegador | `i18n/client-messages.ts` (sección 22.4) |
| Obtener "hoy" o validar una fecha | `lib/date.ts` — nunca `new Date().toISOString()` |
| Subir imágenes desde un panel | `lib/storage/upload-image.ts` |
| Ver o cambiar el registro de errores | `lib/monitoring/*` + `instrumentation.ts` + `/admin/errores` — sección 24.5 |
| Cambiar los códigos por correo (duración, intentos, envío) | `lib/auth/email-codes.ts`, `lib/auth/email-verification.ts`, `lib/auth/send-email-code.ts` — sección 25 |
| Cambiar el ingreso con Google (quién puede, consentimiento, errores) | `lib/auth/google-sign-in.ts`, hooks de `lib/auth/create-auth.ts`, `components/auth/google-sign-in-button.tsx` — sección 34 |
| Cambiar cómo se recupera o cambia una contraseña | `lib/auth/password-recovery.ts` + `lib/auth/security-actions.ts` + `lib/auth/password-policy.ts` — sección 27.1 |
| Cambiar los avisos de seguridad | `lib/auth/security-notice.ts` + `lib/email/security-template.ts` — sección 27.2 |
| Cambiar las sesiones abiertas o el cierre de cuenta | `lib/auth/sessions.ts`, `lib/auth/close-account.ts` — secciones 27.3 y 27.5 |
| Cambiar quién puede cancelar o cuándo se libera una reserva | `lib/reservas/release.ts` + funciones de la migración 0029 — sección 27.4 |
| Copiar o restaurar la base | `lib/backup/*` + `scripts/db-backup.ts` / `db-restore.ts` / `db-backup-download.ts` — secciones 24.7 y 27.6 |
| Configurar el evento activo de `/evento` | `lib/eventos/config.ts` (estructura) + `messages/*.json` bajo `Evento.content` (textos) |
| Cambiar datos legales del prestador (razón social, NIT, RNT) | `lib/legal-info.ts` — fuente única; los textos/etiquetas viven en `messages/*.json` (`Footer.legal`, `Contacto.legal`) |
| Cambiar el agregador de reseñas (dashboard admin y sección pública en home) | `lib/reviews/types.ts` (vocabulario) + `lib/reviews/aggregate.ts` (une las 4 tablas de posts en memoria, nunca las muta) — ver sección 11.b |
| Subir/listar imágenes estáticas del sitio (galería, equipos, novedades) en Cloudflare R2 | `lib/storage/r2.ts` (cliente) + `pnpm media:download`/`pnpm media:sync` (`scripts/media-download.ts`/`scripts/media-sync.ts`, carpeta local `public/media/` gitignored) + `lib/equipos/actions.ts::uploadEquipmentImageAction` / `lib/announcement/actions.ts::uploadAnnouncementImageAction`/`listMediaImagesAction` — ver sección 15 |
| Cambiar una foto de una página o su descripción | `lib/media/photos.ts` + `Photos` en `messages/{es,en}.json` — sección 26.1 |
| Cambiar el cierre con foto de las páginas | `components/page-closing.tsx` — sección 26.2 |
| Cambiar la silueta de montañas o dónde aparece | `components/mountain-silhouette.tsx` — sección 26.6 |
| Cambiar el nombre gigante del pie, la lista de contacto o los datos de la portada del muro | `components/footer.tsx`, `components/link-list.tsx`, `getMuroSummary()` en `lib/muro/routes.ts` — sección 26.9 |
| Cambiar el número de WhatsApp | `lib/legal-info.ts` (`LEGAL_INFO.phone`, `whatsappUrl()`) |
| Agregar o responder una pregunta frecuente | `FAQ_KEYS` en `components/content/faq-section.tsx` + `Faq.items` — sección 26.10 |
| Mostrar u ocultar historia, talleres o evento | Panel > Contenido > Secciones del sitio (columnas `hide_*`, migración `0033`) — sección 26.10 |
| Mostrar u ocultar El Lugar, Tarifas, Nuestro logo o Formulario | Panel > Contenido > Secciones del sitio (migración `0034`) — sección 26.11 |
| Agregar un interruptor de página | `CONTENT_SECTIONS`, `SECTION_COLUMN` y `OPTIONAL_SECTION_GROUPS` — sección 26.11, regla 2 |
| Cambiar las reglas del clima (qué es ideal, aceptable o poco recomendable) | `lib/clima/ratings.ts` (`LIMITS`) — sección 44.4 |
| Cambiar cada cuánto se consulta el clima | `lib/clima/refresh.ts` (`FRESH_MS`, `SHOWABLE_MS`) — sección 44.2 |
| Cambiar lo que Mr. Gaque sabe, escribe o gasta en la página Beta | `lib/clima/ai/prompts.ts`, `tasks.ts` y `limit.ts` — sección 44.6 |
| Cambiar los sellos, los metros o qué líneas se pueden marcar en la Libreta | `lib/beta/libreta.ts` — sección 45 |
| Cambiar cómo se coloca un consejo sobre la línea de una ruta | `lib/beta/line-position.ts` — sección 45 |
| Cambiar el cálculo de "Arma tu plan" o su lista de qué llevar | `lib/beta/plan.ts` — sección 45 |
| Cambiar el código, el valor o los pasos de un bono de regalo | `lib/beta/voucher.ts` y `lib/beta/actions.ts` — sección 45 |
| Cambiar qué pide el Pase de llegada o cómo se registra el ingreso | `lib/beta/pass.ts` y `lib/beta/pass-actions.ts` — sección 45.9 |
| Cambiar los cupos de carro, los colores del calendario de cupos o las reglas de las noches | `lib/beta/logistics.ts` — sección 45.10 |
| Cambiar la lectura del GPX, las medidas o el tiempo de una caminata | `lib/beta/trail.ts` — sección 45.10 |
| Cambiar el cotizador de grupos, la lista familiar o los niveles del pasaporte | `lib/beta/content.ts` — sección 45.10 |
| Cambiar las horas de una minga | `lib/beta/minga.ts` y `lib/beta/content-actions.ts` — sección 45.10 |
| Cambiar el horario del parque | Panel > Contenido > Horario del parque (`OpeningHours`, migración `0035`) — sección 26.13 |
| Abrir el chat de Mr. Gaque desde un botón | `OpenChatButton` (`components/chat/open-chat-button.tsx`) — sección 26.13 |
| Mapa de Google Maps del lugar | `SiteMap` y `MAPS_URL` en `components/content/site-map.tsx` — sección 26.13 |
| Enlace "Ver todas las tarifas" en otras páginas | `TarifasLink` (`components/content/tarifas-link.tsx`) — sección 26.14 |
| Cambiar la explicación interactiva del logo | `components/content/logo-explorer.tsx` (`PARTS`) + `Season.explorer.*` — sección 26.11 |
| Cambiar los textos del aviso de temporada o de `/nuestro-logo` | `Season.*` en `messages/*.json` — secciones 7 y 26.10 |
| Cambiar qué fotos aparecen en la Galería pública | Ya no es código: agrega/edita/borra archivos en `public/media/{Boulders,Camping,"Muro bendito sea",Naturaleza-paisajes}/` y corre `pnpm media:sync` — se refleja solo (ISR, hasta 1 min). Ver `lib/media/gallery.ts` y sección 15.6 |

---

## 11. Comandos de verificación

```
pnpm lint             # ESLint (eslint-config-next 16, flat config en eslint.config.mjs)
pnpm test             # Pruebas automáticas, con base en memoria (sección 24.6)
pnpm audit:ui         # Responsive y accesibilidad, con pnpm start abierto (sección 24.8)
pnpm db:backup        # Copia cifrada de la base; --check la prueba (sección 24.7)
pnpm db:restore       # Revisa o restaura una copia (sección 24.7)
pnpm db:backup:download # Lista o baja las copias automáticas (sección 27.6)
pnpm check:i18n       # Textos: claves faltantes es/en y namespaces excluidos del navegador
pnpm build            # Next build — comprueba tipos y compilación/páginas
pnpm db:generate      # Genera migración SQL desde lib/db/schema.ts
pnpm db:migrate       # Aplica migraciones en Neon (como dueño: OWNER_DATABASE_URL, 24.3)
pnpm db:push          # Sincroniza schema directamente (uso limitado en prototipos)
pnpm db:backfill-contacts # Vincula contactos históricos (idempotente)
pnpm migrate:media-to-r2 # Migración histórica de una sola vez (ya ejecutada), sección 15
pnpm media:download   # Descarga el bucket completo de R2 a public/media/ (carpeta local, gitignored)
pnpm media:clean       # Muestra imágenes de equipos/guías sin uso en R2 (--apply las borra), sección 15.8
pnpm media:sync        # Sube a R2 lo nuevo/modificado en public/media/ (usa --prune para también borrar, --dry-run para previsualizar)
```

`next.config.mjs` ya no define `typescript.ignoreBuildErrors`: `pnpm build`
también verifica TypeScript y falla ante errores de tipos. Para comprobar los
tipos sin generar un build se puede ejecutar `pnpm exec tsc --noEmit` (no hay
script `pnpm typecheck` en `package.json`).

---

## 11.b Flujo de datos — Reseñas unificadas (Muro, Camping, Boulder, Equipos)

No existe una tabla `review` nueva. Las 4 tablas de posts ya existentes
(`climbPost`, `campingPost`, `boulderPost`, `equipmentPost`) siguen siendo la
fuente de verdad; cada una mantiene su propio flujo de moderación
(`lib/{muro,camping,boulder,equipos}/post-actions.ts`) sin cambios. Solo se
agregó una capa de lectura que las une en memoria para mostrar analítica y una
vista pública consolidada.

```
lib/reviews/types.ts       — vocabulario (ReviewSource, UnifiedReview, ReviewStats)
lib/reviews/aggregate.ts
   │ getAllReviewsUnified(filters?) — 4 selects de columnas mínimas para
   │   UnifiedReview (uno por tabla), normaliza, filtra category="review"
   │   (climbPost/campingPost/boulderPost) — equipmentPost no tiene columna
   │   category, así que sus filas siempre cuentan como reseña.
   │ getPublicReviews(filters?) — igual, pero solo status "pending"|"approved"
    │   (nunca "hidden"), mismo criterio que las listas públicas. La base ya descarta
    │   las ocultas y las categorías que no son reseña (WHERE).
   │   Lee de `unstable_cache` (tag `public-reviews`, revalidate 300 s): la
    │   portada no repite las 4 consultas en cada visita. Moderar o borrar una
    │   publicación hace `updateTag("public-reviews")`;
   │   las fechas viajan como ISO en el caché y se reconstruyen como Date.
   │   getAllReviewsUnified (admin) NO usa ese caché (siempre fresco), solo
   │   `React.cache` para que /admin/resenas no ejecute las consultas 2 veces.
   │ getReviewStats(filters?) — promedio general, promedio por servicio,
   │   distribución 1-5, tendencia mensual, alerta de reseñas <= 2 estrellas.
   ▼
components/admin/admin-reviews-panel.tsx (client) — app/[locale]/admin/resenas/page.tsx
   dashboard con recharts (components/ui/chart.tsx) + tabla filtrable.
   Solo lectura: para aprobar/ocultar/borrar una reseña se usa la acción de
   su tabla de origen desde /admin/publicaciones — no se duplica lógica de
   mutación aquí.
   ▼
components/reviews/public-reviews-section.tsx (server) +
components/reviews/public-reviews-client.tsx (client, filtros/orden/"ver más";
   la primera de la lista sale destacada y las demás en un carrusel manual, sección 26.2)
   Montado en app/[locale]/page.tsx (home), después de la Galería y antes del
   CTA final. Omite consultas cuando `getMaintenanceMode()` es true y captura
   fallos transitorios de BD para no tumbar el home/mantenimiento; si no hay
   ninguna reseña o falla la lectura, la sección no se renderiza (return null).
```

Notas:
- Sin paginación en BD (mismo patrón que el resto del proyecto, ver sección 3):
  los filtros por fuente, estrellas y fecha se aplican en memoria sobre lo ya traído.
- Ítem "Reseñas" en `components/panel/admin-navigation.ts` (solo admin) y en
  la portada que consume esa configuración; su etiqueta se traduce desde
  `app/[locale]/admin/layout.tsx`. No se agregó a `STAFF_ITEMS` — es una
  vista analítica pensada para administración, no para moderación diaria de staff.
- Textos en `messages/{es,en}.json` bajo `Panel.reviews` (panel admin) y
  `Home.reviews` (sección pública).

---

## 12. Contactos e identidad progresiva

### 12.1 Modelo de datos

- `contact` es una tabla independiente de `user`. Representa a una persona
  identificable (por correo o teléfono) con o sin cuenta de autenticación.
- Las tablas `climbPost`, `campingPost`, `boulderPost`, `postReply` y
  `reservation` conservan su campo de contacto original (`contactInfo`) y ahora
  tienen una FK nullable `contactId` que apunta a `contact`.
- `contact.userId` une los datos anónimos previos con una cuenta: por correo, solo
  después de un código correcto (sección 25); por teléfono, solo después de que el equipo
  verifique el número por WhatsApp (sección 35).

### 12.2 Normalización y autodetección

- `lib/contacts/normalize.ts` detecta si una cadena es un correo válido o un
  número de teléfono (WhatsApp), normaliza el correo a minúsculas y el
  teléfono a formato E.164 (+573...).
- `components/contact-field.tsx` es el campo único reutilizable en todos los
  formularios públicos; muestra un indicador de correo o teléfono mientras el
  usuario escribe.
- `lib/contacts/upsert.ts` busca o crea el registro `contact` y actualiza
  `lastSeenAt` y `submissionCount` en un solo `INSERT … ON CONFLICT` (dos envíos
  simultáneos ya no chocan). No es una Server Action. Falla de forma silenciosa: nunca bloquea
  el envío original.

### 12.3 Flujo de registro

- El login (`components/auth/login-form.tsx`) acepta un solo campo
  "Correo o WhatsApp" y llama a `signIn.email` o `signIn.phoneNumber` de
  Better Auth según la detección.
- El registro (`lib/auth/actions.ts::registerWithEmailOrPhone`) permite crear
  cuenta con correo o teléfono. Para teléfono se genera un correo técnico
  placeholder (`phone-<digitos>@phone.elhigueron.xyz`) porque Better Auth aún
  requiere un email en el registro base; el `phoneNumber` del usuario se
  escribe después en la fila `user`.
- Con correo la cuenta se crea **después** del código (sección 25, `claimVerifiedEmail`). Con
  teléfono se crea **en el momento**, con el teléfono sin verificar, y `lib/contacts/claim.ts`
  (`claimVerifiedPhone`) le entrega su contacto cuando el equipo verifica el número en el panel
  (sección 35). Mientras tanto `/cuenta` no muestra lo hecho con ese teléfono. `lib/contacts/link.ts` se borró el 2026-12-08: unía el teléfono sin
  comprobarlo.

### 12.4 Verificación

- **Correo:** con códigos (sección 25).
- **Teléfono:** por WhatsApp, al revés que el correo: la página muestra el código, la persona lo
  envía al número del negocio y alguien del equipo lo compara a mano en el panel (sección 35).
- El plugin `phoneNumber` de Better Auth está habilitado solo para entrar con teléfono
  y contraseña. Sus rutas de código siguen cerradas (sección 24.2).

### 12.5 Paneles y backfill

- `/cuenta/publicaciones` y `/cuenta/reservas` consultan a través de
  `contact.userId` y muestran datos reales del visitante autenticado
  (`lib/cuenta/queries.ts`), solo para contactos vinculados **y comprobados** (correo con
  `emailVerified`, teléfono con `phoneVerified`; `userContactIdsQuery`); no ofrecen
  edición. La portada `/cuenta` cuenta con la misma regla de contactos
  (`lib/cuenta/activity.ts`, sección 31.2).
- `/admin/contactos` es un directorio de contactos con conteo de
  interacciones y estado de vinculación a cuenta.
- `pnpm db:backfill-contacts` (`scripts/backfill-contacts.ts`) recorre los
  datos históricos de las 6 fuentes, normaliza contactos y llena las FK
  `contactId` de forma idempotente (salta filas ya vinculadas).

### 12.6 Privacidad

- Los contactos son PII. El backfill y los formularios públicos preservan el
  texto original sin revelar si un contacto ya existe.
- Solo los administradores pueden ver el directorio de contactos; el panel
  `/cuenta` solo expone las interacciones del usuario autenticado.
- El contacto puede eliminarse desde `/admin/contactos`; las filas
  relacionadas (posts, reservas, rentas) mantienen su campo de contacto
  original como histórico, pero la FK `contactId` se pone en `NULL`.

---

## 13. Auditoría 2026-09-15

Pasada de auditoría enfocada en verificación con herramientas (no solo lectura
manual): se corrió `pnpm lint`, `npx tsc --noEmit` y `pnpm build` sobre todo el
repo, algo que no estaba documentado como hecho en las auditorías anteriores.
El código de negocio de Usuarios/Reservas/Comentarios ya estaba en buen estado
(validación server-side con zod, guardas de autorización, sin N+1 evidentes en
`lib/reservas/*`, `lib/replies/*`, `lib/{muro,camping,boulder,comunidad}/post-actions.ts`
— confirmado leyendo cada uno). Se encontraron y corrigieron 3 problemas reales:

1. **Bug real (rompía el panel admin/staff):**
   `components/panel/panel-shell.tsx` usaba el ícono `Star` (item de nav
   "Reseñas", agregado en la sección 11.b) sin importarlo de `lucide-react` —
   `tsc` lo marcaba como `Cannot find name 'Star'`. En esa fecha,
   `next.config.mjs` tenía `typescript.ignoreBuildErrors: true`, por lo que
   no rompía `pnpm build`, pero sí habría roto el render en producción
   (`ReferenceError: Star is not defined`) apenas alguien con rol
   administrador abriera el panel. Corregido agregando el import. Esa
   excepción de build se retiró después; el estado vigente está en la sección 11.
2. **Deuda de tipos en `lib/auth/user-actions.ts::createUserAction`:** el
   `role` que pasa esta app a `auth.api.createUser` (`"administrador" |
   "staff" | "visitante"`, definido en `lib/auth.ts` vía
   `user.additionalFields.role`) no coincide con el tipo `"user" | "admin"`
   que espera el plugin `admin()` de Better Auth para su propio concepto de
   rol (no usado por esta app). Funcionaba en runtime porque el plugin solo
   escribe el string recibido en la columna `role`, pero rompía `tsc
   --noEmit`. Se documentó con un comentario y un cast explícito en vez de
   `any`.
3. **`tsconfig.json` no excluía `corporate-ai-chatbot/`** (sub-proyecto Vite
   independiente, ver sección 1), así que `tsc --noEmit` sobre la raíz fallaba
   con un error de ese sub-proyecto (`allowImportingTsExtensions`) que no
   tiene nada que ver con la app principal. Se agregó `corporate-ai-chatbot`
   al `exclude`.

Después de estos 3 cambios: `pnpm lint` → 0 errores (23 warnings, todas del
React Compiler sobre patrones de `react-hook-form`/`useRef`/componentes
`ui/*` de shadcn preexistentes, no relacionadas con Usuarios/Reservas/
Comentarios); `npx tsc --noEmit` → 0 errores; `pnpm build` → compila y
genera las 118 páginas correctamente.

**Pendiente en esta auditoría del 2026-09-15; resuelto el 2026-09-18:**
los índices recomendados en `postReply(post_type, post_id)`,
`climbPost(route_id)`, `boulderPost(boulder_name)` y las columnas `status` de
posts/reservas no se aplicaron en la pasada del 15 por falta de autorización
para tocar Neon. Posteriormente se declararon en `lib/db/schema.ts`, se
generaron en `drizzle/0012_cultured_cardiac.sql` y se aplicaron con
`pnpm db:push` autorizado (secciones 3 y 14). **No siguen pendientes.**

**Actualización 2026-09-15 (2):** un usuario reportó en runtime
`MISSING_MESSAGE: Could not resolve 'Comunidad.form.title'` al abrir
`/comunidad`. Causa: `app/[locale]/comunidad/page.tsx` llama a
`t("form.title")` pero el objeto `Comunidad.form` en `messages/es.json` y
`messages/en.json` nunca tuvo una key `title` (sí tenía todos los demás
campos del formulario). Corregido agregando `"title"` a `Comunidad.form` en
ambos idiomas ("Publica tu plan" / "Publish your plan").

Este tipo de bug (key de traducción faltante) **no lo detectan** `tsc`,
`eslint` ni `pnpm build` — `next-intl` resuelve las keys en runtime, no en
build time. Se corrió un script ad-hoc de una sola vez (no se dejó en el
repo) que compara, para archivos con un único `useTranslations`/
`getTranslations(<string literal>)` sin ambigüedad de scope, cada `t("...")`
contra `es.json`/`en.json`: no encontró más keys faltantes bajo ese criterio.
No cubre llamadas con namespace dinámico/objeto (`getTranslations({ locale,
namespace })`) ni archivos con varios `t` en distintos scopes — para esos
casos no hay una forma barata y confiable de verificar estáticamente; si se
quiere blindar esto a futuro, la opción real es tipar los mensajes con
`next-intl` (`declare module 'next-intl' { interface AppConfig { Messages:
... } }`) para que `tsc` sí marque las keys faltantes como error de tipos.

**Actualización 2026-09-15 (3):** el usuario confirmó explícitamente eliminar
`corporate-ai-chatbot/` (era la única operación destructiva pendiente de
confirmación de las auditorías anteriores). Antes de borrar se verificó de
nuevo, con el repo ya sin esa carpeta:
- 0 referencias a `corporate-ai-chatbot` en `app/`, `components/`, `lib/` o
  `package.json` de la raíz (ya se sabía, pero se re-confirmó justo antes de
  borrar).
- El chatbot real (`components/chat-bot.tsx`, montado desde
  `components/layout-shell.tsx`, y su endpoint `app/api/chat/route.ts`) no
  vive dentro de esa carpeta ni depende de ella en absoluto.
- Se limpiaron las 2 referencias de configuración que solo existían para
  *excluir* esa carpeta del tooling de la app principal:
  `tsconfig.json` (`exclude`) y `eslint.config.mjs` (`ignores`) — ya no hacen
  falta.
- Después de borrar: `npx tsc --noEmit` → 0 errores, `pnpm lint` → 0 errores,
  `pnpm build` → compila y genera las 118 páginas, incluida `/api/chat`
  (el endpoint del chatbot real) sin cambios.

**Observación menor, no bloqueante:** `pnpm build` (Turbopack) emite una
advertencia de "Encountered unexpected file in NFT list" con traza hacia
`lib/equipos/actions.ts` (por `path.join(process.cwd(), ...)` en
`uploadEquipmentImageAction`, mismo patrón ya usado en
`lib/announcement/actions.ts`). Es solo una advertencia de tracing de
Turbopack, no falla el build ni afecta el resultado; si se quiere eliminar el
ruido, se podría marcar esa línea con `/* turbopackIgnore: true */`, pero no
se tocó en esta pasada para no arriesgar el comportamiento de subida de
imágenes en producción sin poder probarlo contra un hosting real.

---

## 14. Auditoría 2026-09-15 (2ª) → 2026-09-18 (índices de BD)

Re-auditoría completa siguiendo el mismo criterio de la sección 13 (verificación
con herramientas, no solo lectura manual):

- `pnpm lint` → **0 errores** (mismos 23 warnings ya documentados en la sección
  13: patrones `react-hook-form`/`useRef`/`Math.random`/`setState` en efecto de
  componentes `ui/*` de shadcn y hooks preexistentes — ninguno nuevo, ninguno en
  el flujo de Usuarios/Reservas/Comentarios).
- `npx tsc --noEmit` → **0 errores**, antes y después del cambio de esquema.
- Revisión manual dirigida (sin cambios, ya cumplían buenas prácticas):
  - `lib/reservas/actions.ts` — validación zod server-side completa (fechas ISO,
    llegada no pasada, salida ≥ llegada, límites de longitud), no confía en el
    cliente. Sin hallazgos.
  - `lib/replies/reply-actions.ts` — guardas de moderador presentes en las 2
    Server Actions de mutación, validación zod en el submit público. Sin
    hallazgos.
  - `lib/cuenta/queries.ts::getMyPublications` — 4 selects vía `Promise.all`
    (no secuenciales), cada uno con `inArray(contactId, contactIds)`: no es N+1.
  - `lib/equipos/queries.ts::buildCatalog` — 3 queries en paralelo
    (`Promise.all`) + un solo `GROUP BY` para la disponibilidad agregada, unión
    en memoria con `Map`: no es N+1.
  - `lib/reviews/aggregate.ts::fetchAllRawReviews` — 4 selects en paralelo, sin
    loops con queries dentro. Sin hallazgos.
  - `lib/contacts/upsert.ts` — 1 select + 1 update/insert por submission (no
    hay loop), falla silenciosamente sin bloquear el submit original. Sin
    hallazgos.
  - `lib/replies/reply-queries.ts::getPublicRepliesByPosts` — ya documentado
    como "no es N+1" en su propio comentario (una sola query con `inArray`
    sobre todos los ids de la página); confirmado.

**Cambio aplicado — índices de base de datos (el único pendiente de rendimiento
que quedaba abierto desde la sección 3/13):**

- `lib/db/schema.ts`: se agregó el 3er argumento de `pgTable` (array de
  `index()`) a `session`, `climbPost`, `chatMessage`, `reservation`,
  `campingPost`, `boulderPost` y `postReply`, cubriendo exactamente los
  candidatos que ya estaban priorizados (ver sección 3 actualizada).
- `pnpm db:generate` generó `drizzle/0012_cultured_cardiac.sql` — 10
  `CREATE INDEX`, ninguna otra operación. Es aditivo y no destructivo (no
  reescribe filas, no cambia tipos, no puede romper una query existente).
- El usuario autorizó explícitamente aplicarlo contra Neon: se corrió
  `pnpm db:push`, que confirmó `[✓] Pulling schema from database...` /
  `[✓] Changes applied` sin errores. Los 10 índices ya existen en la base de
  datos real de producción.

**No se encontró deuda técnica nueva** de las categorías pedidas (código
muerto, validaciones faltantes en reservas/comentarios, fugas de memoria,
renderizados excesivos): el código de negocio de Usuarios/Reservas/Comentarios
ya estaba, y sigue estando, en buen estado tras las auditorías de las secciones
2.1, 4 y 13. **Nota de vigencia:** las referencias a borradores de aquella
auditoría no describen ya los paneles actuales: reservas de admin/staff y los
listados de cuenta usan datos reales (sección 9). Siguen en borrador las vistas
`/staff/publicaciones` y `/staff/contenido` (el aviso legal se cerró el 2026-12-06 sin
página aparte, y `/historia` es pública desde el 2026-12-08; sección 9). No completar esos
borradores sin confirmación.

---

## 15. Auditoría 2026-09-20/22 — Almacenamiento de imágenes/media → migrado a Cloudflare R2

Auditoría solicitada por el usuario sobre rendimiento de carga de imágenes.
**Migración completada e implementada** (238 archivos subidos, código
actualizado, `public/media` eliminado del working tree).

### 15.1 Estado encontrado (diagnóstico inicial, 2026-09-20)

- **`next.config.mjs` tiene `images: { unoptimized: true }`**: la
  optimización de imágenes de Next.js (`next/image`) está completamente
  desactivada en todo el sitio. Cada `<Image>` se sirve en su resolución y
  formato original, sin redimensionar ni convertir a WebP/AVIF ni cachear vía
  el Image Optimizer de Vercel. Es la causa principal del problema de
  rendimiento reportado.
- **`public/media/` pesa ~143 MB en 238 archivos** (JPG en su mayoría,
  promedio ~626 KB/archivo, picos de ~2.4 MB), commiteados directamente al
  repo. Esto ya infló `.git` a **~1.4 GB**, lo que hace más lentos los
  clones/checkouts y cada build/deploy en Vercel que empaqueta `public/`.
- **Rutas hardcodeadas a `/media/...`** en al menos 13 archivos:
  `app/[locale]/galeria/page.tsx` (232 entradas hardcodeadas, es la fuente
  principal), `boulder/page.tsx`, `camping/page.tsx`, `el-lugar/page.tsx`,
  `visita/page.tsx`, `escalada/page.tsx`, `equipos/page.tsx`, `historia/page.tsx`,
  `contacto/page.tsx`, `[locale]/page.tsx` (home), `muro/page.tsx` +
  `RouteGuideSection.tsx`, y en `lib/`: `lib/boulder/boulders.ts`,
  `lib/eventos/{config,plantillas}.ts`, `lib/equipos/actions.ts`,
  `lib/announcement/actions.ts`, `components/navbar.tsx`,
  `components/admin/admin-announcement-section.tsx`.
- **El Muro (contenido generado por visitantes) ya usa Cloudinary**
  (`components/muro/media-uploader.tsx`, subida sin firmar desde el
  navegador vía `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`/`UPLOAD_PRESET`) — es la
  única parte del sitio que ya resolvió correctamente el problema de
  almacenamiento externo, pero no se extendió al resto.
- **Confirmación de una limitación ya documentada (secciones 6.b y 7.b):**
  `uploadEquipmentImageAction` (`lib/equipos/actions.ts`) y
  `uploadAnnouncementImageAction` (`lib/announcement/actions.ts`) escriben
  con `fs.writeFile` directamente en `public/media/Equipos/` y
  `public/media/Novedades/` respectivamente. Ya estaba documentado que esto
  "solo funciona en entornos con disco escribible" y que en hosting
  serverless de solo lectura (Vercel) devuelve el error `read_only` — esta
  auditoría lo confirma como un problema activo (no solo teórico) que se
  resuelve de raíz con la misma migración de almacenamiento externo.

### 15.2 Decisión — dos almacenamientos de imágenes a propósito

El usuario decidió **Cloudflare R2** para las imágenes estáticas del sitio
(galería, boulder, camping, naturaleza, equipos, novedades), manteniendo
**todo el código en Vercel** (no se migra el hosting de la app). El Muro
(contenido generado por visitantes) **se queda en Cloudinary** — es una
decisión explícita de mantener dos almacenamientos distintos, no una
inconsistencia:

| | Qué guarda | Quién sube | Dónde |
|---|---|---|---|
| **Cloudflare R2** | Fotos propias del sitio (galería, boulder, camping, naturaleza, logos, fotos de equipos, imágenes de novedades) | El equipo/admin, vía panel o el script de migración | `lib/storage/r2.ts` |
| **Cloudinary** | Fotos/videos que suben los visitantes en sus publicaciones del Muro | Cualquier visitante, sin cuenta | `components/muro/media-uploader.tsx` |

### 15.3 Implementación

**Cliente R2 (`lib/storage/r2.ts`):** wrapper sobre `@aws-sdk/client-s3`
(API S3-compatible de R2). `getEnv()` valida cada variable requerida
(`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
`R2_BUCKET_NAME`, `R2_PUBLIC_URL`) al usarla, para fallar con un mensaje
claro en vez de un error críptico del SDK. Expone `uploadToR2(key, buffer,
contentType)`, `r2ObjectExists(key)`, `listR2Objects(prefix)` y
`getR2PublicUrl(key)` (construye la URL pública a partir de `R2_PUBLIC_URL` +
key, con cada segmento de ruta `encodeURIComponent`-eado para soportar
nombres con espacios como `"Muro bendito sea"`).

**Migración de las 238 imágenes existentes (`scripts/migrate-media-to-r2.ts`,
`pnpm migrate:media-to-r2`):** script de una sola vez, ejecutado ya contra el
bucket de producción. Recorre `public/media/` recursivamente, sube cada
archivo a R2 usando la misma ruta relativa como key (ej.
`"Boulders/Img17.jpg"`), es **idempotente** (usa `HeadObjectCommand` para
saltar objetos que ya existen, salvo que se pase `--force`), y escribe
`scripts/media-r2-mapping.json` (`"/media/<path>" → "<URL pública de R2>"`)
para poder scriptear el reemplazo de referencias en el código. Resultado real
de la corrida: **238/238 archivos subidos**, verificado además con un
`curl` directo a la URL pública (200 OK, mismo tamaño en bytes que el
archivo original).

**Reemplazo de referencias hardcodeadas:** se reemplazaron las rutas
`/media/...` por la URL pública de R2 correspondiente en los 17 archivos
identificados en la sección 15.1 (`galeria/page.tsx`, `boulder/page.tsx`,
`camping/page.tsx`, `el-lugar/page.tsx`, `visita/page.tsx`,
`escalada/page.tsx`, `equipos/page.tsx`, `historia/page.tsx`,
`contacto/page.tsx`, `[locale]/page.tsx`, `muro/page.tsx` +
`RouteGuideSection.tsx`, `navbar.tsx`, `lib/boulder/boulders.ts`,
`lib/eventos/{config,plantillas}.ts`), usando el mapeo generado por el
script de migración (script temporal, no se dejó en el repo). El único caso
que no era un literal estático (`app/[locale]/camping/page.tsx`, la galería
de fogatas, que construía la ruta con un template literal
`` `/media/Camping/${img}` ``) se reescribió como un array de URLs completas
de R2, igual que el resto.

**Hallazgo durante la migración — 23 imágenes de la galería ya estaban
rotas:** al cruzar cada `src` de `galeria/page.tsx` contra los archivos
reales de `public/media` antes de subirlos, aparecieron **23 entradas
(de las 232) que apuntaban a archivos que ya no existían en disco** —
imágenes borradas del repo en algún momento sin quitar su entrada del array,
en las categorías escalada, boulder, camping y naturaleza. Ya estaban rotas
en producción (ícono de imagen caída) antes de esta migración, no es algo
que haya causado la migración. Se optó por **eliminar esas 23 entradas** del
array (mostrar un espacio vacío/broken es peor que mostrar una foto menos) en
vez de dejarlas o inventar una URL. La galería quedó con **209 fotos reales**
en vez de 232. Si el propietario tiene esas fotos originales, puede volver a
agregarlas subiéndolas con `pnpm migrate:media-to-r2` y añadiendo la entrada
correspondiente al array.

**`uploadEquipmentImageAction`/`uploadAnnouncementImageAction` migradas a
R2:** ya no usan `fs.writeFile`/`mkdir` (que fallaban con `EROFS` en Vercel,
ver secciones 6.b/7.b) — ahora llaman `uploadToR2(`Equipos/<archivo>`, ...)` /
`uploadToR2(`Novedades/<archivo>`, ...)` y devuelven la URL pública de R2
directamente. El tipo de error `"read_only"` se quitó de ambos result types
y de `messages/{es,en}.json` (`Panel.equipos.uploadErrors`,
`Panel.announcement.uploadErrors`) porque ya no puede ocurrir. **Este bug
está resuelto de raíz**, no solo documentado: subir una foto de equipo o de
una novedad desde el panel admin en producción ahora funciona.

**`listMediaImagesAction` (`lib/announcement/actions.ts`):** en vez de
recorrer `public/media` con `readdir`, llama `listR2Objects("")` y devuelve
las URLs públicas completas (antes devolvía rutas `/media/...`. El selector
"Elegir imagen existente" de `admin-announcement-section.tsx` se actualizó
para mostrar solo el nombre de archivo (`image.split("/").pop()`) en vez de
hacer `.replace("/media/", "")` sobre una URL absoluta.

**`next.config.mjs`:** se quitó `images.unoptimized: true`. Ahora
`images.remotePatterns` se calcula leyendo el hostname de `R2_PUBLIC_URL` en
tiempo de build (`new URL(process.env.R2_PUBLIC_URL).hostname`), así que
funciona igual con el subdominio `pub-xxxx.r2.dev` o con un dominio propio
conectado más adelante sin tocar código. Con esto, Next.js/el Image
Optimizer de Vercel **sí redimensiona y convierte a WebP/AVIF** cada
`<Image>` que apunta a R2 (antes se servía el original tal cual). El Muro
sigue usando `<img>` plano hacia Cloudinary (`post-media-gallery.tsx`), no
necesita `remotePatterns`.

**URLs R2 unificadas (2026-11):** las URLs hardcodeadas
`https://pub-xxxx.r2.dev/...` que había en páginas y datos (`app/**`,
`lib/eventos/*`, `lib/boulder/boulders.ts`, `components/navbar.tsx`) se
reemplazaron por `R2_BASE_URL` (`lib/media/r2-url.ts`), que deriva de
`NEXT_PUBLIC_R2_PUBLIC_URL ?? R2_PUBLIC_URL` (con fallback al `.r2.dev`).
`NEXT_PUBLIC_R2_PUBLIC_URL` es la variante pública para el único componente
cliente con imagen R2 (`navbar.tsx`); en `.env.example` está documentado que
debe apuntar al mismo host que `R2_PUBLIC_URL`.

**`public/media/` eliminado del working tree** (238 archivos, ~143 MB) tras
verificar que todo el código ya apunta a R2.

**Verificación:** `pnpm lint` → 0 errores (mismos 23 warnings preexistentes
de la sección 13, ninguno nuevo). `npx tsc --noEmit` → 0 errores. `pnpm
build` → compila y genera las 118 páginas, incluida `/galeria`. Prueba
manual contra el bucket real: `curl` a una URL de R2 migrada devuelve `200
image/jpeg` con el mismo tamaño en bytes que el archivo original.

**Variables de entorno nuevas (`.env.example`):** `R2_ACCOUNT_ID`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`,
`R2_PUBLIC_URL`, y se documentaron también las de Cloudinary
(`NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`/`NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`,
ya usadas por el Muro pero que no estaban en el archivo de ejemplo). Hay que
configurarlas en Vercel (Production **y** Preview) **en el build**, no solo
en runtime: `/[locale]/galeria` es ISR y `getGalleryImages()` lista el
bucket durante `next build`. Si faltan, `getGalleryImages()` avisa y
devuelve `[]` para no tumbar el deploy; las fotos y las subidas admin
siguen requiriendo las variables.

### 15.4 Historial de git reescrito (2026-09-22, autorizado explícitamente por el usuario)

El usuario pidió explícitamente reducir el peso de `.git` (que había quedado
en ~1.4 GB por las 143 MB de fotos commiteadas históricamente) y autorizó
como excepción puntual que el agente ejecutara los comandos de git para
esto (`AGENTS.md` normalmente prohíbe que el agente corra git — el
desarrollador lo maneja manualmente; esta fue la única excepción concedida).

- Backup previo: `git clone --mirror` completo a
  `El-higueron-backup-mirror.git` (fuera del repo) antes de tocar nada.
- `git filter-repo --invert-paths --path public/media --force` reescribió
  **todos** los commits quitando `public/media` de la historia completa.
  Esto cambia el hash de cada commit — cualquier otro clon local del repo
  queda desincronizado y debe re-clonar.
- `.git` local: **1.4 GB → ~4.9 MB**.
- `git push origin main --force` aplicó la historia limpia en GitHub.
- Se borraron 8 de las 11 ramas remotas `v0/kevinleonardogm01-*` (relacionadas
  con la integración v0.dev) que todavía referenciaban el historial viejo,
  dejando solo las 3 más recientes (commit `2026-08-15`:
  `813acd28`/`c2e5c5c4`/`d89068d3`) — decisión explícita del usuario, no se
  borraron sin confirmar.
- **No se puede limpiar del todo:** los refs `refs/pull/*` de Pull Requests
  cerrados/mergeados los administra GitHub internamente y no se pueden
  borrar con `git push`; mientras existan, GitHub retiene los objetos viejos
  aunque `main` y las ramas ya estén limpias.

### 15.5 Flujo de trabajo local para imágenes estáticas (carpeta gitignored + sync)

A petición del usuario, `public/media/` volvió a existir **solo como carpeta
de trabajo local** (no se sube a git, ver `.gitignore`) que refleja el
bucket de R2. El flujo para agregar/editar/borrar imágenes del sitio:

```
public/media/**  (local, gitignored)  ⇄  pnpm media:sync / media:download  ⇄  Cloudflare R2 (fuente de verdad)
```

- **`pnpm media:download`** (`scripts/media-download.ts`): descarga el
  bucket completo a `public/media/`, preservando la estructura de carpetas.
  Se usa para poblar la carpeta la primera vez o para traer cambios que
  alguien hizo directo en el dashboard de Cloudflare.
- **`pnpm media:sync`** (`scripts/media-sync.ts`): compara cada archivo
  local contra R2 por hash (**MD5 local vs. `ETag` remoto** — válido porque
  `uploadToR2` siempre hace `PutObject` de una sola parte, nunca multipart;
  si en el futuro se sube algo por multipart el ETag ya no sería un MD5
  simple y esta comparación habría que revisarla) y sube lo nuevo/modificado.
  Por defecto **no borra nada en R2** que ya no exista localmente, solo lo
  reporta; hay que pasar `--prune` para que sí actúe como mirror completo
  (equivalente a `rsync --delete`). `--dry-run` para previsualizar sin tocar
  nada. Ambos scripts reutilizan `lib/storage/r2.ts`
  (`listR2ObjectsDetailed`, `uploadToR2`, `deleteFromR2`).
- **Separación de responsabilidades:** el sync resuelve el *almacenamiento*.
  Qué páginas *muestran* cada imagen sigue siendo cosa del código para las
  páginas curadas (home, boulder, camping, equipos, etc. — ahí una foto
  nueva sigue necesitando una línea de código nueva con su URL), **excepto
  la Galería**, que ahora es 100% automática (ver 15.6).

### 15.6 Galería 100% dinámica desde R2 (ya no es un array hardcodeado)

A petición explícita del usuario, `app/[locale]/galeria/page.tsx` dejó de
ser un array fijo de 209 entradas y pasó a listar **todo lo que haya** en
las carpetas de la galería del bucket de R2, en tiempo real:

- **`lib/media/gallery.ts::getGalleryImages()`**: llama
  `listR2Objects("")` y filtra/clasifica por carpeta de nivel superior vía
  `GALLERY_FOLDERS` (`"Muro bendito sea"` → `escalada`, `Boulders` →
  `boulder`, `Camping` → `camping`, `Naturaleza-paisajes` → `naturaleza`).
  Cualquier otra carpeta del bucket (`Equipos/`, `Novedades/`, logos sueltos)
  se ignora a propósito — no es contenido de galería. Solo extensiones de
  imagen conocidas (`IMAGE_EXTENSIONS`).
- **`app/[locale]/galeria/page.tsx`** pasó de `"use client"` con el array
  hardcodeado a **Server Component async** que llama `getGalleryImages()` y
  se lo pasa a un componente cliente nuevo. Tiene
  `export const revalidate = 60`: Next.js (ISR) vuelve a consultar R2 como
  máximo cada 60 segundos, así que **agregar/editar/borrar una foto con
  `pnpm media:sync` se refleja en la Galería sin necesidad de redeploy**,
  con un pequeño delay de hasta 1 minuto.
- **`components/galeria/gallery-grid.tsx`** (nuevo, `"use client"`):
  contiene toda la interactividad que antes vivía en `page.tsx` (filtro por
  categoría, lightbox con navegación anterior/siguiente) sin cambios de UX,
  recibiendo `images: GalleryImage[]` por prop en vez de leer el array
  global. Muestra `t("empty")` (nueva key en `messages/{es,en}.json` bajo
  `Galeria`) si una categoría no tiene fotos.
- **Trade-off aceptado:** las 209 fotos ya no tienen alt-text/descripción
  curada individual (era texto escrito a mano por foto en el array viejo,
  ej. "Escalador en ruta Bendito Sea 5.13a") — el alt ahora es genérico, la
  etiqueta de la categoría traducida (`t("filters.<categoria>")`). Es el
  costo explícito de que la lista sea 100% automática; si en el futuro se
  quiere recuperar descripciones por foto habría que guardar esos metadatos
  en algún lado (ej. una tabla en Neon o un JSON de metadatos junto a las
  imágenes), no en R2 (que solo guarda el archivo).

### 15.7 Carga progresiva de imágenes con porcentaje real (2026-09-23)

Objetivo del usuario: que la página sea interactiva antes de que las imágenes
terminen de cargar, y que cada imagen muestre un **anillo de progreso con el
% real de descarga** (no un spinner indeterminado) mientras baja.

Componentes nuevos:

- **`hooks/use-in-viewport.ts`**: wrapper de `IntersectionObserver` que
  reporta `inView` en ambas direcciones (entra Y sale). `rootMargin`
  por defecto `"600px 0px"` = precarga ~600px antes de ser visible y libera
  ~600px después de salir. NO es "lazy una sola vez": el contenido se
  desmonta/libera al alejarse.
- **`lib/media/next-image-url.ts::getNextImageProxyUrl(src, w, q)`**: construye
  la URL `/_next/image?url=...&w=...&q=...` igual que `next/image`. Se usa
  para `fetch()`ear la imagen **desde el mismo origen** (sin CORS con R2) y ya
  redimensionada por el optimizer de Next/Vercel. Los `w` deben existir en
  `deviceSizes`/`imageSizes` por defecto (usamos 640 y 1200).
- **`components/media/progressive-image.tsx`** (`"use client"`): la pieza
  central. Mientras `inView` es true hace `fetch()` + `response.body.getReader()`
  y calcula `received/content-length * 100` para pintar un anillo SVG con el
  % real. Al terminar crea un `Blob` → `URL.createObjectURL` → `<img>`.
  - Al salir del viewport: `URL.revokeObjectURL` + reset (libera memoria; al
    volver, el caché HTTP del navegador hace la re-descarga casi instantánea).
  - Abort del fetch al desmontar (`AbortController` en el cleanup del effect).
  - Si el fetch falla o no hay body streameable: fallback silencioso a un
    `<img src={src original}>` normal.
  - **Limitación:** si la respuesta no trae `Content-Length` (ej. chunked),
    el anillo queda en 0% y salta a 100% al terminar — no se puede calcular
    el % sin el total. Es un límite del protocolo, no un bug.
  - Modos: `fill` (absolute inset-0, el padre define tamaño — igual que
    `<Image fill>`) y `natural` (respeta el aspect ratio intrínseco, con
    placeholder de altura fija mientras descarga — usado para fotos únicas
    de posts y para el lightbox).

Dónde se usa:

- **Galería** (`components/galeria/gallery-grid.tsx`): los ~209 tiles usan
  `ProgressiveImage` con `optimizeWidth={640}`; el **lightbox** también
  (`mode="natural"`, `optimizeWidth={1200}`) — la foto grande es la que más
  tarda y es donde el % real más se aprecia. Las cajas del grid existen todas
  en el DOM (placeholders baratos con aspect-ratio fijo), pero **solo se
  descargan las que están a ≤600px del viewport** y se liberan al alejarse —
  no hay botón "ver más", es automático con el scroll.
- **Muro / Camping / Boulder** (`components/muro/post-media-gallery.tsx`):
  las imágenes de publicaciones (Cloudinary) usan `ProgressiveImage` con
  fetch directo a `res.cloudinary.com` (Cloudinary sí expone CORS
  cross-origin). Post de 1 foto → `mode="natural"` (aspect ratio real, cap
  `max-h-[430px]`); carrusel de varias → `mode="fill"` en caja `h-80` con
  `object-contain`. Los videos NO pasan por ProgressiveImage (siguen siendo
  `<video controls>` nativo).

Otras optimizaciones de la misma tanda:

- **`sizes` en todos los `<Image fill>`** (~60 instancias en 17 archivos):
  antes Next asumía `100vw` para todas y servía imágenes de hasta 3840px a
  thumbnails de ~300px. Ahora cada una declara su tamaño real según el grid
  (`(min-width: 1024px) 25vw, ...` etc.). Es el cambio que más bytes ahorra
  en páginas con grillas.
- **`preconnect`** a `R2_PUBLIC_URL` y `https://res.cloudinary.com` en
  `app/[locale]/layout.tsx` — React 19 eleva los `<link>` al `<head>`.
- **`priority`** quedó solo en las imágenes hero above-the-fold de cada
  página (home, camping, boulder, muro, escalada, visita, el-lugar, historia,
  equipos, evento-hero, route/boulder-page-layout) — el resto carga lazy
  por defecto y no compite con el JS crítico.

**Nota sobre medición real:** el % que ve el usuario refleja bytes del
`/_next/image` proxy (para R2) o de Cloudinary directo (para posts), no el
peso original del JPEG en R2 — es lo correcto porque es lo que realmente
viaja por el cable al navegador.

---

### 15.8 Limpieza de imágenes sin uso (2026-12-02)

Regla: **una imagen solo se borra de R2 si nada más la usa.**

Solo son borrables los archivos de `Equipos/` y `Guias/` con el nombre que pone
el panel (`<nombre>-<13 dígitos>.<ext>`). Nunca se tocan los agregados a mano, las
demás carpetas, `Novedades/` (el panel permite reutilizarlas) ni las fotos de
`EQUIPMENT_CATEGORY_IMAGES`.

**Automática** (`lib/storage/unused-images.ts::deleteImageIfUnused`): se ejecuta
con `after()`, tras guardar, al borrar o cambiar la imagen de una guía o equipo.
- Antes de borrar busca el archivo en `equipment_item` (incluye equipos ocultos,
  cuyo historial muestra la foto), `guide`, `guide_link` y `site_announcement`.
- Solo corre con `VERCEL_ENV=production`: una copia local podría compartir el
  bucket con otra base de datos.
- Si falla, la imagen se queda y el panel no muestra error.

**Manual** (`pnpm media:clean`, `scripts/media-clean.ts`): para lo acumulado y lo
subido sin guardar. Muestra la lista; solo borra con `--apply`. Busca en **todas**
las tablas y en el código, e ignora lo subido hace menos de 24 horas.

Reglas para cambios futuros:
- Una foto subida por el panel y fija en el código va **solo** en
  `lib/equipos/category-images.ts`. `lib/storage/panel-images.test.ts` falla si
  aparece en otro archivo (`npx tsx --test lib/storage/panel-images.test.ts`).
- Una columna nueva que guarde imágenes de estas carpetas debe agregarse a
  `isImageInUse`.
- Si hay copia local en `public/media/`, `pnpm media:sync` volverá a subirla.
- `media:sync --prune` no sirve para esto: borra todo lo que no esté en local.

---

### 15.9 Fotos servidas por un Worker de Cloudflare (2026-12-04)

**Problema.** Las fotos se servían desde `pub-b8789ea28b254e56a01798832eb96334.r2.dev`.
Cloudflare limita la velocidad de esa dirección y no la recomienda para un sitio
publicado. El optimizador de imágenes espera 7 segundos; si la foto no llega, la
deja sin mostrar y registra `upstream image response timed out` (más de 450 veces el
2026-12-03 en `/admin/errores`).

**Por qué no `media.elhigueron.xyz`.** R2 solo acepta un dominio propio si Cloudflare
administra el dominio. `elhigueron.xyz` lo administra Vercel (`ns1.vercel-dns.com`):
moverlo exige copiar a mano los registros del sitio y del correo (Resend).

**Solución.** Un Worker de Cloudflare entrega los archivos del bucket:
`https://media-elhigueron.kevinleonardogm01.workers.dev`. Sin cambios de dominio.

- Worker `media-elhigueron`, creado en el panel de Cloudflare (no está en este
  repositorio). Conexión: `MEDIA` → bucket `el-higueron-media`.
- Solo responde `GET` y `HEAD`. 404 si el archivo no existe, 405 a lo demás.
  `cache-control: public, max-age=86400`.
- Plan gratuito: 100.000 pedidos al día. Vercel guarda las fotos optimizadas, así
  que el Worker recibe pocos.
- `R2_PUBLIC_URL` y `NEXT_PUBLIC_R2_PUBLIC_URL` (`.env.local` y Vercel) apuntan al
  Worker. Las fotos nuevas del panel ya se guardan con esa dirección.
- `next.config.mjs` acepta también la dirección vieja (`LEGACY_R2_HOSTNAME`) para
  las páginas que Vercel ya guardó con ella. Se puede quitar cuando ninguna fila ni
  página la use.
- La dirección quedaba guardada en 30 filas: 28 en `equipment_item.image_url` y 2
  en `guide.logo_url`. **Cambiadas el 2026-12-04, después de publicar con las
  variables nuevas**: antes se comprobó que las 30 abrían en el Worker. Ya no queda
  ninguna fila con `r2.dev`. Las páginas publicadas de inicio, equipos, escalada,
  reservas y tarifas solo usan el Worker.
- Medido ese día en el sitio publicado, sin copia guardada: fotos optimizadas en
  2 a 5 segundos. Antes, una foto tardó 24 segundos y otras no llegaban.
- Los errores de fotos del panel (`upstream image response timed out`) venían del
  servidor local, que ya no guarda errores (24.5). Una falla del sitio publicado al
  optimizar fotos la registra Vercel, no este panel: revisar Vercel → Logs.
- Si más adelante Cloudflare administra el dominio, basta conectar el dominio al
  Worker o al bucket y repetir el cambio de variables y de filas.

## 16. Flujo de datos — Guías Profesionales (añadido 2026-11)

Sección pública de `/escalada` que muestra guías/agencias gestionadas desde el
panel (admin + staff). Reemplaza al antiguo modal hardcodeado
(`components/guides-modal.tsx`, eliminado) que solo listaba una guía fija
("Skale Peregrino").

```
components/admin/admin-guides-panel.tsx (client, admin + staff)
   │ createGuideAction / updateGuideAction / deleteGuideAction /
   │ reorderGuidesAction / uploadGuideLogoAction
   ▼
lib/guias/actions.ts ("use server")
   │ getModeratorSession() (admin + staff)
   │ zod guideSchema (name, phone, logoUrl, links[])
   │   - link.url: se normaliza con normalizeGuideLinkUrl (correo suelto →
   │     mailto:, teléfono → tel:, dominio sin esquema → https://) y luego debe
   │     ser http(s):// con host válido | mailto: | tel: (sin espacios)
   │   - link.icon ∈ GUIDE_LINK_ICONS (text, validado en app, no en BD)
   │ create/update usan db.batch() (guía + reemplazo de links, atómico)
   │ reorderGuidesAction(orderedIds) → position = índice, en un db.batch()
   │ uploadGuideLogoAction → R2 bajo prefijo "Guias/" (4 MB, jpeg/png/webp/avif)
   ▼
Neon Postgres: guide + guide_link (cascade)
   ▲
   │ lib/guias/queries.ts::getAllGuides()
   │   orderBy(position asc, createdAt asc) + links agrupados
   ▼
app/[locale]/escalada/page.tsx (server) → components/guias/professional-guides.tsx
   (sección "Guías Profesionales"; si no hay guías, no se renderiza)
```

Notas:

- `guide.position` ordena las guías; `guide_link.position` ordena los botones
  dentro de cada guía (orden de inserción). El panel usa botones "subir/bajar"
  que llaman `reorderGuidesAction` con el orden completo; sin biblioteca de
  drag & drop (decisión de no agregar dependencia).
- El logo es opcional; si no se sube, la tarjeta muestra un placeholder
  (`Compass`). El número de WhatsApp se guarda en `guide.phone` y se enlaza con
  `formatWhatsappUrl` (`https://wa.me/<dígitos>`).
- Íconos de botón extra: `lib/guias/types.ts` (`GUIDE_LINK_ICONS`) +
  `lib/guias/icons.tsx` (mapeo a lucide; TikTok no existe en lucide, es un SVG
  propio con `currentColor`). Columna `text` sin CHECK, misma
  decisión de diseño que el resto (ver sección 3); la lectura defensiva
  (`isGuideLinkIcon`) falla de vuelta a `"web"` si aparece un valor inesperado.
- Acceso admin + staff: la página duplicada `app/[locale]/admin/guias` y
  `app/[locale]/staff/guias` reutiliza `AdminGuidesPanel` (mismo patrón que
  equipos). "Guías" (`Compass`) se define para admin en
  `admin-navigation.ts` (menú y portada); staff conserva su propio ítem y
  tarjeta en `STAFF_ITEMS`/`staff-home-panel.tsx`.
- **Bug latente corregido de paso:** `app/[locale]/admin/layout.tsx` y
  `app/[locale]/staff/layout.tsx` no pasaban `nav.comunidad` al `PanelShell`,
  por lo que el ítem "Comunidad" se renderizaba con etiqueta vacía en ambos
  paneles (bug no detectable por `tsc`/`lint`/`build` — se resuelve en runtime).
  Se añadió `comunidad: t("nav.comunidad")` junto con `guides: t("nav.guides")`.
- ⚠️ **El driver `neon-http` (`lib/db/index.ts`) NO soporta `db.transaction()`**:
  lanza `"No transactions support in neon-http driver"` en runtime. `tsc` y
  `pnpm build` no lo detectan (los tipos sí lo permiten). Para operaciones
  atómicas multi-sentencia usar `db.batch([...])` (una sola transacción HTTP).
  La primera versión de `lib/guias/actions.ts` usaba `db.transaction` y por eso
  crear/editar/reordenar fallaban siempre con el error genérico; corregido. No
  hay otros usos de `db.transaction` en el repo.
- Borrar una guía o cambiar su logo elimina el archivo de R2 si nada más lo usa
  (sección 15.8).

---

## 17. Integración con theCrag (Fase A del muro hecha; el resto, ideas)

> **Estado (2026-12-12):** la Fase A está implementada para las 15 rutas del
> muro (17.0). La B se descartó y la E la hizo el dueño en theCrag (17.4).
> Siguen como backlog los boulders y las fases C y D. Si se
> implementa algo más, moverlo a 17.0 y actualizar la sección 10 (glosario).
>
> El 2026-12-12 el dueño pasó el texto de las páginas oficiales de theCrag
> sobre la API y sobre oEmbed ("Incrustar"); 17.2, 17.4 y 17.6 ya lo reflejan.

### 17.0 Lo implementado (Fase A, 2026-12-12)

Solo enlaces salientes: no usa la API ni oEmbed, no guarda nada y no copia
contenido de theCrag. Es gratis y no requiere permiso.

- `lib/thecrag.ts`: `THECRAG_AREAS = { muro: "9753139032", boulder: "13431990894" }`
  (área Bendito Sea y zona de boulder, pasadas por el dueño el 2026-12-12),
  `getTheCragUrl(kind, nodeId, locale)` y `getTheCragAreaUrl(area, locale)`.
  `es` → `https://www.thecrag.com/es/escalar/colombia/<area|route>/<id>`;
  cualquier otro idioma → `.../en/climbing/...`.
- `lib/muro/routes.ts`: `theCragId?` en `MuroRouteMeta`, con el id de nodo de
  cada ruta MBS01–MBS15. El dueño los pasó como
  `area/9753139032#n<id>`; el número después de `#n` es el id de la ruta.
- `components/thecrag/thecrag-link.tsx` (`TheCragLink`): botón con
  `target="_blank"` y `rel="noopener noreferrer"`. No muestra nada si no recibe
  `href`. Sirve en Server y Client Components (no usa hooks; los textos llegan
  por props).
- Dónde se ve:
  - Recuadro "Esta ruta en theCrag" en `components/muro/route-page-layout.tsx`
    (debajo de los equipadores), con el enlace a la ruta.
  - Recuadro "Encuéntranos en theCrag" (`components/thecrag/thecrag-area-banner.tsx`,
    `TheCragAreaBanner`), con el enlace al área completa: en `/muro` debajo de la
    lista de rutas (`area="muro"`) y en `/boulder` debajo de la lista de bloques
    (`area="boulder"`). Es un Server Component; `className` le da el fondo que
    contrasta con su sección.
- Chatbot: `buildChatClimbingFacts` (`lib/chat/interactive-content.ts`) añade
  una línea con los enlaces del muro y del boulder.
- Textos: `TheCrag.*` en `messages/es.json` y `en.json` (`TheCrag.area.*` para
  el recuadro: `title`, `muroText`, `muroButton`, `boulderText`, `boulderButton`).
- Tests: `lib/thecrag.test.ts` (formato de URL, un área distinta para muro y
  boulder, cada ruta con un id numérico propio y distinto de las áreas) y
  `lib/chat/interactive-content.test.ts`.
- ⚠️ Las URLs `/route/<id>` siguen el formato documentado, pero no se pudieron
  abrir desde aquí por Cloudflare. El dueño debe abrir una en su navegador
  para comprobarla. Si theCrag no la resuelve, cambiar solo `getTheCragUrl`.
- Falta: ids de los 8 problemas de boulder (`lib/boulder/boulders.ts`), para
  poner un botón en cada problema como en las rutas, y opcionalmente enlaces
  en `escalada/page.tsx` y el footer.

#### 17.0.1 Direcciones de las rutas: QR y "-H" (2026-12-12)

**Por qué:** en el muro hay QR impresos con las direcciones viejas
(`/es/muro/MBS01` … `MBS15`), que ya no se pueden cambiar. Decisión del dueño:
quien entra por esa dirección elige primero dónde ver la ruta. La dirección
normal del sitio pasa a ser la que termina en **`-H`** (`/es/muro/MBS01-H`).

| Dirección | Qué muestra |
|---|---|
| `/{locale}/muro/MBS01-H` | La página normal de la ruta, sin ventana. Es la que usan **todos** los enlaces del sitio y la única que va en el sitemap |
| `/{locale}/muro/MBS01` (QR) | La misma página, con la ventana "¿Dónde quieres ver esta ruta?" encima. **Ver en theCrag** sale del sitio, en la misma pestaña, a `getTheCragUrl("route", theCragId, locale)`. **Ver en El Higuerón** (o cerrar la ventana con Esc o tocando afuera) hace `router.replace` a `-H`: la dirección del QR no queda en el historial y "atrás" no vuelve a abrir la ventana |
| Cualquier otra (`MBS99`, `MBS01-h`, `MBS14-5.9`…) | 404 (`dynamicParams = false`) |

- **Una sola página:** `app/[locale]/muro/[routeSlug]/page.tsx` reemplazó las 15
  carpetas `MBS01/`…`MBS15/`, que eran copias idénticas. `generateStaticParams`
  genera las 30 direcciones (`getMuroRouteSlugs`), así que todas siguen siendo
  estáticas.
- **Funciones** (`lib/muro/routes.ts`): `MURO_ROUTE_PAGE_SUFFIX = "-H"`,
  `getMuroRoutePath(id)` → `/muro/MBS01-H` (la única forma de enlazar una ruta),
  `getMuroRouteSlugs()` y `parseMuroRouteSlug(slug)` → `{ route, fromQr }` o `null`.
- **Ventana:** `components/muro/route-qr-choice.tsx` (Client Component, Radix
  `Dialog`). Los textos (`TheCrag.qrChoice.*`) se traducen en el servidor y
  llegan por props, así que no hace falta agregarlos a `i18n/client-messages.ts`.
  Si una ruta no tiene `theCragId`, su dirección QR muestra la página normal sin
  ventana.
- **Google:** las dos direcciones declaran como canónica la `-H`
  (`generateMetadata` → `alternates.canonical`, con los dos idiomas). El sitemap
  (`PUBLIC_PAGES`) lista solo `-H`; `lib/seo/public-pages.test.ts` falla si
  aparece una dirección QR. El test ahora entiende carpetas dinámicas
  (`[routeSlug]` cubre `/muro/MBS01-H`).
- **Enlaces internos cambiados a `-H`:** `routes-list.tsx` (lista de `/muro`),
  anterior/siguiente de `route-page-layout.tsx`, `route-recommendations.tsx`,
  etiquetas de `all-routes-publications.tsx`, `/historia` (rutas y Guayara),
  tarjetas del chatbot (`lib/chat/interactive-content.ts`) y
  `scripts/audit-ui.ts`.
- ⚠️ **REGLA:** nunca escribir `` `/muro/${id}` `` a mano; usar
  `getMuroRoutePath(id)`. Un enlace interno sin `-H` le mostraría la ventana del
  QR a alguien que ya está navegando el sitio. `tsc` y lint no lo detectan.
- ⚠️ No confundir con los valores guardados en las publicaciones (`MBS14-5.9`):
  `getRouteBaseId` corta en el primer guion y no sirve para leer direcciones;
  para eso está `parseMuroRouteSlug`.
- **QR nuevos:** si se imprimen QR nuevos, que apunten a la dirección sin `-H`
  para que muestren la elección, o a `-H` si se quiere abrir directo el sitio.

### 17.1 Contexto encontrado

- theCrag (`thecrag.com`) ya tiene el área **"Bendito Sea / Boulder Festival"**
  (id `9753139032`) dentro del crag Choachí (padre:
  `https://www.thecrag.com/en/climbing/colombia/area/5727490440`).
- Los nombres de las rutas coinciden con `MURO_ROUTES` (Jugo de sangre,
  Pioneros, La Niebla, Gente buena, Perdidos en el Bosque, Permutante,
  Payandesuno, China Town, Bendito sea, Destructor, Piscineitor, Chihiza, Los
  Gnomos de Guayara…). theCrag lista unas 35 rutas/problemas y unos 70
  ascensos; el sitio tiene 15 rutas + 8 problemas de boulder, así que allá
  probablemente hay boulders del Boulder Festival 2025 que el sitio no tiene.
- ⚠️ **Datos no verificados directamente:** `thecrag.com` responde 403 a
  peticiones automáticas. Desde 2026-12-12 se sabe que es un control anti-bots
  de Cloudflare ("Verificación de seguridad en curso"), que bloqueó incluso el
  navegador integrado al pedir `/oembed`. No intentar saltarlo. Lo anterior viene de resultados de búsqueda y del
  espejo de outdooractive (que republica datos de theCrag); pueden estar
  desactualizados. Los ids hay que sacarlos a mano desde el navegador. El
  2026-12-12 el dueño pasó el área y las 15 rutas (17.0); faltan los 8
  problemas de boulder.
- **Discrepancia detectada:** el texto de acceso en theCrag dice camping
  "$150000COP"; el sitio arrancó con $16.000 COP por persona por noche
  (`DEFAULT_SITE_PRICES.camping`) pero la tarifa vigente ahora es editable en
  `/admin/contenido` (ver sección 6.1). Verificar el importe vigente antes de
  corregir el dato externo en theCrag.

### 17.2 Vías técnicas

| Vía | Estado | Sirve para |
|---|---|---|
| Enlaces profundos | Siempre disponible. Formato: `https://www.thecrag.com/en/climbing/colombia/route/<id>` y `https://www.thecrag.com/es/escalar/colombia/route/<id>` | Botón "Ver / registrar ascenso en theCrag" |
| oEmbed (`https://www.thecrag.com/oembed?url=...&format=json`, `callback=` para JSONP) | Sin API key. Estable solo `photo/<id>`; `competition/*`, `*/ascents/*`, `climbing/*/stream` y `climber/*/stream/mine` siguen "under development". Devuelve JSON oEmbed con un iframe `class="thecrag-oembed"` que se ajusta con `iframe-resizer` (script en `static.thecrag.com/iframe-resizer/iframeResizer.min.js`). Detrás del control anti-bots de Cloudflare (17.1): pedirlo desde el servidor (Vercel) probablemente falle; hay que pedirlo desde el navegador del visitante (JSONP) o pegar a mano el iframe ya resuelto. Sin probar | Widget de últimos ascensos o actividad del área; fotos con autor |
| API REST (`/api/area/id/...`, `/api/route/id/...`, `/api/node/id/...`, `/api/facet/...`, `/api/index/detail/...`) | **No aceptan solicitudes no comerciales**, y este sitio cuenta como comercial (promocional). Requiere API key + acuerdo legal firmado; el uso comercial se negocia, normalmente con **reparto de ingresos 50/50**; desarrollo obligatorio en `sandpit.thecrag.com`, documentar cada endpoint y aprobación previa a producción; ~10 llamadas/10 s sumando todas las instancias; en beta, sin garantía de servicio. **Prohíbe guardar o cachear en servidor** salvo acuerdo ("puedes cachear en un cliente móvil, no en un servidor") | Ver 17.4 fase D |
| API key personal (`/api/logbook/ascents`) | Solo supporters, solo lectura de su propio logbook | No aplica al sitio |
| Scraping | Prohibido por los términos de uso de theCrag | Descartado |

Endpoints de lectura documentados (la forma exacta del JSON de cada uno está
**sin verificar**): `area/id/<id>?show=info|children|topo|tags|location`,
`area/id/<id>/children|photos|topos|beta|search`, `area/ids?id=..&show=routeswithhistorysince&since=<año>`,
`route/id/<id>`, `route/id/<id>/beta|ancestors`, `route/id/<id>/ascents/account/<cuenta>`,
`climber/id/<id>/ascents`. El listado `route/id/<id>/ascents` está marcado por
theCrag como "under review, don't use". Los datos privados y la escritura
(incluido registrar ticks) requieren OAuth 1.0a (HMAC-SHA1).

Otras capacidades de la API, también con key y acuerdo (documentación oficial
leída el 2026-12-12):
- **Facet search** (`/api/facet/routes|ascents|photos|topos|activity/at/<id>/...`):
  búsquedas por área con filtros de grado, estrellas, estilo, fechas, etc.
  theCrag pide consultarle antes de usar las consultas pesadas.
- **Index detail** (`/api/index/detail/<id>?withdata=...&since=<epoch>`): todo
  el árbol del área en una llamada (grado, estrellas, chapas, altura, ascensos,
  popularidad, avisos `Warnings`, topos), con actualización incremental.
- **Webhooks** (`/node/<id>/update`, `/node/<id>/descendant/update`): theCrag
  avisa por POST cuando cambia el área o una ruta. Se registran por correo con
  theCrag.
- **Escritura:** crear o actualizar áreas y rutas (`area|route/create|update`,
  cada una con su `/validate`), subir topos con líneas (`/upload` +
  `topo/create`), asignar etiquetas como `Legality → Closed` (`tag/assign`),
  registrar ascensos (`ascent/create`) y escribir en el foro del área
  (`message/send`). Lo que actúa en nombre de un escalador necesita OAuth.
- **Mapas** (`/api/map/bbox/heirachy`, así, mal escrito por theCrag) y
  **autocompletado** (`/api/lookup/crag`).
- La documentación tiene errores: "Update Route" lista los endpoints de
  `route/create`, y sigue anunciando un paso a https "pronto". Confirmar todo
  en el sandbox antes de programar.

### 17.3 Licencia

- Descripciones, topos, fotos y comentarios de theCrag son CC BY-NC-SA: un
  sitio comercial **no debe copiarlos** al sitio sin permiso/acuerdo. Los
  nombres de ruta y los datos factuales (grado, altura, chapas) no son
  protegibles.
- A la inversa sí: el contenido propio (topo `Rutas bendito sea.png`, fotos)
  puede subirse a theCrag.

### 17.4 Backlog de ideas por fase

**Fase A — Enlaces profundos (recomendada; sin API, sin permisos, sin BD)**
✅ Hecha para el muro (ver 17.0). Lo que sigue es el plan original; quedan
pendientes los boulders, `boulder/page.tsx`, `escalada/page.tsx` y el footer.
- `lib/thecrag.ts` (nuevo): id del área + helper `getTheCragUrl(nodeId, locale,
  kind)` (`en/climbing` vs `es/escalar`).
- `lib/muro/routes.ts`: `theCragId?: string` opcional en `MuroRouteMeta` y su
  valor en `MURO_ROUTES`. `lib/boulder/boulders.ts`: lo mismo en
  `BoulderProblemMeta` (y opcional por bloque).
- `components/thecrag/thecrag-link.tsx` (nuevo): enlace externo
  (`target="_blank"`, `rel="noopener noreferrer"`); no renderiza nada si falta
  el id (nunca un botón roto).
- UI: `components/muro/route-page-layout.tsx` (junto a equipadores + CTA cerca
  de `AscentForm`), `components/boulder/boulder-page-layout.tsx` (en cada
  tarjeta de problema), bloque "Encuéntranos en theCrag" en
  `app/[locale]/muro/page.tsx`, `boulder/page.tsx` y `escalada/page.tsx`, y
  enlace en `components/footer.tsx`.
- i18n: namespace `TheCrag` en `messages/es.json` **y** `en.json` (next-intl
  resuelve en runtime; una key faltante no la detecta lint/build).
- Chatbot: mencionar en el prompt de `app/api/chat/route.ts` que las rutas
  están en theCrag, con el enlace del área.

**Fase B — theCrag en las publicaciones de visitantes — ❌ DESCARTADA (dueño, 2026-12-12)**
Motivo: en theCrag no se publican videos ni fotos sino registros de ascenso
(logbook). El visitante tendría que registrar el ascenso allá, copiar la
dirección de esa página (según la API, `/ascent/<id>`) y pegarla aquí, y el
sitio solo podría mostrar una tarjeta con enlace: traer el comentario, las
estrellas o la foto exige la API (de pago) u oEmbed (bloqueado por Cloudflare y
con licencia no comercial). Con cuentas privadas, el enlace ni siquiera abre.
Poco valor para el esfuerzo. Hoy un enlace de theCrag pegado en una publicación
se sigue viendo como enlace genérico (`FallbackLink`), y está bien así.
También se descartó la alternativa propuesta: un aviso después de publicar
("¿Lo registras también en tu logbook? → Ver la ruta en theCrag"). No retomar
sin que el dueño lo pida. Plan original, solo como referencia:
- `components/muro/social-embed.tsx`: `detectPlatform` reconoce `thecrag.com`
  y muestra una tarjeta de enlace con marca (sin iframe) en vez del
  `FallbackLink` genérico.
- Textos de ayuda del campo de URL en `ascent-form.tsx` y
  `boulder-post-form.tsx`: indicar que se puede pegar el ascenso de theCrag.
- Revisar que `httpsUrlSchema` (`lib/posts/shared.ts`) no restrinja dominios.

**Fase C — Widget de ascensos recientes (experimental)**
- Primero, el dueño abre en su propio navegador
  `https://www.thecrag.com/oembed?format=json&url=https://www.thecrag.com/es/escalar/colombia/area/<id-del-área>/ascents`
  (y la variante `/stream`) y guarda el JSON. Si no devuelve un `html` con
  iframe, se descarta sin afectar A/B.
- Opción preferida si funciona: guardar en el código la URL del iframe ya
  resuelta (sin pedir el oEmbed en cada visita, para evitar Cloudflare) y
  montarla en un componente cliente con `iframe-resizer` (`checkOrigin: false`).
  La CSP actual (`next.config.mjs`) no restringe `frame-src` ni `script-src`,
  así que hoy no bloquea el iframe; si se agregan esas directivas, permitir
  `www.thecrag.com` y `static.thecrag.com`.
- Carga diferida con `hooks/use-in-viewport.ts` y fallback al enlace del área.
- Licencia: lo que muestra es contenido de theCrag (CC BY-NC-SA) en un sitio
  comercial. theCrag pide contactarlo para uso comercial; preguntarlo en el
  mismo correo de la Fase D.

**Fase D — API oficial (gestión primero, código después)**
Gestión: escribir a theCrag como operador del predio y del sitio, declarar uso
promocional (comercial), pedir lectura del área Bendito Sea (info, children,
topos) y preguntar costo y si el acuerdo cubre mostrar topos/descripciones.
Usos posibles si la aprueban (cada uno se decide por separado):
1. **Estadísticas vivas por ruta** (ascensos, estrellas, grado comunitario) en
   `/muro/[routeId]`, tarjetas de `/muro` y problemas de boulder. Una llamada
   al área con `show=children` o `index/detail`, fallback al enlace de la
   Fase A. ⚠️ Cachear en servidor está prohibido salvo acuerdo; sin caché, cada
   visita gastaría llamadas del límite de ~10/10 s. Negociar la caché de 24 h
   explícitamente.
2. **Catálogo sincronizado:** detectar rutas/boulders nuevos con
   `routeswithhistorysince` y avisar al admin en vez de mantener `MURO_ROUTES`/
   `BOULDERS` a mano.
3. **Topos:** `/topos` trae las líneas dibujadas sobre foto (hoy las 15 rutas
   tienen `image` placeholder). Requiere que el acuerdo cubra uso comercial.
4. **Registrar el ascenso en theCrag desde el sitio** (OAuth): `AscentForm`
   publicaría además el tick en el logbook del visitante. Es lo más costoso
   (OAuth 1.0a + vincular cuenta en `/cuenta`).
5. **Recomendaciones personalizadas:** `getRouteRecommendations`/
   `getBoulderRecommendations` ya aceptan `completedRouteIds`/
   `completedBoulderIds` sin ningún caller (ver sección 7); con la cuenta
   vinculada se alimentarían de `route/id/<id>/ascents/account/<cuenta>`.
6. **Avisos de seguridad/cierres:** publicar en theCrag incidentes
   `high`/`critical` ya moderados (`message/send` al foro del área) o cierres
   temporales (`tag/assign` `Legality → Closed`).
7. **Aviso de cambios en theCrag** con el webhook `/node/<id>/descendant/update`
   (alguien añade una ruta o cambia un grado), en vez de consultar
   periódicamente.

Sin contratar la API, lo de escritura (topo, rutas, avisos) se puede hacer
gratis **a mano desde la web de theCrag** con una cuenta normal (Fase E).

Lo que la API **no** resuelve bien: el feed de ascensos recientes por ruta
(endpoint desaconsejado por theCrag; para eso es la Fase C).
⚠️ Los usos 4 y 5 tocan el flujo de **Usuarios**: leer esta documentación y
actualizarla antes de implementarlos. No diseñar nada que dependa de que la
API sea aprobada.

**Fase E — Mejoras fuera del código (en theCrag) — ✅ el dueño la reportó como
hecha (2026-12-12)**
No se pudo comprobar desde aquí (Cloudflare bloquea theCrag). Lo que sigue es la
lista original; algunos puntos son reglas del sitio que siguen vigentes (número
de rutas, alturas en varios lugares, rutas dobles). Los grados de MBS12–MBS15
no coinciden entre `MURO_ROUTES` y `public/Rutas Bendito sea.txt`; esa duda
sigue abierta en el sitio.
- Corregir la tarifa de camping y completar acceso/horarios/enlace a
  `elhigueron.xyz` en la ficha del área.
- Subir el topo (`Rutas bendito sea.png`) y fotos propias.
- Igualar datos entre ambos lados. Altura y chapas de las 15 rutas ya están
  completas en el sitio (2026-12-02). Siguen pendientes `image` (placeholder en
  las 15 rutas) y los grados de MBS03 y MBS06, que siguen como "Proyecto" (rutas
  aún en trabajo). Los demás grados no tienen una duda concreta registrada; no
  cambiarlos sin confirmación del dueño.
- **Número de rutas (decisión del dueño, 2026-12-06):** decir siempre **"más de
  15"** ("+15" en etiquetas cortas), nunca "15" a secas: hay rutas en trabajo
  que ya se pueden escalar y no están en `MURO_ROUTES`. La portada de `/muro`
  muestra `+{getMuroSummary().routes}`.
- **La altura de cada ruta está en varios lugares; cambiarlos juntos:**
  `lib/muro/routes.ts`, la lista `routes.list` y el rango de alturas del muro en
  `messages/es.json` y `en.json`, `public/Rutas Bendito sea.txt`,
  `public/Memoria_Camping_El_Higueron*.md` y la imagen
  `Rutas bendito sea.png` (en R2). Lint, tsc y build no detectan diferencias.
- **Rutas dobles:** MBS14 (8-16m) y MBS15 (8-14m) llevan dos alturas. No
  reducirlas a una sola.
- **Imagen de la guía:** `Rutas bendito sea.png` se corrigió y subió a R2 el
  2026-12-02 (MBS01 "Jugo de sangre", MBS14 8-16m, MBS15 8-14m). La anterior está
  en `public/media/.respaldo/` (solo local; `media:sync` ignora carpetas con punto).
- Decidir si los boulders extra del Boulder Festival listados en theCrag se
  añaden a `BOULDERS`.
- Programa "Local business" de theCrag (banner en los crags de la zona y
  listado de alojamiento; se gestiona por correo) y permisos de coordinador del
  área para mantener acceso, tarifas y avisos.
- Usar una "competition" de theCrag para el próximo Boulder Festival y
  enlazarla desde `/evento`.

### 17.5 Reglas para quien lo implemente

- Los ids de theCrag son opcionales: sin id no se muestra botón.
- Las claves `TheCrag.*` deben existir en `messages/es.json` y `en.json`.
- Si se usa la API: `THECRAG_API_KEY` solo en servidor (`.env.local`), nunca en
  componentes cliente (la key va en la URL `?key=` o en el header
  `X-CData-Key`); caché solo si el acuerdo la permite; respetar ~10 llamadas/10 s;
  probar antes en `sandpit.thecrag.com`; atribuir a los autores (fotos, grados)
  y a los contribuidores con más karma.
- No copiar descripciones ni fotos de theCrag al sitio (17.3).
- Las fases A y B no requieren cambios de esquema de BD ni de Server Actions.
- No saltar el control de Cloudflare de theCrag ni simular un navegador.

### 17.6 Costos (2026-12-12)

| Qué | ¿Se paga? |
|---|---|
| Fase A (enlaces) | Gratis, sin permisos. Hecha |
| Fase B (publicaciones) | Gratis, pero descartada por poco valor |
| Fase E (editar el área, subir topo y fotos, corregir tarifa, avisos) a mano en theCrag | Gratis con una cuenta normal |
| oEmbed (Fase C) | Sin costo técnico ni key; para un sitio comercial theCrag pide contactarlo por la licencia |
| API (Fase D) | Se negocia con contrato firmado: theCrag habla de "normalmente reparto de ingresos 50/50". Precio desconocido |
| "Local business" (banner y listado de alojamiento) | Se gestiona por correo; precio desconocido |

---

## 18. Flujo de datos — Bitácora del Muro (añadido 2026-11)

Historial de mantenimiento de las chapas del muro de escalada. **Solo
administrador** (`/admin/bitacora-muro`; no existe versión staff ni pública).

```
components/admin/admin-wall-log-panel.tsx (client)
   │ createWallLogEntryAction / updateWallLogEntryAction / deleteWallLogEntryAction
   ▼
lib/muro/bitacora/actions.ts ("use server")
   │ getAdminSession() (solo administrador)
   │ zod entrySchema: routeId ∈ MURO_ROUTES; boltNumbers enteros 1..60, sin
   │   duplicados, mínimo 1, y ≤ cantidad de chapas si la ruta la tiene definida;
   │   changeDate ISO válida entre WALL_INAUGURATION_DATE y hoy (zona America/Bogota);
   │   anchorType opcional ∈ ANCHOR_TYPES; notes ≤ 1000 chars
   ▼
Neon Postgres: wall_maintenance_log
   ▲
   │ lib/muro/bitacora/queries.ts::getWallLogEntries() (changeDate desc, createdAt desc)
   ▼
app/[locale]/admin/bitacora-muro/page.tsx (server) → AdminWallLogPanel
```

- **Tabla `wallMaintenanceLog`**: `routeId` (id base de `MURO_ROUTES`, referencia
  lógica sin FK), `boltNumbers integer[]` (chapas afectadas; id visible
  `MBS02-C05` vía `formatBoltId`), `changeDate` (texto ISO, como
  `equipmentItemRental.rentedAt`), `anchorType` (`acero_inoxidable` |
  `acero_galvanizado`, nullable, validado solo en la app), `notes`,
  `createdByUserId` (FK `user`, set null). Índices por `route_id` y `change_date`.
  Migración `drizzle/0018_amused_microbe.sql`.
- **Estado inicial** (constantes en `lib/muro/bitacora/types.ts`, no en BD):
  inauguración 2024-09-14, chapa inicial acero inoxidable.
- **Cantidad de chapas por ruta**: sale del campo `anchors` de
  `lib/muro/routes.ts` (`getRouteBoltCount`). Si es "Por definir" (hoy
  ninguna) el formulario acepta números libres (`1-3, 7`) en vez de chips.
  Si se corrige `anchors` en el código, las entradas existentes no se revalidan.
- MBS14/MBS15 tienen sub-niveles pero la bitácora los trata como una sola ruta
  (un único conjunto de chapas).
- Navegación: destino `wallLog` en `admin-navigation.ts`, representado tanto
  en el menú como en `admin-home-panel.tsx`; textos en `Panel.wallLog.*` /
  `Panel.nav.wallLog` / `Panel.home.categories.wallLog` (es/en).
- Fuera de alcance por ahora: vista pública, calcular el "tipo de chazo actual"
  por chapa a partir del historial, y reconciliar el conteo de chapas con la bitácora.

---

## Tipografías del sitio (2026-12-02)

Estilo elegido: "Talla en roca". Todas son de Google Fonts con licencia SIL OFL
(uso comercial permitido). `next/font/google` las descarga al compilar y el sitio
las sirve desde su propio dominio: el navegador del visitante no llama a Google.

| Uso | Letra | Cómo se aplica | Archivo |
|---|---|---|---|
| Textos, botones, formularios y títulos de panel | Inter | Sola (es la letra base) | `lib/fonts/site.ts` |
| Nombre "El Higuerón" | Joti One | Clase `font-brand` | `lib/fonts/site.ts` |
| Títulos h1 y h2 dentro del `<main>` público | Salsa | Sola (`site-type`) | `lib/fonts/site.ts` |
| Títulos fuera de ese `<main>` o que no son h1/h2 | Salsa | Clase `font-title` | `lib/fonts/site.ts` |
| Subtítulo centrado que sigue a un h1 o h2 | Faculty Glyphic | Sola (`h1/h2 + p.mx-auto`) | `lib/fonts/site.ts` |
| Subtítulo a la izquierda sobre una foto (portada y cierres) | Faculty Glyphic | Clase `font-subtitle` | `lib/fonts/site.ts` |
| h1 de Muro y sus rutas | Protest Guerrilla | Sola (`zone-type`) | `lib/fonts/muro.ts` |
| h1 de Boulder y sus bloques | Gasoek One | Sola (`zone-type`) | `lib/fonts/boulder.ts` |
| h1 de Camping | Peralta | Sola (`zone-type`) | `lib/fonts/camping.ts` |

### Dónde está cada cosa

- **`font-brand` (nombre):** menú (`navbar.tsx`), pie (`footer.tsx`), paneles
  (`panel/panel-frame.tsx`, `panel/panel-shell.tsx`), ingreso, registro, cambio de contraseña, mantenimiento y su vista previa en el panel.
- **`font-title` (títulos puestos a mano):** ingreso, registro, cambio de contraseña,
  mantenimiento, aviso de novedades (`announcement-modal.tsx`), tarjeta de
  principiantes en `/escalada`, tarjetas con foto de la portada, reseña destacada, filas
  de rutas (`muro/wall-explorer.tsx`), clima y normas de `/visita` y título de la foto ampliada.
- **`site-type`:** en el `<main>` de `components/layout-shell.tsx`.
- **`zone-type` y `--font-zone`:** en el `layout.tsx` de muro, boulder y camping.
- **Reglas CSS:** `app/globals.css`, bloque "Public site lettering".
- **Archivos para diseño e impresión:** el desarrollador guarda los TTF fuera del
  repositorio, en `Documents/Tipografias El Higueron`. El sitio no los usa.

### Dónde se usa Inter a propósito (no es un olvido)

- Títulos de los paneles admin, staff y cuenta; tablas, botones y formularios.
- Tarjetas pequeñas (h3 y `CardTitle`), números grandes y calificaciones.
- Encabezados pequeños del pie de página y la ventana del chatbot.
- Subtítulos alineados a la izquierda (salvo sobre una foto, con `font-subtitle`) y párrafos.
- Sello "RNT" y textos de los documentos legales (sus títulos sí usan Salsa).
- `app/global-error.tsx`: aparece cuando el sitio falla y no puede depender de letras.
- Correos (`lib/email/templates.ts`): muchos clientes, como Gmail, no las cargan.

### Pendiente (aprobado como idea, sin hacer)

Sellos de zona, encabezado de correos con el nombre
como imagen, títulos propios de eventos y piezas para camisetas, stickers y letreros.

La imagen para compartir enlaces ya está hecha (sección 31.1): usa Joti One y
Faculty Glyphic desde `assets/fonts/`.

### Reglas al modificar

1. **Página pública nueva:** usa h1 y h2 normales dentro de `LayoutShell`; toman la
   letra solos. El subtítulo va justo después del título y lleva `mx-auto`.
2. **Título en un modal, portal o página sin `LayoutShell`:** agrega `font-title`.
3. **Nombre "El Higuerón" visible como marca:** agrega `font-brand`. Escríbelo con
   tilde; sin tilde solo en dominios, archivos, claves y la razón social legal.
4. **Sin negrita:** no juntes `font-brand` o `font-title` con `font-bold` o
   `font-semibold`. Estas letras solo tienen peso 400 y saldría una negrita falsa.
   Si el componente trae negrita (`CardTitle`, `DialogTitle`), agrega `font-normal`.
   Por eso mismo las reglas de `globals.css` están fuera de `@layer`.
5. **Zona nueva con letra propia:** crea `lib/fonts/<zona>.ts` con
   `variable: "--font-zone"` y un `layout.tsx` con `zone-type`. Va un archivo por
   zona: juntarlas haría que todas se carguen en todas las páginas.
6. **Cambiar o agregar una letra:** actualiza esta tabla. `lib/fonts/fonts.test.ts`
   falla si falta una letra aquí o si una marca o título rompe las reglas 3 y 4.

## Letras dañadas por codificación (2026-12-02)

`public/Memoria_Camping_El_Higueron.en.md` se había guardado con otra codificación:
45 líneas decían cosas como "GestiÃ³n". Ni `tsc`, ni el lint, ni el build lo detectan.
Se reparó (UTF-8 sin BOM) y se revisó todo el proyecto: no había más archivos dañados.
Salvo las directivas de idioma del inicio, el archivo en inglés es igual al español:
los datos están en español a propósito y el chatbot los traduce al responder.
Guardar siempre en UTF-8. Lo vigila `lib/chat/text-encoding.test.ts`.

## Rediseño del navbar de escritorio

- `components/navbar.tsx` (breakpoint de escritorio = `lg`, 1024px): la fila solo
  muestra logo + marca (badge RNT desde `xl`; en móvil sigue visible), los 7
  enlaces esenciales (`navHrefs`, filtrados por `hiddenSections`; el activo se
  marca con `bg-beige` y `aria-current="page"`), el CTA "Planifica tu visita"
  (solo desde `xl`; en `lg` queda el enlace "Visita") y un único desplegable de
  usuario (`DesktopUserMenu`, Radix `DropdownMenu`) con selector de idioma
  (radio ES/EN), "Mi cuenta" + "Cerrar sesión" (con sesión) o "Iniciar sesión".
- La lógica de cambio de idioma se extrajo a `useLocaleSwitch()` en
  `components/language-switcher.tsx` (misma cookie `USER_LOCALE`); el menú móvil
  (`<lg`) conserva el `LanguageSwitcher` segmentado y los botones apilados.
- Claves i18n nuevas en `Nav`: `language` y `aria.userMenu` (es/en).

---

## 19. Documentos legales y autorizaciones (2026-11-25)

### Rutas y normativa

- `/[locale]/politica-de-privacidad`, `/terminos-y-condiciones`,
  `/politica-de-cookies`, `/politica-de-reembolsos`: documentos en ES/EN
  (`components/legal-document.tsx`, `messages/{es,en}.json` bajo `LegalPages`).
  Enlaces en el footer y desde los formularios; accesibles incluso en modo
  mantenimiento. Los datos del responsable (razón social, NIT, RNT, domicilio
  de atención, teléfono y correo) se centralizan en `lib/legal-info.ts`.
- Marco colombiano: Ley 1581/2012 y Decreto 1377/2013 (datos, autorización y
  derechos), Ley 1480/2011 y Ley 2439/2024 (consumidores/comercio electrónico),
  Ley 300/1996 arts. 63-65 y Ley 2068/2020 (turismo/hospedaje), Ley 679/2001
  (protección de menores). Cada página enlaza a las fuentes oficiales.
- La reserva sigue siendo **solicitud pendiente sin cobro online**; el aforo
  configurado retiene plazas provisionalmente, pero no se crea un contrato ni
  se confirma el alojamiento automáticamente. El aviso
  de cancelación de 24 h es de cortesía, sin multa automática. No se inventaron
  porcentajes ni retenciones para pagos en otros canales. Si empiezan a exigir
  anticipos o cobros electrónicos, actualizar documentos y flujos **antes**
  de cobrar; verificar derechos de retracto y plazos de devolución aplicables.

### Autorización en formularios y prueba

```
Formularios públicos (registro, reserva, posts, replies, chat)
  -> aviso específico + checkbox desmarcado (Comunidad exige además autorizar
     explícitamente la publicación de su correo/teléfono)
  -> acciones /api/chat o lib/**/actions.ts validan boolean === true
  -> consentInsert() escribe finalidad, versión del aviso (lib/privacy/policy.ts),
     fecha servidor y referencia lógica al envío en privacy_consent
  -> posts/reservas: db.batch([insert original, insert consentimiento])
     -> correo de notificación solo después de que termine el lote
  -> registro Better Auth: evidencia antes de signUp, asociada a user.id después
     (NO es transacción entre la API de auth y privacy_consent)
     -> app/api/auth/[...all]/route.ts bloquea POST directo a
        /api/auth/sign-up/email: el alta pública solo ocurre a través de
        registerWithEmailOrPhone, que valida y registra la autorización
  -> registro con Google: startGoogleSignUp registra la autorización antes de ir
     a Google; la cuenta solo se crea si el hook la encuentra (sección 34)
  -> chat: evidencia antes de transmitir el mensaje a OpenAI; log del chat
     posterior en modo best-effort como ya ocurría.
```

- `lib/db/schema.ts::privacyConsent` (migración aditiva
  `drizzle/0020_wakeful_wasp.sql`) registra elecciones por finalidad, sin copiar
  nombre/correo del titular. `communityPost.publicContactConsentAt` es nulo en
  publicaciones anteriores: `components/comunidad/community-feed-section.tsx`
  NO divulga datos de contacto de esos registros (no existe prueba de
  autorización pública anterior). Nuevos planes guardan la fecha y dos
  constancias independientes. Los datos históricos siguen en la BD para
  gestión y solicitudes de supresión/rectificación.
- `lib/db/index.ts` usa `drizzle-orm/neon-http`. Este driver no soporta
  `db.transaction(callback)`; `db.batch` usa la transacción HTTP de Neon para
  el lote de inserción, pero el `upsertContactFromSubmission` previo y el
  registro Better Auth no forman parte del mismo lote. La migración
  `0020_wakeful_wasp.sql` **se aplicó a la base configurada en `.env.local`**
  el 2026-11-25: se verificó la presencia de la tabla, columna e índice.
  Se ejecutaron solo sus tres sentencias aditivas dentro de una transacción
  Neon HTTP; no se modificaron publicaciones históricas.
- **Historial de Drizzle no inicializado:** la tabla
  `drizzle.__drizzle_migrations` existe pero no tiene entradas, aunque el
  esquema histórico ya estaba aplicado por otros medios. Además falta `ws`,
  requerido por `drizzle-kit migrate` en este entorno. Por eso NO se ejecutó
  `pnpm db:migrate`: habría intentado repetir desde `0000`. La migración 0020
  está aplicada pero no anotada en el historial de Drizzle. Antes de volver
  a usar `db:migrate` se debe conciliar el historial con el esquema real;
  no marcar migraciones anteriores como aplicadas sin verificarlas.
- `components/muro/media-uploader.tsx` envía directamente a Cloudinary: las
  interfaces de Muro, Camping y Boulder ocultan su carga hasta que se marque
  el aviso y cancelan solicitudes activas al desmontarlo. No existe endpoint
  propio que pueda controlar cargas directas fuera de la interfaz.
- La plataforma Google Forms incrustada en `/form` es externa y está bajo
  administración del operador: el sitio bloquea el iframe hasta elegir
  contenido externo, **pero su aviso y autorización dentro del formulario
  de Google deben configurarse por separado**. Esto no se puede hacer desde
  este repositorio. Tampoco hay consentimiento para mercadeo directo: no
  reutilizar los contactos para publicidad sin autorización diferenciada.

### Política de privacidad (auditoría 2026-11-30)

- `LegalPages.privacy` en `messages/{es,en}.json` declara su propia fecha de
  vigencia; `lib/privacy/policy.ts::PRIVACY_POLICY_VERSION` es `2026-12-09.1` desde que se
  describió la verificación del teléfono por WhatsApp (sección 36); antes `2026-12-07.1` por
  el ingreso con Google (sección 34); antes `2026-12-03.6` por los sistemas de la
  sección 27 (la `.1` fue por los códigos, sección 25).
  Los términos y los reembolsos también tienen fecha 2026-12-03. Antes quedó en `2026-11-30.1` para las constancias **futuras** de autorización: la revisión
  del chat explicitó seguimiento interno, solución de problemas y revisión de
  preguntas frecuentes. No modifica las constancias existentes; evaluar si el
  responsable debe informar el cambio a titulares.
  `components/legal-document.tsx` muestra `lib/legal-info.ts` como fuente única
  para domicilio, correo y teléfono de atención.
- En `/api/chat` se envían a OpenAI el mensaje e historial validado para
  responder, y otra petición de selección de tarjetas puede enviar parte del
  mismo historial. El `sessionId` del visitante y el header `user-agent` se
  guardan en Neon con el par pregunta/respuesta en modo best-effort; **no** se
  incluyen expresamente en los mensajes de Chat Completions. El historial
  local solo es consultable por administradores y no tiene depuración
  programada. OpenAI declara para su API que los datos no se usan para
  entrenamiento por defecto salvo opt-in y que los registros de supervisión
  de abuso pueden durar hasta 30 días salvo excepciones o configuración
  distinta; el estado real de los ajustes de la cuenta no consta en el repo.
- Google Calendar es una integración en borrador y está **desactivada por
  defecto** mediante `GOOGLE_CALENDAR_ENABLED !== "true"`; en la `.env.local`
  examinada no había credenciales completas (esto no permite concluir nada
  sobre producción). Aunque existieran credenciales, el código no llama a
  Google mientras el interruptor siga apagado. Si se activara en el futuro,
  `eventBody()` enviaría fechas, número de personas e id interno, no contacto
  ni notas del visitante. Los cambios materiales del uso externo deben
  informarse antes de activarlos y obtener autorización adicional si aplica.
- **Auditoría de exposición pública (2026-11-30):** se simplificó la sección
  de proveedores y chat de `LegalPages.privacy` (ES/EN): publica nombre,
  servicio, datos pertinentes y posible tratamiento internacional, sin
  inventariar tablas, regiones, proyectos, buckets, endpoints ni configuración
  de cuentas. Google Calendar queda descrito de forma condicional; la cuenta
  de producción no se puede verificar desde este repo. En esa revisión no se
  añadieron finalidades ni tratamientos; una precisión posterior del chat sí
  elevó la versión de autorización a `2026-11-30.1`.
  Se revisaron también términos, reembolsos y cookies: los primeros no
  exponen detalles de infraestructura; las claves de almacenamiento que
  aparecen en cookies son nombres visibles en el navegador, no credenciales,
  y se conservan para que el visitante identifique y gestione sus datos
  locales. La seguridad no debe depender de ocultar nombres de proveedores.
- **Redacción de chat e internacionalización (2026-11-30):** la política no
  puede afirmar que las conversaciones sean anónimas, que nunca contengan
  datos sensibles ni que no salgan hacia terceros: el visitante puede escribir
  datos personales, el texto se envía a OpenAI y el historial queda en Neon.
  El texto actual distingue esa transmisión necesaria para operar el asistente
  del uso interno de los registros. No existe agregación automática de preguntas
  frecuentes ni publicación de analíticas del chat; la revisión es manual por
  administradores autorizados; la descripción del panel evita llamarlas
  anónimas porque pueden incluir datos escritos voluntariamente. No prometer
  anonimización, exclusión absoluta
  de terceros ni uso exclusivo para preguntas frecuentes sin implementar esos
  controles.
- **Pendiente de verificación operativa/legal:** designación real del área de
  atención de derechos, fecha de publicación, plazo concreto de vigencia por
  base y proceso de supresión (sin borrado automático), países/regiones
  efectivos y contratos de transmisión con encargados, ajustes de datos de
  OpenAI, medidas de seguridad fuera del código y aviso a titulares existentes
  ante cambios sustanciales. Ni `pnpm lint` ni `pnpm build` verifican estos
  extremos. No presentar esta actualización de texto como prueba de su
  ejecución operativa.

### Términos y condiciones (auditoría 2026-11-30)

- `LegalPages.terms` en `messages/{es,en}.json` tiene fecha propia y distingue
  solicitud, retención provisional de aforo y confirmación comercial. El
  total de `calcReservationTotals` excluye carpas con precio por confirmar;
  la tarifa de ingreso se captura al solicitar, pero ni el panel de
  confirmación ni `change_camping_reservation` exigen registrar una oferta
  final en COP con impuestos, extras y condiciones aceptadas. El operador
  debe comunicarla antes de contratar o cobrar; el texto legal no sustituye
  ese procedimiento, que sigue siendo un pendiente operativo.
- **Retracto:** el artículo 47 de la Ley 1480/2011 no enumera la fecha
  específica del alojamiento como excepción autónoma. Verificar la modalidad
  de contratación, plazos y excepciones legales (p. ej. servicio ya iniciado
  con acuerdo del consumidor) caso por caso; no prometer retracto universal
  ni denegarlo automáticamente por la fecha. Las 24 h son solo una solicitud
  operativa, no un plazo de retracto ni una multa de cancelación.
- La Tarjeta de Registro de Alojamiento corresponde al hospedaje y no se
  recopila en el formulario inicial. Se retiró su mención pública porque el
  procedimiento operativo aún no está implementado ni verificado. Pendiente:
  confirmar el sistema gubernamental aplicable, responsables, accesos, momento
  y canal de diligenciamiento, datos exigidos, custodia y aviso al huésped antes
  de volver a publicar esa afirmación. La moderación de contenido aportado por
  usuarios existe en paneles de admin/staff, pero estas condiciones no
  implementan un sistema nuevo de reportes ni de control de credenciales.

### Cancelaciones y reembolsos (auditoría 2026-11-30)

- `LegalPages.refunds` en `messages/{es,en}.json` tiene fecha propia. El
  formulario solo crea solicitudes pendientes sin pago, anticipo ni contrato
  automático; la cancelación de la reserva libera cupo (también desde `/cuenta` o al vencer
  una solicitud, sección 27.4), pero el código no
  gestiona cobros, devoluciones ni alternativas comerciales. Si se recibe un
  pago por otro canal, las condiciones pactadas y los derechos deben atenderse
  manualmente. No presentar la recomendación de avisar con 24 h como plazo de
  retracto ni como penalidad por sí misma.
- Los artículos 63, 64 y 65 de la Ley 300/1996 se contrastaron con la
  compilación oficial de Cancillería: 63 regula incumplimiento de servicios
  ofrecidos o pactados, 64 la sobreventa y 65 la no presentación a servicios
  pactados. No extender el 65 a una solicitud aún no contratada ni afirmar
  que todo cobro por cancelación nace automáticamente de esa norma.
- El artículo 47 de la Ley 1480/2011 contempla retracto solo bajo sus
  supuestos y excepciones; la fecha específica de alojamiento NO es por sí
  sola una excepción enumerada. El plazo general para ejercerlo en servicios
  es de cinco días hábiles desde el contrato, cuando proceda. La Sentencia
  C-192/2026 interpretó el artículo 3 de la Ley 2439/2024: el máximo de 15
  días calendario para devolver dinero tras un retracto válido y las
  obligaciones correspondientes cubre **todas** las modalidades del
  artículo 47, no solo comercio electrónico. Para un contrato electrónico
  efectivo, el artículo 4 prevé otro supuesto de devolución en 15 días por
  falta de disponibilidad o retraso de la entrega; el artículo 5 reconoce la
  preferencia del consumidor sobre el medio de devolución dentro de su
  ámbito. Ni la solicitud sin contrato ni la ausencia de pago generan
  automáticamente un derecho a recibir un importe.

### Cookies y contenido de terceros

- `components/external-media-consent.tsx` gestiona elección funcional en
  `localStorage` (`higueron:external-media:v1`), denegada por defecto: banner
  «Rechazar/Permitir/Administrar» (`ExternalConsentBanner`, montado dentro de
  `components/layout-shell.tsx` solo en el shell público — excluido de la
  pantalla de mantenimiento, rutas de auth y paneles) y botones para cambiar
  desde la política.
  `ExternalContentGate` impide montar iframes/scripts de Google Maps/Forms y
  YouTube, Vimeo, Facebook, Instagram y TikTok antes de autorizar; ofrece
  alternativa de abrir enlace externo. Al revocar se impiden futuras cargas
  desde la página pero el navegador conserva cookies previamente instaladas
  por terceros hasta borrarlas manualmente. El preconnect global a
  Cloudinary se eliminó; imágenes del sitio en R2 siguen cargando normalmente.
- **Capa del aviso (2026-12-15):** usa `z-50`, igual que las ventanas modales. Tapa
  los botones de chat y WhatsApp porque va después de ellos en `LayoutShell`, y queda
  debajo de los modales porque Radix los agrega al final de `<body>`. Con `z-[70]` se
  veía encima de la foto abierta de la galería (y de cualquier modal, como el aviso de
  novedades) pero no respondía: Radix desactiva los clics de todo lo que está fuera del
  modal. Ningún elemento fijo fuera de un modal debe pasar de `z-50`, salvo el enlace
  "saltar al contenido". Ni lint ni build detectan esto.
- **La elección vence (2026-12-15):** `lib/privacy/external-choice.ts` guarda la elección
  con su fecha y la versión de la política de cookies (`{ choice, savedAt, policy }`, en la
  misma clave `v1`). Deja de valer a los 365 días (`CHOICE_MAX_AGE_DAYS`) o al cambiar
  `lib/privacy/policy.ts::COOKIE_POLICY_VERSION`; entonces el aviso vuelve a salir y el
  contenido externo se bloquea. El formato anterior (solo `allowed` o `rejected`) tampoco
  vale: quienes ya habían elegido ven el aviso una vez más. **Al cambiar la política de
  cookies:** nueva fecha en `LegalPages.cookies.updated` (ES/EN), la misma en
  `COOKIE_POLICY_VERSION` y en `LEGAL_DOCS_UPDATED` (41.9), y la fecha en
  `public/Memoria_*.md`. `external-choice.test.ts` falla si la fecha o los 365 días no
  coinciden con el texto. No cambiarla por correcciones menores: vuelve a preguntar a todos.
- **Cuándo no sale el aviso:** si hay una elección vigente guardada en ese navegador
  (también cuenta «Permitir contenido externo» pulsado en un mapa o una
  publicación), en ingreso, registro, recuperación, paneles y mantenimiento. El
  2026-12-15 se comprobó en producción que sale en las demás páginas en una visita nueva.
- **No todo almacenamiento exige banner indiscriminado:** Better Auth usa
  cookie de sesión al autenticarse; `USER_LOCALE` se crea solo por elección
  manual (365 días); `sidebar_state` dura hasta 7 días y está en un componente
  no montado; la novedad usa `localStorage` con claves
  `higueron:announcement:v${version}` (cambiar versión o superar las 24 horas
  del modo diario deja de usar la clave anterior, pero no la borra);
  `chat_session_token` se crea en `sessionStorage` al enviar el primer mensaje
  autorizado. Vercel Web Analytics se monta sin depender de esta elección:
  según su documentación no usa cookies de terceros, distingue temporalmente
  visitas mediante un hash de la solicitud y descarta la sesión de visitante
  a las 24 horas, no las estadísticas agregadas. Puede registrar URL,
  referente, parámetros filtrados, geolocalización aproximada, navegador, SO
  y dispositivo. Ninguna decisión sobre contenido externo deshabilita
  autenticación, reservas ni esa analítica. Cookies o mediciones de los
  proveedores incrustados tras autorizar varían según proveedor; nunca
  prometer nombres o caducidades no verificados.
- **Auditoría de textos legales (2026-11-30):** las duraciones y claves de
  almacenamiento, y las afirmaciones sobre terceros, no se validan con
  `pnpm lint` ni con `pnpm build`. Al cambiar cookies, componentes externos o
  analítica, contrastar `messages/{es,en}.json` (`LegalPages.cookies`) con el
  código y con la documentación vigente de los proveedores. Los cuatro
  documentos legales tienen fecha propia; la fecha común del 25 de noviembre
  de 2026 solo permanece como respaldo para documentos sin fecha particular.

### Auditoría y pendientes operativos

- El responsable debe revisar los textos con asesoría legal colombiana,
  confirmar domicilio de notificación judicial si difiere del de atención,
  plazos reales de conservación y acuerdos internacionales con proveedores.
  Si los activos totales de la sociedad superan 100.000 UVT, verificar
  inscripción RNBD ante la SIC; el régimen de protección de datos aplica
  también sin inscripción RNBD. Reevaluar RGPD/ePrivacy si se dirigen
  ofertas activamente al EEE o se monitoriza a sus residentes: mostrar el
  sitio en inglés no implica por sí mismo esa aplicación.
- No prometer eliminación automática: borrar la ficha `contact` deja el
  `contactInfo` histórico en reservas/posts, y los chats permanecen en BD.
  Las solicitudes de titulares requieren revisar cada fuente y las
  obligaciones de conservación antes de afirmar supresión completa.

---

## 20. Control de aforo y confirmación de camping (2026-11-29)

### Datos y seguridad concurrente

`drizzle/0021_useful_black_bolt.sql` añade
`site_settings.camping_capacity_per_night` (nullable; NULL = control NO
activado), `camping_night_occupancy(date, booked_people>=0)` y a
`reservation` las columnas `occupancy_allocated_at`, `locale`,
`calendar_event_id`, `calendar_sync_status`, intentos/error/fecha de sync.
`reservation_status_history` registra actor, estados, motivo y fecha;
`reservation_notification` es la cola duradera de correos. Índice compuesto
en `reservation(type,status,arrival_date)`. La migración incluye tres funciones
PL/pgSQL que Drizzle no genera automáticamente:

1. `claim_camping_nights(id)` obtiene la fila de reserva con `FOR UPDATE`,
   comparte bloqueo de `site_settings`, suma personas en orden cronológico
   a cada fecha `[llegada,salida)` y lanza
   `camping_capacity_exceeded` si alguna excede el límite. En
   `submitReservationAction`, `db.batch` ejecuta insert reserva + autorización
   + función + correos pendientes en una transacción HTTP Neon; si falla
   una noche, se revierten TODAS. `upsertContactFromSubmission` ocurre antes,
   fuera de la transacción (como antes). Para altas nuevas la función también
   compara bajo el mismo bloqueo la tarifa de camping cotizada con
   `site_settings.camping_price`: si cambió aborta el lote con
   `camping_price_changed`. En backfill omite esa verificación para respetar
   snapshots históricos.
   El formulario conserva un `requestId` UUID durante el montaje: reintentos
   de la misma solicitud leen la reserva ya creada y no vuelven a asignar
   cupo; si ya fue cancelada se informa en vez de presentar otro acuse de
   recepción. Un UUID reutilizado con datos distintos se rechaza. Navegar y abrir
   un formulario nuevo genera otro UUID (no hay deduplicación entre sesiones).
2. `change_camping_reservation(id,target,actor,reason,historyId)` serializa
   dos acciones sobre una misma reserva; solo acepta `pending->confirmed`
   o `pending|confirmed->cancelled`. Confirmar no suma plazas. Cancelar
   resta una sola vez si `occupancy_allocated_at` no es null; si falta un
   contador o quedaría negativo aborta toda la operación. Inserta historial
   y, si hay correo, notificación del cambio. Reservas legacy no contabilizadas
   se pueden cancelar, pero no se restan plazas inexistentes.
3. `set_camping_capacity(value)` bloquea ajustes concurrentes y rechaza
   activación si existen reservas futuras activas sin conciliar, rangos
   históricos ambiguos o estados desconocidos que podrían estar activos, o el nuevo
   valor es menor al máximo comprometido en alguna noche futura. Solo la
   Server Action admin `setCampingCapacityAction` lo invoca. NULL permanece
   como modo sin control: no inventar un aforo antes de conocerlo.

`lib/reservas/pricing.ts` contiene `listCampingNights` y la fecha local
`America/Bogota` puras; el cliente no importa `lib/db`. El formulario
exige como mínimo *mañana por fecha de Colombia* (NO exactamente 24 horas:
no se solicita hora de entrada). `lib/reservas/occupancy.ts` lee aforo
directamente de Neon, sin `getSiteSettings()` cacheado/fallback, y muestra
ocupación/restante por noche. La página admin de configuración permite editar
aforo; admin y staff lo consultan pero staff no lo modifica.

4. `cancel_camping_by_visitor` y `expire_camping_reservation` (migración 0029) revisan sus
   reglas con la fila bloqueada y después llaman a `change_camping_reservation`. Sección 27.4.

### Paneles y notificaciones

`getReservationsPage` pagina en servidor (20 filas), filtra estado,
busca contacto/nombre/ID, incluye avisos, historial y ocupación. El error de
BD se propaga a `error.tsx` en ambas rutas (aviso con reintento, no tabla vacía
al fallar Neon). Admin/staff
comparten `components/reservas/reservations-table.tsx`: detalles de
noches, carpas, total estimado, ocupación, estado correo/Calendar, botones
confirmar/cancelar, contacto telefónico y reintento. La Server Action
reverifica `getModeratorSession()`; tipos antiguos muro/boulder solo se
muestran, sin modificar aforo.

Al guardar, `processReservationJobs` intenta correo admin solo si se configuró
`ADMIN_NOTIFICATION_EMAIL` (si falta, la tarea queda fallida y visible; no
reenvía datos de visitantes a ningún buzón personal de fallback) y correo cliente
(solo si tiene email). Los correos de reservas admiten un remitente específico
mediante `RESERVAS_EMAIL_FROM`, por ejemplo
`El Higuerón Reservas <reservas@elhigueron.xyz>`, pero esa separación queda
**desactivada mientras la variable esté vacía**: por defecto siguen usando
`notificaciones@elhigueron.xyz` igual que publicaciones/respuestas. El dominio
verificado autoriza el envío desde `reservas@`, pero la recepción/reenvío de ese
buzón debe configurarse y probarse antes si se espera recibir respuestas.
Calendar está temporalmente inactivo (ver borrador abajo).
Plantilla de pre-reserva incluye 4 reglas
de `Visita.rules` + políticas legales ES/EN. Cambios de estado generan email
de confirmación/cancelación. `sendEmail` usa idempotencyKey por reserva/tipo;
Resend deduplica durante **24 horas**, no indefinidamente. La columna
`emailSent` de respuesta indica aceptación por Resend (no entrega final);
sin RESEND_API_KEY queda pendiente. Solo-teléfono exige contacto manual.
La cola registra intentos, errores y reintentos (máximo 3; después manual).
La ruta `GET /api/cron/reservation-sync` requiere `CRON_SECRET` y procesa
pendientes. `vercel.json` declara un Vercel Schedule hourly (`0 * * * *`,
UTC), con `requestMethod: GET` para esta ruta; se instala solo tras desplegar
en Vercel y poner el MISMO `CRON_SECRET` en Production. En Hobby el scheduler
puede retrasarse dentro de su ventana de jitter (15 min); sin el secreto la
ruta responde 401 y no procesa trabajos. Reintento manual protegido para
admin y staff.

**Función en borrador / desarrollo futuro — Google Calendar desactivado
(2026-11-30):** `lib/calendar/google-calendar.ts` y la conciliación siguen
guardados, pero no son operativos. `GOOGLE_CALENDAR_ENABLED` debe ser
exactamente `true` **y además** deben existir credenciales completas; en
cualquier otro caso `isCalendarSyncEnabled()` es falso. Esto bloquea las tres
rutas que podían tocar Google: alta de reserva, reintento manual y cron. Las
nuevas reservas quedan con `calendar_sync_status = skipped`; el cron no selecciona
trabajos de Calendar y `syncCalendarEvent` tiene una segunda barrera defensiva.
Así, una reserva real no puede crear, actualizar ni borrar eventos mientras la
integración esté apagada.

El diseño conservado usa `google-auth-library` para cuenta de servicio con
acceso de edición al calendario **o** OAuth offline con refresh token. Un evento
all-day por reserva (fin exclusivo), opaco, con número de personas y referencia
interna sin teléfono/correo/notas. El ID es el UUID sin guiones (válido para
Google), para reintentos idempotentes y detección de 409 con propiedad privada
`reservationId`. Al cancelar se comprueba esa propiedad antes de borrar. Si GET
del evento devuelve 404, primero verifica con `events.list` que el calendario
configurado siga existiendo y sea accesible, antes de interpretarlo como evento
ausente. Tras crear, un worker vuelve a conciliar aunque el otro haya marcado
`ok` al borrar un evento aún inexistente: evita el evento fantasma si
alta/cancelación se cruzan. `calendar_sync_status` puede mostrar `skipped`,
`pending`, `ok` o `failed`; mientras el borrador esté apagado lo esperado es
`skipped`. Ante caídas externas Neon no revierte reservas: Calendar NO
controlaría el aforo ni siquiera cuando se active. La política de privacidad
menciona el flujo de forma condicional; antes de activarlo en producción hay
que revisar de nuevo el aviso y obtener autorización del responsable.

**Guía operativa recomendada para activar Calendar (cuenta de servicio):**

1. En una cuenta personal o institucional de Google crear un calendario
   secundario dedicado, por ejemplo «Reservas Camping El Higuerón», en vez de
   usar el calendario personal principal. La cuenta institucional es preferible
   para continuidad del negocio, pero no es un requisito técnico. En los ajustes,
   copiar el ID de «Integrar calendario»;
   normalmente termina en `@group.calendar.google.com`. Ajustar la zona a
   `America/Bogota`.
2. En Google Cloud crear/seleccionar un proyecto y habilitar **Google Calendar
   API**. Crear una cuenta de servicio solo para esta integración y una clave
   JSON. La cuenta no necesita ser propietaria del calendario ni delegación de
   dominio si el calendario se comparte explícitamente con ella.
3. Compartir el calendario dedicado con el correo de la cuenta de servicio con
   permiso de edición de eventos («hacer cambios en los eventos»), no permiso
   para administrar el uso compartido salvo necesidad operativa.
4. Configurar en el servidor `GOOGLE_CALENDAR_ID`, `GOOGLE_CALENDAR_CLIENT_EMAIL`
   y `GOOGLE_CALENDAR_PRIVATE_KEY`; dejar `GOOGLE_CALENDAR_IMPERSONATE` vacío
   cuando no haya delegación de dominio. En `.env`/Vercel la clave puede llevar
   saltos codificados como `\n`; el código los convierte antes de firmar.
5. Configurar **solo un método**. Si están completas las variables OAuth, el
   código las prefiere sobre la cuenta de servicio; mezclar ambas puede ocultar
   una mala configuración. OAuth con refresh token queda como alternativa, pero
   la cuenta de servicio compartida es la ruta recomendada para servidor.
6. Mantener `GOOGLE_CALENDAR_ENABLED=false` mientras se preparan credenciales.
   Validar primero con una lectura `events.list` sin crear eventos y solo en un
   entorno controlado activar temporalmente `GOOGLE_CALENDAR_ENABLED=true`.
   Después hacer una reserva de prueba controlada y cancelarla, verificando alta,
   actualización y borrado. No probar con clientes reales. Calendar sería espejo
   operativo: Neon sigue decidiendo disponibilidad y aforo.
7. Antes de activarlo en producción documentar la cuenta propietaria, permisos,
   responsable de recuperación, política de privacidad y procedimiento de
   desactivación. Para apagarlo basta volver `GOOGLE_CALENDAR_ENABLED` a
   cualquier valor distinto de `true`; no hace falta borrar credenciales ni código.

### Puesta en marcha y estado comprobado (2026-11-30)

La migración 0021 se aplicó a la **Neon configurada en `.env.local`** como
única transacción HTTP Neon de 21 sentencias, tras comprobar que faltaba la
columna de aforo y que `reservation` tenía **0 filas**. Tras el commit,
`camping_capacity_per_night` existe; las tres funciones y tres tablas
nuevas existen; reservas y contadores siguen vacíos. El backfill NO se
ejecutó porque no había reservas anteriores. `site_settings` mantiene el
aforo inicial de **30 personas por noche**, aprobado por el responsable y
aplicado mediante `set_camping_capacity(30)`. Puede editarse después desde
`/admin/contenido` (solo administradores); las nuevas reservas que excedan
ese límite por cualquier noche se rechazan atómicamente en Neon. Esta
verificación corresponde a la URL local, no demuestra qué Neon utiliza
Vercel Production.

El historial `drizzle.__drizzle_migrations` fue **reconciliado el 2026-11-30**.
Antes de escribirlo se hizo una introspección de solo lectura: el esquema vivo
coincidía semánticamente con `drizzle/meta/0021_snapshot.json` (26 tablas,
columnas, índices, llaves y restricciones), y existían las tres funciones
especiales de camping. Como el historial estaba vacío, se insertaron en una
transacción bloqueada e idempotente las 22 filas correspondientes a
`0000`–`0021`, usando el SHA-256 exacto de cada SQL y el `folderMillis` de
`drizzle/meta/_journal.json` (formato interno de Drizzle). Después
`pnpm db:migrate` terminó correctamente sin agregar filas ni repetir migraciones:
quedaron 22 hashes y el último es `0021_useful_black_bolt`. Ya no está vigente
la prohibición absoluta de `db:migrate` por historial vacío; para cambios
futuros usar el flujo normal `db:generate` → revisar SQL → backup/branch →
`db:migrate`. `db:push` sigue reservado a prototipos y no debe usarse como
sustituto del historial. No hubo clave de Neon API para crear rama/backup en
esta reparación; la escritura fue solo de metadatos del journal, transaccional
y verificada, pero futuras migraciones deben planificarse con respaldo.

En `.env.local` ya estaban `RESEND_API_KEY` y `ADMIN_NOTIFICATION_EMAIL`
(este último coincide con el contacto legal publicado, no es un buzón
institucional independiente). Una consulta **sin envío** a `GET /domains`
de Resend respondió 401 `restricted_api_key`, por lo que no permite
verificar desde aquí si `elhigueron.xyz` está validado; una clave limitada
al envío puede dar esa respuesta. Se fijó `NEXT_PUBLIC_APP_URL` local al
origen público para que los correos no enlacen a localhost. El operador confirmó en el panel que el dominio estaba verificado y autorizó una única prueba a
`delivered+reservas@resend.dev`; Resend la aceptó para procesamiento con id
`01a22d67-93d8-767b-86eb-7a40700da3e7`, y el panel lo marcó después como
`delivered`. Así queda verificada la cadena dominio + remitente + clave de envío;
no se enviaron correos reales a clientes.

**Guía para futuras verificaciones de Resend:**

- La clave correcta de la aplicación tiene **Sending access** y está
  restringida a `elhigueron.xyz`. Que `GET /domains` devuelva 401
  `restricted_api_key` es esperado: significa que no puede administrar ni
  consultar dominios, no que el envío esté roto. No ampliarla a Full access
  ni rotarla solo por ese registro. En Logs, el intento relevante es
  `POST /emails`, no `GET /domains`.
- `POST /emails` con estado 2xx significa que Resend **aceptó** el correo;
  no prueba entrega final. La entrega se comprueba en Emails por el evento
  posterior (`delivered`, rebote, retraso o queja). En la prueba citada el
  resultado fue `delivered`.
- Para pruebas controladas usar únicamente direcciones de Resend como
  `delivered+etiqueta@resend.dev`; nunca correos falsos de Gmail/Outlook ni
  clientes reales. Estas pruebas consumen cuota. Enviar una sola vez con una
  idempotency key nueva, esperar y revisar el panel; no reintentar en bucle.
- La verificación del dominio `elhigueron.xyz` autoriza remitentes de ese
  dominio, incluidos `notificaciones@elhigueron.xyz` y
  `reservas@elhigueron.xyz`, pero no crea buzones de recepción. Para recibir
  correo se usa el reenvío de ImprovMX (ver el punto siguiente). La prueba
  controlada entregada usaba `notificaciones@`; si se activa
  `RESERVAS_EMAIL_FROM="El Higuerón Reservas <reservas@elhigueron.xyz>"`, hacer
  una única prueba controlada con ese remitente antes de operar correos reales
  de reservas.
- **Logo del remitente y reenvío de entrada (2026-12-07).** Lo hizo el dueño
  en paneles externos. En este repositorio no cambió nada.
  - *Problema:* en Gmail, los correos del sitio no tenían foto del remitente.
    Esa foto la decide el programa de correo de quien recibe, no el correo:
    Gmail muestra la foto de la cuenta de Google que corresponde a la dirección
    que envía. Con Resend no hay buzón, así que esas direcciones no podían
    recibir el código de verificación de Google.
  - *Reenvío:* ImprovMX (plan gratis, cuenta registrada con el Gmail personal
    del dueño) reenvía al Gmail del dueño el correo que llega a
    `@elhigueron.xyz`. Los alias (`notificaciones`, `reservas` o `*`) se ven en
    el panel de ImprovMX.
  - *DNS (Vercel, en la raíz del dominio):* `MX mx1.improvmx.com` (prioridad
    10) y `MX mx2.improvmx.com` (prioridad 20), los dos con TTL 60. Antes la
    raíz no tenía MX. No hay TXT SPF en la raíz: ImprovMX lo marca como
    advertencia, pero solo hace falta para enviar desde ImprovMX. Si se
    agrega: `v=spf1 include:spf.improvmx.com ~all`. No afecta el envío de
    Resend, que tiene su SPF/MX en `send.elhigueron.xyz` y su DKIM en
    `resend._domainkey`.
  - *Cuentas de Google:* una con `notificaciones@elhigueron.xyz` y otra con
    `reservas@elhigueron.xyz` ("Usar mi dirección de correo electrónico
    actual"), cada una con el logo como foto de perfil. Google pidió
    verificar con el teléfono (código QR). El logo puede tardar días en
    aparecer y solo se ve en Gmail. Para otros programas de correo, se puede
    registrar la misma dirección en Gravatar.
  - **No quitar ImprovMX ni los dos MX.** Google envía a esas direcciones los
    avisos de seguridad y los códigos para recuperar las cuentas. Sin el
    reenvío, esos correos se pierden y las cuentas no se pueden recuperar.
    Además, las respuestas de los clientes a una notificación o a una reserva
    llegan al Gmail del dueño. Si se cambia de servicio de reenvío o se crean
    buzones reales, primero hay que configurar el servicio nuevo y después
    cambiar los MX.
  - Si se agrega otro remitente (otra dirección en `lib/email/resend.ts` o en
    variables como `RESERVAS_EMAIL_FROM`), repetir el proceso: revisar el
    alias en ImprovMX, crear la cuenta de Google y subir el logo.
- La prueba `delivered@resend.dev` valida la cadena técnica de Resend, pero
  no garantiza posición en bandeja ni ausencia de spam en proveedores reales.
  Revisar DMARC/entregabilidad antes de operar campañas o alto volumen.
- Nunca pegar el token completo en chat ni en documentación. Si se expone,
  revocarlo y crear uno nuevo de Sending access restringido al dominio.

Se creó un secreto aleatorio en `.env.local` (ignorado por git), sin
imprimirlo; **no está en Vercel**. `vercel.json` queda preparado para que el
schedule se active en Production tras desplegar código y secreto. Google
Calendar está deliberadamente apagado con `GOOGLE_CALENDAR_ENABLED=false` por defecto;
las reservas nuevas figuran `skipped` aunque en el futuro se agreguen credenciales,
hasta que el interruptor se active tras la validación controlada.
`pnpm build` se repitió después de migrar, fijar el aforo en 30 y desactivar
Calendar: compiló, completó TypeScript y generó las 132 páginas estáticas sin
errores de columna, Resend, Calendar o prerender. Además se sirvió ese build
localmente en puerto aislado: `/es` y `/es/reservas` respondieron 200 y
`/api/cron/reservation-sync` respondió 401 sin `CRON_SECRET`, como corresponde.
Esa verificación no sustituye configurar correctamente las variables de Vercel
Production ni una prueba con datos reales controlados tras desplegar.
Política/condiciones deben pasar revisión legal del responsable. El captcha sigue
aplazado; hoy protege el límite de envíos (sección 23). Las carpas también se apartan por
noche (32.3) y la web tiene límites de personas y noches (32.4).

**Verificación local antes de migrar:** `pnpm build` compiló y generó rutas,
pero el prerender consultó la Neon antigua y registró errores
`column camping_capacity_per_night does not exist`; `getSiteSettings()` usa
temporalmente sus tarifas de fallback, por lo que ese build NO sirve para
publicación. **Reconstruir/desplegar de nuevo** con el esquema actualizado
antes de operar; no confundir exit code 0 con esquema sincronizado. Pruebas puras
de reservas/plantillas, `tsc --noEmit` y lint pasan (lint conserva avisos
preexistentes). No hubo prueba de concurrencia en base aislada ni envíos reales.

**Hallazgos de auditoría de integración:** el SDK de Resend acepta la clave
idempotente como *segundo argumento* de `emails.send(...)`, que construye el
header `Idempotency-Key`; incluirla en el objeto de correo compila por un
spread, pero no envía el header. Una prueba con `fetch` simulado lo verifica
sin enviar mensajes. Los componentes cliente no deben importar
`lib/reservas/occupancy.ts`, pues carga Neon en el navegador; cálculos puros
de fechas viven en `pricing.ts` y `occupancy.ts` declara `server-only`.
`getSiteUrl()` valida el origen para impedir enlaces a esquemas inseguros
en los correos (HTTPS o HTTP solo en localhost).
La antigua dirección personal predeterminada para alertas de admin se eliminó:
en publicaciones y respuestas sin `ADMIN_NOTIFICATION_EMAIL` no hay envío a
admin; en reservas el fallo queda pendiente de intervención. Definir el
buzón institucional real al desplegar.
`getSiteSettings()` al fallar Neon usa fallback de tarifas: en build con
migración pendiente puede parecer que se generaron páginas válidas. Tratar
las advertencias de esquema del build como bloqueo para publicar.

---

## 21. Rendimiento del entorno local (`pnpm dev`) — diagnóstico 2026-12-02

Síntoma: "al arrancar el sitio es muy lento". El log `.next/dev/logs/next-development.log`
mostró: `⚠ Slow filesystem detected` (benchmark 521 ms), ~56 s compilando
`proxy` y ~4 min compilando `/[locale]` en la primera visita.

Causa principal (no es código): el repositorio vive en `L:`, una partición del
disco **mecánico** (HDD Toshiba MQ04, SATA) — el equipo tiene un SSD M.2 en `C:`.
Turbopack lee miles de archivos de `node_modules` y escribe su caché en
`.next/dev/cache` (llegó a 3.5 GB); en HDD cada acceso aleatorio es lento, y la
CPU (i7-7500U, 2 núcleos) alarga la compilación.

Acciones recomendadas, en orden de impacto:
1. Mover el repositorio a `C:` (SSD) y volver a correr `pnpm install`.
2. Excluir la carpeta del proyecto del análisis en tiempo real de Windows
   Defender (lo hace el usuario; es un ajuste de seguridad del equipo).
3. Si `.next/dev/cache` crece de nuevo a varios GB, borrar `.next` con el
   servidor detenido (se regenera solo).
4. Para solo *ver* el sitio sin editar: `pnpm build` una vez y luego
   `pnpm start` — las páginas ya compiladas responden al instante.

Notas de código relacionadas:
- Las 24 advertencias de ESLint no afectaban el arranque (React Compiler no
  está activado en `next.config.mjs`). Se corrigieron todas el 2026-12-02,
  `pnpm lint` queda en 0 errores / 0 advertencias (ver 21.1).
- Hecho el 2026-12-02: `app/[locale]/layout.tsx` ya no envía todos los mensajes
  al navegador, solo los que usan los componentes cliente (sección 22.4).

### 21.1 Limpieza de advertencias de ESLint (2026-12-02)

Convenciones que quedan establecidas para código nuevo:

- **Formularios con React Hook Form: usar `useWatch`, nunca `form.watch()`.**
  `form.watch()` hace que React Compiler omita el componente
  (`react-hooks/incompatible-library`). Patrón:
  `const x = useWatch({ control: form.control, name: "x" })`, declarado al
  inicio del componente (es un hook: nunca dentro de un ternario o JSX).
  Migrados: `reservation-form.tsx`, `muro/ascent-form.tsx`,
  `boulder/boulder-post-form.tsx`, `camping/camping-post-form.tsx`,
  `equipos/equipment-post-form.tsx`, `comunidad/community-post-form.tsx`,
  `posts/post-reply-section.tsx`.
- `SocialUrlField` (boulder/camping/muro) ya no recibe `form: any`; recibe
  `url`, `registration` (`form.register("socialMediaUrl")`), `error` y `t`.
- **Navegación post-login:** `lib/auth/full-reload-navigation.ts`
  (`navigateWithFullReload`) centraliza la recarga completa tras login,
  registro y cambio forzado de contraseña. Es intencional (commit 1b1c5e6:
  `router.push` dejaba /admin en blanco en producción); NO reemplazar por
  `router.push`. Construye una URL absoluta del mismo origen.
- `components/contact-field.tsx`: desestructurar el `field` de
  `useController` (incluido `ref`) en vez de leer `field.x`, o la regla
  `react-hooks/refs` trata cada acceso como lectura de ref durante render.
- Fuentes externas del navegador (matchMedia, Embla) se leen con
  `useSyncExternalStore`, no con `setState` dentro de `useEffect`:
  `components/ui/carousel.tsx` (además se corrigió que
  no se desuscribía de `reInit`).
- Nota (2026-12-14): `sidebar.tsx`, `use-mobile.ts` y las demás primitivas sin uso se
  borraron (sección 41.7). `carousel.tsx` sí se usa, en las reseñas de la portada.

---

## 22. Auditoría y refactor 2026-12-02 (`/optimizacion`)

### 22.1 Datos privados y permisos (corregido)

| Problema | Corrección |
|---|---|
| El correo/teléfono de quien respondía una publicación viajaba en el HTML público | `getPublicRepliesByPosts` selecciona solo columnas públicas (`PublicReply`) |
| `lib/contacts/{link,queries,upsert}.ts` y `lib/cuenta/queries.ts` tenían `"use server"`: funciones internas sin permisos marcadas como endpoints | `server-only` (o sin directiva en `upsert.ts`, que también usa el script de backfill) |
| Las páginas de admin/staff dependían solo de la guarda del layout | `requireRole` en cada `page.tsx` |
| El staff podía borrar contactos, contra la sección 12.6 | `getAdminSession()` |
| Bloquear a un usuario no cerraba su sesión | Se borran sus sesiones y `getSession` ignora cuentas bloqueadas |
| `mediaUrls` aceptaba cualquier URL | Solo `https://res.cloudinary.com/<cuenta del sitio>/` |
| Detección de red social por texto parcial (`youtube.otrositio.com`) | Dominio exacto o subdominio |

### 22.2 Usuarios (corregido)

- Crear usuario y restablecer contraseña fallaban siempre (sección 5).
  Comprobado con Better Auth 1.6.27 y su adaptador en memoria: antes FORBIDDEN,
  ahora crea el usuario y permite entrar con la contraseña nueva.
- Borrar a alguien del staff que hubiera registrado rentas fallaba por la FK.
- El panel inventaba un id para el usuario recién creado; ahora usa el real.
- Los registros nuevos se guardaban con rol `"user"`. `admin({ defaultRole:
  "visitante" })` lo corrige hacia adelante. Las filas antiguas con `"user"`
  siguen funcionando porque `isRole` las trata como visitante.

### 22.3 Fechas, rentas, comentarios (corregido)

- **"Hoy" en hora de Colombia.** Varios formularios usaban UTC: desde las 7 p. m.
  el sitio creía que ya era mañana (planes de Comunidad vencidos antes de tiempo,
  rentas con fecha del día siguiente). Todo usa `lib/date.ts`.
- Rentas de equipos atómicas (sección 6.b.1). SQL probado en Postgres en memoria.
- Respuestas solo a publicaciones que existen y no están ocultas.
- Los correos de publicaciones y respuestas se envían con `after()`: el visitante
  no espera a Resend.
- Ocultar Boulder ahora también oculta `/boulder/BLDRxx`.
- El cron de reservas compara bytes (un encabezado con tildes producía error 500)
  y atiende primero lo menos intentado.
- El chat guarda una autorización por conversación, no una por mensaje.

### 22.4 Textos que viajan al navegador

`i18n/client-messages.ts` excluye los namespaces que solo usa el servidor
(`SERVER_ONLY_NAMESPACES`) y los de paneles (`PANEL_ONLY_NAMESPACES`, que agregan
los layouts de admin/staff/cuenta). **Si un componente cliente empieza a usar uno
excluido, hay que sacarlo de la lista**; `pnpm check:i18n` falla si se olvida.
Ejecutarlo junto a `pnpm lint` y `pnpm build`.

### 22.5 Base de datos — índices aplicados

`drizzle/0022_glossy_maverick.sql` se aplicó el 2026-12-02 con `pnpm db:migrate`,
autorizado por el usuario, a la Neon de `.env.local`. Antes: 22 migraciones
registradas y solo la 0022 pendiente. Después: 23 registradas, 12 de 12 índices
válidos y el mismo número de filas en las tablas afectadas.

**Comparación código ↔ Neon ↔ sitio publicado (2026-12-02, solo lectura):**
- Código y Neon coinciden: 26 tablas, 271 columnas, 33 índices, 19 llaves
  foráneas y las 3 funciones de camping. Sin faltantes ni sobrantes.
- `https://elhigueron.xyz` (Vercel) muestra los mismos datos: los 2 ids únicos de
  publicaciones del muro, los 5 ids de botones de guías, las 2 guías, las tarifas,
  los precios de equipos revisados y el número de carpas.
- Conclusión: todo indica que es la misma base. Una copia exacta (rama de Neon)
  se vería igual; la prueba definitiva es comparar el host de `DATABASE_URL` en
  Vercel (Settings → Environment Variables → Production) con el de `.env.local`.

### 22.6 Limpieza

- Dependencias quitadas: `date-fns`, `autoprefixer` (nadie las importaba).
- Archivos quitados: `components/admin/coming-soon-badge.tsx`,
  `components/theme-provider.tsx`.
- Código unificado: subida de imágenes, validación de publicaciones, fechas,
  guarda de administrador.
- Las primitivas `components/ui/*` sin uso se conservaron aquí y se borraron el
  2026-12-14 (sección 41.7).

### 22.7 Observaciones abiertas

1. **Verificación por teléfono:** hecha por WhatsApp, revisada a mano por el equipo (sección 35). La del correo está en la
   sección 25.
2. Resuelto el 2026-12-14: las respuestas se borran con su publicación (sección 42).
3. Borradores sin cambios: `/staff/publicaciones`, `/staff/contenido`, Google Calendar y
   theCrag.

### 22.8 Verificación

Comprobado el 2026-12-02:
- `pnpm lint`, `tsc --noEmit`, `pnpm check:i18n` y `pnpm build`: sin errores.
- 17 pruebas existentes: todas pasan.
- Migraciones 0000-0022 y SQL de rentas, contactos y borrado de usuarios, en
  Postgres en memoria (no en Neon).
- Build servido en local: 48 páginas públicas es/en con 200 y sin textos
  faltantes; 10 rutas de panel con cookie falsa redirigen al login.
- Cada página pública envía unos 83 KB menos de textos (sin comprimir).

No comprobado: los paneles con una sesión real, el envío real de formularios y
correos, ni el despliegue en Vercel. La única respuesta
guardada es de una publicación borrada y no se muestra, así
que la corrección del contacto expuesto se verificó por columnas y tipos, no con
una fila real.

### 22.10 Contraste sobre el verde `accent` (2026-12-02)

`--accent` es un verde oscuro y `--muted-foreground` un gris casi igual de oscuro:
gris sobre ese verde no se lee. Ni lint, ni `tsc`, ni el build lo detectan.

- Opciones de listas: `components/ui/{select,command}.tsx` pasan a claro los
  textos con `text-muted-foreground` y los íconos de la opción resaltada;
  `dropdown-menu.tsx`, solo los íconos. Un color puesto con otra clase no cambia.
- Todo `hover:bg-accent` va con `hover:text-accent-foreground`.
- Al revés: `Button` `outline`/`ghost` pone el texto claro en hover. Si se cambia
  el fondo por uno suave (`hover:bg-forest/10`), agregar `hover:text-forest`.

### 22.11 Revisión de `/admin/equipos` (2026-12-02)

**Migración `0023_freezing_firebrand.sql`: aplicada el 2026-12-02** a la Neon de
`.env.local`, autorizada por el usuario. Agrega `equipment_item.deleted_at` y
`equipment_item_rental.price`, y copia el precio actual a las rentas existentes.
Después: 24 migraciones, 30 equipos y 36 rentas (igual que antes), y las 36 rentas
con precio.

**Corregido:**
- **Precio por renta.** Cada renta guarda el precio del día en que se registró.
  Si se guardó sin precio, usa el del objeto; al editar el objeto queda fijo.
- **Eliminar.** No se puede si está rentado. Con rentas, solo se oculta
  (`deletedAt`) y su ID no se reutiliza; sin rentas, se borra. Toda consulta nueva
  del inventario debe filtrar `isNull(equipmentItem.deletedAt)`.
- **Cancelar renta** pide confirmación. **Fechas futuras** rechazadas en el
  formulario y en el servidor.
- **Fotos.** `bodySizeLimit: '4.5mb'` en `next.config.mjs` (Next corta en 1 MB por
  defecto y Vercel en 4,5 MB). El límite de 4 MB vive en
  `lib/storage/image-limits.ts` y se revisa también antes de enviar. Aplica a
  equipos, guías y novedades, que ahora avisan si la subida falla.
- **Fallas de internet.** En este panel, `runAction()` convierte la falla en un
  mensaje; antes salía la página de error.
- **Datos viejos en formularios.** Un diálogo de "crear" siempre montado conserva
  sus datos (foto, categoría, errores). Se monta solo mientras está abierto:
  `{open && <Dialogo/>}`. Mismo error corregido en Guías (logo y enlaces) y
  Usuarios (el rol elegido pasaba al siguiente usuario).
- **Filtro de fechas** propias: ya no marca "Todo el historial".

**Regla de negocio (dueño, 2026-12-06): cada renta es de un día.** Si el cliente se
queda con el equipo otro día, se registra **otra renta**. Por eso los ingresos suman
un día por renta, y está bien.

**Revisión del 2026-12-06** (`lib/equipos/analytics.ts`, pruebas en `analytics.test.ts`):
- La duración usa el día de Bogotá (`toBogotaDate`): antes, devolver después de las
  7 p. m. sumaba un día. Una duración mayor que 1 significa que el equipo volvió tarde.
- Se quitó el "mes de menor demanda" (el dueño no lo necesita). Queda el mes más viable;
  el mes en curso compite aunque esté incompleto.
- Los códigos se ordenan por su número (`compareItemCodes`): `999` antes que `1000`.

**Mejoras hechas (2026-12-02):**
- **CSV.** En español separa con `;` y usa coma decimal; en inglés, `,` y punto.
- **Talla** en la tabla de rentas activas.
- **Buscador y filtros** (categoría, talla, estado): lógica en
  `lib/equipos/search.ts` e interfaz en `components/admin/equipment-item-filters.tsx`.
  Se usan en Inventario, "Estado del inventario" y "Agregar renta".
- **"Agregar renta"** usa una lista con buscador en vez del desplegable, y ya no
  preselecciona ningún objeto (evita rentar el primero por error).
- **Quitar foto** en el formulario del objeto. La foto sale al guardar. En el sitio
  publicado, el archivo se borra de R2 si nada más lo usa (sección 15.8).
- **Carga gradual** (`loading="lazy"`) en las imágenes del panel y de Datos.

**PARA MÁS ADELANTE (decidido por el usuario el 2026-12-02: le gusta la idea, pero
no se desarrolla ahora). No empezar sin que lo pida.** Historial de devoluciones y
clientes de las rentas:

- **A. Historial** (sin cambios en la base; dificultad baja). Cada renta muestra si
  se devolvió o no, cuándo y quién la registró. Los datos ya existen
  (`returned_at`, `registered_by_user_id`). Buscador por cliente, objeto o ID y
  filtro: todas, activas, devueltas. El cliente aparece cuando exista la parte B.
- **B. Cliente** (dos columnas nuevas en `equipment_item_rental`: nombre y teléfono;
  dificultad media). Campos debajo de la fecha en "Agregar renta". En Rentas
  activas: columna Cliente y botones "WhatsApp" y "Editar cliente". Opcional:
  sugerir clientes anteriores al escribir.
- **C. Quién recibió** (una columna nueva, con el usuario; dificultad baja).
  "Marcar devuelto" sigue con un clic y guarda quién lo presionó.
- Rentas viejas: cliente y quién recibió dirían "sin datos".
- Uso: al entregar, elegir objeto y fecha y escribir el cliente; al recibir,
  "Marcar devuelto"; para consultar, buscar en Historial.
- **Por decidir antes de B:** si los datos son obligatorios (propuesta: sí), quién
  los ve (propuesta: admin y staff), aviso al cliente y política de privacidad, y
  cuánto tiempo se guardan (propuesta: borrarlos al año y conservar la renta).
- Orden propuesto: A, luego B y C.

**Propuestas sin decidir:** fecha de devolución esperada. ("Varios objetos por renta"
quedó cubierto en parte por los combos, 6.b.3, el 2026-12-07.)

**Comprobado:** 30 pruebas de las acciones y consultas reales en Postgres en
memoria, con todas las migraciones (salvo las sentencias repetidas de la 0005);
`pnpm lint`, `tsc` y `pnpm check:i18n`. Con la migración
aplicada, `pnpm build` genera las 132 páginas. **No comprobado:** el panel con una sesión real.

### 22.12 Fechas en pantalla y errores de hidratación (2026-12-02)

**Regla: en un componente no usar `toLocaleDateString()` ni
`toLocaleTimeString()` sin idioma y zona horaria.** Usar `formatDate`,
`formatTime` o `formatDateTime` de `lib/format-date.ts`.

- **Problema.** El servidor (Vercel usa hora UTC) y el navegador podían escribir
  la misma fecha distinto. Eso causa errores de hidratación y, desde las 7 p. m.
  de Colombia, podía mostrar el día siguiente. Ni lint, ni `tsc`, ni el build lo
  detectan.
- **Corregido.** 15 fechas en 7 archivos: paneles de chatbot, comunidad,
  contactos, publicaciones y reseñas, publicaciones de `/cuenta` y respuestas
  públicas. Usan el idioma del sitio y la hora de Colombia.
- **Formato.** Solo números y reloj de 24 horas. Los nombres de meses y
  "a. m./p. m." pueden cambiar entre Node y cada navegador.
- **Aviso que no es del sitio.** La clase `kapture-loaded` en `<body>` la agrega
  la extensión de navegador Kapture MCP. No requiere cambios en el código.

- **Reseñas (`/admin/resenas`).** El filtro de fechas y la gráfica por mes usan el
  día de Colombia (`toBogotaDate`). Antes, "Desde" incluía reseñas de la noche
  anterior, y las de la última noche del mes contaban en el mes siguiente.

- **Anuncio emergente.** "Mostrar desde/hasta" se escribe y se muestra en hora de
  Colombia, sin importar la zona del equipo. Todo campo `datetime-local` nuevo debe
  usar `isoToBogotaInput` y `bogotaInputToIso` (`lib/date.ts`). Lo guardado no cambia.

### 22.13 Fallas cortas de la base de datos en los paneles (2026-12-02)

**Problema.** Si Neon no respondía, `getSession` devolvía `null`, igual que si no
hubiera sesión. Un corte de segundos enviaba a `/login` a quien sí había entrado.

- **Reintento.** `readWithRetry` (`lib/auth/retry.ts`) lee la sesión otra vez a los
  0,4 s. Solo sirve para lecturas: repetir una escritura podría guardarla dos veces.
- **Páginas.** Si falla dos veces, `requireSession` lanza `SessionUnavailableError` y
  sale un aviso con "Reintentar". Sin respuesta de la BD nunca se da acceso.
- **`app/[locale]/error.tsx`** atrapa las fallas de los layouts de admin, staff y
  cuenta: el `error.tsx` de una carpeta no atrapa las de su propio `layout.tsx`.
  También cubre las páginas públicas.
- **Regla:** todo `error.tsx` debe usar `unstable_retry`, no `reset`. `reset` no
  vuelve a pedir los datos al servidor, así que el botón no arreglaba nada. También
  se corrigió en `/admin` y en los dos paneles de reservas.
- **Server Actions.** Reintentan igual. Si vuelve a fallar, responden "sin permiso"
  como antes: lanzar un error ahí podría borrar lo escrito en el formulario.

### 22.14 Datos privados en los registros (2026-12-02)

**Problema.** Cuando fallaba una consulta, el error traía sus valores (códigos de
sesión, correos, teléfonos). Quedaban en el log del servidor y, en desarrollo, en la
consola del navegador. El mensaje no decía la causa.

- **Corregido en un solo lugar.** `withSafeErrors` (`lib/db/safe-errors.ts`) envuelve
  el cliente en `lib/db/index.ts`. Cubre todas las consultas y `db.batch`, también
  las de Better Auth.
- **Qué se ve ahora.** `cause: fetch failed (ECONNRESET)` y `params: <hidden>`.
  También se borran `detail` y `where` de Postgres, y el valor de los errores de
  clase 22. Se conservan `code` y `constraint`, que usa el código.
- **Regla:** todo cliente nuevo de base de datos debe pasar por `withSafeErrors`.
  Después de actualizar Drizzle, correr
  `pnpm exec tsx --test lib/db/safe-errors.test.ts`.

`sendOTP` ya no escribe el teléfono ni el código (sección 24.2).

### 22.15 Revisión antes de publicar (2026-12-02)

- **Base de datos (solo lectura):** 25 de 25 migraciones registradas. 27 tablas, 276
  columnas, 34 índices y 19 llaves foráneas coinciden con el código.
- **Proyecto:** `tsc`, `pnpm lint`, `pnpm check:i18n`, 47 pruebas y `pnpm build`
  (132 páginas) sin errores. `pnpm-lock.yaml` coincide con `package.json`.
- **Build servido en local:** 76 páginas públicas con 200; 48 rutas de panel sin
  sesión van al login; `/evento` e `/historia` daban 404 a propósito (desde el
  2026-12-04, ocultas, llevan al inicio).
- **No comprobado:** variables de Vercel Production, paneles con sesión real, envío
  real de formularios y correos.

---

## 23. Límite de envíos (2026-12-02)

```
Server Action pública o /api/chat
   │ 1. zod valida los datos
   │ 2. isRateLimited(formulario, [correo, teléfono])   lib/rate-limit/guard.ts
   │      a. cuenta la IP       → si pasa el tope, bloquea
   │      b. cuenta el contacto → si pasa el tope, bloquea
   │      c. si quedó bloqueado pero es admin o staff, lo deja pasar
   │ 3. solo entonces guarda, envía correos o llama a OpenAI
   ▼
Neon: rate_limit (key = hash, hits, reset_at)
```

| Dónde | Por IP | Por correo o teléfono |
|---|---|---|
| Reservas | 10 por hora | 10 por día |
| Publicaciones (muro, camping, boulder, equipos y comunidad, sumadas) | 10 por hora | 10 por día |
| Respuestas | 10 por hora | 15 por día |
| Registro con Google (`registro`) | 10 por hora | — |
| Pedir un código por correo (sección 25) | 10 por hora | 5 por hora |
| Pedir una verificación del teléfono (`codigo_telefono`, sección 35: registro, perfil, cuenta y recuperar) | 10 por hora | 5 por hora |
| Escribir un código | 30 por hora | 25 por hora |
| Editar Mi perfil (no aplica a admin ni staff) | 30 por hora | 10 por hora |
| Cambiar la contraseña o cerrar la cuenta (`clave`; sí aplica a admin y staff) | 30 por hora | 10 por hora |
| Cancelar una reserva propia (`cancelacion`) | 30 por hora | 20 por hora |
| Chat | 30 cada 10 min y 200 por día | — |
| Ingreso (`/sign-in/*`, Better Auth) | 20 cada 10 min | — |

- **Los topes por IP son amplios a propósito:** quienes usan el mismo WiFi o la
  misma red celular pueden compartir IP.
- **Un formulario público nuevo debe llamar a `isRateLimited`** después de validar
  y antes de escribir o enviar. Ni lint, ni `tsc`, ni el build avisan si falta.
- **La acción devuelve `error: "rate_limited"`** y el formulario muestra
  `RateLimit.form`. El chat responde 429 con `Chat.api.rateLimited`.
- **Reservas:** la revisión va después de `existingSubmission()`. Reintentar una
  reserva ya guardada no cuenta. Los intentos sin cupo sí cuentan.
- **Si Neon falla, se deja pasar** y queda en el log: perder una reserva real es
  peor. Por eso el sitio sigue funcionando sin la migración, pero sin límites.
- **Privacidad:** `key` es un HMAC con `BETTER_AUTH_SECRET`. Cambiar esa clave
  reinicia los contadores. Las filas vencidas se borran con los envíos siguientes.
- **IP:** `x-real-ip` o `x-forwarded-for`, que Vercel sobrescribe. Si se pone otro
  proxy delante (p. ej. Cloudflare), revisar `getClientIp`: todos compartirían IP.
  Sin IP o en local no hay límite por IP, pero sí por contacto.
- **IPv6** se cuenta por red /64. En Gmail se ignoran los puntos y en todos los
  correos lo que va después de `+`.
- **Better Auth** cuenta en Neon con `customStorage.consume` y solo en producción.
  `/get-session` queda fuera para no escribir en cada página.

**También corregido:** los formularios de publicaciones y respuestas mostraban
"Datos inválidos" o "Error al guardar" en español a quien usa el sitio en inglés.
Ahora usan el texto traducido. Las acciones no deben devolver texto para mostrar.

**Migración `drizzle/0024_heavy_speed_demon.sql`:** la tabla `rate_limit` y su índice.

**Decidido:** la política de privacidad no menciona la huella cifrada de la IP que guarda el
límite de envíos (dueño, 2026-12-06). No volver a proponerlo.

**Pendiente (no empezar sin que el usuario lo pida):**
1. **Captcha:** aplazado por el usuario. Ver la sección 23.1.
2. Las cargas directas a Cloudinary y el Google Forms de `/form` no pasan por este
   servidor, así que no tienen este límite.
3. Muchas conexiones distintas a la vez todavía pueden abusar del sitio.

**Comprobado:** 27 pruebas, `tsc`, `pnpm check:i18n`, ESLint en las carpetas tocadas y `pnpm build` (132 páginas). El SQL se probó en Neon con una tabla temporal que se borró sola: cuenta, reinicia al vencer y limpia filas viejas. **No comprobado:** el bloqueo en el sitio real ni los mensajes en pantalla.

### 23.1 PARA MÁS ADELANTE: captcha (decidido por el usuario el 2026-12-02)

**No se usa por ahora.** Al usuario le parece un poco molesto para los visitantes y
el sitio todavía es pequeño, pero lo considera un tema importante. No empezar sin
que lo pida. Hoy la protección son los límites de envíos de la sección 23.

**Cuándo volver a proponerlo:** si llega spam a publicaciones o respuestas, si hay
reservas falsas repetidas, si aparecen muchos `[rate-limit] blocked` en los logs,
si sube sin explicación el consumo de Resend u OpenAI, o si crecen las visitas.

**Propuesta:** Cloudflare Turnstile dentro del formulario, modo visible
(`managed`). Casi nunca pide una acción y no exige mover el dominio a Cloudflare.
No usar la pantalla de verificación antes de cargar la página: molesta a quien solo
mira. El modo invisible oculta por qué falló un envío. Evitar los de escoger imágenes.

- **Dónde:** reservas, publicaciones, respuestas y registro. En el chat, solo al
  comenzar la conversación. En el ingreso no, porque ya tiene límite de intentos.
- **Cómo:** el widget entrega un código de un solo uso que vence a los 5 minutos. La
  Server Action lo valida en el servidor con la clave secreta, después de zod e
  `isRateLimited` y antes de escribir o enviar. Revisarlo solo en el navegador no
  protege. Pedir un código nuevo después de cada envío fallido.
- **Variables (nombres propuestos):** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (pública) y
  `TURNSTILE_SECRET_KEY` (secreta), en `.env.local` y en Vercel.
- **Lo que debe hacer el usuario:** crear la cuenta de Cloudflare, registrar
  `elhigueron.xyz` y copiar las claves.
- **También hay que:** agregar textos es/en y mencionar a Cloudflare en las políticas
  de privacidad y cookies.
- **Por decidir:** qué hacer si Cloudflare falla (bloquear y ofrecer WhatsApp, o
  dejar pasar con los límites de envíos).
- **No evita** una reserva falsa hecha a mano: ver el punto 2 de pendientes de la
  sección 23.

---

## 24. Auditoría completa (2026-12-02): seguridad, errores, copias y accesibilidad

### 24.1 Resultado por criterio

| Criterio | Resultado |
|---|---|
| Claves en el navegador | Ninguna. Revisados 53 archivos del sitio publicado y 86 del build |
| Base de datos y RLS | No había RLS. Escrita, probada y aplicada (0026). Desde el 2026-12-09 el sitio entra con `app_user`, un usuario con menos permisos (24.3) |
| Ingreso | Corregidas las contraseñas conocidas y las rutas sin uso (24.2) |
| Datos de otra persona | Consultas correctas. Correo verificado desde 2026-12-03 (25); teléfono por WhatsApp desde 2026-12-08 (35) |
| Inyección SQL y XSS | No se encontró ninguna. Reforzado (24.3) |
| Dependencias | De 78 avisos a 10; ninguno se puede usar contra el sitio (24.4) |
| Rutas de la API | Todas responden lo esperado |
| Errores y monitoreo | Nuevo (24.5); migración 0025 aplicada |
| Registros sin datos privados | Nuevo: se limpian todos (24.5) |
| Pruebas de ingreso y contraseñas | 26 pruebas nuevas (24.6) |
| Copias de seguridad | No había. Creadas y probadas con la base real (24.7) |
| Responsive | 9 desbordes corregidos; 0 en 44 páginas y 5 anchos (24.8) |
| Pagos y webhooks | **No existen en el sitio** (24.9) |
| Accesibilidad | 8 tipos de problema corregidos (24.8, 26.7); verde de WhatsApp resuelto (26.10) |

### 24.2 Ingreso y contraseñas

- **Contraseñas conocidas (grave, corregido).** Restablecer una cuenta ponía siempre
  la misma contraseña, y era la que aparecía en `.env.example`. Ahora cada vez se
  crea una distinta, al azar. El panel la muestra una sola vez.
- `.env.example` ya no trae contraseñas. `pnpm db:seed-admin` exige
  `ADMIN_PASSWORD` de 8 caracteres o más.
- **Rutas de Better Auth sin uso: cerradas (404).** La lista es
  `DISABLED_AUTH_PATHS` (`lib/auth/create-auth.ts`). Era posible pedir códigos por
  teléfono, y un código correcto abría la sesión sin contraseña.
- `sendOTP` ya no escribe el teléfono ni el código en el registro.
- Mínimo de 8 caracteres en todas partes (`lib/auth/password-policy.ts`).
- `/change-password` y `/verify-password` están cerradas (404) desde 2026-12-03: el cambio
  pasa por una Server Action con límite y aviso (sección 27.1).
- `localhost` ya no es un origen permitido en Vercel.
- `lib/auth.ts` solo conecta la base; la configuración vive en `create-auth.ts`
  para poder probarla con una base en memoria.

**"Olvidé mi contraseña":** hecho el 2026-12-03 para todas las cuentas con correo verificado,
también la del administrador principal (sección 27.1).

### 24.3 Datos, inyección y encabezados

- Las lecturas públicas de publicaciones ya no traen el contacto del autor. No
  llegaba al navegador, pero un error futuro podía mostrarlo.
- **Regla:** toda lista que llega del navegador se valida con `boundedArray`
  (`lib/validation.ts`), que mira el tamaño antes que el contenido.
- Nuevo encabezado `Content-Security-Policy` con reglas que no rompen nada. Una
  política completa para scripts es un trabajo aparte.
- **RLS.** `.enableRLS()` en todas las tablas (migración 0026 y las siguientes). Una tabla con
  RLS y sin política está vacía para cualquier usuario de la base que no sea el dueño.
- **Dos usuarios de la base (código del 2026-12-08, migraciones 0045 y 0046). Activo y publicado**
  (confirmado por el dueño el 2026-12-09): el sitio en Vercel y `pnpm dev` entran como `app_user`.
  Antes el sitio entraba como `neondb_owner`, que puede borrar tablas y se salta RLS; ahora, si se
  filtra `DATABASE_URL`, se pueden leer y cambiar filas, pero no borrar tablas ni cambiar su
  estructura.

  | Usuario | Variable | Dónde | Puede |
  |---|---|---|---|
  | `app_user` | `DATABASE_URL` | Vercel y `.env.local` | Leer y escribir filas, llamar las 8 funciones, leer `drizzle.__drizzle_migrations` (la copia anota la migración) |
  | `neondb_owner` (dueño) | `OWNER_DATABASE_URL` | **Solo** `.env.local` y el gestor | Todo: `pnpm db:migrate`, `db:push`, `db:studio` (`drizzle.config.ts`), el SQL Editor de Neon |

  - `0045_usuario_del_sitio.sql` (escrita a mano) crea `app_user` **sin contraseña**
    (`NOLOGIN`) si no existe, le da `USAGE` en el esquema, `SELECT/INSERT/UPDATE/DELETE` en las
    tablas, uso de secuencias, `EXECUTE` en las funciones y `ALTER DEFAULT PRIVILEGES` para lo
    que creen migraciones futuras. No puede crear, cambiar, vaciar ni borrar tablas, ni crear
    usuarios. La contraseña la pone el dueño a mano en Neon (`ALTER ROLE app_user WITH LOGIN
    PASSWORD '...'`); nunca va en el código.
  - `0046_politicas_app_user.sql` (generada): la política `app_user_todo` (`FOR ALL ... USING
    (true) WITH CHECK (true)`) en cada tabla. Sale de `appUserAccess()` en `lib/db/schema.ts`.
    Deja ver todas las filas a propósito: el sitio usa un solo usuario para todas las personas,
    así que **quién ve qué sigue decidido en el código** (sección 4). RLS solo impide que otro
    usuario de la base vea algo.
  - **Toda tabla nueva lleva `appUserAccess()` en su lista y `.enableRLS()`.** Sin la política el
    sitio la ve vacía. `tests/db/security.test.ts` falla si falta una de las dos.
  - Las pruebas corren **como `app_user`** (`tests/helpers/test-db.ts`: las migraciones como
    dueño y luego `set role app_user`), así que un permiso que falte aparece como prueba fallida.
    `createTestDb({ asOwner: true })` es solo para pruebas que necesitan al dueño.
  - Las funciones SQL corren con los permisos de quien llama (no son `SECURITY DEFINER`): una
    función nueva que toque una tabla funciona con los permisos de `app_user` sobre esa tabla.
  - `drizzle.config.ts` se niega a conectar (`migrate`, `push`, `studio`) sin
    `OWNER_DATABASE_URL`; `pnpm db:generate` no necesita base.
  - **Cómo se activó (2026-12-08/09, una sola base):** copia `pnpm db:backup`, `pnpm db:migrate`
    (0045 en adelante), contraseña de `app_user` en el SQL Editor de Neon, `DATABASE_URL` con
    `app_user` en `.env.local` y en Vercel (Redeploy), y contraseña nueva para `neondb_owner` (la
    vieja estuvo en Vercel). Las migraciones 0048-0050 recibieron los permisos solas gracias al
    `ALTER DEFAULT PRIVILEGES` de la 0045.
  - **Si hay que repetirlo** (base restaurada, 24.12, o rama `preview`, tarea 13): darle la
    contraseña con `ALTER ROLE app_user WITH LOGIN PASSWORD '...'` (solo letras y números, más de
    30, guardada en el gestor; nunca en el código). **No crear el usuario desde el panel de Neon:**
    esos usuarios reciben permisos de administrador (`neon_superuser`). Comprobar con
    `select rolname, rolcanlogin from pg_roles where rolname = 'app_user'` (`true`) y
    `select count(*) from pg_policies where policyname = 'app_user_todo'` (una por tabla). Un error
    "permission denied for …" es un permiso que falta en una migración, no algo que se arregle a mano.
  - Si Neon está conectado desde la integración de Vercel, revisar que no reescriba `DATABASE_URL`
    con la dirección del dueño.
  - Neon tiene además `playing_with_neon` (tabla de ejemplo de todo proyecto nuevo de Neon: 10 filas,
    sin RLS ni política, el sitio no la usa). Se puede borrar si el dueño lo decide; mientras exista,
    `app_user` puede leerla y la copia la incluye.

### 24.4 Dependencias

- Next 16.2.0 → 16.5.0 (tenía 5 fallas críticas), `drizzle-orm` 0.45.4,
  `better-auth` 1.6.35, y versiones mínimas de otras en `pnpm.overrides`.
- **`better-auth` 1.7.29 y `zod` 4.6 (32.6).** La 1.7 exige `user.ban_reason`,
  `user.ban_expires` y `session.impersonated_by` (migración 0039). Sin ellas **nadie puede
  entrar**, y ni `tsc` ni el build avisan.
- Los 10 avisos que quedan: 5 de `better-auth` (funciones que el sitio no usa), 1 de
  `zod` (cubierto con `boundedArray`) y 4 de herramientas que no se publican
  (`esbuild` y `minimatch`).

### 24.5 Errores, monitoreo y registros

```
console.error / console.warn del servidor
   │ lib/monitoring/console.ts (instalado por instrumentation.ts)
   │   1. redact.ts quita correos, teléfonos, claves, IP y contraseñas
   │   2. se escribe en el registro
   │   3. report.ts lo guarda
   ▼
Neon: error_event (un renglón por tipo de error, con contador)
   ├─▶ /admin/errores (solo administrador)
   └─▶ correo, si ERROR_ALERT_EMAIL está definida

Error que nadie atrapó      → onRequestError (instrumentation.ts) → report.ts
Error en el navegador       → instrumentation-client.ts → /api/monitoring/client-error
```

- **En código nuevo basta `console.error("[area] qué falló:", error)`.**
- **Solo guarda errores el sitio publicado** (`VERCEL_ENV=production`, función
  `shouldRecord` de `lib/monitoring/event.ts`). Las pruebas locales y las vistas
  previas usan la misma base: antes llenaban el panel y enviaban correos. Sus errores
  se siguen viendo en la consola. Si el sitio sale de Vercel, cambiar esta regla.
- No se guardan los avisos de Node (`ExperimentalWarning`, `DeprecationWarning`) ni los
  códigos de color de la consola.
- **Hidratación:** `kapture-loaded` y `data-mbtss-nonce` los agregan extensiones del
  navegador, no el sitio (sección 22.12).
- **`[Better Auth]: State not found`:** alguien abrió `/api/auth/callback/google` sin el
  parámetro `state` (a mano, un robot o recargando esa dirección). El viaje real a Google
  siempre lo trae. Better Auth lo manda a `/login?error=state_not_found`, que muestra el aviso
  general de Google. No es una falla del sitio. Apareció 4 veces el 2026-12-07, el día en que se
  configuró Google, y no volvió (revisado el 2026-12-09). `www.elhigueron.xyz` redirige al
  dominio sin `www`, así que el viaje empieza y termina en el mismo dominio. Si se repite
  mucho, se puede dejar de guardar en `lib/monitoring/`.
- Correo: uno por error al día y máximo 5 por hora. Los errores del navegador no
  envían correo, porque cualquiera puede inventarlos.
- La tabla borra lo que tenga más de 30 días y no pasa de 1000 renglones.
- Sin la migración 0025 el sitio funciona igual, pero los errores solo quedan en el
  registro y el panel lo dice.
- **`GET /api/health`:** 200 si la base responde y 503 si no. Sirve para un servicio
  que avise caídas (por ejemplo UptimeRobot).
- **Si la base se cae**, las páginas públicas siguen abiertas y muestran un aviso en
  lugar de las publicaciones o los equipos. Una lectura pública nueva debe usar
  `withFeedFallback` (`components/posts/feed-fallback.tsx`) o atrapar su error.
- **Cortes de internet:** `runAction` (`lib/client/run-action.ts`) y
  `usePanelAction` muestran un mensaje en vez de la página de error. Cubre los
  paneles, el ingreso, el registro y el cambio de contraseña.
- Páginas nuevas: `app/global-error.tsx` y `app/[locale]/not-found.tsx`.

### 24.6 Pruebas

`pnpm test` corre 203 pruebas. Usan un Postgres en memoria (PGlite) con todas las
migraciones. `tests/helpers/env.ts` pone una dirección falsa: nunca tocan Neon.

- `tests/auth/`: ingreso, bloqueo, sesiones y contraseña perdida, de principio a fin.
- `tests/db/`: migraciones desde cero, RLS, inyección, separación de cuentas, lista
  de errores y copias.

**La base ya se puede reconstruir desde cero.** La migración 0005 repetía dos tablas
y fallaba. Se corrigió el archivo; la base actual no cambia.

### 24.7 Copias de seguridad

| Comando | Qué hace |
|---|---|
| `pnpm db:backup --check` | Copia, restaura en memoria y compara. No escribe archivos |
| `pnpm db:backup` | Guarda una copia cifrada en `backups/` (fuera de git) |
| `pnpm db:restore backups/X.bak` | Revisa una copia. No cambia nada |
| `pnpm db:restore backups/X.bak --apply` | La restaura en `RESTORE_DATABASE_URL` |

- Requiere `BACKUP_PASSPHRASE` (16 caracteres o más) en `.env.local`. **Si se pierde,
  las copias no se pueden abrir:** guardarla también fuera de este equipo.
- **Cómo restaurar:** pasos en la sección 24.12. El comando se niega a escribir en la
  base del sitio o en una con datos.
- **Comprobado** con la base real (solo lectura): 26 tablas y 106 filas, idénticas al
  restaurarlas en memoria. La tabla `rate_limit` no se copia: vence en horas.
  El 2026-12-06, antes de aplicar 0036–0039: 29 tablas y 114 filas, idénticas.
- **Copia anterior a una migración (corregido 2026-12-06):** `restoreBackup`
  inserta solo las columnas que trae la copia. Antes usaba `select *` y una
  columna nueva `NOT NULL` (p. ej. `parking_car_price`) llegaba en `null` y la
  restauración fallaba; ahora toma su valor por defecto. Si la copia trae una
  columna que la base ya no tiene, se detiene en vez de perderla en silencio.
  Pruebas en `tests/db/backup.test.ts`.
- **No comprobado:** restaurar en una base de Neon real y la retención del historial
  de Neon (Settings → History retention), que es la primera opción ante un borrado
  reciente.
- **Copia semanal automática:** sección 27.6. Está apagada hasta crear el bucket.
- No cubre las fotos: las de R2 se bajan con `pnpm media:download`. Las de Cloudinary
  no tienen copia.

### 24.8 Responsive y accesibilidad

`pnpm audit:ui` (con `pnpm start` abierto) revisa 44 páginas en 5 anchos, de 320 a
1440 px, y la norma WCAG 2.2 AA con axe. Usa el Chrome del equipo y no envía nada.

- **Corregido:** el formulario de Comunidad se salía 235 px en celulares; también
  Escalada, Muro, Boulder y sus fichas. Listas sin nombre para lectores de pantalla,
  orden de títulos, enlaces muy pequeños y zonas repetidas. Enlace "Saltar al
  contenido".
- **Naranja:** corregido el 2026-12-03 (26.7). Verde de WhatsApp: `bg-whatsapp` desde el
  2026-12-04 (26.10).
- **No comprobado:** los paneles con sesión real y un lector de pantalla real.

### 24.9 Pagos y webhooks

No hay pasarela, cobros en línea ni webhooks. Las reservas solo guardan un valor
estimado. Lo único parecido es el cron `/api/cron/reservation-sync`: responde 401 sin
su clave y reintenta correos sin duplicarlos. **Al agregar pagos:** verificar la firma
del webhook, calcular el valor en el servidor, no procesar dos veces el mismo aviso y
probar con claves de prueba.

### 24.10 Funciones en desarrollo encontradas (no estaban documentadas)

- **Festival de Escalada:** evento con `esBorrador: true` en `lib/eventos/config.ts`
  (muestra la franja de borrador). La página `/evento` es pública con interruptor (sección 9).
- **Ingreso con código por teléfono:** las rutas de Better Auth siguen cerradas (24.2). El
  teléfono se comprueba con el flujo propio de WhatsApp (35), que nunca abre una sesión solo.

### 24.11 Cuidado al publicar

Antes de publicar una migración: `pnpm db:backup`, `pnpm db:migrate` y después el código (orden
usado en 32.2).

**Cambiar ajustes desde el panel local no actualiza el sitio publicado.** Los dos usan
la misma base, pero Vercel guarda su propia copia de `site_settings` (`unstable_cache`
con la etiqueta `site-settings`, sin vencimiento) y esa copia sobrevive a una nueva
publicación. Solo se renueva al guardar desde el panel publicado. El 2026-12-02 la base
decía "sin mantenimiento" y el sitio seguía mostrando la pantalla de mantenimiento.
Lo mismo pasa con `site-announcement`.

### 24.12 Variables de errores y copias

Configuradas en Vercel Production (el dueño, 2026-12-07): `BACKUP_PASSPHRASE`, las tres
`R2_BACKUP_*`, `ERROR_ALERT_EMAIL`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET`. Las viejas
(`DEFAULT_PASSWORD_*`) se borraron.

| Variable | `.env.local` | Vercel | Si falta |
|---|---|---|---|
| `BACKUP_PASSPHRASE` | Sí | Sí, la **misma** (copia semanal, 27.6) | No se pueden hacer ni abrir copias |
| `R2_BACKUP_*` (tres) | Para bajar copias | Sí | No hay copia semanal |
| `RESTORE_DATABASE_URL` | Solo mientras se restaura | **No** | No pasa nada |
| `OWNER_DATABASE_URL` (dueño, 24.3) | Sí | **Nunca** | `pnpm db:migrate`, `db:push` y `db:studio` se niegan a trabajar |
| `ERROR_ALERT_EMAIL` | No | Sí (una sola dirección) | No llegan correos; los errores se ven en `/admin/errores` |

No confundir `RESTORE_DATABASE_URL` (base nueva, solo para restaurar) con
`DATABASE_URL` (base real del sitio).

**Cambiar una variable de Vercel** solo vale después de volver a publicar. `ERROR_ALERT_EMAIL`
necesita también `RESEND_API_KEY`; para apagar los avisos, borrarla y publicar. En `.env.local`
no conviene: llegarían los errores de las pruebas. El equipo y el
sitio usan la misma base, así que los errores locales **también aparecen en**
`/admin/errores`.

**`BACKUP_PASSPHRASE`: hacer copias**
- Guardarla también en un gestor de contraseñas. Si se cambia, las copias anteriores
  siguen necesitando la clave vieja.
- Hacer `pnpm db:backup` cada semana y antes de cada `pnpm db:migrate`, aunque
  la copia semanal esté activa (27.6). Llevar el archivo fuera del equipo.

**`RESTORE_DATABASE_URL`: se borró o se dañó la base**

Primero mirar el historial de Neon (Backup & Restore): si el daño es reciente, puede
devolver la base a una hora anterior sin usar una copia. Si no alcanza (PowerShell, en la
carpeta del proyecto):

1. En Neon, crear un **proyecto nuevo**. No sirve una rama (*branch*): trae datos.
2. Copiar su dirección (`postgresql://…`) en `RESTORE_DATABASE_URL` de `.env.local`.
   **No cambiar `DATABASE_URL`.**
3. Crear las tablas en la base nueva, solo en esa ventana:
   `$env:OWNER_DATABASE_URL = "dirección nueva"`, luego `pnpm db:migrate`. Desde el
   2026-12-08 las migraciones usan `OWNER_DATABASE_URL` (24.3), no `DATABASE_URL`.
4. **Borrar esa variable de la ventana:** `Remove-Item Env:OWNER_DATABASE_URL`. Si se olvida,
   la próxima migración de esa ventana iría a la base nueva.
5. Revisar la copia: `pnpm db:restore backups/ARCHIVO.bak`. No cambia nada.
6. Restaurar: `pnpm db:restore backups/ARCHIVO.bak --apply`. Se guarda todo o nada.
7. Revisar los datos con Neon (SQL Editor o Tables).
8. En el SQL Editor del proyecto nuevo, darle contraseña al usuario del sitio (las migraciones
   ya lo crearon): `ALTER ROLE app_user WITH LOGIN PASSWORD '...'`. Poner en `DATABASE_URL` de
   Vercel y de `.env.local` la dirección nueva **con `app_user`**, y en `OWNER_DATABASE_URL` de
   `.env.local` la del dueño. Volver a publicar.
9. Borrar `RESTORE_DATABASE_URL` de `.env.local`.

Se pierde lo guardado después de la copia. No borrar la base vieja hasta confirmar que
todo funciona. El dueño ya ensayó estos pasos en Neon (confirmado el 2026-12-08). Para volver
a ensayar: hasta el paso 7 con un proyecto nuevo, sin cambiar `DATABASE_URL`, abriendo la copia
con la `BACKUP_PASSPHRASE` del gestor de contraseñas, y borrar el proyecto al terminar.

### 24.13 TAREAS PENDIENTES A DESARROLLAR (pedido por el usuario el 2026-12-02)

**No empezar ninguna sin que el usuario lo pida.** Al terminar una, **quitarla** de esta lista y
dejar descrito en la sección que corresponda cómo funciona. Los números se conservan porque
otras secciones los citan.

| # | Tarea | Prioridad | Quién la hace |
|---|---|---|---|
| 10 | Definir si un menor de edad puede registrarse | Media | Usuario decide + desarrollo |
| 11 | Registrar el sitio en **Google Search Console** (y Bing) | **Alta** | Usuario |
| 12 | Que las **búsquedas con IA** encuentren el sitio (ChatGPT, Claude, Gemini, Perplexity, Copilot) | Media | Usuario + desarrollo |
| 13 | Separar el proyecto en **dos ramas: `main` y `preview`** (hoy solo hay `main`) | Media (para más adelante) | Usuario + desarrollo |
| 14 | Actualizar la página de **Camping** | Por definir | Usuario decide + desarrollo |
| 15 | **Rutas interactivas** en la página de Escalada | Por definir | Usuario decide + desarrollo |
| 16 | Rediseñar la página de **Comunidad** | Por definir | Usuario decide + desarrollo |
| 17 | Actualizar la **información de contacto**, empezando por el correo | **Alta** | Usuario + desarrollo |
| 18 | Crear **cuentas de Google con las direcciones del dominio** (`elhigueron.xyz`) | **Alta** | Usuario |
| 19 | Definir los **únicos medios de contacto y atención** | **Alta** | Usuario decide + desarrollo |
| 20 | Revisar por qué el **aviso de cookies y contenido de terceros** vuelve a salir | Media | Desarrollo + usuario |
| 21 | Página para **quien ya hizo una reserva**, con todos los enlaces que necesita | Media | Usuario decide + desarrollo |
| 40 | **Confirmar las líneas del topo interactivo** del muro, ya corregidas el 2026-12-15 (sección 40.3 y 40.8) | Media | Dueño |
| 46 | **Colores y diseño según la temporada**: que el sitio entero cambie con el logo verde o amarillo, no solo el logo (plan completo en la sección 46) | Por definir | Usuario decide + desarrollo (fotos de temporada seca: dueño) |

Terminadas (se quitaron de la tabla):
- **Tarea 1, verificar el teléfono:** hecha el 2026-12-08 por WhatsApp; desde el 2026-12-09 el
  equipo compara a mano, en "Verificaciones" del panel, el mensaje con el código (sección 35).
- **Tarea 3, el sitio entra a la base con `app_user`:** activo y publicado, confirmado por el dueño
  el 2026-12-09 (sección 24.3).

#### Detalle de las tareas 17 a 21 (pedidas por el usuario el 2026-12-09)

**17. Información de contacto.** Hoy el correo de atención es un Gmail personal
(`LEGAL_INFO.email` en `lib/legal-info.ts`). Ese valor sale en el pie, en `/contacto`, en los cuatro
documentos legales (`components/legal-document.tsx`), en la pantalla de mantenimiento, en el
JSON-LD, en `llms.txt` y en los avisos de seguridad por correo; el chatbot lo tiene escrito
a mano en la sección "Información de Contacto" de `public/Memoria_Camping_El_Higueron*.md`. Al
cambiarlo: `lib/legal-info.ts`, las dos memorias del chatbot, la remitente de los correos si cambia
(variables de Resend) y una nueva fecha en los documentos legales, porque ahí es el canal para
ejercer derechos. Depende de la tarea 18.

**18. Cuentas de Google del dominio.** Crear las direcciones del sitio (por ejemplo
`contacto@elhigueron.xyz`) con Google Workspace o con reenvío de correo del dominio, y pasar a esa
cuenta lo que hoy cuelga de una cuenta personal: Google Cloud del ingreso con Google (34.4, proyecto
`web-el-higueron`), Search Console (tarea 11), el perfil de Google Maps (32.1) y el formulario de
Google. Revisar los registros DNS del dominio (MX, SPF, DKIM) para que Resend y el correo nuevo no
choquen.

**19. Únicos medios de contacto y atención.** El dueño decide cuáles son los canales oficiales
(hoy: WhatsApp +57 317 297 3537, el correo de la tarea 17 y el domicilio) y en qué horario se
atiende. Luego dejar la misma lista en el pie, `/contacto`, los documentos legales
(`LegalPages.*.contactTitle`), el chatbot (regla 1 de la memoria: "proveer los números oficiales")
y las respuestas automáticas de los formularios. Decir también qué canales **no** son oficiales
(redes sociales, por ejemplo) para evitar suplantaciones.

**20. Aviso de cookies que vuelve a salir.** El aviso (`ExternalConsentBanner`,
`components/external-media-consent.tsx`) se oculta cuando la clave
`higueron:external-media:v1` de `localStorage` tiene una elección vigente. Desde el 2026-12-15
vuelve a propósito a los 365 días y al cambiar la política de cookies (ver "Cookies y contenido de
terceros"). Si vuelve antes, lo más probable es que el navegador no tenga esa clave. Causas a
revisar, en orden:
1. **Otra dirección:** `localStorage` es por dominio exacto. `elhigueron.xyz`,
   `www.elhigueron.xyz`, las vistas previas `*.vercel.app` y `localhost` guardan cada una su
   elección. Comprobar en Vercel que `www` redirige al dominio sin `www` (también lo pide 34.4).
2. **El navegador borra los datos:** modo incógnito, "borrar datos al cerrar", Brave o Firefox en
   modo estricto, y Safari, que borra lo guardado por scripts de un sitio que no se visita en 7
   días.
3. **Almacenamiento bloqueado:** entonces la elección dura solo hasta recargar (así está hecho a
   propósito, ver `memoryChoice`).
Cómo comprobarlo: elegir en el aviso, abrir DevTools → Application → Local Storage y ver la clave;
recargar y cambiar de página. Posible mejora si la causa es 2: guardar la elección también en una
cookie propia de 365 días y leer las dos. Si se agrega la cookie, describirla en
`LegalPages.cookies` (ES/EN) con nueva fecha.

**21. Página "Ya reservé".** Las personas que ya reservaron suelen preguntar cómo llegar, los
precios y qué pasa si no pueden ir. Propuesta: una página pública (por ejemplo `/ya-reserve`) con
tarjetas de enlaces:
- Estado de mi reserva y cancelarla: `/cuenta/reservas` (solo con correo confirmado; si no,
  WhatsApp).
- Cancelaciones y reembolsos: `/politica-de-reembolsos`.
- Cómo llegar: `/visita` (mapa, bus desde Bogotá y Choachí, carro), `/contacto` y Google Maps.
- Precios y pago al llegar: `/tarifas` (efectivo o Bre-B; el camping incluye la escalada).
- Qué llevar, clima, lluvia, mascotas, parqueadero y horario: `/visita#preguntas`, `/camping`.
- Renta de equipos: `/equipos`. Guías: `/escalada#guias-profesionales`.
- Reglas del bosque y términos: `/terminos-y-condiciones`.
- WhatsApp con un mensaje ya escrito ("Ya tengo una reserva…").
Enlazarla desde el mensaje de éxito del formulario de reserva, los correos de pre-reserva y de
confirmación, `/cuenta/reservas` y el chatbot. Registrarla en `lib/seo/public-pages.ts` (sección 28)
y, si el panel la puede ocultar, con su interruptor. No repetir precios ni textos: leer los mismos
datos del panel y de `messages/*.json`.

**Otros pendientes** (el detalle está en la sección indicada):

| Pendiente | Prioridad | Sección |
|---|---|---|
| Botón "Cambiar de teléfono" del segundo paso (hoy el administrador necesita un comando en el equipo) | Media | 33.9 |
| Pasos legales operativos: precio final antes de cobrar, Tarjeta de Registro de Alojamiento, revisión con abogado | Media | 19 |
| Probar el JSON-LD publicado y sus coordenadas | Media | 32.2 |
| Fotos que faltan o no corresponden | Media | 26.5 |
| Lo que da el dueño para las páginas públicas: fotos de la historia y datos de los talleres (no inventar) | Futuro | 29, 24.14 |
| Mapa ilustrado, theCrag, captcha, Google Calendar, rentas con cliente | Futuro | 30, 17, 23.1, 20, 22.11 |
| Textos que piden traer colchoneta propia, aunque en el lugar se rentan (siguen en `messages/*.json`; el combo con colchoneta está inactivo) | Futuro | 6.b.3 |
| Cantidad de personas por objeto: hoy solo la carpa la tiene, fija en `RENTAL_TENT` (`lib/equipos/types.ts`) | Futuro | 43.1 |
| Tarjeta del combo: `maxUnits` muestra el inventario total, no lo que queda por noche (la base sí lo valida al enviar) | Futuro | 43.1 |

**10. Menores de edad.**
- *Hoy:* el registro no pide la edad y la política no dice si un menor puede crear una
  cuenta. Solo pide no enviar datos de menores en campos libres ni en el chatbot.
- *Decisión del usuario:* edad mínima y si se exige la autorización del padre, la madre o
  el representante legal. Conviene revisarlo con un abogado (Ley 1581 de 2012, art. 7).
- *Qué hacer:* escribirlo en la política y en los términos y, si se decide una edad
  mínima, agregar una casilla en `/registro` que también se valide en el servidor
  (`registerWithEmailOrPhone`).

**11. Google Search Console y Bing** (pedido el 2026-12-04).
- *Para qué:* que Google y Bing conozcan todas las páginas pronto y avisen si alguna falla.
  Es gratis. El sitemap ya existe (sección 28).
- *Pasos (los hace el dueño):*
  1. Entrar a [Google Search Console](https://search.google.com/search-console) con la cuenta
     de Google del sitio y agregar la propiedad de **dominio** `elhigueron.xyz`.
  2. Verificarla con el registro TXT que da Google, en el DNS del dominio (donde se compró o
     en Vercel, según quién maneje el DNS).
  3. En "Sitemaps", enviar `https://elhigueron.xyz/sitemap.xml`.
  4. En [Bing Webmaster Tools](https://www.bing.com/webmasters), usar "Importar desde Google
     Search Console": copia el sitio y el sitemap sin verificar otra vez. Bing sirve también
     para la tarea 12: Copilot y otros buscadores con IA usan su índice.
- *Cuidado:* no enviarlo con el sitio en mantenimiento (solo saldrían los documentos legales) ni
  con borradores prendidos que no deban verse (el sitemap los incluye cuando están prendidos).
- *Después:* revisar cada mes "Páginas" (cuáles no se indexan y por qué) y "Rendimiento" (qué
  buscan las personas que llegan).

**12. Búsquedas con inteligencia artificial** (pedido el 2026-12-04).
- *Cómo funciona:* no existe un registro único para las IA. Cada una lee la web con su propio
  robot o usa el índice de un buscador (Bing, Google). Lo que se puede hacer es dejarlas entrar,
  estar en esos índices y darles datos claros.
- *Hoy:* `/robots.txt` deja entrar a todos los robots a lo público (`userAgent: "*"`, sección 28),
  así que los de IA ya pueden leer el sitio. El inicio lleva datos estructurados (JSON-LD) y
  existe `/llms.txt` (32.5). El perfil de Google se llama "Camping El Higuerón", como el JSON-LD.
- *Pasos:*

| # | Qué | Quién | Nota |
| --- | --- | --- | --- |
| 1 | Hacer la tarea 11 (Google y Bing) | Usuario | Es la base: Gemini y las respuestas de Google usan su índice; Copilot y otros, el de Bing |
| 2 | Mantener al día el **perfil de Google** (horario, fotos, teléfono, enlace al sitio) | Usuario | Es lo que más usan las IA y Google para preguntas como "camping cerca de Choachí" |
| 3 | Mantener abiertos en `robots.txt` los robots de búsqueda de IA | Desarrollo | Hoy ya lo están. Si algún día se bloquea alguno, hacerlo con una regla por nombre (por ejemplo `GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `Claude-SearchBot`, `PerplexityBot`, `Google-Extended`), revisando antes los nombres vigentes en la página de cada empresa |
| 4 | Probar el JSON-LD publicado (32.2) | Usuario | Con la prueba de resultados enriquecidos de Google |
| 5 | Aparecer en otros sitios: directorios de turismo, guías de escalada, reseñas en Google | Usuario | Las IA confían más en un lugar que se menciona en varias partes |

- *Cómo comprobarlo:* unas semanas después de la tarea 11, preguntar en ChatGPT, Claude, Gemini
  y Perplexity por "escalada y camping en Choachí" o "El Higuerón Choachí" y ver si lo nombran y
  con qué datos.

**13. Ramas en GitHub y en Neon** (pedido el 2026-12-08).
- *Hoy:* GitHub tiene solo `main`, y Vercel publica cada cambio que llega ahí. Neon tiene una
  sola rama: la usan el sitio publicado y también `pnpm dev`, así que **programar en el
  computador escribe en los datos reales** (reservas de prueba, cuentas de prueba, migraciones
  sin ensayar).
- *Qué es una rama de Neon:* una copia de la base (tablas, datos y usuarios) hecha en segundos
  desde otra rama, con su propia dirección de conexión. Lo que pase en ella no toca la
  principal. No se "fusiona" como en Git: los cambios de estructura viajan como migraciones,
  primero en la rama de prueba y luego en la principal. "Reset from parent" la vuelve a copiar
  desde la principal (borra lo hecho en ella).
- *Decisión del dueño (2026-12-08):* **solo dos ramas, `main` y `preview`. No más** (nada de
  ramas por cada cambio).

| Rama | GitHub | Neon | Vercel | Para qué |
|---|---|---|---|---|
| `main` | `main` | rama principal | Production | El sitio real |
| `preview` | `preview` | `preview` (copia de la principal) | Preview | Probar un cambio publicado antes de pasarlo a `main`; también la usa `pnpm dev` |

- *Pasos:*
  1. En Neon: **Branches → New branch**, padre la rama principal, nombre `preview`.
  2. En Vercel: `DATABASE_URL` del entorno **Preview** con la dirección de la rama `preview` de
     Neon. Hoy Preview probablemente usa la base real: revisarlo antes.
  3. **Antes** de apuntar `.env.local` a `preview` (desarrollo): los scripts que deben actuar
     sobre el sitio real leen hoy `DATABASE_URL` de `.env.local` (`pnpm db:backup`,
     `pnpm auth:quitar-segundo-paso`, la comprobación de `scripts/db-restore.ts`). Deben leer una
     variable explícita de producción, o actuarían sobre la rama sin avisar.
  4. `.env.local` apunta a `preview`. Las migraciones se corren ahí primero y, cuando el cambio
     pasa a `main`, en la principal.
  5. En GitHub: crear la rama `preview` desde `main`. Se trabaja en `preview`, se revisa en su
     dirección de Vercel y, si está bien, se pasa a `main` (merge o pull request). Los comandos de
     Git los hace el dueño (ver `AGENTS.md`).
  6. En la rama `preview` de Neon, poner la contraseña de `app_user` (la migración ya lo crea).
- *Cuidado:*
  - La rama `preview` de Neon tiene **datos personales reales** (es una copia): se protege igual
    que la principal. Refrescarla con "Reset from parent" cuando se necesiten datos al día (borra
    lo hecho en ella).
  - En Preview el ingreso puede fallar: tiene otra dirección, así que hay que revisar
    `BETTER_AUTH_URL`, los orígenes permitidos (`trustedOrigins` en `lib/auth/create-auth.ts`)
    y las direcciones autorizadas en Google (sección 34.4).
  - Los cron de Vercel solo corren en Production: no hay copias automáticas de `preview`, y no
    hacen falta.

**14, 15 y 16. Camping, rutas interactivas y Comunidad** (pedidas el 2026-12-09, sin empezar).
Antes de programarlas, el usuario debe decir qué quiere en cada una; no hay diseño elegido.

- **14. Camping** (`app/[locale]/camping/page.tsx`). *Hoy:* portada con dos fotos-botón (26.9),
  qué incluye, qué traer, ambiente, fogatas (`#fogatas`), galería y publicaciones. No muestra
  precios: el de la noche y el de la carpa están en `getSiteSettings()` (6.1, 32.3). *Por decidir:*
  si se cambia el diseño, el contenido (precio, carpa, que incluye la escalada, pasos para
  reservar) o ambos.
- **15. Rutas interactivas en Escalada** (`app/[locale]/escalada/page.tsx`). *Hoy:* la página
  solo enlaza a `/muro` y `/boulder`. El mapa del muro es una imagen fija con lupa y descarga
  (`app/[locale]/muro/RouteGuideSection.tsx`, `Rutas bendito sea.png` en R2, 1500 × 1125: la
  tabla a la izquierda y la foto con las líneas a la derecha). Datos disponibles: `MURO_ROUTES`
  (`lib/muro/routes.ts`: nivel, subniveles, altura, anclajes, estilo, aperturistas), textos en
  `MuroRoute.*` (es y en), `BOULDERS` (`lib/boulder/boulders.ts`) y la guía de origen
  `public/Rutas Bendito sea.txt`. *Por decidir:* mapa tocable sobre la foto (cada ruta resaltada
  con su ficha), lista con filtros (muro y boulder) o ambos. *Cuidados:* las fotos de las 15
  rutas siguen rotas (`/placeholder.svg`, 26.5); los colores del mapa son fácil, medio, difícil
  y proyecto, igual que `lib/grades.ts`; respetar las secciones ocultas `muro` y
  `boulder`; textos en los dos idiomas y `pnpm check:i18n`.
- **16. Comunidad** (`app/[locale]/comunidad/page.tsx`). *Hoy:* franja verde con título, un
  párrafo y dos columnas: planes (`components/comunidad/community-feed-section.tsx`) y formulario
  (`community-post-form.tsx`, con `?activity=`). *Por decidir:* la dirección del rediseño (por
  ejemplo, portada con foto y tablero de planes a lo ancho con el formulario aparte, o el mismo
  orden con el estilo de las páginas rediseñadas, 26.2 y 26.9). *Cuidados:* no cambiar la lógica
  del formulario ni la autorización de datos (sección 19), el límite de envíos (23) ni el arreglo
  de ancho en celulares (24.8).
- *Al terminar cada una:* quitarla de la tabla y describirla en la sección 26.

### 24.14 IDEAS DE CONTENIDO (aprobadas por el usuario el 2026-12-02)

Al terminar una, marcarla aquí con la fecha y actualizar la sección que corresponda. No
empezar las que faltan sin que el usuario lo pida.

| # | Idea | Estado |
|---|---|---|
| 1 | Preguntas frecuentes | **Hecha** el 2026-12-04: `/visita#preguntas` e inicio (26.10, 26.12) |
| 2 | Pasos para reservar | **Hecha** el 2026-12-04: `/reservas` (26.10, 26.13) |
| 3 | Comparación de tarifas | **Hecha** el 2026-12-04: `/tarifas` (26.10, 26.14) |
| 4 | Cifras del lugar | **Descartada** el 2026-12-04: el muro ya las muestra (26.9) |
| 5 | Página de talleres | **Pública** desde el 2026-12-08, con interruptor (sección 9). Tiene 3 tarjetas por definir: falta qué talleres hay, precio, duración, cupo y una foto |
| 6 | Línea de tiempo de la historia | **Pública** desde el 2026-12-08, con interruptor (sección 9). Lo que falta de contenido, en la sección 29 |
| 7 | Explicar el logo y la temporada | **Hecha**: `/nuestro-logo` (26.10, 26.11). Estrellas en las preguntas frecuentes (2026-12-08) |

**5. Página de talleres.** El dueño la muestra u oculta con el interruptor "Talleres". El inicio
los anuncia como "próximamente" y `/visita` no tiene fila de talleres (26.13). Todavía muestra la
franja de borrador (`Talleres.draft`). No inventar datos.

**6. Línea de tiempo de la historia.** El dueño la muestra u oculta con el interruptor
"Historia"; lo que falta, en la sección 29. No inventar fechas ni hechos: publicar solo lo
verificado.

**7. Explicar el logo y la temporada.** Publicado: aviso de temporada en inicio y `/visita`
(`SeasonNotice`), página `/nuestro-logo` con el explorador del logo y el árbol (26.10, 26.11,
26.14), enlace en el pie. Datos que se conservan:

**7.2 Qué significa cada logo (dato del usuario)**

| | Logo verde | Logo amarillo |
|---|---|---|
| Temporada | Invierno | Verano |
| Valor guardado | `invierno` | `verano` |
| En inglés | Rainy season | Dry season |
| Qué representa | Naturaleza verde y abundante humedad | Los mejores momentos para acampar y ver estrellas |
| Buen momento para | Senderismo; ver cascadas y lagunas con bastante caudal | Acampar, ver estrellas y escalar |
| Mal momento para | Acampar y escalar: el clima lo dificulta | Caminatas que pasan por cuerpos de agua |
| Aclaración | | Algunas caminatas sí se recomiendan y otras no |

En Colombia "invierno" es la época de lluvias y "verano" la seca. En inglés no usar
*winter* ni *summer*: un turista extranjero entendería otra cosa.

Tabla de actividades de `/nuestro-logo` (solo se muestran las filas confirmadas):

| Actividad | Invierno (verde) | Verano (amarillo) |
|---|---|---|
| Senderismo, cascadas y lagunas | Ideal | No recomendable si pasa por cuerpos de agua |
| Acampar | Poco recomendable | Ideal |
| Escalar | Poco recomendable | Ideal |

**7.6 Preguntas al dueño (cerradas el 2026-12-08)**

- Respondidas y publicadas en `/nuestro-logo`: qué significa cada dibujo (hoja, pata, escalador,
  montaña y carpa; 26.11), por qué la hoja parece una huella (mano de oso; 26.14) y de qué planta
  es (*Oreopanax bogotensis*; 26.11, 26.14).
- **Estrellas:** el dueño decidió responderla como pregunta frecuente, no en la tabla del logo:
  `Faq.items.stars` ("¿Se pueden ver las estrellas todas las noches?"). No se garantiza: depende
  del clima; hay más oportunidades en verano; es un regalo de algunas noches, no una promesa.
  Está también en la memoria del chatbot (`public/Memoria_Camping_El_Higueron*.md`, sección 6).
- **Descartadas por el dueño:** qué caminatas se recomiendan en verano y en qué meses cae cada
  temporada. No volver a preguntarlas ni agregar esas filas.

Para cambiarla: la temporada se lee con `getSiteSettings().season` (la decide el
administrador, nunca la fecha); el logo con `SiteLogo`; textos en `Season.*` (es y en).
Sin decidir (31): que el chatbot conozca la temporada actual.

**7.8 Cuidados**
- La temporada orienta, no garantiza el clima ni la seguridad. No prometer nada.
- "Poco recomendable" no significa cerrado: no bloquear reservas por la temporada.
- No depender solo del color: escribir siempre "Invierno" o "Verano".
- Que los textos no contradigan `/visita`, que hoy dice que el clima cambia rápido.

**Reglas para todas:**
- Antes de empezar una idea, recordar al usuario las preguntas o datos que le faltan.
- Escribir los textos en `messages/es.json` y `messages/en.json`, y ejecutar
  `pnpm check:i18n`.
- No publicar datos sin que el usuario los confirme.
- No requieren pagar por plantillas. Jiro (`jiro.build`) se revisó el 2026-12-02 solo
  como inspiración visual: no se compró ni se instaló nada.

---

## 25. Verificación del correo con códigos (2026-12-03)

### 25.1 Cómo funciona

```
Registro con correo
   register-form.tsx → registerWithEmailOrPhone   envía el código; NO crea la cuenta
                     → confirmRegistration        código correcto → crea la cuenta
Cuenta que nunca se verificó
   login-form.tsx → signIn.email → EMAIL_NOT_VERIFIED
                  → sendSignInCode                exige la contraseña correcta
                  → confirmSignInCode             contraseña + código
Cambio de correo en Mi perfil
   profile-panel.tsx → updateMyProfileAction      responde code_required y envía el código
                     → updateMyProfileAction      con el código → guarda
```

- Los formularios muestran `components/auth/email-code-step.tsx`.
- **Código:** 6 números, 10 minutos, 5 intentos, un solo uso y uno nuevo por minuto. Al
  enviar otro, el anterior deja de servir. En la base solo hay un HMAC.
- Sirve solo para el correo, el uso (`purpose`) y la cuenta con que se pidió.
- `requireEmailVerification` (`create-auth.ts`) solo afecta el ingreso con correo. El
  ingreso con teléfono no cambia. Better Auth no envía ningún correo.
- Con ese ajuste, `auth.api.signUpEmail` **finge éxito** si el correo ya existe. Para
  crear cuentas usar `createVisitorAccount` o `createUser`, que sí dan error.
- El código nunca va en el asunto del correo: los asuntos quedan en el registro.

### 25.2 Qué ve cada cuenta

- `claimVerifiedEmail` entrega el contacto del correo a quien lo demostró, aunque otra
  cuenta lo tuviera. Si no existe, lo crea, para que sus próximas reservas aparezcan.
- `/cuenta` muestra contactos de correo solo si están verificados. Los de teléfono, desde el
  2026-12-08, también solo si el equipo los verificó por WhatsApp (sección 35).
- Si alguien abrió antes una cuenta con un correo ajeno y sin verificar, el dueño real se
  queda con ella al registrarse: cambia la contraseña, se cierran las sesiones y se
  quitan los contactos de otros correos o teléfonos. Si esa cuenta tiene teléfono, su
  dueño la conserva con el teléfono y solo pierde el correo.
- Una cuenta verificada, de staff o de administrador nunca se entrega así.
- Las cuentas creadas desde `/admin/usuarios` quedan verificadas, como antes.

### 25.3 Qué pasa si algo falla

- **Resend no responde:** el código se borra y se muestra un aviso. Quien ya está
  verificado entra normal.
- **En desarrollo y sin `RESEND_API_KEY`:** el código sale en la consola. En producción,
  nunca.
- El cron `/api/cron/reservation-sync` borra los códigos vencidos hace más de un día.
- Los códigos gastan la misma cuota de Resend que los correos de reservas.

### 25.4 Para publicar (en este orden)

1. `pnpm db:backup`.
2. `pnpm db:migrate` (migración `0028_fixed_morbius`). Agrega columnas, marca como
   verificados a administradores y staff, y cierra las sesiones de visitantes con correo
   sin verificar. **Sin ella el registro con correo falla, también en local.**
3. Publicar el código. Confirmar `RESEND_API_KEY` en Vercel Production.
4. Registrar una cuenta de prueba con un correo real.

**Estado de Neon el 2026-12-03 (solo lectura):** 28 migraciones aplicadas, tabla de
códigos vacía, 1 administrador verificado, 1 visitante sin verificar (2 sesiones).

### 25.5 Comprobado

- 138 pruebas (19 nuevas o cambiadas en `tests/auth/`), lint, `tsc`, textos y build.
- En el navegador, con base en memoria: registro con correo, código incorrecto, reserva
  anterior visible, cambio de correo, ingreso de una cuenta sin verificar (en inglés),
  registro con teléfono y pantalla de 320 px.
- **No comprobado:** la llegada de un correo real, la migración en Neon y Vercel.

### 25.6 Propuestas del 2026-12-03

**Hechas el mismo día (sección 27):** recuperar y cambiar la contraseña, avisos de seguridad,
cancelar y liberar reservas, cerrar la cuenta, sesiones abiertas y copias automáticas.

**Sin aprobar (no empezar sin que el usuario lo pida):**
- ~~Segundo paso para administradores y staff~~ Aprobado y hecho el 2026-12-07: obligatorio para
  administradores, opcional para staff (sección 33).
- ~~Verificar el teléfono~~ Hecho el 2026-12-08 por WhatsApp (sección 35).

---

## 26. Fotos y rediseño de las páginas públicas (2026-12-03)

### 26.1 Fotos: cada una lleva su descripción

**Qué pasaba.** La foto se elegía en la página y su descripción (`alt`) se escribía aparte.
Por eso había 28 descripciones en español también en `/en`, y otras que no eran verdad
(un baño descrito como "Carpas", ramas como "Paisaje de montaña"). Ni `tsc`, ni ESLint, ni
la compilación, ni `check:i18n` detectan eso.

**Cómo funciona ahora.**

| Pieza | Para qué |
|---|---|
| `lib/media/photos.ts` | Lista de fotos con un nombre (`tentMist`) y su archivo en R2 |
| `Photos` en `messages/{es,en}.json` | Una descripción por foto e idioma, con el mismo nombre |
| `components/media/site-photo.tsx` | Muestra la foto con su descripción (Server Component) |
| `lib/media/photos.test.ts` | Falla si falta una descripción, si se repite o si alguien escribe `alt="..."` a mano |

Reglas:

1. Foto nueva en una página: agregarla al catálogo y describirla en los dos idiomas.
2. La descripción dice **lo que se ve**, no el nombre de la sección.
3. No usar fotos con textos o bandas de redes: en `Muro bendito sea`, `Img01` a `Img10`;
   en `Boulders`, `Img20` e `Img21`. `Fogata1` y `Fogata5` son el mismo archivo.
4. El chatbot (`lib/chat/interactive-content.ts`) usa el mismo catálogo con `photoUrl()`.

Fuera del catálogo a propósito: equipos, guías, novedades y rutas (vienen de la base o de
su propio archivo) y la galería (lista automática, sección 15.6; su descripción es
"categoría, foto N de M").

**Faltan fotos reales:** noche o estrellas, fogata encendida y talleres. Por eso "Talleres"
es la única tarjeta sin foto.

### 26.2 Diseño

| Página | Cambio |
|---|---|
| Inicio | Portada con la meseta y título abajo a la izquierda; mosaico de experiencias (deslizable en celular) que reemplaza "Lo que encontrarás"; dos fotos grandes que crecen con el cursor; dos fotos superpuestas en "Sobre el lugar" |
| Galería | Mosaico que respeta la forma de cada foto, de a 48 con "Ver más"; vista ampliada en `gallery-lightbox.tsx` (Radix): flechas, Escape y regreso a la foto |
| Reseñas | Una destacada y las demás en carrusel manual; conserva filtros y orden |
| Muro | Filas con número, nombre, nivel y altura, y filtro (`muro/wall-explorer.tsx`, `lib/grades.ts`) |
| Visita | Íconos de clima y normas numeradas con líneas finas |
| Inicio, escalada, muro, boulder, camping, visita y equipos | Cierre con foto ancha: `components/page-closing.tsx` |

- **Secciones ocultas:** el mosaico se reacomoda solo (`tileSpan` en `app/[locale]/page.tsx`).
- **Galería:** R2 no dice el tamaño de las fotos. Se conoce al cargar (`onRatio` de
  `ProgressiveImage`) y se guarda para que la página no salte.
- **Movimiento al bajar:** clase `reveal` en `globals.css`, sin JavaScript. Si el navegador no
  lo admite, o la persona pidió menos movimiento, el bloque se ve normal. No ponerla dentro de un
  contenedor con `overflow-hidden`; ahí se usa `overflow-clip`.
- **Menos movimiento:** las animaciones de entrada también se apagan con `prefers-reduced-motion`.

### 26.3 Pendiente

- Foto del problema PP01 (`lib/boulder/boulders.ts`): es `Img21` y tiene texto de redes.
- El evento (`lib/eventos/`, oculto) todavía usa fotos con texto de redes.

### 26.4 Comprobado

`lint`, `check:i18n`, 144 pruebas y compilación. `audit:ui` en 44 páginas y 5 tamaños: sin
desbordes; quedan solo avisos de contraste. Se probó en una copia con el mantenimiento apagado y
fotos locales; no se cambió nada en la base.

### 26.5 Fotos que faltan (lista entregada al usuario el 2026-12-03)

Todas en JPG, sin textos, logos ni filtros, de 2000 px o más en el lado largo.
Cuando el usuario entregue una: subirla a R2, agregarla al catálogo (26.1) y tacharla aquí.

**A. Espacios vacíos hoy**

| N.º | Dónde | Qué se debe ver | Forma |
|---|---|---|---|
| 1–15 | `/muro/MBS01` a `/muro/MBS15` | Cada ruta completa, del piso al final, al centro | Vertical 3:4 |
| 16 | Inicio, tarjeta "Talleres" | Personas en un taller, en la mitad de arriba | Vertical 4:5 |

**Resuelto en la práctica (revisado 2026-12-15):** las 15 rutas siguen con `image: "/placeholder.svg…"` en
`lib/muro/routes.ts` (el archivo no existe), pero ninguna página lo muestra: la ficha usa el topo (40.4) y no
hay ningún `route.image` en el código. Es un campo sin uso; si se agrega una foto real por ruta, cambiarlo antes.

**B. Hay foto, pero no muestra lo que dice el texto**

| N.º | Dónde | Qué se debe ver | Forma |
|---|---|---|---|
| 17 | Camping, portada | Carpa iluminada de noche con estrellas | Horizontal 16:9 |
| 18 | Camping, "Noches junto al fuego" | Fogata encendida con personas alrededor | Horizontal 4:3 |
| 19–21 | Camping, tres fotos de fogata | Fuego de cerca; manos calentándose; comida o bebida junto al fuego | Horizontal 4:3 |
| 22 | Inicio, tarjeta "Senderismo" | Personas caminando por un sendero, en la mitad de arriba | Vertical 4:5 |
| 23 | Equipos, portada | Cascos, cuerda, arnés y pies de gato juntos | Horizontal 16:9 |
| 24 | Boulder, introducción | Una persona escalando un bloque, con crashpad abajo | Horizontal 4:3 |
| 25 | `/boulder/BLDR01`, problema PP01 | El bloque, sin textos de redes | Horizontal 4:3 |
| 26 | El Lugar, "Más de 70 años de historia" | Foto antigua del lugar o de su gente | Horizontal 4:3 |

**C. La foto sirve, pero es pequeña y se puede ver borrosa**

| N.º | Dónde | Qué se debe ver | Forma |
|---|---|---|---|
| 27 | Inicio "Escalada", `/escalada` y Visita "Horarios" | Escalador en el muro, al centro | Horizontal 4:3 |
| 28 | Muro, introducción | Escalador en la roca con huecos | Horizontal 4:3 |
| 29 | Muro, seguridad | Escalador y quien lo asegura, ambos con casco | Horizontal 4:3 |
| 30 | Escalada, seguridad | Grupo con casco al pie del muro | Horizontal 4:3 |
| 31 | Visita, fotos pequeñas | Escalador en lo alto de la pared | Horizontal 4:3 |

### 26.6 Silueta de montañas

Pieza: `components/mountain-silhouette.tsx`. Movimiento y alto: `.silhouette*` y
`--silhouette-height` en `app/globals.css`.

| Opción | Dónde | Color |
| --- | --- | --- |
| A, `variant="hero"`: borde de abajo de la foto de portada | Inicio, visita, camping, el-lugar, historia y la franja del nombre en el pie (26.9) | El de la sección siguiente (`text-beige` en inicio; `text-forest` en el pie; crema por defecto) |
| B, `variant="footer"`: último bloque, antes del pie | Galería, comunidad, reservas y los 4 documentos legales | Tres verdes; el de adelante es el del pie |

Reglas:

1. A solo en fotos de paisaje cuya sección siguiente sea un fondo liso claro. No va en muro,
   escalada ni equipos (la portada es la pared, y taparía a los escaladores) ni en boulder
   (después sigue otra foto), ni en las páginas de cada ruta (`/muro/MBS..`) o bloque. Estas
   portadas sí llevan el resto del estilo: verde suave, `text-shadow-lg`, título sin negrita.
6. Cada silueta A crea su propio degradado con `useId()`: una página puede tener dos (portada y
   pie) y con un id repetido la segunda tomaba el color de la primera.
2. B solo donde la página termina en fondo claro liso. No va donde termina en foto
   (`PageClosing`, contacto) ni en sección verde (el-lugar).
3. La portada con A usa `overflow-clip` (con `overflow-hidden` no hay movimiento) y deja
   `pb-(--silhouette-height)` o más, para que no tape texto ni botones. Fuera del inicio el alto
   es menor: `[--silhouette-height:clamp(56px,9vw,130px)]`.
4. Al cambiar la foto de una portada con A, revisar `object-[...]`: hoy está ajustado para que se
   vean la carpa (camping) y el perro (el-lugar).
5. Visita, camping y el-lugar llevan un verde **muy suave** sobre la foto: `bg-forest/35` más
   `from-black/5 via-black/30 to-transparent` para leer el texto, que usa `text-shadow-lg`. El
   usuario lo pidió así: debe notarse el verde y también la foto (al 50–70 % tapaba el paisaje;
   al 15 % no se notaba). El inicio tiene su propia sombra y se deja como está.

### 26.7 Los tres naranjas

Definidos en `app/globals.css`. Elegir según el fondo, no según el gusto:

| Clase | Color | Cuándo |
| --- | --- | --- |
| `bg-orange` | `#c35200` | Botones y etiquetas con texto blanco. También estrellas y bordes |
| `text-orange-dark`, `hover:bg-orange-dark` | `#a24100` | Textos e íconos sobre fondo claro; botón al pasar el mouse |
| `text-orange-light` | `#ffb066` | Textos e íconos sobre verde, negro o foto oscura |

- No usar `text-orange` en textos ni `hover:bg-orange/90`: pierden contraste. `text-orange` solo
  queda en las estrellas (`fill-orange text-orange`).
- Correos (`lib/email/templates.ts`, `COLORS`): todos los colores que llevan texto blanco cumplen 4,5.
- Ni `tsc` ni la compilación detectan esto; se comprueba con `pnpm audit:ui`.

### 26.8 Portada del inicio en escenas (2026-12-04)

Pieza: `components/home/home-scenes.tsx` (`HomeScenes`, tipo `HomeScene`). Estilos:
`.home-scenes*` y `@keyframes homeSceneIn` / `homeSceneText` en `app/globals.css`. Datos y
textos: `app/[locale]/page.tsx` arma la lista de escenas; textos en `Home.scenes.*` de
`messages/es.json` y `messages/en.json`.

- Escena 1: el paisaje (`mountainMist`) con el título, los botones y el RNT de siempre.
- Escena 2: escalada (`climberHigh`), solo si la sección escalada no está oculta.
- Escena 3: camping (`tentMist`, texto arriba), solo si camping no está oculto.

Cómo funciona (solo CSS, sin JavaScript):

1. La `<section>` mide el alto de la pantalla menos el navbar (4rem) más `90svh` por cada escena
   extra (`--scene-count`). Dentro, el "escenario" es `sticky` bajo el navbar: la página baja,
   el escenario queda quieto y las escenas apiladas (misma celda de grid) aparecen encima con
   `animation-timeline: --home-scenes`.
2. Cada escena extra recibe `--scene-from` / `--scene-to`: aparece entre el 15 % y el 65 % de su
   tramo del scroll; el resto del tramo queda quieta. La animación cambia también `visibility`,
   así una escena oculta no recibe clics ni foco.
3. Sin soporte de `animation-timeline` o con `prefers-reduced-motion: reduce` las escenas extra
   llevan `display: none` y la portada es la clásica (`min-h-[88svh]`, solo el paisaje).
4. La silueta (26.6, variante A) va dentro del escenario: es el borde de abajo de todas las
   escenas. El aviso "Desliza" (`.home-scenes-hint`) solo sale en computador y con soporte.
5. Las reglas `.home-scene*` van fuera de `@layer` a propósito: ganan a las utilidades de
   Tailwind (`min-h-[88svh]`, `hidden`) solo donde el scroll mueve las escenas. La regla que
   oculta las escenas extra va con `:where(.home-scene-next)` (sin especificidad): está escrita
   después del bloque `@supports` y, con especificidad normal, le ganaba al `display: flex` y
   las escenas nunca aparecían. Ni `tsc`, ni lint, ni la compilación detectan este orden.
6. Cada escena lleva `isolate`: sin eso el `z-10` del texto de la primera quedaba por encima de
   las fotos de las siguientes y se veían dos textos encimados.

Comprobar al tocarla: que el último botón de cada escena quede por encima de la silueta en
pantallas bajas (laptop de 700 px de alto) y que ocultar escalada o camping en el panel quite su
escena sin dejar scroll vacío.

### 26.9 Ideas de diseño aplicadas (2026-12-04)

Elegidas por el usuario de la demo de ideas. Descartadas: la de colores tierra (2) y la reserva
en la portada del inicio (9).

| Dónde | Qué | Archivos |
| --- | --- | --- |
| Pie de página, todas las páginas públicas | Franja con foto (`mountainAfternoon`) y "El Higuerón" gigante en `font-brand`, detrás de la silueta A en verde. Va entre los enlaces y la línea legal: no se quitó nada del pie. Es decorativa (`aria-hidden`): el nombre ya está junto al logo | `components/footer.tsx` |
| Contacto | Título grande, mucho espacio y opciones en lista (`LinkList`): WhatsApp, correo, ubicación. Abajo "Otros lugares del sitio": guías de escalada (`/escalada#guias-profesionales`), reservas y visita, cada una en su página (se ocultan con su sección). Datos legales en filas | `app/[locale]/contacto/page.tsx`, `components/link-list.tsx` |
| Reservas | Título grande y datos clave a la izquierda (precio del camping y de la carpa salen de la base, llegada desde mañana); formulario a la derecha en 3 pasos (Fechas, Personas y carpa, Tus datos) con campos de línea (`FIELD`). Enlaces a lo que no necesita reserva (escalada, equipos) y a contacto/visita. La lógica del formulario no cambió, solo el orden visual | `app/[locale]/reservas/page.tsx`, `components/reservation-form.tsx` |
| Camping | Título arriba a la izquierda y dos fotos-botón abajo a la derecha: "Fogatas" baja a `#fogatas` (sección "Noches junto al fuego") y "Escalada" va a `/escalada` (no sale si escalada está oculta) | `app/[locale]/camping/page.tsx` |
| Muro | Datos sobre la foto: rutas y niveles, **calculados** de `MURO_ROUTES` con `getMuroSummary()` (se muestra "+15" rutas, de 5.9 a 5.13a; regla de "más de 15" en 17.4 E). La altura no se muestra: el usuario lo pidió | `app/[locale]/muro/page.tsx`, `lib/muro/routes.ts` (+ test) |
| Galería | Portada verde con 7 fotos quietas alrededor del título (4 en celular, pegadas a los bordes para no tapar el título) | `components/galeria/gallery-hero.tsx` |
| El Lugar | Foto a pantalla completa, título arriba. El perro está abajo a la derecha de la foto: `object-[78%_70%]` lo deja encima de la silueta | `app/[locale]/el-lugar/page.tsx` |

Reglas:

1. Contacto y reservas son páginas separadas: contacto no lleva formulario de reserva ni
   reservas los canales de contacto; cada una enlaza a la otra.
2. El enlace de WhatsApp sale de `whatsappUrl()` en `lib/legal-info.ts` (estaba escrito a mano
   en cinco archivos). El correo de contacto sale de `LEGAL_INFO.email`.
3. `.animate-fade-in` y `.animate-fade-in-up` usan `both`: con `animation-delay-*` el elemento
   esperaba visible y luego desaparecía para entrar (parpadeo).
4. Los botones de Instagram y Facebook se quitaron el 2026-12-04 (26.10, regla 6).

### 26.10 Ideas de contenido aplicadas (2026-12-04)

Elegidas por el usuario de la demo de contenido. Descartada: cifras del lugar (el muro ya las
muestra, 26.9).

| Idea | Dónde | Archivos | Estado |
| --- | --- | --- | --- |
| Preguntas frecuentes | `/visita#preguntas` (todas) e inicio (4, con enlace a las demás) | `components/content/faq-section.tsx`, `Faq.*` | Pública |
| Pasos para reservar | `/reservas`, antes del formulario | `app/[locale]/reservas/page.tsx`, `Reservas.steps.*` | Pública |
| Tarifas | `/tarifas`, página propia; enlaces en el pie y en reservas | `app/[locale]/tarifas/page.tsx`, `Tarifas.*` | Pública |
| Historia | `/historia`, línea de tiempo | `app/[locale]/historia/page.tsx` | Pública con interruptor |
| Logo y temporada | Aviso en inicio y `/visita`; página `/nuestro-logo`; enlace en el pie | `components/content/season-notice.tsx`, `app/[locale]/nuestro-logo/page.tsx`, `Season.*` | Pública |
| Talleres | `/talleres`, 3 tarjetas vacías | `app/[locale]/talleres/page.tsx`, `Talleres.*` | Pública con interruptor |
| Evento | `/evento`: franja amarilla de borrador, portada nueva, "Cronograma" y "Categorías" juntos (`EventoDia`) | `components/evento/*` | Pública con interruptor |

Reglas:

1. **Solo respuestas confirmadas.** Las preguntas frecuentes publican 10 respuestas: 6 que ya
   estaban en el sitio (términos, visita, escalada, formulario) y 4 dadas por el dueño el
   2026-12-04 (mascotas, parqueadero, lluvia y pago al llegar; ver 26.12). Después se agregaron
   carpa y cancelación (26.13), el 2026-12-08, estrellas (`stars`, 24.14, 7.6) y, el 2026-12-09,
   caminatas (`hikes`, con botón a Ventana de la Luna; 26.13 regla 3): hoy son 12. Para
   agregar una: su clave en `FAQ_KEYS` (`components/content/faq-section.tsx`) y sus textos en
   `Faq.items.<clave>`, en los dos idiomas.
2. **Tarifas** lee los precios del panel (`getSiteSettings().prices`), la carpa y los precios por
   día de los equipos del inventario. **El camping incluye la escalada** (dueño, 2026-12-06): la
   tarjeta lo marca como incluido y los términos lo dicen (`LegalPages.terms`, fecha 6 de
   diciembre de 2026). El equipo y la carpa siguen aparte. El parqueadero también sale del panel
   (6.1).
3. **Nuestro logo** solo muestra las filas de la tabla confirmadas en 7.2 (agua, acampar,
   escalar). Las estrellas van en las preguntas frecuentes (7.6). La temporada la elige el panel,
   nunca la fecha.
4. **Historia, talleres y evento con interruptor.** Son páginas públicas (dueño, 2026-12-08) que
   el dueño enciende o apaga en el panel. Están en `CONTENT_SECTIONS` con columna propia
   (`hide_*`, migración `0033`, por defecto `true`). Esas tres columnas se leen en una consulta
   aparte (`lib/site-settings.ts`): si la migración aún no está aplicada, la consulta falla sola
   y las tres quedan ocultas, sin cambiar el resto de los ajustes. Los nombres del panel son
   "Historia", "Talleres" y "Evento" (`Panel.content.sections`; antes decían "(borrador)").
   Desde la `0034` hay más interruptores (26.11, regla 1).
5. `DraftBanner` (`components/content/draft-banner.tsx`) es la franja amarilla que todavía
   muestran talleres y el evento con `esBorrador`.
6. Redes sociales: se quitaron los botones de Instagram y Facebook (pie y contacto), que no
   tenían dirección. WhatsApp usa `bg-whatsapp` (`#0f8040`, 5:1 con texto blanco); el verde de
   la marca `#25D366` da 2:1 y no sirve detrás de texto ni íconos blancos.

### 26.11 Más interruptores y el logo explicado (2026-12-04)

1. **Interruptores nuevos** (migración `0034`, por defecto `false`, es decir, visibles): El Lugar
   (`elLugar`, `hide_el_lugar`), Tarifas (`tarifas`), Nuestro logo (`logo`) y Formulario
   (`formulario`, la encuesta de `/form`). Cada página llama a `assertSectionVisible`.
   Apagada, también desaparece su enlace: pie (`Footer`, por la clave), botón "Conoce el
   lugar" del inicio, enlace a tarifas en `/reservas`, enlace "¿Qué significa nuestro logo?" del
   aviso de temporada y tarjeta `sec-el-lugar` del chat. `/form` no tiene enlaces en el sitio.
2. **Columnas de migraciones pendientes.** `OPTIONAL_SECTION_GROUPS` (`lib/site-settings.ts`)
   agrupa las columnas por migración (`0033`, `0034`). Cada grupo se lee en su propia consulta:
   si falla (migración sin aplicar), sus páginas quedan con el valor de
   `DEFAULT_HIDDEN_SECTIONS` y el resto de los ajustes no cambia. Para un interruptor nuevo:
   columna en `schema.ts`, clave en `CONTENT_SECTIONS` y `DEFAULT_HIDDEN_SECTIONS`, entrada en
   `SECTION_COLUMN`, un grupo nuevo en `OPTIONAL_SECTION_GROUPS` y su texto en
   `Panel.content.sections`.
3. **Páginas legales sin interruptor**, por decisión del usuario (2026-12-04): la política de
   privacidad debe estar disponible mientras el sitio pida datos (Ley 1581 de 2012), y los
   formularios de registro, reserva y cierre de cuenta enlazan a ellas. Tampoco tienen
   interruptor: Inicio, Contacto, cuenta, panel e inicio de sesión.
4. **El logo explicado** (`/nuestro-logo#que-hay-en-el-logo`): sección de pantalla completa
   (`min-h-svh`, fondo `bg-forest`) con `LogoExplorer` (`components/content/logo-explorer.tsx`,
   cliente). Cinco partes como pestañas y como números sobre el logo: la hoja
   (*Oreopanax bogotensis* Cuatrec.; nombre local higuerón, solo andino; más conocido como mano
   de oso; abundante en el lugar), la forma de pata (puntos en las puntas), el escalador, la
   montaña y la carpa (la cámara se acerca con `scale` + `translate` y un foco radial del color
   de la tarjeta). Los puntos de cada parte están en `PARTS`, en % del ícono, por temporada (el
   escalador no está en el mismo lugar en los dos logos): si cambia el dibujo, revisarlos.
   Textos en `Season.explorer.*`, dados por el dueño.
   **La montaña** (dato del dueño, 2026-12-08): es el pico oscuro a la derecha del escalador
   (punto en 58 %, 58 %, igual en los dos logos). Representa el lugar: un bosque altoandino
   rodeado de inmensos **farallones**, donde las personas acostumbran escalar. El dueño pidió
   decir "farallones" y no "montañas"; en inglés va "cliffs (farallones)".
5. Sin movimiento (`prefers-reduced-motion`), la cámara cambia sin transición y los puntos de la
   pata se ven sin animación.
6. **Foto de la hoja** (2026-12-08): en "Conoce el higuerón", una foto real de una hoja caída en
   el parque (`higueronLeaf`, `Naturaleza-paisajes/hoja-higueron.webp`) junto a las tarjetas del
   árbol, con el pie `Season.tree.leafCaption`. La tarjeta "Sus hojas" dice, según el dueño, que
   la hoja se parte en 3 a 7 dedos al crecer y que en el parque abunda la de 3. La misma foto
   cierra la historia (29). Hay que subirla a R2 con `pnpm media:sync` (15.5); sin eso no carga.

### 26.12 Parqueadero, pago, mascotas y lluvia (2026-12-04)

Datos del dueño, dados el 2026-12-04.

| Dato | Valor | Dónde se muestra |
| --- | --- | --- |
| Parqueadero | $5.000 por carro y $2.000 por moto, **una sola vez por toda la estadía** (confirmado el 2026-12-06) | Preguntas frecuentes (`parking`), `/tarifas` (bloque bajo las tarjetas), `/visita` ("¿Cómo llegar?") y chatbot |
| Pago al llegar | Una persona del lugar sale a atender; efectivo o transferencia con Bre-B | Preguntas frecuentes (`payOnArrival`), `/tarifas` y chatbot |
| Mascotas | Con su dueño y bajo control; con correa en la recepción (hay perros vecinos); allí dicen dónde soltarlas | Preguntas frecuentes (`pets`) y chatbot (memoria) |
| Lluvia | Venir con impermeable y ropa para la lluvia | Preguntas frecuentes (`rain`) y chatbot (memoria) |
| Cancelar | Con cuenta y correo confirmado, desde Mi cuenta → Mis reservas hasta el día antes (27.4); sin cuenta, por WhatsApp | Preguntas frecuentes (`cancel`, con botones a `/cuenta/reservas` y `/registro`) |

Reglas:

1. **Precios del parqueadero:** se editan en Panel > Contenido > Tarifas desde el 2026-12-06
   (`settings.prices.parkingCar` y `parkingMotorcycle`, migración 0036, sección 6.1). Los textos
   reciben `{car}` y `{motorcycle}`; nunca escribir el valor en `messages/*.json`. El chatbot los
   recibe en `rateRule` (`app/api/chat/route.ts`), no en la memoria.
2. Mascotas, lluvia y pago están también en `public/Memoria_Camping_El_Higueron*.md` (sección
   "6. Mascotas y lluvia"), para que el chatbot no contradiga las preguntas frecuentes.

### 26.13 Revisión del dueño (2026-12-04)

| Página | Cambio |
| --- | --- |
| Aviso de temporada (inicio y `/visita`) | `Season.notice.<temporada>.good` en verde con chulo y `.hardLabel` + `.hard` en naranja con advertencia (antes un solo `body`) |
| Inicio | Título "Roca, bosque y fogata"; tarjeta "Senderos y guías locales" recomienda Ventana de la Luna y abre su sitio en otra pestaña (`externalHref`; antes llevaba a `/contacto`, cambio del 2026-12-09, regla 3); `about.p2` sin promesa de silencio; bloque de equipos con las fotos de `/equipos` (`HOME_GEAR`, `EQUIPMENT_CATEGORY_IMAGES`) |
| Preguntas frecuentes | Botón "Pregúntale a Mr. Gaque" (`OpenChatButton` → evento `OPEN_CHAT_EVENT` de `lib/chat/open-chat.ts`, que escucha `chat-bot.tsx`); botones bajo la respuesta de principiantes (guías de `/escalada`, si está visible, y WhatsApp); nuevas preguntas de carpa y cancelación; clima de 10 a 15 °C |
| Contacto | Dirección antigua (km 23) y nueva (PR 6+100, ruta 4006A); mapa con `SiteMap` (`components/content/site-map.tsx`, compartido con `/visita`, detrás del permiso de contenido externo); "Prestador de servicios turísticos" sin "registrado ante…" |
| Pie | Sin la frase de derechos reservados (`Footer.copyright` eliminado) |
| Reservas | Pasos sin "desde mañana" ni "resumen por correo"; paso 4 con aviso de ecosistema frío y el horario del parque; datos: cobro por noche sin importar la hora, 24 horas de anticipación, horario |
| `/visita` | Horario leído del panel; sin filas de caminatas ni talleres |
| El Lugar | Botón a `/historia`, solo si Historia está visible |
| Camping y Tarifas | La leña para la fogata está incluida; "Silencio natural" pasó a "Noches en el bosque" |
| Muro | El mapa de rutas va entre "Características del muro" y "Rutas de escalada"; su caja tiene la proporción de la imagen (4:3, 1500 × 1125) |

Reglas:

1. **Horario del parque** (`OpeningHours`, `lib/site-settings/types.ts`): cuatro columnas `HH:MM`
   (`weekday_open`, `weekday_close`, `weekend_open`, `weekend_close`; migración `0035`, por
   defecto 7:00–17:00 y 7:00–18:00). Se edita en Panel > Contenido > Horario del parque
   (`AdminOpeningHoursSection`, `setOpeningHoursAction`, que solo acepta horas válidas y que abran
   antes de cerrar). Lo leen `/reservas`, `/visita` y el chatbot (`hoursRule` en
   `app/api/chat/route.ts`). Sin la migración se usan los valores por defecto (consulta aparte,
   igual que 26.11 regla 2). `formatTime` lo muestra en 12 horas por idioma.
2. **Nada de prometer silencio**: el lugar está junto a la vía Bogotá–Choachí y se oye el paso de
   carros. Se corrigieron `Home.about.p2`, `ElLugar.intro.p2` y `Camping.atmosphere`. No volver a
   escribir "sin ruido", "solo el sonido del viento" ni "silencio".
3. **No ofrecemos guías ni caminatas propias**. Para la escalada, los textos invitan a escribir
   para ponerse en contacto con guías locales o agencias. **Caminatas** (dueño, 2026-12-09): el
   parque es grande y se puede recorrer por cuenta propia; para una caminata cerca del sector se
   recomienda **Ventana de la Luna** (`VENTANA_DE_LA_LUNA_URL` en `lib/recommendations.ts`),
   empresa cercana de senderismo y ecoturismo con guía (cascadas, lagunas, senderos ancestrales,
   charla de historia, cultura y medio ambiente). Se sugiere acampar en El Higuerón e ir a la
   caminata al día siguiente. Está en cuatro lugares que deben decir lo mismo: la tarjeta
   `Home.experiences.senderismo`, la pregunta `Faq.items.hikes`, la regla "Caminatas" de
   `contentRules` en `app/api/chat/route.ts` y la sección 4 de
   `public/Memoria_Camping_El_Higueron*.md` (que antes prometía recorridos al Páramo de Cruz Verde).
   Los enlaces `http(s)` que escribe el chatbot se abren en otra pestaña (`components/chat-bot.tsx`).
4. **Datos legales**: RNT, razón social y NIT se mantienen en `/contacto` y en el pie (decisión
   del dueño, 2026-12-06; Ley 1480 de 2011, art. 50). No quitarlos.

### 26.14 Caminos a Tarifas, el árbol y los borradores (2026-12-04)

**Cómo se llega a `/tarifas`.** Antes solo desde el pie y `/reservas`. Ahora también:

| Desde | Dónde |
| --- | --- |
| `/escalada` | Debajo del recuadro "Importante" del ingreso |
| `/camping` | En la portada, junto a "Reservar camping" (`tone="light"`) |
| `/equipos` | Debajo de la cuadrícula de equipos |
| `/contacto` | "Otros lugares del sitio" (`Contacto.more.tarifas`) |
| Chatbot | Tarjeta `sec-tarifas` en `lib/chat/interactive-content.ts` |

El enlace es `TarifasLink` (`components/content/tarifas-link.tsx`, texto `Tarifas.linkAll`): no se
muestra si Tarifas está apagada en el panel. La tarjeta del chatbot y la de `/contacto` también se
esconden con la sección.

**El árbol en `/nuestro-logo`** (bloque "Conoce el higuerón", `Season.tree.*`, después del
explorador del logo). Datos del dueño sobre *Oreopanax bogotensis* Cuatrec. (Araliaceae),
revisados con fichas del Herbario del Jardín Botánico de Bogotá. Donde no coinciden, el texto usa
lo más prudente:

| Dato del dueño | Fichas del herbario | Qué dice el sitio |
| --- | --- | --- |
| Árbol de 15 a 20 m | Ejemplares de unos 3 a 15 m | "Puede pasar de los 15 m de altura" |
| Hojas de 3 a 7 lóbulos | Jóvenes enteras, adultas con 2 o 3 lóbulos | "Las adultas se abren en lóbulos marcados", sin número |
| 2.000 a más de 3.300 m | Colectas entre unos 2.900 y 3.500 m | "Entre los 2.000 y más de 3.300 m s. n. m." |

Cuidado: *Dendropanax colombianus* es otra especie que también llaman "mano de oso". No mezclar sus
datos con los del higuerón.

**"¿Por qué mano de oso?"** (`Season.explorer.steps.paw.body`): la hoja parece una pata con sus
dedos y, como el árbol crece en los Andes, donde vive el oso andino, se asoció con la pata de un
oso. Texto dado por el dueño.

**Historia, Talleres y Evento.** Se prenden y apagan en Panel > Contenido > Secciones del sitio
(desde el 2026-12-08 son páginas públicas y sus interruptores ya no dicen "(borrador)"; sección
9). La migración `0033` está aplicada en Neon y empiezan ocultas. Prender uno publica la página para todos: no hay vista previa solo para
administradores. La prueba "page switches" de `tests/db/migrations.test.ts` comprueba los valores
por defecto (borradores ocultos, el resto visible, horario 7:00–17:00 y 7:00–18:00) y que cada
interruptor cambia solo su página.

---

## 27. Contraseña, sesiones, reservas y copias automáticas (2026-12-03)

### 27.1 Recuperar y cambiar la contraseña

```
/login → /recuperar-contrasena      recover-password-form.tsx
   requestPasswordRecovery          responde lo mismo exista o no la cuenta; envía en after()
   confirmPasswordRecovery          código + contraseña nueva → recoverPassword
Mi perfil                           security-panel.tsx → changeMyPassword → completePasswordChange
```

- Usa los códigos de la sección 25 con `purpose: "recuperar"`. Un código equivocado, vencido o de
  una cuenta que no existe da el **mismo error**.
- Sirve para visitantes, staff y administradores. No sirve para cuentas bloqueadas, creadas solo
  con teléfono, o con teléfono y un correo sin verificar.
- Cambia la contraseña, quita `mustChangePassword` y cierra **todas** las sesiones. En una cuenta
  sin verificar, además verifica el correo y quita los contactos de otros correos o teléfonos.
- Cambiarla en Mi perfil pide la actual y cierra las otras sesiones.

### 27.2 Avisos de seguridad por correo

- `sendSecurityNotice` envía en `after()`: si el correo falla, la acción no se pierde.
- Se avisa: contraseña cambiada, contraseña restablecida por un administrador, correo o teléfono
  cambiado (al correo **anterior**) y cuenta cerrada.
- Nunca llevan contraseñas ni códigos. Las cuentas solo con teléfono no reciben avisos.

### 27.3 Sesiones abiertas

- `listOpenSessions` muestra navegador, sistema y fecha. No muestra la IP ni el token.
- `closeSessions` cierra una o todas menos la actual, y solo las de esa persona.
- **Nombre de la sesión (2026-12-08, migración `0049_nombre_de_sesion`).** Cada sesión, también
  la actual, tiene el botón "Editar nombre". La persona escribe algo fácil de recordar
  ("Motorola 24", "Portátil Lenovo") y se ve **antes** del texto fijo:
  "Motorola 24 · Chrome en Android". Navegador y sistema salen del `userAgent` y nunca se editan.
  - Flujo: `RenameSessionForm` (`components/panel/security-panel.tsx`) → `renameMySession`
    (`lib/auth/security-actions.ts`: sesión obligatoria, límite `perfil`) →
    `normalizeSessionLabel` (quita caracteres de control e invisibles, junta espacios; máximo
    `MAX_SESSION_LABEL_LENGTH` = 40) → `renameSession` (`lib/auth/sessions.ts`) → tabla
    `session_label`.
  - `renameSession` solo escribe si la sesión es de esa persona y no ha vencido. Un nombre vacío
    borra la fila.
  - **El nombre es de la sesión, no del aparato:** al cerrar sesión, o si vence y se vuelve a
    entrar, el aparato aparece sin nombre y hay que ponérselo otra vez. No hay forma segura de
    reconocer el mismo aparato entre dos ingresos.
  - Si falta la migración, la lista sigue saliendo sin nombres (`readLabels` atrapa el error) y
    guardar responde "No se pudo guardar el nombre".
  - Pruebas: `tests/auth/security.test.ts` (limpieza, nombrar y quitar, ajenas, vencidas y
    cerradas).
- Las rutas de Better Auth que entregan tokens (`/list-sessions`, `/revoke-*`) están cerradas.

### 27.4 Cancelar y liberar reservas (solo camping)

| | Cancelar desde `/cuenta/reservas` | Liberar solicitudes sin confirmar |
|---|---|---|
| Quién | El visitante | El cron de cada hora |
| Cuándo | Hasta el día antes de llegar | Tras 24, 48, 72 o 168 horas |
| Qué reservas | Pendientes y confirmadas | Solo pendientes, de hoy en adelante |
| Condición | Vinculada por **correo verificado** | **Apagado por defecto**; se elige en `/admin/contenido` |
| Avisos | Cliente y equipo | Cliente (si dio correo) y equipo |

- **Por teléfono no se puede cancelar:** se decidió cuando el teléfono no se verificaba. Desde el
  2026-12-08 sí se verifica (sección 35), pero la regla no cambió: habilitarlo es una propuesta
  pendiente (35.9). Se le pide que escriba al equipo.
- La decisión la toma SQL con la fila bloqueada: una reserva recién confirmada no se libera y dos
  cancelaciones juntas devuelven el cupo una sola vez.
- El plazo está en `site_settings.pending_reservation_hours` y lo lee `getBookingRules`, no
  `getSiteSettings`. Los grupos tienen su propio plazo (32.4).
- `reservation_notification.kind` nuevos: `expired`, `cancelled_admin`, `expired_admin`.

### 27.5 Cerrar la cuenta (30 días de espera, pedido por el usuario el 2026-12-03)

```
Mi perfil → closeMyAccount       pide la contraseña, cierra sesiones y guarda account_closure
   antes de 30 días: entra       session.create.after (create-auth.ts) → reopenAccount
   después de 30 días            session.create.before lo rechaza; el cron de cada hora
                                 llama a deleteClosedAccounts y la borra para siempre
```

- Solo visitantes. Las de staff y administrador las cierra un administrador en `/admin/usuarios`,
  donde también se ve la fecha en que se borrará cada cuenta.
- **Durante los 30 días no se borra nada** y sus contactos siguen vinculados. Nadie más puede
  registrarse con ese correo.
- **Solo entrar la recupera.** Cambiar la contraseña con el código no basta. Una cuenta bloqueada
  por un administrador (`banned`) no puede entrar, así que tampoco se recupera.
- **Con una reserva activa no se puede cerrar** (`account_has_active_booking`): pendiente o
  confirmada y sin pasar el día de salida. También cuentan las hechas con teléfono. Si reserva sin
  cuenta durante los 30 días, el borrado espera a que pase esa visita.
- **Qué se borra** (`delete_closed_account`, migración 0032, todo o nada): nombre, datos de ingreso,
  sesiones, códigos, publicaciones con las respuestas que recibieron, respuestas propias, reservas
  canceladas o sin confirmar y la ficha de contacto si ya no tiene reservas.
- **Qué se conserva:** reservas confirmadas de visitas que ya pasaron, con sus datos, y las constancias
  de autorización. El usuario decidió el 2026-12-03 **no** registrar si una reserva está pagada.
- **Solo se borra lo hecho con un correo verificado.** Se decidió cuando el teléfono no se
  verificaba: bastaba registrar el de otra persona para borrar lo suyo. Lo hecho con teléfono queda
  sin vínculo. Incluir los teléfonos verificados (sección 35) es una propuesta pendiente (35.9).
- **Fotos y videos:** pasan a `media_deletion`, salvo los que use otra publicación. El cron los borra
  de Cloudinary (`lib/media/cloudinary-delete.ts`) si existen `CLOUDINARY_API_KEY` y
  `CLOUDINARY_API_SECRET`; si no, esperan. Se deja de intentar después de 24 fallos.
- El cron nunca borra una cuenta con una sesión posterior al cierre, ni una de staff o administrador.
- Avisos por correo: al cerrarla (con la fecha límite), al recuperarla y al borrarse.
- `account_closure` es una tabla aparte y no una columna de `user`: Better Auth lee todas las columnas
  de `user`, y sin la migración nadie podría entrar.
- El navegador llama a `signOut()` después: borrar las cookies desde el servidor falla con las
  `__Secure-`.

### 27.6 Copias automáticas

- `/api/cron/db-backup`, cada **lunes** a las 3 a. m. de Colombia (`vercel.json`). El usuario la
  pidió semanal el 2026-12-03 porque hay pocos usuarios. Si crece, volver a diaria. Solo lee la base.
- Guarda una copia cifrada en un bucket de R2 **privado**, con claves propias. Se niega a usar el
  bucket público de las fotos. Vuelve a leer lo guardado antes de borrar copias viejas.
- Conserva 35 días y **siempre** las 5 más nuevas.
- Sin las variables no hace nada. `/admin/errores` muestra si está apagada, al día o atrasada (más
  de 8 días).
- `pnpm db:backup:download` lista las copias; con `latest` o un nombre, la baja a `backups/`.
  `pnpm db:restore backups/ARCHIVO.bak` (sin `--apply`) revisa que esté completa sin cambiar nada.
- **Funciona:** la primera copia automática se hizo el lunes 2026-12-07 a las 3:14 a. m.; se
  bajó, abrió con la `BACKUP_PASSPHRASE` local y pasó la revisión completa (15 tablas con datos).
- El bucket de copias es privado y su clave solo tiene permiso sobre ese bucket. Si hay que
  crear otro: R2 → Overview → Account Details → API Tokens → Manage, Object Read & Write.

### 27.8 Comprobado

- 200 pruebas (62 nuevas: `tests/auth/security.test.ts`, `tests/reservas/release.test.ts`,
  `lib/backup/automatic.test.ts`, `lib/cron/authorize.test.ts`,
  `tests/media/cloudinary-delete.test.ts`), lint, `tsc`, textos y build.
- En el navegador, con base en memoria y pantalla de 320 px: recuperar la contraseña, sesiones,
  cancelar una reserva, cerrar la cuenta (antes de los 30 días de espera), plazo de las solicitudes y
  tarjeta de copias.
- **No comprobado:** la llegada de un correo real, las migraciones en Neon, Vercel, un bucket real y
  las pantallas de los 30 días en el navegador (sí con pruebas automáticas).
- **Visto y no cambiado:** a 320 px, el pop-up de `/admin/contenido` se sale 7 px. Ya estaba así.

---

## 28. Sitemap y robots: qué ve Google (2026-12-04)

**Qué son.** `/sitemap.xml` es la lista de páginas públicas que se le da a Google. `/robots.txt`
dice qué partes puede visitar y dónde está el sitemap. Sin ellos, Google solo encuentra las
páginas siguiendo enlaces y tarda más.

| Pieza | Para qué |
| --- | --- |
| `lib/seo/public-pages.ts` | `PUBLIC_PAGES`: cada página pública, su interruptor del panel (`section`), prioridad y frecuencia. `NOT_IN_SITEMAP`: las que quedan fuera y por qué. `buildSitemap` y `buildRobots` |
| `app/sitemap.ts` | `/sitemap.xml`. Lee los interruptores en cada visita (`force-dynamic`): ocultar una página en el panel la quita en el momento |
| `app/robots.ts` | `/robots.txt`. Permite todo lo público; bloquea `/api/` y, en cada idioma, `/admin`, `/staff`, `/cuenta` y `/cambiar-contrasena` (`PRIVATE_PATHS`) |
| `lib/seo/public-pages.test.ts` | Falla si una página nueva no está en ninguna de las dos listas, si la lista nombra una página que no existe o si su interruptor no coincide con el `assertSectionVisible` del código |

Cómo decide qué páginas salen:

1. **Oculta en el panel → fuera.** Usa los mismos interruptores que `assertSectionVisible`.
   Historia, talleres y evento salen solo cuando su interruptor está encendido.
2. **Mantenimiento → solo los 4 documentos legales**, que son las únicas páginas públicas que
   siguen abiertas (`MAINTENANCE_ALLOWED` en `components/layout-shell.tsx`).
3. **Cada página va en los dos idiomas** (`/es/...` y `/en/...`), enlazadas entre sí, con
   `x-default` en español. Las 15 rutas del muro y los bloques de boulder salen de `MURO_ROUTES`
   y `BOULDERS`. Las rutas del muro salen con su dirección `-H` (`/muro/MBS01-H`); la dirección
   sin `-H` es la de los QR y no va en el sitemap (sección 17.0.1).
4. **Fuera a propósito:** paneles y cuenta (piden sesión); ingreso, registro, recuperar y cambiar
   contraseña (ya dicen `noindex`); `/form` (encuesta que se comparte por enlace); la página de
   "no existe".
5. La dirección del sitio sale de `getSiteUrl()` (`NEXT_PUBLIC_APP_URL`, si no
   `https://elhigueron.xyz`). En Vercel debe ser la dirección pública, o el sitemap apuntará a otra.

> **REGLA para cada página nueva o cambio de página pública** (también en `AGENTS.md`):
> 1. Agregarla a `PUBLIC_PAGES` con su `section` si el panel la puede ocultar, o a
>    `NOT_IN_SITEMAP` con el motivo si es privada o no debe salir en Google.
> 2. Si tiene interruptor nuevo, el mismo nombre que en `assertSectionVisible`.
> 3. Si se renombra o se borra una página, cambiar su línea en la lista.
> 4. Si es privada (pide sesión), agregar su prefijo a `PRIVATE_PATHS` y a `AUTH_ONLY_PREFIXES`
>    de `proxy.ts`.
> 5. `pnpm test` lo comprueba: la prueba falla y dice qué página falta.

**Después de publicar (lo hace el dueño):** entrar a Google Search Console con la cuenta del
sitio, verificar el dominio `elhigueron.xyz` y enviar `https://elhigueron.xyz/sitemap.xml`. Es
gratis. Mientras el sitio esté en mantenimiento, el sitemap solo lista los documentos legales: es
mejor enviarlo cuando se abra. Pasos completos, con Bing y las búsquedas con IA: sección 24.13, tareas 11 y 12.

## 29. Historia: la montaña contada por capítulos (2026-12-04; contenido 2026-12-08, FALTAN FOTOS)

**Estado:** `/historia` es una página pública; el dueño la muestra u oculta con el interruptor
"Historia" (secciones 9 y 26.10). El texto está completo, dado por el dueño el 2026-12-08. Faltan 5 fotos (ver abajo).

### 29.1 La historia (fuente: el dueño; no inventar ni agregar hechos)

| Capítulo | Ancla | Fecha | Qué cuenta |
| --- | --- | --- | --- |
| 1. La vía | `#la-via` | 1950–1955 | Construcción de la vía Bogotá–Choachí con dinamita: túnel de la Casa de los Gatos al Mirador de la Virgen; las rocas que cayeron son hoy el boulder |
| 2. Guayara | `#guayara` | Década de 1950 | Muere el obrero Guayara (sobre Bendito Sea): de ahí "Muro de Guayara" y la ruta "Los Gnomos de Guayara"; meses después muere otro cerca de la Virgen |
| 3. Años oscuros | `#anos-oscuros` | 1980–2018 | Disparos y cuerpos (relato de los vecinos), botadero de basura, carros que caían hasta la renovación de 2018 con muros de concreto |
| 4. La apertura | `#la-apertura` | 2024 | Néstor Caro (Pizza y Roca) y Juan Hernández abren el muro con voluntarios; origen de 4 nombres de rutas; Choachí Flash Festival (14-09-2024); nace el camping |
| 5. Bendito Sea | `#bendito-sea` | 2024–2025 | Las "energías oscuras", la basura que deja de caer, el lugar se purifica: de ahí el nombre |
| 6. El boulder | `#el-boulder` | 2025 | Néstor Caro y Karol Pulido (Conserva con Ciencia) abren 12 rocas de 2–4 m; Choachí Boulder Festival (20-09-2025) con guía de biodiversidad |
| 7. Quedarse | `#quedarse` | 2025 | Escalar, acampar, caminar, yoga y talleres |
| 8. El parque | `#el-parque` | 2026 | Casa de Don José + Bendito Sea + boulder + camping = un parque; por qué "El Higuerón" (la hoja de *Oreopanax bogotensis*) |

Decisiones del dueño (2026-12-08):
- **No nombrar a Pablo Escobar** ni a ninguna persona en el capítulo 3: son rumores. El texto
  dice "según contaban los vecinos" y habla de "grupos guerrilleros y del narcotráfico".
- Se nombra con permiso a Néstor Caro, Juan Hernández y Karol Pulido. El nombre se escribe
  **Karol** (así aparece en la guía impresa), no "Carol".
- La fecha del Boulder Festival es el **20 de septiembre de 2025** (paquete de patrocinadores y
  fotos del 20-09-2025). La versión anterior decía "20 de junio": estaba mal.
- Cifras del Flash Festival tomadas del paquete de patrocinadores: 82 escaladores, 23
  patrocinadores, 12 rutas nuevas, más de 150 chapas.
- La mitad del parque de boulder está en el predio de unos vecinos. La guía lo llama "Sector
  Elvira", pero el dueño no lo confirmó: la página no lo nombra.

### 29.2 Diseño: de la sombra a la luz

- **El fondo cuenta la historia:** los capítulos 1 a 4 son oscuros (`--history-dusk` y
  `--history-night`, definidos en el `div` raíz de la página) y en el capítulo 5 un degradado
  pasa a claro, justo cuando el lugar "se purifica". Del 6 al 8 son claros (beige y fondo).
- **Índice de capítulos** (`components/historia/chapter-nav.tsx`, cliente): queda fijo bajo el
  navbar mientras se lee la historia, marca el capítulo que cruza la mitad de la pantalla
  (`IntersectionObserver`) y en celular se desliza de lado para mostrarlo. Debajo, una barra
  naranja muestra cuánto se ha leído (`.historia-progress`, ligada a `--historia`; sin soporte
  no aparece).
- **Línea de la izquierda:** la `ol.timeline` ocupa todo el ancho (cada capítulo tiene su fondo)
  y la línea se dibuja en `--rail-x`, el borde de la columna `max-w-5xl` (`ChapterBody`). Si se
  cambia ese ancho o el `px-4 / lg:px-8`, hay que cambiar `--rail-x` en `globals.css`. La línea
  pálida (`::before`) siempre se ve; la naranja (`::after`) se llena al bajar y los puntos
  (`.timeline-dot`) se encienden en la mitad de la pantalla. Orden de capas: fondos de los
  capítulos < línea (`z-index: 1`) < contenido (`z-10`); `isolate` en la lista las mantiene
  debajo del índice.
- **Dibujo de la montaña** (`components/historia/mountain-diagram.tsx`): SVG de frente con la
  vía, los extremos del túnel, Bendito Sea y las rocas, con números y una leyenda en texto debajo
  (en el celular el dibujo mide ~300 px y no se leerían etiquetas dentro). Es aproximado y lo dice.
- **Antes y ahora** (`components/historia/before-after.tsx`): dos fotos superpuestas y un `input
  range` que descubre la de "antes" (funciona con teclado y lector de pantalla). Solo aparece
  cuando las dos fotos existen; mientras tanto se ven dos espacios vacíos.
- Las tarjetas de rutas toman el nombre de `MuroRoute.<id>.routeName` (no se repite el texto) y
  enlazan a `/muro/<id>`. Los enlaces a muro, boulder, logo y visita se ocultan si su sección
  está apagada.

### 29.3 Fotos que faltan (las pone el dueño)

Cada espacio vacío dice qué foto va. Están en `PENDING_PHOTOS` (`app/[locale]/historia/page.tsx`):

| Clave | Foto |
| --- | --- |
| `mountain` | La montaña completa, con la vía por el borde |
| `cats` | La Casa de los Gatos |
| `virgin` | El Mirador de la Virgen |
| `before` | La basura que había antes de limpiar |
| `after` | El mismo lugar, limpio (mismo encuadre que `before`) |

**Para poner una:** subir la foto a `public/media/` y `pnpm media:sync` (15.5); agregarla al
catálogo `lib/media/photos.ts` con su descripción en `Photos` (es y en, sección 26.1); y cambiar
`null` por su nombre en `PENDING_PHOTOS`. Con `before` y `after` puestos aparece el comparador.

**Antes de encenderla:** que no quede ningún espacio vacío, revisarla en celular y en
computador, y encender el interruptor en Panel > Contenido. El sitemap la agrega solo (28).

**Ideas para después (no hechas):** un cierre con lo que viene (talleres, festivales).

## 30. Mapa ilustrado del lugar (PLAN, NO implementado — 2026-12-04)

**Decisión del usuario (2026-12-04):** le gusta la idea; queda documentada para hacerla más
adelante. **No empezar sin que el usuario lo pida.**

### 30.1 Qué es
Un dibujo del terreno visto desde arriba con puntos numerados que se pueden tocar: recepción,
parqueadero, zona de camping, muro Bendito Sea, zona de boulder, baños, punto de agua, fogatas,
senderos y zona para soltar mascotas. Al tocar un punto sale su nombre, una foto y una o dos
frases. No reemplaza al mapa de Google de `/visita` y `/contacto` (`components/content/site-map.tsx`),
que sirve para **llegar**; este sirve para **ubicarse una vez allí**.

### 30.2 Qué hace falta del dueño (preguntas pendientes)

| N.º | Pregunta | Respuesta |
| --- | --- | --- |
| 1 | ¿Qué lugares van en el mapa? (lista de 30.1, quitar o agregar) | Pendiente |
| 2 | ¿Dónde está cada uno? Marcarlo sobre una foto de dron, la vista de satélite de Google o un dibujo a mano | Pendiente |
| 3 | ¿Quién hace el dibujo? Ver 30.3 | Pendiente |
| 4 | ¿Hay zonas a las que el visitante **no** debe ir (cultivos, casas vecinas, bordes peligrosos)? | Pendiente |
| 5 | ¿Dónde pueden soltar a las mascotas? (hoy se pregunta en la recepción, 26.12) | Pendiente |
| 6 | Distancias o tiempos a pie entre puntos (por ejemplo, recepción → muro, 10 min) | Pendiente |
| 7 | ¿En qué página va? Propuesta: `/el-lugar` (sección nueva) y un enlace desde `/visita` | Pendiente |

### 30.3 Opciones para el dibujo

| Opción | Cómo | Costo | Ventaja / cuidado |
| --- | --- | --- | --- |
| A. Ilustrador | Un ilustrador dibuja el terreno en el estilo del logo y entrega SVG | Pago único (cotizar) | El más bonito. Pedir SVG con capas separadas y derechos de uso |
| B. Dibujo simple en el proyecto | Se calca la forma del terreno desde una foto de dron o satélite y se dibuja en SVG con los colores del sitio | $0 | Rápido. Se ve más esquemático. Calcar la forma, no copiar la imagen de Google (su licencia no lo permite) |
| C. Foto de dron con puntos | Foto aérea propia con los puntos encima | $0 si hay dron | Real y fácil de leer. Pesa más: servirla desde R2 y optimizada |

Recomendación: empezar por **B o C** con los datos de 30.2 y cambiar el fondo por el de **A** si
después se contrata. El componente no cambia: solo el fondo y las posiciones.

### 30.4 Cómo construirlo

- **Datos:** `lib/el-lugar/map-points.ts` (nuevo) con una lista de puntos:
  `{ key, x, y, photo?, section? }`. `x`/`y` en % del dibujo (como `PARTS` en
  `components/content/logo-explorer.tsx`), así sirve para cualquier tamaño de pantalla.
  `section` = interruptor del panel: si la sección está oculta, su punto no sale (por ejemplo, el
  muro si `muro` está oculto).
- **Textos:** `ElLugar.map.points.<key>.title` y `.body` en `messages/es.json` y `en.json`.
- **Fotos:** del catálogo (26.1) con `SitePhoto`; nunca `alt` escrito a mano.
- **Componente:** `components/el-lugar/site-illustrated-map.tsx` (cliente). Reutilizar el patrón de
  `LogoExplorer`: puntos numerados sobre la imagen + lista de pestañas al lado (en celular, debajo)
  + tarjeta con foto y texto + anterior/siguiente. Puede acercar la "cámara" al punto elegido con
  `scale` + `translate`, igual que el logo.
- **Página:** la parte fija (título, introducción) como Server Component; solo el mapa como cliente.
- **Si un punto tiene página propia** (muro, boulder, camping, reservas), la tarjeta lleva el
  botón a esa página, y no sale si la sección está oculta.

### 30.5 Accesibilidad y rendimiento
- Los puntos son botones con nombre (`aria-label`); la lista de pestañas sirve con teclado
  (flechas, Inicio, Fin), igual que `LogoExplorer`.
- La información **no** puede estar solo en el dibujo: la lista de lugares debe leerse sin verlo.
- Con `prefers-reduced-motion`, la cámara cambia sin transición.
- Fondo en SVG (opciones A y B) o imagen optimizada con `next/image` (C). Cargar el mapa solo cuando
  se acerca a la pantalla (`hooks/use-in-viewport.ts`).
- Probar en 320 px: los números no deben taparse entre sí (si se juntan, agrandar el dibujo con
  desplazamiento lateral o agrupar puntos).

### 30.6 Al terminarlo
1. Agregar los datos al chatbot (`public/Memoria_Camping_El_Higueron*.md`) para que explique
   dónde está cada cosa sin contradecir el mapa.
2. Si va en una página nueva, agregarla al sitemap (28).
3. `pnpm check:i18n`, `pnpm test`, `pnpm audit:ui` y revisar en celular.
4. Marcar esta sección como hecha, con la fecha.

---

## 31. Imagen al compartir, números de Mi cuenta y transiciones (2026-12-05)

Las tres ideas aprobadas del borrador "Ideas El Higuerón". Niebla en la portada y
cifras que suben fueron rechazadas; el muro que se puede tocar y la temporada en el
chatbot quedaron sin decidir.

### 31.1 Imagen al compartir un enlace

- `app/[locale]/opengraph-image.tsx` dibuja la foto `mountainMist` (R2, `photoUrl`),
  el logo de la temporada (`SEASON_LOGOS[season].icon`), "El Higuerón" en Joti One
  y la frase `Meta.ogImageTagline` en Faculty Glyphic. Texto alternativo:
  `Meta.ogImageAlt`. Sirve para todas las páginas del idioma que no traigan una propia.
- URL: `/es/opengraph-image/main` y `/en/opengraph-image/main` (`generateImageMetadata`
  con id `main`).
- `next/og` solo entrega PNG (más de 1 MB con una foto; WhatsApp no muestra imágenes
  pesadas). Se convierte a JPEG con **`sharp`** (dependencia directa, calidad 78).
- Las letras están en `assets/fonts/` con sus licencias SIL OFL. Esta carpeta no es
  pública: solo la lee el servidor.
- El logo se lee con `SEASON_ICON_FILES` (`lib/site-settings/season-logo-files.ts`),
  con las rutas escritas una por una. Con una ruta armada al vuelo, el build metía
  toda la carpeta `public/` (145 MB) en la función; así pesa unos 6 MB. Si se agrega
  una temporada o cambia un ícono, actualizar ese archivo: lo vigila
  `tests/site-settings/season-logo-files.test.ts`.
- Se regenera una vez al día (`revalidate = 86400`). Al cambiar la temporada,
  `invalidateSiteSettingsCache` hace `updateTag("site-settings")`.
- `app/layout.tsx` fija `metadataBase` con `getSiteUrl()`. Sin eso las redes reciben
  una ruta relativa y no muestran la imagen. También fija `twitter.card` grande.
- Si una página nueva define su propio `openGraph.images`, reemplaza esta imagen
  solo en esa página.

### 31.2 Mi cuenta: números reales y botones

- `lib/cuenta/activity.ts` tiene:
  - `userContactIdsQuery`: la regla de qué contactos son de la persona (vinculados
    y con correo comprobado, o sin correo, como un teléfono). La usan los listados
    (`getUserContactIds`) y los contadores, para que nunca muestren cosas distintas.
  - `countMyActivity`: reservas (todas, también canceladas, igual que el listado) y
    publicaciones (muro, camping, boulder y respuestas).
  - `emptyListLinks`: a dónde lleva el botón de una lista vacía. Si el panel oculta
    una sección (`getHiddenSections`), el botón no apunta allí; si todas están
    ocultas, no hay botón.
- `/cuenta` llama `getMyActivityCounts`. Si la base falla, muestra "—" y el aviso
  `Cuenta.home.statsUnavailable` en vez de romper la página.
- Pruebas: `tests/cuenta/activity.test.ts`.

### 31.3 Transiciones (fotos que crecen)

- **Galería:** al abrir, la miniatura crece hasta la foto grande; al cerrar, vuelve a
  su sitio. Usa la API del navegador `document.startViewTransition` por medio de
  `withViewTransition` (`lib/client/view-transition.ts`), con `flushSync`.
  - La miniatura y la foto grande comparten el nombre `gallery-photo`
    (`GALLERY_PHOTO_TRANSITION`). Nunca debe haber dos elementos con ese nombre a la
    vez: `gallery-grid.tsx` se lo pone a la miniatura solo durante el cambio.
  - Mientras baja la foto de 1200 px se muestra la copia que ya tenía la miniatura
    (`preview` de `ProgressiveImage`), con el ancho final (`galleryPhotoWidth`), para
    que nada salte.
  - Pasar de una foto a otra con las flechas no anima.
  - El fondo oscuro solo tiene animación de entrada. Una de salida haría que Radix
    retrase el cierre y estropearía la transición.
- **Muro:** el nombre de la vía viaja de la lista (`routes-list.tsx`) al título de su
  página (`route-page-layout.tsx`) con `<ViewTransition>` de React, nombre
  `routeNameTransition(id)` (`lib/muro/view-transition.ts`), `share="morph"` y
  `default="none"`. Next.js la arranca solo en los `<Link>`; no necesita
  configuración. Con el botón atrás del navegador no anima (así funciona Next).
- **Estilos:** al final de `app/globals.css`: duración de 400 ms y recorte de las
  fotos para que la miniatura cuadrada no se vea estirada.
- **Movimiento reducido:** si la persona lo pidió en su sistema, no hay animación
  (`withViewTransition` cambia directo y el CSS anula las animaciones).
- Sin soporte del navegador todo funciona igual, sin animación.

---

## 32. Reservas, carpas, SEO y herramientas (diciembre de 2026)

### 32.1 Decisiones del dueño

No volver a proponer lo contrario sin que el dueño lo pida.

| Tema | Decisión | Dónde está |
| --- | --- | --- |
| Aviso legal | Sin página aparte: los datos van en el pie, en `/contacto` y en los cuatro documentos legales (privacidad, términos, reembolsos y cookies), cada uno con razón social, NIT, RNT, dirección y contacto (`components/legal-document.tsx`) | Sección 9 |
| RNT, razón social y NIT | A la vista | 26.13, regla 4 |
| Dirección | Las dos: PR 6+100, ruta 4006A (la registrada en la Cámara de Comercio) y "km 23" (como la conocen los vecinos y dicen los letreros) | `lib/legal-info.ts` |
| Número de rutas | Siempre "más de 15" ("+15"): hay rutas en trabajo que ya se escalan | 17.4 E |
| Parqueadero | Se cobra una vez por toda la estadía; se edita en el panel | 6.1, 26.12 |
| Camping | Incluye la escalada en el muro y el boulder | 6.1, 26.10 |
| Rentas de equipos | Cada renta es de un día; un día más es otra renta. Sin "mes de menor demanda" | 22.11 |
| Carpa de alquiler | 3 estaciones, para 2 personas | 32.3 |
| Reservas por la web | Personas hasta el cupo del panel, noches hasta un máximo; lo demás por WhatsApp | 32.4 |
| IP en la política de privacidad | No se menciona | 23 |
| Perfil de Google Maps | "Camping El Higuerón", lo administra el dueño | 24.13, tarea 12 |

### 32.2 Para publicar (en este orden)

**Base de datos al día (2026-12-07):** Neon tiene las 45 migraciones (0000–0044), aplicadas
después de la copia `backups/higueron-2026-12-07T14-10-54-484Z.bak` (30 tablas, 109 filas,
revisada). Se comprobaron las tablas, columnas, índices y funciones nuevas, RLS en todas las
tablas y las mismas filas de antes; el sitio publicado siguió respondiendo (`/api/health` = 200).

**Publicado** (confirmado por el dueño el 2026-12-08), con el segundo paso del administrador
activado (33.7).

**Sigue pendiente:** probar el inicio en la
[prueba de resultados enriquecidos](https://search.google.com/test/rich-results) y revisar que
las coordenadas del JSON-LD caigan en el lugar (32.5; 24.13, tarea 12).

### 32.3 Carpas por noche (migración 0038)

Las carpas se apartan por noche, igual que el cupo de personas:

1. `camping_night_occupancy.booked_tents`: carpas apartadas en cada noche.
2. `claim_camping_nights` suma las carpas de la reserva a cada noche. Si pasan de las carpas del
   inventario que no están en mantenimiento (`equipment_item`, categoría `carpa`, sin borrar),
   falla con `camping_tents_exceeded` y la reserva no se guarda. El `upsert` bloquea la fila de
   esa noche, así que dos reservas al mismo tiempo no pueden llevarse la última carpa.
3. `change_camping_reservation` devuelve las carpas al cancelar (también al vencer una pendiente
   o cancelar desde "Mis reservas", que la usan por dentro).
4. `submitReservationAction` responde `tents_unavailable` con las noches sin carpas, y el
   formulario lo muestra (`errorTentsUnavailable`).

Una carpa marcada como "rentada" sí cuenta: ese estado es de hoy y la reserva es para otra fecha.
Solo "mantenimiento" la saca.

**Combos (0042).** Las carpas que trae un combo pedido en la reserva se guardan en
`reservation.combo_tent_count`. `claim_camping_nights` y `change_camping_reservation` apartan y
devuelven `tent_count + combo_tent_count`, y la acción compara ese total con las carpas del
inventario (6.b.3).

**Qué carpa es.** El inventario solo guarda el nombre (hoy una: "Simond MT500", $37.000 la
noche). Lo demás es `RENTAL_TENT` en `lib/equipos/types.ts`: 3 estaciones, 2 personas, por
decisión del dueño. Si se agrega otro tipo de carpa, cambiar esa constante y los textos que la
repiten (`Reservas.facts.tent`, `Faq.items.tent`, `Tarifas.camping.tentPrice`). El formulario de
reserva muestra "Carpa Simond MT500 · 3 estaciones · para 2 personas", sugiere una carpa por cada
dos personas y lleva el nombre al resumen; el correo de la reserva dice el tipo de carpa.

Pruebas: `tests/reservas/tents.test.ts`.

### 32.4 Límites de la reserva por la web y grupos (migración 0041)

Los grupos grandes son bienvenidos. Lo que se evita es que una solicitud que nadie confirma
aparte el cupo.

**Reglas** (Panel > Contenido > "Límites de la reserva por la web"; columnas de `site_settings`):

| Regla | Columna | Valor inicial | Dónde se aplica |
| --- | --- | --- | --- |
| Personas máximas = cupo por noche del panel (tope 50) | `camping_capacity_per_night` | 30 | Formulario y `submitReservationAction` (`too_many_people`) |
| Noches máximas por la web | `max_online_nights` | 7 (1–30) | Formulario y acción (`too_many_nights`) |
| Días de anticipación | `max_advance_days` | 180 (1–730) | Formulario, acción y `claim_camping_nights` (`too_far_ahead`) |
| Grupo desde | `group_size` | 15 (vacío = sin regla) | Aviso en el formulario y liberación |
| Liberar un grupo sin confirmar a las | `group_pending_hours` | 24 h (12/24/48/72; vacío = como las demás) | `expire_camping_reservation` y el cron |
| Una solicitud pendiente por correo o teléfono | — | siempre | Acción y `claim_camping_nights` (`pending_exists`, 41.2) |

- **Más noches o más personas:** el formulario muestra el límite y un enlace a WhatsApp con un
  mensaje ya escrito (`whatsappUrl` de `lib/legal-info.ts`). Para quedarse más noches se reserva el
  máximo y se cuenta en las notas.
- **Grupos:** se liberan aunque la regla general ("Liberar solicitudes sin confirmar", 27.4) esté
  en "Nunca". Las solicitudes pequeñas siguen esa regla general. Una reserva confirmada nunca se
  libera. El cron corre cada hora, así que se libera entre las 24 y 25 h.
- **Lectura:** `getBookingRules` (`lib/reservas/rules.ts`) lee las cinco columnas sin caché. Si
  falta la 0053 usa 180 días; si falta la 0041, los valores iniciales. `getSiteSettings` no las lee
  (`BOOKING_RULE_COLUMNS` en `lib/site-settings.ts`).
- **`expire_camping_reservation`** (0041) bloquea la fila, elige las horas según el tamaño del
  grupo y luego decide. `releaseOldPendingReservations` (`lib/reservas/release.ts`) busca las
  candidatas con las dos reglas.
- Pruebas: `tests/reservas/release.test.ts`.

### 32.5 Datos estructurados (JSON-LD) y llms.txt

**JSON-LD** (`components/seo/business-json-ld.tsx`, solo en la página de inicio):

- Tipo `["Campground", "SportsActivityLocation"]`: un camping que además es un lugar para hacer
  deporte (muro y boulder). Los dos son `LocalBusiness` en schema.org.
- Nombre "Camping El Higuerón", igual al perfil de Google Maps, para que Google los una.
  `legalName`, `taxID` (NIT) y el RNT como `identifier`.
- Dirección (las dos nomenclaturas), coordenadas, enlace al mapa, teléfono y correo de
  `LEGAL_INFO`.
- Horario, precios (camping, escalada, parqueadero) y rango de precios **del panel**
  (`getSiteSettings()`): al cambiarlos en el panel cambia solo.
- Servicios (`amenityFeature`) y textos en el idioma de la página (`StructuredData` en
  `messages`).
- Coordenadas: centro del mapa incrustado del perfil (`4.563569, -73.973316`). Revisarlas.

**`/llms.txt`** (`app/llms.txt/route.ts`, texto en `lib/seo/llms-txt.ts`): resumen del lugar para
asistentes de IA en formato llmstxt.org. Lleva los datos clave (dirección, horario, precios, carpas,
parqueadero, contacto, RNT) y los enlaces a las páginas útiles. Sale del panel en cada visita:
no lista páginas ocultas y en mantenimiento solo las legales. Pruebas en
`lib/seo/llms-txt.test.ts`. No es una página: no va en `lib/seo/public-pages.ts`.

### 32.6 Better Auth 1.7 y zod 4 (migración 0039)

Versiones: `better-auth` 1.7.29, `zod` 4.6.7 y `@hookform/resolvers` 5.9.2 (la 5 es la primera
compatible con zod 4).

- **Migración 0039:** `user.ban_reason`, `user.ban_expires` y `session.impersonated_by`, que pide
  el plugin `admin` de la 1.7. Sin ellas nadie puede iniciar sesión. El sitio no usa
  suspensiones con motivo ni suplantación.
- **zod 4 en formularios:** con `z.coerce`, lo que entra al formulario (texto) y lo que sale
  (número) son tipos distintos. Los formularios con números usan
  `useForm<z.input<typeof schema>, unknown, FormValues>` (`reservation-form.tsx`,
  `community-post-form.tsx`) y `ContactField` acepta ese segundo tipo.
  `invalid_type_error` pasó a ser `error`.
- **Cambios de zod 4 que `tsc` no ve:** UUID y correos más estrictos. Las reservas usan
  `randomUUID()`, que cumple, y los datos guardados pasan. No usar `required_error`, `errorMap`,
  `z.record` de un argumento ni `.errors`.

### 32.7 Equipo de desarrollo y revisión de claves

- La base de datos está en Neon (en la nube), no en el proyecto. Los comandos `pnpm db:*` se
  corren desde el computador y usan `DATABASE_URL` de `.env.local`. El sitio y los cron corren en
  Vercel con sus propias variables.
- Node 26 (LTS) está en `%LOCALAPPDATA%\Programs\nodejs`, en el `PATH` del usuario, con pnpm 10.
- **Claves en git:** el historial se revisó con gitleaks el 2026-12-06 y no tiene claves vigentes.
  Los falsos positivos de las pruebas están en `.gitleaksignore`. Las dos contraseñas por defecto
  de un `.env.example` viejo (commit `4cd3b218`) no las usa ninguna cuenta y se dejan sin ignorar.
  Para repetirlo: `gitleaks git . --redact` (necesita git en el `PATH`). Si aparece una clave
  vigente, **cambiarla** en su servicio: borrarla del historial no basta. Cambiar
  `BETTER_AUTH_SECRET` cierra todas las sesiones, reinicia los contadores del límite de envíos
  y **deja sin servir el segundo paso de todas las cuentas** (sección 33.6).
  No subir el reporte de gitleaks al repositorio.

### 32.8 Listados del panel por páginas (migración 0043)

Los listados largos del panel traen **50 filas por página** desde la base, no todas:

| Página | Consulta | Dirección | Orden |
| --- | --- | --- | --- |
| `/admin/publicaciones` | `getAdminPostTabCounts` + `getAdminPostsPage` (`lib/posts/admin-queries.ts`) | `?tab=camping&category=incident&page=2` | Incidentes primero (el más urgente primero; sin urgencia = baja), después los más nuevos |
| `/admin/contactos` | `getContactsPage` (`lib/contacts/queries.ts`) | `?page=2` | Visto por última vez |
| `/admin/chatbot` | `getChatSessionsPage` (`lib/chat/chat-queries.ts`) | `?page=2` | Última actividad |
| `/admin/reservas`, `/staff/reservas` | `getReservationsPage` (ya era así, 20 por página) | `?status=&q=&page=` | Más nuevas |

- **Piezas comunes:** `lib/pagination.ts` (`PANEL_PAGE_SIZE`, `parsePage`, `loadPage`,
  `pageItems`) y los botones `components/panel/panel-pagination.tsx` ("1–50 de 230", anterior,
  números y siguiente; cada botón es un enlace, así el botón "atrás" funciona). `loadPage` cuenta
  primero: una página que ya no existe (por ejemplo, al borrar la última fila de la última
  página) muestra la última.
- **Publicaciones:** solo se consulta la pestaña abierta. La pestaña y el filtro de categoría
  están en la dirección; cambiarlos vuelve a la página 1. El orden y el filtro corren en SQL con
  las reglas de antes: "Reseña" incluye las categorías viejas (`suggestion`) y los números de los
  botones cuentan toda la pestaña. Las respuestas se cargan solo para las publicaciones de la
  página (`getAdminRepliesByPosts`); `/admin/comunidad` y `/staff/comunidad` también cargan solo
  las de sus publicaciones. `lib/posts/admin-tabs.ts` tiene lo que también usa el navegador
  (pestañas, filtro, `adminPostsQuery`).
- **Al aprobar, ocultar o borrar** se recarga la página desde el servidor (`router.refresh()`):
  la siguiente fila ocupa el lugar de la borrada y los números quedan al día.
- **Índices (0043):** `contact_last_seen_at_idx` y `chat_session_updated_at_idx`. Las
  publicaciones no llevan índice por fecha: el orden por prioridad se calcula para cada fila y un
  índice por `created_at` no lo usaría.
- `/admin/comunidad` todavía trae todas sus publicaciones (pocas); si crece, usar el mismo patrón.
- Pruebas: `lib/pagination.test.ts` y `tests/posts/admin-lists.test.ts`.

---

## 33. Segundo paso de ingreso (2026-12-07, migración 0044)

Pedido por el usuario el 2026-12-07: **obligatorio para administradores, opcional para staff**,
con Google Authenticator (o cualquier app de códigos TOTP) y códigos de respaldo. Con solo la
contraseña de un administrador se veían los datos de todos los visitantes.

### 33.1 Cómo funciona

```
Ingreso (login-form.tsx)
   signIn.email / signIn.phoneNumber
      contraseña correcta + segundo paso activo
        → Better Auth NO abre sesión: responde { twoFactorRedirect: true }
          y guarda una cookie de 10 minutos (better-auth.two_factor)
   TwoFactorStep (two-factor-step.tsx)
      authClient.twoFactor.verifyTotp       código de la app (6 números)
      authClient.twoFactor.verifyBackupCode código de respaldo (Xxxxx-xxxxx, una vez cada uno)
        → abre la sesión → goHome() según el rol

Activarlo
   /segundo-paso (administrador sin él)  ┐
   Mi perfil → "Segundo paso" (staff)    ┘→ TwoFactorSetup (two-factor-setup.tsx)
      1. contraseña        → startTwoFactorSetup → auth.api.enableTwoFactor (clave sin confirmar)
                             devuelve QR (SVG con `uqr`), clave manual y 10 códigos de respaldo
      2. primer código     → confirmTwoFactorSetup → auth.api.verifyTOTP
                             → user.twoFactorEnabled = true, cierra las OTRAS sesiones, aviso por correo
      3. códigos de respaldo (se muestran una sola vez; copiar o descargar .txt)
```

- Plugin `twoFactor` de Better Auth (`lib/auth/create-auth.ts`). Actúa en `/sign-in/email`,
  `/sign-in/phone-number` y `/sign-in/username`: también pide el código al entrar con teléfono.
- **Rutas HTTP abiertas solo dos:** `/two-factor/verify-totp` y `/two-factor/verify-backup-code`
  (las usa el formulario). `enable`, `disable`, `get-totp-uri`, `generate-backup-codes`,
  `send-otp` y `verify-otp` están en `DISABLED_AUTH_PATHS` (404): se llaman solo desde el
  servidor, con límite de intentos y aviso por correo. No hay códigos por correo ni SMS.
- **Intentos:** 5 por ingreso (luego hay que escribir otra vez la contraseña); 10 códigos malos
  seguidos bloquean el segundo paso de esa cuenta 15 minutos; además 20 por IP cada 10 minutos
  (`customRules`) y los límites `clave`/`verificacion` en las acciones.
- No se ofrece "confiar en este dispositivo".
- Escanear el QR sin escribir el código no cambia nada: `verified` queda en false y se sigue
  entrando solo con la contraseña.

### 33.2 Quién lo tiene

| Rol | Segundo paso | Dónde |
|---|---|---|
| Administrador | **Obligatorio.** Sin él, `requireRole` envía a `/segundo-paso` y `getAuthorizedSession` devuelve `null`. No se puede desactivar | `/segundo-paso` (solo activar o cerrar sesión), después Mi perfil |
| Staff | Opcional: activar, desactivar con la contraseña, códigos nuevos | `/staff/perfil` |
| Visitante | No existe | — |

- Regla única: `lib/auth/two-factor-policy.ts` (`TWO_FACTOR_REQUIRED_ROLES`, `needsTwoFactorSetup`).
  Para hacerlo obligatorio también para staff basta agregar `"staff"` a esa lista.
- Si un staff pasa a administrador, en su siguiente paso por el panel se le pide activarlo.
- `/segundo-paso` está en `MAINTENANCE_ALLOWED` (`layout-shell.tsx`): con el sitio en
  mantenimiento el administrador tiene que poder activarlo para llegar a `/admin`.
- `/admin/usuarios` muestra "Segundo paso activo / Sin segundo paso" para staff y
  administradores.

### 33.3 Si se pierde el celular

| Quién | Qué hacer |
|---|---|
| Cualquiera con sus códigos de respaldo | En el ingreso, "No tengo el celular: usar un código de respaldo". Luego, en Mi perfil, crear códigos nuevos o (staff) desactivarlo y volver a activarlo con el celular nuevo |
| Staff sin códigos | Un administrador usa "Quitar segundo paso" en `/admin/usuarios` (`removeUserTwoFactorAction`): borra la clave, cierra sus sesiones y le avisa por correo |
| Administrador sin códigos | Nadie puede hacerlo desde el panel (a propósito). En este equipo: `pnpm auth:quitar-segundo-paso correo@ejemplo.com` (`scripts/two-factor-reset.ts`, usa `DATABASE_URL` de `.env.local`). Al entrar, `/segundo-paso` le pide activarlo con el celular nuevo |

Mi perfil avisa en rojo cuando quedan 3 códigos de respaldo o menos.

### 33.4 Archivos

| Archivo | Para qué |
|---|---|
| `lib/auth/two-factor-policy.ts` | Reglas puras: roles, formato de códigos, URI y clave manual |
| `lib/auth/two-factor.ts` | `startSetup`, `confirmSetup`, `disableWithPassword`, `renewBackupCodes`, `getTwoFactorStatus`, `removeTwoFactor`. Sin permisos: los revisan las acciones |
| `lib/auth/two-factor-actions.ts` | Server Actions de la propia cuenta (`getTeamSession`) |
| `lib/auth/user-actions.ts` | `removeUserTwoFactorAction` (administrador → staff) |
| `components/auth/two-factor-setup.tsx`, `backup-codes-list.tsx`, `required-two-factor-setup.tsx`, `two-factor-step.tsx` | Pantallas de activar, códigos de respaldo e ingreso |
| `components/panel/two-factor-section.tsx` | Sección "Segundo paso de ingreso" de Mi perfil |
| `app/[locale]/segundo-paso/page.tsx` | Página obligatoria para administradores (`requireTwoFactorSetup`) |
| `scripts/two-factor-reset.ts` | Quitarlo desde este equipo |
| `tests/auth/two-factor.test.ts` | 17 pruebas con la configuración real y códigos calculados como la app |

Textos: `TwoFactor.*`, `Panel.users.twoFactor.*` y `Meta.twoFactorTitle`. Avisos por correo
nuevos en `security-template.ts`: `two_factor_enabled`, `two_factor_disabled` (ofrece poner una
contraseña nueva: quien lo desactivó conocía la contraseña), `two_factor_removed` y
`backup_codes_renewed`. `/segundo-paso` está en `PRIVATE_PATHS`, `NOT_IN_SITEMAP` y en las rutas
que `proxy.ts` exige con sesión.

### 33.5 Datos

- Migración `0044_segundo_paso`: tabla `two_factor` (con `.enableRLS()`) y
  `user.two_factor_enabled` (false por defecto).
- **Orden al publicar: primero la migración, después el código.** Better Auth lee todas las
  columnas de `user`: con el código nuevo y sin la columna, **nadie puede iniciar sesión** (igual
  que la 0039). El código anterior funciona con la columna ya creada.
- Dependencia nueva: `uqr` (dibuja el QR en el servidor, sin dependencias propias). El QR llega
  como `<img src="data:image/svg+xml…">`: no se inserta HTML del servidor en la página.

### 33.6 Cuidado con `BETTER_AUTH_SECRET`

La clave de la app y los códigos de respaldo se guardan cifrados con `BETTER_AUTH_SECRET`. Si se
cambia ese valor, **ningún segundo paso sirve** y el administrador queda por fuera hasta correr
`pnpm auth:quitar-segundo-paso`. Antes de cambiarlo (por ejemplo, por una filtración), quitar el
segundo paso de las cuentas y volver a activarlo después.

### 33.7 Publicación

**Hecho** (confirmado por el dueño el 2026-12-08): la `0044_segundo_paso` está en Neon, el código
está publicado y el administrador activó el segundo paso. Si se activa en otra cuenta: entrar,
el sitio lleva a `/segundo-paso`; activar con Google Authenticator, guardar los códigos de
respaldo **fuera del celular** (gestor de contraseñas o impresos), y cerrar sesión y volver a
entrar para ver que pide el código.

### 33.8 Comprobado

- `pnpm lint`, `tsc --noEmit`, `pnpm check:i18n`, `pnpm test` (289 pruebas, 17 nuevas) y
  `pnpm build`.
- La migración en Neon (2026-12-07): tabla `two_factor` y columna `user.two_factor_enabled`.
- **No comprobado:** las pantallas en el navegador y la app real escaneando el QR.

### 33.9 PENDIENTE: cambiar de teléfono sin el comando (pedido por el usuario el 2026-12-07)

**No empezar sin que el usuario lo pida.**

**El hueco.** Un administrador no puede desactivar el segundo paso (33.2), y no hay otra forma de
ligar un teléfono nuevo desde el sitio. Si cambia o pierde el teléfono y Google Authenticator no
tenía la sincronización con la cuenta de Google activa, **tiene que usar
`pnpm auth:quitar-segundo-paso` en el equipo de desarrollo**, aunque todavía tenga sus códigos de
respaldo. Si ese equipo no está a mano, solo puede entrar gastando un código de respaldo en cada
ingreso hasta que alguien corra el comando. El staff no tiene el problema: puede desactivarlo y
volver a activarlo en Mi perfil.

**Mientras tanto (decirlo al administrador):** activar la sincronización de Google Authenticator
(el ícono de la nube arriba en la app) y proteger esa cuenta de Google con su propia verificación
en dos pasos; al cambiar de teléfono sin perder el viejo, usar "Transferir cuentas" de la app.

**Qué construir.** Un botón "Cambiar de teléfono" en la sección "Segundo paso de ingreso" de Mi
perfil (`components/panel/two-factor-section.tsx`), para administradores y staff:

1. Pide la **contraseña** y **un código actual**: el de la app vieja o uno de respaldo. Sin el
   código, una sesión robada podría cambiar el teléfono y quedarse con la cuenta.
2. Muestra un QR y una clave nuevos y pide el primer código del teléfono nuevo.
3. Solo con ese código correcto se cambia la clave; la vieja deja de servir en ese momento. Si se
   abandona a mitad de camino, la clave vieja sigue funcionando.
4. Crea 10 códigos de respaldo nuevos (los viejos dejan de servir), cierra las otras sesiones y
   envía un aviso por correo (`two_factor_phone_changed`, en los dos idiomas).

**Cómo hacerlo sin romper el plugin.** `auth.api.enableTwoFactor` responde
`TOTP_ALREADY_ENABLED` si la fila de `two_factor` está verificada, así que no sirve tal cual.
Opciones, de mejor a peor:
- Guardar la clave nueva aparte (columna `pending_secret` cifrada con `symmetricEncrypt` de
  `better-auth/crypto` y la misma clave que usa el plugin) y, al confirmar, copiarla a `secret`.
  Hay que comprobar el código del teléfono nuevo con la misma función del plugin (TOTP SHA-1, 6
  números, 30 s, ventana ±1) y revisar que `getTwoFactorStatus` y el ingreso no lean
  `pending_secret`.
- Hacer `removeTwoFactor` + `enableTwoFactor` + `verifyTOTP` seguidos: más simple, pero si se
  abandona a mitad de camino la cuenta queda sin segundo paso. Para un administrador eso lo
  manda a `/segundo-paso` en el siguiente paso por el panel, así que no queda desprotegido, pero
  sí pierde la clave vieja antes de tener la nueva.
- Comprobar el código actual con `auth.api.verifyTOTP`/`verifyBackupCode` **con la sesión
  abierta**: con sesión, el plugin no cuenta los intentos (33.1), así que la Server Action debe
  limitarlos (`isRateLimited("verificacion", …, { includeTeam: true })`).

**Pruebas que debe traer** (en `tests/auth/two-factor.test.ts`): sin código actual no cambia;
con un código de respaldo sí, y ese código queda gastado; abandonar en el paso 2 deja la clave
vieja funcionando; después del cambio la clave vieja no abre sesión y la nueva sí; las otras
sesiones se cierran.

---

## 34. Ingreso con Google (2026-12-07)

Pedido por el usuario el 2026-12-07: la opción gratis, sencilla y segura. Se eligió **Google sobre
el Better Auth que ya existía**, no Neon Auth (Managed Better Auth): ese servicio no admite hooks
ni plugins propios (cierre de cuenta, límite de intentos en Neon, rutas cerradas, segundo paso) y
habría que migrar los usuarios a otro esquema. Google no cobra por los permisos básicos y en Neon
solo suma unas filas por usuario.

### 34.1 Cómo funciona

```
Registro (register-form.tsx), con la casilla de datos marcada
   startGoogleSignUp (lib/auth/actions.ts)   consentInsert("registro", <uuid>) + cookie httpOnly
                                             elh_google_consent (10 min, path /api/auth)
   signIn.social({ provider: "google", requestSignUp: true })
      → Google → /api/auth/callback/google
         user.create.before   exige correo confirmado por Google y el consentimiento
                              reciente y sin usar; no guarda la foto
         user.create.after    el consentimiento pasa al user.id; claimVerifiedEmail
Ingreso (login-form.tsx)
   signIn.social({ provider: "google" })     sin requestSignUp: NUNCA crea cuentas
      → error signup_disabled si no hay cuenta con ese correo
Errores → la página vuelve con ?error=<código> (login o registro) y GoogleSignInButton lo explica
```

- `socialProviders.google` en `lib/auth/create-auth.ts` con `disableImplicitSignUp`,
  `disableIdTokenSignIn` (sin One Tap: solo el viaje a Google) y `prompt: "select_account"`.
- Los hooks solo actúan en `/callback/:id` (`isOAuthCallback`); los formularios y
  `/admin/usuarios` crean cuentas por otras rutas y no cambian.
- `/sign-in/social` salió de `DISABLED_AUTH_PATHS`. Vincular y desvincular desde una sesión
  (`link-social`, `unlink-account`) siguen cerradas.
- `onAPIError.errorURL` es `/login` (sin idioma: `proxy.ts` lo agrega y conserva `?error=`), para
  los errores que llegan antes de saber de qué formulario venía.

### 34.2 Reglas de seguridad

| Caso | Resultado | Dónde |
|---|---|---|
| Administrador o staff | `GOOGLE_TEAM_ACCOUNT`: Google se saltaría el segundo paso (sección 33) | `account.create.before` y `session.create.before` (`rejectTeamAccount`) |
| Visitante que luego pasa a staff | Igual: se revisa en cada ingreso | `session.create.before` |
| Cuenta con correo **sin verificar** | `account_not_linked`: Better Auth no la une (`requireLocalEmailVerified`, por defecto). Su dueño entra con la contraseña o la recupera con el código | Better Auth |
| Correo que Google no confirmó | `GOOGLE_EMAIL_NOT_VERIFIED` | `user.create.before` |
| Cuenta nueva sin consentimiento, vencido, inventado o ya usado | `GOOGLE_CONSENT_REQUIRED` | `user.create.before` |
| Cuenta bloqueada (`banned`) | `BANNED_USER` (plugin `admin`) | Better Auth |
| Cuenta cerrada hace más de 30 días | Igual que con contraseña | `session.create.before` |

- **No se guardan tokens de Google** (`NO_PROVIDER_TOKENS` en `account.create/update`): el sitio no
  llama a las APIs de Google. Tampoco la foto (`user.image` queda vacío).
- Límite de intentos: `/sign-in/*` (20 cada 10 min por IP) y `registro` en `startGoogleSignUp`.

### 34.3 Cuentas sin contraseña

Quien se registra con Google no tiene contraseña (`hasPassword`, `lib/auth/password-status.ts`).

- Mi perfil muestra "Crear contraseña" en lugar de "Cambiar contraseña" (`NoPasswordSection` en
  `security-panel.tsx`).
- `/recuperar-contrasena` deja entrar con sesión **solo** a esas cuentas, con el correo ya
  escrito. El código de la sección 27.1 crea la contraseña (`setPassword` crea la fila
  `credential`) y cierra todas las sesiones.
- Cerrar la cuenta pide la contraseña: la sección explica que primero hay que crearla y el botón
  queda desactivado.

### 34.4 Configuración (Google Cloud, proyecto `web-el-higueron`)

- Pantalla de consentimiento publicada, público externo, permisos `openid`, `userinfo.email` y
  `userinfo.profile` (sin revisión de Google). Sin logo: subirlo exige verificar la marca.
- **Dos clientes OAuth:** "producción" (solo `https://elhigueron.xyz` y
  `https://www.elhigueron.xyz`, redirección `https://elhigueron.xyz/api/auth/callback/google`)
  y "desarrollo" (solo `http://localhost:3000`).
- Variables `GOOGLE_LOGIN_CLIENT_ID` y `GOOGLE_LOGIN_CLIENT_SECRET` (`googleCredentialsFrom`):
  las de desarrollo en `.env.local`, las de producción en Vercel (Production, secreto
  *Sensitive*). Sin las dos no aparece el botón. **No** confundir con `GOOGLE_OAUTH_*` (Calendar).
- Las vistas previas de Vercel (`*.vercel.app`) no pueden usar Google: su dirección cambia.
- La redirección usa `BETTER_AUTH_URL`. Si `www.elhigueron.xyz` no redirige al dominio sin
  `www`, quien empiece en `www` vuelve a otro dominio y el ingreso falla: revisarlo en Vercel.

### 34.5 Privacidad

`LegalPages.privacy` (ES/EN) dice qué entrega Google y qué no se guarda, y Google aparece en
proveedores. `PRIVACY_POLICY_VERSION` pasó a `2026-12-07.1`.

### 34.6 Archivos

| Archivo | Para qué |
|---|---|
| `lib/auth/google-sign-in.ts` | Reglas: credenciales, cookie, consentimiento, rol, `hasPassword`, códigos de error |
| `lib/auth/create-auth.ts` | Proveedor y hooks (`user`, `account`, `session`) |
| `lib/auth/actions.ts` | `startGoogleSignUp` |
| `lib/auth/password-status.ts` | `accountHasPassword` para las páginas |
| `components/auth/google-sign-in-button.tsx` | Botón, línea "o" y textos de error (`GoogleSignIn.*`) |
| `tests/auth/google.test.ts` | 15 pruebas del viaje completo con Google simulado |

### 34.7 Comprobado

- `pnpm lint`, `tsc --noEmit`, `pnpm check:i18n`, `pnpm test` (305 pruebas, 15 nuevas) y
  `pnpm build`.
- **No comprobado:** el ingreso real con Google (local y en `elhigueron.xyz`) ni las pantallas en
  el navegador.

---

## 35. Verificación del teléfono por WhatsApp, revisada por el equipo (2026-12-08/09, migraciones 0047, 0048 y 0050)

Cierra el riesgo de 24.13 (tarea 1): quien se registraba con el teléfono de otra persona veía sus
reservas y publicaciones en `/cuenta`. Un teléfono solo cuenta cuando el equipo lo verifica.

> **Historia.** El 2026-12-08 se hizo con la API de WhatsApp de Meta y el mismo día se quitó: Meta no
> deja conectar el número que ya está en la app WhatsApp Business sin un intermediario, y pasarlo a
> la API obligaba a borrar la cuenta del celular. Se borraron el webhook, `lib/whatsapp/*`, las
> variables `WHATSAPP_*`, `lib/auth/phone-confirm.ts` y `lib/auth/phone-availability.ts`. El
> 2026-12-09 el usuario eligió la **revisión manual**: la persona envía el código por WhatsApp y
> alguien del equipo (administrador o staff) lo compara en el panel. No hay que esperar a Meta.

### 35.1 Cómo funciona

```
Persona (sitio)                    Persona (su WhatsApp)               Equipo (panel)
pide verificar → código AB23CD
ve el código + wa.me + QR   ───►   "Verifico mi número en El
"Estamos verificando tu número"     Higuerón. Código: AB23CD"  ───►   /admin|staff/verificaciones
(no tiene que esperar en la página)                                    compara número + código
                                                                       "Verificado" o "Rechazar"
                                   ◄─── el panel abre wa.me con  ◄───  "Envía este mensaje"
                                        la respuesta ya escrita
```

- Lo que prueba el número es **el remitente del mensaje**, y lo comprueba una persona: el panel
  muestra número y código de cada solicitud y el chat de WhatsApp del negocio muestra quién lo envió.
- Código: 6 caracteres de `PHONE_CODE_ALPHABET` (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`, sin 0/O ni
  1/I/L), con `crypto.randomInt`. Se guarda legible (el equipo lo tiene que ver). Al escribirlo no
  importan mayúsculas, espacios ni guiones (`normalizePhoneCode`).
- **No vence y no hay límite de intentos** (decisión del usuario, 2026-12-09). En su lugar: **una
  sola solicitud pendiente por número** (índice único parcial `phone_verification_pending_idx`) y
  una por cuenta. Mientras está pendiente, la persona no puede pedir otra: `/cuenta` y Mi perfil
  dicen "Estamos verificando tu número" y vuelven a mostrar el mismo código.
- Las respuestas del equipo (`lib/auth/phone-review-messages.ts`, es/en según el idioma con que se
  pidió) nombran a la persona y el número, y dicen "si no fuiste tú, avísanos". La de recuperar
  contraseña dice además que no la comparta con nadie.

### 35.2 Usos (`PhoneRequestPurpose`)

| Uso | Quién lo pide | Qué pasa al verificar |
|---|---|---|
| `registro` | Formulario de registro (`registerWithEmailOrPhone` → `registerPhoneAccount`) | La cuenta ya existía (se creó al registrarse, con el teléfono sin verificar y correo técnico `phone-<dígitos>@…`; la página inicia sesión). Marca `phoneNumberVerified` y `claimVerifiedPhone` |
| `cuenta` | "Verificar mi número" / "Pedir otra verificación" en `/cuenta` o Mi perfil (`requestAccountPhoneCode`) | Igual que `registro`, para el teléfono que ya tiene la cuenta (rechazado antes, o de antes del 2026-12-08) |
| `perfil` | Teléfono nuevo en Mi perfil (`updateMyProfileAction` → `phone_review_required`) | Guarda el teléfono nuevo como verificado (la cuenta sigue con el anterior hasta entonces); el correo técnico lo sigue. Guarda en la solicitud el teléfono anterior (`previous_phone`) para poder revertir. Aviso de seguridad `login_changed` al correo comprobado |
| `recuperar` | "Olvidé mi contraseña" con un celular (`requestPhoneRecovery`) | No cambia nada: habilita el cambio. La persona vuelve con celular + código + contraseña nueva (`confirmPhoneRecovery` → `recoverPasswordByPhone`) **dentro de 48 h** desde la verificación, una sola vez. Cierra sesiones y deja el teléfono verificado |

- `recuperar` responde igual exista o no la cuenta (no revela qué números tienen cuenta): sin cuenta
  la solicitud se crea con `user_id` nulo y en el panel sale "Sin cuenta", solo se puede rechazar y
  no propone mensaje.
- `recuperar` no sirve para una cuenta con correo comprobado y teléfono sin comprobar
  (`canRecoverByPhone`): probar el teléfono no entrega la cuenta de otra persona.

### 35.3 Lo que hace el equipo (panel "Verificaciones")

- Páginas `app/[locale]/admin/verificaciones` y `app/[locale]/staff/verificaciones`, componente
  `components/admin/phone-verifications-panel.tsx`. En el menú, "Verificaciones (N)" con las
  pendientes (`getPendingPhoneReviews`, en los dos layouts).
- **Pendientes** (las más viejas primero): nombre, uso, número y código grandes, fecha.
  - **Verificado** → confirma "llegó desde {número} con el código {código}" →
    `verifyPhoneRequestAction` aplica el uso y cierra la solicitud → el panel abre "Envía este
    mensaje" con el texto y el botón de WhatsApp al número de la persona.
  - **Rechazar** → motivo (`code_mismatch`, `other_number`, `no_message`, `other` con nota
    obligatoria) → `rejectPhoneRequestAction`. La persona ve "No pudimos verificar…" y puede pedir
    otra. También propone un mensaje (salvo sin cuenta).
- **Últimas decisiones** (100): quién decidió y cuándo, motivo, "Mensaje" para volver a abrir la
  respuesta y **Revertir** en las verificadas.
- **Revertir** ("no fui yo", con motivo obligatorio) → `revertPhoneRequestAction`, primero marca la
  solicitud `reverted` (atómico) y luego `revertVerifiedRequest`:
  - `registro`/`cuenta`: la cuenta pierde el teléfono, su correo técnico cambia
    (`phone-released-<id>`), se cierran **todas** sus sesiones y los contactos de ese teléfono se
    desvinculan. El número queda libre para su dueño.
  - `perfil`: lo mismo, y vuelve el teléfono anterior (con su estado de verificación) si nadie lo
    tomó.
  - `recuperar` sin usar: el código deja de servir. **Ya usado**: la cuenta queda bloqueada
    (`banned`, motivo `phone_recovery_reverted`) y sin sesiones, hasta que un administrador hable con
    su dueño (Usuarios → desbloquear).
- Reglas: solo administrador y staff (`getModeratorSession`); nadie decide una solicitud de su
  propia cuenta (`own_request`); dos personas a la vez → la segunda recibe `decided`. Si la cuenta o
  su número cambiaron desde la solicitud, verificar responde `gone` y hay que rechazarla.

### 35.4 Quién se queda con un número

- Un teléfono que una cuenta de **visitante** escribió sin comprobar pasa a quien lo verifique en
  Mi perfil (`isPhoneFree`; la otra cuenta lo pierde con `removePhone`).
- En el **registro**, en cambio, cualquier cuenta con ese número lo bloquea (`taken`): la cuenta se
  crea antes de verificar, así que no se le puede quitar el número a otra. Si el dueño real no puede
  registrarse, escribe por WhatsApp y el equipo lo resuelve (Usuarios). Limitación conocida.
- Un teléfono ya verificado, o de staff/administrador, nunca se quita.

### 35.5 Modelo de datos

- **`phone_verification`** (0050): `id`, `user_id` (nulo en recuperar sin cuenta; cascade),
  `purpose`, `phone` (E.164), `code`, `locale`, `status` (`pending` | `verified` | `rejected` |
  `reverted`), `previous_phone`, `previous_phone_verified`, `reviewed_by`/`reviewed_at`,
  `reject_reason`, `note`, `reverted_by`/`reverted_at`, `revert_reason`, `password_changed_at`
  (recuperar ya usado), `created_at`. Índices: estado+fecha, cuenta+fecha, teléfono+uso y el único
  parcial de pendientes. RLS con `appUserAccess()`. No se borra: es el historial de quién verificó
  qué.
- **`contact_verification`** vuelve a ser solo de correo: 0050 borra sus filas `channel = 'phone'`
  y las columnas `confirmed_at` y `payload` (0047) y el índice `contact_verification_token_idx`.
  0048 ya había borrado `whatsapp_user_id`.
- `/cuenta` (`userContactIdsQuery`) cuenta un contacto de teléfono solo con `phoneVerified`.

### 35.6 Archivos

| Archivo | Para qué |
|---|---|
| `lib/auth/phone-code-format.ts` | Alfabeto, `normalizePhoneCode` y texto del mensaje (puro) |
| `lib/auth/phone-codes.ts` | Filas de `phone_verification`: crear, cerrar, revertir, gastar recuperación, listar, contar |
| `lib/auth/phone-verification.ts` | Qué hace cada decisión: `registerPhoneAccount`, `requestAccountPhone`, `requestProfilePhone`, `applyVerifiedRequest`, `revertVerifiedRequest`, `recoverPasswordByPhone` |
| `lib/auth/phone-review-messages.ts` | Respuestas del equipo y enlace wa.me al número de la persona (puro) |
| `lib/auth/phone-review-actions.ts` | Server Actions del equipo: verificar, rechazar, revertir |
| `lib/auth/phone-actions.ts` | Server Actions de la persona: pedir verificación, recuperar contraseña |
| `lib/auth/phone-notice.ts` | Estado del teléfono para `/cuenta` y Mi perfil (pendiente, rechazado, sin verificar) |
| `lib/auth/phone-review-count.ts` | Pendientes del menú y lista del panel con el mensaje para reenviar |
| `lib/auth/phone-code-view.ts` | Código + enlace wa.me al negocio (`whatsappUrl`) + QR |
| `components/auth/phone-code-card.tsx` | Tarjeta con el código (textos `WhatsAppCode.*`) |
| `components/cuenta/phone-verification-notice.tsx` | Aviso de `/cuenta` y Mi perfil (textos `Cuenta.phone.*`) |
| `components/admin/phone-verifications-panel.tsx` | Panel del equipo (textos `Panel.verifications.*`) |
| `tests/auth/phone-codes.test.ts` | Registro, verificar, rechazar, revertir, perfil, recuperar (48 h, una vez), panel |

### 35.7 Seguridad

- Toda la prueba es la comparación que hace una persona del equipo. El texto de confirmar lo
  recuerda ("llegó desde {número} con el código {código}").
- **Solo cuentas de visitantes** pueden recuperar por teléfono, y **solo un administrador aprueba**
  una recuperación (revisión 2026-12-12, sección 37.1). Las solicitudes pendientes vencen a los 7 días (37.7) y, sin límite de intentos, adivinar no sirve: el código no se escribe en ninguna parte
  hasta que el equipo lo verifica, y para recuperar hace falta además el número y la ventana de 48 h.
  `confirmPhoneRecovery` tiene su límite (`verificacion`) antes de mirar el código.
- Un código pendiente lo ve solo su cuenta (en `/cuenta`) o quien lo pidió (recuperar), y el equipo.
- Nunca se registran números ni códigos en los logs.
- Riesgo que queda: engaño (alguien convence al dueño de enviar el mensaje). Por eso cada respuesta
  dice "si no fuiste tú, avísanos" y existe Revertir.

### 35.8 Para publicar

1. `pnpm db:backup`. **Hecho el 2026-12-09** (`higueron-2026-12-09T15-17-00-048Z.bak`).
2. `pnpm db:migrate` (0048, 0049 de la sección 27.3 y 0050). **Hecho el 2026-12-09**: Neon tiene 51
   migraciones, 37 tablas del sitio con su política `app_user_todo`, y `app_user` lee
   `phone_verification` y `session_label`. No había filas de teléfono en `contact_verification`, y
   las columnas quitadas estaban vacías.
3. Publicar. Las reservas hechas con teléfonos sin verificar dejan de verse en `/cuenta` hasta que
   su dueño pida la verificación.
4. Contarle al equipo que revise "Verificaciones" con el chat de WhatsApp del negocio abierto.

### 35.9 Propuestas

- Dejar cancelar reservas (27.4) y borrar lo hecho con teléfono al cerrar la cuenta (27.5) cuando
  el teléfono está verificado. Hoy siguen siendo solo por correo.
- Aviso por correo al equipo cuando entra una solicitud, si las pendientes se acumulan.
- Si algún día se conecta la API de WhatsApp, `applyVerifiedRequest` es el punto donde enchufarla.

### 35.10 Comprobado (2026-12-09)

- `tsc --noEmit`, `pnpm lint`, `pnpm check:i18n`, `pnpm test` (331, 18 de este flujo) y `pnpm build`.
- Migración 0050 aplicada en Neon el 2026-12-09 (35.8).
- **No comprobado:** las pantallas en el navegador.

## 36. Documentos legales y chatbot al día (2026-12-09)

Pedido por el usuario el 2026-12-09: revisar los cambios recientes del sitio, llevarlos con los
documentos legales al chatbot y poner a los cuatro documentos la fecha del 9 de diciembre.

### 36.1 Revisión de los cambios recientes

Se contrastaron las secciones 25 (códigos de correo), 27 (contraseña, sesiones, cancelar, cerrar la
cuenta), 32 (límites de reserva y carpas), 33 (segundo paso), 34 (Google) y 35 (teléfono) con los
textos públicos. Lo que no cuadraba:

| Hallazgo | Corrección |
| --- | --- |
| La política de privacidad decía "porque el teléfono no se verifica" al cerrar la cuenta | Ahora dice que lo hecho solo con teléfono no se borra al cerrar la cuenta, aunque esté verificado (sigue siendo así: 27.5 y 35.9) |
| La política de privacidad no describía la verificación del teléfono ni el historial `phone_verification` | Nuevo punto "Verificación del teléfono" en "Datos y finalidades" |
| WhatsApp no estaba entre los proveedores | Nuevo punto: los mensajes, incluido el código, se tratan según las condiciones de WhatsApp; el sitio no se conecta a WhatsApp y el código lo revisa una persona. **Sin nombrar a Meta**, por decisión del usuario (2026-12-09): el sitio no usa ningún servicio de Meta. No volver a nombrarla sin que el usuario lo pida |
| La cookie `elh_google_consent` (registro con Google, 10 min, `httpOnly`, `path=/api/auth`) no estaba en la política de cookies | Agregada en "Tecnologías propias" |
| 24.13 seguía mostrando la tarea 1 (teléfono) aunque estaba hecha | Quitada de la tabla |
| La memoria del chatbot prometía recorridos al Páramo de Cruz Verde | Reemplazado por la recomendación de caminatas (26.13, regla 3) |

Los textos de las pantallas de teléfono (`WhatsAppCode.*`, `Cuenta.phone.*`,
`RecoverPassword.*`) sí coinciden con la sección 35. Las pantallas no se probaron en el navegador:
el sitio local usa la base real de Neon y probar el registro crearía cuentas y solicitudes reales.

### 36.2 Documentos legales

- Fecha "Última actualización: 9 de diciembre de 2026" en privacidad, términos, cookies (desde
  el 2026-12-15 tiene fecha propia: la elección sobre contenido externo vence) y reembolsos, y en la fecha común de respaldo (`LegalPages.common.updated`), en ES y EN.
- La política de privacidad entra en vigencia el 9 de diciembre de 2026 y
  `PRIVACY_POLICY_VERSION` pasó a `2026-12-09.1` (se agregó un tratamiento: el historial de
  verificación del teléfono). Las autorizaciones nuevas, incluidas las del chat, se guardan con esa
  versión; las anteriores no cambian.
- Términos y reembolsos solo cambiaron de fecha: su contenido ya coincidía con el sitio. Siguen
  diciendo que solo se cancela desde la cuenta con correo confirmado (27.4).

### 36.3 Chatbot

- `public/Memoria_Camping_El_Higueron*.md` (los dos están en español), sección nueva "Reservas, cuenta
  y documentos legales": enlaces a los cuatro documentos y datos del prestador; cómo funciona una
  solicitud de reserva; cancelaciones y reembolsos; cuenta (correo, teléfono por WhatsApp, Google,
  recuperar la contraseña, sesiones, cerrar la cuenta); resumen de privacidad, cookies y términos.
  Le pide al bot no dar asesoría legal sobre casos concretos.
- `contentRules` de `app/api/chat/route.ts` (ES/EN): regla corta con los enlaces y los datos clave,
  por si la memoria no carga.
- **Al cambiar un documento legal**, actualizar también esa sección de la memoria y la regla, con
  la fecha nueva. Ni `pnpm test` ni el build lo detectan.

### 36.4 Comprobado

- `pnpm check:i18n`, `pnpm lint`, `tsc --noEmit`, `pnpm test` y `pnpm build`.
- **No comprobado:** respuestas reales del chatbot (necesita la clave de OpenAI y gasta consultas)
  y las pantallas en el navegador.

## 37. Revisión de seguridad 2026-12-12: correcciones

Pedida por el usuario: una revisión como probador (sin tocar el sitio publicado) encontró hallazgos de gravedad alta, media y baja;
se corrigieron los de esta sección. Las pruebas nuevas están en `tests/auth/hardening.test.ts`
(con las secciones 38 y 39, la suite completa queda en 354).

### 37.1 Recuperar la contraseña por teléfono ya no entrega cuentas del equipo

- **Problema (comprobado con una prueba):** la solicitud de "olvidé mi contraseña" por teléfono es
  pública, y el equipo la aprobaba; solo se impedía aprobar la solicitud de la propia cuenta. Un
  staff podía pedir la recuperación con el teléfono de otra persona, aprobarla él mismo y poner la
  contraseña que quisiera.
- `canRecoverByPhone` (`lib/auth/phone-verification.ts`) exige `role = "visitante"`. El equipo
  restablece contraseñas con el administrador (`resetUserPasswordAction`).
- `verifyPhoneRequestAction`: una recuperación (`purpose = "recuperar"`) solo la aprueba un
  **administrador** (staff recibe `unauthorized`). Rechazarla sigue siendo posible para staff.
- Al aprobarla se avisa por correo al dueño de la cuenta (`phone_recovery_approved`, plantilla en
  `lib/email/security-template.ts`; ofrece poner una contraseña nueva).

### 37.2 Correos a direcciones que nadie probó

Los formularios aceptan cualquier correo. Antes, el sitio devolvía a esa dirección el nombre, el
texto y los enlaces escritos por quien llenó el formulario (sirve para engañar a un desconocido con
un correo del dominio del sitio).

- `visitorCopy` y `buildPostEmails` (`lib/email/templates.ts`): la copia de una publicación ya no
  repite el nombre, el texto, los enlaces ni los detalles libres; solo muestra datos de nuestros
  catálogos (urgencia, calificación, rutas). Dice "por seguridad, no repetimos tu texto".
- Confirmación de reserva al cliente: sin el nombre en el título y sin las notas.
- Confirmación al que responde: sin su texto ni su nombre.
- **El autor de la publicación ya no recibe la respuesta al enviarse, sino cuando el equipo la
  aprueba** (`sendReplyApprovedNotification`, `lib/email/reply-notifications.ts`). Se envía una vez:
  `updateReplyStatusAction` solo la dispara en el paso `pending → approved` (actualización atómica).
  El idioma de ese correo es el del sitio por defecto: la respuesta no guarda el idioma.
- El correo al equipo sigue trayendo todo el texto.

### 37.3 Roles de administrador

`updateUserAction` rechaza (`admin_role_locked`) cambiar el rol de un administrador desde el panel.
Antes se podía bajarlo a staff, restablecerle la contraseña o quitarle el segundo paso, y subirlo
de nuevo. Su rol se cambia solo por script. Bloquearlo (`banned`) sigue permitido.

### 37.4 Cambiar el correo o el teléfono pide la contraseña actual

`updateMyProfileAction` (`lib/auth/profile-actions.ts`) exige `password` cuando el correo o el
teléfono del formulario difieren de los de la cuenta (`password_required`, `invalid_password`).
Cuenta en el límite `clave` (también para el equipo). `checkAccountPassword`
(`lib/auth/password-recovery.ts`) devuelve `ok`, `invalid` o `no_password`.
**Las cuentas sin contraseña (abiertas con Google) no pueden darla: para ellas se exige una sesión
reciente** (`session.createdAt` de hace 15 minutos o menos, `AppSession.session.createdAt`); si no,
`recent_login_required` ("cierra sesión y vuelve a entrar"). El correo nuevo sigue necesitando su código. El formulario (`components/panel/profile-panel.tsx`) muestra el
campo "Contraseña actual" (`Cuenta.perfil.currentPassword`, `passwordNote`).

### 37.5 Subidas a Cloudinary firmadas

- `lib/media/upload-signature.ts` (puro) y `lib/media/upload-actions.ts` (Server Action
  `signMediaUploadAction`): firman cada subida con `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET`
  (las mismas que ya usa el borrado), con `timestamp`, `upload_preset` y `allowed_formats`
  (`jpg,jpeg,png,webp,mp4,mov`) y `tags` (`sin-publicar-AAAA-MM-DD`, ver 37.12). Límite `subida_media` (40 por hora por IP).
- `components/muro/media-uploader.tsx` pide la firma antes de cada archivo.
- **Si el servidor no tiene la clave y el secreto, la firma vuelve `null` y el formulario sube sin
  firma, como antes** (para no romper el sitio). La protección solo vale cuando el preset está en
  modo **Signed** en Cloudinary: ver pendientes (37.14).

### 37.6 Saber si una cuenta existe

- Registro con correo (`registerWithEmailOrPhone`): si el correo ya tiene cuenta, la respuesta es
  igual a la de un correo nuevo (`ok`, pasa al paso del código) y en su lugar se manda al dueño el
  aviso `email_in_use` ("alguien intentó registrarse; inicia sesión o recupera la contraseña").
  Se espera a que el correo salga (`sendSecurityNoticeNow`) para que ambas respuestas tarden parecido.
  No existe ningún código, así que confirmar falla con "código inválido".
- Cambio de correo en el perfil (`saveProfile`): si el correo ya es de otra cuenta, la respuesta es la
  misma que con un correo libre (`code_required`, "te enviamos un código"), con el límite
  `codigo_correo`, y el dueño recibe el aviso `email_in_use`. No existe ningún código: confirmar falla.
- **Sigue sin cubrir:** el registro con teléfono (`taken`/`pending`). Un teléfono se registra en el
  acto (la página inicia sesión enseguida y ese inicio de sesión delataría la cuenta), así que
  ocultarlo exigiría un rediseño: crear la cuenta solo cuando el equipo verifique el número y
  guardar mientras tanto el nombre y el hash de la contraseña en `phone_verification`. Decisión del
  dueño del sitio.

### 37.7 Ocupar el teléfono de otro y adivinar contraseñas desde muchas IP

- **Teléfono:** `releaseUnprovedPhone` (`lib/auth/phone-verification.ts`). Cuando el equipo rechaza
  una solicitud `registro` o `cuenta` con el motivo "otro número" o "no llegó mensaje", la cuenta
  pierde ese teléfono (su correo técnico se libera y se cierran sus sesiones) y su dueño real puede
  registrarlo. No toca cuentas del equipo, teléfonos verificados ni los motivos "el código no
  coincide" y "otro" (errores de quien sí es dueño).
- **Contraseñas:** `hooks.before` en `lib/auth/create-auth.ts` cuenta los intentos de
  `/sign-in/email` y `/sign-in/phone-number` **por cuenta** (10 cada 15 minutos,
  `ACCOUNT_SIGN_IN_LIMIT`), además del límite por IP de Better Auth. Solo cuenta lo que llega por
  HTTP: las comprobaciones que hace el propio servidor tienen sus límites (`codigo_correo`,
  `verificacion`). Contrapartida: quien conozca un correo puede bloquear el ingreso a esa cuenta
  hasta 15 minutos (la contraseña sigue segura). Decisión aprobada por el dueño del sitio; al bloquearse
queda una alerta en el panel (sección 39). El contador cuenta todos los intentos del formulario, buenos
o malos. Si el contador falla, el ingreso continúa (igual
  que el límite por IP).

### 37.8 Solicitudes de teléfono que nadie revisa

- **Vencimiento:** `expirePendingPhoneRequests` (`lib/auth/phone-codes.ts`), llamado por el cron
  `reservation-sync`, cierra como rechazadas (motivo `no_message`, nota `expired`, sin revisor) las
  solicitudes pendientes de más de 7 días (`PENDING_REQUEST_DAYS`) y llama a `releaseUnprovedPhone`
  para las `registro`/`cuenta`. Así un número ajeno no queda pegado a una cuenta para siempre.

### 37.9 Rutas de Better Auth que el sitio no usa

`DISABLED_AUTH_PATHS` y `DISABLED_PARAM_PATHS` (`lib/auth/create-auth.ts`) cierran con 404
`/update-session`, `/list-accounts`, `/account-info`, `/get-access-token`, `/refresh-token` y
`/reset-password/:token` (esta última con una comprobación en `hooks.before`, porque
`disabledPaths` no entiende rutas con parámetros). El cliente del sitio solo usa `signIn.email`,
`signIn.phoneNumber`, `signIn.social`, `signOut`, `useSession` (`/get-session`), `twoFactor.verifyTotp`,
`twoFactor.verifyBackupCode` y el retorno de Google. Prueba: `tests/auth/hardening.test.ts`.
Si algún día se usa una de estas rutas, hay que quitarla de la lista.

### 37.10 Enlaces del anuncio

`lib/announcement/url.ts` (`normalizeAnnouncementLink`): el botón y la imagen del anuncio aceptan el
enlace completo, de este sitio o de otro (`https://…`; sin esquema se añade `https://`), o una ruta
del sitio (`/camping`). El botón admite además `mailto:` y `tel:`. Se rechazan `//…`, `javascript:`,
`data:` y demás esquemas, espacios de control, contraseñas en la URL y dominios sin punto. Si es
inválido, `saveAnnouncementAction` devuelve `invalid_cta_url` o `invalid_image_url` y no guarda.

### 37.11 Contacto de Comunidad bajo demanda

`getCommunityFeed` no trae `contactInfo`: el feed recibe `hasContact`. "Ver contacto"
(`components/comunidad/contact-reveal.tsx`) llama a `revealCommunityContactAction`
(`lib/comunidad/post-actions.ts`), que revisa que la publicación no esté oculta, tenga
consentimiento y siga abierta (`isContactVisible`), con el límite `contacto_comunidad` (30 por hora
por IP). Los contactos ya no viajan en los datos de la página.

### 37.12 Subidas que ninguna publicación usó

Cada subida firmada lleva la etiqueta `sin-publicar-AAAA-MM-DD`. `deleteOrphanMedia`
(`lib/media/orphan-cleanup.ts`), dentro del cron horario `reservation-sync` y solo a las 09:00 UTC,
lista con la Admin API de Cloudinary las etiquetas de hace 2 a 9 días y borra los archivos que no
aparecen en `media_urls` de `climb_post`, `camping_post` ni `boulder_post`. Máximo 50 borrados por
corrida; si falla la lectura de la base de datos no borra nada. **No se probó contra Cloudinary
real** (solo con `fetch` simulado): conviene revisar el primer día que `[media]` no registre errores.

### 37.13 Respuestas a publicaciones

El correo "respondieron tu publicación" al autor sale en español e inglés a la vez
(`buildReplyEmails`): las publicaciones no guardan el idioma de su autor y adivinarlo podía dejarlo
con un mensaje ilegible.

### 37.14 Pendientes (revisado 2026-12-15)

**Hecho:** Cloudinary con preset *Signed* y claves en Vercel (confirmado por el dueño); migraciones 0051 y 0052
aplicadas en Neon el 2026-12-12.

**Hallazgos de la revisión que ya se resolvieron** (secciones 41 a 43): reservas pendientes con vencimiento y
fecha máxima de anticipación (180 días, editable); `sessionId` del chat firmado por el servidor y tope de 500
mensajes al día; el tope de equipo por noche (43).

**Siguen abiertos:**
- Costo del chatbot: no hay `max_completion_tokens` en las llamadas (solo el tope diario). Un captcha (Turnstile)
  ayudaría aquí y en las reservas.
- `Content-Security-Policy` sin `script-src` (`next.config.mjs` solo pone reglas que no rompen el sitio; ver sección 24).
- Vistas previas de Vercel con la misma base que producción.
- Registro con teléfono: sigue revelando si un número está tomado o pendiente (37.6; decisión del dueño).
- Un número de intruso permanece hasta 7 días o hasta que el equipo rechace la solicitud (37.7;
  `expirePendingPhoneRequests` lo libera al vencer).
- No se probó en el navegador: el campo nuevo del perfil, la subida firmada ni los correos reales
  (la base local es la de Neon).

## 38. Idioma guardado en la cuenta (2026-12-12, migración 0051)

Antes el idioma elegido (ES/EN) vivía solo en la cookie `USER_LOCALE` del navegador. Ahora, con una
cuenta, también se guarda en ella, para abrir el sitio en el mismo idioma desde otro dispositivo.

- **Tabla `user_preference`** (`userId` PK con `ON DELETE CASCADE`, `locale`, `updatedAt`), con
  `appUserAccess()` y RLS. Es una tabla aparte y no una columna de `user` a propósito: Better Auth
  lee todas las columnas de `user`, y si la migración faltara, nadie podría iniciar sesión.
- **Acciones** (`lib/auth/locale-preference-actions.ts`): `getLocalePreferenceAction` y
  `saveLocalePreferenceAction` (solo `es`/`en`, solo la cuenta de la sesión, límite
  `preferencia_idioma`, 60 por hora por IP). Si la tabla no existe, devuelven `failed` y el sitio
  sigue con la cookie como antes.
- **Guardar al cambiar:** `useLocaleSwitch` (`components/language-switcher.tsx`) llama a
  `saveLocalePreferenceAction` si hay sesión, además de escribir la cookie.
- **Aplicar al iniciar sesión:** `components/locale-preference-sync.tsx`, montado en
  `app/[locale]/layout.tsx`, corre una vez por inicio de sesión y por pestaña (`sessionStorage`,
  clave `locale-synced-session` = id de la sesión). Si la cuenta tiene un idioma distinto al de la
  página, **gana el de la cuenta**: escribe la cookie y cambia de ruta. Si la cuenta no tiene
  ninguno, guarda el idioma actual. Por eso un enlace `/en/...` abierto con una sesión nueva puede
  pasar al idioma guardado.
- Pruebas: `tests/auth/locale-preference.test.ts` (tabla: una fila por cuenta y se borra con ella).
  No se probó en el navegador.

## 39. Alertas de seguridad en el panel (2026-12-12, migración 0052)

Cuando una cuenta llega al límite de 10 intentos de inicio de sesión en 15 minutos (37.7), los
administradores lo ven en el panel.

- **Tabla `security_alert`** (`id`, `kind` = `account_locked`, `userId` con `ON DELETE CASCADE`,
  `createdAt`, `readAt`), con `appUserAccess()` y RLS.
- **Dónde se crea:** `hooks.before` de `lib/auth/create-auth.ts`, cuando el contador dice que no, llama
  a `recordAccountLocked` (`lib/auth/security-alerts.ts`). Solo se registra si lo escrito en el
  formulario corresponde a una cuenta real (cualquiera puede escribir cualquier cosa) y una sola vez
  por bloqueo (no hay otra alerta de esa cuenta en los últimos 15 minutos). Si falla el guardado, el
  ingreso se rechaza igual.
- **Dónde se ve:** `/admin/errores`, bloque "Cuentas bloqueadas por intentos de ingreso"
  (`components/admin/security-alerts-card.tsx`): nombre, correo, teléfono, rol y hora, con "Marcar vista"
  y "Marcar todas". El menú muestra **Errores (N)** con las alertas sin ver (`app/[locale]/admin/layout.tsx`).
  Solo administradores (`markSecurityAlertsReadAction`). El cron borra las alertas de más de 90 días.
- Si la migración no está aplicada, la página y el menú siguen funcionando sin el bloque.
- Pruebas: `tests/auth/hardening.test.ts`.
- **Idioma de la cuenta (sección 38), decisiones aprobadas:** al iniciar sesión gana el idioma de la
  cuenta aunque el enlace esté en otro idioma, y cambiar el idioma desde el menú también cambia el guardado.

## 40. Rediseño de escalada, muro, boulder y fichas (2026-12-12)

Propuesta aprobada por el dueño (borrador interactivo, descartados E1, E4, E5, M4, M5). Aprobados:
`/escalada` E2 y E3; `/muro` M1, M2 y M3; `/boulder` B1, B2, B3 y B4; ficha de ruta R1 a R7; ficha de bloque P1 y P2.
**No hay tablas ni migraciones nuevas.** Todo sale de los catálogos que ya existían
(`lib/muro/routes.ts`, `lib/boulder/boulders.ts`) y de `messages/*.json`.

### 40.1 Una sola escala de dificultad (`lib/grades.ts`)
- Muro: hasta 5.10a → nivel 1 (Iniciación); 5.10b a 5.11d → 2 (Intermedio); 5.12 o más → 3
  (Avanzado). Boulder: V0–V1 → 1; V2–V5 → 2; V6 o más → 3. El dueño quitó "Muy avanzado" y "Élite" (2026-12-15).
  Lo que no es una dificultad ("Proyecto", "Por definir") es `project` ("En apertura": blanco con borde gris).
- Una ruta con dos líneas ("5.9 / 5.11b") toma el nivel de la más difícil (`routeLevel`); un bloque, el de su
  problema más difícil (`hardestLevel`).
- Colores: variables `--grade-1..3` y `--grade-project*` en `app/globals.css`, expuestas como `bg-grade-N`,
  `text-grade-N-fg`, `border-grade-N`. **Son los del topo del dueño** (pedido del 2026-12-15):
  amarillo = nivel 1, naranja = 2, rojo = 3, blanco = en apertura. Por eso 5.10a es
  nivel 1: en el topo es "nivel fácil". `lib/grades.test.ts` falla si un nivel y su línea del topo dejan de coincidir.
  El color nunca va solo: el chip
  repite el nivel con barras ▮ y un nombre oculto para lector de pantalla (`components/grades/grade-badge.tsx`,
  `GradeBadge`). Pruebas: `lib/grades.test.ts`.
- Única excepción: la 15 (5.9 / 5.11a) tiene la línea amarilla en el topo, pero su nivel es el de la parte más difícil
  (naranja). Los números junto al topo interactivo usan siempre el color de la foto (`topoLineColor`).

### 40.2 Piezas compartidas
- `components/guide/tech-sheet.tsx` (`TechSheet`): ficha técnica en `<dl>`; la usan rutas y bloques.
- `components/guide/number-strip.tsx` (`NumberStrip`): tira de números con el color de cada nivel, el actual en
  verde bosque, y tarjetas anterior/siguiente. La usan `/muro/[ruta]` (15 rutas) y `/boulder/[bloque]` (4 bloques).

### 40.3 Topo del muro (`lib/muro/topo.ts`, `components/muro/topo-photo.tsx`)
- **Foto:** `public/topo/muro-pared.jpg` (712 × 904), recorte de la mitad derecha de `Rutas bendito sea.png`.
  Vive en `public/topo/` (**sí se sube a git**), no en R2, así que **no hace falta `pnpm media:sync`**.
  Si el dueño cambia la foto, hay que recortarla igual y volver a trazar las líneas.
- **Líneas:** `TOPO_PATHS` guarda, por ruta, los puntos de la línea desde la base (encima de la caja numerada) hasta la
  reunión, en el espacio 712 × 904 de la foto. **Retrazadas el 2026-12-15 midiendo los
  píxeles de cada línea, no a ojo.** Las rutas 4 y 5 **se cruzan** al pie: la 5 va al ancla derecha y la 4, que pasa por
  debajo, a la izquierda (antes estaban al revés). La 7 y la 8 comparten la línea sobre la bifurcación. `TOPO_BOXES`
  guarda el centro de cada caja numerada, que es donde se toca (`topoBase`).
  `topoPathData` las suaviza (Catmull-Rom). `TopoPhoto` dibuja la foto, atenúa el resto y anima la línea
  (`.topo-draw`, se detiene con `prefers-reduced-motion`).
- **Color y contraste:** la línea de cada ruta conserva el color que tiene en el topo del dueño
  (`TOPO_LINE_COLORS`: naranja 1, 11, 12, 13, 14 · rojo 2, 7, 8, 9 · blanco 3, 6 · amarillo 4, 5, 10, 15). Va sobre
  un borde oscuro (16 px en total) y tiene 9 px de grosor, para que se vea sobre la roca clara. No es verde.
- **Número y ancla:** al marcar una ruta, su caja numerada de la foto se enciende junto con la línea (mismo lugar y
  color, `topoBox`) y arriba se dibuja el ancla como en la foto, **círculo blanco sin número con una flecha hacia abajo** (`AnchorMark`,
  pedido del dueño, 2026-12-15).
- **Marcas de la foto (`topoMarks`):** la 3 termina en **flecha** (no tiene ancla), la 13 lleva una **X** sobre la línea y
  la 14 y la 15 tienen un ancla intermedia. Se vuelven a dibujar sobre la línea marcada.
- **`/muro` — la pared y la lista juntas (`components/muro/wall-explorer.tsx`, cliente, 2026-12-15):** reemplaza el topo
  con cuadrícula de números y a `routes-list.tsx`. Va **justo después de la portada** (ancla `#topo`, la usan las fichas
  y el botón "Ver las rutas"). Se enciende en la pared, en este orden: la ruta bajo el mouse o con foco; si no hay, la
  elegida; si no hay, **todas las del nivel filtrado**. En computador la pared queda fija (`sticky`) junto a la lista; en
  celular van filtro, pared y lista, y el botón del pin lleva de la lista a la pared. `TopoPhoto` recibe `active` (una o
  varias rutas). Conserva la `ViewTransition` del nombre (sección 31.3).
- **Orden de la página:** portada, rutas (con aviso corto de seguridad), guía en imagen (`#guia-completa`,
  `RouteGuideSection.tsx`, el dueño pidió conservarla), seguridad (`#seguridad`), presentación, características,
  ubicación, publicaciones y cierre.
- **Descargar guía:** el botón usa `GET /api/guia-rutas` (`lib/muro/guide-image.ts`), que entrega la imagen de R2 desde
  nuestro dominio con `Content-Disposition: attachment`. **No enlazar `<a download>` directo a R2 ni a Cloudinary:** el
  navegador ignora `download` en otro dominio y abre la imagen (bug del 2026-12-15; ni lint, ni `tsc`, ni el build lo ven).

### 40.4 Ficha de ruta (`components/muro/route-page-layout.tsx`)
- **R1/R3:** encabezado de guía: número grande, nombre (con `ViewTransition`), chip del nivel, `TechSheet` y la
  ruta marcada en la pared (`TopoPhoto` con `activeId`).
- **R2/R4/R5:** `route-workspace.tsx` (cliente): pestañas Descripción · Consejos · Ascensos · Registrar y, al
  lado, el perfil a escala (`route-profile.tsx`) con "Registrar mi ascenso" y el enlace a theCrag (sección 17).
- **Perfil a escala (`lib/muro/profile.ts`):** la altura sale de `height` ("8-16m" → toma el máximo) y se dibuja
  contra la ruta más alta del muro (`WALL_MAX_HEIGHT`). **Las alturas de las chapas son aproximadas**: el catálogo
  solo sabe cuántas hay, así que se reparten parejo (`boltHeights`) y la página lo dice. Si una ruta no tiene
  altura ("Por definir") no se dibuja. Pruebas: `lib/muro/profile.test.ts`.
- **R6:** `NumberStrip` con las 15 rutas. **Se reemplazó** el "anterior / siguiente" de botones; las tarjetas
  anterior/siguiente salen de la misma tira.
- **R7 (vista rápida del QR):** `/muro/MBSxx` (QR) sigue mostrando `RouteQrChoice`; "Ver en El Higuerón" ahora
  va a `/muro/MBSxx-H?vista=pared`, y `RouteWorkspace` abre una tarjeta con el nombre, nivel y altura al instante.
  La lectura de `?vista=pared` se hace con `useSyncExternalStore` (no con `useSearchParams`, que dejaría la página
  estática vacía). Cerrar la tarjeta limpia el parámetro con `history.replaceState`.
- `route-recommendations.tsx`: las tarjetas "Sigue explorando" dejaron de usar la imagen de relleno (`route.image`,
  rota) y muestran el número sobre el color de su nivel.

### 40.5 Boulder
- **B4 (portada):** misma foto, título alineado abajo a la izquierda con la letra de siempre (Gasoek One, la del
  `<h1>` de `/boulder`) y tres cifras calculadas del catálogo: bloques, problemas y rango (`V0–V8`). Texto del
  borrador aprobado: "Boulder en el bosque" (`Boulder.hero.title`). Es solo del `<h1>`; el título del navegador y el
  sitemap no dependen de él.
- **B1/B2:** `components/boulder/boulder-sector.tsx` (cliente): **mapa ficticio** de los 4 bloques y escala V0–V8 con
  un punto por problema; elegir uno marca el otro. **El mapa dice que no muestra posiciones reales**
  (`BoulderSector.mapNote`); las posiciones de los pines (`PIN_POSITIONS`) son decoración. Sus textos están en el
  espacio `BoulderSector`, **no** en `Boulder`, porque `Boulder` es solo de servidor (`i18n/client-messages.ts`).
- **B3:** carrusel con desplazamiento horizontal (sin JavaScript) de los 4 bloques, con foto, rango y número.
- Se arregló el par de secciones beige seguidas (galería y características).

### 40.6 Ficha de bloque (`components/boulder/boulder-page-layout.tsx`)
- **P2:** misma ficha técnica y tira de números (4 bloques) que el muro.
- **P1:** `boulder-problem-tabs.tsx`: una pestaña por problema (foto, nivel en su color, texto). Reemplaza la
  rejilla de tarjetas de problemas.

### 40.7 Escalada (`app/[locale]/escalada/page.tsx`)
- **E2 "¿Cómo vienes?":** **dos** perfiles (Primera vez, Ya escalo) con tres consejos y un botón. "Vengo en grupo"
  se quitó por pedido del dueño (2026-12-12). "Ya escalo" va al muro, o al boulder si el muro está oculto en el panel.
- **E3:** la tarifa se dibuja como boleta (entrada con corte punteado). **El número sigue saliendo del panel**
  (`prices.climbing`), nunca de un texto fijo; la página sigue `force-dynamic`.

### 40.8 Pendiente / lo que debe hacer el dueño
1. ~~Líneas del topo interactivo~~ Retrazadas y **confirmadas por el dueño** (2026-12-15).
2. Paleta de niveles (40.1): **hecha el 2026-12-15** con los colores del topo.
3. Las **alturas de las chapas** son aproximadas (40.4); si tiene las reales, agregarlas al catálogo
   y cambiar `boltHeights`.
4. Las rutas todavía no tienen foto propia (`route.image` es un relleno): la ficha usa el topo en su lugar.
5. Verificado en el navegador sobre una copia del proyecto con el modo mantenimiento apagado; las fotos de R2
   no cargaron en esa máquina (el Worker no respondió), así que las **fotos de bloques y problemas no se vieron**.

## 41. Correcciones de auditoría 2026-12-14

Cada hallazgo se comprobó en el código antes de tocarlo. Las decisiones con número (6 meses, "Ver más",
500 mensajes, borrar la interfaz) son del dueño.

### 41.1 Chat (`app/api/chat/route.ts`)
- Solo acepta peticiones de páginas del sitio (`isSameOrigin`, 403) y cuerpos de hasta 200 000 bytes
  (`readTextUpTo`, 413). Ambas en `lib/http/request.ts`, compartidas con `client-error`. El widget envía
  solo los últimos 20 mensajes del historial.
- **Tope diario de 500 mensajes entre todos** (`TOTAL_LIMITS` en `lib/rate-limit/rules.ts`,
  `isOverTotalLimit`). El origen se puede falsificar desde un programa: este tope es el que limita el
  gasto. El día empieza con el primer mensaje; admin y staff no se bloquean.
- Rotar direcciones IPv6 dentro de un mismo bloque /64 no evade el límite por IP (ya se agrupaba).
- El historial se guarda con `after()`, sin demorar la respuesta.

### 41.2 Dos solicitudes del mismo contacto
La acción comprueba antes, pero dos envíos a la vez pasaban. `claim_camping_nights` (migración 0053)
repite la comprobación con `pg_advisory_xact_lock` por correo y luego por teléfono, solo cuando
`p_check_price` es verdadero (formulario web; no el relleno de reservas antiguas). No se usó un índice
único: una pendiente vencida bloquearía ese contacto para siempre.

### 41.3 Anticipación máxima
`site_settings.max_advance_days` (180, editable en Panel > Contenido, tope `MAX_ADVANCE_DAYS` = 730).
Se valida en el formulario, en zod, en la acción y en la función SQL.

### 41.4 Índices y reseñas
- `reservation_contact_email_idx` y `reservation_contact_phone_idx`.
- No se añadieron índices de `status`: las listas usan `status <> 'hidden'` y no los aprovecharían. La
  búsqueda del panel con `ilike` tampoco necesita `pg_trgm` todavía.
- Las reseñas se filtran con `WHERE`. Las estadísticas siguen en memoria porque el panel carga la lista
  completa.
- `getReservationsPage` agrupa avisos e historial una sola vez.

### 41.5 Publicaciones por páginas ("Ver más")
- `lib/posts/public-feed.ts`: 20 por página (`FEED_PAGE_SIZE`). Filtros, orden y contadores salen de la
  base. "Todas": incidentes primero por urgencia; una categoría: lo más nuevo. Comunidad: planes
  próximos del más cercano al más lejano; después cancelados y pasados.
- `components/posts/feed-pages.tsx` arma cada página (con sus respuestas) en el servidor;
  `loadFeedAction` (`feed-actions.tsx`, pública, valida con zod y respeta las secciones ocultas)
  devuelve las siguientes; `use-feed.tsx` guarda el estado y dibuja el botón.
- **Regla:** un filtro nuevo en una lista pública se hace en la consulta, no en el navegador.

### 41.6 Caché
Ya no se usa `revalidatePath("/", "layout")`. Solo hay cuatro cachés de datos, con etiqueta:
`site-settings`, `site-announcement`, `public-reviews` y `equipment-categories` (6.b.4); las demás páginas con datos se generan en cada
visita. Una acción que cambia una publicación hace `updateTag("public-reviews")`; las demás, `refresh()`.
El cron usa `revalidateTag`.
**Regla:** si una página estática o un `unstable_cache` nuevo lee otra tabla, necesita su propia etiqueta y
que las acciones de esa tabla la invaliden.

### 41.7 Código sin uso
Borrados 31 componentes de `components/ui/`, `hooks/use-toast.ts`, `hooks/use-mobile.ts`, 18
dependencias, `padBoulderId` y `padRouteId`. Si hace falta una primitiva:
`pnpm dlx shadcn@latest add <nombre>`.

### 41.8 Contacto de los planes de Comunidad
El contacto se oculta cuando el plan vence o se cancela y el cron horario lo borra (`contact_info = ''`)
30 días después de la fecha del plan (`lib/comunidad/cleanup.ts`, decisión del dueño). La ficha del
contacto (`contact`) no cambia.

### 41.9 Datos escritos a mano
- El chat arma sus enlaces con `getSiteUrl()`, el WhatsApp con `LEGAL_INFO.phone` y la fecha legal con
  `LEGAL_DOCS_UPDATED` (`lib/legal-info.ts`).
- Las páginas legales (`messages/*.json`) y la memoria del chat (`public/Memoria_*.md`) siguen con
  esos datos escritos: `lib/legal-info.test.ts` falla si cambian en un sitio y no en otro. **Al cambiar
  un documento legal, actualizar `LEGAL_DOCS_UPDATED`.**

### 41.10 Avisos que no eran fallas
- `axe-core` sí se usa: `scripts/audit-ui.ts` lo carga con `require.resolve`.
- El `eslint-disable` de `opengraph-image.tsx` sí hace falta: sin él salen dos avisos.
- `server-only` ya está en `dependencies`. Aun así, un script de `scripts/` no puede importar esos
  archivos: con `tsx` el paquete lanza un error a propósito.

### 41.11 Aplicado el 2026-12-14
- Copia cifrada en `backups/` y luego la migración 0053 en Neon (54 de 54 aplicadas; comprobados la
  columna, los índices y la función).
- La base tenía `playing_with_neon`, la tabla de ejemplo de Neon. Ninguna migración la crea, así que las
  copias que la incluían **no se podían restaurar**. `createBackup` ya no la copia y `decryptBackup` la
  quita de las copias anteriores. **Regla:** revisar cada copia con `pnpm db:restore ARCHIVO.bak`.
- La memoria del chat en inglés (`public/Memoria_Camping_El_Higueron.en.md`) estaba en español salvo la
  primera instrucción: se tradujo entera. Un cambio de datos se hace en los dos archivos.

### 41.12 Para publicar
La migración 0053 ya está aplicada en Neon; falta subir el código (lo hace el dueño).

## 42. Segunda tanda de la auditoría (2026-12-14)

### 42.1 Chat: conversación y consentimiento
- El id de la conversación lo pone el servidor (`lib/chat/session.ts`). El navegador guarda un token
  firmado (`id.firma`, HMAC con `BETTER_AUTH_SECRET`) en `sessionStorage` y lo devuelve; sin firma
  válida empieza otra conversación. Nadie puede escribir en una conversación ajena sabiendo su id.
- `privacy_consent` tiene índice único por (tipo, id, **propósito**, versión) y `consentInsert` usa
  `onConflictDoNothing`. El propósito es parte de la clave: una publicación de Comunidad guarda dos
  autorizaciones distintas.

### 42.2 Respuestas de las publicaciones
Un disparador en cada una de las cinco tablas de publicaciones (`delete_post_replies`, migración 0054)
borra sus respuestas con ella, venga el borrado de donde venga. La misma migración borró la respuesta
huérfana que había (decisión del dueño). **Regla:** una familia nueva de publicaciones necesita su disparador.

### 42.3 Errores y nombres
- Los formularios públicos devuelven `SubmitResult` (`validation`, `rate_limited`, `failed`); la
  pantalla traduce. No devolver textos desde una acción.
- `getPublicRepliesByPosts` (antes `getApproved…`): incluye las pendientes, igual que las listas (sección 7).

### 42.4 Reintento de una reserva ya guardada
Si la respuesta se perdió y la persona cambia un dato antes de reenviar, la acción contesta
`already_submitted` en vez de un error de datos.

### 42.5 Copias anteriores a 0054
Pueden traer consentimientos repetidos, que el índice rechaza. `restoreBackup` deja el primero de cada
uno (`asCurrentSchema`). **Regla:** una migración que añade una restricción única necesita la misma
adaptación al restaurar; `pnpm db:restore ARCHIVO.bak` antes de migrar lo detecta.

### 42.6 Para publicar
La migración 0054 se aplica en Neon **antes** de subir el código: el código nuevo cuenta con el índice único.

## 43. Tercera tanda de la auditoría (2026-12-15): equipo de los combos y respuesta de reservas

### 43.1 Equipo de los combos por noche y modelo (migración 0055)
- **Problema:** las partes de un combo que no son carpas (colchonetas…) no se apartaban por noche: dos reservas de la misma noche podían pedir la misma colchoneta.
- **Tabla `camping_night_equipment`** (`date`, `model_key`, `booked_units`, PK `(date, model_key)`, CHECK `>= 0`, `appUserAccess()` + RLS): solo guarda lo **apartado**. El tope **no se guarda**: `camping_equipment_stock(model_key)` cuenta en vivo los objetos del modelo que no están borrados ni en mantenimiento. Agregar un objeto al inventario sube la disponibilidad solo; ponerlo en mantenimiento la baja.
- **`model_key`** = `categoría::nombre en minúsculas y espacios simples`, igual que `modelKey()` en `lib/equipos/combos.ts` (en SQL con `[[:space:]]+`).
- **`camping_equipment_needs(combos jsonb)`:** unidades por modelo de una reserva = suma de `cantidad de la línea × cantidad de la parte`, **juntando las líneas que comparten modelo** (arregla el caso de dos combos distintos con el mismo modelo en una misma reserva). Las carpas (`carpa`) se excluyen: siguen en `booked_tents`.
- **`claim_camping_nights`** aparta por noche (en orden de fecha y de modelo, sin interbloqueos) y falla con `camping_equipment_exceeded`; **`change_camping_reservation`** lo devuelve al cancelar (también vale para vencidas y cancelación del visitante, que la llaman). La migración rellena las reservas activas que ya tenían noches apartadas.
- **App:** `camping_equipment_exceeded` → `combos_unavailable` (con `fullNights` desde `lib/reservas/equipment-nights.ts`), mensaje `Reservas.form.errorCombosUnavailable` es/en y rama en `components/reservation-form.tsx`. Pruebas: `tests/reservas/combo-equipment.test.ts`.
- **Límite conocido:** `maxUnits` de la tarjeta del combo sigue siendo el inventario total (no descuenta otras reservas); el cupo por noche lo decide la base al enviar. Observación: personas por carpa (`RENTAL_TENT.people = 2`) es una constante del código; colchoneta y combo no guardan cantidad de personas.

### 43.2 Respuesta de reservas más rápida
`submitReservationAction` espera solo el correo `pre_customer` (`sendCustomerNotice`, para saber `emailSent`); el aviso al equipo y el calendario van en `after()` (`processReservationJobsLater`). Cambiar estado y cancelar del visitante van enteros en `after()`. El reintento del admin sigue esperando. Lo que falle lo repara el cron horario (`processPendingReservationJobs`).

### 43.3 Para publicar
La migración 0055 se aplica en Neon **antes** de subir el código (el código nuevo llama a las funciones nuevas).

## 44. Páginas Beta del panel: clima y cielo, sin IA y con IA (2026-12-16, migración 0056)

### 44.1 Qué son
Tres páginas de prueba, solo para `administrador`, en el grupo `beta` de `ADMIN_NAV_GROUPS`:

| Página | Ruta | Qué hace |
|---|---|---|
| Clima y cielo en El Higuerón | `/admin/beta/clima-y-cielo` | Todo con reglas fijas, **sin IA**: días por actividad, noche, qué empacar, roca, calendario del cielo, calendario de camping con luna, equipo y vistas previas |
| Mr. Gaque: clima y cielo con IA | `/admin/beta/mr-gaque-clima` | Planes, explicación por visitante, reserva hablando, guía de la noche, foto de planta, resumen del equipo, borradores para publicar y preguntas del chat |
| Clima y cielo con Mr. Gaque (2026-12-17) | `/admin/beta/clima-con-mr-gaque` | Todo lo de las otras dos, unido por un solo día elegido (sección 44.9) |

Sirven para comparar cuál conviene abrir al público. Las dos primeras son independientes entre sí; la tercera usa las piezas de ambas, así que antes de borrar una hay que mirar qué importa `full-panel.tsx`. No están en el sitemap (`/admin` ya está en `PRIVATE_PATHS`).

### 44.2 El pronóstico, bajo demanda (`met.ts`, `refresh.ts`, `store.ts`, `forecast.ts`)
Fuente: **MET Norway** (Locationforecast 2.0), gratis, sin llave, licencia CC BY 4.0. **El crédito en pantalla es obligatorio** (`SourceNote`). Pide que el sitio se identifique: `MET_USER_AGENT` (ver `.env.example`); vacío usa un nombre genérico. **Antes de abrirla al público hay que ponerle un contacto público.**

No hay tarea programada. Todo pasa cuando alguien abre una de estas páginas:

1. Copia de menos de 3 h (o hasta el `Expires` de MET, si es más tarde) → se muestra y no se consulta nada.
2. Copia de 3 a 12 h → se muestra de una vez y se renueva después de responder (`after()`).
3. Más de 12 h, o ninguna → la visita espera la consulta (máximo 10 s).
4. MET falla → se muestra la última copia con su hora y nadie insiste durante 5 minutos.

Una sola consulta aunque entren muchas personas a la vez: `claim()` es un `INSERT … ON CONFLICT DO UPDATE … WHERE` atómico. Se guarda solo lo que se usa, no la respuesta completa.

**Sin la migración 0056** las páginas funcionan con memoria del servidor (`memoryStore`) y lo avisan en pantalla; la observación del equipo no se puede guardar.

### 44.3 Días y cielo (`days.ts`, `astro.ts`)
- Hora de Colombia. La noche (6 p. m. a 6 a. m.) pertenece a la fecha en que empieza.
- La luna, los planetas y los eclipses se **calculan** en el servidor con `astronomy-engine` (MIT): sin API y para cualquier fecha. Las nubes y la lluvia, solo unos 9 días.

### 44.4 Reglas (`ratings.ts`)
`LIMITS` tiene los umbrales de "Ideal", "Aceptable" y "Poco recomendable" (que no significa cerrado). Son **propuestas** y el equipo debe confirmarlas. Solo Payandesuno y Bendito Sea tienen nota de secado; de las demás rutas falta el dato.
Los textos salen terminados del servidor (`view.ts`, `gaque-view.ts`, namespace `Panel.beta`); `tidyTexts` evita "a. m..".

### 44.5 ¿Cuánto acierta?
Cada pronóstico nuevo guarda el de esa noche en `weather_night` y el equipo marca cómo estuvo. Se compara solo la lluvia, y solo si alguien marcó "Llovió" o "No llovió".

### 44.6 La IA (`lib/clima/ai/`, `beta-actions.ts`)
**Abrir la página no llama a la IA**: solo los botones. Regla: los números los pone el sitio y la IA solo escribe.

| Herramienta | ¿Se reutiliza? | Qué decide el sitio |
|---|---|---|
| Plan | No, cada pregunta es propia | Los datos de "En qué se basó"; una fecha que no existe se ignora |
| Explicación (4 visitantes en una llamada) | Sí, por día, idioma y pronóstico | Los datos usados |
| Reserva hablando | No | Fechas, cupo, precio, qué falta y si está lista (`booking.ts`). **No envía ni guarda** |
| Guía de la noche | Sí, por noche | Planetas, horas y pasos; funciona sin IA |
| Foto de planta | No | Se achica a 512 px en el navegador (también quita la ubicación); no se guarda |
| Resumen del equipo | Sí, hasta que cambien el pronóstico o las reservas | Cuántas personas por noche |
| Borradores para publicar | Sí, 24 h; "Otra versión" pide uno nuevo | La ocasión |
| Preguntas del chat | Sí, hasta que lleguen mensajes | El conteo de cada grupo |

- **Gasto:** máximo `DAILY_AI_CALLS` = 150 llamadas al día entre todos (tabla `rate_limit`; aquí sí cuentan los administradores) y un máximo de tokens por respuesta. Sin base de datos no hay conteo y, por eso, tampoco llamada. Es aparte del tope de 500 mensajes del chat público. Pantalla muestra el costo de cada respuesta con los precios de `ask.ts` (actualizar si cambian).
- **Privacidad:** a la IA le llegan cuántas personas acampan, nunca quiénes. Los textos escritos y los mensajes del chat pasan por `redactText`. **Antes de abrirla al público:** límite por persona y política de privacidad (fotos y textos van a OpenAI).
- **Seguridad:** cada acción empieza con `getAdminSession()`. Los textos de las personas van marcados como datos, no como órdenes. La IA no tiene herramientas: no puede enviar, reservar ni publicar.
- **Observado en pruebas reales:** la IA decía "la solicitud quedó armada" con datos por pedir. Por eso esa frase la agrega el sitio (`booking.ask.*`).

### 44.7 Borrador: lo que falta
- El aviso por correo "Avísame cuando esté bueno", el correo antes de la visita y la banda del inicio son **solo ideas o vistas previas**: necesitan autorización de las personas y, para el primero, una lista de suscritos.
- La fecha elegida en el calendario con luna no pasa al formulario de reservas.

### 44.8 Pruebas y publicación
`tests/clima/`: reloj propio para el pronóstico bajo demanda, base en memoria, textos es/en completos, reserva y preguntas a la IA. La migración 0056 se aplica en Neon **antes** de subir el código.

### 44.9 La página que une las dos (2026-12-17)
`components/admin/beta/full-panel.tsx`. **No repite código:** monta las mismas piezas, así que un cambio en una pieza se ve en las páginas que la usan.

- **Un día mueve todo:** `dayIndex` cambia las notas, la explicación, la noche y la luna, la guía, el equipaje, la roca, la idea "Un plan para el sábado 19" y el correo de muestra. `GaqueExplain` y `GaqueNight` reciben `date` y esconden sus propios botones de día. `view.days` y `gaqueDays` deben tener los mismos días y en el mismo orden (hay prueba). El calendario con luna tiene su propia fecha, porque llega a 28 días.
- **Pestañas:** Tu visita (una página larga con índice), Reservar con la luna (calendario y reserva hablando), Para el equipo y Vistas previas. `BetaTabs` con `keep` conserva lo escrito y lo respondido al cambiar de pestaña: así no se paga dos veces.
- **Piezas compartidas:** `weather-sections.tsx` (partes sin IA) y `lib/clima/team.ts` (datos del equipo).
- **Mismo gasto:** abrirla no llama a la IA y usa el mismo límite de 150. Los textos compartidos ya escritos en la página de Mr. Gaque salen aquí gratis, y al revés.

---

## 45. Ideas Beta del panel: libreta, consejos en la línea, ¿quién va?, plan y bono (2026-12-17, migración 0058)

### 45.1 Qué son
Catorce páginas de prueba más (seis aquí, ocho en 45.10) en el grupo `beta` de `ADMIN_NAV_GROUPS`, junto a las tres del clima (sección 44). **Solo `administrador`**; no están en el menú público ni en el sitemap (`/admin` ya está en `PRIVATE_PATHS`). Salieron de la lluvia de ideas del 2026-12-17: el dueño marcó "Me gusta" a cinco y "Tal vez" al Pase de llegada, y pidió construir también las de "Tal vez" porque esta zona es de pruebas (sección 45.9). "Hoy en El Higuerón" y "Guía viva del bosque" se descartaron.

| Página | Ruta | Datos | Archivos |
|---|---|---|---|
| Libreta de escalada | `/admin/beta/libreta` | `beta_climb_log` | `lib/beta/libreta.ts`, `components/admin/beta/libreta-panel.tsx` |
| Beta sobre la línea | `/admin/beta/beta-en-la-linea` | `beta_route_tip` | `lib/beta/line-position.ts`, `tips-panel.tsx` |
| ¿Quién va? | `/admin/beta/quien-va` | `community_post` (lee) y `community_join` | `who-goes-panel.tsx` |
| Arma tu plan | `/admin/beta/arma-tu-plan` | ninguna: precios del panel y carpas del inventario | `lib/beta/plan.ts`, `plan-panel.tsx` |
| Bono de regalo | `/admin/beta/bono-de-regalo` | `gift_voucher` | `lib/beta/voucher.ts`, `gift-panel.tsx` |
| Pase de llegada | `/admin/beta/pase-de-llegada` | `arrival_pass` (migración 0059); crea filas en `visitor_entry` | `lib/beta/pass.ts`, `pass-actions.ts`, `pass-panel.tsx` |

Compartido: `lib/beta/queries.ts` (lecturas), `lib/beta/actions.ts` (Server Actions), `lib/beta/dates.ts` (día de la semana sin `Intl`, por la hidratación) y `components/admin/beta/idea-parts.tsx` (cabecera, aviso, errores y `useIdeaAction`). Textos: `Panel.beta.ideas.*` en es/en y `Panel.nav` / `Panel.home.categories` (`betaLogbook`, `betaTips`, `betaWho`, `betaPlan`, `betaGift`).

### 45.2 Reglas comunes
- **Cada acción empieza con `getAdminSession()`** (`guarded` en `actions.ts`): las acciones son direcciones públicas aunque la página no lo sea. Los datos se validan con zod y los valores que llegan del navegador (ruta, posición, estado) se comprueban otra vez en el servidor.
- **La migración 0058 va en Neon antes de subir el código.** Si falta, las páginas no fallan: `readBeta` captura el error y muestran un aviso (`NoIdeaData`). "Arma tu plan" no necesita tablas.
- **Los cambios llegan por `refresh()`**: los paneles leen sus datos de las props y no guardan copias locales.
- **Privacidad:** las tres tablas con cuenta (`beta_climb_log`, `beta_route_tip`, `community_join`) se borran en cascada al cerrar la cuenta. Un consejo muestra el nombre de la cuenta al equipo; no se guarda copia del nombre.

### 45.3 Libreta de escalada
- Una **línea** es una ruta, o cada una de las dos líneas de la 14 y la 15 (`MBS14-5.9`). Los metros salen de `height`: `"8-16m"` da 8 m a la primera línea y 16 m a la segunda. Una ruta sin altura no suma metros.
- **Una ruta que aún es "Proyecto" del equipo (hoy la 3 y la 6) no se puede marcar como hecha**, solo como proyecto propio (`canMark`).
- Sellos (`STAMPS`): primera línea, cinco, diez, 100 m, todo lo fácil (nivel 1 de `lib/grades.ts`), nivel difícil (5.12 en adelante) y las dos líneas de una ruta. Todo sale de los datos de `MURO_ROUTES`; nada está inventado. Cambiar un sello es tocar `logStats`.
- La foto es el mismo `TopoPhoto` del muro; se encienden las rutas con alguna línea marcada.

### 45.4 Beta sobre la línea
- `position` va de 0 (suelo) a 100 (reunión) **medido sobre los puntos trazados de `TOPO_PATHS`**, no sobre la altura. `pointAtProgress` lo convierte en un punto de la foto de 712 × 904 px; los marcadores se ubican con porcentajes, así siguen en su sitio a cualquier tamaño. La línea dibujada es una curva suave por los mismos puntos, por eso un marcador puede quedar a unos píxeles del trazo.
- Dos tipos: `tip` (consejo) y `safety` (seguridad). **"Escalar a vista" oculta los consejos pero nunca los de seguridad** (`visibleTips`).
- Cualquier administrador puede borrar cualquier consejo (la página sirve para revisar qué escribiría la gente). **Antes de abrirlo al público falta moderación** (estado `pending`/`approved` como en las publicaciones) y límite de envíos por persona.

### 45.5 ¿Quién va?
- Lee los planes de Comunidad aprobados, abiertos y de hoy en adelante (hasta 60), agrupados por día. Pedir sumarse crea una fila `pending` en `community_join`.
- **El contacto del plan solo viaja a quien fue aceptado**, y solo si el plan tiene `publicContactConsentAt` (el autor aceptó compartirlo) y un contacto escrito. Con esto no se usa el botón "Ver contacto" público de la sección 37.11.
- **Borrador: los planes no tienen cuenta dueña.** `community_post` guarda nombre y contacto, no `user_id`; por eso las solicitudes las responde el equipo (pestaña "Solicitudes"). **Para abrirlo al público hace falta ligar cada plan a una cuenta** (o a un contacto verificado), avisar al autor de cada solicitud y decidir si el cupo (`maxParticipants`) cuenta a quien lo publicó.

### 45.6 Arma tu plan
- Día solo: `personas × tarifa de escalada`. Con camping: `personas × noches × tarifa de camping` (incluye la escalada). Carpas: `carpas × noches × precio` (precio más bajo del inventario, `getCampingTentInfo`; si no hay precio, no entran al total y la pantalla lo dice). Parqueadero: carros y motos **una sola vez por toda la estadía**. Por persona = total ÷ personas **redondeado hacia arriba**, para que la suma de todos cubra el total.
- Todos los números pasan por `normalizePlan` (1 a 50 personas, 0 a 30 noches, carpas, carros y motos no pasan de las personas).
- "Qué llevar" son **sugerencias generales** (lo único del lugar que cita es el pago al llegar en efectivo o Bre-B, sección 26.12). No agregar reglas del sitio ahí sin confirmarlas con el dueño. No guarda ni reserva nada; los combos de equipos no entran (pendiente).

### 45.7 Bono de regalo
- Código `HIG-XXXX-XXXX` con un alfabeto sin 0, O, 1, I ni L, de `crypto.getRandomValues` sin sesgo. `normalizeCode` acepta minúsculas, espacios y guiones al digitarlo.
- **El valor se fija al crear**, con los precios de ese día (`voucherAmount`).
- Pasos permitidos (`canMoveVoucher`): `pending → paid | cancelled` y `paid → redeemed | cancelled`. Lo usado o anulado no vuelve. Cada cambio hace `UPDATE … WHERE status = <el que se leyó>`: dos personas que pulsen a la vez no pueden ganar las dos (un código solo se canjea una vez). "Canjear por código" escribe el código que muestra la persona en la entrada.
- **No hay cobro dentro del sitio**: el equipo confirma el pago a mano. No se inventó una llave de Bre-B ni un texto de pago.
- **Decisiones del dueño que faltan:** cuánto tiempo vale un bono (hoy no vence), si se puede cambiar por otra fecha o devolver, cómo se paga y quién puede comprarlo. Esas condiciones deben ir también en los términos y condiciones (sección 19) antes de ofrecerlo al público.

### 45.8 Pruebas y publicación
`tests/beta/ideas.test.ts` cubre las reglas puras: líneas y metros, sellos, posición sobre la línea, cálculo del plan, código y pasos del bono. `tests/db/security.test.ts` comprueba RLS y política de las cuatro tablas nuevas. El texto del menú se revisa en `tests/clima/views.test.ts`.

**Para publicar:** aplicar `drizzle/0058_ideas_beta_del_panel.sql`, `drizzle/0059_pase_de_llegada_beta.sql` y `drizzle/0060_ocho_ideas_beta_del_panel.sql` en Neon (`pnpm db:migrate`) y después subir el código. No hay variables nuevas.

### 45.9 Pase de llegada (2026-12-17, migración 0059)
Flujo: la persona hace un pase (actividad, personas, día, noches, contacto de emergencia y acepta los términos) → recibe un código `PAS-XXXX-XXXX` con QR → en la entrada el equipo lo escanea o lo escribe → "Registrar ingreso" crea la fila en `visitor_entry` con la fecha y hora de ese momento y la tarifa del día (`calcVisitorTotal`, `unitPriceFor`; reglas de la sección 6.c). Datos: tabla `arrival_pass` (FK a `user` en cascada y a `visitor_entry`; `entry_id` guarda el ingreso creado).

- **El QR trae la dirección de la pestaña "En la entrada" con `?codigo=…`**: la cámara del celular del equipo la abre ya con el pase. El QR se dibuja en el navegador con `uqr` (ya estaba para el segundo paso); el código es el mismo aunque cambie el dominio.
- **Un código no se registra dos veces:** el pase se reclama con `UPDATE … WHERE status = 'issued'` antes de crear el ingreso; si crear el ingreso falla, vuelve a `issued`.
- **Cobro:** el campo "Cobrado" parte de lo que dice la tarifa y el equipo lo cambia si cobró otra cosa; `null` = pagó la tarifa. El pago sigue siendo al llegar (efectivo o Bre-B); el sitio no cobra.
- **"Lo básico"** solo cita lo ya documentado: pago al llegar, mascotas con su dueño y correa en la recepción (sección 26.12) y el horario del panel. **No se inventaron normas.** La aceptación enlaza los términos y condiciones y se guarda como `rules_accepted_at`.
- **Contacto de emergencia (dato personal):** solo lo escribe la persona y solo lo ve el equipo en la entrada (`lookupPassAction`, `getTodayPasses`). Se borra al cerrar la cuenta. **Pendiente antes de abrirlo al público:** borrarlo pasados unos días de la estadía (hoy se queda), nombrarlo en la política de privacidad (sección 19) y permitir pases a nombre de quien no tiene cuenta. En esta beta solo un administrador puede hacer un pase y registrar el ingreso; para el equipo (`staff`) hay que abrir `checkInPassAction`.
- **Puntos por decidir con el dueño:** si un pase llegado otro día se acepta (hoy solo avisa "este pase es para el …" y deja registrar), y si el pase se liga a una reserva de camping (sección 6.c, pendiente).

### 45.10 Ocho ideas más (2026-12-17, migración 0060)
Segunda lluvia de ideas, sin centrarse en escalada. El dueño pidió **construirlas todas**, solo para `administrador` y en el grupo `beta`; aclaró que **Cupos de carro y Calendario de cupos son herramientas de logística del equipo**, no páginas para el visitante. Rutas, tablas y código:

| Idea | Ruta (`/admin/beta/…`) | Datos | Código |
|---|---|---|---|
| Cupos de carro | `cupos-de-carro` | `beta_parking_vehicle`, `beta_setting` (clave `parking_capacity`) | `lib/beta/logistics.ts`, `ops-actions.ts`, `parking-panel.tsx` |
| Calendario de cupos | `calendario-de-cupos` | lee `camping_night_occupancy`, `reservation` y `beta_parking_vehicle` | `lib/beta/ops-queries.ts` (`getCalendar`), `calendar-panel.tsx` |
| Mingas del lugar | `mingas` | `beta_minga`, `beta_minga_join` | `lib/beta/minga.ts`, `content-actions.ts`, `minga-panel.tsx` |
| Plan familiar | `plan-familiar` | `beta_family_answer` | `lib/beta/content.ts`, `family-panel.tsx` |
| Cotizador de grupos | `cotizador-de-grupos` | ninguna: precios del panel; los extras se escriben en la página y no se guardan | `lib/beta/content.ts` (`calcGroupQuote`), `group-panel.tsx` |
| Cerca de aquí | `cerca-de-aqui` | `beta_nearby_place` | `lib/beta/content.ts`, `nearby-panel.tsx` |
| Caminatas cortas | `caminatas-cortas` | `beta_short_trail` (puntos del GPX en `jsonb`) | `lib/beta/trail.ts`, `trails-panel.tsx` |
| Pasaporte de noches | `pasaporte-de-noches` | ninguna propia: lee `reservation` → `contact.user_id` | `lib/beta/ops-queries.ts` (`getPassportBoard`), `passport-panel.tsx` |

Lecturas: `lib/beta/ops-queries.ts` (parqueadero, calendario, pasaporte) y `lib/beta/content-queries.ts` (mingas, lugares, caminatas, respuestas). Acciones: `ops-actions.ts` y `content-actions.ts`; todas pasan por `guarded` (`lib/beta/guard.ts`). Textos en `Panel.beta.ideas.{parking,calendar,minga,family,group,nearby,trails,passport}` y `Panel.beta.ideas.common.weekdays`.

- **Nada inventado:** no hay lugares, senderos, respuestas ni precios de ejemplo. Cerca de aquí y Caminatas muestran solo lo que el equipo carga; Plan familiar dice "Falta la respuesta" hasta que se escribe; los extras y el descuento del cotizador los escribe quien cotiza. La lista de "qué llevar" son sugerencias generales, no normas del lugar.
- **Cupos de carro:** solo los carros ocupan lugar; las motos se anotan aparte. Pasarse de la capacidad **se permite** y el tablero lo avisa. No se guardan placas. La capacidad (`beta_setting`) es de esta beta: **no** cambia reservas ni tarifas.
- **Calendario de cupos:** muestra 60 noches con el cupo real del camping (`getNightOccupancy`, el mismo de las reservas); si el cupo por noche no está definido en los ajustes lo avisa. Quién llega/sale/duerme sale de reservas `pending` y `confirmed` de camping (el día de salida no es noche).
- **Mingas:** anotarse toma el lugar primero y cuenta después; si se pasó del cupo devuelve el lugar (`conflict`). Solo suman las horas de quien el equipo marcó como "llegó". La página no entrega ninguna recompensa. Hoy solo administradores se anotan; abrirla a visitantes requiere decidir recompensa y quién confirma la asistencia.
- **Caminatas cortas:** el navegador lee el GPX y envía a lo sumo 150 puntos (la acción acepta 2 a 200 y los valida con `validPoints`); la distancia, el desnivel (ignora variaciones menores a 3 m) y el tiempo (4 km/h + 10 min por 100 m, redondeado a 5 min; el equipo puede escribir el real) se **recalculan en el servidor**. El mapa es esquemático, sin mapa base.
- **Pasaporte de noches:** cuenta estadías de camping `confirmed` con fecha de salida ya pasada, ligadas a la cuenta por `reservation.contact_id → contact.user_id`. Las estadías de quien reservó sin cuenta no suman. Niveles fijos en `PASSPORT_LEVELS` (1, 3, 6 y 10 noches); qué gana cada uno está **por decidir**.
- **Pendientes antes de abrir alguna al público:** permiso de cada negocio de "Cerca de aquí"; privacidad del ranking del pasaporte y de las horas de mingas (hoy solo lo ve el administrador); revisar el texto del plan familiar con quien conoce los senderos.
- **Etiquetas del menú lateral (bug corregido 2026-12-17):** el menú lee `translations.nav`, un `Record<string, string>` armado a mano en `app/[locale]/admin/layout.tsx`. Una clave que falte compila y deja el enlace **sin texto**; faltaban las de las 14 páginas Beta de las secciones 45 y 45.10 (solo estaban las tres del clima). Al agregar un ítem a `ADMIN_NAV_GROUPS` hay que agregarlo también en ese layout; `tests/panel/admin-nav-labels.test.ts` falla si falta alguno.
- **Pruebas:** `tests/beta/ops-content.test.ts` (reglas puras: cupos, fechas, GPX, cotización, niveles). RLS y política de las tablas nuevas las cubre `tests/db/security.test.ts`.
- **Para publicar:** aplicar `drizzle/0060_ocho_ideas_beta_del_panel.sql` (`pnpm db:migrate`); no hay variables nuevas.

## 46. Diseño según la temporada (PLAN, NO implementado — 2026-12-19)

**Decisión del usuario (2026-12-19):** quiere que al cambiar la temporada cambien también los
colores y el diseño del sitio, no solo el logo. Aprobó el plan y pidió guardarlo para hacerlo más
adelante. **No empezar sin que el usuario lo pida.** Tarea 46 de la lista 24.13.

### 46.1 Qué se quiere

Hoy la temporada (sección 4.2) solo cambia el logo y el ícono de la pestaña. Los colores del
sitio son siempre verdes, beige y naranja, aunque el logo sea amarillo. La idea: **un solo
interruptor** (el mismo selector de temporada de `/admin/contenido`) cambia logo, colores, fotos y
detalles de diseño. No se agrega otro dato en la base ni otro botón: todo sale de
`site_settings.season`.

### 46.2 Colores de los logos (sacados de los SVG)

Leídos de `public/logos/logo-verde.svg` y `logo-amarillo.svg` (2026-12-19). Son la base de las
dos paletas; si cambia un logo, volver a leerlos.

| Logo | Colores (de oscuro a claro) |
|---|---|
| Verde (`invierno`) | `#004512` (verde profundo), `#156010` (verde medio), `#479917` (verde hoja, brillante) |
| Amarillo (`verano`) | `#3F2204` (café oscuro), `#6B2F05` (café), `#963A00` (óxido), `#D17F12` (ocre), `#E8A02A` (ámbar), `#FABF00` (dorado) |

### 46.3 Paletas propuestas

Se mostraron al usuario en una vista previa (navbar, franja con montañas, título, texto, dos
botones, aviso de temporada y pie). Valores de partida; se pueden ajustar al implementar.

| Papel | Invierno (verde, lluvias) | Verano (amarillo, seca) |
|---|---|---|
| Navbar y pie (fondo oscuro) | `#004512` | `#3F2204` |
| Títulos y color de marca sobre claro (hoy `--forest`) | `#004512` / `#156010` | `#6B2F05` |
| Botón secundario, bordes de marca, enlaces | `#156010` | `#963A00` |
| Franja o bloque de color (portada, secciones) | `#156010` | `#D17F12` |
| Acento brillante (adornos, íconos, montaña lejana) | `#479917` | `#FABF00` |
| Fondo de la página (hoy `--background`) | `#F4F7EF` (crema con tinte verde) | `#FBF5E6` (arena) |
| Bloques suaves (hoy `--beige`) | `#E3EBD8` (salvia) | `#F3E2BC` (paja) |
| Texto principal | `#1F2A1C` | `#2E1A06` |
| Texto secundario | `#4A5A45` | `#6A4A2A` |
| Botón principal (CTA) | naranja actual (`--orange`, ≈ `#C2571B`) con letra blanca | **dorado `#FABF00` con letra `#3F2204`** |
| Texto claro sobre el pie | `#CFE3C0` | `#F3D9A4` |

**Contrastes calculados (texto normal necesita 4,5:1):**
- `#156010` sobre `#F4F7EF` ≈ 7:1. Blanco sobre `#004512` ≈ 11:1.
- `#6B2F05` sobre `#FBF5E6` ≈ 9,6:1. Blanco sobre `#963A00` ≈ 7,3:1.
- `#3F2204` sobre `#FABF00` ≈ 8,7:1 (por eso el botón dorado lleva letra café, no blanca).
- **Prohibido como color de texto sobre fondo claro:** `#479917` (≈ 3,6:1), `#FABF00`, `#E8A02A`
  y `#D17F12`. Solo sirven de relleno, adorno o texto sobre los fondos oscuros.

### 46.4 Cómo funcionaría (mecanismo)

```
/admin/contenido (selector de temporada, ya existe)
   ▼
site_settings.season ── getSiteSettings() (ya existe, sección 4.2)
   ▼
app/[locale]/layout.tsx → <html data-season={settings.season}>   ← NUEVO
   ▼
app/globals.css
   :root, [data-season="invierno"] { --forest: …; --beige: …; … }
   [data-season="verano"]          { --forest: …; --beige: …; … }
   ▼
Todas las clases bg-forest, text-beige, border-orange, bg-primary… cambian solas
```

- **Por qué alcanza con eso:** el sitio casi no usa colores sueltos; usa sus propios nombres, que
  leen variables CSS de `globals.css` (`@theme inline`). Conteo del 2026-12-19 en `app/`,
  `components/` y `lib/`: `forest` 826 usos en 163 archivos, `beige` 192 en 87, `orange` 210
  en 78, `primary` 16 en 7. Al cambiar el valor de la variable cambian todos sin tocar esos
  archivos.
- **Sin parpadeo:** el atributo se pone en el servidor (el layout ya lee `settings.season`
  para `SeasonProvider`). La página llega pintada con la temporada correcta; no carga en verde para
  luego pasar a amarillo. No usar JavaScript del navegador para esto.
- **Caché:** `setSeason` ya llama `updateTag`; el layout se regenera y el atributo cambia con el
  logo. No hace falta nada nuevo.
- **Variables que cambian por temporada:** `--background`, `--foreground`, `--card-foreground`,
  `--popover-foreground`, `--primary`, `--primary-foreground`, `--secondary`, `--muted`,
  `--muted-foreground`, `--accent`, `--border`, `--input`, `--ring`, `--forest`,
  `--forest-light`, `--beige`, `--beige-dark`, `--stone`, `--orange`, `--orange-dark`,
  `--orange-light`, `--chart-*` y `--sidebar-*`.
- **Variables que NO cambian:** `--grade-*` (dificultad del topo, sección 40.1: tienen
  significado), `--color-whatsapp*` (marca de WhatsApp), `--destructive` (errores) y `--radius`.
- **Modo oscuro:** `globals.css` tiene un bloque `.dark`, pero hoy ningún código pone la clase
  `dark` en la página. Si algún día se activa, cada temporada necesita también su versión oscura
  (`.dark[data-season="verano"]`).
- **Vista previa sin cambiar el sitio:** como las variables se heredan, un
  `<div data-season="verano">` dentro de cualquier página pinta su contenido con la otra
  temporada. Se usa en la fase 3.

### 46.5 Fases

**Fase 1: los colores siguen a la temporada.** Cambia la mayor parte del sitio con pocos archivos.
1. `app/globals.css`: bloques `[data-season="invierno"]` (igual a los valores de hoy en `:root`, o
   ajustados a los colores del logo verde, 46.3) y `[data-season="verano"]`.
2. `app/[locale]/layout.tsx`: `data-season={settings.season}` en `<html>`. Leer siempre con
   `toSeason` (sección 4.2).
3. `app/layout.tsx`: `themeColor` está fijo en `#2d5a3d` (color de la barra del navegador en el
   celular). Pasarlo a `generateViewport` según la temporada (`#004512` / `#3F2204`).
4. `components/mountain-silhouette.tsx`: la variante `footer` usa dos colores fijos
   (`#c5d3bd` y `#4f7f5b`); pasarlos a variables de temporada. La variante `hero` ya usa
   `text-background` y sigue sola.
5. Prueba nueva (por ejemplo `tests/site-settings/season-palette.test.ts`): que cada temporada
   defina todas las variables de 46.4 y que los pares texto/fondo pasen 4,5:1.
6. **Contribución del usuario (modo aprendizaje):** dejar que él escriba en `globals.css` los
   valores de verano. Es la decisión de diseño más visible.

**Fase 2: limpiar colores escritos a mano** (no cambiarían solos). Revisarlos uno por uno:
- `components/chat-bot.tsx`: 22 clases `emerald`/`green` de Tailwind y el degradado verde de
  las burbujas del usuario (`.chat-markdown-user` y `thead th` con `rgb(16 185 129 …)` en
  `globals.css`). Pasar a `forest`/`primary`.
- Colores sueltos en componentes públicos: `components/historia/mountain-diagram.tsx` (9),
  `components/boulder/boulder-sector.tsx` (9). Decidir cuáles son marca (pasan a variables) y
  cuáles dibujan algo real (se quedan).
- `.timeline::before` en `globals.css` (`oklch(0.62 0.03 150 / 0.4)`, línea de la historia).
- **Se quedan como están:** colores del topo (`lib/muro/topo.ts`, `components/muro/topo-photo.tsx`),
  íconos de marcas de guías (`lib/guias/icons.tsx`), correos (`lib/email/*template*.ts`: muchos
  clientes no aplican estilos dinámicos; quedan con el verde de siempre), páginas Beta del clima
  (`components/admin/beta/*`), y los `amber`/`yellow` del panel, cuenta y publicaciones
  (`admin-posts-panel`, `phone-verification-notice`, `staff-*`…): son avisos de "pendiente", no
  marca.

**Fase 3: vista previa en el panel.** En `components/admin/admin-season-section.tsx`, junto al
selector, una muestra de la otra temporada (logo, botones, tarjeta) envuelta en
`<div data-season="…">`, para ver el cambio antes de aplicarlo al público. Sigue la costumbre del
dueño de probar primero solo con administradores. Opcional: un enlace que muestre una página
completa con la otra temporada solo para administradores (por ejemplo con una cookie), sin tocar
`site_settings`.

**Fase 4: diseño, más allá del color.**
- **Fotos por temporada:** la portada (`components/home/home-scenes.tsx`, sección 26.8) y las
  fotos grandes de visita, camping y el-lugar, con versiones de temporada seca en verano. En el
  catálogo `lib/media/photos.ts` (sección 26.1) cada foto tendría una variante opcional de
  verano; si falta, se usa la de siempre. Cada foto nueva lleva su descripción en `Photos`
  (es y en). **Depende de que el dueño entregue fotos de temporada seca** (mismas reglas de
  26.x: JPG, sin textos ni filtros, 2000 px o más).
- **Un detalle visual discreto:** niebla o lluvia en invierno, sol o estrellas en verano, en el
  aviso de temporada (`components/content/season-notice.tsx`) y quizá en la silueta de montañas.
  Con `prefers-reduced-motion` respetado, como el resto de animaciones.
- Los textos de temporada ya existen (`Season.*`, secciones 7 y 26.10); no hace falta escribir
  nuevos para esta fase salvo los del detalle visual.

**Fase 5: documentación.** Actualizar la sección 4.2 (la temporada ya no es solo el logo) y
crear una sección "Colores del sitio" con reglas como las de "Tipografías del sitio": qué
variable usar para cada cosa, qué colores no sirven como texto, y que ningún componente nuevo use
colores sueltos de marca. Mencionarlo también en `AGENTS.md`.

### 46.6 Decisiones (recomendación dada al usuario; confirmar al empezar)

1. **Botón principal en verano:** recomendado **dorado `#FABF00` con letra `#3F2204`** (se siente
   soleado y tiene buen contraste). Alternativa más sobria: óxido `#963A00` con letra blanca.
2. **Paneles `/admin`, `/staff` y `/cuenta`:** recomendado que **también cambien**. Usan las
   mismas variables y no cuesta nada extra. Si se quisiera dejarlos fijos, poner `data-season`
   solo en el contenedor público (`LayoutShell`) en vez de en `<html>`.
3. **Nombres de los colores:** con la fase 1, `bg-forest` seguiría llamándose "bosque" aunque en
   verano sea café. Recomendado dejar los nombres por ahora y, cuando el diseño esté aprobado,
   renombrar con un reemplazo automático a nombres por función (por ejemplo `brand`,
   `brand-light`, `sand`, `cta`). Es un cambio grande (≈ 1.200 usos) pero mecánico; correr
   `pnpm lint`, `pnpm test` y `pnpm build` después.

### 46.7 Cuidados

- La temporada orienta, no cambia reglas: igual que en 24.14 punto 7, no bloquear ni cambiar
  reservas ni precios por la temporada. Esto es solo apariencia.
- Revisar el contraste en las páginas con foto: los textos sobre fotos usan `bg-forest/35` y
  similares (sección 26); con café y dorado el velo cambia de tono y hay que mirarlo con fotos reales.
- La imagen para compartir enlaces (sección 31.1) ya usa el logo de la temporada; si se quiere que
  sus colores también cambien, está en el mismo lugar (`SEASON_ICON_FILES`).
- `app/icon.svg` sigue prohibido (sección 4.2): la pestaña dejaría de cambiar.
- Probar las dos temporadas en celular y escritorio antes de publicar: inicio, visita, camping,
  muro, boulder, reservas, ingreso, chatbot, pie y panel.
