import type { ProjectCustomerContact, ProjectRabUserRef } from '#/lib/project'

export type QuotationStatus = 'draft' | 'issued' | 'superseded' | 'won'
export type QuotationDiscountType = 'percent' | 'amount'

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: 'Draft',
  issued: 'Issued',
  superseded: 'Superseded',
  won: 'Won',
}

export type QuotationLine = {
  key: string
  kind: 'item' | 'labour'
  shopDrawingItemId: string | null
  shopDrawingFileId: string | null
  description: string
  qty: string
  uom: string
  costUnitPrice: string
  unitPrice: string
  priceOverridden: boolean
  /** False while no locked RAB costs this line: no cost, the price is typed. */
  costKnown: boolean
  lineTotal: string
  /** Issued: snapshot. Draft: the shop drawing item's current category. */
  category: string | null
  /** Shop drawing kode, keterangan lines and ukuran (same snapshot rule as category). */
  code: string
  descriptions: string[]
  dimension: string
}

/** Category group for printing; an empty list means the quotation is flat. */
export type QuotationSection = {
  title: string
  /** "I", "II", … for the SUB TOTAL row. */
  numeral: string
  /** Indexes into `lines`, in printed order. */
  lineIndexes: number[]
  subtotal: string
}

/** Lines in printed order, with section header / subtotal rows when grouped. */
export type QuotationPrintRow<L> =
  | { type: 'line'; no: number; line: L }
  | { type: 'section'; title: string }
  | { type: 'subtotal'; label: string; amount: string }

export function quotationPrintRows<L>(
  lines: L[],
  sections: QuotationSection[],
): QuotationPrintRow<L>[] {
  if (sections.length === 0) {
    return lines.map((line, i) => ({ type: 'line', no: i + 1, line }))
  }
  return sections.flatMap((s): QuotationPrintRow<L>[] => [
    { type: 'section', title: s.title },
    ...s.lineIndexes.map((idx, i): QuotationPrintRow<L> => ({
      type: 'line',
      no: i + 1,
      line: lines[idx]!,
    })),
    { type: 'subtotal', label: `SUB TOTAL ${s.numeral}`, amount: s.subtotal },
  ])
}

/** Extra charge after the discount (PPN is one): percent of the DPP, or fixed rupiah. */
export type QuotationCharge = {
  key: string
  label: string
  /** Added to or deducted from the total. */
  sign: 'add' | 'deduct'
  /** Printed reason next to the label ("" = none). */
  note: string
  kind: 'percent' | 'fixed'
  value: string
  /** Off = kept but not added or printed. */
  enabled: boolean
}

/** "PPN 11%" / "Ongkir", then the reason in brackets (as printed). */
export function chargeLabel(
  c: Pick<QuotationCharge, 'label' | 'kind' | 'value' | 'note'>,
): string {
  const base = c.kind === 'percent' ? `${c.label} ${c.value}%` : c.label
  const note = c.note.trim()
  return note ? `${base} (${note})` : base
}

/** Negative amounts as "−Rp 50.000" (deductions, discount). */
export function formatSignedRupiah(amount: string): string {
  const n = Number(amount)
  return n < 0 ? `−${formatRupiah(String(-n))}` : formatRupiah(amount)
}

export type QuotationTotals = {
  /** Σ known line costs. */
  costTotal: string
  /** Every line has a RAB cost; otherwise cost and margin are partial. */
  costComplete: boolean
  subtotal: string
  discountAmount: string
  taxBase: string
  charges: Array<QuotationCharge & { amount: string }>
  chargesTotal: string
  grandTotal: string
  margin: string
}

export type QuotationSummary = {
  id: string
  projectId: string
  revision: number
  quotationNumber: string
  status: QuotationStatus
  /** RAB revision the lines were costed from; null = priced by hand before the RAB was locked. */
  rabRevision: number | null
  grandTotal: string
  createdAt: string | null
  createdBy: ProjectRabUserRef | null
  issuedAt: string | null
  issuedBy: ProjectRabUserRef | null
  wonAt: string | null
  wonBy: ProjectRabUserRef | null
}

