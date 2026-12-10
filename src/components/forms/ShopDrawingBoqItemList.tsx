import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import toast from 'react-hot-toast'
import { Hash, ListOrdered, Lock, Pencil, Plus, Ruler } from 'lucide-react'
import ListTable, {
  ListSearchInput,
} from '#/components/forms/shared/ListTable'
import type { ListTableColumn } from '#/components/forms/shared/ListTable'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { apiFetch } from '#/lib/api'
import type { ProjectRab, ProjectShopDrawingItem } from '#/lib/project'
import { hintClassName } from '#/lib/ui-classes'
import { cn } from '#/lib/utils'

type Props = {
  projectId: string
  canManage: boolean
  /** Bump to re-read (e.g. after a BOQ was saved elsewhere). */
  refreshKey?: number
}

type BoqState = 'done' | 'missing' | 'oldOnly' | 'noDrawing' | 'notNeeded'

type View = 'all' | 'todo' | 'done'

function boqState(item: ProjectShopDrawingItem): BoqState {
  const current = item.current
  if (item.makeType === 'outsource' && !current?.hasBoq) return 'notNeeded'
  if (!current) return 'noDrawing'
  if (current.hasBoq) return 'done'
  if (item.versions.some((v) => v.hasBoq)) return 'oldOnly'
  return 'missing'
}

const STATE_LABEL: Record<BoqState, string> = {
  done: 'Done',
  missing: 'Missing',
  oldOnly: 'Only on an older drawing',
  noDrawing: 'No drawing yet',
  notNeeded: 'Not needed (outsource)',
}

const STATE_CLASS: Record<BoqState, string> = {
  done: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  missing: 'bg-amber-50 text-amber-900 ring-amber-200',
  oldOnly: 'bg-amber-50 text-amber-900 ring-amber-200',
  noDrawing: 'bg-(--surface) text-(--muted) ring-(--line)',
  notNeeded: 'bg-(--surface) text-(--muted) ring-(--line)',
}

function isTodo(state: BoqState): boolean {
  return state === 'missing' || state === 'oldOnly'
}

/**
 * BOQ step: every shop drawing item with its BOQ state for the current
 * drawing, linking to the BOQ editor. Items are entered on Shop Drawing.
 */
