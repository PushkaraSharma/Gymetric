import PDFDocument from 'pdfkit';

export interface ReceiptPdfData {
    invoiceNo?: string | null;
    gymName: string;
    gymAddress?: string | null;
    gymPhone?: string | null;
    gymGstin?: string | null;
    showGymAddress?: boolean;
    logoUrl?: string | null;
    signatureUrl?: string | null;
    footerNote?: string | null;
    memberName: string;
    memberPhone?: string | null;
    planName: string;
    startDate: string;
    endDate: string;
    amountPaid: number;
    totalAmount?: number;
    discount?: number;
    balanceDue?: number;
    paymentMethod?: string | null;
    /** Set when the amount was shared across methods; one "Settled By" line per method. */
    splits?: { method: string; amount: number }[];
    paidAt?: Date;
    receiptType: 'Onboarding' | 'Renewal' | 'Membership' | 'Payment';
}

// GymKarta Indigo + Slate palette (mirrors frontend/Gymetric/app/theme/colors.ts)
const PRIMARY = '#4F46E5';       // indigo600
const INK = '#0F172A';           // slate900
const MUTED = '#64748B';         // slate500
const RULE = '#E2E8F0';          // slate200
const BILLED_FILL = '#EEF2FF';   // indigo50
const BILLED_STROKE = '#C7D2FE'; // indigo200

const imageCache = new Map<string, Buffer>();

async function fetchImageBytes(url: string | null | undefined): Promise<Buffer | null> {
    if (!url) return null;
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('data:image/')) {
        const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=\s]+)$/.exec(trimmed);
        if (!match) return null;
        return Buffer.from(match[2].replace(/\s/g, ''), 'base64');
    }
    const cached = imageCache.get(trimmed);
    if (cached) return cached;
    try {
        const res = await fetch(trimmed, { signal: AbortSignal.timeout(5_000) });
        if (!res.ok) return null;
        const bytes = Buffer.from(await res.arrayBuffer());
        if (bytes.length === 0) return null;
        if (imageCache.size >= 50) imageCache.clear();
        imageCache.set(trimmed, bytes);
        return bytes;
    } catch {
        return null;
    }
}

const rupees = (amount: number) => `Rs ${Math.round(amount).toLocaleString('en-IN')}`;

const formatDate = (d: Date) =>
    d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
    });

const formatMethod = (method?: string | null) => {
    if (!method) return 'Paid';
    const m = method.trim().toLowerCase();
    if (m === 'upi') return 'UPI';
    if (m === 'cash') return 'Cash';
    if (m === 'card') return 'Card';
    if (m === 'bank' || m === 'bank_transfer' || m === 'transfer') return 'Bank Transfer';
    return method.charAt(0).toUpperCase() + method.slice(1);
};

export async function generateReceiptPdf(data: ReceiptPdfData): Promise<Buffer> {
    const [logo, signature] = await Promise.all([
        fetchImageBytes(data.logoUrl),
        fetchImageBytes(data.signatureUrl),
    ]);

    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A4', margin: 45 });
        const chunks: Buffer[] = [];
        doc.on('data', (c: Buffer) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const left = doc.page.margins.left;
        const width = doc.page.width - left - doc.page.margins.right;

        drawHeader(doc, data, logo, left, width);
        drawBilledTo(doc, data, left, width);
        drawMembershipTable(doc, data, left, width);
        drawSignature(doc, signature, left, width);
        drawFooter(doc, data, left, width);

        doc.end();
    });
}

function drawHeader(
    doc: PDFKit.PDFDocument,
    data: ReceiptPdfData,
    logo: Buffer | null,
    left: number,
    width: number,
) {
    const top = doc.page.margins.top;
    const metaWidth = 190;
    const logoSize = 44;
    let hasLogo = false;

    if (logo) {
        try {
            doc.image(logo, left, top, { fit: [logoSize, logoSize] });
            hasLogo = true;
        } catch {
            hasLogo = false;
        }
    }

    const textLeft = hasLogo ? left + logoSize + 12 : left;
    const textWidth = Math.max(width - (textLeft - left) - metaWidth - 12, 140);

    doc.font('Helvetica-Bold').fontSize(18).fillColor(PRIMARY).text(data.gymName, textLeft, top, { width: textWidth });
    let y = doc.y + 3;

    doc.font('Helvetica').fontSize(9).fillColor(MUTED);
    const infoLines = [
        data.showGymAddress !== false ? data.gymAddress : null,
        data.gymPhone ? `Phone: ${data.gymPhone}` : null,
        data.gymGstin ? `GSTIN ${data.gymGstin}` : null,
    ];
    for (const line of infoLines) {
        if (!line) continue;
        doc.text(line, textLeft, y, { width: textWidth });
        y = doc.y + 1;
    }

    const leftBottom = Math.max(y, hasLogo ? top + logoSize : y);

    let metaY = top;
    doc.font('Helvetica-Bold').fontSize(20).fillColor(PRIMARY).text('INVOICE', left + width - metaWidth, metaY, {
        width: metaWidth,
        align: 'right',
    });
    metaY = doc.y + 6;
    if (data.invoiceNo) {
        metaY = metaLine(doc, 'Invoice No:', data.invoiceNo, left + width - metaWidth, metaY, metaWidth);
    }
    metaY = metaLine(doc, 'Date:', formatDate(data.paidAt ?? new Date()), left + width - metaWidth, metaY, metaWidth);
    metaY = metaLine(doc, 'Type:', data.receiptType, left + width - metaWidth, metaY, metaWidth);

    doc.x = left;
    doc.y = Math.max(leftBottom, metaY) + 18;
}

