import type {
  ApiErrorBody,
  DeleteTaskResponse,
  FieldErrors,
  Task,
  TaskResponse,
  TasksResponse,
  UpdateTaskInput,
} from '../types/task';

const NETWORK_ERROR_MESSAGE =
  'No se pudo conectar con el servidor. Verifica que el backend esté en ejecución.';
const UNEXPECTED_RESPONSE_MESSAGE =
  'El servidor devolvió una respuesta inesperada. Inténtalo de nuevo.';

export class ApiError extends Error {
  readonly status: number;
  readonly fields?: FieldErrors;

  constructor(message: string, status = 0, fields?: FieldErrors) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readFieldErrors(value: unknown): FieldErrors | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const fields: FieldErrors = {};

  if (typeof value.title === 'string') {
    fields.title = value.title;
  }
  if (typeof value.completed === 'string') {
    fields.completed = value.completed;
  }

  return fields.title || fields.completed ? fields : undefined;
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;

  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      cache: 'no-store',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(NETWORK_ERROR_MESSAGE);
  }

  const data = await readResponseBody(response);

  if (!response.ok) {
    const errorBody: ApiErrorBody | null = isRecord(data)
      ? {
          error:
            typeof data.error === 'string' && data.error.trim().length > 0
              ? data.error
              : 'No se pudo completar la solicitud. Inténtalo de nuevo.',
          fields: readFieldErrors(data.fields),
        }
      : null;

    throw new ApiError(
      errorBody?.error ?? 'No se pudo completar la solicitud. Inténtalo de nuevo.',
      response.status,
      errorBody?.fields,
    );
  }

  if (data === undefined || data === null || typeof data !== 'object') {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, response.status);
  }

  return data as T;
}

export async function fetchTasks(): Promise<Task[]> {
  const data = await request<Partial<TasksResponse>>('/api/tasks');

  if (!Array.isArray(data.tasks)) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE);
  }

  return data.tasks;
}

export async function createTask(title: string): Promise<Task> {
  const data = await request<Partial<TaskResponse>>('/api/tasks', {
    method: 'POST',
    body: { title },
  });

  if (!isRecord(data.task)) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE);
  }

  return data.task;
}

export async function updateTask(id: number, input: UpdateTaskInput): Promise<Task> {
  const data = await request<Partial<TaskResponse>>(
    `/api/tasks/${encodeURIComponent(String(id))}`,
    {
      method: 'PUT',
      body: input,
    },
  );

  if (!isRecord(data.task)) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE);
  }

  return data.task;
}

export async function deleteTask(id: number): Promise<string> {
  const data = await request<Partial<DeleteTaskResponse>>(
    `/api/tasks/${encodeURIComponent(String(id))}`,
    { method: 'DELETE' },
  );

  return typeof data.message === 'string'
    ? data.message
    : 'Tarea eliminada correctamente.';
}
