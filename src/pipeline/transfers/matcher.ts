import type { Txn } from '@/types/models';

export interface TransferMatch {
  debitTxnId: string;
  creditTxnId: string;
  score: number;
}

function normalizeRef(ref?: string): string {
  if (!ref) return '';
  return ref.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

export function detectTransfers(txns: Txn[]): TransferMatch[] {
  const debits = txns.filter((t) => t.amount < 0 && !t.flags.includes('ignored'));
  const credits = txns.filter((t) => t.amount > 0 && !t.flags.includes('ignored'));

  const candidates: TransferMatch[] = [];

  for (const d of debits) {
    const dRef = normalizeRef(d.ref);
    const dUpper = d.narration.toUpperCase();

    for (const c of credits) {
      // Must be across different accounts
      if (d.accountId === c.accountId) continue;

      // Equal absolute amount (in integer paise)
      if (Math.abs(d.amount) !== c.amount) continue;

      // Check bundled transfer hints (NEFT/BBPS/CRED/Self-Transfer)
      const cUpper = c.narration.toUpperCase();
      const hasHint =
        dUpper.includes('TRANSFER') ||
        dUpper.includes('CRED') ||
        dUpper.includes('CHEQ') ||
        dUpper.includes('CARD PAYMENT') ||
        dUpper.includes('BILLPAY') ||
        dUpper.includes('BBPS') ||
        dUpper.includes('CC BILL') ||
        dUpper.includes('SELF') ||
        cUpper.includes('TRANSFER') ||
        cUpper.includes('CRED') ||
        cUpper.includes('CHEQ') ||
        cUpper.includes('AUTOPAY') ||
        cUpper.includes('PAYMENT RECEIVED') ||
        cUpper.includes('THANK YOU') ||
        cUpper.includes('BBPS') ||
        cUpper.includes('SELF');

      const cRef = normalizeRef(c.ref);
      const hasExactRefMatch = dRef.length >= 8 && cRef.length >= 8 && dRef === cRef;

      // Allow up to 4 days when NEFT/credit card settlement hints or exact UTR match exist; otherwise 3 days
      const maxWindowDays = hasHint || hasExactRefMatch ? 4 : 3;
      const daysApart = getDaysDifference(d.date, c.date);
      if (daysApart > maxWindowDays) continue;

      let score = 0.5;

      if (hasHint) {
        score += 0.3;
      }

      // Strong boost when both legs share an identical UTR / RRN reference number
      if (hasExactRefMatch) {
        score += 0.35;
      }

      // Proximity bonus
      score += 0.2 * (1 - daysApart / maxWindowDays);

      candidates.push({
        debitTxnId: d.id,
        creditTxnId: c.id,
        score: Math.min(1, score),
      });
    }
  }

  // Sort candidate pairs greedy descending by score
  candidates.sort((a, b) => b.score - a.score);

  const matchedDebitIds = new Set<string>();
  const matchedCreditIds = new Set<string>();
  const finalizedMatches: TransferMatch[] = [];

  for (const match of candidates) {
    if (match.score < 0.5) continue;
    if (matchedDebitIds.has(match.debitTxnId) || matchedCreditIds.has(match.creditTxnId)) {
      continue;
    }
    matchedDebitIds.add(match.debitTxnId);
    matchedCreditIds.add(match.creditTxnId);
    finalizedMatches.push(match);
  }

  return finalizedMatches;
}

/**
 * Pure UTC calendar day difference over IsoDate strings (YYYY-MM-DD) with zero timezone drift.
 */
export function getDaysDifference(d1: string, d2: string): number {
  const [y1, m1, day1] = d1.split('-').map(Number);
  const [y2, m2, day2] = d2.split('-').map(Number);
  if (!y1 || !m1 || !day1 || !y2 || !m2 || !day2) return Number.POSITIVE_INFINITY;
  const t1 = Date.UTC(y1, m1 - 1, day1);
  const t2 = Date.UTC(y2, m2 - 1, day2);
  return Math.round(Math.abs(t1 - t2) / (1000 * 60 * 60 * 24));
}
