import { computed } from '@preact/signals';
import categoriesJson from '@/data/categories.json';
import { formatDisplayDate } from '@/lib/dates';
import { paiseToRupees } from '@/lib/money';
import {
  getCanonicalMerchant,
  resolveCounterpartyBank,
  resolveUpiApp,
} from '@/pipeline/categorise/merchant';
import { getDaysDifference } from '@/pipeline/transfers/matcher';
import type { IsoDate, Paise } from '@/types/brands';
import type { Txn } from '@/types/models';
import {
  accounts,
  filterAccountId,
  filterCategory,
  filterDateEnd,
  filterDatePreset,
  filterDateStart,
  filterDirection,
  filterFlag,
  groupByField,
  searchQuery,
  selectedStatementId,
  settings,
  sortAsc,
  sortField,
  statements,
  txns,
} from './index';

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getAccountDisplayName(accountId: string): string {
  const acc = accounts.value.find((a) => a.id === accountId);
  if (!acc) return accountId;
  return acc.label ? acc.label : `${acc.bank} ••${acc.last4}`;
}

// Effective date bounds derived from active preset + anchor date
export const activeDateBounds = computed<{ start: string | null; end: string | null }>(() => {
  const preset = filterDatePreset.value;
  if (preset === 'all') return { start: null, end: null };
  if (preset === 'custom') {
    return {
      start: filterDateStart.value || null,
      end: filterDateEnd.value || null,
    };
  }

  // Anchor relative presets to latest transaction date in dataset so historical statements slice cleanly
  let maxDate = '';
  for (const t of txns.value) {
    if (t.date > maxDate) maxDate = t.date;
  }
  if (!maxDate) return { start: null, end: null };

  const daysBack = preset === '30d' ? 30 : preset === '3m' ? 92 : 183;
  return {
    start: shiftIsoDate(maxDate, -daysBack),
    end: maxDate,
  };
});

// Scoped transactions by Account + Date Range (shared across Overview & Intelligence)
export const scopedTxns = computed<Txn[]>(() => {
  const accFilter = filterAccountId.value;
  const { start, end } = activeDateBounds.value;

  return txns.value.filter((t) => {
    if (accFilter !== 'all' && t.accountId !== accFilter) return false;
    if (start && t.date < start) return false;
    if (end && t.date > end) return false;
    return true;
  });
});

// 1. Current Statement
export const currentStatement = computed(() => {
  if (!selectedStatementId.value) return statements.value[0] || null;
  return (
    statements.value.find((s) => s.id === selectedStatementId.value) || statements.value[0] || null
  );
});

// 2. Filtered & Sorted Transactions
export const filteredTxns = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  const catFilter = filterCategory.value;
  const dirFilter = filterDirection.value;
  const flagFilter = filterFlag.value;
  const hideIgnored = settings.value.hideIgnoredRows;

  let list = scopedTxns.value.filter((t) => {
    if (hideIgnored && t.flags.includes('ignored')) return false;
    if (
      catFilter !== 'all' &&
      t.category !== catFilter &&
      !t.category.startsWith(`${catFilter}:`)
    ) {
      return false;
    }
    if (dirFilter === 'in' && t.amount <= 0) return false;
    if (dirFilter === 'out' && t.amount >= 0) return false;
    if (flagFilter !== 'all') {
      if (flagFilter === 'fee') {
        if (!t.flags.includes('fee') && !t.category.startsWith('fees:')) return false;
      } else if (!t.flags.includes(flagFilter)) {
        return false;
      }
    }

    if (query) {
      const matchNarration = t.narration.toLowerCase().includes(query);
      const matchMerchant = t.merchant?.toLowerCase().includes(query);
      const matchRef = t.ref?.toLowerCase().includes(query);
      const matchCategory = t.category.toLowerCase().includes(query);
      if (!matchNarration && !matchMerchant && !matchRef && !matchCategory) return false;
    }
    return true;
  });

  const field = sortField.value;
  const asc = sortAsc.value;

  list = [...list].sort((a, b) => {
    let cmp = 0;
    if (field === 'date') cmp = a.date.localeCompare(b.date);
    else if (field === 'amount') cmp = a.amount - b.amount;
    else if (field === 'merchant') cmp = (a.merchant || '').localeCompare(b.merchant || '');
    return asc ? cmp : -cmp;
  });

  return list;
});

