import { useState } from 'react'
import toast from 'react-hot-toast'
import { CalendarClock, LoaderCircle, UserRound } from 'lucide-react'
import { StatusBadge } from '#/components/forms/dashboard/widgets'
import ProductionPicPicker from '#/components/forms/production/ProductionPicPicker'
import { Button } from '#/components/ui/button'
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
import type { ProjectDocumentPlan } from '#/lib/project'
import { hintClassName } from '#/lib/ui-classes'
import { cn } from '#/lib/utils'
import { documentPlanStatus, formatYmdRange } from '#/lib/workspace'

type Props = {
  projectId: string
  kind: string
  kindLabel: string
  plan: ProjectDocumentPlan
  realizedAt: string | null
  canManage: boolean
  onSaved: () => void
}

/** PIC + planned dates of one tender document, and whether it was uploaded on time. */
export default function DocumentPlanLine({
  projectId,
  kind,
  kindLabel,
  plan,
  realizedAt,
  canManage,
  onSaved,
}: Props) {
  const [open, setOpen] = useState(false)
  const hasPlan = Boolean(
    plan.picUserId || plan.plannedStart || plan.plannedFinish,
  )
  const status = documentPlanStatus(plan.plannedFinish, realizedAt)

  if (!hasPlan) {
    if (!canManage) return null
    return (
      <>
        <button
          type="button"
          className={cn(
            'self-start text-xs underline-offset-4 hover:underline',
            hintClassName,
          )}
          onClick={() => setOpen(true)}
        >
          Set PIC and plan
        </button>
        <PlanDialog
          open={open}
          onOpenChange={setOpen}
          projectId={projectId}
          kind={kind}
          kindLabel={kindLabel}
          plan={plan}
          onSaved={onSaved}
        />
      </>
    )
  }

  const body = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1 text-(--ink)">
        <UserRound className="size-3.5 text-(--muted)" aria-hidden />
        {plan.picName ?? 'No PIC'}
      </span>
      <span className="inline-flex items-center gap-1 text-(--ink)">
        <CalendarClock className="size-3.5 text-(--muted)" aria-hidden />
        {formatYmdRange(plan.plannedStart, plan.plannedFinish)}
      </span>
      {status ? (
        <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
      ) : null}
    </div>
  )

  return (
    <>
      {canManage ? (
        <button
          type="button"
          className="-mx-1 rounded px-1 py-0.5 text-left hover:bg-(--surface)"
          aria-label={`Edit ${kindLabel} PIC and plan`}
          onClick={() => setOpen(true)}
        >
          {body}
        </button>
      ) : (
        body
      )}
      <PlanDialog
        open={open}
        onOpenChange={setOpen}
        projectId={projectId}
        kind={kind}
        kindLabel={kindLabel}
        plan={plan}
        onSaved={onSaved}
      />
    </>
  )
}

function PlanDialog({
  open,
  onOpenChange,
  projectId,
  kind,
  kindLabel,
  plan,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  kind: string
  kindLabel: string
  plan: ProjectDocumentPlan
  onSaved: () => void
}) {
  const [picUserId, setPicUserId] = useState<string | null>(plan.picUserId)
  const [start, setStart] = useState(plan.plannedStart ?? '')
  const [finish, setFinish] = useState(plan.plannedFinish ?? '')
  const [saving, setSaving] = useState(false)

  function reset() {
    setPicUserId(plan.picUserId)
    setStart(plan.plannedStart ?? '')
    setFinish(plan.plannedFinish ?? '')
  }

  async function save(next: {
    picUserId: string | null
    plannedStart: string
    plannedFinish: string
  }) {
    if (
      next.plannedStart &&
      next.plannedFinish &&
      next.plannedFinish < next.plannedStart
    ) {
      toast.error('Plan end is before plan start')
      return
    }
    setSaving(true)
    try {
      const response = await apiFetch(
        `/project/${projectId}/documents/${kind}/plan`,
        {
          method: 'PUT',
          body: JSON.stringify({
            picUserId: next.picUserId,
            plannedStart: next.plannedStart || null,
            plannedFinish: next.plannedFinish || null,
          }),
        },
      )
      if (!response.success) {
        toast.error(response.message || 'Failed to save plan')
        return
      }
      toast.success('Plan saved')
      onOpenChange(false)
      onSaved()
    } catch {
      toast.error('Unable to reach the server')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (saving) return
        if (next) reset()
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{kindLabel} plan</DialogTitle>
          <DialogDescription>
            All optional. It counts as done once a file is uploaded.
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm text-(--muted)">PIC</p>
            <ProductionPicPicker
              value={picUserId}
              fallbackLabel={plan.picName ?? undefined}
              onChange={setPicUserId}
              usersPath="/project/pic-users"
              ariaLabel={`${kindLabel} PIC`}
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
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={() =>
              void save({
                picUserId: null,
                plannedStart: '',
                plannedFinish: '',
              })
            }
          >
            Clear plan
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() =>
              void save({
                picUserId,
                plannedStart: start,
                plannedFinish: finish,
              })
            }
          >
            {saving ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