function metaLine(doc: PDFKit.PDFDocument, label: string, value: string, x: number, y: number, width: number) {
    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK);
    const labelWidth = doc.widthOfString(`${label} `);
    doc.font('Helvetica').fontSize(10);
    const valueWidth = doc.widthOfString(value);
    const start = x + width - labelWidth - valueWidth;
    doc.font('Helvetica-Bold').text(label, start, y, { lineBreak: false });
    doc.font('Helvetica').text(` ${value}`, start + labelWidth, y, { lineBreak: false });
    return y + 14;
}

function drawBilledTo(doc: PDFKit.PDFDocument, data: ReceiptPdfData, left: number, width: number) {
    const rows = [`Name: ${data.memberName}`];
    if (data.memberPhone) rows.push(`Phone: ${data.memberPhone}`);

    const pad = 12;
    const top = doc.y;
    const height = 22 + rows.length * 16 + pad;

    doc.roundedRect(left, top, width, height, 4).fillAndStroke(BILLED_FILL, BILLED_STROKE);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(PRIMARY).text('BILLED TO', left + pad, top + 10, {
        width: width - pad * 2,
    });

    let y = top + 26;
    for (const row of rows) {
        const split = row.indexOf(': ');
        const label = row.slice(0, split + 1);
        const value = row.slice(split + 1);
        doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(label, left + pad, y, { lineBreak: false });
        const labelWidth = doc.widthOfString(label);
        doc.font('Helvetica').text(value, left + pad + labelWidth, y, { lineBreak: false });
        y += 16;
    }

    doc.x = left;
    doc.y = top + height + 18;
}

function drawMembershipTable(doc: PDFKit.PDFDocument, data: ReceiptPdfData, left: number, width: number) {
    const amountWidth = 110;
    const periodWidth = 155;
    const descriptionWidth = width - amountWidth - periodWidth;
    const columns = [
        { label: 'Description', width: descriptionWidth, align: 'left' as const },
        { label: 'Billing Period', width: periodWidth, align: 'left' as const },
        { label: 'Amount', width: amountWidth, align: 'right' as const },
    ];

    // Table header bar
    let y = doc.y;
    const headerHeight = 24;
    doc.save();
    doc.rect(left, y, width, headerHeight).fill(PRIMARY);
    doc.restore();

    let x = left;
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#FFFFFF');
    for (const col of columns) {
        doc.text(col.label, x + (col.align === 'right' ? 0 : 8), y + 7, {
            width: col.width - 8,
            align: col.align,
            lineBreak: false,
        });
        x += col.width;
    }
    y += headerHeight;

    // Membership row
    const lineAmount = data.totalAmount && data.totalAmount > 0 ? data.totalAmount : data.amountPaid;
    const title = data.planName || 'Membership';
    doc.font('Helvetica-Bold').fontSize(11);
    const titleHeight = doc.heightOfString(title, { width: descriptionWidth - 16 });
    const rowHeight = Math.max(titleHeight, 14) + 16;

    ruleRow(doc, left, y, width);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(title, left + 8, y + 8, { width: descriptionWidth - 16 });
    doc.font('Helvetica').fontSize(11).fillColor(INK).text(`${data.startDate} – ${data.endDate}`, left + descriptionWidth + 8, y + 8, {
        width: periodWidth - 16,
    });
    doc.text(rupees(lineAmount), left + width - amountWidth, y + 8, {
        width: amountWidth - 8,
        align: 'right',
    });
    y += rowHeight;

    // Summary rows
    const summary: { label: string; value: string; strong?: boolean }[] = [];
    if (data.discount && data.discount > 0) {
        summary.push({ label: 'Discount', value: `- ${rupees(data.discount)}` });
    }
    if (data.amountPaid > 0) {
        summary.push({ label: 'Total Amount Paid', value: rupees(data.amountPaid), strong: true });
        if (data.splits && data.splits.length > 1) {
            for (const s of data.splits) summary.push({ label: `Settled By (${formatMethod(s.method)})`, value: rupees(s.amount) });
        } else {
            summary.push({ label: `Settled By (${formatMethod(data.paymentMethod)})`, value: rupees(data.amountPaid) });
        }
    }
    if (data.balanceDue && data.balanceDue > 0) {
        summary.push({ label: 'Balance Due', value: rupees(data.balanceDue), strong: true });
    }

    for (const row of summary) {
        ruleRow(doc, left, y, width);
        doc.font(row.strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(11).fillColor(row.strong ? INK : MUTED);
        doc.text(row.label, left, y + 6, { width: width - amountWidth - 8, align: 'right' });
        doc.fillColor(INK).text(row.value, left + width - amountWidth, y + 6, { width: amountWidth - 8, align: 'right' });
        y += 24;
    }

    ruleRow(doc, left, y, width);
    doc.x = left;
    doc.y = y + 8;
}

function drawSignature(doc: PDFKit.PDFDocument, signature: Buffer | null, left: number, width: number) {
    if (!signature) return;
    doc.moveDown(1.2);
    const top = doc.y;
    try {
        doc.image(signature, left + width - 120, top, { fit: [120, 48] });
        doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Authorised signatory', left + width - 140, top + 52, {
            width: 140,
            align: 'right',
        });
        doc.x = left;
        doc.y = top + 68;
    } catch {
        // Ignore invalid signature image
    }
}

function drawFooter(doc: PDFKit.PDFDocument, data: ReceiptPdfData, left: number, width: number) {
    const note = data.footerNote?.trim() || 'Thank you for training with us!';
    doc.moveDown(1.2);
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(note, left, doc.y, { width, align: 'center' });
}

function ruleRow(doc: PDFKit.PDFDocument, left: number, y: number, width: number) {
    doc.lineWidth(0.5).strokeColor(RULE).moveTo(left, y).lineTo(left + width, y).stroke();
}
