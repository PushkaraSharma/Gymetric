type ReceiptData = {
  gym: { name: string; address?: string; phone?: string; gstin?: string; logo?: string };
  client: { name: string; phoneNumber: string };
  payment: { amount: number; method: string; date: string; remarks?: string };
  membership?: { planName: string; startDate?: string; endDate?: string };
  balance: number;
  receiptNo: string;
  receiptConfig?: { signature?: string; footerNote?: string; showGymAddress?: boolean };
  status: 'PAID' | 'PARTIAL';
}

// GymKarta Indigo + Slate palette (swapped in for Corewave's green)
const PRIMARY = '#4F46E5';
const INK = '#16191c';
const MUTED = '#5a616a';
const RULE = '#e4e7ea';
const BILLED_FILL = '#EEF2FF';
const BILLED_STROKE = '#C7D2FE';

const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const fmtRs = (n: number) => `Rs ${Math.round(n || 0).toLocaleString('en-IN')}`;

const methodLabel = (method: string) => {
  const m = (method || '').trim().toLowerCase();
  if (!m) return 'Paid';
  if (m === 'upi') return 'UPI';
  if (m === 'cash') return 'Cash';
  if (m === 'card') return 'Card';
  if (m === 'bank' || m === 'bank_transfer') return 'Bank Transfer';
  return m.charAt(0).toUpperCase() + m.slice(1);
};

export const generatePaymentReceiptHTML = (data: ReceiptData): string => {
  const { gym, client, payment, membership, balance, receiptNo, receiptConfig } = data;
  const showAddress = receiptConfig?.showGymAddress !== false && !!gym.address;
  const period = membership?.startDate
    ? `${membership.startDate} – ${membership.endDate || ''}`
    : '—';

  const summaryRows = [
    `<tr class="strong"><td class="sum" colspan="2">Total Amount Paid</td><td class="num">${esc(fmtRs(payment.amount))}</td></tr>`,
    `<tr><td class="sum" colspan="2">Settled By (${esc(methodLabel(payment.method))})</td><td class="num">${esc(fmtRs(payment.amount))}</td></tr>`,
    ...(balance > 0
      ? [`<tr class="strong"><td class="sum" colspan="2">Balance Due</td><td class="num">${esc(fmtRs(balance))}</td></tr>`]
      : []),
  ].join('');

  const note = receiptConfig?.footerNote
    ? `<p class="note">${esc(receiptConfig.footerNote)}</p>`
    : '';

  const signature = receiptConfig?.signature
    ? `<div class="sign"><img src="${esc(receiptConfig.signature)}" alt="" /><p>Authorised signatory</p></div>`
    : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=794, initial-scale=1"><title>${esc(receiptNo)}</title>
    <style>
      @page { margin: 0; }
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${INK}; margin: 16mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 13px; background: #ffffff; }
      header { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
      .brand { display: flex; gap: 12px; align-items: flex-start; }
      .brand img.logo { height: 44px; width: auto; max-width: 72px; object-fit: contain; }
      h1 { font-size: 24px; margin: 0; color: ${PRIMARY}; }
      .title { font-size: 26px; font-weight: 800; color: ${PRIMARY}; margin: 0; }
      .meta { color: ${MUTED}; font-size: 12px; margin: 2px 0; }
      .inv { font-size: 12px; margin: 3px 0; }
      .inv b { font-weight: 600; }
      .billed { margin-top: 20px; background: ${BILLED_FILL}; border: 1px solid ${BILLED_STROKE}; border-radius: 6px; padding: 12px 16px; }
      .billed .label { color: ${PRIMARY}; font-weight: 700; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; }
      .billed p { margin: 5px 0 0; font-size: 13px; }
      .billed b { font-weight: 600; }
      table.lines { width: 100%; border-collapse: collapse; margin-top: 22px; }
      table.lines thead th { background: ${PRIMARY}; color: #fff; text-align: left; font-size: 12px; font-weight: 600; padding: 9px 12px; }
      table.lines thead th.num { text-align: right; }
      table.lines td { padding: 10px 12px; border-top: 1px solid ${RULE}; vertical-align: top; }
      table.lines td.num { text-align: right; }
      table.lines td.sum { text-align: right; color: #3b4148; }
      table.lines tr.strong td { font-weight: 700; color: ${INK}; }
      .detail { display: block; color: ${MUTED}; font-size: 12px; font-weight: 400; margin-top: 2px; }
      .note { margin-top: 14px; font-size: 13px; color: ${MUTED}; }
      .sign { margin-top: 28px; text-align: right; }
      .sign img { height: 48px; width: 120px; object-fit: contain; }
      .sign p { color: ${MUTED}; font-size: 11px; margin: 4px 0 0; }
    </style></head><body>
    <header>
      <div class="brand">
        ${gym.logo ? `<img class="logo" src="${esc(gym.logo)}" alt="" />` : ''}
        <div>
          <h1>${esc(gym.name)}</h1>
          ${showAddress ? `<p class="meta">${esc(gym.address)}</p>` : ''}
          ${gym.phone ? `<p class="meta">Phone: ${esc(gym.phone)}</p>` : ''}
          ${gym.gstin ? `<p class="meta">GSTIN ${esc(gym.gstin)}</p>` : ''}
        </div>
      </div>
      <div style="text-align:right">
        <p class="title">INVOICE</p>
        <p class="inv"><b>Invoice No:</b> ${esc(receiptNo)}</p>
        <p class="inv"><b>Date:</b> ${esc(payment.date)}</p>
      </div>
    </header>
    <div class="billed">
      <div class="label">Billed to</div>
      <p><b>Name:</b> ${esc(client.name)}</p>
      ${client.phoneNumber ? `<p><b>Phone:</b> ${esc(client.phoneNumber)}</p>` : ''}
    </div>
    <table class="lines">
      <thead><tr><th>Description</th><th>Billing Period</th><th class="num">Amount</th></tr></thead>
      <tbody>
        <tr>
          <td>${esc(membership?.planName || 'Payment')}${payment.remarks ? `<span class="detail">${esc(payment.remarks)}</span>` : ''}</td>
          <td>${esc(period)}</td>
          <td class="num">${esc(fmtRs(payment.amount))}</td>
        </tr>
        ${summaryRows}
      </tbody>
    </table>
    ${note}
    ${signature}
    </body></html>`;
};
