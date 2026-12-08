import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  History,
  LoaderCircle,
  UserRound,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  changeKindBadgeClass,
  changeKindLabel,
  formatCostingWhen,
} from '#/components/forms/costingStatus'
import { materialChangeLabel } from '#/components/forms/RabSdMaterialChanges'
import { Button } from '#/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import { apiFetch, toAbsoluteMediaUrl } from '#/lib/api'
import type {
  ProjectRabChangeDetail,
  ProjectRabChangeLineDiff,
  ProjectRabChangeSummary,
  ProjectRabLineProcessChange,
  ProjectRabLockOrigin,
  ProjectRabUserRef,
} from '#/lib/project'
import { hintClassName } from '#/lib/ui-classes'
import { cn } from '#/lib/utils'

type Props = {
  projectId: string
  /** Changes whenever the RAB moves (lock, commit, discard, open) to refetch. */
  refreshKey: string
}

const STATUS_CLASS: Record<ProjectRabChangeSummary['status'], string> = {
  draft: 'bg-amber-50 text-amber-900 ring-amber-200',
  committed: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  discarded: 'bg-(--surface) text-(--muted) ring-(--line)',
}

const LOCK_ORIGIN_ID = '__lock_origin__'

function rupiah(amount: string | null): string {
  if (amount === null || amount.trim() === '') return '—'
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n)}`
}

function qty(v: string | null): string {
  return v === null ? '—' : v
}

function versionLabel(v: number | null): string {
  return v === null ? 'none' : `v${v}`
}

function statusLabel(c: ProjectRabChangeSummary): string {
  if (c.status === 'committed') return 'Committed'
  return c.status === 'draft' ? 'Open' : 'Discarded'
}

function relativeWhen(iso: string): string {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return ''
  const sec = Math.round((Date.now() - t) / 1000)
  if (sec < 60) return 'just now'
  const min = Math.round(sec / 60)
  if (min < 60) return `${min} min ago`
  const hr = Math.round(min / 60)
  if (hr < 48) return `${hr} hour${hr === 1 ? '' : 's'} ago`
  const day = Math.round(hr / 24)
  if (day < 30) return `${day} day${day === 1 ? '' : 's'} ago`
  return ''
}

const PROCESS_FIELD_LABEL: Record<
  ProjectRabLineProcessChange['field'],
  string
> = {
  role: 'Group',
  executor: 'Done by',
  sequence: 'Step',
  weightPercent: 'Share',
}

function processValue(
  field: ProjectRabLineProcessChange['field'],
  value: string | null,
): string {
  if (value === null) return '—'
  if (field === 'weightPercent') return `${value}%`
  if (field === 'role')
    return value === 'install' ? 'Installation' : 'Fabrication'
  if (field === 'executor') return value === 'vendor' ? 'Vendor' : 'Inhouse'
  return value
}

/** "Weight 40% → 50% · Sequence 2 → 3". */
function processSummary(changes: ProjectRabLineProcessChange[]): string {
  return changes
    .map(
      (c) =>
        `${PROCESS_FIELD_LABEL[c.field]} ${processValue(c.field, c.from)} → ${processValue(c.field, c.to)}`,
    )
    .join(' · ')
}

function titleFor(change: ProjectRabChangeSummary): string {
  const base =
    change.status === 'draft'
      ? 'Change in progress'
      : change.revision !== null
        ? `Revision ${change.revision}`
        : 'Change'
  return change.source === 'production' ? `${base} · from Production` : base
}

function UserAvatar({
  user,
  size = 'md',
}: {
  user: ProjectRabUserRef
  size?: 'sm' | 'md'
}) {
  const src = toAbsoluteMediaUrl(user.profilePicture ?? null)
  const dim = size === 'sm' ? 'size-6 text-xs' : 'size-8 text-xs'
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={cn(
          dim,
          'shrink-0 rounded-full object-cover ring-1 ring-(--line)',
        )}
      />
    )
  }
  const initials = user.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
  return (
    <span
      className={cn(
        dim,
        'inline-flex shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,white)] font-semibold text-(--ink) ring-1 ring-(--line)',
      )}
      aria-hidden
    >
      {initials || <UserRound className="size-3.5" />}
    </span>
  )
}

/** Toolbar button + sheet: lock origin and later RAB changes. */
export default function ProjectRabChangeHistory({
  projectId,
  refreshKey,
}: Props) {
  const [rows, setRows] = useState<ProjectRabChangeSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [details, setDetails] = useState<
    Partial<Record<string, ProjectRabChangeDetail>>
  >({})
  const [lockOrigin, setLockOrigin] = useState<ProjectRabLockOrigin | null>(
    null,
  )
  const [lockOriginLoaded, setLockOriginLoaded] = useState(false)
  const [loadingId, setLoadingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await apiFetch<ProjectRabChangeSummary[]>(
        `/project/${projectId}/rab/changes`,
      )
      if (!res.success) {
        setError(res.message || 'Failed to load change history')
        return
      }
      setRows(res.data)
      setDetails((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([, d]) => d?.status !== 'draft'),
        ),
      )
      setLockOrigin(null)
      setLockOriginLoaded(false)
    } catch {
      setError('Unable to reach the server')
    }
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const ensureLockOrigin =
    useCallback(async (): Promise<ProjectRabLockOrigin | null> => {
      if (lockOriginLoaded) return lockOrigin
      setLoadingId(LOCK_ORIGIN_ID)
      try {
        const res = await apiFetch<ProjectRabLockOrigin | null>(
          `/project/${projectId}/rab/lock-origin`,
        )
        if (!res.success) {
          toast.error(res.message || 'Failed to load lock details')
          return null
        }
        setLockOrigin(res.data)
        setLockOriginLoaded(true)
        return res.data
      } catch {
        toast.error('Unable to reach the server')
        return null
      } finally {
        setLoadingId(null)
      }
    }, [lockOrigin, lockOriginLoaded, projectId])

  useEffect(() => {
    if (!sheetOpen || lockOriginLoaded) return
    void ensureLockOrigin()
  }, [sheetOpen, lockOriginLoaded, ensureLockOrigin])

  async function toggleExpand(change: ProjectRabChangeSummary) {
    if (openId === change.id) {
      setOpenId(null)
      return
    }
    setOpenId(change.id)
    if (details[change.id]) return
    setLoadingId(change.id)
    try {
      const res = await apiFetch<ProjectRabChangeDetail>(
        `/project/${projectId}/rab/changes/${change.id}`,
      )
      if (!res.success) {
        toast.error(res.message || 'Failed to load change')
        return
      }
      setDetails((prev) => ({ ...prev, [change.id]: res.data }))
    } catch {
      toast.error('Unable to reach the server')
    } finally {
      setLoadingId(null)
    }
  }

  async function toggleLockOrigin() {
    if (openId === LOCK_ORIGIN_ID) {
      setOpenId(null)
      return
    }
    setOpenId(LOCK_ORIGIN_ID)
    await ensureLockOrigin()
  }

  const busyList = rows === null && !error

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 gap-1.5"
        disabled={busyList || Boolean(error)}
        onClick={() => setSheetOpen(true)}
      >
        <History className="size-3.5" aria-hidden />
        View activity
      </Button>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        >
          <SheetHeader className="shrink-0 border-b border-(--line) px-5 py-4 pr-12">
            <SheetTitle>RAB activity</SheetTitle>
            <SheetDescription>
              Newest first. Click a row to see what changed.
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            {error ? (
              <div className="flex items-center gap-3 px-2 text-sm">
                <span className="text-red-600">{error}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void load()}
                >
                  Retry
                </Button>
              </div>
            ) : rows === null ? (
              <p
                className={cn(
                  'flex items-center gap-2 px-2 text-sm',
                  hintClassName,
                )}
              >
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                Loading activity…
              </p>
            ) : (
              <ul className="divide-y divide-(--line)">
                {rows.map((change) => {
                  const whenIso = change.committedAt ?? change.openedAt
                  const by = change.committedBy ?? change.openedBy
                  const detail = details[change.id]
                  const expanded = openId === change.id
                  return (
                    <ActivityRow
                      key={change.id}
                      title={titleFor(change)}
                      badge={
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                            STATUS_CLASS[change.status],
                          )}
                        >
                          {statusLabel(change)}
                        </span>
                      }
                      reason={change.reason}
                      user={by}
                      whenIso={whenIso}
                      expanded={expanded}
                      loading={loadingId === change.id || (expanded && !detail)}
                      onToggle={() => void toggleExpand(change)}
                    >
                      {detail ? <ChangeDetail detail={detail} /> : null}
                    </ActivityRow>
                  )
                })}
                <ActivityRow
                  title="RAB locked"
                  badge={
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-900 ring-1 ring-sky-200 ring-inset">
                      First version
                    </span>
                  }
                  reason=""
                  user={lockOrigin?.lockedBy ?? null}
                  whenIso={lockOrigin?.lockedAt ?? null}
                  expanded={openId === LOCK_ORIGIN_ID}
                  loading={
                    openId === LOCK_ORIGIN_ID &&
                    (loadingId === LOCK_ORIGIN_ID || !lockOriginLoaded)
                  }
                  onToggle={() => void toggleLockOrigin()}
                >
                  {lockOrigin ? <LockOriginDetail origin={lockOrigin} /> : null}
                </ActivityRow>
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

/** One activity entry: a single clickable line; details open below it. */
function ActivityRow({
  title,
  badge,
  reason,
  user,
  whenIso,
  expanded,
  loading,
  onToggle,
  children,
}: {
  title: string
  badge: ReactNode
  reason: string
  user: ProjectRabUserRef | null
  whenIso: string | null
  expanded: boolean
  loading: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const relative = whenIso ? relativeWhen(whenIso) : ''
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={cn(
          'flex w-full items-start gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-(--surface)',
          expanded && 'bg-(--surface)',
        )}
      >
        {expanded ? (
          <ChevronDown
            className="mt-0.5 size-4 shrink-0 text-(--muted)"
            aria-hidden
          />
        ) : (
          <ChevronRight
            className="mt-0.5 size-4 shrink-0 text-(--muted)"
            aria-hidden
          />
        )}
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-(--ink)">{title}</span>
            {badge}
          </span>
          {reason.trim() ? (
            <span className="block text-sm text-(--ink)">
              “{reason.trim()}”
            </span>
          ) : null}
        </span>
        <span
          className={cn(
            'flex shrink-0 items-center gap-2 text-right text-sm',
            hintClassName,
          )}
        >
          {user ? <UserAvatar user={user} size="sm" /> : null}
          <span>
            {user ? (
              <span className="block font-medium text-(--ink)">
                {user.name}
              </span>
            ) : null}
            {whenIso ? (
              <span className="block" title={formatCostingWhen(whenIso)}>
                {relative || formatCostingWhen(whenIso)}
              </span>
            ) : null}
          </span>
        </span>
      </button>
      {expanded ? (
        <div className="px-2 pt-1 pb-4 pl-9">
          {loading ? (
            <p className={cn('flex items-center gap-2 text-sm', hintClassName)}>
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              Loading…
            </p>
          ) : (
            children
          )}
        </div>
      ) : null}
    </li>
  )
}

type ChangeRow = {
  id: string
  kind: 'added' | 'removed' | 'changed'
  label: string
  what: string
  sub?: string
  before: string
  after: string
}

type LineDiffWithMeta = ProjectRabChangeLineDiff & {
  materialCode?: string | null
  uomSymbol?: string | null
}

function priceAt(q: string | null, price: string | null, uom: string): string {
  if (q === null && price === null) return '—'
  return `${qty(q)}${uom} @ ${rupiah(price)}`
}

function lineRows(lines: LineDiffWithMeta[]): ChangeRow[] {
  return lines.map((d) => {
    const uom = d.uomSymbol ? ` ${d.uomSymbol}` : ''
    const subParts = [
      d.materialCode ?? null,
      d.processChanges && d.processChanges.length > 0
        ? processSummary(d.processChanges)
        : null,
    ].filter(Boolean)
    return {
      id: `line:${d.key}`,
      kind: d.kind,
      label: changeKindLabel(d.kind),
      what: d.materialName ?? '—',
      sub: subParts.length > 0 ? subParts.join(' · ') : undefined,
      before: priceAt(d.oldTotalQty, d.oldUnitPrice, uom),
      after: priceAt(d.newTotalQty, d.newUnitPrice, uom),
    }
  })
}

/** Every kind of difference in one list, so a change reads top to bottom. */
function changeRows(detail: ProjectRabChangeDetail): ChangeRow[] {
  return [
    ...detail.versionDiff.map((v): ChangeRow => ({
      id: `ver:${v.shopDrawingItemId}`,
      kind: 'changed',
      label: 'New drawing',
      what: v.shopDrawingItemName,
      sub: 'Shop drawing version',
      before: versionLabel(v.fromVersion),
      after: versionLabel(v.toVersion),
    })),
    ...detail.boqDiff.map((b): ChangeRow => ({
      id: `boq:${b.kind}:${b.shopDrawingFileId}`,
      kind: b.kind,
      label: b.kind === 'added' ? 'BOQ added' : 'BOQ removed',
      what: b.shopDrawingItemName,
      sub: b.fileVersion !== null ? `Drawing v${b.fileVersion}` : undefined,
      before: b.kind === 'added' ? '—' : 'In RAB',
      after: b.kind === 'added' ? 'In RAB' : '—',
    })),
    ...detail.boqMaterialDiff.map((m): ChangeRow => {
      const uom = m.uomSymbol ? ` ${m.uomSymbol}` : ''
      return {
        id: `mat:${m.shopDrawingFileId}:${m.key}`,
        kind: m.kind,
        label: materialChangeLabel(m),
        what: m.materialName ?? m.key,
        sub: `Shop drawing material · ${m.shopDrawingItemName}${m.fileVersion !== null ? ` v${m.fileVersion}` : ''}`,
        before: m.oldTotalQty !== null ? `${m.oldTotalQty}${uom}` : '—',
        after: m.newTotalQty !== null ? `${m.newTotalQty}${uom}` : '—',
      }
    }),
    ...lineRows(detail.lineDiff),
  ]
}

function ChangeTable({ rows }: { rows: ChangeRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-left text-sm">
        <thead className={hintClassName}>
          <tr>
            <th className="py-1.5 pr-3 font-medium">What</th>
            <th className="py-1.5 pr-3 font-medium">Change</th>
            <th className="py-1.5 pr-3 text-right font-medium">Before</th>
            <th className="py-1.5 text-right font-medium">After</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-(--line) align-top">
              <td className="py-2 pr-3">
                <span className="font-medium">{r.what}</span>
                {r.sub ? (
                  <span className={cn('block', hintClassName)}>{r.sub}</span>
                ) : null}
              </td>
              <td className="py-2 pr-3">
                <span
                  className={cn(
                    'inline-flex rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
                    changeKindBadgeClass(r.kind),
                  )}
                >
                  {r.label}
                </span>
              </td>
              <td
                className={cn(
                  'py-2 pr-3 text-right tabular-nums',
                  hintClassName,
                  r.kind === 'removed' && 'line-through',
                )}
              >
                {r.before}
              </td>
              <td className="py-2 text-right font-medium tabular-nums">
                {r.after}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LockOriginDetail({ origin }: { origin: ProjectRabLockOrigin }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="tabular-nums">
        Total at lock{' '}
        <span className="font-semibold">{rupiah(origin.grandTotal)}</span>
        <span className={hintClassName}>
          {' '}
          · {origin.lines.length} line{origin.lines.length === 1 ? '' : 's'}
        </span>
      </p>
      {origin.lines.length === 0 ? (
        <p className={hintClassName}>No lines on the locked RAB.</p>
      ) : (
        <ChangeTable rows={lineRows(origin.lines)} />
      )}
    </div>
  )
}

function ChangeDetail({ detail }: { detail: ProjectRabChangeDetail }) {
  const before = detail.baselineGrandTotal
  const after = detail.grandTotal
  const delta =
    before !== null && after !== null ? Number(after) - Number(before) : null
  const rows = changeRows(detail)

  return (
    <div className="space-y-3 text-sm">
      <p className="tabular-nums">
        Total {rupiah(before)} →{' '}
        <span className="font-semibold">{rupiah(after)}</span>
        {delta !== null && delta !== 0 ? (
          <span className={delta > 0 ? 'text-amber-800' : 'text-emerald-700'}>
            {' '}
            ({delta > 0 ? '+' : '−'}
            {rupiah(String(Math.abs(delta)))})
          </span>
        ) : null}
        {detail.status === 'draft' ? (
          <span className={hintClassName}> · still open, may change</span>
        ) : null}
      </p>
      {rows.length === 0 ? (
        <p className={hintClassName}>No differences recorded.</p>
      ) : (
        <ChangeTable rows={rows} />
      )}
    </div>
  )
}
