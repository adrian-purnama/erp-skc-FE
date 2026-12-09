import { createFileRoute } from '@tanstack/react-router'
import TeamTrackingForm from '#/components/forms/workspace/TeamTrackingForm'
import { requirePermissionBeforeLoad } from '#/lib/requirePermissionBeforeLoad'

export const Route = createFileRoute('/_authenticated/dashboard/team/')({
  beforeLoad: () => requirePermissionBeforeLoad('workspace.team.view'),
  component: TeamTrackingForm,
})
