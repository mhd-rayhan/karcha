import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatPaise } from '@/lib/money';
import { drillDownToTransactions } from '@/store';
import { topMerchantsData } from '@/store/selectors';

export function TopMerchants() {
  const merchants = topMerchantsData.value;

  if (merchants.length === 0) {
    return (
      <Card className="p-6 text-xs text-muted-foreground text-center">
        No merchant spending data for the selected filter.
      </Card>
    );
  }

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold text-foreground">Top Merchants</CardTitle>
      </CardHeader>
      <CardContent className="divide-y divide-border/60 p-0">
        {merchants.map((m, idx) => (
          <button
            key={m.merchant}
            type="button"
            onClick={() =>
              drillDownToTransactions({
                search: m.merchant,
                direction: 'out',
              })
            }
            className="w-full flex items-center justify-between gap-3 px-5 py-3 text-xs text-left hover:bg-muted/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-secondary text-[11px] font-mono font-medium text-muted-foreground shrink-0 num">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <div className="font-medium text-foreground truncate">{m.merchant}</div>
                <div className="mt-0.5">
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                    {m.count} {m.count === 1 ? 'txn' : 'txns'}
                  </Badge>
                </div>
              </div>
            </div>
            <span className="font-mono font-semibold text-foreground whitespace-nowrap num">
              {formatPaise(m.amountPaise)}
            </span>
          </button>
        ))}
      </CardContent>
    </Card>
  );
}
