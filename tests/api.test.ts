import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, type TodoApp } from '../server';
import type {
  ApiErrorBody,
  DeleteTaskResponse,
  Task,
  TaskResponse,
  TasksResponse,
} from '../src/types/task';

let tempDir: string;
let dbPath: string;
let app: TodoApp | null = null;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'mis-tareas-test-'));
  dbPath = join(tempDir, 'tasks-test.sqlite');
  app = createApp({ dbPath });
});

afterEach(() => {
  if (app) {
    app.close();
    app = null;
  }
  rmSync(tempDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

function requireApp(): TodoApp {
  if (!app) {
    throw new Error('La aplicación de pruebas no está inicializada.');
  }
  return app;
}

async function api<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<{ response: Response; body: T }> {
  const response = await requireApp().fetch(
    new Request(`http://localhost${path}`, init),
  );
  const text = await response.text();
  const body = (text ? JSON.parse(text) : null) as T;
  return { response, body };
}

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function createTask(title: string): Promise<Task> {
  const { response, body } = await api<TaskResponse>(
    '/api/tasks',
    jsonRequest('POST', { title }),
  );
  expect(response.status).toBe(201);
  return body.task;
}

function isIsoUtc(value: string | null): boolean {
  return value !== null && new Date(value).toISOString() === value;
}

describe('API de tareas', () => {
  test('GET /api/tasks comienza vacío y responde JSON', async () => {
    const { response, body } = await api<TasksResponse>('/api/tasks');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(body).toEqual({ tasks: [] });
  });

  test('POST /api/tasks crea una tarea, recorta espacios y usa UTC', async () => {
    const before = Date.now();
    const { response, body } = await api<TaskResponse>(
      '/api/tasks',
      jsonRequest('POST', { title: '  Comprar café  ' }),
    );
    const after = Date.now();

    expect(response.status).toBe(201);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(body.task.id).toBeGreaterThan(0);
    expect(body.task.title).toBe('Comprar café');
    expect(body.task.completed).toBe(false);
    expect(body.task.completed_at).toBeNull();
    expect(isIsoUtc(body.task.created_at)).toBe(true);

    const createdAt = new Date(body.task.created_at).getTime();
    expect(createdAt).toBeGreaterThanOrEqual(before);
    expect(createdAt).toBeLessThanOrEqual(after);

    const list = await api<TasksResponse>('/api/tasks');
    expect(list.body.tasks).toEqual([body.task]);
  });

  test('POST acepta un título de exactamente 200 caracteres', async () => {
    const title = 'a'.repeat(200);
    const task = await createTask(title);
    expect(task.title).toBe(title);
    expect(task.title.length).toBe(200);
  });

  test('POST rechaza títulos faltantes, vacíos, no textuales o demasiado largos', async () => {
    const invalidCases: Array<{ payload: unknown; fieldMessage: string }> = [
      { payload: {}, fieldMessage: 'El título es obligatorio.' },
      { payload: { title: null }, fieldMessage: 'El título debe ser texto.' },
      { payload: { title: 42 }, fieldMessage: 'El título debe ser texto.' },
      {
        payload: { title: '   \t\n  ' },
        fieldMessage: 'El título no puede estar vacío.',
      },
      {
        payload: { title: 'a'.repeat(201) },
        fieldMessage: 'El título no puede superar los 200 caracteres.',
      },
    ];

    for (const { payload, fieldMessage } of invalidCases) {
      const { response, body } = await api<ApiErrorBody>(
        '/api/tasks',
        jsonRequest('POST', payload),
      );

      expect(response.status).toBe(400);
      expect(body.error).toBe('Revisa los datos de la tarea.');
      expect(body.fields?.title).toBe(fieldMessage);
    }

    const list = await api<TasksResponse>('/api/tasks');
    expect(list.body.tasks).toEqual([]);
  });

  test('POST rechaza JSON inválido o que no sea un objeto', async () => {
    const invalidBodies = ['{no-es-json', '[]', 'null', '"solo texto"', '123'];

    for (const rawBody of invalidBodies) {
      const { response, body } = await api<ApiErrorBody>('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
      });

      expect(response.status).toBe(400);
      expect(typeof body.error).toBe('string');
    }

    const invalidJson = await api<ApiErrorBody>('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{no-es-json',
    });
    expect(invalidJson.body.error).toBe(
      'El cuerpo de la solicitud debe ser un JSON válido.',
    );

    const arrayBody = await api<ApiErrorBody>('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '[]',
    });
    expect(arrayBody.body.error).toBe(
      'El cuerpo de la solicitud debe ser un objeto JSON.',
    );

    const list = await api<TasksResponse>('/api/tasks');
    expect(list.body.tasks).toEqual([]);
  });

  test('GET ordena las tareas más recientes primero', async () => {
    const first = await createTask('Primera');
    const second = await createTask('Segunda');
    const third = await createTask('Tercera');

    const { body } = await api<TasksResponse>('/api/tasks');

    expect(body.tasks.map((task) => task.id)).toEqual([
      third.id,
      second.id,
      first.id,
    ]);

    for (let index = 1; index < body.tasks.length; index += 1) {
      const previous = body.tasks[index - 1];
      const current = body.tasks[index];
      const isOlder =
        previous.created_at > current.created_at ||
        (previous.created_at === current.created_at && previous.id > current.id);
      expect(isOlder).toBe(true);
    }
  });

  test('PUT actualiza el título sin alterar el estado ni la fecha de finalización', async () => {
    const created = await createTask('Título original');
    const completed = await api<TaskResponse>(
      `/api/tasks/${created.id}`,
      jsonRequest('PUT', { completed: true }),
    );
    const completedAt = completed.body.task.completed_at;
    expect(completedAt).not.toBeNull();

    const renamed = await api<TaskResponse>(
      `/api/tasks/${created.id}`,
      jsonRequest('PUT', { title: '  Título actualizado  ' }),
    );

    expect(renamed.response.status).toBe(200);
    expect(renamed.body.task.title).toBe('Título actualizado');
    expect(renamed.body.task.completed).toBe(true);
    expect(renamed.body.task.completed_at).toBe(completedAt);
    expect(renamed.body.task.created_at).toBe(created.created_at);
  });

  test('PUT completa, conserva la fecha si ya estaba completada, descompleta y vuelve a completar', async () => {
    const task = await createTask('Con fechas');

    const beforeComplete = Date.now();
    const firstComplete = await api<TaskResponse>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { completed: true }),
    );
    const afterComplete = Date.now();

    expect(firstComplete.response.status).toBe(200);
    expect(firstComplete.body.task.completed).toBe(true);
    expect(isIsoUtc(firstComplete.body.task.completed_at)).toBe(true);

    const firstCompletedAt = firstComplete.body.task.completed_at as string;
    const firstCompletedTime = new Date(firstCompletedAt).getTime();
    expect(firstCompletedTime).toBeGreaterThanOrEqual(beforeComplete);
    expect(firstCompletedTime).toBeLessThanOrEqual(afterComplete);

    const repeatedComplete = await api<TaskResponse>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { completed: true }),
    );
    expect(repeatedComplete.body.task.completed_at).toBe(firstCompletedAt);

    const renamed = await api<TaskResponse>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { title: 'Sigue completada' }),
    );
    expect(renamed.body.task.completed).toBe(true);
    expect(renamed.body.task.completed_at).toBe(firstCompletedAt);

    const undone = await api<TaskResponse>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { completed: false }),
    );
    expect(undone.response.status).toBe(200);
    expect(undone.body.task.completed).toBe(false);
    expect(undone.body.task.completed_at).toBeNull();

    const persistedUndone = await api<TasksResponse>('/api/tasks');
    expect(persistedUndone.body.tasks[0].completed).toBe(false);
    expect(persistedUndone.body.tasks[0].completed_at).toBeNull();

    await Bun.sleep(5);

    const secondComplete = await api<TaskResponse>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { completed: true }),
    );
    expect(secondComplete.body.task.completed).toBe(true);
    expect(isIsoUtc(secondComplete.body.task.completed_at)).toBe(true);
    expect(secondComplete.body.task.completed_at).not.toBeNull();
    expect(
      new Date(secondComplete.body.task.completed_at as string).getTime(),
    ).toBeGreaterThan(firstCompletedTime);
  });

  test('PUT permite actualizar título y estado en la misma solicitud', async () => {
    const task = await createTask('Tarea conjunta');

    const { response, body } = await api<TaskResponse>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { title: 'Título y estado', completed: true }),
    );

    expect(response.status).toBe(200);
    expect(body.task.title).toBe('Título y estado');
    expect(body.task.completed).toBe(true);
    expect(isIsoUtc(body.task.completed_at)).toBe(true);
  });

  test('PUT valida campos y no modifica la tarea si hay errores', async () => {
    const task = await createTask('Intacta');

    const emptyBody = await api<ApiErrorBody>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', {}),
    );
    expect(emptyBody.response.status).toBe(400);
    expect(emptyBody.body.error).toBe(
      'Debes enviar al menos un campo para actualizar (title o completed).',
    );

    const unknownField = await api<ApiErrorBody>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { otraCosa: true }),
    );
    expect(unknownField.response.status).toBe(400);
    expect(unknownField.body.error).toBe(
      'Debes enviar al menos un campo para actualizar (title o completed).',
    );

    for (const invalidCompleted of [1, 0, 'true', null]) {
      const result = await api<ApiErrorBody>(
        `/api/tasks/${task.id}`,
        jsonRequest('PUT', { completed: invalidCompleted }),
      );
      expect(result.response.status).toBe(400);
      expect(result.body.fields?.completed).toBe(
        'El estado completado debe ser un valor booleano.',
      );
    }

    const whitespaceTitle = await api<ApiErrorBody>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { title: '   ' }),
    );
    expect(whitespaceTitle.response.status).toBe(400);
    expect(whitespaceTitle.body.fields?.title).toBe(
      'El título no puede estar vacío.',
    );

    const longTitle = await api<ApiErrorBody>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { title: 'x'.repeat(201) }),
    );
    expect(longTitle.response.status).toBe(400);
    expect(longTitle.body.fields?.title).toBe(
      'El título no puede superar los 200 caracteres.',
    );

    const bothInvalid = await api<ApiErrorBody>(
      `/api/tasks/${task.id}`,
      jsonRequest('PUT', { title: '', completed: 'sí' }),
    );
    expect(bothInvalid.response.status).toBe(400);
    expect(bothInvalid.body.fields?.title).toBe(
      'El título no puede estar vacío.',
    );
    expect(bothInvalid.body.fields?.completed).toBe(
      'El estado completado debe ser un valor booleano.',
    );

    const list = await api<TasksResponse>('/api/tasks');
    expect(list.body.tasks).toEqual([task]);
  });

  test('DELETE elimina solo la tarea indicada y responde 404 si ya no existe', async () => {
    const first = await createTask('Eliminar');
    const second = await createTask('Conservar');

    const deleted = await api<DeleteTaskResponse>(`/api/tasks/${first.id}`, {
      method: 'DELETE',
    });
    expect(deleted.response.status).toBe(200);
    expect(deleted.body).toEqual({ message: 'Tarea eliminada correctamente.' });

    const list = await api<TasksResponse>('/api/tasks');
    expect(list.body.tasks.map((task) => task.id)).toEqual([second.id]);

    const deletedAgain = await api<ApiErrorBody>(`/api/tasks/${first.id}`, {
      method: 'DELETE',
    });
    expect(deletedAgain.response.status).toBe(404);
    expect(deletedAgain.body).toEqual({ error: 'Tarea no encontrada.' });

    const missing = await api<ApiErrorBody>('/api/tasks/999999', {
      method: 'DELETE',
    });
    expect(missing.response.status).toBe(404);
    expect(missing.body).toEqual({ error: 'Tarea no encontrada.' });
  });

  test('los identificadores inválidos y las rutas inexistentes devuelven errores controlados', async () => {
    for (const rawId of ['abc', '0', '-1', '1.5', '01']) {
      const put = await api<ApiErrorBody>(
        `/api/tasks/${rawId}`,
        jsonRequest('PUT', { title: 'Válido' }),
      );
      expect(put.response.status).toBe(400);
      expect(put.body).toEqual({
        error: 'El identificador de la tarea no es válido.',
      });

      const del = await api<ApiErrorBody>(`/api/tasks/${rawId}`, {
        method: 'DELETE',
      });
      expect(del.response.status).toBe(400);
      expect(del.body).toEqual({
        error: 'El identificador de la tarea no es válido.',
      });
    }

    const missingPut = await api<ApiErrorBody>(
      '/api/tasks/999999',
      jsonRequest('PUT', { title: 'No existe' }),
    );
    expect(missingPut.response.status).toBe(404);
    expect(missingPut.body).toEqual({ error: 'Tarea no encontrada.' });

    const unknownRoute = await api<ApiErrorBody>('/api/desconocida');
    expect(unknownRoute.response.status).toBe(404);
    expect(unknownRoute.body).toEqual({ error: 'Recurso no encontrado.' });
  });

  test('los métodos no permitidos devuelven 405 con cabecera Allow', async () => {
    const task = await createTask('Métodos');

    const patchCollection = await api<ApiErrorBody>('/api/tasks', {
      method: 'PATCH',
    });
    expect(patchCollection.response.status).toBe(405);
    expect(patchCollection.body).toEqual({ error: 'Método no permitido.' });
    expect(patchCollection.response.headers.get('allow')).toBe('GET, POST');

    const postItem = await api<ApiErrorBody>(
      `/api/tasks/${task.id}`,
      jsonRequest('POST', { title: 'No permitido' }),
    );
    expect(postItem.response.status).toBe(405);
    expect(postItem.response.headers.get('allow')).toBe('PUT, DELETE');

    const deleteCollection = await api<ApiErrorBody>('/api/tasks', {
      method: 'DELETE',
    });
    expect(deleteCollection.response.status).toBe(405);
    expect(deleteCollection.response.headers.get('allow')).toBe('GET, POST');
  });

  test('los datos y las fechas persisten al cerrar y reabrir SQLite', async () => {
    const pending = await createTask('Pendiente persistente');
    const completed = await createTask('Completada persistente');
    const completedResponse = await api<TaskResponse>(
      `/api/tasks/${completed.id}`,
      jsonRequest('PUT', { completed: true }),
    );
    const completedTask = completedResponse.body.task;

    requireApp().close();
    app = createApp({ dbPath });

    const { response, body } = await api<TasksResponse>('/api/tasks');
    expect(response.status).toBe(200);
    expect(body.tasks).toEqual([completedTask, pending]);

    const afterReopen = await createTask('Creada tras reabrir');
    expect(afterReopen.id).toBeGreaterThan(completed.id);

    const finalList = await api<TasksResponse>('/api/tasks');
    expect(finalList.body.tasks).toHaveLength(3);
  });

  test('los títulos con apariencia de SQL se guardan como texto sin afectar la tabla', async () => {
    const injectionTitle = "'); DROP TABLE tasks; --";
    const task = await createTask(injectionTitle);

    expect(task.title).toBe(injectionTitle);

    const another = await createTask('La tabla sigue funcionando');
    const list = await api<TasksResponse>('/api/tasks');
    expect(list.body.tasks.map((item) => item.title)).toEqual([
      another.title,
      injectionTitle,
    ]);
  });
});
