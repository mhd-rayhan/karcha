import { signal } from '@preact/signals';
import { categoriseTxn } from '@/pipeline/categorise/categoriser';
import { mergeTransactionsWithStats } from '@/pipeline/dedup/dedup';
import { detectTransfers } from '@/pipeline/transfers/matcher';
import { validateStatement } from '@/pipeline/validate/validators';
import type {
  Account,
  CategoryId,
  IssueCode,
  Rule,
  Settings,
  Statement,
  Txn,
  TxnFlag,
} from '@/types/models';
import { clearDB, hydrateSettings, saveToDB } from './persistence';

export type AppTab =
  | 'import'
  | 'overview'
  | 'transactions'
  | 'review'
  | 'intelligence'
  | 'settings';

export type DateRangePreset = 'all' | '30d' | '3m' | '6m' | 'custom';

export type GroupByField =
  | 'none'
  | 'date'
  | 'month'
  | 'category'
  | 'account'
  | 'merchant'
  | 'upi_app'
  | 'counterparty_bank'
  | 'statement';

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'warn';
}

export interface AddStatementSummary {
  mergedExisting: boolean;
  addedCount: number;
  dedupedCount: number;
  preservedManualEdits: number;
  statementId: string;
}

function readInitialTheme(): Settings['theme'] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = window.localStorage.getItem('kharcha_theme');
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        return stored;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

// Core State Signals
export const accounts = signal<Account[]>([]);
export const statements = signal<Statement[]>([]);
export const txns = signal<Txn[]>([]);
export const rules = signal<Rule[]>([]);
export const settings = signal<Settings>({
  persistence: 'session',
  theme: readInitialTheme(),
  hideIgnoredRows: false,
  unusualMultiplier: 3,
});

// UI State Signals
export const activeTab = signal<AppTab>('import');
export const selectedStatementId = signal<string | null>(null);
export const searchQuery = signal<string>('');
export const filterAccountId = signal<string | 'all'>('all');
export const filterCategory = signal<CategoryId | 'all'>('all');
export const filterDirection = signal<'all' | 'in' | 'out'>('all');
export const filterFlag = signal<'all' | TxnFlag>('all');
export const filterDatePreset = signal<DateRangePreset>('all');
export const filterDateStart = signal<string>('');
export const filterDateEnd = signal<string>('');
export const groupByField = signal<GroupByField>('none');
export const sortField = signal<'date' | 'amount' | 'merchant'>('date');
export const sortAsc = signal<boolean>(false);
export const hasUnsavedData = signal<boolean>(false);
export const toastNotice = signal<ToastNotice | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export function showToast(message: string, tone: ToastNotice['tone'] = 'default') {
  if (toastTimer) {
    clearTimeout(toastTimer);
  }
  toastNotice.value = { id: Date.now(), message, tone };
  toastTimer = setTimeout(() => {
    toastNotice.value = null;
  }, 3500);
}

const PARSER_ONLY_ISSUE_CODES = new Set<IssueCode>(['NO_TEXT', 'LAYOUT_UNKNOWN', 'LAYOUT_DRIFT']);

function persistIfEnabled() {
  if (settings.value.persistence === 'device') {
    saveToDB();
  }
}

/**
 * Re-validates a statement's tie-out and balance chain live after any manual edit or flag toggle.
 */
export function revalidateStatement(statementId: string) {
  const targetStmt = statements.value.find((s) => s.id === statementId);
  if (!targetStmt) return;

  const stmtTxns = txns.value.filter((t) => t.statementId === statementId);
  const preservedParserIssues = targetStmt.issues.filter((i) =>
    PARSER_ONLY_ISSUE_CODES.has(i.code),
  );
  const validation = validateStatement({
    statement: targetStmt,
    txns: stmtTxns,
  });

  statements.value = statements.value.map((s) =>
    s.id === statementId
      ? {
          ...s,
          verification: validation.verification,
          issues: [...preservedParserIssues, ...validation.issues],
        }
      : s,
  );
}

/**
 * Symmetrically reconciles cross-account self-transfer flags across all transactions in store.
 */
