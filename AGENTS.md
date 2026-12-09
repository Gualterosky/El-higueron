# Repository Guidelines

> **INSTRUCCIÓN CRÍTICA PARA AGENTES DE IA:**
> Antes de proponer o ejecutar cualquier cambio arquitectónico, crear nuevas funciones, o modificar el flujo de datos de Usuarios, Reservas o Comentarios, DEBES leer obligatoriamente el archivo `system_architecture.md` para entender el contexto global del sistema.
> Además, por cada cambio significativo que realices en el código (nuevas entidades, cambio en los flujos, nuevas dependencias), DEBES actualizar `system_architecture.md` para reflejar la realidad del sistema. Nunca dejes que el código y la documentación se desincronicen.

## Project Structure & Module Organization

This is a Next.js App Router project. Route pages live in `app/`, with feature routes such as `app/muro/`, `app/camping/`, `app/evento/`, and auth pages under `app/[locale]/login/` and `app/[locale]/registro/`. Better Auth answers every auth request, Google's callback included (`/api/auth/callback/google`), in `app/api/auth/[...all]/route.ts`; there is no `app/auth/` folder. Shared UI lives in `components/`; reusable shadcn/Radix primitives are in `components/ui/`. Shared logic belongs in `lib/`, including the Neon + Drizzle database layer in `lib/db/` and event configuration in `lib/eventos/`. Static images, videos, logos, and route-guide text files are stored under `public/`, especially `public/media/`.

## Build, Test, and Development Commands

Use pnpm because this repo includes `pnpm-lock.yaml`.

- `pnpm install` installs dependencies.
- `pnpm dev` starts the local Next.js development server.
- `pnpm build` creates a production build and catches many route/type issues.
- `pnpm start` serves the production build after `pnpm build`.
- `pnpm lint` runs `eslint .`.
- `pnpm db:generate` generates SQL migrations from `lib/db/schema.ts`.
- `pnpm db:migrate` applies migrations to Neon (as the owner, through `OWNER_DATABASE_URL`).
- `pnpm db:push` pushes the schema directly (handy while prototyping).
- `pnpm db:studio` opens Drizzle Studio against `OWNER_DATABASE_URL`.

Every new table in `lib/db/schema.ts` ends with `appUserAccess()` in its list and `.enableRLS()`: the site connects as `app_user` and, without that policy, sees the table empty. `pnpm test` fails if one is missing. Details in section 24.3 of `system_architecture.md`.

## Coding Style & Naming Conventions

Write TypeScript and TSX with strict type checking enabled. Prefer the `@/` path alias for local imports, for example `@/components/ui/button` or `@/lib/utils`. Use lowercase, hyphenated route folders in `app/` for public URLs, and keep route-specific components close to their route when they are not reused elsewhere. Shared React components use PascalCase exports from kebab-case files, such as `components/whatsapp-button.tsx`.

Follow the existing shadcn configuration: `new-york` style, Radix primitives, Tailwind CSS variables, and lucide icons. Keep utility class composition readable and use helpers from `lib/utils.ts` where appropriate.

### Tipografías

Antes de crear o cambiar títulos, subtítulos, zonas o el nombre "El Higuerón", lee la sección "Tipografías del sitio" de `system_architecture.md`. Usa `font-brand` para el nombre y `font-title` para títulos fuera del `<main>` público, sin negrita. Si agregas o cambias una letra, actualiza esa sección en la misma tarea.

### Páginas nuevas y sitemap

Cada página pública nueva, renombrada o borrada se registra en `lib/seo/public-pages.ts`: en `PUBLIC_PAGES` (con su interruptor `section` si el panel la oculta) o en `NOT_IN_SITEMAP` con el motivo. Las privadas también van en `PRIVATE_PATHS`. `pnpm test` falla si falta alguna. Detalles en la sección 28 de `system_architecture.md`.

## Testing Guidelines

Validate changes with `pnpm lint`, `pnpm check:i18n`, `pnpm test` and `pnpm build`. Tests use Node's runner through `tsx` and a Postgres in memory (`tests/helpers/`); they never touch Neon. Always run `pnpm test` after upgrading `better-auth`, `drizzle-orm` or `next`: some breakages are invisible to `tsc` and the build. When adding tests, place them near the code they cover using clear names such as `component-name.test.tsx` or add an explicit test directory only if a broader test setup is introduced.

## Commit & Pull Request Guidelines

**Do NOT run any `git` commands** — no `git add`, `git commit`, `git push`, or similar. The developer handles all commits and pushes to GitHub manually. Only write and edit files; leave version control entirely to the user.

## Security & Configuration Tips