// 3. Money In, Money Out, Net Savings (Excluding transfers and ignored rows)
export const financialSummary = computed(() => {
  let moneyInPaise = 0 as Paise;
  let moneyOutPaise = 0 as Paise;
  let activeCount = 0;
  let transferCount = 0;

  for (const t of scopedTxns.value) {
    if (t.flags.includes('ignored')) continue;
    if (t.flags.includes('transfer')) {
      transferCount++;
      continue;
    }

    activeCount++;
    if (t.amount > 0) {
      moneyInPaise = (moneyInPaise + t.amount) as Paise;
    } else {
      moneyOutPaise = (moneyOutPaise + Math.abs(t.amount)) as Paise;
    }
  }

  const netSavingsPaise = (moneyInPaise - moneyOutPaise) as Paise;
  const savingsRatePct =
    moneyInPaise > 0 ? Math.round(((moneyInPaise - moneyOutPaise) / moneyInPaise) * 1000) / 10 : 0;

  return {
    moneyInPaise,
    moneyOutPaise,
    netSavingsPaise,
    savingsRatePct,
    activeCount,
    transferCount,
    moneyInRupees: paiseToRupees(moneyInPaise),
    moneyOutRupees: paiseToRupees(moneyOutPaise),
    netSavingsRupees: paiseToRupees(netSavingsPaise),
  };
});

// 4. Monthly Inflow vs Outflow for Recharts
export const monthlyChartData = computed(() => {
  const monthMap = new Map<string, { incomePaise: number; expensePaise: number }>();

  for (const t of scopedTxns.value) {
    if (t.flags.includes('ignored') || t.flags.includes('transfer')) continue;

    const month = t.date.substring(0, 7); // YYYY-MM
    const current = monthMap.get(month) || { incomePaise: 0, expensePaise: 0 };

    if (t.amount > 0) {
      current.incomePaise += t.amount;
    } else {
      current.expensePaise += Math.abs(t.amount);
    }
    monthMap.set(month, current);
  }

  const months = Array.from(monthMap.keys()).sort();
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  return months.map((m) => {
    const val = monthMap.get(m)!;
    const [year, monthNum] = m.split('-');
    const label = `${monthNames[Number(monthNum) - 1]} '${year.slice(2)}`;
    return {
      monthKey: m,
      name: label,
      income: Number((val.incomePaise / 100).toFixed(2)),
      expense: Number((val.expensePaise / 100).toFixed(2)),
      incomePaise: val.incomePaise as Paise,
      expensePaise: val.expensePaise as Paise,
    };
  });
});

// 5. Category Breakdown (Expenses only)
export const categorySpendData = computed(() => {
  const catMap = new Map<string, { amountPaise: number; count: number }>();
  let totalExpensePaise = 0;

  for (const t of scopedTxns.value) {
    if (t.flags.includes('ignored') || t.flags.includes('transfer') || t.amount >= 0) continue;

    const parentCat = t.category.split(':')[0];
    const absAmt = Math.abs(t.amount);
    const curr = catMap.get(parentCat) || { amountPaise: 0, count: 0 };
    curr.amountPaise += absAmt;
    curr.count += 1;
    catMap.set(parentCat, curr);
    totalExpensePaise += absAmt;
  }

  const result = [];
  for (const [catId, data] of catMap.entries()) {
    const catDef = categoriesJson.find((c) => c.id === catId);
    result.push({
      id: catId,
      name: catDef?.name || catId,
      count: data.count,
      amountPaise: data.amountPaise as Paise,
      amountRupees: Number((data.amountPaise / 100).toFixed(2)),
      percentage: totalExpensePaise > 0 ? (data.amountPaise / totalExpensePaise) * 100 : 0,
      color: catDef?.color || '#94a3b8',
    });
  }

  return result.sort((a, b) => b.amountRupees - a.amountRupees);
});

// 6. Top Merchants
export const topMerchantsData = computed(() => {
  const merchantMap = new Map<string, { totalPaise: number; count: number }>();

  for (const t of scopedTxns.value) {
    if (t.flags.includes('ignored') || t.flags.includes('transfer') || t.amount >= 0) continue;

    const name = t.merchant || 'Unknown Merchant';
    const current = merchantMap.get(name) || { totalPaise: 0, count: 0 };
    current.totalPaise += Math.abs(t.amount);
    current.count += 1;
    merchantMap.set(name, current);
  }

  return Array.from(merchantMap.entries())
    .map(([merchant, data]) => ({
      merchant,
      amountPaise: data.totalPaise as Paise,
      amountRupees: Number((data.totalPaise / 100).toFixed(2)),
      count: data.count,
    }))
    .sort((a, b) => b.amountRupees - a.amountRupees)
    .slice(0, 10);
});

