import { formatPaise } from '@/lib/money';
import type { Paise } from '@/types/brands';
import type { Issue, Statement, Txn, VerificationState } from '@/types/models';

const TEN_CRORES_PAISE = (10_00_00_000 * 100) as Paise;
const MAX_BAL_CHAIN_ISSUES = 5;

export interface ValidationContext {
  statement: Omit<Statement, 'id' | 'importedAt' | 'verification' | 'issues'>;
  txns: Txn[];
}

/**
 * Orders transactions chronologically while preserving same-day statement execution order
 * for both ascending (oldest-first) and descending (newest-first) bank exports.
 */
function orderChronologically(txns: Txn[]): Txn[] {
  if (txns.length <= 1) return [...txns];

  // First order by statement physical order (page, line)
  const inSourceOrder = [...txns].sort(
    (a, b) => a.source.page - b.source.page || a.source.line - b.source.line,
  );

  // Detect whether the physical statement is reverse-chronological (newest-first)
  const firstDate = inSourceOrder[0].date;
  const lastDate = inSourceOrder[inSourceOrder.length - 1].date;
  const isReverseChronological = firstDate > lastDate;

  const baseOrder = isReverseChronological ? [...inSourceOrder].reverse() : inSourceOrder;
  const indexMap = new Map(baseOrder.map((t, idx) => [t.id, idx]));

  return [...baseOrder].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0);
  });
}

export function validateStatement(context: ValidationContext): {
  verification: VerificationState;
  issues: Issue[];
} {
  const issues: Issue[] = [];
  const { statement, txns } = context;

  // Active (non-ignored) transactions participate in accounting tie-out
  const activeTxns = txns.filter((t) => !t.flags.includes('ignored'));

  // 1. AMOUNT_SANITY
  for (const t of activeTxns) {
    if (t.amount === 0) {
      issues.push({
        code: 'AMOUNT_SANITY',
        severity: 'warn',
        message: 'Transaction amount is zero',
        txnId: t.id,
        page: t.source.page,
      });
    }
    if (Math.abs(t.amount) > TEN_CRORES_PAISE) {
      issues.push({
        code: 'AMOUNT_SANITY',
        severity: 'warn',
        message: `Transaction amount exceeds ₹10 Crores sanity threshold: ${formatPaise(t.amount)}`,
        txnId: t.id,
        page: t.source.page,
      });
    }
  }

  // 2. DATE_RANGE
  for (const t of activeTxns) {
    if (t.date < statement.periodStart || t.date > statement.periodEnd) {
      issues.push({
        code: 'DATE_RANGE',
        severity: 'warn',
        message: `Transaction date ${t.date} is outside statement period (${statement.periodStart} to ${statement.periodEnd})`,
        txnId: t.id,
        page: t.source.page,
      });
    }
  }

  // 3. BAL_CHAIN (for accounts with running balance)
  let balChainBroken = false;
  let balChainIssueCount = 0;

  const sortedTxns = orderChronologically(activeTxns);
  for (let i = 1; i < sortedTxns.length; i++) {
    const prev = sortedTxns[i - 1];
    const curr = sortedTxns[i];
    if (prev.balanceAfter !== undefined && curr.balanceAfter !== undefined) {
      const expectedBalance = (prev.balanceAfter + curr.amount) as Paise;
      const diff = Math.abs(expectedBalance - curr.balanceAfter) as Paise;
      if (diff > 0) {
        balChainBroken = true;
        if (balChainIssueCount < MAX_BAL_CHAIN_ISSUES) {
          issues.push({
            code: 'BAL_CHAIN',
            severity: 'error',
            message: `Running balance mismatch on ${curr.date} (page ${curr.source.page}): expected ${formatPaise(expectedBalance)}, found ${formatPaise(curr.balanceAfter)} (diff: ${formatPaise(diff)})`,
            txnId: curr.id,
            page: curr.source.page,
            diffPaise: diff,
          });
          balChainIssueCount++;
        }
      }
    }
  }

  // 4. OPEN_CLOSE (opening + sum of active amounts = closing)
  let openClosePassed = true;
  if (statement.opening !== undefined && statement.closing !== undefined) {
    const sumAmounts = activeTxns.reduce((acc, t) => acc + t.amount, 0) as Paise;
    const computedClosing = (statement.opening + sumAmounts) as Paise;
    const diff = Math.abs(computedClosing - statement.closing) as Paise;

    if (diff > 0) {
      openClosePassed = false;
      issues.push({
        code: 'OPEN_CLOSE',
        severity: 'error',
        message: `Statement tie-out failed: Opening (${formatPaise(statement.opening)}) + Net (${formatPaise(sumAmounts)}) ≠ Closing (${formatPaise(statement.closing)}). Difference: ${formatPaise(diff)}`,
        diffPaise: diff,
      });
    }
  }

  // 5. TOTALS (printed totals comparison)
  if (statement.printedTotals) {
    const { moneyIn, moneyOut } = statement.printedTotals;
    if (moneyIn !== undefined) {
      const sumCredit = activeTxns
        .filter((t) => t.amount > 0)
        .reduce((acc, t) => acc + t.amount, 0) as Paise;
      if (sumCredit !== moneyIn) {
        const diff = Math.abs(sumCredit - moneyIn) as Paise;
        issues.push({
          code: 'TOTALS',
          severity: 'warn',
          message: `Total deposits mismatch: printed ${formatPaise(moneyIn)}, calculated ${formatPaise(sumCredit)} (diff: ${formatPaise(diff)})`,
          diffPaise: diff,
        });
      }
    }
    if (moneyOut !== undefined) {
      const sumDebit = activeTxns
        .filter((t) => t.amount < 0)
        .reduce((acc, t) => acc + Math.abs(t.amount), 0) as Paise;
      if (sumDebit !== Math.abs(moneyOut)) {
        const diff = Math.abs(sumDebit - Math.abs(moneyOut)) as Paise;
        issues.push({
          code: 'TOTALS',
          severity: 'warn',
          message: `Total withdrawals mismatch: printed ${formatPaise(Math.abs(moneyOut) as Paise)}, calculated ${formatPaise(sumDebit)} (diff: ${formatPaise(diff)})`,
          diffPaise: diff,
        });
      }
    }
  }

  // Determine verification state
  let verification: VerificationState = 'cannot-verify';
  if (statement.opening !== undefined && statement.closing !== undefined) {
    if (openClosePassed && !balChainBroken) {
      verification = 'verified';
    } else {
      verification = 'needs-review';
    }
  } else if (balChainBroken) {
    verification = 'needs-review';
  } else if (activeTxns.length > 0) {
    verification = 'cannot-verify';
  }

  return { verification, issues };
}
