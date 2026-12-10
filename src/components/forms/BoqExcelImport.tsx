import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { CheckCircle2, FileSpreadsheet, LoaderCircle } from 'lucide-react'
import { changeKindBadgeClass } from '#/components/forms/costingStatus'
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
import { apiFetch } from '#/lib/api'
import type { BoqExcelPreview, BoqExcelRow } from '#/lib/project'
import { cn } from '#/lib/utils'

type Props = {
  projectId: string
  canManage: boolean
  /** Bump to re-read (e.g. after items change). */
  refreshKey: number
  onImported: () => void
}

function pendingRows(preview: BoqExcelPreview | null): BoqExcelRow[] {
  return preview?.rows.filter((r) => r.status !== 'same') ?? []
}

/** Rows that can be imported now (a locked RAB blocks some qty changes). */
function pickable(rows: BoqExcelRow[]): string[] {
  return rows.filter((r) => !r.qtyBlocked).map((r) => r.code)
}

function StatusBadge({ status }: { status: BoqExcelRow['status'] }) {
  if (status === 'same') return null
  return (
    <span
      className={cn(
        'inline-flex rounded-sm px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        changeKindBadgeClass(status === 'new' ? 'added' : 'changed'),
      )}
    >
      {status === 'new' ? 'New' : 'Changed'}
    </span>
  )
}

