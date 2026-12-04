import { sha256Hex } from '@/lib/hash';
import type { Txn } from '@/types/models';

export interface RawTxnInput {
  accountId: string;
  statementId: string;
  date: string;
  valueDate?: string;
  amount: number; // Paise
  balanceAfter?: number; // Paise
  narration: string;
  ref?: string;
  source: {
    page: number;
    line: number;
  };
}

export interface MergeTransactionsResult {
  merged: Txn[];
  addedCount: number;
  dedupedCount: number;
  preservedManualEdits: number;
}

/**
 * Computes deterministic 16-hex dedup key for a transaction tuple with occurrence count k.
 */
export async function computeTxnId(input: RawTxnInput, occurrenceIndex: number): Promise<string> {
  const normNarration = input.narration.replace(/\s+/g, ' ').trim().toUpperCase();
  const tuple = `${input.accountId}|${input.date}|${input.amount}|${normNarration}|${input.ref || ''}|${occurrenceIndex}`;
  const fullHash = await sha256Hex(tuple);
  return fullHash.substring(0, 16);
}

/**
 * Computes deterministic statement ID from canonical account, period, and parser identity.
 * Ensures re-importing the same statement resolves to the same ID with zero randomness.
 */
export async function computeStatementId(input: {
  accountId: string;
  periodStart: string;
  periodEnd: string;
  parserId: string;
}): Promise<string> {
  const key = `${input.accountId}|${input.periodStart}|${input.periodEnd}|${input.parserId}`;
  const hash = await sha256Hex(key);
  return `stmt-${hash.substring(0, 12)}`;
}

/**
 * Assigns unique deterministic IDs with occurrence index k across a batch of parsed transactions.
 */
export async function assignDeterministicTxnIds<T extends RawTxnInput>(
  txns: T[],
): Promise<Array<T & { id: string }>> {
  const tupleCounts = new Map<string, number>();
  const result: Array<T & { id: string }> = [];

  for (const txn of txns) {
    const normNarration = txn.narration.replace(/\s+/g, ' ').trim().toUpperCase();
    const tupleKey = `${txn.accountId}|${txn.date}|${txn.amount}|${normNarration}|${txn.ref || ''}`;
    const k = tupleCounts.get(tupleKey) || 0;
    tupleCounts.set(tupleKey, k + 1);

    const id = await computeTxnId(txn, k);
    result.push({ ...txn, id });
  }

  return result;
}

/**
 * Deduplicates new transactions against existing store transactions while tracking merge metrics.
 * Preserves existing user edits, manual categorisations, and flags when matching an existing ID.
 */
export function mergeTransactionsWithStats(
  existingTxns: Txn[],
  newTxns: Txn[],
  rebindStatementId?: string,
): MergeTransactionsResult {
  const map = new Map<string, Txn>();
  for (const txn of existingTxns) {
    map.set(txn.id, txn);
  }

  let addedCount = 0;
  let dedupedCount = 0;
  let preservedManualEdits = 0;

  for (const txn of newTxns) {
    const existing = map.get(txn.id);
    if (!existing) {
      map.set(txn.id, txn);
      addedCount++;
    } else {
      dedupedCount++;
      const hasManualEdit =
        existing.categorySource === 'manual' ||
        existing.flags.includes('ignored') ||
        (Boolean(existing.merchant) && existing.merchant !== txn.merchant);
      if (hasManualEdit) {
        preservedManualEdits++;
      }

      // Preserve user edits while rebinding statementId when merging into a canonical statement
      if (rebindStatementId && existing.statementId !== rebindStatementId) {
        map.set(txn.id, { ...existing, statementId: rebindStatementId });
      }
    }
  }

  const merged = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  return { merged, addedCount, dedupedCount, preservedManualEdits };
}

/**
 * Deduplicates new transactions against existing store transactions.
 * Preserves existing user edits/categorisations when matching an existing ID.
 */
export function mergeTransactions(existingTxns: Txn[], newTxns: Txn[]): Txn[] {
  return mergeTransactionsWithStats(existingTxns, newTxns).merged;
}
