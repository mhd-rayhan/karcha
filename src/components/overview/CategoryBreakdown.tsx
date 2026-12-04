import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatPaise } from '@/lib/money';
import { drillDownToTransactions } from '@/store';
import { categorySpendData } from '@/store/selectors';
import type { CategoryId } from '@/types/brands';

export function CategoryBreakdown() {
  const categories = categorySpendData.value;

  if (categories.length === 0) {
    return (
      <Card className="p-6 text-xs text-muted-foreground text-center">
        No expense category data for the selected filter.
      </Card>
    );
  }

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold text-foreground">
          Spending by Category
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {categories.slice(0, 8).map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() =>
              drillDownToTransactions({
                category: cat.id as CategoryId,
                direction: 'out',
              })
            }
            className="w-full text-left rounded-md px-2 py-1.5 hover:bg-muted/50 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex items-center space-x-2">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <span className="font-medium text-foreground truncate">{cat.name}</span>
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                  {cat.count}
                </Badge>
              </div>
              <div className="flex items-center space-x-2 font-mono shrink-0 num">
                <span className="text-muted-foreground text-[11px]">
                  {cat.percentage.toFixed(1)}%
                </span>
                <span className="font-semibold text-foreground">
                  {formatPaise(cat.amountPaise)}
                </span>
              </div>
            </div>
            <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(2, cat.percentage))}%`,
                  backgroundColor: cat.color,
                }}
              />
            </div>
          </button>
        ))}
      </CardContent>
    </Card>
  );
}
