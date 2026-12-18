import type { MutationResult, Task } from '../types/task';
import {
  CheckCircleIcon,
  ClipboardIcon,
  ClockIcon,
} from './Icons';
import { TaskItem } from './TaskItem';

interface TaskListProps {
  tasks: Task[];
  onRename: (id: number, title: string) => Promise<MutationResult>;
  onToggle: (id: number, completed: boolean) => Promise<MutationResult>;
  onRequestDelete: (task: Task) => void;
}

interface TaskSectionProps extends TaskListProps {
  title: string;
  tasks: Task[];
  tone: 'pending' | 'completed';
  emptyMessage: string;
}

function TaskSection({
  title,
  tasks,
  tone,
  emptyMessage,
  onRename,
  onToggle,
  onRequestDelete,
}: TaskSectionProps) {
  const headingId = `tasks-${tone}-heading`;
  const isCompleted = tone === 'completed';
  const countLabel = `${tasks.length} ${tasks.length === 1 ? 'tarea' : 'tareas'}`;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-3 flex items-center gap-2.5 sm:gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            isCompleted
              ? 'bg-emerald-100 text-emerald-600'
              : 'bg-indigo-100 text-indigo-600'
          }`}
        >
          {isCompleted ? (
            <CheckCircleIcon className="h-[18px] w-[18px]" />
          ) : (
            <ClockIcon className="h-[18px] w-[18px]" />
          )}
        </span>

        <h2
          id={headingId}
          className="text-base font-bold tracking-tight text-slate-800 sm:text-lg"
        >
          {title}
        </h2>

        <span
          aria-label={countLabel}
          className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2.5 text-xs font-bold tabular-nums ${
            isCompleted
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-indigo-100 text-indigo-700'
          }`}
        >
          {tasks.length}
        </span>

        <span
          aria-hidden="true"
          className="h-px flex-1 bg-gradient-to-r from-slate-200 to-transparent"
        />
      </div>

      {tasks.length > 0 ? (
        <ul className="space-y-3">
          {tasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              onRename={onRename}
              onToggle={onToggle}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </ul>
      ) : (
        <p
          className={`rounded-2xl border border-dashed px-4 py-5 text-center text-sm font-medium ${
            isCompleted
              ? 'border-slate-300 bg-slate-50/60 text-slate-500'
              : 'border-indigo-200/80 bg-indigo-50/40 text-slate-500'
          }`}
        >
          {emptyMessage}
        </p>
      )}
    </section>
  );
}

export function TaskList({
  tasks,
  onRename,
  onToggle,
  onRequestDelete,
}: TaskListProps) {
  if (tasks.length === 0) {
    return (
      <div className="task-enter rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center shadow-sm shadow-slate-900/[0.02] sm:py-14">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-500 ring-1 ring-indigo-100">
          <ClipboardIcon className="h-8 w-8" />
        </div>
        <h2 className="text-lg font-bold text-slate-800">
          Aún no tienes tareas
        </h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-slate-500">
          Escribe tu primera tarea en el formulario de arriba para empezar a
          organizar tu día.
        </p>
      </div>
    );
  }

  const pendingTasks = tasks.filter((task) => !task.completed);
  const completedTasks = tasks.filter((task) => task.completed);

  return (
    <div className="space-y-8">
      <TaskSection
        title="Pendientes"
        tone="pending"
        tasks={pendingTasks}
        emptyMessage="No tienes tareas pendientes. ¡Todo al día!"
        onRename={onRename}
        onToggle={onToggle}
        onRequestDelete={onRequestDelete}
      />

      <TaskSection
        title="Completadas"
        tone="completed"
        tasks={completedTasks}
        emptyMessage="Aún no has completado ninguna tarea."
        onRename={onRename}
        onToggle={onToggle}
        onRequestDelete={onRequestDelete}
      />
    </div>
  );
}
