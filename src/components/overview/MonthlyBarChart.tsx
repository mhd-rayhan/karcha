import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatPaise } from '@/lib/money';
import { drillDownToTransactions } from '@/store';
import { monthlyChartData } from '@/store/selectors';

// Preact compatibility wrappers for Recharts components
const ResponsiveContainerComp = ResponsiveContainer as any;
const BarChartComp = BarChart as any;
const CartesianGridComp = CartesianGrid as any;
const XAxisComp = XAxis as any;
const YAxisComp = YAxis as any;
const TooltipComp = Tooltip as any;
const LegendComp = Legend as any;
const BarComp = Bar as any;

function getMonthBounds(monthKey: string): { start: string; end: string } {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${monthKey}-01`,
    end: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function MonthlyBarChart() {
  const data = monthlyChartData.value;

  if (data.length === 0) {
    return (
      <Card className="h-64 flex items-center justify-center p-6 text-xs text-muted-foreground">
        No monthly cash flow data for the selected filter.
      </Card>
    );
  }

  const formatRupeesK = (val: number) => {
    if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
    if (val >= 1000) return `₹${(val / 1000).toFixed(0)}k`;
    return `₹${val}`;
  };

  const handleBarClick = (entry: any, direction: 'in' | 'out') => {
    const monthKey = entry?.monthKey || entry?.payload?.monthKey;
    if (!monthKey) return;
    const { start, end } = getMonthBounds(monthKey);
    drillDownToTransactions({
      direction,
      dateStart: start,
      dateEnd: end,
    });
  };

  return (
    <Card className="border-border">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-foreground">
          Monthly Cash Flow (Inflow vs Outflow)
        </CardTitle>
        <p className="text-[11px] text-muted-foreground">
          Click any bar to drill down into that month&apos;s transactions
        </p>
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full">
          <ResponsiveContainerComp width="100%" height="100%">
            <BarChartComp data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGridComp
                strokeDasharray="3 3"
                vertical={false}
                stroke="hsl(var(--border))"
              />
              <XAxisComp
                dataKey="name"
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxisComp
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatRupeesK}
              />
              <TooltipComp
                cursor={{ fill: 'hsl(var(--muted) / 0.5)' }}
                content={({ active, payload, label }: any) => {
                  if (active && payload?.length) {
                    const row = payload[0]?.payload;
                    return (
                      <div className="rounded-lg border border-border bg-card p-3 shadow-md text-xs space-y-1">
                        <div className="font-semibold text-foreground">{label}</div>
                        <div className="text-emerald-600 dark:text-emerald-400 font-mono num">
                          Inflow: {formatPaise(row.incomePaise)}
                        </div>
                        <div className="text-rose-600 dark:text-rose-400 font-mono num">
                          Outflow: {formatPaise(row.expensePaise)}
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <LegendComp
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }}
              />
              <BarComp
                dataKey="income"
                name="Inflow"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                className="cursor-pointer"
                onClick={(entry: any) => handleBarClick(entry, 'in')}
              />
              <BarComp
                dataKey="expense"
                name="Outflow"
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                className="cursor-pointer"
                onClick={(entry: any) => handleBarClick(entry, 'out')}
              />
            </BarChartComp>
          </ResponsiveContainerComp>
        </div>
      </CardContent>
    </Card>
  );
}
