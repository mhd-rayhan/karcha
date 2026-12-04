import { useState } from 'preact/hooks';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import categoriesJson from '@/data/categories.json';
import { formatPaise } from '@/lib/money';
import { accounts, groupByField, resetTransactionFilters } from '@/store';
import type { TxnGroup } from '@/store/selectors';
import type { Txn } from '@/types/models';
import { RowEditor } from '../review/RowEditor';

const CATEGORY_LABELS = new Map(categoriesJson.map((c) => [c.id, c.name]));

export interface GroupedTransactionListProps {
  groups: TxnGroup[];
}

export function GroupedTransactionList({ groups }: GroupedTransactionListProps) {
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());
  const [editingTxn, setEditingTxn] = useState<Txn | null>(null);

  const toggleGroup = (key: string) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const expandAll = () => setCollapsedKeys(new Set());
  const collapseAll = () => setCollapsedKeys(new Set(groups.map((g) => g.key)));

  if (groups.length === 0) {
    return (
      <Card className="py-16 px-4 text-center space-y-2">
        <p className="text-xs text-muted-foreground">No transactions match the selected filters.</p>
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
  const allCollapsed = groups.every((g) => collapsedKeys.has(g.key));

  return (
    <div className="space-y-3">
      {/* Group Controls Bar */}
      <div className="flex items-center justify-between text-xs px-1">
        <span className="text-muted-foreground">
          Showing <strong className="text-foreground num">{groups.length}</strong> groups
        </span>

        <button
          type="button"
          onClick={allCollapsed ? expandAll : collapseAll}
          className="text-primary hover:underline font-medium cursor-pointer"
        >
          {allCollapsed ? 'Expand All' : 'Collapse All'}
        </button>
      </div>

      {/* Groups List */}
      <div className="space-y-3">
        {groups.map((group) => {
          const isCollapsed = collapsedKeys.has(group.key);

          return (
            <Card key={group.key} className="overflow-hidden border-border">
              {/* Group Header Button */}
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() => toggleGroup(group.key)}
                className="w-full flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 bg-muted/30 hover:bg-muted/50 transition-colors text-left border-b border-border/50 gap-2 cursor-pointer"
              >
                {/* Left: Title & Count */}
                <div className="flex items-center space-x-2.5 min-w-0">
                  <svg
                    className={`h-4 w-4 text-muted-foreground transition-transform duration-150 shrink-0 ${
                      isCollapsed ? '-rotate-90' : 'rotate-0'
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>

                  <div className="min-w-0">
                    <div className="flex items-center space-x-2">
                      <span className="font-semibold text-sm text-foreground truncate">
                        {group.label}
                      </span>
                      <Badge variant="secondary" className="text-[10px] font-mono num">
                        {group.txns.length}
                      </Badge>
                    </div>
                    {group.sublabel && (
                      <span className="text-[11px] text-muted-foreground block truncate">
                        {group.sublabel}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right: Subtotal Summary */}
                <div className="flex items-center space-x-3 text-xs font-mono self-end sm:self-auto num">
                  {group.totalOut > 0 && (
                    <div className="text-right">
                      <span className="text-[11px] text-muted-foreground mr-1 hidden md:inline">
                        Out:
                      </span>
                      <span className="text-foreground font-medium">
                        -{formatPaise(group.totalOut)}
                      </span>
                    </div>
                  )}

                  {group.totalIn > 0 && (
                    <div className="text-right">
                      <span className="text-[11px] text-muted-foreground mr-1 hidden md:inline">
                        In:
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        +{formatPaise(group.totalIn)}
                      </span>
                    </div>
                  )}

                  <div className="text-right border-l border-border pl-3">
                    <span className="text-[11px] text-muted-foreground mr-1 hidden md:inline">
                      Net:
                    </span>
                    <span
                      className={`font-semibold ${
                        group.net >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-foreground'
                      }`}
                    >
                      {formatPaise(group.net, { showSign: true })}
                    </span>
                  </div>
                </div>
              </button>

              {/* Group Body: Transaction Rows */}
              {!isCollapsed && (
                <div className="divide-y divide-border/40">
                  {group.txns.map((t) => {
                    const isIgnored = t.flags.includes('ignored');
                    const categoryLabel =
                      CATEGORY_LABELS.get(t.category) || t.category.split(':').pop() || t.category;

                    return (
                      <div
                        key={t.id}
                        className={`flex items-center px-4 py-2.5 hover:bg-muted/30 transition-colors text-xs ${
                          isIgnored ? 'opacity-40 line-through bg-muted/10' : ''
                        }`}
                      >
                        {/* Date */}
                        <div className="w-24 shrink-0 font-mono text-[11px] text-muted-foreground whitespace-nowrap num">
                          {t.date}
                        </div>

                        {/* Account (hidden when grouping by account) */}
                        {groupByField.value !== 'account' && (
                          <div className="w-28 hidden sm:block shrink-0 truncate pr-2">
                            <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                              {accountMap.get(t.accountId) || 'Bank'}
                            </Badge>
                          </div>
                        )}

                        {/* Description & Payee */}
                        <div className="flex-1 min-w-0 pr-3">
                          <div className="font-medium text-foreground truncate">{t.narration}</div>
                          {t.merchant && groupByField.value !== 'merchant' && (
                            <div className="text-[10px] text-muted-foreground truncate">
                              {t.merchant}
                            </div>
                          )}
                        </div>

                        {/* Category (hidden when grouping by category) */}
                        {groupByField.value !== 'category' && (
                          <div className="w-36 hidden md:block shrink-0 pr-2 truncate">
                            <Badge variant="secondary" className="text-[10px] max-w-full">
                              <span className="truncate">{categoryLabel}</span>
                            </Badge>
                          </div>
                        )}

                        {/* Amount */}
                        <div
                          className={`w-28 shrink-0 text-right font-mono font-medium whitespace-nowrap num pr-3 ${
                            t.amount >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-foreground'
                          }`}
                        >
                          {formatPaise(t.amount, { showSign: true })}
                        </div>

                        {/* Balance after */}
                        <div className="w-28 shrink-0 text-right font-mono text-[11px] text-muted-foreground hidden lg:block whitespace-nowrap num pr-3">
                          {t.balanceAfter !== undefined ? formatPaise(t.balanceAfter) : '—'}
                        </div>

                        {/* Actions */}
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
              )}
            </Card>
          );
        })}
      </div>

      {/* Row Editor Modal */}
      <RowEditor
        txn={editingTxn}
        isOpen={Boolean(editingTxn)}
        onClose={() => setEditingTxn(null)}
      />
    </div>
  );
}
