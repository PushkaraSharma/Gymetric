// Invoice number for a payment. Must match frontend/Gymetric/app/utils/receiptNo.ts, so the WhatsApp PDF and the
// app's share receipt show the same number for the same payment.
export const receiptNoFor = (paymentId: string) => `INV-${paymentId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
