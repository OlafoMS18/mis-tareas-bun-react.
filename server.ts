import { Database } from 'bun:sqlite';
import { join, resolve } from 'node:path';
import type {
  ApiErrorBody,
  DeleteTaskResponse,
  FieldErrors,
  Task,
  TaskResponse,
  TasksResponse,
} from './src/types/task';

const PORT = 3001;
const MAX_TITLE_LENGTH = 200;
const DEFAULT_DB_PATH = join(import.meta.dir, 'tasks.sqlite');

const TASK_COLUMNS = 'id, title, completed, created_at, completed_at';

interface TaskRow {
  id: number;
  title: string;
  completed: number;
  created_at: string;
  completed_at: string | null;
}

export interface TodoApp {
  fetch: (request: Request) => Promise<Response>;
  close: () => void;
}

export interface CreateAppOptions {
  /** Ruta al archivo SQLite. Por defecto: tasks.sqlite en la raíz del proyecto. */
  dbPath?: string;
}

type ValidationResult =
  | { ok: true; value: string }
  | { ok: false; message: string };

type JsonObjectResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: Response };

function jsonResponse<T>(body: T, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function errorResponse(
  message: string,
  status: number,
  fields?: FieldErrors,
  headers: Record<string, string> = {},
): Response {
  const body: ApiErrorBody = fields ? { error: message, fields } : { error: message };
  return jsonResponse(body, status, headers);
}

function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    completed: row.completed === 1,
    created_at: row.created_at,
    completed_at: row.completed_at,
  };
}

function parseTaskId(rawId: string): number | null {
  if (!/^[1-9]\d{0,15}$/.test(rawId)) {
    return null;
  }

  const id = Number(rawId);
  return Number.isSafeInteger(id) ? id : null;
}

function validateTitleField(value: unknown): ValidationResult {
  if (value === undefined) {
    return { ok: false, message: 'El título es obligatorio.' };
  }

  if (typeof value !== 'string') {
    return { ok: false, message: 'El título debe ser texto.' };
  }

  const title = value.trim();

  if (title.length === 0) {
    return { ok: false, message: 'El título no puede estar vacío.' };
  }

  if (title.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      message: `El título no puede superar los ${MAX_TITLE_LENGTH} caracteres.`,
    };
  }

  return { ok: true, value: title };
}

async function readJsonObject(request: Request): Promise<JsonObjectResult> {
  let parsed: unknown;

  try {
    parsed = await request.json();
  } catch {
    return {
      ok: false,
      response: errorResponse('El cuerpo de la solicitud debe ser un JSON válido.', 400),
    };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      response: errorResponse('El cuerpo de la solicitud debe ser un objeto JSON.', 400),
    };
  }

  return { ok: true, body: parsed as Record<string, unknown> };
}

