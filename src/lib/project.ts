import type { RealizationCharge } from '#/lib/purchasing'

export const PROJECT_GENDERS = ['male', 'female'] as const
export type ProjectGender = (typeof PROJECT_GENDERS)[number]

export const PROJECT_STATUSES = [
  'open',
  'win',
  'lose',
  'close',
  'completed',
] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  open: 'Open',
  win: 'Win',
  lose: 'Lose',
  close: 'Close',
  completed: 'Completed',
}

/** Lifecycle phases shown on the project dashboard. */
export const PROJECT_PHASES = [
  'tender',
  'internal',
  'production',
  'aftersales',
] as const
export type ProjectPhase = (typeof PROJECT_PHASES)[number]

export const PROJECT_PHASE_LABELS: Record<ProjectPhase, string> = {
  tender: 'Tender',
  internal: 'Internal',
  production: 'Production',
  aftersales: 'Aftersales',
}

export function phaseForStatus(
  status: ProjectStatus,
  productionReleasedAt?: string | null,
): ProjectPhase {
  if (status === 'completed') return 'aftersales'
  if (productionReleasedAt) return 'production'
  if (status === 'win') return 'internal'
  return 'tender'
}

export function phaseIndex(phase: ProjectPhase): number {
  return PROJECT_PHASES.indexOf(phase)
}

export const PROJECT_LOSE_REASONS = [
  'price',
  'competitor',
  'timing',
  'budget',
  'other',
] as const
export type ProjectLoseReason = (typeof PROJECT_LOSE_REASONS)[number]

export const PROJECT_LOSE_REASON_LABELS: Record<ProjectLoseReason, string> = {
  price: 'Price',
  competitor: 'Competitor',
  timing: 'Timing',
  budget: 'Budget',
  other: 'Other',
}

export const PROJECT_CLOSE_REASONS = [
  'completed',
  'cancelled_customer',
  'cancelled_internal',
  'superseded',
  'other',
] as const
export type ProjectCloseReason = (typeof PROJECT_CLOSE_REASONS)[number]

export const PROJECT_CLOSE_REASON_LABELS: Record<ProjectCloseReason, string> = {
  completed: 'Completed',
  cancelled_customer: 'Cancelled by customer',
  cancelled_internal: 'Cancelled internally',
  superseded: 'Superseded',
  other: 'Other',
}

export const PROJECT_DOCUMENT_KINDS = [
  'sph',
  'content',
  'bboq',
  'siteSurvey',
  'meetingMinutes',
  'kopShopDrawing',
] as const
export type ProjectDocumentKind = (typeof PROJECT_DOCUMENT_KINDS)[number]

export const PROJECT_DOCUMENT_KIND_LABELS: Record<ProjectDocumentKind, string> =
  {
    sph: 'SPH',
    content: 'Content',
    bboq: 'BOQ Excel',
    siteSurvey: 'Site Survey',
    meetingMinutes: 'Minutes of Meeting',
    kopShopDrawing: 'Kop Shop Drawing',
  }

/** Document cards on the Tender page (everything but Content). */
export const TENDER_DOCUMENT_KINDS: readonly ProjectDocumentKind[] =
  PROJECT_DOCUMENT_KINDS.filter((k) => k !== 'content')

/** Document cards on the Internal (shop drawing) page. */
export const INTERNAL_DOCUMENT_KINDS: readonly ProjectDocumentKind[] = [
  'content',
]

/** Non-versioned project file repos (any type, soft-delete + audit). */
export const PROJECT_LOOSE_FILE_KINDS = ['shopDrawingMap'] as const
export type ProjectLooseFileKind = (typeof PROJECT_LOOSE_FILE_KINDS)[number]

export const PROJECT_LOOSE_FILE_KIND_LABELS: Record<
  ProjectLooseFileKind,
  string
> = {
  shopDrawingMap: 'Forcon / Map',
}

