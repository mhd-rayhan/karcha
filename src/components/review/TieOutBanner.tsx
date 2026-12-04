import { formatPaise } from '@/lib/money';
import type { Paise } from '@/types/brands';
import type { Statement, Txn } from '@/types/models';

export function TieOutBanner({ statement, txns }: { statement: Statement; txns: Txn[] }) {
  const statementTxns = txns.filter((t) => t.statementId === statement.id);

  const moneyIn = statementTxns
    .filter((t) => t.amount > 0 && !t.flags.includes('ignored'))
    .reduce((acc, t) => acc + t.amount, 0) as Paise;

  const moneyOut = statementTxns
    .filter((t) => t.amount < 0 && !t.flags.includes('ignored'))
    .reduce((acc, t) => acc + Math.abs(t.amount), 0) as Paise;

  const hasOpeningClosing = statement.opening !== undefined && statement.closing !== undefined;
  const computedClosing = hasOpeningClosing
    ? ((statement.opening! + moneyIn - moneyOut) as Paise)
    : null;
  const diff = hasOpeningClosing
    ? (Math.abs(computedClosing! - statement.closing!) as Paise)
    : null;

  const isVerified = statement.verification === 'verified';
  const needsReview = statement.verification === 'needs-review';

  return (
    <div
      className={`rounded-xl border p-5 transition-all ${
        isVerified
          ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-900 dark:text-emerald-100'
          : needsReview
            ? 'border-amber-500/20 bg-amber-500/5 text-amber-900 dark:text-amber-100'
            : 'border-border bg-card text-foreground'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold uppercase tracking-wider ${
                isVerified
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : needsReview
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                    : 'bg-muted text-muted-foreground'
              }`}
            >
              {isVerified
                ? '✓ Mathematically Verified'
                : needsReview
                  ? '⚠ Needs Review'
                  : 'ℹ Cannot Verify'}
            </span>
            <span className="text-xs text-muted-foreground font-mono">
              Parser: {statement.parser.id} v{statement.parser.version}
            </span>
          </div>

          <p className="text-sm font-medium">
            {isVerified
              ? 'Opening balance + Deposits − Withdrawals equals the printed Closing balance to the exact paisa.'
              : needsReview
                ? diff && diff > 0
                  ? `Reconciliation discrepancy of ${formatPaise(diff)} against the printed closing balance. Edit or ignore rows below to reconcile.`
                  : 'One or more running-balance or summary checks flagged a discrepancy. Review the notes below.'
                : 'Opening or closing balance was not printed on this document.'}
          </p>
        </div>

        {/* Tie-Out Equation */}
        {hasOpeningClosing && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-mono bg-background/50 backdrop-blur-xs px-4 py-2.5 rounded-lg border border-border/50 shrink-0">
            <div>
              <span className="text-muted-foreground block text-[10px] uppercase">Opening</span>
              <span className="font-semibold text-foreground num">
                {formatPaise(statement.opening!)}
              </span>
            </div>
            <span className="text-muted-foreground">+</span>
            <div>
              <span className="text-muted-foreground block text-[10px] uppercase">Deposits</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 num">
                {formatPaise(moneyIn)}
              </span>
            </div>
            <span className="text-muted-foreground">−</span>
            <div>
              <span className="text-muted-foreground block text-[10px] uppercase">Withdrawals</span>
              <span className="font-semibold text-rose-600 dark:text-rose-400 num">
                {formatPaise(moneyOut)}
              </span>
            </div>
            <span className="text-muted-foreground">=</span>
            <div>
              <span className="text-muted-foreground block text-[10px] uppercase">
                {diff && diff > 0 ? 'Printed Closing' : 'Closing'}
              </span>
              <span className="font-semibold text-foreground num">
                {formatPaise(statement.closing!)}
              </span>
            </div>
            {diff !== null && diff > 0 && computedClosing !== null && (
              <div className="pl-2 border-l border-border/60">
                <span className="text-amber-600 dark:text-amber-400 block text-[10px] uppercase">
                  Computed
                </span>
                <span className="font-semibold text-amber-600 dark:text-amber-400 num">
                  {formatPaise(computedClosing)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
