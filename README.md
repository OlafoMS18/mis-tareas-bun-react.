# Mis tareas

Aplicación local de lista de To-Do con **Bun**, **React**, **TypeScript**, **Vite**, **Tailwind CSS v4** y **`bun:sqlite`**. La interfaz está completamente en español y los datos se guardan en un archivo SQLite real (`tasks.sqlite`).

## Requisitos

- [Bun](https://bun.sh/) (probado con la versión **1.4.5**)
- Un navegador moderno para abrir la interfaz

## Instalación

```bash
bun install
```

## Cómo ejecutar

Se necesitan dos procesos: la API en el puerto **3001** y Vite en el puerto **5173** (con proxy de `/api` hacia la API).

### Opción A: dos terminales

```bash
# Terminal 1 — API (se reinicia al guardar cambios)
bun run server        # equivale a: bun --watch server.ts

# Terminal 2 — Frontend
bun run dev           # vite
```

También se puede iniciar la API sin recarga automática con `bun server.ts`.

### Opción B: un solo comando

```bash
bun run dev:all
```

Lanza ambos procesos con `scripts/dev.ts`. Al terminar uno de los dos, se cierra el otro.

Abre **http://localhost:5173** en el navegador. La API responde directamente en **http://localhost:3001**.

> `vite.config.ts` usa `strictPort: true`: si el puerto 5173 está ocupado, Vite falla en lugar de cambiar de puerto. La API usa siempre el puerto 3001.

## Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `bun run dev` | Inicia Vite en el puerto 5173 con proxy `/api` → `http://localhost:3001`. |
| `bun run server` | Inicia la API con recarga automática (`bun --watch server.ts`). |
| `bun run dev:all` | Inicia API y frontend en paralelo. |
| `bun run build` | Compila el frontend en `dist/` (solo verificación; no hay servidor estático de producción). |
| `bun run typecheck` | Comprueba tipos con `tsc --noEmit`. |
| `bun test` | Ejecuta las pruebas de API y SQLite. |

No hay servidor de producción: la API solo sirve `/api/*` y el frontend se usa con Vite en desarrollo.

## Uso

- **Crear tareas**: escribe un título (obligatorio, se recortan los espacios de los extremos, máximo 200 caracteres) y pulsa **Agregar tarea** o `Enter`. El contador muestra `0/200`.
- **Secciones**: las tareas se dividen en **Pendientes** y **Completadas**, cada una con su contador. Dentro de cada sección se ordenan de la más reciente a la más antigua según su fecha de creación.
- **Editar en línea**: pulsa el botón de lápiz de una tarea, modifica el título y guarda con `Enter` o el botón **Guardar**. `Escape` o **Cancelar** descartan los cambios. Guardar sin cambios no hace petición al servidor.
- **Completar / descompletar**: la casilla mueve la tarea entre secciones. Las completadas aparecen tachadas y atenuadas, con la fecha y hora de finalización en hora de México.
- **Eliminar**: el botón de papelera abre un diálogo modal nativo (`<dialog>`) de confirmación. Se puede cancelar con **Cancelar**, `Escape` o haciendo clic fuera; solo **Eliminar tarea** borra la tarea.
- **Errores**: la carga inicial fallida muestra un estado de error con botón **Reintentar**. Los errores de creación, edición, cambio de estado y eliminación se muestran junto al control correspondiente sin perder lo escrito. Los mensajes de éxito aparecen en una región `role="status"`.

### Hora de México

El servidor guarda `created_at` y `completed_at` como cadenas ISO 8601 UTC (`new Date().toISOString()`). El frontend las formatea con `Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', ... })` mediante `formatMexicoDateTime`, por ejemplo: `16 dic 2026, 14:30`. El resultado no depende de la zona horaria del navegador.

## Base de datos

- Archivo: `tasks.sqlite` en la raíz del proyecto (se crea automáticamente).
- Variable opcional `DB_PATH`: ruta alternativa para el archivo SQLite.
- Todas las consultas usan sentencias preparadas de `bun:sqlite`.

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  created_at TEXT NOT NULL,
  completed_at TEXT NULL
);
```

`tasks.sqlite` está en `.gitignore`.

## API

Base: `http://localhost:3001`. Todas las respuestas son JSON (`Content-Type: application/json; charset=utf-8`, `Cache-Control: no-store`).