/** An issued / superseded / won quotation compared with today's RAB (excl. PPN). */
export type QuotationRabRisk = {
  /** Null while no RAB is locked. */
  currentRabRevision: number | null
  outdated: boolean
  costNow: string | null
  marginNow: string | null
  /** Why winning / re-issuing needs an explicit OK; empty when none. */
  reasons: string[]
}

export type Quotation = QuotationSummary & {
  /** Null for drafts. */
  rabRisk: QuotationRabRisk | null
  subject: string
  markupPercent: string
  discountType: QuotationDiscountType
  discountValue: string
  charges: QuotationCharge[]
  validUntil: string | null
  notes: string
  termOfPaymentId: string | null
  termOfPaymentText: string
  company: {
    name: string
    npwp: string
    address: string
    phone: string
    email: string
    website: string
    branchOfficeAddresses: string[]
    hasLogo: boolean
  }
  customer: { customerId: string; name: string; address: string; npwp: string }
  contact: ProjectCustomerContact
  lines: QuotationLine[]
  sections: QuotationSection[]
  /** Issuer full name printed under "Hormat kami" (issued only). */
  issuedByName: string | null
  totals: QuotationTotals
  rabOutdated: boolean
  /** Client link (also the QR on the PDF); null for drafts. */
  verifyUrl: string | null
  verifyState: QuotationVerifyState
}

export type QuotationVerifyState =
  'valid' | 'expired' | 'superseded' | 'unavailable'

/** What the client link returns; `quotation` only while `state` is valid. */
export type PublicQuotationLink = {
  state: QuotationVerifyState
  quotationNumber: string | null
  companyName: string | null
  validUntil: string | null
  quotation: PublicQuotation | null
}

export type PublicQuotation = {
  quotationNumber: string
  revision: number
  issuedAt: string | null
  validUntil: string | null
  subject: string
  company: {
    name: string
    npwp: string
    address: string
    phone: string
    email: string
    website: string
    branchOfficeAddresses: string[]
    hasLogo: boolean
  }
  customer: { name: string; address: string }
  attention: string
  lines: Array<{
    code: string
    description: string
    descriptions: string[]
    dimension: string
    qty: string
    uom: string
    unitPrice: string
    lineTotal: string
  }>
  sections: QuotationSection[]
  issuedByName: string | null
  discountType: QuotationDiscountType
  discountValue: string
  totals: {
    subtotal: string
    discountAmount: string
    taxBase: string
    /** Enabled charges only, in printed order; amount negative when deducted. */
    charges: Array<Pick<QuotationCharge, 'label' | 'note' | 'kind' | 'value'> & { amount: string }>
    grandTotal: string
  }
  termOfPaymentText: string
  notes: string
}

/** YYYY-MM-DD → "30 November 2026" (id-ID). */
export function formatYmdLong(ymd: string | null): string {
  if (!ymd) return '—'
  const d = new Date(`${ymd}T00:00:00+07:00`)
  if (Number.isNaN(d.getTime())) return ymd
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d)
}

export type QuotationOverview = {
  projectId: string
  rabStatus: 'none' | 'draft' | 'locked'
  rabChangeDraftOpen: boolean
  /** Null while no RAB is locked (quotations are priced by hand). */
  currentRabRevision: number | null
  createBlockedReason: string | null
  revisions: QuotationSummary[]
}

export type QuotationHeaderPatch = Partial<{
  subject: string
  markupPercent: string
  discountType: QuotationDiscountType
  discountValue: string
  charges: QuotationCharge[]
  validUntil: string | null
  notes: string
  termOfPaymentId: string | null
}>

export type QuotationLinePatch = Partial<{
  description: string
  uom: string
  unitPrice: string | null
}>

export function formatRupiah(amount: string | null | undefined): string {
  if (amount === null || amount === undefined || amount.trim() === '')
    return '—'
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n)}`
}