export interface RecurringSubscription {
  merchant: string;
  cadence: 'Weekly' | 'Biweekly' | 'Monthly' | 'Quarterly' | 'Annual';
  avgAmountPaise: Paise;
  count: number;
  medianGapDays: number;
  nextExpectedDate: IsoDate;
  txns: Txn[];
}

/**
 * Pure helper to detect recurring subscriptions with genuine temporal interval verification
 * (eliminates false positives from multiple same-day or same-week retail purchases).
 */
export function detectRecurringSubscriptions(inputTxns: Txn[]): RecurringSubscription[] {
  const groups = new Map<string, Txn[]>();
  for (const t of inputTxns) {
    if (
      t.amount >= 0 ||
      t.flags.includes('ignored') ||
      t.flags.includes('transfer') ||
      !t.merchant
    ) {
      continue;
    }
    const list = groups.get(t.merchant) || [];
    list.push(t);
    groups.set(t.merchant, list);
  }

  const results: RecurringSubscription[] = [];

  for (const [merchant, items] of groups.entries()) {
    if (items.length < 2) continue;

    // Sort chronologically
    const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));

    // Must span distinct calendar dates
    const gaps: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      gaps.push(getDaysDifference(sorted[i - 1].date, sorted[i].date));
    }

    // Reject bursts on identical or consecutive days
    const nonZeroGaps = gaps.filter((g) => g >= 5);
    if (nonZeroGaps.length === 0) continue;

    const sortedGaps = [...gaps].sort((a, b) => a - b);
    const mid = Math.floor(sortedGaps.length / 2);
    const medianGap =
      sortedGaps.length % 2 !== 0
        ? sortedGaps[mid]
        : Math.round((sortedGaps[mid - 1] + sortedGaps[mid]) / 2);

    let cadence: RecurringSubscription['cadence'] | null = null;
    let cadenceStepDays = 30;
    if (medianGap >= 24 && medianGap <= 36 && sorted.length >= 2) {
      cadence = 'Monthly';
      cadenceStepDays = 30;
    } else if (medianGap >= 80 && medianGap <= 105 && sorted.length >= 2) {
      cadence = 'Quarterly';
      cadenceStepDays = 90;
    } else if (medianGap >= 350 && medianGap <= 380 && sorted.length >= 2) {
      cadence = 'Annual';
      cadenceStepDays = 365;
    } else if (medianGap >= 12 && medianGap <= 16 && sorted.length >= 3) {
      cadence = 'Biweekly';
      cadenceStepDays = 14;
    } else if (medianGap >= 6 && medianGap <= 8 && sorted.length >= 3) {
      cadence = 'Weekly';
      cadenceStepDays = 7;
    }

    if (!cadence) continue;

    // Verify all gaps stay reasonably close to cadence (within ±45% of medianGap)
    const regularCadence = gaps.every(
      (g) => Math.abs(g - medianGap) <= Math.max(6, medianGap * 0.45),
    );
    if (!regularCadence) continue;

    const avgPaise = Math.round(
      sorted.reduce((acc, i) => acc + Math.abs(i.amount), 0) / sorted.length,
    ) as Paise;
    if (avgPaise === 0) continue;

    // Amounts must be consistent within 25% of average (handles minor GST/utility fluctuations)
    const consistentAmount = sorted.every(
      (i) => Math.abs(Math.abs(i.amount) - avgPaise) / avgPaise <= 0.25,
    );
    if (!consistentAmount) continue;

    const lastDate = sorted[sorted.length - 1].date;
    const nextExpectedDate = shiftIsoDate(lastDate, cadenceStepDays) as IsoDate;

    results.push({
      merchant,
      cadence,
      avgAmountPaise: avgPaise,
      count: sorted.length,
      medianGapDays: medianGap,
      nextExpectedDate,
      txns: sorted,
    });
  }

  return results.sort((a, b) => b.avgAmountPaise - a.avgAmountPaise);
}

// 7. Recurring Subscriptions
export const recurringTxnsData = computed(() => detectRecurringSubscriptions(scopedTxns.value));

// 8. Fees & Bank Charges
export const feeTxnsData = computed(() => {
  return scopedTxns.value.filter(
    (t) =>
      !t.flags.includes('ignored') && (t.flags.includes('fee') || t.category.startsWith('fees:')),
  );
});