### Modelo `Task`

```json
{
  "id": 1,
  "title": "Comprar café",
  "completed": false,
  "created_at": "2026-12-16T20:30:00.000Z",
  "completed_at": null
}
```

### Endpoints

| Método | Ruta | Descripción | Éxito |
| --- | --- | --- | --- |
| `GET` | `/api/tasks` | Lista todas las tareas ordenadas por `created_at` descendente (empates: `id` descendente). | `200` `{ "tasks": Task[] }` |
| `POST` | `/api/tasks` | Crea una tarea. Cuerpo: `{ "title": string }`. El título se recorta. | `201` `{ "task": Task }` |
| `PUT` | `/api/tasks/:id` | Actualización parcial. Cuerpo: `{ "title"?: string, "completed"?: boolean }`; se requiere al menos un campo. | `200` `{ "task": Task }` |
| `DELETE` | `/api/tasks/:id` | Elimina la tarea. | `200` `{ "message": "Tarea eliminada correctamente." }` |

Reglas de `PUT`:

- `title`: se recorta y debe quedar entre 1 y 200 caracteres.
- `completed: true` marca la tarea como completada y asigna `completed_at` (UTC) solo si antes estaba pendiente. Renombrar una tarea o repetir `completed: true` en una ya completada **conserva** el `completed_at` original.
- `completed: false` la devuelve a pendientes y establece `completed_at: null`.
- Volver a completar una tarea previamente descompletada genera una nueva fecha de finalización.
- Enviar solo campos sin cambios es válido y devuelve la tarea sin modificar.

### Errores

Formato: `{ "error": "mensaje en español" }` y, en errores de validación por campo, `{ "error": "...", "fields": { "title"?: "...", "completed"?: "..." } }`.

| Situación | Estado |
| --- | --- |
| Título ausente, vacío/solo espacios, no textual o de más de 200 caracteres | `400` con `fields.title` |
| `completed` no booleano | `400` con `fields.completed` |
| `PUT` sin `title` ni `completed` | `400` |
| JSON inválido o cuerpo que no es un objeto JSON | `400` |
| Id no válido (no entero positivo) | `400` |
| Tarea inexistente en `PUT` o `DELETE` | `404` `{ "error": "Tarea no encontrada." }` |
| Ruta desconocida | `404` |
| Método no permitido en `/api/tasks` | `405` + `Allow: GET, POST` |
| Método no permitido en `/api/tasks/:id` | `405` + `Allow: PUT, DELETE` |
| Error interno inesperado | `500` |

## Estructura del proyecto

```text
.
├── server.ts                  # API Bun + SQLite (createApp, validación, rutas, cierre limpio)
├── scripts/dev.ts             # Lanzador de API + Vite
├── index.html                 # HTML raíz, Montserrat de Google Fonts
├── vite.config.ts             # React + Tailwind v4, proxy /api, puerto 5173
├── tests/api.test.ts          # Pruebas de API y persistencia SQLite
└── src/
    ├── main.tsx
    ├── App.tsx                # Estado, carga inicial, mutaciones, mensajes
    ├── index.css              # Tailwind v4 (@import "tailwindcss"), tema y estilos base
    ├── types/task.ts          # Tipos compartidos cliente/servidor
    ├── lib/
    │   ├── api.ts             # Cliente HTTP tipado y ApiError
    │   └── formatDate.ts      # Formato de fechas en America/Mexico_City
    └── components/
        ├── TaskForm.tsx       # Formulario de creación
        ├── TaskList.tsx       # Secciones Pendientes y Completadas
        ├── TaskItem.tsx       # Casilla, edición en línea, eliminar
        ├── ConfirmDialog.tsx  # Diálogo <dialog> de confirmación
        └── Icons.tsx          # Iconos SVG en línea
```

Decisiones técnicas destacadas:

- `server.ts` exporta `createApp({ dbPath? })` y solo inicia el servidor en el puerto 3001 cuando se ejecuta como programa principal (`import.meta.main`), lo que permite importarlo en las pruebas sin abrir puertos.
- `createApp().close()` finaliza las sentencias preparadas antes de cerrar la base de datos; en Windows esto es necesario para liberar el archivo SQLite.
- El estado del cliente se confirma con la respuesta del servidor (sin actualizaciones optimistas). Cada control tiene su propio estado de carga/deshabilitado.
- El diálogo de confirmación usa el elemento nativo `<dialog>` con `showModal()`, bloqueo de scroll del fondo, cierre con `Escape`/fondo y devolución del foco al botón que lo abrió.
- `React.StrictMode` no se usa en `main.tsx` para evitar una doble petición `GET` inicial en desarrollo.
- `src/index.css` incluye estilos para `dialog::backdrop`, animaciones de entrada y `prefers-reduced-motion`.

