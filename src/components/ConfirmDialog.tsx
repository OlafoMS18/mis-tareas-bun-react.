import {
  useEffect,
  useId,
  useRef,
  type MouseEvent,
  type SyntheticEvent,
} from 'react';
import { AlertIcon, SpinnerIcon, TrashIcon } from './Icons';

interface ConfirmDialogProps {
  open: boolean;
  taskTitle: string;
  isDeleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  taskTitle,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      document.body.style.overflow = 'hidden';
    } else {
      if (dialog.open) {
        dialog.close();
      }
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();

    if (!isDeleting) {
      onCancel();
    }
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget || isDeleting) {
      return;
    }

    const dialog = event.currentTarget;
    const rect = dialog.getBoundingClientRect();
    const clickedInside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;

    if (!clickedInside) {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="dialog-panel m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border border-slate-200/80 bg-white p-0 text-slate-900 shadow-2xl shadow-slate-950/25"
    >
      {open && (
        <div className="p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
              <TrashIcon className="h-5 w-5" />
            </span>

            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-bold tracking-tight text-slate-900">
                Eliminar tarea
              </h2>
              <p
                id={descriptionId}
                className="mt-1 text-sm leading-6 text-slate-500"
              >
                Esta acción no se puede deshacer. ¿Seguro que quieres eliminar
                la siguiente tarea?
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-rose-100 bg-rose-50/70 px-4 py-3.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-rose-700">
              Tarea seleccionada
            </p>
            <p className="mt-1 break-words text-sm font-semibold leading-6 text-slate-800">
              {taskTitle}
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
            >
              <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCancel}
              disabled={isDeleting}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition-colors duration-200 hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={onConfirm}
              disabled={isDeleting}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white shadow-lg shadow-rose-500/20 transition-colors duration-200 hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 disabled:shadow-none"
            >
              {isDeleting ? (
                <SpinnerIcon className="h-4 w-4 animate-spin" />
              ) : (
                <TrashIcon className="h-4 w-4" />
              )}
              <span>{isDeleting ? 'Eliminando…' : 'Eliminar tarea'}</span>
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