export default function ShopDrawingBoqItemList({
  projectId,
  canManage,
  refreshKey = 0,
}: Props) {
  const [items, setItems] = useState<ProjectShopDrawingItem[]>([])
  const [rab, setRab] = useState<ProjectRab | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>('all')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [itemsRes, rabRes] = await Promise.all([
        apiFetch<ProjectShopDrawingItem[]>(
          `/project/${projectId}/shop-drawing`,
        ),
        apiFetch<ProjectRab | null>(`/project/${projectId}/rab`),
      ])
      if (!itemsRes.success) {
        toast.error(itemsRes.message || 'Failed to load Shop Drawing items')
        return
      }
      setItems(itemsRes.data)
      setRab(rabRes.success ? (rabRes.data ?? null) : null)
    } catch {
      toast.error('Unable to reach the server')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const frozen = rab?.status === 'locked' && !rab.changeDraft
  const editable = canManage && !frozen

  const counts = useMemo(() => {
    const c = { done: 0, todo: 0, noDrawing: 0, notNeeded: 0 }
    for (const item of items) {
      const s = boqState(item)
      if (s === 'done') c.done += 1
      else if (isTodo(s)) c.todo += 1
      else if (s === 'noDrawing') c.noDrawing += 1
      else c.notNeeded += 1
    }
    return c
  }, [items])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      const s = boqState(item)
      if (view === 'todo' && !isTodo(s)) return false
      if (view === 'done' && s !== 'done') return false
      if (!q) return true
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q)
      )
    })
  }, [items, query, view])

  const columns = useMemo<ListTableColumn<ProjectShopDrawingItem>[]>(
    () => [
      {
        header: 'Kode',
        cellClassName: 'whitespace-nowrap font-medium',
        cell: (item) => item.code,
      },
      {
        header: 'Item',
        cell: (item) => (
          <span className="min-w-0">
            <span className="block">{item.name}</span>
            {item.dimension ? (
              <span className={cn('block text-sm', hintClassName)}>
                {item.dimension}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        header: 'Qty',
        icon: Hash,
        cellClassName: 'whitespace-nowrap tabular-nums',
        cell: (item) =>
          item.makeQty ? (
            item.makeQty
          ) : item.makeType === 'outsource' ? (
            <span className={hintClassName}>—</span>
          ) : (
            <span className="text-amber-800">Not set</span>
          ),
      },
      {
        header: 'Drawing',
        icon: Ruler,
        cellClassName: 'whitespace-nowrap',
        cell: (item) =>
          item.current ? (
            `v${item.current.version}`
          ) : (
            <span className={hintClassName}>—</span>
          ),
      },
      {
        header: 'BOQ',
        icon: ListOrdered,
        cellClassName: 'whitespace-nowrap',
        cell: (item) => {
          const s = boqState(item)
          const current = item.current
          const badge = (
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-sm font-medium ring-1 ring-inset',
                STATE_CLASS[s],
              )}
            >
              {STATE_LABEL[s]}
            </span>
          )
          if (!current || s === 'notNeeded') return badge
          const canOpen = current.hasBoq || editable
          if (!canOpen) return badge
          const label = current.hasBoq ? (editable ? 'Edit' : 'View') : 'Add'
          return (
            <span className="inline-flex items-center gap-2">
              {badge}
              <Link
                to="/dashboard/internal/boq"
                search={{ projectId, itemId: item.id, fileId: current.id }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium no-underline ring-1 ring-(--line) ring-inset hover:bg-(--surface)"
                aria-label={`${label} BOQ for ${item.label}`}
              >
                {!current.hasBoq ? (
                  <Plus className="size-4" aria-hidden />
                ) : editable ? (
                  <Pencil className="size-4" aria-hidden />
                ) : (
                  <Lock className="size-4" aria-hidden />
                )}
                {label}
              </Link>
            </span>
          )
        },
      },
    ],
    [projectId, editable],
  )

  const total = items.length

  return (
    <section className="space-y-3" aria-label="BOQ per item">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="text-base font-medium">
          {counts.done} of {counts.done + counts.todo} drawings have a BOQ
        </p>
        <p className={cn('text-sm', hintClassName)}>
          {[
            counts.todo ? `${counts.todo} to do` : null,
            counts.noDrawing
              ? `${counts.noDrawing} without a drawing (upload on Shop Drawing)`
              : null,
            counts.notNeeded ? `${counts.notNeeded} outsource` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      {frozen ? (
        <p className={cn('text-sm', hintClassName)}>
          The RAB is locked: BOQs are read-only until a RAB change is opened.
        </p>
      ) : null}
      <ListTable
        toolbarStart={
          <Tabs value={view} onValueChange={(v) => setView(v as View)}>
            <TabsList>
              <TabsTrigger value="all">All ({total})</TabsTrigger>
              <TabsTrigger value="todo">To do ({counts.todo})</TabsTrigger>
              <TabsTrigger value="done">Done ({counts.done})</TabsTrigger>
            </TabsList>
          </Tabs>
        }
        filters={
          <ListSearchInput
            value={query}
            onChange={setQuery}
            placeholder="Filter by kode or item…"
            aria-label="Filter BOQ items"
          />
        }
        loading={loading && items.length === 0}
        loadingLabel="Loading items…"
        empty={
          total === 0 ? (
            <span>
              No items yet. Add them on{' '}
              <Link
                to="/dashboard/internal/shop-drawing"
                search={{ projectId }}
                className="underline underline-offset-2"
              >
                Shop Drawing
              </Link>
              .
            </span>
          ) : (
            'No items match.'
          )
        }
        columns={columns}
        rows={rows}
        rowKey={(item) => item.id}
        minWidthClassName="min-w-[640px]"
      />
    </section>
  )
}
