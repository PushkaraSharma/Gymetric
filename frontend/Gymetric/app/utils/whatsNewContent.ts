import { OTA_VERSION } from './Constants'

export interface WhatsNewHighlight {
  title: string
  description: string
}

export interface WhatsNewEntry {
  version: number
  title: string
  highlights: WhatsNewHighlight[]
}

export const WHATS_NEW_CONTENT: WhatsNewEntry[] = [
  {
    version: OTA_VERSION,
    title: "What's New",
    highlights: [
      {
        title: 'New Pro & Max Plans',
        description: 'Choose the plan that fits your gym, unlocking WhatsApp, staff roles, and more.',
      },
      {
        title: 'WhatsApp Chat & Invoices',
        description: 'Chat with members in-app, send payment invoices on WhatsApp, and resend failed messages in one tap.',
      },
      {
        title: 'Staff Management & Roles',
        description: 'Add staff accounts and control what each role can view, collect, or edit.',
      },
      {
        title: 'Split Payments',
        description: 'Record a payment across multiple methods (like Cash + UPI), reflected on receipts and in Revenue.',
      },
      {
        title: 'Cleaner Revenue Breakdown',
        description: 'Improved charts and per-method progress bars at a glance.',
      },
      {
        title: 'Faster & Smoother',
        description: 'Quicker client list, instant photo camera, and UI polish across the app.',
      },
    ],
  },
]

export const getWhatsNewForVersion = (version: number) =>
  WHATS_NEW_CONTENT.find((entry) => entry.version === version)

export const CURRENT_WHATS_NEW = getWhatsNewForVersion(OTA_VERSION)
