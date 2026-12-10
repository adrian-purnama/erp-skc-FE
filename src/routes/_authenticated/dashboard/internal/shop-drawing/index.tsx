import { createFileRoute } from '@tanstack/react-router'
import ShopDrawingForm from '#/components/forms/ShopDrawingForm'
import { requirePermissionBeforeLoad } from '#/lib/requirePermissionBeforeLoad'

type ShopDrawingSearch = {
  projectId?: string
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export const Route = createFileRoute(
  '/_authenticated/dashboard/internal/shop-drawing/',
)({
  beforeLoad: () => requirePermissionBeforeLoad('project.view'),
  validateSearch: (search: Record<string, unknown>): ShopDrawingSearch => ({
    projectId: optionalString(search.projectId),
  }),
  component: ShopDrawingPage,
})

function ShopDrawingPage() {
  const { projectId } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <ShopDrawingForm
      projectId={projectId}
      onProjectIdChange={(next) => {
        void navigate({ search: { projectId: next }, replace: true })
      }}
    />
  )
}