export type ProjectLooseFile = {
  id: string
  kind: ProjectLooseFileKind
  originalFilename: string
  contentType: string
  sizeBytes: number
  contentHash?: string | null
  isDeleted: boolean
  uploadedAt: string | null
  uploadedByName: string | null
  deletedAt: string | null
  deletedByName: string | null
  linked?: boolean
}

export type ProjectLooseFilesByKind = {
  kind: ProjectLooseFileKind
  files: ProjectLooseFile[]
}

export const PROJECT_FILE_MAX_BYTES = 20 * 1024 * 1024
export const PROJECT_LOOSE_FILE_MAX_BYTES = PROJECT_FILE_MAX_BYTES
export const PROJECT_DOCUMENT_MAX_BYTES = PROJECT_FILE_MAX_BYTES

export type ProjectCustomerContact = {
  name: string
  gender: ProjectGender
  contact: Record<string, string>
}

export type ProjectListItem = {
  id: string
  name: string
  description: string
  customerId: string
  customerName: string | null
  projectNumber: string
  status: ProjectStatus
  loseReason: ProjectLoseReason | null
  closeReason: ProjectCloseReason | null
  isActive: boolean
  /** Set once the project is released to production. */
  productionReleasedAt: string | null
  /** Planned project dates (YYYY-MM-DD); the S-curve runs from start to finish. */
  plannedStartDate: string | null
  plannedFinishDate: string | null
}

/** List roll-up from `GET /project`. Money is IDR digits. */
export type ProjectSummary = {
  /** Won quotation grand total, else latest issued one. */
  contractValue: string | null
  contractStatus: 'won' | 'issued' | null
  /** Contract before tax minus RAB total. */
  plannedMargin: string | null
  rabTotal: string | null
  rabStatus: 'draft' | 'locked' | null
  /** Posted purchase realizations. */
  actualCost: string
  shopDrawingCount: number
  productionOrderedQty: string
  productionDoneQty: string
  productionPercent: number
  /** Tender: calendar deadlines. Won: planned finish, else latest SPK planned finish. */
  deadline: string | null
  deadlineTitle: string | null
  /** Next upcoming calendar deadline. */
  nextMilestone: string | null
  nextMilestoneTitle: string | null
  /** Today's S-curve reading; null without a schedule. */
  schedule: {
    plannedPct: number
    actualPct: number
    deviationPct: number
  } | null
}

export type ProjectListRow = ProjectListItem & {
  createdAt: string | null
  summary: ProjectSummary
}

/** Still being worked on: not lost, closed or finished. */
export function isProjectActive(status: ProjectStatus): boolean {
  return status === 'open' || status === 'win'
}

export function isProjectOverdue(
  row: Pick<ProjectListRow, 'status' | 'summary'>,
  now: Date = new Date(),
): boolean {
  if (!isProjectActive(row.status) || !row.summary.deadline) return false
  return new Date(row.summary.deadline).getTime() < now.getTime()
}

/** Actual spend above the RAB budget. */
export function isProjectOverBudget(
  row: Pick<ProjectListRow, 'summary'>,
): boolean {
  const rab = Number(row.summary.rabTotal ?? '')
  const actual = Number(row.summary.actualCost)
  return Number.isFinite(rab) && rab > 0 && actual > rab
}

