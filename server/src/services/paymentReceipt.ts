import { and, asc, count, eq, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { db, type Executor } from '../db/client.js';
import { members, memberships, paymentSplits, payments } from '../db/schema.js';
import { findBranch, findSettings } from '../db/queries.js';
import { formatShortDate } from '../utils/timeUtils.js';
import { receiptNoFor } from '../utils/receiptNo.js';
import { generateReceiptPdf, type ReceiptPdfData } from './receiptPdf.js';

export type PaymentSplitInput = { method: string; amount: number };

export async function splitsFor(exec: Executor, paymentIds: string[]) {
    const bySplit = new Map<string, PaymentSplitInput[]>();
    if (!paymentIds.length) return bySplit;
    const rows = await exec.select().from(paymentSplits)
        .where(inArray(paymentSplits.paymentId, paymentIds))
        .orderBy(asc(paymentSplits.id));
    for (const r of rows) {
        const list = bySplit.get(r.paymentId) ?? [];
        list.push({ method: r.method, amount: r.amount });
        bySplit.set(r.paymentId, list);
    }
    return bySplit;
}

/**
 * Collected amount per method for payments matching `where`, with a split payment counted under each of its
 * methods instead of under `Split`.
 */
export async function methodBreakdown(where: SQL | undefined) {
    const total = sql<number>`coalesce(sum(${payments.amount}), 0)`.mapWith(Number);
    const splitTotal = sql<number>`coalesce(sum(${paymentSplits.amount}), 0)`.mapWith(Number);
    const [plain, split] = await Promise.all([
        db.select({ method: payments.method, total, count: count() }).from(payments)
            .where(and(where, or(isNull(payments.method), ne(payments.method, 'Split'))))
            .groupBy(payments.method),
        db.select({ method: paymentSplits.method, total: splitTotal, count: count() }).from(paymentSplits)
            .innerJoin(payments, eq(payments.id, paymentSplits.paymentId))
            .where(where)
            .groupBy(paymentSplits.method),
    ]);
    const merged = new Map<string, { method: string | null; total: number; count: number }>();
    for (const row of [...plain, ...split]) {
        const key = (row.method ?? '').toLowerCase();
        const prev = merged.get(key);
        merged.set(key, prev ? { ...prev, total: prev.total + row.total, count: prev.count + row.count } : { ...row });
    }
    return [...merged.values()];
}

/** Replaces a payment's split rows; one method (or none) leaves no rows. */
export async function saveSplits(exec: Executor, paymentId: string, splits: PaymentSplitInput[] | undefined) {
    await exec.delete(paymentSplits).where(eq(paymentSplits.paymentId, paymentId));
    if (splits && splits.length > 1) {
        await exec.insert(paymentSplits).values(splits.map((s) => ({ paymentId, method: s.method, amount: s.amount })));
    }
}

/**
 * Builds the invoice PDF for a recorded payment from what's stored, so a receipt sent later (or again)
 * matches the one sent at the time of sale.
 */
export async function receiptForPayment(
    paymentId: string,
    gymId: string,
    receiptType?: ReceiptPdfData['receiptType'],
): Promise<{ buffer: Buffer; filename: string; receiptNo: string; member: typeof members.$inferSelect } | null> {
    const [row] = await db.select({ payment: payments, member: members, membership: memberships })
        .from(payments)
        .innerJoin(members, eq(members.id, payments.memberId))
        .leftJoin(memberships, eq(memberships.id, payments.membershipId))
        .where(and(eq(payments.id, paymentId), eq(payments.branchId, gymId)))
        .limit(1);
    if (!row) return null;
    const { payment, member, membership } = row;
    const [gym, settings, splits] = await Promise.all([findBranch(db, gymId), findSettings(db, gymId), splitsFor(db, [paymentId])]);
    const amount = payment.amount ?? 0;
    const receiptNo = receiptNoFor(payment.id);
    const buffer = await generateReceiptPdf({
        invoiceNo: receiptNo,
        gymName: gym?.name || 'Gym',
        gymAddress: gym?.address,
        gymPhone: gym?.contactNumber,
        gymGstin: gym?.gstin,
        showGymAddress: settings?.receiptShowGymAddress,
        logoUrl: settings?.receiptLogo || gym?.logo,
        signatureUrl: settings?.receiptSignature,
        footerNote: settings?.receiptFooterNote,
        memberName: member.name,
        memberPhone: member.phoneNumber,
        planName: membership?.planName || (payment.type === 'balance_collection' ? 'Balance payment' : 'Membership'),
        startDate: formatShortDate(membership?.startDate ?? payment.paidAt),
        endDate: formatShortDate(membership?.endDate ?? payment.paidAt),
        amountPaid: amount,
        totalAmount: membership?.totalAmount ?? amount,
        balanceDue: member.balance,
        paymentMethod: payment.method,
        splits: splits.get(payment.id),
        paidAt: payment.paidAt,
        receiptType: receiptType ?? (payment.type === 'balance_collection' ? 'Payment' : 'Membership'),
    });
    return { buffer, filename: `Invoice-${receiptNo}.pdf`, receiptNo, member };
}
