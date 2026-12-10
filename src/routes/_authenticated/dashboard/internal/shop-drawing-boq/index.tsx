import { createFileRoute, redirect } from '@tanstack/react-router'

type OldSearch = {
  projectId?: string
  itemId?: string
  fileId?: string
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

/**
 * Old combined page, now split: links with an item go to the BOQ editor,
 * the rest to Shop Drawing.
 */
export const Route = createFileRoute(
  '/_authenticated/dashboard/internal/shop-drawing-boq/',
)({
  validateSearch: (search: Record<string, unknown>): OldSearch => ({
    projectId: optionalString(search.projectId),
    itemId: optionalString(search.itemId),
    fileId: optionalString(search.fileId),
  }),
  beforeLoad: ({ search }) => {
    if (search.itemId) {
      throw redirect({
        to: '/dashboard/internal/boq',
        search,
        replace: true,
      })
    }
    throw redirect({
      to: '/dashboard/internal/shop-drawing',
      search: { projectId: search.projectId },
      replace: true,
    })
  },
})