## Pruebas y verificación

### Pruebas incluidas en el proyecto

```bash
bun test          # 15 pruebas de API/SQLite con bases de datos temporales
bun run typecheck
bun run build
```

`tests/api.test.ts` cubre: lista vacía, creación con recorte de espacios y `created_at` UTC, límite de 200 caracteres, títulos inválidos y JSON inválido, orden, renombrado conservando `completed_at`, completar/repetir/descompletar/recompletar, actualización simultánea de título y estado, `PUT` inválido, eliminar y 404, ids y rutas inválidas, 405 con `Allow`, persistencia al cerrar y reabrir la base de datos y títulos con contenido tipo inyección SQL.

### Verificación realizada

Resultados obtenidos en este entorno (Windows, Bun 1.4.5, Chrome 159):

- `bun test`: **15 pruebas aprobadas, 0 fallidas, 154 `expect()`**.
- `bun run typecheck`: sin errores.
- `bun run build`: compilación correcta (23 módulos; ~38.6 kB CSS y ~245.8 kB JS).
- **API en vivo** a través del proxy de Vite: `GET` vacío, `POST` con título solo de espacios → `400`, creación → `201`, lista, renombrado, completar con `completed_at` ISO, descompletar con `completed_at: null`, eliminar y segundo `DELETE` → `404`.
- **Persistencia tras reinicio**: se creó una tarea, se detuvo el proceso de la API, se reinició y la tarea seguía presente tanto en `http://localhost:3001/api/tasks` como a través del proxy `http://localhost:5173/api/tasks` con el mismo `id`, título y fechas.
- **Navegador real (Playwright-core controlando Chrome headless contra Vite + API locales)**, en escritorio 1280×960 y móvil 390×844 (además de comprobaciones de desbordamiento a 360×800 y 320×640):
  - Carga inicial única con indicador de carga, estado vacío, título y `lang="es"`, y tipografía Montserrat cargada desde Google Fonts.
  - Validación de título vacío/solo espacios sin petición al servidor; creación con botón y con `Enter`; contadores y orden de más reciente a más antigua en ambas secciones.
  - Edición en línea: foco y selección del texto, `Escape` cancela y devuelve el foco, vacío inválido sin `PUT`, guardar con `Enter` y con botón, guardar sin cambios sin petición.
  - Completar y descompletar: movimiento entre secciones, tachado y atenuación, fecha visible en hora de México. La prueba se ejecutó con el navegador en zona horaria UTC; por ejemplo, el navegador mostraba `17 dic 2026, 05:19` y la interfaz mostró `Completada el 16 dic 2026, 23:19`, igual al valor esperado para `America/Mexico_City`.
  - Eliminar: apertura de `<dialog>` con foco en Cancelar, cancelación con `Escape`, botón Cancelar y clic en el fondo sin generar `DELETE`; confirmación elimina la tarea y actualiza contadores.
  - Estados de error simulados interceptando peticiones (creación, cambio de estado, eliminación y carga inicial con reintento): mensajes en español, el diálogo permanece abierto si falla la eliminación y la interfaz se recupera al reintentar. Los únicos errores de consola fueron los fallos de red simulados.
  - Recarga de la página conservando tareas completadas, fechas y orden; sin desbordamiento horizontal en los tamaños probados (incluido un título de 200 caracteres a 320 px).
- **`bun run dev:all`**: ambos procesos arrancaron y respondieron (`GET` directo a la API y `GET` a través del proxy). El cierre del árbol de procesos se comprobó terminando el proceso lanzado y verificando que los puertos 3001 y 5173 quedaran libres.

Nota de honestidad: los scripts de navegador se ejecutaron desde un arnés temporal con `playwright-core` fuera del repositorio; no forman parte del proyecto ni de sus dependencias. Las pruebas E2E no se ejecutaron con Firefox/Safari ni con una pulsación real de `Ctrl+C` en una terminal interactiva.