/** Short rupiah for tiles and chart labels: Rp 1,2 M / Rp 482 jt. */
export function formatRupiahCompact(amount: string | number | null): string {
  if (amount === null || amount === '') return '—'
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  const fmt = (v: number) =>
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(v)
  if (abs >= 1e12) return `Rp ${fmt(n / 1e12)} T`
  if (abs >= 1e9) return `Rp ${fmt(n / 1e9)} M`
  if (abs >= 1e6) return `Rp ${fmt(n / 1e6)} jt`
  return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n)}`
}

export type ProjectDetail = ProjectListItem & {
  customerContact: ProjectCustomerContact
}

export type ProjectDocument = {
  id: string
  kind: ProjectDocumentKind
  version: number
  isCurrent: boolean
  isDeleted: boolean
  contentHash?: string | null
  sameAsVersion?: number | null
  originalFilename: string
  contentType: string
  sizeBytes: number
  uploadedAt: string | null
  uploadedByName: string | null
  deletedAt: string | null
  deletedByName: string | null
  linked?: boolean
}

/** Optional plan for one document kind; every field may be empty. */
export type ProjectDocumentPlan = {
  picUserId: string | null
  picName: string | null
  /** YYYY-MM-DD or null. */
  plannedStart: string | null
  plannedFinish: string | null
}

export type ProjectDocumentsByKind = {
  kind: ProjectDocumentKind
  current: ProjectDocument | null
  versions: ProjectDocument[]
  plan: ProjectDocumentPlan
  /** First upload still on file (ISO): the realization. */
  realizedAt: string | null
}

export type ProjectShopDrawingFile = {
  id: string
  itemId: string
  version: number
  isCurrent: boolean
  isDeleted: boolean
  contentHash?: string | null
  sameAsVersion?: number | null
  hasBoq: boolean
  originalFilename: string
  contentType: string
  sizeBytes: number
  uploadedAt: string | null
  uploadedByName: string | null
  deletedAt: string | null
  deletedByName: string | null
  linked?: boolean
}

/** BOQ Excel row vs live Shop Drawing items, matched by kode. */
export type BoqExcelRow = {
  row: number
  code: string
  name: string
  dimension: string
  /** Qty from the sheet; null when the cell is empty (the item keeps its qty). */
  qty: string | null
  status: 'new' | 'changed' | 'same'
  itemId: string | null
  currentName: string | null
  currentDimension: string | null
  currentQty: string | null
  /** Why this row's qty cannot be imported now (RAB locked); null when it can. */
  qtyBlocked: string | null
}

export type BoqExcelPreview = {
  document: { id: string; version: number; originalFilename: string } | null
  /** False when the file has no Kode + Nama header row. */
  recognized: boolean
  rows: BoqExcelRow[]
  errors: { row: number; message: string }[]
}

export type ProjectShopDrawingItem = {
  id: string
  /** Kode, e.g. "SA1". */
  code: string
  name: string
  /** `{code}-{name}`. */
  label: string
  /** Keterangan, built from the current BOQ's materials (read-only). */
  descriptions: string[]
  /** Ukuran, free text (p x tebal x t mm). */
  dimension: string
  /** Free-text group; the project's category list is derived from its items. */
  category: string | null
  /** YYYY-MM-DD when mockup was approved; null if not needed / not yet. */
  mockupApproveDate: string | null
  /** Who makes it (a tag); outsource needs no BOQ and File Produksi is optional. */
  makeType: 'inhouse' | 'subcon' | 'outsource'
  /** Pcs to make; quoted on the quotation and multiplied by the BOQ. Null = not set. */
  makeQty: string | null
  current: ProjectShopDrawingFile | null
  versions: ProjectShopDrawingFile[]
  /** File Produksi (CNC / cutting files), versioned like the drawing. */
  productionCurrent: ProjectShopDrawingFile | null
  productionVersions: ProjectShopDrawingFile[]
  /** PIC + plan of the drawing; done at its first upload. */
  drawingPlan: ShopDrawingFilePlan
  /** PIC + plan of File Produksi; done at its first upload. */
  productionPlan: ShopDrawingFilePlan
  /** Removed in the open RAB change; deleted when the change is committed. */
  removedInChange: boolean
}

/** The item files that can get a PIC. */
export type ShopDrawingFileKind = 'drawing' | 'production'

export type ShopDrawingFilePlan = ProjectDocumentPlan & {
  /** First upload of this file on the item (ISO), or null. */
  realizedAt: string | null
}

export type ProjectShopDrawingBoqLineInputs = {
  v1: string
  v2?: string
  v3?: string
}

export type ProjectShopDrawingBoqFinishPlacement = 'top' | 'bottom'

export type ProjectShopDrawingBoqMountingType =
  'mounted' | 'hanging' | 'pylon' | 'blade' | 'freestanding' | 'other'

export type ProjectShopDrawingBoqLine = {
  materialItemId: string
  materialCode: string
  materialName: string
  itemUomId: string
  uomSymbol: string
  uomName: string
  formula: string
  inputs: ProjectShopDrawingBoqLineInputs
  /** SD units one formula qty makes; "1" = plain per-unit qty. */
  yieldQty: string
  qtyPerUnit: string
  totalQty: string
  addedAt: string | null
  addedBy: string | null
  addReason: string | null
}

export type ProjectShopDrawingBoqFinishing = {
  finishingOrder: number
  placement: ProjectShopDrawingBoqFinishPlacement
  lines: ProjectShopDrawingBoqLine[]
}

export type ProjectShopDrawingBoqBase = ProjectShopDrawingBoqLine & {
  key: string
  spec?: string
  finishings: ProjectShopDrawingBoqFinishing[]
}

export type ProjectShopDrawingBoqPart = {
  key: string
  label?: string
  bases: ProjectShopDrawingBoqBase[]
}

export type ProjectShopDrawingBoqAssembly = {
  lines: ProjectShopDrawingBoqLine[]
}

export type ProjectShopDrawingBoqMain = {
  parts: ProjectShopDrawingBoqPart[]
  assembly: ProjectShopDrawingBoqAssembly
}

export type ProjectShopDrawingBoqLighting = {
  lines: ProjectShopDrawingBoqLine[]
}

export type ProjectShopDrawingBoqMounting = {
  type: ProjectShopDrawingBoqMountingType
  lines: ProjectShopDrawingBoqLine[]
}

export type ProjectShopDrawingBoqOther = {
  lines: ProjectShopDrawingBoqLine[]
}

export type ProjectShopDrawingBoq = {
  id: string
  projectId: string
  shopDrawingItemId: string
  shopDrawingItemName: string
  shopDrawingFileId: string
  fileVersion: number
  originalFilename: string
  makeQty: string
  /** YYYY-MM-DD when mockup was approved; null if not needed / not yet. */
  mockupApproveDate: string | null
  main: ProjectShopDrawingBoqMain
  lighting: ProjectShopDrawingBoqLighting
  mounting: ProjectShopDrawingBoqMounting
  other: ProjectShopDrawingBoqOther
  contentFrozen: boolean
  contentFrozenAt: string | null
  rabLocked: boolean
  changeDraftOpen: boolean
  warnings: string[]
}

export type ProjectShopDrawingBoqMaterialUom = {
  id: string
  itemId: string
  uomId: string
  isBase: boolean
  conversionFactor: string | null
  decimals: number | null
  rounding: 'up' | 'nearest' | 'down'
  sortOrder: number
  symbol: string
  name: string
  formulas: string[]
  /** The UOM's own decimals: the RAB fallback when `decimals` is null. */
  uomDecimals: number
}

export type ProjectShopDrawingBoqMaterial = {
  id: string
  itemId: string
  name: string
  description: string
  categoryIds: string[]
  baseUomId: string | null
  uoms: ProjectShopDrawingBoqMaterialUom[]
}

export type ProjectShopDrawingBoqVersionSummary = {
  fileId: string
  version: number
  originalFilename: string
  isCurrent: boolean
  hasBoq: boolean
}

export type ProjectShopDrawingBoqItemSummary = {
  itemId: string
  name: string
  /** The item's qty (set on the shop drawing list); the BOQ multiplies by it. */
  makeQty: string | null
  versions: ProjectShopDrawingBoqVersionSummary[]
}

export type ProjectRabUserRef = {
  id: string
  name: string
  /** Absolute or `/media/<id>` path when known. */
  profilePicture?: string | null
}

export type ProjectRabLine = {
  key: string
  materialItemId: string
  materialCode: string
  materialName: string
  itemUomId: string
  uomSymbol: string
  uomName: string
  /** Purchase qty after UOM rounding (priced). */
  totalQty: string
  /** BOQ need before rounding; null for labour / legacy. */
  exactQty: string | null
  /** totalQty − exactQty; negative when rounded down below need. */
  wasteQty: string | null
  /** Purchase qty is rounded by `mode` to a multiple of `step` (line UOM). */
  rounding: {
    step: string
    source: 'item' | 'unit'
    mode: 'up' | 'nearest' | 'down'
  } | null
  unitPrice: string | null
  tarifId: string | null
  lineTotal: string | null
  /** Price was typed as the line total; reopen the row in total mode. */
  priceByTotal: boolean
  hasTarif: boolean
  origin: 'lock' | 'append' | 'labour' | null
  addedAt: string | null
  addedBy: ProjectRabUserRef | null
  addReason: string | null
  priceEditable: boolean
  /** Labour: shop drawing item it is costed to (null = project-wide). */
  shopDrawingItemId: string | null
  shopDrawingItemName: string | null
  /** Labour: making stage or install (null on material lines). */
  role: ProjectRabLabourRole | null
  /** Labour: inhouse crew or vendor (null on material lines). */
  executor: ProjectRabLabourExecutor | null
  /** Making labour: stage order within the drawing (null if unset). */
  sequence: number | null
  /** Making labour: stage weight percent (null if unset). */
  weightPercent: number | null
}

export type ProjectRabLabourRole = 'making' | 'install'
export type ProjectRabLabourExecutor = 'inhouse' | 'vendor'

/** One labour line's setup as saved by PUT /rab/labour-process. */
export type ProjectRabLabourProcessRow = {
  key: string
  role: ProjectRabLabourRole
  executor: ProjectRabLabourExecutor
  sequence: number | null
  weightPercent: number | null
}

export type ProjectRabLabourItem = {
  id: string
  itemId: string
  name: string
  description: string
  baseUomId: string | null
  uoms: ProjectShopDrawingBoqMaterialUom[]
}

export type AddProjectRabLabourLine = {
  itemId: string
  itemUomId: string
  totalQty: string
  unitPrice?: string | null
}

export type ProjectRabItemGroup = {
  materialItemId: string
  materialCode: string
  materialName: string
  hasTarif: boolean
  lines: ProjectRabLine[]
}

export type ProjectRabChangeDraftRef = {
  id: string
  reason: string
  openedAt: string
  openedBy: ProjectRabUserRef
}

export type ProjectRabChangeSummary = {
  id: string
  projectId: string
  reason: string
  status: 'draft' | 'committed' | 'discarded'
  /** "production": saved from the Production process editor, committed at once. */
  source: 'manual' | 'production'
  openedAt: string
  openedBy: ProjectRabUserRef
  committedAt: string | null
  committedBy: ProjectRabUserRef | null
  /** Present when status is committed. */
  revision: number | null
}

export type ProjectRabLineChangeKind = 'added' | 'removed' | 'changed'

export type ProjectRabChangeLineDiff = {
  key: string
  kind: ProjectRabLineChangeKind
  materialName: string | null
  oldTotalQty: string | null
  newTotalQty: string | null
  oldUnitPrice: string | null
  newUnitPrice: string | null
  /** Labour process fields that changed. */
  processChanges?: ProjectRabLineProcessChange[]
}

export type ProjectRabLineProcessChange = {
  field: 'role' | 'executor' | 'sequence' | 'weightPercent'
  from: string | null
  to: string | null
}

export type ProjectRabChangeBoqDiff = {
  shopDrawingItemId: string
  shopDrawingFileId: string
  shopDrawingItemName: string
  fileVersion: number | null
  kind: 'added' | 'removed'
}

/** An item whose counted (current) file version was switched. */
export type ProjectRabChangeVersionDiff = {
  shopDrawingItemId: string
  shopDrawingItemName: string
  fromFileId: string | null
  fromVersion: number | null
  toFileId: string | null
  toVersion: number | null
}

export type ProjectRabChangeBoqMaterialDiff = {
  shopDrawingFileId: string
  shopDrawingItemId: string
  /** `{kode}-{name}` of the shop drawing item. */
  shopDrawingItemName: string
  fileVersion: number | null
  key: string
  kind: ProjectRabLineChangeKind
  materialCode: string | null
  materialName: string | null
  uomSymbol: string | null
  oldTotalQty: string | null
  newTotalQty: string | null
}

/** One RAB change and the materials it added to / changed in / removed from shop drawings. */
export type ProjectRabMaterialChangeGroup = {
  changeId: string
  status: 'draft' | 'committed'
  revision: number | null
  reason: string
  /** committedAt, or openedAt for the open draft. */
  at: string
  by: ProjectRabUserRef | null
  materials: ProjectRabChangeBoqMaterialDiff[]
}

export type ProjectRabChangeDiff = {
  lineDiff: ProjectRabChangeLineDiff[]
  boqDiff: ProjectRabChangeBoqDiff[]
  versionDiff: ProjectRabChangeVersionDiff[]
  boqMaterialDiff: ProjectRabChangeBoqMaterialDiff[]
}

export type ProjectRabChangeDetail = ProjectRabChangeSummary & {
  lineDiff: Array<
    ProjectRabChangeLineDiff & {
      materialItemId: string | null
      materialCode: string | null
      uomSymbol: string | null
    }
  >
  boqDiff: ProjectRabChangeBoqDiff[]
  versionDiff: ProjectRabChangeVersionDiff[]
  boqMaterialDiff: ProjectRabChangeBoqMaterialDiff[]
  baselineGrandTotal: string | null
  grandTotal: string | null
  lines: ProjectRabLine[]
}

/** First lock of the RAB: who locked it and lines present then. */
export type ProjectRabLockOrigin = {
  lockedAt: string
  lockedBy: ProjectRabUserRef
  grandTotal: string | null
  lines: Array<
    ProjectRabChangeLineDiff & {
      materialItemId: string | null
      materialCode: string | null
      uomSymbol: string | null
    }
  >
}

export type ProjectRab = {
  id: string
  projectId: string
  status: 'draft' | 'locked'
  lockedAt: string | null
  lockedBy: ProjectRabUserRef | null
  changeDraft: ProjectRabChangeDraftRef | null
  baselineGrandTotal: string | null
  changeDiff: ProjectRabChangeDiff | null
  /** Locked RAB: shop drawing material changes per change, newest first. */
  materialChanges: ProjectRabMaterialChangeGroup[]
  groups: ProjectRabItemGroup[]
  /** Σ priced line totals; null while no line is priced. */
  subtotal: string | null
  /** Extra costs on the whole RAB; percent rows priced on `subtotal`. */
  charges: RealizationCharge[]
  chargesTotal: string
  /** subtotal + chargesTotal. */
  grandTotal: string | null
  /** Σ tax charges (PPN): in the grand total, not in the cost. */
  taxTotal: string
  /** Project cost: grandTotal − taxTotal (the dashboard budget). */
  cost: string | null
  /** Latest committed change revision; 0 if locked with no commits. */
  currentRevision: number
}

export type ProjectRabElaborationLine = {
  materialItemId: string
  itemUomId: string
  materialName: string
  materialCode: string
  uomSymbol: string
  qtyPerUnit: string
  makeQty: string
  totalQty: string
}

export type ProjectRabElaborationBlock = {
  title: string
  lines: ProjectRabElaborationLine[]
}

export type ProjectRabElaborationDoc = {
  shopDrawingItemId: string
  shopDrawingFileId: string
  shopDrawingItemName: string
  fileVersion: number
  originalFilename: string
  makeQty: string
  blocks: ProjectRabElaborationBlock[]
}

export type ProjectRabElaboration = {
  documents: ProjectRabElaborationDoc[]
}
