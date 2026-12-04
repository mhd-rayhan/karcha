import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatPaise } from '@/lib/money';
import { accounts, drillDownToTransactions, statements } from '@/store';
import { financialSummary } from '@/store/selectors';

export function SummaryCards() {
  const summary = financialSummary.value;
  const isNetPositive = summary.netSavingsPaise >= 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. Money In */}
      <button
        type="button"
        onClick={() => drillDownToTransactions({ direction: 'in' })}
        className="text-left cursor-pointer group"
      >
        <Card className="h-full border-border group-hover:border-muted-foreground/40 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">Money In</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold font-mono tracking-tight text-emerald-600 dark:text-emerald-400 num">
              {formatPaise(summary.moneyInPaise)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {summary.transferCount > 0
                ? `${summary.transferCount} transfer legs excluded`
                : 'Credits excluding self-transfers'}
            </p>
          </CardContent>
        </Card>
      </button>

      {/* 2. Money Out */}
      <button
        type="button"
        onClick={() => drillDownToTransactions({ direction: 'out' })}
        className="text-left cursor-pointer group"
      >
        <Card className="h-full border-border group-hover:border-muted-foreground/40 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">Money Out</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold font-mono tracking-tight text-rose-600 dark:text-rose-400 num">
              {formatPaise(summary.moneyOutPaise)}
            </div>
            <p className="text-[11px] text-muted-foreground">Total spend across active filter</p>
          </CardContent>
        </Card>
      </button>

      {/* 3. Net Savings */}
      <Card className="border-border">
        <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
          <CardTitle className="text-xs font-medium text-muted-foreground">Net Savings</CardTitle>
          {summary.moneyInPaise > 0 && (
            <Badge
              variant={isNetPositive ? 'success' : 'destructive'}
              className="text-[10px] font-mono num"
            >
              {summary.savingsRatePct.toFixed(1)}%
            </Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-1">
          <div
            className={`text-2xl font-bold font-mono tracking-tight num ${
              isNetPositive ? 'text-foreground' : 'text-destructive'
            }`}
          >
            {formatPaise(summary.netSavingsPaise, { showSign: true })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {isNetPositive ? 'Positive surplus retained' : 'Net deficit in period'}
          </p>
        </CardContent>
      </Card>

      {/* 4. Accounts & Transactions */}
      <button
        type="button"
        onClick={() => drillDownToTransactions({})}
        className="text-left cursor-pointer group"
      >
        <Card className="h-full border-border group-hover:border-muted-foreground/40 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Transactions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold font-mono tracking-tight text-foreground num">
              {summary.activeCount}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {accounts.value.length} {accounts.value.length === 1 ? 'account' : 'accounts'} •{' '}
              {statements.value.length} {statements.value.length === 1 ? 'statement' : 'statements'}
            </p>
          </CardContent>
        </Card>
      </button>
    </div>
  );
}