/** Banner + review dialog that creates Shop Drawing items from the BOQ Excel. */
export default function BoqExcelImport({
  projectId,
  canManage,
  refreshKey,
  onImported,
}: Props) {
  const [preview, setPreview] = useState<BoqExcelPreview | null>(null)
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<BoqExcelPreview>(
        `/project/${projectId}/boq-excel/preview`,
      )
      setPreview(res.success ? res.data : null)
    } catch {
      setPreview(null)
    }
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const pending = useMemo(() => pendingRows(preview), [preview])
  const newCount = pending.filter((r) => r.status === 'new').length
  const changedCount = pending.length - newCount
  const sameCount = (preview?.rows.length ?? 0) - pending.length

  if (!preview?.document) return null
  const doc = preview.document
  const source = `BOQ Excel v${doc.version}`

  if (!preview.recognized) {
    return (
      <p className="text-sm text-(--muted)">
        {source} is not in the BOQ template layout (Kode, Nama, Dimensi, Qty), so it
        can’t create items. Download the template from Tender → BOQ Excel.
      </p>
    )
  }

  if (pending.length === 0) {
    if (preview.rows.length === 0) return null
    return (
      <p className="inline-flex items-center gap-1.5 text-sm text-(--muted)">
        <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
        All {preview.rows.length} items match {source}.
      </p>
    )
  }

  function openReview() {
    setPicked(new Set(pickable(pending)))
    setOpen(true)
  }

  async function confirm() {
    if (picked.size === 0) return
    setSaving(true)
    try {
      const res = await apiFetch<{ created: number; updated: number }>(
        `/project/${projectId}/boq-excel/import`,
        { method: 'POST', body: JSON.stringify({ codes: [...picked] }) },
      )
      if (!res.success) {
        toast.error(res.message || 'Import failed')
        return
      }
      const parts: string[] = []
      if (res.data.created) parts.push(`${res.data.created} created`)
      if (res.data.updated) parts.push(`${res.data.updated} updated`)
      toast.success(parts.join(', ') || 'Nothing changed')
      setOpen(false)
      onImported()
      await load()
    } catch {
      toast.error('Unable to reach the server')
    } finally {
      setSaving(false)
    }
  }

  const summary = [
    newCount ? `${newCount} new` : null,
    changedCount ? `${changedCount} changed` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const pickedNew = pending.filter(
    (r) => r.status === 'new' && picked.has(r.code),
  ).length
  const pickedChanged = picked.size - pickedNew
  const pickableCodes = pickable(pending)
  const allPicked =
    pickableCodes.length > 0 && picked.size === pickableCodes.length

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700 dark:bg-amber-950/40">
        <FileSpreadsheet
          className="size-5 shrink-0 text-amber-700"
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            {source} has items to add: {summary}
          </p>
          <p className="truncate text-sm text-(--muted)">
            {doc.originalFilename}
            {preview.errors.length > 0
              ? ` · ${preview.errors.length} row${preview.errors.length === 1 ? '' : 's'} skipped`
              : ''}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant={canManage ? 'default' : 'outline'}
          onClick={openReview}
        >
          {canManage ? 'Review and add' : 'View'}
        </Button>
      </div>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!saving) setOpen(next)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Items from {source}</DialogTitle>
            <DialogDescription>
              Matched to Shop Drawing items by kode. New kodes are created;
              changed ones get the new name, dimension and qty. An empty Qty
              keeps the item&rsquo;s qty.
              {sameCount > 0
                ? ` ${sameCount} already ${sameCount === 1 ? 'matches' : 'match'}.`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-(--line)">
            <div className="grid grid-cols-[2rem_6rem_minmax(0,1fr)_minmax(0,9rem)_5.5rem] items-center gap-3 border-b border-(--line) bg-(--surface) px-3 py-2 text-sm font-medium">
              {canManage ? (
                <Checkbox
                  checked={allPicked}
                  disabled={saving}
                  onCheckedChange={(c) =>
                    setPicked(
                      c === true
                        ? new Set(pickableCodes)
                        : new Set(),
                    )
                  }
                  aria-label="Select all"
                />
              ) : (
                <span />
              )}
              <span>Kode</span>
              <span>Nama</span>
              <span>Dimensi</span>
              <span>Qty</span>
            </div>
            <ul className="max-h-[50vh] overflow-y-auto">
              {pending.map((r) => {
                const nameChanged =
                  r.status === 'changed' && r.currentName !== r.name
                const dimChanged =
                  r.status === 'changed' && r.currentDimension !== r.dimension
                const qtyChanged =
                  r.status === 'changed' &&
                  r.qty !== null &&
                  r.currentQty !== r.qty
                return (
                  <li
                    key={r.code}
                    className="grid grid-cols-[2rem_6rem_minmax(0,1fr)_minmax(0,9rem)_5.5rem] items-start gap-3 border-b border-(--line) px-3 py-2 text-sm last:border-b-0"
                  >
                    {canManage ? (
                      <Checkbox
                        className="mt-0.5"
                        checked={picked.has(r.code)}
                        disabled={saving || r.qtyBlocked !== null}
                        onCheckedChange={(c) =>
                          setPicked((prev) => {
                            const next = new Set(prev)
                            if (c === true) next.add(r.code)
                            else next.delete(r.code)
                            return next
                          })
                        }
                        aria-label={`Add ${r.code}`}
                      />
                    ) : (
                      <span />
                    )}
                    <span className="space-y-1">
                      <span className="block font-medium">{r.code}</span>
                      <StatusBadge status={r.status} />
                    </span>
                    <span className="min-w-0">
                      <span className="block">{r.name}</span>
                      {nameChanged ? (
                        <span className="block text-(--muted) line-through">
                          {r.currentName}
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block">{r.dimension || '—'}</span>
                      {dimChanged ? (
                        <span className="block text-(--muted) line-through">
                          {r.currentDimension || '—'}
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0">
                      {r.qty === null ? (
                        <span className="block text-(--muted)">
                          {r.currentQty ?? '—'}
                        </span>
                      ) : (
                        <span className="block">{r.qty}</span>
                      )}
                      {qtyChanged ? (
                        <span className="block text-(--muted) line-through">
                          {r.currentQty ?? 'not set'}
                        </span>
                      ) : null}
                      {r.qtyBlocked ? (
                        <span className="block text-amber-700 dark:text-amber-400">
                          {r.qtyBlocked}
                        </span>
                      ) : null}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>

          {preview.errors.length > 0 ? (
            <div className="space-y-1 rounded-md bg-(--surface) px-3 py-2 text-sm">
              <p className="font-medium">Skipped rows</p>
              <ul className="text-(--muted)">
                {preview.errors.map((e) => (
                  <li key={e.row}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {canManage ? (
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={saving || picked.size === 0}
                onClick={() => void confirm()}
              >
                {saving ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                ) : null}
                {[
                  pickedNew ? `Create ${pickedNew}` : null,
                  pickedChanged ? `Update ${pickedChanged}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Select items'}
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
