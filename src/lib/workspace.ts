import {
  daysBetweenYmd,
  todayYmdJakarta,
  ymdInJakarta,
} from '#/lib/projectCalendar'

export type WorkTaskKind = 'spk' | 'document' | 'event' | 'shopDrawing'
export type WorkTaskState = 'overdue' | 'active' | 'upcoming' | 'unscheduled'

export type WorkTask = {
  id: string
  kind: WorkTaskKind
  title: string
  detail: string
  projectId: string
  projectNumber: string
  projectName: string
  /** YYYY-MM-DD or null. */
  start: string | null
  end: string | null
  /** Timed calendar events only (ISO). */
  startAt: string | null
  endAt: string | null
  state: WorkTaskState
  progressPercent: number | null
  picUserId: string | null
  picName: string | null
  /** SPK id, document kind, calendar event id, or shop drawing item id. */
  ref: string
}

export type WorkTaskCounts = Record<WorkTaskState, number> & { total: number }

export type MyTasks = {
  today: string
  counts: WorkTaskCounts
  tasks: WorkTask[]
}

export type TeamMember = {
  userId: string
  name: string
  email: string
  counts: WorkTaskCounts
  lastActiveAt: string | null
  actions7d: number
  tasks: WorkTask[]
}

export type TeamOverview = {
  today: string
  members: TeamMember[]
}

export type ActivityEvent = {
  id: string
  at: string
  userId: string | null
  userName: string | null
  action: 'created' | 'updated' | 'deleted'
  what: string
  label: string | null
  projectId: string | null
  projectNumber: string | null
  projectName: string | null
  changedFields: string[]
}

export type ActivityFeed = {
  items: ActivityEvent[]
  nextBefore: string | null
}

export const WORK_TASK_KIND_LABELS: Record<WorkTaskKind, string> = {
  spk: 'SPK',
  document: 'Tender document',
  event: 'Calendar',
  shopDrawing: 'Shop drawing',
}

export const WORK_TASK_STATE_LABELS: Record<WorkTaskState, string> = {
  overdue: 'Late',
  active: 'Now',
  upcoming: 'Next',
  unscheduled: 'No dates',
}

/** Where the "Open" button goes for a task. */
export function taskLink(task: WorkTask):
  | { to: '/dashboard/production'; search: { spk: string } }
  | { to: '/dashboard/tender/documents'; search: { projectId: string } }
  | { to: '/dashboard/tender/calendar'; search: { projectId: string } }
  | {
      to: '/dashboard/internal/shop-drawing-boq'
      search: { projectId: string }
    } {
  if (task.kind === 'spk') {
    return { to: '/dashboard/production', search: { spk: task.ref } }
  }
  if (task.kind === 'shopDrawing') {
    return {
      to: '/dashboard/internal/shop-drawing-boq',
      search: { projectId: task.projectId },
    }
  }
  // Content sits on the Internal page; other documents on Tender.
  if (task.kind === 'document' && task.ref === 'content') {
    return {
      to: '/dashboard/internal/shop-drawing-boq',
      search: { projectId: task.projectId },
    }
  }
  if (task.kind === 'document') {
    return {
      to: '/dashboard/tender/documents',
      search: { projectId: task.projectId },
    }
  }
  return {
    to: '/dashboard/tender/calendar',
    search: { projectId: task.projectId },
  }
}

/** `2026-12-10` → `10 Dec` (with the year when it is not this year). */
export function formatYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const sameYear = y === Number(todayYmdJakarta().slice(0, 4))
  return date.toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** `10 Dec → 15 Dec`, `10 Dec` (single day), `from 10 Dec`, `by 15 Dec`. */
export function formatYmdRange(
  start: string | null,
  end: string | null,
): string {
  if (start && end) {
    return start === end
      ? formatYmd(start)
      : `${formatYmd(start)} → ${formatYmd(end)}`
  }
  if (start) return `from ${formatYmd(start)}`
  if (end) return `by ${formatYmd(end)}`
  return 'No dates'
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** Short, plain timing hint: "3 days late", "ends today", "starts in 2 days". */
export function timingHint(
  start: string | null,
  end: string | null,
  today: string = todayYmdJakarta(),
): string {
  if (end && end < today)
    return `${plural(daysBetweenYmd(end, today), 'day')} late`
  // One-day items (deadlines) are "due", not "starting" / "ending".
  if (start && start === end) {
    const n = daysBetweenYmd(today, end)
    if (n === 0) return 'due today'
    return n === 1 ? 'due tomorrow' : `due in ${n} days`
  }
  if (start && start > today) {
    const n = daysBetweenYmd(today, start)
    return n === 1 ? 'starts tomorrow' : `starts in ${n} days`
  }
  if (end) {
    const n = daysBetweenYmd(today, end)
    if (n === 0) return 'ends today'
    return n === 1 ? 'ends tomorrow' : `ends in ${n} days`
  }
  if (start) return 'started'
  return ''
}

/** Plan vs realization of a document: done on time / late, or still open. */
export function documentPlanStatus(
  plannedFinish: string | null,
  realizedAt: string | null,
  today: string = todayYmdJakarta(),
): { tone: 'success' | 'danger' | 'neutral'; text: string } | null {
  if (realizedAt) {
    const doneYmd = ymdInJakarta(realizedAt)
    if (plannedFinish && doneYmd > plannedFinish) {
      return {
        tone: 'danger',
        text: `Uploaded ${formatYmd(doneYmd)} · ${plural(daysBetweenYmd(plannedFinish, doneYmd), 'day')} late`,
      }
    }
    return { tone: 'success', text: `Uploaded ${formatYmd(doneYmd)}` }
  }
  if (plannedFinish && plannedFinish < today) {
    return {
      tone: 'danger',
      text: `Not uploaded · ${plural(daysBetweenYmd(plannedFinish, today), 'day')} late`,
    }
  }
  return null
}

/** `5 min ago`, `2 days ago`… for activity times. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime())
  const min = Math.floor(diff / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.floor(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

/** `startAt` → `start at`, for "what changed" lists. */
export function humanizeField(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/Id$/, '')
    .toLowerCase()
    .trim()
}