export function resyncTransfers() {
  const current = txns.value;
  const matches = detectTransfers(current);
  const matchedIds = new Set<string>();
  for (const m of matches) {
    if (m.score >= 0.7) {
      matchedIds.add(m.debitTxnId);
      matchedIds.add(m.creditTxnId);
    }
  }

  let changed = false;
  const updated = current.map((t) => {
    const isMatched = matchedIds.has(t.id);
    const hasTransferFlag = t.flags.includes('transfer');

    if (isMatched && !hasTransferFlag) {
      changed = true;
      return {
        ...t,
        flags: [...t.flags, 'transfer' as TxnFlag],
        category: t.categorySource === 'manual' ? t.category : ('transfers:self' as CategoryId),
        categorySource: t.categorySource === 'manual' ? t.categorySource : ('bundled' as const),
      };
    }

    // If a paired statement was deleted and this auto-tagged transfer no longer has a counterpart
    if (!isMatched && hasTransferFlag && t.categorySource !== 'manual') {
      changed = true;
      const recat = categoriseTxn(t.narration, t.amount, rules.value);
      return {
        ...t,
        flags: t.flags.filter((f) => f !== 'transfer'),
        category: recat.category,
        categoryRuleId: recat.categoryRuleId,
        categorySource: recat.categorySource,
      };
    }

    return t;
  });

  if (changed) {
    txns.value = updated;
  }
}

// Actions
export function addStatementData(
  newAccount: Account,
  newStatement: Statement,
  newTxns: Txn[],
  options: { autoNavigate?: boolean; matchedExistingTransferIds?: string[] } = {},
): AddStatementSummary {
  const { autoNavigate = true, matchedExistingTransferIds = [] } = options;

  // 1. Account (preserve existing user nickname if already known)
  const existingAcc = accounts.value.find((a) => a.id === newAccount.id);
  if (!existingAcc) {
    accounts.value = [...accounts.value, newAccount];
  }

  // 2. Detect existing matching statement by deterministic ID or (accountId + exact billing period)
  const existingStmt = statements.value.find(
    (s) =>
      s.id === newStatement.id ||
      (s.accountId === newStatement.accountId &&
        s.periodStart === newStatement.periodStart &&
        s.periodEnd === newStatement.periodEnd),
  );
  const canonicalStatementId = existingStmt ? existingStmt.id : newStatement.id;
  const mergedExisting = Boolean(existingStmt);

  const normalizedStatement: Statement = {
    ...newStatement,
    id: canonicalStatementId,
    importedAt: Date.now(),
  };

  if (existingStmt) {
    statements.value = statements.value.map((s) =>
      s.id === canonicalStatementId ? normalizedStatement : s,
    );
  } else {
    statements.value = [...statements.value, normalizedStatement];
  }

  // Rebind newly parsed transactions to the canonical statement ID
  const reboundNewTxns = newTxns.map((t) =>
    t.statementId === canonicalStatementId ? t : { ...t, statementId: canonicalStatementId },
  );

  // 3. Merge Transactions (preserves manual edits & flags on idempotent re-imports)
  const mergeStats = mergeTransactionsWithStats(txns.value, reboundNewTxns, canonicalStatementId);

  // Apply symmetric transfer flags for any existing transactions matched by this import
  if (matchedExistingTransferIds.length > 0) {
    const matchedSet = new Set(matchedExistingTransferIds);
    txns.value = mergeStats.merged.map((t) => {
      if (!matchedSet.has(t.id)) return t;
      const flags = t.flags.includes('transfer') ? t.flags : [...t.flags, 'transfer' as TxnFlag];
      return {
        ...t,
        flags,
        category: t.categorySource === 'manual' ? t.category : ('transfers:self' as CategoryId),
        categorySource: t.categorySource === 'manual' ? t.categorySource : ('bundled' as const),
      };
    });
  } else {
    txns.value = mergeStats.merged;
  }

  // Revalidate canonical statement so preserved ignored/edited rows stay accurately reflected
  revalidateStatement(canonicalStatementId);

  // Ensure full symmetry across all accounts
  resyncTransfers();

  hasUnsavedData.value = true;
  selectedStatementId.value = canonicalStatementId;

  // Auto-switch tab if requested
  if (autoNavigate) {
    const latestStmt =
      statements.value.find((s) => s.id === canonicalStatementId) || normalizedStatement;
    if (
      latestStmt.issues.some((i) => i.severity === 'error') ||
      latestStmt.verification === 'needs-review'
    ) {
      activeTab.value = 'review';
    } else {
      activeTab.value = 'overview';
    }
  }

  persistIfEnabled();

  return {
    mergedExisting,
    addedCount: mergeStats.addedCount,
    dedupedCount: mergeStats.dedupedCount,
    preservedManualEdits: mergeStats.preservedManualEdits,
    statementId: canonicalStatementId,
  };
}

