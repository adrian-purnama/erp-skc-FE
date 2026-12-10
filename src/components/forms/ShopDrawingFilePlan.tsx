import { useState } from 'react'
import toast from 'react-hot-toast'
import { LoaderCircle } from 'lucide-react'
import { StatusBadge } from '#/components/forms/dashboard/widgets'
import ProductionPicPicker from '#/components/forms/production/ProductionPicPicker'
import { Button } from '#/components/ui/button'
import { Checkbox } from '#/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { apiFetch } from '#/lib/api'
import type { ShopDrawingFileKind, ShopDrawingFilePlan } from '#/lib/project'
import { hintClassName } from '#/lib/ui-classes'
import { cn } from '#/lib/utils'
import {
  daysBetweenYmd,
  todayYmdJakarta,
  ymdInJakarta,
} from '#/lib/projectCalendar'
import { formatYmdRange } from '#/lib/workspace'

export const SHOP_DRAWING_FILE_KIND_LABELS: Record<
  ShopDrawingFileKind,
  string
> = {
  drawing: 'Shop drawing',
  production: 'File Produksi',
}

/**
 * Days past the plan end: to the first upload when done, else to today.
 * Null when on time or without a plan end.
 */
function daysLate(plan: ShopDrawingFilePlan): number | null {
  if (!plan.plannedFinish) return null
  const until = plan.realizedAt
    ? ymdInJakarta(plan.realizedAt)
    : todayYmdJakarta()
  if (until <= plan.plannedFinish) return null
  return daysBetweenYmd(plan.plannedFinish, until)
}

/**
 * One file's PIC and plan in a table row: who, by when, and a red badge only
 * when it is (or was) late. Click to edit when allowed.
 */
