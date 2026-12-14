export const WHATSAPP_TEMPLATE_LABELS: Record<string, string> = {
  onboarding: 'Welcome',
  renewal_complete: 'Renewal',
  expired: 'Expired',
  renewal: 'Reminder',
  payment_invoice: 'Invoice',
}

// Receipt variants of the same messages; labelled but not separate filter chips.
const TEMPLATE_ALIASES: Record<string, string> = {
  onboarding_with_receipt: 'Welcome + receipt',
  renewal_complete_with_receipt: 'Renewal + receipt',
}

export const WHATSAPP_STATUS_LABELS: Record<string, string> = {
  queued: 'Queued',
  sent: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
  failed: 'Failed',
  skipped: 'Skipped',
}

export const WHATSAPP_STATUS_CHIPS = [
  { id: 'all', label: 'All status' },
  ...Object.entries(WHATSAPP_STATUS_LABELS).map(([id, label]) => ({ id, label })),
]

export const WHATSAPP_TEMPLATE_CHIPS = [
  { id: 'all', label: 'All types' },
  ...Object.entries(WHATSAPP_TEMPLATE_LABELS).map(([id, label]) => ({ id, label })),
]

export const whatsappTemplateLabel = (template?: string) =>
  (template && (WHATSAPP_TEMPLATE_LABELS[template] ?? TEMPLATE_ALIASES[template])) || template || 'WhatsApp'

// "received" is only for client replies, so it has a label but no filter chip (the Report counts outbound only).
export const whatsappStatusLabel = (status?: string) =>
  (status === 'received' ? 'Received' : status && WHATSAPP_STATUS_LABELS[status]) || status || 'Unknown'
