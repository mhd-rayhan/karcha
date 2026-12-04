import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef, useState } from 'preact/hooks';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import categoriesJson from '@/data/categories.json';
import { formatPaise } from '@/lib/money';
import { accounts, resetTransactionFilters } from '@/store';
import type { Txn } from '@/types/models';
import { RowEditor } from '../review/RowEditor';

const CATEGORY_LABELS = new Map(categoriesJson.map((c) => [c.id, c.name]));

export function TransactionTable({ txns }: { txns: Txn[] }) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [editingTxn, setEditingTxn] = useState<Txn | null>(null);

  const rowVirtualizer = useVirtualizer({
    count: txns.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 50,
    overscan: 10,
  });

  if (txns.length === 0) {
    return (
      <Card className="py-16 px-4 text-center space-y-2">
        <p className="text-xs text-muted-foreground">
          No transactions match the selected filters or search query.
        </p>
        <button
          type="button"
          onClick={resetTransactionFilters}
          className="text-xs font-medium text-primary hover:underline cursor-pointer"
        >
          Reset all filters
        </button>
      </Card>
    );
  }

  const accountMap = new Map(
    accounts.value.map((a) => [a.id, a.label ? a.label : `${a.bank} ••${a.last4}`]),
  );

  return (
    <>
      <Card className="overflow-hidden border-border">
        {/* Aligned Sticky Column Header */}
        <div className="flex items-center px-4 py-2.5 border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground select-none">
          <div className="w-24 shrink-0">Date</div>
          <div className="w-28 hidden sm:block shrink-0 pr-2">Account</div>
          <div className="flex-1 min-w-0 pr-3">Description / Payee</div>
          <div className="w-36 hidden md:block shrink-0 pr-2">Category</div>
          <div className="w-28 text-right shrink-0 pr-3">Amount</div>
          <div className="w-28 text-right hidden lg:block shrink-0 pr-3">Balance</div>
          <div className="w-14 text-right shrink-0">Action</div>
        </div>

        <div
          ref={parentRef}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable virtual container requires tabIndex for keyboard scrolling
          tabIndex={0}
          role="region"
          aria-label="Transactions ledger"
          className="h-[580px] w-full overflow-auto focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const t = txns[virtualRow.index];
              if (!t) return null;
              const isIgnored = t.flags.includes('ignored');
              const isTransfer = t.flags.includes('transfer');
              const isFee = t.flags.includes('fee');
              const categoryLabel =
                CATEGORY_LABELS.get(t.category) || t.category.split(':').pop() || t.category;

              return (
                <div
                  key={t.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className={`flex items-center px-4 py-2 border-b border-border/50 hover:bg-muted/30 transition-colors text-xs ${
                    isIgnored ? 'opacity-40 line-through bg-muted/10' : ''
                  }`}
                >
                  {/* Date */}
                  <div className="w-24 shrink-0 font-mono text-[11px] text-muted-foreground whitespace-nowrap num">
                    {t.date}
                  </div>

                  {/* Account */}
                  <div className="w-28 hidden sm:block shrink-0 truncate pr-2">
                    <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                      {accountMap.get(t.accountId) || 'Bank'}
                    </Badge>
                  </div>

                  {/* Description & Payee */}
                  <div className="flex-1 min-w-0 pr-3">
                    <div className="font-medium text-foreground truncate" title={t.narration}>
                      {t.narration}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate flex items-center gap-1.5 mt-0.5">
                      <span className="truncate">{t.merchant || 'Unidentified Payee'}</span>
                      {isTransfer && (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                          Transfer
                        </Badge>
                      )}
                      {isFee && (
                        <Badge variant="destructive" className="text-[9px] px-1.5 py-0">
                          Fee
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Category */}
                  <div
                    className="w-36 hidden md:block shrink-0 pr-2 truncate"
                    title={categoryLabel}
                  >
                    <Badge variant="secondary" className="text-[10px] max-w-full">
                      <span className="truncate">{categoryLabel}</span>
                    </Badge>
                  </div>

                  {/* Amount */}
                  <div
                    className={`w-28 shrink-0 text-right font-mono font-medium whitespace-nowrap num pr-3 ${
                      t.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'
                    }`}
                  >
                    {formatPaise(t.amount, { showSign: true })}
                  </div>

                  {/* Balance after */}
                  <div className="w-28 shrink-0 text-right font-mono text-[11px] text-muted-foreground hidden lg:block whitespace-nowrap num pr-3">
                    {t.balanceAfter !== undefined ? formatPaise(t.balanceAfter) : '—'}
                  </div>

                  {/* Quick edit action */}
                  <div className="w-14 shrink-0 text-right whitespace-nowrap">
                    <button
                      type="button"
                      aria-label={`Edit ${t.merchant || t.narration}`}
                      onClick={() => setEditingTxn(t)}
                      className="text-xs text-muted-foreground hover:text-foreground font-medium px-2 py-1 rounded hover:bg-muted transition-colors cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <RowEditor
        txn={editingTxn}
        isOpen={Boolean(editingTxn)}
        onClose={() => setEditingTxn(null)}
      />
    </>
  );
}
