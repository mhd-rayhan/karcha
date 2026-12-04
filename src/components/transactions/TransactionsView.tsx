import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateRangeBar } from '@/components/ui/DateRangeBar';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import categoriesJson from '@/data/categories.json';
import { downloadFile, exportTransactionsToCsv, exportTransactionsToJson } from '@/lib/export';
import {
  accounts,
  filterAccountId,
  filterCategory,
  filterDatePreset,
  filterDirection,
  filterFlag,
  type GroupByField,
  groupByField,
  resetTransactionFilters,
  searchQuery,
  showToast,
  sortAsc,
  sortField,
  txns,
} from '@/store';
import { filteredTxns, groupedTxns } from '@/store/selectors';
import type { CategoryId } from '@/types/brands';
import type { TxnFlag } from '@/types/models';
import { GroupedTransactionList } from './GroupedTransactionList';
import { TransactionTable } from './TransactionTable';

export function TransactionsView() {
  const list = filteredTxns.value;
  const groups = groupedTxns.value;

  const hasActiveFilters = Boolean(
    searchQuery.value ||
      filterAccountId.value !== 'all' ||
      filterCategory.value !== 'all' ||
      filterDirection.value !== 'all' ||
      filterFlag.value !== 'all' ||
      filterDatePreset.value !== 'all' ||
      groupByField.value !== 'none',
  );

  const handleExportCsv = () => {
    const accountLabelMap = new Map(
      accounts.value.map((a) => [a.id, a.label ? a.label : `${a.bank} ••${a.last4}`]),
    );
    const csv = exportTransactionsToCsv(list, accountLabelMap);
    downloadFile(csv, `kharcha_export_${Date.now()}.csv`, 'text/csv;charset=utf-8;');
    showToast(`Exported ${list.length} transactions to CSV`, 'success');
  };

  const handleExportJson = () => {
    const json = exportTransactionsToJson(list);
    downloadFile(json, `kharcha_export_${Date.now()}.json`, 'application/json');
    showToast(`Exported ${list.length} transactions to JSON`, 'success');
  };

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 space-y-4">
      {/* Title & Export Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Transactions</h1>
          <p className="text-xs text-muted-foreground mt-0.5 num">
            Showing {list.length} of {txns.value.length} transactions
            {groupByField.value !== 'none' && ` • ${groups.length} groups`}
          </p>
        </div>

        <div className="flex items-center space-x-2 no-print">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={list.length === 0}
          >
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportJson}
            disabled={list.length === 0}
          >
            Export JSON
          </Button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <Card className="p-4 space-y-3 border-border no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          {/* Search query */}
          <div className="sm:col-span-2 lg:col-span-2">
            <Input
              type="search"
              aria-label="Search transactions"
              placeholder="Search narration, merchant, ref, category..."
              value={searchQuery.value}
              onInput={(e: any) => (searchQuery.value = e.target.value)}
              className="text-xs h-9"
            />
          </div>

          {/* Account Filter */}
          <Select
            aria-label="Filter by account"
            value={filterAccountId.value}
            onChange={(e: any) => (filterAccountId.value = e.target.value)}
            className="text-xs h-9"
          >
            <option value="all">All Accounts</option>
            {accounts.value.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.label ? `${acc.label} (••${acc.last4})` : `${acc.bank} ••${acc.last4}`}
              </option>
            ))}
          </Select>

          {/* Category Filter */}
          <Select
            aria-label="Filter by category"
            value={filterCategory.value}
            onChange={(e: any) => (filterCategory.value = e.target.value as CategoryId)}
            className="text-xs h-9"
          >
            <option value="all">All Categories</option>
            {categoriesJson
              .filter((c) => !c.parent)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>

          {/* In / Out Direction */}
          <Select
            aria-label="Filter by direction"
            value={filterDirection.value}
            onChange={(e: any) => (filterDirection.value = e.target.value as any)}
            className="text-xs h-9"
          >
            <option value="all">In &amp; Out</option>
            <option value="out">Money Out (Spend)</option>
            <option value="in">Money In (Income)</option>
          </Select>

          {/* Group By Selector */}
          <Select
            aria-label="Group transactions by"
            value={groupByField.value}
            onChange={(e: any) => (groupByField.value = e.target.value as GroupByField)}
            className="text-xs h-9 font-medium"
          >
            <option value="none">Group: Flat Table</option>
            <option value="date">Group: By Day</option>
            <option value="month">Group: By Month</option>
            <option value="category">Group: By Category</option>
            <option value="account">Group: By Account</option>
            <option value="merchant">Group: By Merchant</option>
            <option value="upi_app">Group: By UPI App / Method</option>
            <option value="counterparty_bank">Group: By Destination Bank</option>
            <option value="statement">Group: By Statement Batch</option>
          </Select>
        </div>

        {/* Date Range + Flags + Sort Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-muted-foreground border-t border-border/50">
          <div className="flex flex-wrap items-center gap-2.5">
            <DateRangeBar />

            <Select
              aria-label="Filter by flag"
              value={filterFlag.value}
              onChange={(e: any) => (filterFlag.value = e.target.value as 'all' | TxnFlag)}
              className="w-36 h-8 text-xs"
            >
              <option value="all">All Flags</option>
              <option value="transfer">Self-Transfers</option>
              <option value="fee">Fees &amp; Charges</option>
              <option value="ignored">Ignored Rows</option>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span>Sort:</span>
            {(['date', 'amount', 'merchant'] as const).map((field) => (
              <button
                key={field}
                type="button"
                onClick={() => {
                  if (sortField.value === field) sortAsc.value = !sortAsc.value;
                  else {
                    sortField.value = field;
                    sortAsc.value = false;
                  }
                }}
                className={`font-medium px-2 py-1 rounded transition-colors cursor-pointer capitalize ${
                  sortField.value === field
                    ? 'bg-secondary text-foreground'
                    : 'hover:text-foreground'
                }`}
              >
                {field} {sortField.value === field ? (sortAsc.value ? '↑' : '↓') : ''}
              </button>
            ))}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetTransactionFilters}
                className="ml-1 text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Transaction Table / Grouped View */}
      {groupByField.value === 'none' ? (
        <TransactionTable txns={list} />
      ) : (
        <GroupedTransactionList key={groupByField.value} groups={groups} />
      )}
    </div>
  );
}
