import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { MutationResult } from '../types/task';
import { AlertIcon, PlusIcon, SpinnerIcon } from './Icons';

const MAX_TITLE_LENGTH = 200;

interface TaskFormProps {
  onCreate: (title: string) => Promise<MutationResult>;
}

export function TaskForm({ onCreate }: TaskFormProps) {
  const [title, setTitle] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setTitle(event.target.value);
    if (fieldError) {
      setFieldError(null);
    }
    if (formError) {
      setFormError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const trimmedTitle = title.trim();

    if (trimmedTitle.length === 0) {
      setFieldError('El título no puede estar vacío.');
      setFormError(null);
      inputRef.current?.focus();
      return;
    }

    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      setFieldError('El título no puede superar los 200 caracteres.');
      setFormError(null);
      inputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setFieldError(null);
    setFormError(null);

    let shouldFocusTitle = false;

    try {
      const result = await onCreate(trimmedTitle);

      if (!result.ok) {
        const titleError = result.fields?.title ?? null;
        setFieldError(titleError);
        setFormError(titleError ? null : result.error);
        shouldFocusTitle = titleError !== null;
        return;
      }

      setTitle('');
      setFieldError(null);
      setFormError(null);
    } catch {
      setFormError('No se pudo agregar la tarea. Inténtalo de nuevo.');
    } finally {
      setIsSubmitting(false);

      if (shouldFocusTitle) {
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }
  }

  const describedBy = [
    fieldError ? 'task-title-error' : 'task-title-help',
    formError ? 'new-task-form-error' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      aria-labelledby="new-task-heading"
      className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xl shadow-slate-900/[0.04] sm:p-6"
    >
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <PlusIcon className="h-5 w-5" />
        </span>
        <div>
          <h2
            id="new-task-heading"
            className="text-base font-bold text-slate-900 sm:text-lg"
          >
            Agregar una tarea
          </h2>
          <p className="text-xs font-medium text-slate-500 sm:text-sm">
            ¿Qué necesitas hacer hoy?
          </p>
        </div>
      </div>

      <form
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
        aria-busy={isSubmitting}
      >
        <label
          htmlFor="new-task-title"
          className="mb-1.5 block text-sm font-semibold text-slate-700"
        >
          Título de la tarea
        </label>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <input
              ref={inputRef}
              id="new-task-title"
              name="title"
              type="text"
              value={title}
              onChange={handleChange}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="Ej. Preparar la presentación del lunes"
              autoComplete="off"
              required
              readOnly={isSubmitting}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={describedBy}
              className={`h-12 w-full rounded-xl border bg-slate-50/80 px-4 text-[15px] font-medium text-slate-900 transition-all duration-200 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-4 read-only:cursor-wait read-only:bg-slate-100 sm:text-base ${
                fieldError
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                  : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/15'
              }`}
            />

            <div className="mt-1.5 flex items-start justify-between gap-3 text-xs">
              <div className="min-h-4 min-w-0 flex-1">
                {fieldError ? (
                  <p
                    id="task-title-error"
                    role="alert"
                    className="flex items-start gap-1.5 font-medium text-rose-600"
                  >
                    <AlertIcon className="mt-px h-3.5 w-3.5 shrink-0" />
                    <span>{fieldError}</span>
                  </p>
                ) : (
                  <p id="task-title-help" className="text-slate-500">
                    Obligatorio · Máximo 200 caracteres
                  </p>
                )}
              </div>
              <span
                aria-hidden="true"
                className={`shrink-0 tabular-nums ${
                  title.length > 190 ? 'font-semibold text-indigo-600' : 'text-slate-500'
                }`}
              >
                {title.length}/{MAX_TITLE_LENGTH}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition-all duration-200 hover:from-indigo-700 hover:to-violet-700 hover:shadow-indigo-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 disabled:shadow-none sm:w-auto"
          >
            {isSubmitting ? (
              <SpinnerIcon className="h-4 w-4 animate-spin" />
            ) : (
              <PlusIcon className="h-4 w-4" />
            )}
            <span>{isSubmitting ? 'Agregando…' : 'Agregar tarea'}</span>
          </button>
        </div>

        {formError && (
          <p
            id="new-task-form-error"
            role="alert"
            className="mt-2 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
          >
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </p>
        )}
      </form>
    </section>
  );
}
