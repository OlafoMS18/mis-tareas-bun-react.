export interface Task {
  id: number;
  title: string;
  completed: boolean;
  /** Fecha de creación en formato ISO 8601 UTC. */
  created_at: string;
  /** Fecha de finalización en formato ISO 8601 UTC, o null si está pendiente. */
  completed_at: string | null;
}

export type TaskField = 'title' | 'completed';

export type FieldErrors = Partial<Record<TaskField, string>>;

export interface TasksResponse {
  tasks: Task[];
}

export interface TaskResponse {
  task: Task;
}

export interface DeleteTaskResponse {
  message: string;
}

export interface ApiErrorBody {
  error: string;
  fields?: FieldErrors;
}

export interface UpdateTaskInput {
  title?: string;
  completed?: boolean;
}

/** Resultado que consumen los componentes para mostrar errores sin lanzar excepciones. */
export type MutationResult =
  | { ok: true }
  | { ok: false; error: string; fields?: FieldErrors };
