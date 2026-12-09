import { useCallback, useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, LoaderCircle, RefreshCw } from 'lucide-react'
import TaskList from '#/components/forms/workspace/TaskList'
import { Button } from '#/components/ui/button'
import { useAuth } from '#/context/authContext'
import { apiFetch } from '#/lib/api'
import {
  hintClassName,
  pageTitleClassName,
  sectionTitleClassName,
} from '#/lib/ui-classes'
import { cn } from '#/lib/utils'
import type { MyTasks, WorkTaskState } from '#/lib/workspace'

const SUMMARY: Array<{ state: WorkTaskState; label: string; tone: string }> = [
  { state: 'overdue', label: 'late', tone: 'text-red-700 dark:text-red-400' },
  { state: 'active', label: 'now', tone: 'text-(--ink)' },
  { state: 'upcoming', label: 'next', tone: 'text-(--ink)' },
]

/** Dashboard home: the signed-in person's open SPKs, tender documents and calendar items. */
export default function MyWorkPanel() {
  const { user, can } = useAuth()
  const [data, setData] = useState<MyTasks | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await apiFetch<MyTasks>('/workspace/my-tasks')
      if (!response.success) {
        setError(response.message || 'Failed to load your work')
        return
      }
      setData(response.data)
    } catch {
      setError('Unable to reach the server')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const firstName = user?.fullName.trim().split(' ')[0]

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={pageTitleClassName}>
            {firstName ? `Hi ${firstName}` : 'Dashboard'}
          </h1>
          <p className={cn('mt-2', hintClassName)}>
            Work assigned to you, late first.
          </p>
        </div>
        {can('workspace.team.view') ? (
          <Button asChild variant="outline">
            <Link to="/dashboard/team">
              Team tracking
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        ) : null}
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={sectionTitleClassName}>My work</h2>
          <div className="flex items-center gap-4">
            {data && data.counts.total > 0 ? (
              <p className="text-sm text-(--muted)">
                {SUMMARY.map((s, i) => (
                  <span key={s.state}>
                    {i > 0 ? ' · ' : ''}
                    <span
                      className={cn(
                        'font-semibold tabular-nums',
                        data.counts[s.state] > 0 && s.tone,
                      )}
                    >
                      {data.counts[s.state]}
                    </span>{' '}
                    {s.label}
                  </span>
                ))}
              </p>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={() => void load()}
              aria-label="Refresh"
            >
              {loading ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="size-4" aria-hidden />
              )}
            </Button>
          </div>
        </div>

        {error ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-red-700 dark:text-red-400">{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
            >
              Retry
            </Button>
          </div>
        ) : !data ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded bg-(--surface)"
              />
            ))}
          </div>
        ) : (
          <TaskList
            tasks={data.tasks}
            today={data.today}
            emptyText="Nothing assigned to you right now."
          />
        )}
      </section>
    </div>
  )
}