// 9. Unusual Transactions (> multiplier x median and > ₹1,000 floor, excluding transfers & ignored)
export const unusualTxnsData = computed(() => {
  const spends = scopedTxns.value.filter(
    (t) => t.amount < 0 && !t.flags.includes('ignored') && !t.flags.includes('transfer'),
  );
  if (spends.length < 5) return [];

  const amounts = spends.map((t) => Math.abs(t.amount)).sort((a, b) => a - b);
  const mid = Math.floor(amounts.length / 2);
  const medianPaise =
    amounts.length % 2 !== 0 ? amounts[mid] : (amounts[mid - 1] + amounts[mid]) / 2;

  const floorPaise = 1000 * 100; // ₹1,000 floor
  const thresholdPaise = Math.max(medianPaise * settings.value.unusualMultiplier, floorPaise);

  return spends
    .filter((t) => Math.abs(t.amount) > thresholdPaise)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
});

// 10. Grouped Transactions Selector
export interface TxnGroup {
  key: string;
  label: string;
  sublabel?: string;
  txns: Txn[];
  totalIn: Paise;
  totalOut: Paise;
  net: Paise;
}

export const groupedTxns = computed<TxnGroup[]>(() => {
  const list = filteredTxns.value;
  const field = groupByField.value;

  if (field === 'none' || list.length === 0) {
    return [];
  }

  const map = new Map<string, { label: string; sublabel?: string; txns: Txn[] }>();
  const accountMap = new Map(
    accounts.value.map((a) => [a.id, a.label ? a.label : `${a.bank} ••${a.last4}`]),
  );
  const statementMap = new Map(statements.value.map((s) => [s.id, s]));
  const categoryMap = new Map(categoriesJson.map((c) => [c.id, c.name]));

  for (const t of list) {
    let key = '';
    let label = '';
    let sublabel: string | undefined;

    switch (field) {
      case 'date': {
        key = t.date;
        label = formatDisplayDate(t.date);
        break;
      }
      case 'month': {
        key = t.date.substring(0, 7);
        const [year, month] = key.split('-');
        const monthNames = [
          'January',
          'February',
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ];
        const mIdx = Number.parseInt(month, 10) - 1;
        label = `${monthNames[mIdx] || month} ${year}`;
        break;
      }
      case 'category': {
        key = t.category;
        label = categoryMap.get(t.category) || t.category;
        if (t.category.includes(':')) {
          const parentKey = t.category.split(':')[0];
          sublabel = categoryMap.get(parentKey);
        }
        break;
      }
      case 'account': {
        key = t.accountId;
        label = accountMap.get(t.accountId) || t.accountId;
        break;
      }
      case 'merchant': {
        const canonical = t.merchant || getCanonicalMerchant(t.narration).merchantName;
        key = canonical || 'Other Payee';
        label = key;
        break;
      }
      case 'upi_app': {
        const app = resolveUpiApp(t.narration, t.ref, t.channel);
        key = app;
        label = app;
        break;
      }
      case 'counterparty_bank': {
        const bank = resolveCounterpartyBank(t.narration);
        key = bank;
        label = bank;
        break;
      }
      case 'statement': {
        key = t.statementId;
        const stmt = statementMap.get(t.statementId);
        if (stmt) {
          const accName = accountMap.get(stmt.accountId) || stmt.accountId;
          label = `${accName} · ${formatDisplayDate(stmt.periodStart)} – ${formatDisplayDate(stmt.periodEnd)}`;
          sublabel = stmt.parser.id;
        } else {
          label = `Statement Batch (${t.statementId.substring(0, 16)})`;
        }
        break;
      }
    }

    if (!map.has(key)) {
      map.set(key, { label, sublabel, txns: [] });
    }
    map.get(key)!.txns.push(t);
  }

  const groups: TxnGroup[] = [];

  for (const [key, val] of map.entries()) {
    let totalIn = 0 as Paise;
    let totalOut = 0 as Paise;

    for (const t of val.txns) {
      if (t.flags.includes('ignored')) continue;
      if (t.amount > 0) {
        totalIn = (totalIn + t.amount) as Paise;
      } else {
        totalOut = (totalOut + Math.abs(t.amount)) as Paise;
      }
    }

    const net = (totalIn - totalOut) as Paise;

    groups.push({
      key,
      label: val.label,
      sublabel: val.sublabel,
      txns: val.txns,
      totalIn,
      totalOut,
      net,
    });
  }

  if (field === 'date' || field === 'month') {
    groups.sort((a, b) => b.key.localeCompare(a.key));
  } else if (field === 'category' || field === 'merchant') {
    groups.sort((a, b) => b.totalOut - a.totalOut);
  } else if (field === 'upi_app' || field === 'counterparty_bank') {
    groups.sort((a, b) => b.txns.length - a.txns.length);
  } else {
    groups.sort((a, b) => a.label.localeCompare(b.label));
  }

  return groups;
});
