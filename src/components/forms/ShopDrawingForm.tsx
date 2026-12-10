import { useCallback, useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import ProjectCostingStatusStrip from '#/components/forms/ProjectCostingStatusStrip'
import ProjectDocumentsPanel from '#/components/forms/ProjectDocumentsPanel'
import ProjectShopDrawingPanel from '#/components/forms/ProjectShopDrawingPanel'
import TenderProjectPicker from '#/components/forms/TenderProjectPicker'
import { useAuth } from '#/context/authContext'
import { apiFetch } from '#/lib/api'
import { INTERNAL_DOCUMENT_KINDS } from '#/lib/project'
import type { ProjectRab } from '#/lib/project'
import {
  buttonOutlineClassName,
  hintClassName,
  pageTitleClassName,
} from '#/lib/ui-classes'
import { cn } from '#/lib/utils'

type Props = {
  projectId?: string
  onProjectIdChange: (projectId: string | undefined) => void
}

/** Shop Drawing step: the items (kode, qty, ukuran), their drawings and PIC/plan. */
export default function ShopDrawingForm({
  projectId,
  onProjectIdChange,
}: Props) {
  const { can } = useAuth()
  const canManage = can('project.manage')
  const [rab, setRab] = useState<ProjectRab | null>(null)

  const loadRab = useCallback(async () => {
    if (!projectId) {
      setRab(null)
      return
    }
    try {
      const res = await apiFetch<ProjectRab | null>(`/project/${projectId}/rab`)
      setRab(res.success ? (res.data ?? null) : null)
    } catch {
      setRab(null)
    }
  }, [projectId])

  useEffect(() => {
    void loadRab()
  }, [loadRab])

  return (
    <div className="min-w-0 space-y-6">
      <div className="space-y-3">
        {projectId ? (
          <Link
            to="/dashboard/projects/$projectId"
            params={{ projectId }}
            className={cn(
              'inline-flex items-center gap-1 text-sm no-underline hover:text-(--ink)',
              hintClassName,
            )}
          >
            <ArrowLeft className="size-4" aria-hidden />
            Project
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className={pageTitleClassName}>Shop Drawing</h1>
          <div className="w-full max-w-md min-w-[16rem] sm:w-auto sm:flex-1">
            <TenderProjectPicker
              projectId={projectId ?? ''}
              onProjectIdChange={(next) => onProjectIdChange(next || undefined)}
              ariaLabel="Shop Drawing project"
            />
          </div>
        </div>
      </div>

      {!projectId ? (
        <p className={hintClassName}>Choose a project to enter its items.</p>
      ) : (
        <>
          <ProjectCostingStatusStrip
            projectId={projectId}
            rab={rab}
            surface="shopDrawing"
            actions={
              <Link
                to="/dashboard/internal/boq"
                search={{ projectId }}
                className={cn(
                  buttonOutlineClassName,
                  'inline-flex h-8 items-center gap-1.5 no-underline',
                )}
              >
                Open BOQ
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
          <div className="space-y-4">
            <ProjectDocumentsPanel
              projectId={projectId}
              canManage={canManage}
              kinds={INTERNAL_DOCUMENT_KINDS}
            />
            <ProjectShopDrawingPanel
              projectId={projectId}
              canManage={canManage}
              onChanged={() => void loadRab()}
            />
          </div>
        </>
      )}
    </div>
  )
}