export function FilePlanLine({
  plan,
  shortLabel,
  fileLabel,
  canManage,
  onEdit,
}: {
  plan: ShopDrawingFilePlan
  /** Row label matching the Files column, e.g. "Drawing". */
  shortLabel: string
  fileLabel: string
  canManage: boolean
  onEdit: () => void
}) {
  const hasPlan = Boolean(
    plan.picUserId || plan.plannedStart || plan.plannedFinish,
  )
  const late = daysLate(plan)

  const label = (
    <span className={cn('w-16 shrink-0 py-1.5 text-sm', hintClassName)}>
      {shortLabel}
    </span>
  )
  const body = hasPlan ? (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-sm">
      {/* Own line, cut with "…" so a long name never widens the column. */}
      <span
        className={cn(
          'min-w-0 basis-full truncate',
          !plan.picName && hintClassName,
        )}
        title={plan.picName ?? undefined}
      >
        {plan.picName ?? 'No PIC'}
      </span>
      {plan.plannedStart || plan.plannedFinish ? (
        <span className={cn('whitespace-nowrap', hintClassName)}>
          {formatYmdRange(plan.plannedStart, plan.plannedFinish)}
        </span>
      ) : null}
      {late ? (
        <StatusBadge tone="danger">
          {late === 1 ? '1 day late' : `${late} days late`}
        </StatusBadge>
      ) : null}
    </span>
  ) : (
    <span className={cn('flex-1 py-1.5 text-sm', hintClassName)}>
      {canManage ? 'Set PIC' : '—'}
    </span>
  )

  if (!canManage) {
    return (
      <div className="flex min-h-8 items-start gap-2">
        {label}
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      className="-mx-1 flex min-h-8 w-full items-start gap-2 rounded px-1 text-left hover:bg-(--surface)"
      aria-label={`Edit ${fileLabel} PIC and plan`}
      onClick={onEdit}
    >
      {label}
      {body}
    </button>
  )
}

export type ShopDrawingPlanTarget =
  | {
      mode: 'single'
      itemId: string
      itemLabel: string
      fileKind: ShopDrawingFileKind
      plan: ShopDrawingFilePlan
    }
  | { mode: 'bulk'; itemIds: string[] }

/**
 * PIC + plan for one file of one item, or for many items at once. In bulk
 * mode empty fields keep each item's current value.
 */
export function ShopDrawingPlanDialog({
  projectId,
  target,
  onClose,
  onSaved,
}: {
  projectId: string
  target: ShopDrawingPlanTarget | null
  onClose: () => void
  onSaved: () => void
}) {
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      {target ? (
        <PlanForm
          // Fresh form state for each target.
          key={
            target.mode === 'single'
              ? `${target.itemId}:${target.fileKind}`
              : `bulk:${target.itemIds.length}`
          }
          projectId={projectId}
          target={target}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  )
}

function PlanForm({
  projectId,
  target,
  onClose,
  onSaved,
}: {
  projectId: string
  target: ShopDrawingPlanTarget
  onClose: () => void
  onSaved: () => void
}) {
  const single = target.mode === 'single' ? target : null
  const [kinds, setKinds] = useState<Record<ShopDrawingFileKind, boolean>>({
    drawing: true,
    production: true,
  })
  const [picUserId, setPicUserId] = useState<string | null>(
    single?.plan.picUserId ?? null,
  )
  const [start, setStart] = useState(single?.plan.plannedStart ?? '')
  const [finish, setFinish] = useState(single?.plan.plannedFinish ?? '')
  const [saving, setSaving] = useState(false)

  const itemIds = single
    ? [single.itemId]
    : target.mode === 'bulk'
      ? target.itemIds
      : []
  const fileKinds: ShopDrawingFileKind[] = single
    ? [single.fileKind]
    : (['drawing', 'production'] as const).filter((k) => kinds[k])
  const count = itemIds.length

  async function send(body: Record<string, unknown>) {
    if (fileKinds.length === 0) {
      toast.error('Pick Shop drawing, File Produksi, or both')
      return
    }
    setSaving(true)
    try {
      const response = await apiFetch<{ updated: number }>(
        `/project/${projectId}/shop-drawing/plans`,
        {
          method: 'PUT',
          body: JSON.stringify({ itemIds, fileKinds, ...body }),
        },
      )
      if (!response.success) {
        toast.error(response.message || 'Failed to save PIC and plan')
        return
      }
      toast.success(response.message || 'Saved')
      onClose()
      onSaved()
    } catch {
      toast.error('Unable to reach the server')
    } finally {
      setSaving(false)
    }
  }

  function save() {
    if (start && finish && finish < start) {
      toast.error('Plan end is before plan start')
      return
    }
    if (single) {
      void send({
        picUserId,
        plannedStart: start || null,
        plannedFinish: finish || null,
      })
      return
    }
    const body: Record<string, unknown> = {}
    if (picUserId) body.picUserId = picUserId
    if (start) body.plannedStart = start
    if (finish) body.plannedFinish = finish
    if (Object.keys(body).length === 0) {
      toast.error('Pick a PIC or a plan date')
      return
    }
    void send(body)
  }

  function clear() {
    void send({ picUserId: null, plannedStart: null, plannedFinish: null })
  }

  const title = single
    ? `${SHOP_DRAWING_FILE_KIND_LABELS[single.fileKind]} · ${single.itemLabel}`
    : `Assign ${count} ${count === 1 ? 'item' : 'items'}`

  return (
    <DialogContent
      className="sm:max-w-md"
      onInteractOutside={(e) => {
        if (saving) e.preventDefault()
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {single
            ? 'All optional. It counts as done once the file is uploaded.'
            : 'Blank fields keep what each item already has. Each file counts as done once it is uploaded.'}
        </DialogDescription>
      </DialogHeader>

      <div className="min-w-0 space-y-4">
        {single ? null : (
          <fieldset className="space-y-2">
            <legend className="text-sm text-(--muted)">Files</legend>
            <div className="flex flex-wrap gap-4">
              {(['drawing', 'production'] as const).map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={kinds[k]}
                    onCheckedChange={(v) =>
                      setKinds((prev) => ({ ...prev, [k]: v === true }))
                    }
                  />
                  {SHOP_DRAWING_FILE_KIND_LABELS[k]}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="space-y-1.5">
          <p className="text-sm text-(--muted)">PIC</p>
          <ProductionPicPicker
            value={picUserId}
            fallbackLabel={single?.plan.picName ?? undefined}
            onChange={setPicUserId}
            usersPath="/project/pic-users"
            noneLabel={single ? 'No PIC' : 'Keep current PIC'}
            ariaLabel="PIC"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5 text-sm">
            <span className="text-(--muted)">Plan start</span>
            <Input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="text-(--muted)">Plan end</span>
            <Input
              type="date"
              value={finish}
              min={start || undefined}
              onChange={(e) => setFinish(e.target.value)}
            />
          </label>
        </div>
      </div>

      <DialogFooter className="gap-2 sm:justify-between">
        <Button type="button" variant="ghost" disabled={saving} onClick={clear}>
          {single ? 'Clear plan' : 'Clear PIC and dates'}
        </Button>
        <Button type="button" disabled={saving} onClick={save}>
          {saving ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : null}
          {single ? 'Save' : `Assign ${count}`}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
