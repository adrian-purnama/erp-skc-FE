import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, History, LoaderCircle } from 'lucide-react'
import { StatusBadge } from '#/components/forms/dashboard/widgets'
import TaskList from '#/components/forms/workspace/TaskList'
import { Button } from '#/components/ui/button'
import { Combobox } from '#/components/ui/combobox'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { apiFetch } from '#/lib/api'
import {
  isProjectActive,
  isProjectOverdue,
  PROJECT_STATUS_LABELS,
} from '#/lib/project'
import type { ProjectListRow } from '#/lib/project'
import {
  formatJakartaDate,
  formatJakartaTime,
  ymdInJakarta,
} from '#/lib/projectCalendar'
import { hintClassName, pageTitleClassName } from '#/lib/ui-classes'
import { cn } from '#/lib/utils'
import { formatYmd, humanizeField, timeAgo } from '#/lib/workspace'
import type {
  ActivityEvent,
  ActivityFeed,
  TeamMember,
  TeamOverview,
  WorkTask,
} from '#/lib/workspace'

type TabKey = 'people' | 'projects' | 'activity'

/** Super admin: everyone's open work, project health, and who changed what. */
export default function TeamTrackingForm() {
  const [tab, setTab] = useState<TabKey>('people')
  const [team, setTeam] = useState<TeamOverview | null>(null)
  const [teamError, setTeamError] = useState<string | null>(null)
  const [activityUserId, setActivityUserId] = useState<string | null>(null)

  const loadTeam = useCallback(async () => {
    setTeamError(null)
    try {
      const response = await apiFetch<TeamOverview>('/workspace/team')
      if (!response.success) {
        setTeamError(response.message || 'Failed to load team')
        return
      }
      setTeam(response.data)
    } catch {
      setTeamError('Unable to reach the server')
    }
  }, [])

  useEffect(() => {
    void loadTeam()
  }, [loadTeam])

  return (
    <div className="space-y-6">
      <div>
        <h1 className={pageTitleClassName}>Team tracking</h1>
        <p className={cn('mt-2', hintClassName)}>
          Who is on what, project health, and every change by person.
        </p>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <TabsList>
          <TabsTrigger value="people">People</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="people" className="pt-4">
          {teamError ? (
            <ErrorLine message={teamError} onRetry={() => void loadTeam()} />
          ) : !team ? (
            <RowsSkeleton />
          ) : (
            <PeopleTable
              team={team}
              onShowActivity={(userId) => {
                setActivityUserId(userId)
                setTab('activity')
              }}
            />
          )}
        </TabsContent>

        <TabsContent value="projects" className="pt-4">
          <ProjectsOverview
            tasks={team?.members.flatMap((m) => m.tasks) ?? []}
          />
        </TabsContent>

        <TabsContent value="activity" className="pt-4">
          <ActivityTimeline
            members={team?.members ?? []}
            userId={activityUserId}
            onUserIdChange={setActivityUserId}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ErrorLine({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-red-700 dark:text-red-400">{message}</span>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

function RowsSkeleton() {
  return (
    <div className="space-y-2">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-12 animate-pulse rounded bg-(--surface)" />
      ))}
    </div>
  )
}

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
  return (
    <span
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-(--surface) text-xs font-semibold text-(--ink) ring-1 ring-(--line)"
      aria-hidden
    >
      {initials || '?'}
    </span>
  )
}

function Count({ n, danger }: { n: number; danger?: boolean }) {
  return (
    <span
      className={cn(
        'tabular-nums',
        n === 0
          ? 'text-(--muted)'
          : danger
            ? 'font-semibold text-red-700 dark:text-red-400'
            : 'text-(--ink)',
      )}
    >
      {n}
    </span>
  )
}

