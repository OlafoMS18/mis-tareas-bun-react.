import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { formatMexicoDateTime } from '../lib/formatDate';
import type { MutationResult, Task } from '../types/task';
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  PencilIcon,
  SpinnerIcon,
  TrashIcon,
  XIcon,
} from './Icons';

const MAX_TITLE_LENGTH = 200;

const actionButtonClasses =
  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40';

interface TaskItemProps {
  task: Task;
  onRename: (id: number, title: string) => Promise<MutationResult>;
  onToggle: (id: number, completed: boolean) => Promise<MutationResult>;
  onRequestDelete: (task: Task) => void;
}

export function TaskItem({
  task,
  onRename,
  onToggle,
  onRequestDelete,
}: TaskItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [editError, setEditError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isToggling, setIsToggling] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const shouldRestoreFocusRef = useRef(false);

  useEffect(() => {
    if (isEditing) {
      const input = editInputRef.current;
      input?.focus();
      input?.select();
      return;
    }

    if (shouldRestoreFocusRef.current) {
      shouldRestoreFocusRef.current = false;
      editButtonRef.current?.focus();
    }
  }, [isEditing]);

  function startEditing() {
    setDraftTitle(task.title);
    setEditError(null);
    setActionError(null);
    setIsEditing(true);
  }

  function cancelEditing() {
    if (isSaving) {
      return;
    }

    shouldRestoreFocusRef.current = true;
    setEditError(null);
    setIsEditing(false);
  }

  function handleDraftChange(event: ChangeEvent<HTMLInputElement>) {
    setDraftTitle(event.target.value);
    if (editError) {
      setEditError(null);
    }
  }

  function handleEditKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && !isSaving) {
      event.preventDefault();
      cancelEditing();
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    const trimmedTitle = draftTitle.trim();

    if (trimmedTitle.length === 0) {
      setEditError('El título no puede estar vacío.');
      editInputRef.current?.focus();
      return;
    }

    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      setEditError('El título no puede superar los 200 caracteres.');
      editInputRef.current?.focus();
      return;
    }

    // Sin cambios reales: no se hace una petición innecesaria al servidor.
    if (trimmedTitle === task.title) {
      shouldRestoreFocusRef.current = true;
      setEditError(null);
      setIsEditing(false);
      return;
    }

    setIsSaving(true);
    setEditError(null);

    try {
      const result = await onRename(task.id, trimmedTitle);

      if (result.ok) {
        shouldRestoreFocusRef.current = true;
        setEditError(null);
        setIsEditing(false);
      } else {
        setEditError(result.fields?.title ?? result.error);
      }
    } catch {
      setEditError('No se pudo actualizar el título. Inténtalo de nuevo.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggle() {
    if (isToggling || isSaving) {
      return;
    }

    setIsToggling(true);
    setActionError(null);

    try {
      const result = await onToggle(task.id, !task.completed);

      if (!result.ok) {
        setActionError(result.error);
      }
    } catch {
      setActionError('No se pudo actualizar la tarea. Inténtalo de nuevo.');
    } finally {
      setIsToggling(false);
    }
  }

  const itemClasses = isEditing
    ? 'border-indigo-300 bg-white shadow-none ring-4 ring-indigo-500/10'
    : task.completed
      ? 'border-slate-200/70 bg-white/65 shadow-none hover:bg-white/85'
      : 'border-slate-200/90 bg-white shadow-sm shadow-slate-900/[0.03] hover:border-indigo-200 hover:shadow-md hover:shadow-slate-900/[0.05]';

  return (
    <li
      className={`task-enter rounded-2xl border p-4 transition-all duration-200 sm:px-5 ${itemClasses}`}
    >
      {isEditing ? (
        <form onSubmit={(event) => void handleSaveEdit(event)} noValidate>
          <label htmlFor={`edit-task-${task.id}`} className="sr-only">
            Editar título de la tarea
          </label>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <input
                ref={editInputRef}
                id={`edit-task-${task.id}`}
                name="title"
                type="text"
                value={draftTitle}
                onChange={handleDraftChange}
                onKeyDown={handleEditKeyDown}
                maxLength={MAX_TITLE_LENGTH}
                autoComplete="off"
                disabled={isSaving}
                aria-invalid={editError ? true : undefined}
                aria-describedby={
                  editError
                    ? `edit-task-error-${task.id}`
                    : `edit-task-help-${task.id}`
                }
                className={`h-11 w-full rounded-xl border bg-white px-3.5 text-[15px] font-medium text-slate-900 transition-all duration-200 focus:outline-none focus:ring-4 read-only:cursor-wait read-only:bg-slate-50 read-only:text-slate-500 sm:text-base ${
                  editError
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    : 'border-indigo-300 focus:border-indigo-500 focus:ring-indigo-500/15'
                }`}
              />

              <div className="mt-1.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-h-4 min-w-0 flex-1">
                  {editError ? (
                    <p
                      id={`edit-task-error-${task.id}`}
                      role="alert"
                      className="flex items-start gap-1.5 font-medium text-rose-600"
                    >
                      <AlertIcon className="mt-px h-3.5 w-3.5 shrink-0" />
                      <span>{editError}</span>
                    </p>
                  ) : (
                    <p id={`edit-task-help-${task.id}`} className="text-slate-500">
                      Enter para guardar · Esc para cancelar
                    </p>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className="shrink-0 tabular-nums text-slate-500"
                >
                  {draftTitle.length}/{MAX_TITLE_LENGTH}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:shrink-0">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white shadow-sm shadow-indigo-500/20 transition-colors duration-200 hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
              >
                {isSaving ? (
                  <SpinnerIcon className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckIcon className="h-4 w-4" />
                )}
                <span>{isSaving ? 'Guardando…' : 'Guardar'}</span>
              </button>

              <button
                type="button"
                onClick={cancelEditing}
                disabled={isSaving}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 transition-colors duration-200 hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
              >
                <XIcon className="h-4 w-4" />
                <span>Cancelar</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex items-start gap-3 sm:gap-4">
          <label className="mt-0.5 inline-flex shrink-0 cursor-pointer items-center justify-center">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={task.completed}
              onChange={() => void handleToggle()}
              disabled={isToggling || isSaving}
              aria-label={
                task.completed
                  ? `Marcar como pendiente: ${task.title}`
                  : `Marcar como completada: ${task.title}`
              }
            />
            <span
              aria-hidden="true"
              className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-all duration-200 peer-focus-visible:ring-4 peer-focus-visible:ring-indigo-500/25 peer-focus-visible:ring-offset-2 peer-checked:border-emerald-600 peer-checked:bg-emerald-600 peer-checked:text-white peer-enabled:hover:border-indigo-500 peer-checked:peer-enabled:hover:border-emerald-700 peer-checked:peer-enabled:hover:bg-emerald-700 peer-disabled:opacity-70 ${
                task.completed
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-500 bg-white text-transparent'
              }`}
            >
              {isToggling ? (
                <SpinnerIcon
                  className={`h-3.5 w-3.5 animate-spin ${
                    task.completed ? 'text-white' : 'text-indigo-500'
                  }`}
                />
              ) : (
                <CheckIcon
                  className={`h-4 w-4 ${task.completed ? 'opacity-100' : 'opacity-0'}`}
                />
              )}
            </span>
          </label>

          <div className="min-w-0 flex-1">
            <p
              className={`break-words text-[15px] font-semibold leading-6 transition-colors duration-200 sm:text-base ${
                task.completed
                  ? 'text-slate-500 line-through decoration-slate-400 decoration-2'
                  : 'text-slate-800'
              }`}
            >
              {task.title}
            </p>

            {task.completed && task.completed_at && (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium leading-5 text-slate-500">
                <ClockIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Completada el{' '}
                  <time
                    dateTime={task.completed_at}
                    className="font-semibold text-slate-600"
                  >
                    {formatMexicoDateTime(task.completed_at)}
                  </time>
                </span>
              </p>
            )}

            {actionError && (
              <p
                role="alert"
                className="mt-2 flex items-start gap-1.5 text-xs font-medium leading-5 text-rose-600"
              >
                <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{actionError}</span>
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              ref={editButtonRef}
              type="button"
              onClick={startEditing}
              disabled={isToggling || isSaving}
              aria-label={`Editar tarea: ${task.title}`}
              title="Editar tarea"
              className={`${actionButtonClasses} text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 focus-visible:ring-indigo-500`}
            >
              <PencilIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onRequestDelete(task)}
              disabled={isToggling || isSaving}
              aria-label={`Eliminar tarea: ${task.title}`}
              title="Eliminar tarea"
              className={`${actionButtonClasses} text-slate-500 hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-rose-500`}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
