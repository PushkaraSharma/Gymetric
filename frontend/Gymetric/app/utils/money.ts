// Indian-style rupee amounts: ₹1,25,000. Paise are kept only when present.
export const rupees = (value: number | string | null | undefined) =>
  `₹${(Number(value) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

// Short form for chart axes and tight tiles: ₹950, ₹12.5K, ₹3.4L, ₹1.2Cr.
export const rupeesShort = (value: number | string | null | undefined) => {
  const n = Number(value) || 0
  const abs = Math.abs(n)
  const short = (d: number, unit: string) => `${parseFloat((n / d).toFixed(1))}${unit}`
  if (abs >= 1e7) return `₹${short(1e7, 'Cr')}`
  if (abs >= 1e5) return `₹${short(1e5, 'L')}`
  if (abs >= 1e3) return `₹${short(1e3, 'K')}`
  return `₹${Math.round(n)}`
}
