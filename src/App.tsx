import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import {
  AlertIcon,
  CheckIcon,
  RefreshIcon,
  XIcon,
} from './components/Icons';
import { TaskForm } from './components/TaskForm';
import { TaskList } from './components/TaskList';
import {
  ApiError,
  createTask,
  deleteTask,
  fetchTasks,
  updateTask,
} from './lib/api';
import type { MutationResult, Task } from './types/task';

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((first, second) => {
    if (first.created_at !== second.created_at) {
      return first.created_at < second.created_at ? 1 : -1;
    }
    return second.id - first.id;
  });
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.message ? error.message : fallback;
}

function failureFrom(error: unknown, fallback: string): MutationResult {
  if (error instanceof ApiError) {
    const message = error.message || fallback;
    return error.fields
      ? { ok: false, error: message, fields: error.fields }
      : { ok: false, error: message };
  }

  return { ok: false, error: fallback };
}

function TasksLoadingState() {
  return (
    <div role="status" aria-live="polite" className="space-y-8">
      <span className="sr-only">Cargando tareas…</span>
      {[0, 1].map((sectionIndex) => (
        <div key={sectionIndex} aria-hidden="true" className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-5 w-28 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-6 w-8 animate-pulse rounded-full bg-slate-200" />
          </div>
          <div className="h-[78px] animate-pulse rounded-2xl border border-slate-200/70 bg-white/70" />
          {sectionIndex === 0 && (
            <div className="h-[78px] animate-pulse rounded-2xl border border-slate-200/70 bg-white/70" />
          )}
        </div>
      ))}
    </div>
  );
}

interface LoadErrorStateProps {
  message: string;
  onRetry: () => void;
}

function LoadErrorState({ message, onRetry }: LoadErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-3xl border border-rose-200 bg-white/90 px-6 py-10 text-center shadow-sm shadow-slate-900/[0.03]"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 ring-1 ring-rose-100">
        <AlertIcon className="h-7 w-7" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-slate-800">
        No se pudieron cargar las tareas
      </h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-slate-500">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white shadow-lg shadow-indigo-500/20 transition-colors duration-200 hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      >
        <RefreshIcon className="h-4 w-4" />
        <span>Reintentar</span>
      </button>
    </div>
  );
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const loadedTasks = await fetchTasks();
      setTasks(sortTasks(loadedTasks));
    } catch (error) {
      setLoadError(
        getErrorMessage(
          error,
          'No se pudieron cargar las tareas. Inténtalo de nuevo.',
        ),
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  async function handleCreate(title: string): Promise<MutationResult> {
    try {
      const created = await createTask(title);
      setTasks((previous) => sortTasks([...previous, created]));
      setFeedback('Tarea agregada correctamente.');
      return { ok: true };
    } catch (error) {
      return failureFrom(error, 'No se pudo agregar la tarea. Inténtalo de nuevo.');
    }
  }

  async function handleRename(id: number, title: string): Promise<MutationResult> {
    try {
      const updated = await updateTask(id, { title });
      setTasks((previous) =>
        previous.map((task) => (task.id === updated.id ? updated : task)),
      );
      setFeedback('Título actualizado correctamente.');
      return { ok: true };
    } catch (error) {
      return failureFrom(
        error,
        'No se pudo actualizar el título. Inténtalo de nuevo.',
      );
    }
  }

  async function handleToggle(
    id: number,
    completed: boolean,
  ): Promise<MutationResult> {
    try {
      const updated = await updateTask(id, { completed });
      setTasks((previous) =>
        previous.map((task) => (task.id === updated.id ? updated : task)),
      );
      setFeedback(
        updated.completed
          ? 'Tarea marcada como completada.'
          : 'Tarea marcada como pendiente.',
      );
      return { ok: true };
    } catch (error) {
      return failureFrom(
        error,
        'No se pudo actualizar la tarea. Inténtalo de nuevo.',
      );
    }
  }

  function handleRequestDelete(task: Task) {
    setDeleteError(null);
    setTaskToDelete(task);
  }

  function handleCancelDelete() {
    if (isDeleting) {
      return;
    }

    setTaskToDelete(null);
    setDeleteError(null);
  }

  async function handleConfirmDelete() {
    if (!taskToDelete || isDeleting) {
      return;
    }

    const idToDelete = taskToDelete.id;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      await deleteTask(idToDelete);
      setTasks((previous) => previous.filter((task) => task.id !== idToDelete));
      setTaskToDelete(null);
      setFeedback('Tarea eliminada correctamente.');
    } catch (error) {
      setDeleteError(
        getErrorMessage(
          error,
          'No se pudo eliminar la tarea. Inténtalo de nuevo.',
        ),
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-slate-50 text-slate-900">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-28 -top-28 h-72 w-72 rounded-full bg-indigo-300/30 blur-3xl sm:h-96 sm:w-96" />
        <div className="absolute -right-36 top-1/3 h-80 w-80 rounded-full bg-sky-200/50 blur-3xl" />
        <div className="absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-violet-200/40 blur-3xl" />
      </div>

      <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 py-8 sm:px-6 sm:py-12 lg:py-16">
        <header className="mb-8 flex items-start gap-4 sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25 sm:h-16 sm:w-16">
            <CheckIcon className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={3} />
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-600">
              Organizador personal
            </p>
            <h1 className="mt-0.5 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Mis tareas
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              Organiza tu día, una tarea a la vez.
            </p>
          </div>
        </header>

        <TaskForm onCreate={handleCreate} />

        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="mt-4"
        >
          {feedback && (
            <div className="task-enter flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-sm shadow-emerald-900/[0.03]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <CheckIcon className="h-4 w-4" />
              </span>
              <p className="min-w-0 flex-1 break-words">{feedback}</p>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Cerrar mensaje de confirmación"
                className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-emerald-700 transition-colors duration-200 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-50"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-8 flex-1">
          {isLoading ? (
            <TasksLoadingState />
          ) : loadError ? (
            <LoadErrorState message={loadError} onRetry={() => void loadTasks()} />
          ) : (
            <TaskList
              tasks={tasks}
              onRename={handleRename}
              onToggle={handleToggle}
              onRequestDelete={handleRequestDelete}
            />
          )}
        </div>

        <footer className="mt-12 text-center text-xs font-medium leading-5 text-slate-500">
          Tus tareas se guardan automáticamente en una base de datos SQLite local.
        </footer>
      </main>

      <ConfirmDialog
        open={taskToDelete !== null}
        taskTitle={taskToDelete?.title ?? ''}
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={handleCancelDelete}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