function PeopleTable({
  team,
  onShowActivity,
}: {
  team: TeamOverview
  onShowActivity: (userId: string) => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const late = team.members.reduce((n, m) => n + m.counts.overdue, 0)
  const activeWeek = team.members.filter((m) => m.actions7d > 0).length

  return (
    <div className="space-y-3">
      <p className="text-sm text-(--muted)">
        {team.members.length} people ·{' '}
        <span
          className={cn(
            late > 0 && 'font-semibold text-red-700 dark:text-red-400',
          )}
        >
          {late} late tasks
        </span>{' '}
        · {activeWeek} active this week
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] table-fixed text-sm">
          <thead>
            <tr className="border-b border-(--line) text-left whitespace-nowrap text-(--muted)">
              <th className="py-2 pr-3 font-medium">Person</th>
              <th className="w-12 py-2 pr-3 text-right font-medium">Late</th>
              <th className="w-12 py-2 pr-3 text-right font-medium">Now</th>
              <th className="w-12 py-2 pr-3 text-right font-medium">Next</th>
              <th className="w-28 py-2 pr-3 font-medium">Last active</th>
              <th
                className="w-20 py-2 pr-3 text-right font-medium"
                title="Changes in the last 7 days"
              >
                This week
              </th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody>
            {team.members.map((m) => {
              const open = openId === m.userId
              const idle = m.counts.total === 0 && m.actions7d === 0
              return (
                <Fragment key={m.userId}>
                  <tr
                    className={cn(
                      'cursor-pointer border-b border-(--line) hover:bg-(--surface)',
                      idle && 'opacity-60',
                    )}
                    onClick={() => setOpenId(open ? null : m.userId)}
                  >
                    <td className="py-2 pr-3">
                      <button
                        type="button"
                        className="flex w-full min-w-0 items-center gap-3 text-left"
                        aria-expanded={open}
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenId(open ? null : m.userId)
                        }}
                      >
                        <Avatar name={m.name} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-(--ink)">
                            {m.name}
                          </span>
                          <span className="block truncate text-xs text-(--muted)">
                            {m.email}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Count n={m.counts.overdue} danger />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Count n={m.counts.active} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Count n={m.counts.upcoming + m.counts.unscheduled} />
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-(--muted)">
                      {m.lastActiveAt
                        ? timeAgo(m.lastActiveAt)
                        : 'Over 30 days'}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Count n={m.actions7d} />
                    </td>
                    <td className="py-2">
                      <ChevronDown
                        className={cn(
                          'size-4 text-(--muted) transition-transform',
                          open && 'rotate-180',
                        )}
                        aria-hidden
                      />
                    </td>
                  </tr>
                  {open ? (
                    <tr className="border-b border-(--line)">
                      <td colSpan={7} className="space-y-3 py-4 pl-11">
                        <TaskList
                          tasks={m.tasks}
                          today={team.today}
                          emptyText="No open work."
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onShowActivity(m.userId)}
                        >
                          <History className="size-4" aria-hidden />
                          See what {m.name.split(' ')[0]} did
                        </Button>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ProjectsOverview({ tasks }: { tasks: WorkTask[] }) {
  const [rows, setRows] = useState<ProjectListRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const response = await apiFetch<ProjectListRow[]>('/project')
      if (!response.success) {
        setError(response.message || 'Failed to load projects')
        return
      }
      setRows(
        response.data.filter(
          (r) => r.isActive !== false && isProjectActive(r.status),
        ),
      )
    } catch {
      setError('Unable to reach the server')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const byProject = useMemo(() => {
    const map = new Map<
      string,
      { late: number; open: number; pics: Set<string> }
    >()
    for (const t of tasks) {
      const entry = map.get(t.projectId) ?? {
        late: 0,
        open: 0,
        pics: new Set<string>(),
      }
      entry.open += 1
      if (t.state === 'overdue') entry.late += 1
      if (t.picName) entry.pics.add(t.picName)
      map.set(t.projectId, entry)
    }
    return map
  }, [tasks])

  if (error) return <ErrorLine message={error} onRetry={() => void load()} />
  if (!rows) return <RowsSkeleton />
  if (rows.length === 0) {
    return (
      <p className={cn('py-6 text-center text-sm', hintClassName)}>
        No open or won projects.
      </p>
    )
  }

  const sorted = [...rows].sort((a, b) => {
    const la = byProject.get(a.id)?.late ?? 0
    const lb = byProject.get(b.id)?.late ?? 0
    return (
      Number(isProjectOverdue(b)) - Number(isProjectOverdue(a)) ||
      lb - la ||
      (a.summary.schedule?.deviationPct ?? 0) -
        (b.summary.schedule?.deviationPct ?? 0) ||
      a.projectNumber.localeCompare(b.projectNumber)
    )
  })

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[42rem] table-fixed text-sm">
        <thead>
          <tr className="border-b border-(--line) text-left whitespace-nowrap text-(--muted)">
            <th className="py-2 pr-3 font-medium">Project</th>
            <th className="w-28 py-2 pr-3 font-medium">Plan vs actual</th>
            <th className="w-24 py-2 pr-3 text-right font-medium">
              Production
            </th>
            <th className="w-28 py-2 pr-3 font-medium">Deadline</th>
            <th className="w-36 py-2 font-medium">Open work</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const s = r.summary
            const stats = byProject.get(r.id)
            const overdue = isProjectOverdue(r)
            const behind = s.schedule ? s.schedule.deviationPct < 0 : false
            const pics = stats ? [...stats.pics].join(', ') : ''
            return (
              <tr key={r.id} className="border-b border-(--line) align-top">
                <td className="py-2.5 pr-3">
                  <Link
                    to="/dashboard/projects/$projectId"
                    params={{ projectId: r.id }}
                    className="block truncate font-medium text-(--ink) underline-offset-4 hover:underline"
                  >
                    {r.projectNumber}
                  </Link>
                  <span className="block truncate text-xs text-(--muted)">
                    {PROJECT_STATUS_LABELS[r.status]} · {r.name}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  {s.schedule ? (
                    <>
                      <span className="block tabular-nums text-(--ink)">
                        {Math.round(s.schedule.actualPct)}% of{' '}
                        {Math.round(s.schedule.plannedPct)}%
                      </span>
                      <StatusBadge tone={behind ? 'danger' : 'success'}>
                        {s.schedule.deviationPct > 0 ? '+' : ''}
                        {s.schedule.deviationPct.toFixed(1)}%
                      </StatusBadge>
                    </>
                  ) : (
                    <span className="text-(--muted)">No schedule</span>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums text-(--ink)">
                  {Math.round(s.productionPercent)}%
                </td>
                <td className="py-2.5 pr-3">
                  {s.deadline ? (
                    <>
                      <span
                        className={cn(
                          'tabular-nums',
                          overdue
                            ? 'font-semibold text-red-700 dark:text-red-400'
                            : 'text-(--ink)',
                        )}
                      >
                        {formatYmd(ymdInJakarta(s.deadline))}
                      </span>
                      {s.deadlineTitle ? (
                        <span className="block truncate text-xs text-(--muted)">
                          {s.deadlineTitle}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-(--muted)">—</span>
                  )}
                </td>
                <td className="py-2.5">
                  {stats ? (
                    <>
                      <span className="text-(--ink)">
                        <span className="tabular-nums">{stats.open}</span> open
                        {stats.late > 0 ? (
                          <span className="font-semibold text-red-700 dark:text-red-400">
                            {' '}
                            · {stats.late} late
                          </span>
                        ) : null}
                      </span>
                      <span
                        className="block truncate text-xs text-(--muted)"
                        title={pics}
                      >
                        {pics}
                      </span>
                    </>
                  ) : (
                    <span className="text-(--muted)">—</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const ACTION_TONES: Record<ActivityEvent['action'], string> = {
  created: 'text-emerald-700 dark:text-emerald-400',
  updated: 'text-(--ink)',
  deleted: 'text-red-700 dark:text-red-400',
}

function dayLabel(ymd: string): string {
  const today = ymdInJakarta(new Date())
  const yesterday = ymdInJakarta(new Date(Date.now() - 86_400_000))
  if (ymd === today) return 'Today'
  if (ymd === yesterday) return 'Yesterday'
  return formatJakartaDate(`${ymd}T12:00:00+07:00`)
}

/** Back-to-back changes to the same record by the same person, shown as one row. */
type ActivityRow = {
  /** Newest change of the run. */
  event: ActivityEvent
  count: number
  /** Oldest change of the run. */
  firstAt: string
  fields: Set<string>
}

/** Same person, same action, same record, within 30 minutes of the run's oldest change. */
function sameWork(
  a: ActivityEvent,
  b: ActivityEvent,
  runFirstAt: string,
): boolean {
  return (
    a.userId === b.userId &&
    a.action === b.action &&
    a.what === b.what &&
    a.label === b.label &&
    a.projectId === b.projectId &&
    new Date(runFirstAt).getTime() - new Date(b.at).getTime() <= 30 * 60_000
  )
}

function ActivityTimeline({
  members,
  userId,
  onUserIdChange,
}: {
  members: TeamMember[]
  userId: string | null
  onUserIdChange: (userId: string | null) => void
}) {
  const [items, setItems] = useState<ActivityEvent[]>([])
  const [nextBefore, setNextBefore] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchPage = useCallback(
    async (before: string | null, append: boolean) => {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({ limit: '50' })
        if (userId) params.set('userId', userId)
        if (before) params.set('before', before)
        const response = await apiFetch<ActivityFeed>(
          `/workspace/activity?${params}`,
        )
        if (!response.success) {
          setError(response.message || 'Failed to load activity')
          return
        }
        const page = response.data
        setItems((prev) => (append ? [...prev, ...page.items] : page.items))
        setNextBefore(page.nextBefore)
      } catch {
        setError('Unable to reach the server')
      } finally {
        setLoading(false)
      }
    },
    [userId],
  )

  useEffect(() => {
    void fetchPage(null, false)
  }, [fetchPage])

  const options = [
    { value: '__all__', label: 'Everyone' },
    ...members.map((m) => ({ value: m.userId, label: m.name })),
  ]

  const groups = useMemo(() => {
    const out: Array<{ ymd: string; rows: ActivityRow[] }> = []
    for (const item of items) {
      const ymd = ymdInJakarta(item.at)
      let day = out.at(-1)
      if (day?.ymd !== ymd) {
        day = { ymd, rows: [] }
        out.push(day)
      }
      const prev = day.rows.at(-1)
      if (prev && sameWork(prev.event, item, prev.firstAt)) {
        prev.count += 1
        prev.firstAt = item.at
        for (const f of item.changedFields) prev.fields.add(f)
      } else {
        day.rows.push({
          event: item,
          count: 1,
          firstAt: item.at,
          fields: new Set(item.changedFields),
        })
      }
    }
    return out
  }, [items])

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Combobox
          value={userId ?? '__all__'}
          onValueChange={(v) =>
            onUserIdChange(!v || v === '__all__' ? null : v)
          }
          options={options}
          placeholder="Everyone"
          searchPlaceholder="Search people…"
          emptyText="No one found."
          aria-label="Person"
          className="w-full"
        />
      </div>

      {error ? (
        <ErrorLine
          message={error}
          onRetry={() => void fetchPage(null, false)}
        />
      ) : null}

      {!error && items.length === 0 ? (
        loading ? (
          <RowsSkeleton />
        ) : (
          <p className={cn('py-6 text-center text-sm', hintClassName)}>
            No changes recorded.
          </p>
        )
      ) : null}

      {groups.map((g) => (
        <section key={g.ymd}>
          <h3 className="mb-1 text-sm font-semibold text-(--ink)">
            {dayLabel(g.ymd)}
          </h3>
          <ol className="divide-y divide-(--line) border-y border-(--line)">
            {g.rows.map(({ event: e, count, firstAt, fields: fieldSet }) => {
              const fields = [...fieldSet]
              return (
                <li key={e.id} className="flex items-start gap-3 py-2.5">
                  <span className="w-12 shrink-0 pt-1.5 text-xs tabular-nums text-(--muted)">
                    {formatJakartaTime(e.at)}
                  </span>
                  <Avatar name={e.userName ?? '?'} />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="text-(--ink)">
                      <span className="font-medium">
                        {e.userName ?? 'Unknown'}
                      </span>{' '}
                      <span className={ACTION_TONES[e.action]}>{e.action}</span>{' '}
                      {e.what}
                      {e.label ? (
                        <span className="font-medium"> “{e.label}”</span>
                      ) : null}
                      {count > 1 ? (
                        <span className="text-(--muted)">
                          {' '}
                          · {count} times since {formatJakartaTime(firstAt)}
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-(--muted)">
                      {e.projectId ? (
                        <Link
                          to="/dashboard/projects/$projectId"
                          params={{ projectId: e.projectId }}
                          className="underline-offset-4 hover:underline"
                        >
                          {e.projectNumber} · {e.projectName}
                        </Link>
                      ) : null}
                      {e.projectId && fields.length > 0 ? ' · ' : ''}
                      {fields.length > 0
                        ? `changed ${fields.slice(0, 4).map(humanizeField).join(', ')}${fields.length > 4 ? ` +${fields.length - 4}` : ''}`
                        : null}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}

      {nextBefore ? (
        <Button
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void fetchPage(nextBefore, true)}
        >
          {loading ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : null}
          Load more
        </Button>
      ) : null}
    </div>
  )
}
