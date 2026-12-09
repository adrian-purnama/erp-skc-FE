import { createFileRoute } from '@tanstack/react-router'
import MyWorkPanel from '#/components/forms/workspace/MyWorkPanel'

export const Route = createFileRoute('/_authenticated/dashboard/')({
  component: MyWorkPanel,
})