export function updateTxn(txnId: string, updates: Partial<Txn>, applyToSimilar = false) {
  const current = txns.value.find((t) => t.id === txnId);
  if (!current) return;

  const targetCategory = updates.category;
  const rawMatchMerchant = (updates.merchant ?? current.merchant ?? '').trim();
  const normMatchMerchant = rawMatchMerchant.toLowerCase();

  // If user changed category and asked to apply to similar, create a learned rule for non-empty merchant
  if (targetCategory && applyToSimilar && rawMatchMerchant) {
    const exists = rules.value.some(
      (r) =>
        r.priority === 'learned' &&
        r.pattern.trim().toLowerCase() === normMatchMerchant &&
        r.targetCategory === targetCategory,
    );
    if (!exists) {
      const newRule: Rule = {
        id: `learned-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pattern: rawMatchMerchant,
        type: 'merchant',
        targetCategory,
        priority: 'learned',
        createdAt: Date.now(),
      };
      rules.value = [newRule, ...rules.value];
    }
  }

  txns.value = txns.value.map((t) => {
    if (t.id === txnId) {
      return { ...t, ...updates };
    }
    // Strictly match non-empty normalized merchant (never match undefined === undefined)
    if (
      applyToSimilar &&
      targetCategory &&
      normMatchMerchant.length > 0 &&
      t.merchant &&
      t.merchant.trim().toLowerCase() === normMatchMerchant
    ) {
      return { ...t, category: targetCategory, categorySource: 'learned' };
    }
    return t;
  });

  // Live re-validation when amount, date, or flags changed
  if (updates.amount !== undefined || updates.date !== undefined || updates.flags !== undefined) {
    revalidateStatement(current.statementId);
    resyncTransfers();
  }

  hasUnsavedData.value = true;
  persistIfEnabled();
}

export function toggleTxnFlag(txnId: string, flag: TxnFlag) {
  const current = txns.value.find((t) => t.id === txnId);
  if (!current) return;

  txns.value = txns.value.map((t) => {
    if (t.id !== txnId) return t;
    const has = t.flags.includes(flag);
    const flags = has ? t.flags.filter((f) => f !== flag) : [...t.flags, flag];
    return { ...t, flags };
  });

  if (flag === 'ignored') {
    revalidateStatement(current.statementId);
    resyncTransfers();
  }

  hasUnsavedData.value = true;
  persistIfEnabled();
}

export function updateAccountLabel(accountId: string, label: string) {
  const trimmed = label.trim();
  accounts.value = accounts.value.map((a) =>
    a.id === accountId ? { ...a, label: trimmed || undefined } : a,
  );
  hasUnsavedData.value = true;
  persistIfEnabled();
}

export function addRule(input: {
  pattern: string;
  type: Rule['type'];
  targetCategory: CategoryId;
  priority?: Rule['priority'];
}): Rule | null {
  const pattern = input.pattern.trim();
  if (!pattern) return null;

  const rule: Rule = {
    id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    pattern,
    type: input.type,
    targetCategory: input.targetCategory,
    priority: input.priority ?? 'user',
    createdAt: Date.now(),
  };

  rules.value = [rule, ...rules.value];
  hasUnsavedData.value = true;
  persistIfEnabled();
  return rule;
}

export function deleteRule(ruleId: string) {
  rules.value = rules.value.filter((r) => r.id !== ruleId);
  hasUnsavedData.value = true;
  persistIfEnabled();
}

export function reapplyAllRules(includeManual = false): number {
  let updatedCount = 0;
  const activeRules = rules.value;

  txns.value = txns.value.map((t) => {
    if (!includeManual && t.categorySource === 'manual') return t;
    if (t.flags.includes('transfer')) return t;

    const result = categoriseTxn(t.narration, t.amount, activeRules);
    const preservedFlags = Array.from(new Set([...t.flags, ...result.flags]));

    if (
      result.category !== t.category ||
      result.categorySource !== t.categorySource ||
      result.categoryRuleId !== t.categoryRuleId
    ) {
      updatedCount++;
    }

    return {
      ...t,
      category: result.category,
      categoryRuleId: result.categoryRuleId,
      categorySource: result.categorySource,
      merchant: t.merchant || result.merchant,
      channel: t.channel || result.channel,
      flags: preservedFlags,
    };
  });

  hasUnsavedData.value = true;
  persistIfEnabled();
  return updatedCount;
}

/**
 * Restores a validated local JSON workspace backup into memory (and IndexedDB if enabled).
 */
export function restoreWorkspaceState(payload: {
  accounts: Account[];
  statements: Statement[];
  txns: Txn[];
  rules: Rule[];
  settings?: Partial<Settings>;
}) {
  accounts.value = payload.accounts;
  statements.value = payload.statements;
  txns.value = payload.txns;
  rules.value = payload.rules;

  if (payload.settings) {
    // Keep current device persistence choice so importing a backup never unexpectedly toggles IndexedDB on
    const next = hydrateSettings({
      ...settings.value,
      ...payload.settings,
      persistence: settings.value.persistence,
    });
    settings.value = next;
  }

  for (const stmt of statements.value) {
    revalidateStatement(stmt.id);
  }
  resyncTransfers();

  selectedStatementId.value = statements.value[0]?.id || null;
  resetTransactionFilters();
  hasUnsavedData.value = statements.value.length > 0 || rules.value.length > 0;
  persistIfEnabled();
}

/**
 * Merges deduplicated rules from an imported JSON rules pack and reapplies them across non-manual rows.
 */
export function importRulesPack(incomingRules: Rule[]): {
  addedRules: number;
  updatedTxns: number;
} {
  const existingKeys = new Set(
    rules.value.map((r) => `${r.type}|${r.pattern.trim().toLowerCase()}|${r.targetCategory}`),
  );

  const toAdd: Rule[] = [];
  for (const r of incomingRules) {
    const key = `${r.type}|${r.pattern.trim().toLowerCase()}|${r.targetCategory}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      toAdd.push(r);
    }
  }

  if (toAdd.length > 0) {
    rules.value = [...toAdd, ...rules.value];
  }

  const updatedTxns = txns.value.length > 0 ? reapplyAllRules(false) : 0;
  hasUnsavedData.value = true;
  persistIfEnabled();

  return { addedRules: toAdd.length, updatedTxns };
}

export async function updateSettings(patch: Partial<Settings>) {
  const prevPersistence = settings.value.persistence;
  const nextSettings = hydrateSettings({ ...settings.value, ...patch });
  settings.value = nextSettings;

  if (nextSettings.persistence === 'device') {
    await saveToDB();
  } else if (prevPersistence === 'device' && nextSettings.persistence === 'session') {
    // Privacy invariant: immediately wipe IndexedDB when switching off device persistence
    await clearDB();
  }
}

export function deleteStatement(statementId: string) {
  statements.value = statements.value.filter((s) => s.id !== statementId);
  txns.value = txns.value.filter((t) => t.statementId !== statementId);

  // Remove orphaned accounts that no longer have any statements or transactions
  const remainingAccountIds = new Set([
    ...statements.value.map((s) => s.accountId),
    ...txns.value.map((t) => t.accountId),
  ]);
  accounts.value = accounts.value.filter((a) => remainingAccountIds.has(a.id));

  // Reset account filter if deleted account was selected
  if (filterAccountId.value !== 'all' && !remainingAccountIds.has(filterAccountId.value)) {
    filterAccountId.value = 'all';
  }

  // Re-evaluate transfers so unlinked legs are restored
  resyncTransfers();

  if (selectedStatementId.value === statementId) {
    selectedStatementId.value = statements.value[0]?.id || null;
  }
  if (statements.value.length === 0) {
    hasUnsavedData.value = false;
    activeTab.value = 'import';
  }

  persistIfEnabled();
}

export function clearAllData() {
  accounts.value = [];
  statements.value = [];
  txns.value = [];
  rules.value = [];
  hasUnsavedData.value = false;
  selectedStatementId.value = null;
  resetTransactionFilters();
  activeTab.value = 'import';
  clearDB();
}

export function resetTransactionFilters() {
  searchQuery.value = '';
  filterAccountId.value = 'all';
  filterCategory.value = 'all';
  filterDirection.value = 'all';
  filterFlag.value = 'all';
  filterDatePreset.value = 'all';
  filterDateStart.value = '';
  filterDateEnd.value = '';
  groupByField.value = 'none';
}

export function drillDownToTransactions(filters: {
  category?: CategoryId | 'all';
  search?: string;
  direction?: 'all' | 'in' | 'out';
  flag?: 'all' | TxnFlag;
  dateStart?: string;
  dateEnd?: string;
  groupBy?: GroupByField;
}) {
  searchQuery.value = filters.search ?? '';
  filterCategory.value = filters.category ?? 'all';
  filterDirection.value = filters.direction ?? 'all';
  filterFlag.value = filters.flag ?? 'all';
  if (filters.dateStart || filters.dateEnd) {
    filterDatePreset.value = 'custom';
    filterDateStart.value = filters.dateStart ?? '';
    filterDateEnd.value = filters.dateEnd ?? '';
  }
  groupByField.value = filters.groupBy ?? 'none';
  activeTab.value = 'transactions';
}