export function createApp(options: CreateAppOptions = {}): TodoApp {
  const dbPath =
    options.dbPath ??
    (process.env.DB_PATH ? resolve(process.env.DB_PATH) : DEFAULT_DB_PATH);

  const db = new Database(dbPath, { create: true });
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
      created_at TEXT NOT NULL,
      completed_at TEXT NULL
    );
  `);

  const stmtList = db.prepare(
    `SELECT ${TASK_COLUMNS} FROM tasks ORDER BY created_at DESC, id DESC`,
  );
  const stmtGetById = db.prepare(`SELECT ${TASK_COLUMNS} FROM tasks WHERE id = ?`);
  const stmtInsert = db.prepare(
    'INSERT INTO tasks (title, completed, created_at, completed_at) VALUES (?, 0, ?, NULL)',
  );
  const stmtUpdate = db.prepare(
    'UPDATE tasks SET title = ?, completed = ?, completed_at = ? WHERE id = ?',
  );
  const stmtDelete = db.prepare('DELETE FROM tasks WHERE id = ?');
  const statements = [stmtList, stmtGetById, stmtInsert, stmtUpdate, stmtDelete];
  let isClosed = false;

  function getTaskRow(id: number): TaskRow | null {
    return (stmtGetById.get(id) as TaskRow | null) ?? null;
  }

  function listTasks(): Task[] {
    const rows = stmtList.all() as TaskRow[];
    return rows.map(rowToTask);
  }

  function createTask(title: string): Task {
    const createdAt = new Date().toISOString();
    const result = stmtInsert.run(title, createdAt);
    const created = getTaskRow(Number(result.lastInsertRowid));

    if (!created) {
      throw new Error('No se pudo recuperar la tarea recién creada.');
    }

    return rowToTask(created);
  }

  function handleList(): Response {
    const body: TasksResponse = { tasks: listTasks() };
    return jsonResponse(body);
  }

  async function handleCreate(request: Request): Promise<Response> {
    const parsed = await readJsonObject(request);
    if (!parsed.ok) {
      return parsed.response;
    }

    const titleResult = validateTitleField(parsed.body.title);
    if (!titleResult.ok) {
      return errorResponse('Revisa los datos de la tarea.', 400, {
        title: titleResult.message,
      });
    }

    const body: TaskResponse = { task: createTask(titleResult.value) };
    return jsonResponse(body, 201);
  }

  async function handleUpdate(request: Request, id: number): Promise<Response> {
    const existing = getTaskRow(id);
    if (!existing) {
      return errorResponse('Tarea no encontrada.', 404);
    }

    const parsed = await readJsonObject(request);
    if (!parsed.ok) {
      return parsed.response;
    }

    const body = parsed.body;
    const hasTitle = Object.hasOwn(body, 'title');
    const hasCompleted = Object.hasOwn(body, 'completed');

    if (!hasTitle && !hasCompleted) {
      return errorResponse(
        'Debes enviar al menos un campo para actualizar (title o completed).',
        400,
      );
    }

    const fields: FieldErrors = {};
    let nextTitle = existing.title;
    let nextCompleted = existing.completed === 1;

    if (hasTitle) {
      const titleResult = validateTitleField(body.title);
      if (titleResult.ok) {
        nextTitle = titleResult.value;
      } else {
        fields.title = titleResult.message;
      }
    }

    if (hasCompleted) {
      if (typeof body.completed === 'boolean') {
        nextCompleted = body.completed;
      } else {
        fields.completed = 'El estado completado debe ser un valor booleano.';
      }
    }

    if (fields.title || fields.completed) {
      return errorResponse('Revisa los datos de la tarea.', 400, fields);
    }

    let nextCompletedAt = existing.completed_at;

    if (hasCompleted) {
      if (nextCompleted) {
        // Conserva la fecha original si la tarea ya estaba completada.
        nextCompletedAt =
          existing.completed === 1 && existing.completed_at
            ? existing.completed_at
            : new Date().toISOString();
      } else {
        nextCompletedAt = null;
      }
    }

    const titleChanged = nextTitle !== existing.title;
    const statusChanged = (nextCompleted ? 1 : 0) !== existing.completed;

    if (titleChanged || statusChanged) {
      stmtUpdate.run(nextTitle, nextCompleted ? 1 : 0, nextCompletedAt, id);
    }

    const updated = getTaskRow(id);
    if (!updated) {
      throw new Error('No se pudo recuperar la tarea actualizada.');
    }

    const responseBody: TaskResponse = { task: rowToTask(updated) };
    return jsonResponse(responseBody);
  }

  function handleDelete(id: number): Response {
    const result = stmtDelete.run(id);

    if (Number(result.changes) === 0) {
      return errorResponse('Tarea no encontrada.', 404);
    }

    const body: DeleteTaskResponse = { message: 'Tarea eliminada correctamente.' };
    return jsonResponse(body);
  }

  async function handleRequest(request: Request): Promise<Response> {
    try {
      const url = new URL(request.url);
      const pathname =
        url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
      const method = request.method.toUpperCase();

      if (pathname === '/api/tasks') {
        if (method === 'GET') {
          return handleList();
        }
        if (method === 'POST') {
          return await handleCreate(request);
        }
        return errorResponse('Método no permitido.', 405, undefined, {
          Allow: 'GET, POST',
        });
      }

      const taskMatch = /^\/api\/tasks\/([^/]+)$/.exec(pathname);

      if (taskMatch) {
        const id = parseTaskId(taskMatch[1]);

        if (id === null) {
          return errorResponse('El identificador de la tarea no es válido.', 400);
        }

        if (method === 'PUT') {
          return await handleUpdate(request, id);
        }
        if (method === 'DELETE') {
          return handleDelete(id);
        }
        return errorResponse('Método no permitido.', 405, undefined, {
          Allow: 'PUT, DELETE',
        });
      }

      return errorResponse('Recurso no encontrado.', 404);
    } catch (error) {
      console.error('[API] Error no controlado:', error);
      return errorResponse(
        'Ocurrió un error interno. Inténtalo de nuevo más tarde.',
        500,
      );
    }
  }

  return {
    fetch: handleRequest,
    close: () => {
      if (isClosed) {
        return;
      }
      isClosed = true;

      // En Windows las sentencias preparadas deben finalizarse para liberar el archivo.
      for (const statement of statements) {
        try {
          statement.finalize();
        } catch {
          // La sentencia ya pudo haber sido finalizada por SQLite.
        }
      }

      db.close();
    },
  };
}

if (import.meta.main) {
  const app = createApp();

  const server = Bun.serve({
    port: PORT,
    fetch: (request) => app.fetch(request),
    error: (error) => {
      console.error('[Servidor] Error no controlado:', error);
      return errorResponse(
        'Ocurrió un error interno. Inténtalo de nuevo más tarde.',
        500,
      );
    },
  });

  console.log(`API de Mis tareas disponible en http://localhost:${server.port}`);

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    server.stop(true);
    app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
