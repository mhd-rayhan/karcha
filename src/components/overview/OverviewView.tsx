import { Button } from '@/components/ui/Button';
import { DateRangeBar } from '@/components/ui/DateRangeBar';
import { Select } from '@/components/ui/Select';
import { accounts, activeTab, filterAccountId, txns } from '@/store';
import { CategoryBreakdown } from './CategoryBreakdown';
import { MonthlyBarChart } from './MonthlyBarChart';
import { SummaryCards } from './SummaryCards';
import { TopMerchants } from './TopMerchants';

export function OverviewView() {
  if (txns.value.length === 0) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4 text-center space-y-4">
        <h3 className="text-base font-semibold text-foreground">No Statement Data Available</h3>
        <p className="text-xs text-muted-foreground">
          Import a bank or credit card statement to explore cash flow, category breakdowns, and
          merchants.
        </p>
        <Button variant="primary" size="sm" onClick={() => (activeTab.value = 'import')}>
          Import Statements
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Financial Overview</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Cash flow summary, category breakdown, and top payees
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <label htmlFor="overview-account-filter" className="sr-only">
              Filter by account
            </label>
            <Select
              id="overview-account-filter"
              value={filterAccountId.value}
              onChange={(e: any) => (filterAccountId.value = e.target.value)}
              className="w-52 h-8 text-xs"
            >
              <option value="all">All Accounts ({accounts.value.length})</option>
              {accounts.value.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.label
                    ? `${acc.label} (••${acc.last4})`
                    : `${acc.bank} •••• ${acc.last4} (${acc.product})`}
                </option>
              ))}
            </Select>

            <Button variant="outline" size="sm" onClick={() => window.print()}>
              Print Report
            </Button>
          </div>
        </div>

        <DateRangeBar />
      </div>

      {/* Summary KPI Cards */}
      <SummaryCards />

      {/* Monthly Chart */}
      <MonthlyBarChart />

      {/* Categories & Top Merchants Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <CategoryBreakdown />
        <TopMerchants />
      </div>
    </div>
  );
}
