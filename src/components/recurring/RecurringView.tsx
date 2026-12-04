import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { DateRangeBar } from '@/components/ui/DateRangeBar';
import { Select } from '@/components/ui/Select';
import categoriesJson from '@/data/categories.json';
import { formatDisplayDate } from '@/lib/dates';
import { formatPaise } from '@/lib/money';
import {
  accounts,
  activeTab,
  drillDownToTransactions,
  filterAccountId,
  settings,
  txns,
} from '@/store';
import {
  feeTxnsData,
  getAccountDisplayName,
  recurringTxnsData,
  unusualTxnsData,
} from '@/store/selectors';
import type { Paise } from '@/types/brands';

const categoryNameMap = new Map(categoriesJson.map((c) => [c.id, c.name]));

const CADENCE_UNIT: Record<string, string> = {
  Weekly: '/ wk',
  Biweekly: '/ 2 wk',
  Monthly: '/ mo',
  Quarterly: '/ qtr',
  Annual: '/ yr',
};

export function RecurringView() {
  const recurring = recurringTxnsData.value;
  const fees = feeTxnsData.value;
  const unusual = unusualTxnsData.value;
  const multiplier = settings.value.unusualMultiplier;
  const accList = accounts.value;

  if (txns.value.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center space-y-4">
        <h2 className="text-lg font-semibold text-foreground">No Transactions to Analyze</h2>
        <p className="text-sm text-muted-foreground">
          Import one or more statements to detect recurring subscriptions, hidden bank fees, and
          unusual spending spikes.
        </p>
        <div>
          <Button variant="primary" size="sm" onClick={() => (activeTab.value = 'import')}>
            Import Statements
          </Button>
        </div>
      </div>
    );
  }

  const totalFeesPaise = fees.reduce((acc, t) => acc + Math.abs(t.amount), 0) as Paise;
  const estMonthlyRecurringPaise = recurring.reduce((acc, r) => {
    const monthlyFactor =
      r.cadence === 'Weekly'
        ? 4.33
        : r.cadence === 'Biweekly'
          ? 2.16
          : r.cadence === 'Quarterly'
            ? 1 / 3
            : r.cadence === 'Annual'
              ? 1 / 12
              : 1;
    return acc + Math.round(r.avgAmountPaise * monthlyFactor);
  }, 0) as Paise;

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 space-y-6 animate-fade-in">
      {/* Header & Global Scope Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Expense Intelligence
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Automated detection of recurring subscriptions, bank fees, and unusual spikes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {accList.length > 1 && (
            <Select
              aria-label="Filter by account"
              value={filterAccountId.value}
              onChange={(e: any) => (filterAccountId.value = e.target.value)}
              className="h-8 text-xs w-auto min-w-[160px]"
            >
              <option value="all">All Accounts ({accList.length})</option>
              {accList.map((a) => (
                <option key={a.id} value={a.id}>
                  {getAccountDisplayName(a.id)}
                </option>
              ))}
            </Select>
          )}
          <DateRangeBar />
        </div>
      </div>

      {/* Grid of 3 key sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1. Recurring Subscriptions */}
        <Card className="border-border/60 flex flex-col">
          <CardHeader className="pb-3 border-b border-border/40">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Recurring Subscriptions
              </CardTitle>
              <Badge variant="secondary" className="text-[10px]">
                {recurring.length} active
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {recurring.length > 0
                ? `Est. ~${formatPaise(estMonthlyRecurringPaise)}/mo across verified cadences`
                : 'Verified temporal cadence with consistent charge amounts'}
            </p>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/40 flex-1">
            {recurring.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No recurring subscriptions detected in this period. Import 2+ months for cadence
                matching.
              </div>
            ) : (
              recurring.map((r) => (
                <button
                  key={r.merchant}
                  type="button"
                  onClick={() => drillDownToTransactions({ search: r.merchant, direction: 'out' })}
                  className="w-full text-left p-4 space-y-1.5 hover:bg-muted/30 transition-colors cursor-pointer block"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground text-xs truncate">
                      {r.merchant}
                    </span>
                    <span className="font-mono font-semibold text-foreground text-xs whitespace-nowrap num">
                      {formatPaise(r.avgAmountPaise)}{' '}
                      <span className="font-normal text-muted-foreground">
                        {CADENCE_UNIT[r.cadence] || '/ mo'}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>
                      {r.cadence} · {r.count} charges
                    </span>
                    <span className="font-mono num">
                      Next ~{formatDisplayDate(r.nextExpectedDate)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* 2. Fees & Bank Charges */}
        <Card className="border-border/60 flex flex-col">
          <CardHeader className="pb-3 border-b border-border/40">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Bank Fees &amp; Charges
              </CardTitle>
              <Badge variant="destructive" className="text-[10px] font-mono num">
                {formatPaise(totalFeesPaise)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Annual card fees, GST, SMS alerts, interest, and forex markups
            </p>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/40 flex-1">
            {fees.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No bank fees or charges detected in this period.
              </div>
            ) : (
              fees.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => drillDownToTransactions({ flag: 'fee' })}
                  className="w-full text-left p-4 space-y-1.5 hover:bg-muted/30 transition-colors cursor-pointer block"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground truncate" title={f.narration}>
                      {f.narration}
                    </span>
                    <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap num">
                      {formatPaise(f.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="font-mono num">{formatDisplayDate(f.date)}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-muted-foreground truncate max-w-[110px]">
                        {getAccountDisplayName(f.accountId)}
                      </span>
                      <Badge variant="destructive" className="text-[10px]">
                        Fee
                      </Badge>
                    </div>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* 3. Unusual Transactions */}
        <Card className="border-border/60 flex flex-col">
          <CardHeader className="pb-3 border-b border-border/40">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Unusual Spends
              </CardTitle>
              <Badge variant="warning" className="text-[10px]">
                {unusual.length} flagged
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Spends &gt; {multiplier}× median transaction and above ₹1,000 (transfers excluded)
            </p>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/40 flex-1">
            {unusual.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No unusual spending spikes above the {multiplier}× threshold.
              </div>
            ) : (
              unusual.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() =>
                    drillDownToTransactions({
                      search: u.merchant || u.narration.slice(0, 24),
                      direction: 'out',
                    })
                  }
                  className="w-full text-left p-4 space-y-1.5 hover:bg-muted/30 transition-colors cursor-pointer block"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className="font-medium text-foreground truncate"
                      title={u.merchant || u.narration}
                    >
                      {u.merchant || u.narration}
                    </span>
                    <span className="font-mono font-semibold text-foreground whitespace-nowrap num">
                      {formatPaise(u.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="font-mono num">{formatDisplayDate(u.date)}</span>
                    <Badge variant="secondary" className="text-[10px] font-normal max-w-[150px]">
                      <span className="truncate">
                        {categoryNameMap.get(u.category) || u.category}
                      </span>
                    </Badge>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