Do not commit secrets or local environment files. Copy `.env.example` to `.env.local` and set `DATABASE_URL` (Neon Postgres URI of `app_user`, the role of the site), `OWNER_DATABASE_URL` (the owner, only for migrations; never in Vercel) and other keys there. Database access lives in `lib/db/` and is server-only — use it from Server Components, Server Actions, or Route Handlers, never from client components. Store public assets in `public/`, but avoid adding oversized media unless it is required by a page.

## Corrección de bugs reportados por el usuario

Cuando el usuario reporte un bug puntual (un error de consola, un comportamiento
roto en una página específica, etc.), no te limites a arreglar únicamente el
caso exacto que reportó. Además:

1. Identifica **qué tipo de bug es** y si pertenece a una categoría que las
   herramientas automáticas del proyecto (`pnpm lint`, `tsc --noEmit`,
   `pnpm build`) **no detectan** — por ejemplo: keys de traducción faltantes
   en `messages/es.json`/`messages/en.json` (`next-intl` las resuelve en
   runtime, no en build time), datos hardcodeados que se desincronizan de la
   base de datos, validaciones que solo existen en el cliente, etc.
2. Si el bug pertenece a una de esas categorías "invisibles" para las
   herramientas estáticas, revisa si hay más casos similares en el resto del
   código antes de dar por cerrada la tarea (por ejemplo: si faltaba una key
   de traducción, revisa si hay otras keys usadas en el código que tampoco
   existan en los JSON de mensajes). Usa scripts ad-hoc de una sola vez si
   hace falta (bórralos después, no los dejes commiteados) o subagentes de
   búsqueda para acelerar la revisión.
3. Deja constancia en tu respuesta al usuario de qué revisaste además del bug
   puntual y qué encontraste (aunque sea "no encontré más casos"), para que
   quede claro el alcance real de la verificación.
4. Si el hallazgo es significativo (una categoría de bug no cubierta hasta
   ahora, o varios casos encontrados), documenta el patrón en
   `system_architecture.md` (sección de auditoría correspondiente) para que
   quede como conocimiento del proyecto, igual que exige la instrucción
   crítica al inicio de este archivo.

## Comando `/optimizacion`

Cuando el usuario escriba en el chat exactamente `/optimizacion`, trátalo como si hubiera enviado el siguiente prompt completo y ejecútalo:

> Anteriormente desarrollaste este proyecto web, el cual ya cuenta con módulos funcionales de gestión de usuarios, sistema de reservas, comentarios entre muchas mas funciones. El código actual funciona, pero necesita ser auditado y preparado para escalar.
>
> **Tu Tarea:**
> Realizar una refactorización profunda y optimización del código existente, eliminando la deuda técnica, y simultáneamente crear una documentación viva de la arquitectura.
>
> Ejecuta los siguientes pasos en orden:
>
> ### 1. Auditoría y Refactorización (Optimización del Código)
> Analiza toda la base de código actual e implementa mejoras directas:
> *   **Código Muerto:** Identifica y elimina variables, importaciones, funciones o componentes que ya no se utilizan.
> *   **Eficiencia:** Reescribe funciones ineficientes (ej. consultas N+1 en la base de datos, bucles anidados innecesarios, o renderizados excesivos en el frontend).
> *   **Prevención de Bugs:** Busca edge cases no manejados, posibles fugas de memoria, o validaciones faltantes en los endpoints de reservas y comentarios, y soluciónalos.
> *   **Rendimiento:** Aplica buenas prácticas de optimización (lazy loading, indexación de BD, memoización, limpieza de dependencias).
>
> ### 2. Actualizacion de Documentación Arquitectónica (`system_architecture.md`)
> A medida que analizas y limpias el código, modifica un archivo llamado `system_architecture.md` en la raíz del proyecto. Este archivo debe ser extremadamente detallado y contener:
> *   **Estructura del Proyecto:** Árbol de directorios principal y propósito de cada capa.
> *   **Flujo de Datos (Data Flow):** Explicación paso a paso de cómo viaja la información desde el frontend hasta la base de datos en los 3 flujos principales (Usuarios, Reservas, Comentarios).
> *   **Modelos de Datos:** Estructura de las tablas/colecciones clave y sus relaciones.
> *   **Glosario de Funciones Core:** Dónde encontrar la lógica de negocio crítica para facilitar futuros cambios.
>
> **Reglas de Ejecución:**
> *   Procede a realizar los cambios en el código archivo por archivo.
> *   Si encuentras un bug crítico o un cambio que rompa la compatibilidad (breaking change), explícamelo brevemente antes de aplicar la solución.
> *   No rompas la funcionalidad actual de la gestión de usuarios, reservas, comentarios u otras funciones durante la optimización.
> *   Hay cosas que estan en borrador, funciones en desarrollo no terminadas que aun estan en proceso, si los encuentras deja la observacion para tenerlo en cuenta mas adelante.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
