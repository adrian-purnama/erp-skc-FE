import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  CalendarDays,
  Factory,
  FileText,
  PencilRuler,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { hintClassName } from '#/lib/ui-classes'
import { cn } from '#/lib/utils'
import {
  formatYmdRange,
  taskLink,
  timingHint,
  WORK_TASK_KIND_LABELS,
  WORK_TASK_STATE_LABELS,
} from '#/lib/workspace'
import type { WorkTask, WorkTaskKind, WorkTaskState } from '#/lib/workspace'

const KIND_ICONS: Record<WorkTaskKind, LucideIcon> = {
  spk: Factory,
  document: FileText,
  event: CalendarDays,
  shopDrawing: PencilRuler,
}

const GROUPS: WorkTaskState[] = ['overdue', 'active', 'upcoming', 'unscheduled']

/** Rows shown per group before "Show all". */
const GROUP_LIMIT = 6

type Props = {
  tasks: WorkTask[]
  today: string
  /** Team view: show whose task it is. */
  showPic?: boolean
  emptyText?: string
}

/** Open work grouped Late → Now → Next → No dates, one "Open" button per row. */
export default function TaskList({
  tasks,
  today,
  showPic,
  emptyText = 'Nothing assigned.',
}: Props) {
  if (tasks.length === 0) {
    return (
      <p className={cn('py-6 text-center text-sm', hintClassName)}>
        {emptyText}
      </p>
    )
  }
  return (
    <div className="space-y-6">
      {GROUPS.map((state) => {
        const rows = tasks.filter((t) => t.state === state)
        if (rows.length === 0) return null
        return (
          <TaskGroup
            key={state}
            state={state}
            rows={rows}
            today={today}
            showPic={showPic}
          />
        )
      })}
    </div>
  )
}

function TaskGroup({
  state,
  rows,
  today,
  showPic,
}: {
  state: WorkTaskState
  rows: WorkTask[]
  today: string
  showPic?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? rows : rows.slice(0, GROUP_LIMIT)
  return (
    <section>
      <h3
        className={cn(
          'mb-1 text-sm font-semibold',
          state === 'overdue'
            ? 'text-red-700 dark:text-red-400'
            : 'text-(--ink)',
        )}
      >
        {WORK_TASK_STATE_LABELS[state]}{' '}
        <span className="font-normal text-(--muted)">· {rows.length}</span>
      </h3>
      <ul className="divide-y divide-(--line) border-y border-(--line)">
        {visible.map((task) => (
          <TaskRow key={task.id} task={task} today={today} showPic={showPic} />
        ))}
      </ul>
      {rows.length > GROUP_LIMIT ? (
        <button
          type="button"
          className={cn(
            'mt-1 text-sm underline-offset-4 hover:underline',
            hintClassName,
          )}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : `Show all ${rows.length}`}
        </button>
      ) : null}
    </section>
  )
}

function TaskRow({
  task,
  today,
  showPic,
}: {
  task: WorkTask
  today: string
  showPic?: boolean
}) {
  const Icon = KIND_ICONS[task.kind]
  const hint = timingHint(task.start, task.end, today)
  const late = task.state === 'overdue'
  const link = taskLink(task)

  return (
    <li className="flex items-center gap-3 py-3">
      <Icon
        className="size-4 shrink-0 text-(--muted)"
        aria-label={WORK_TASK_KIND_LABELS[task.kind]}
      />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-(--ink)">
          {task.title}
        </p>
        <p className={cn('truncate text-sm', hintClassName)}>
          {task.projectNumber} · {task.projectName}
          {showPic && task.picName ? ` · ${task.picName}` : ''}
        </p>
        <p className={cn('truncate text-xs', hintClassName)}>{task.detail}</p>
        <p
          className={cn(
            'text-xs sm:hidden',
            late
              ? 'font-medium text-red-700 dark:text-red-400'
              : 'text-(--muted)',
          )}
        >
          {formatYmdRange(task.start, task.end)}
          {hint ? ` · ${hint}` : ''}
        </p>
      </div>

      <div className="hidden w-44 shrink-0 text-right sm:block">
        <p className="text-sm tabular-nums text-(--ink)">
          {formatYmdRange(task.start, task.end)}
        </p>
        {hint ? (
          <p
            className={cn(
              'text-xs',
              late
                ? 'font-medium text-red-700 dark:text-red-400'
                : 'text-(--muted)',
            )}
          >
            {hint}
          </p>
        ) : null}
        {task.progressPercent !== null ? (
          <div className="mt-1 flex items-center justify-end gap-2">
            <div
              className="h-1.5 w-20 overflow-hidden rounded-full bg-(--surface)"
              aria-hidden
            >
              <div
                className="h-full rounded-full bg-[#2a78d6] dark:bg-[#3987e5]"
                style={{
                  width: `${Math.min(100, Math.max(0, task.progressPercent))}%`,
                }}
              />
            </div>
            <span className="text-xs tabular-nums text-(--muted)">
              {Math.round(task.progressPercent)}%
            </span>
          </div>
        ) : null}
      </div>

      <Button
        asChild
        variant={late ? 'default' : 'outline'}
        size="sm"
        className="shrink-0"
      >
        <Link
          to={link.to}
          search={link.search}
          aria-label={`Open ${task.title}`}
        >
          Open
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </Button>
    </li>
  )
}
