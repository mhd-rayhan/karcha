import { useState } from 'preact/hooks';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Select } from '@/components/ui/Select';
import categoriesJson from '@/data/categories.json';
import { formatDisplayDate } from '@/lib/dates';
import { formatPaise } from '@/lib/money';
import {
  activeTab,
  deleteStatement,
  selectedStatementId,
  showToast,
  statements,
  toggleTxnFlag,
  txns,
} from '@/store';
import { getAccountDisplayName } from '@/store/selectors';
import type { Txn } from '@/types/models';
import { RowEditor } from './RowEditor';
import { TieOutBanner } from './TieOutBanner';

const categoryNameMap = new Map(categoriesJson.map((c) => [c.id, c.name]));

export function ReviewView() {
  const [editingTxn, setEditingTxn] = useState<Txn | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const stmtList = statements.value;
  const currentStmt = stmtList.find((s) => s.id === selectedStatementId.value) || stmtList[0];

  if (!currentStmt) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center space-y-4">
        <h2 className="text-lg font-semibold text-foreground">No Statement Selected</h2>
        <p className="text-sm text-muted-foreground">
          Import a bank or credit card statement to verify accounting tie-out and inspect parsed
          rows.
        </p>
        <div>
          <Button variant="primary" size="sm" onClick={() => (activeTab.value = 'import')}>
            Import Statements
          </Button>
        </div>
      </div>
    );
  }

  const stmtTxns = txns.value.filter((t) => t.statementId === currentStmt.id);
  const ignoredCount = stmtTxns.filter((t) => t.flags.includes('ignored')).length;
  const accountLabel = getAccountDisplayName(currentStmt.accountId);

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 space-y-6 animate-fade-in">
      {/* Header & Statement Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Statement Review</h1>
            <Badge variant="outline" className="font-mono uppercase text-[11px]">
              {accountLabel}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {formatDisplayDate(currentStmt.periodStart)} to{' '}
            {formatDisplayDate(currentStmt.periodEnd)} ·{' '}
            <span className="num">{stmtTxns.length}</span> rows
            {ignoredCount > 0 ? ` (${ignoredCount} ignored)` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {stmtList.length > 1 && (
            <Select
              aria-label="Select statement to review"
              value={currentStmt.id}
              onChange={(e: any) => (selectedStatementId.value = e.target.value)}
              className="h-8 text-xs w-auto min-w-[220px]"
            >
              {stmtList.map((s) => (
                <option key={s.id} value={s.id}>
                  {getAccountDisplayName(s.accountId)} ({s.periodStart} → {s.periodEnd})
                </option>
              ))}
            </Select>
          )}

          <Button variant="destructive" size="sm" onClick={() => setConfirmRemoveOpen(true)}>
            Remove Statement
          </Button>
        </div>
      </div>

      {/* Tie Out Mathematical Banner */}
      <TieOutBanner statement={currentStmt} txns={txns.value} />

      {/* Issues List */}
      {currentStmt.issues.length > 0 && (
        <Card className="p-4 border-amber-500/20 bg-amber-500/5 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              ⚠ Parser &amp; Validation Notes ({currentStmt.issues.length})
            </h2>
          </div>
          <ul className="space-y-1.5 text-xs">
            {currentStmt.issues.map((issue, idx) => (
              <li
                key={`${issue.code}-${issue.message}-${idx}`}
                className="flex items-start gap-2.5"
              >
                <span className="font-mono text-[10px] text-muted-foreground uppercase px-1.5 py-0.5 rounded bg-muted/60 shrink-0 mt-0.5">
                  {issue.code}
                </span>
                <span className="text-foreground leading-relaxed">{issue.message}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Transaction Review Table */}
      <Card className="overflow-hidden border-border/60">
        <div className="px-4 py-3 border-b border-border/60 bg-muted/20 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
            Statement Rows ({stmtTxns.length})
          </h2>
          <span className="text-xs text-muted-foreground">
            Edit any row or mark duplicates ignored to recalculate tie-out live
          </span>
        </div>

        <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-card border-b border-border">
              <tr className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Description / Payee</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-right">Running Balance</th>
                <th className="py-2.5 px-3 text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {stmtTxns.map((t) => {
                const isIgnored = t.flags.includes('ignored');
                const isTransfer = t.flags.includes('transfer');
                const catName = categoryNameMap.get(t.category) || t.category;

                return (
                  <tr
                    key={t.id}
                    className={`hover:bg-muted/30 transition-colors ${
                      isIgnored ? 'opacity-45 line-through bg-muted/10' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono whitespace-nowrap text-muted-foreground num">
                      {t.date}
                    </td>
                    <td className="py-2.5 px-3 max-w-[240px] lg:max-w-[300px]">
                      <div className="font-medium text-foreground truncate" title={t.narration}>
                        {t.narration}
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 truncate mt-0.5">
                        {t.merchant && <span className="truncate">{t.merchant}</span>}
                        {isTransfer && (
                          <Badge variant="outline" className="text-[9px] px-1.5 py-0 shrink-0">
                            Transfer
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-[160px]" title={catName}>
                      <Badge variant="secondary" className="text-[11px] font-normal max-w-[150px]">
                        <span className="truncate">{catName}</span>
                      </Badge>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-medium whitespace-nowrap num ${
                        t.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'
                      }`}
                    >
                      {formatPaise(t.amount, { showSign: true })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-muted-foreground whitespace-nowrap num">
                      {t.balanceAfter !== undefined ? formatPaise(t.balanceAfter) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1 no-print">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setEditingTxn(t)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-muted-foreground"
                        onClick={() => {
                          toggleTxnFlag(t.id, 'ignored');
                          showToast(
                            isIgnored ? 'Row restored to tie-out.' : 'Row ignored from tie-out.',
                          );
                        }}
                      >
                        {isIgnored ? 'Restore' : 'Ignore'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Inline Row Editor Modal */}
      <RowEditor
        txn={editingTxn}
        isOpen={Boolean(editingTxn)}
        onClose={() => setEditingTxn(null)}
      />

      {/* Safe Iframe Confirm Dialog for Statement Removal */}
      <ConfirmDialog
        isOpen={confirmRemoveOpen}
        title="Remove Statement"
        description={`Remove the ${accountLabel} statement (${formatDisplayDate(currentStmt.periodStart)} to ${formatDisplayDate(currentStmt.periodEnd)}) and its ${stmtTxns.length} transactions? Any linked cross-account transfers will be automatically re-synced.`}
        confirmLabel="Remove Statement"
        onCancel={() => setConfirmRemoveOpen(false)}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          deleteStatement(currentStmt.id);
          showToast('Statement removed from workspace.');
        }}
      />
    </div>
  );
}
