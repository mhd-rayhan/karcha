import { toIsoDate } from '@/lib/dates';
import type {
  Account,
  AccountProduct,
  BankId,
  CategoryId,
  CategorySource,
  IsoDate,
  Issue,
  Paise,
  Rule,
  Settings,
  Statement,
  Txn,
  TxnChannel,
  TxnFlag,
  VerificationState,
} from '@/types/models';

export const BACKUP_SCHEMA_VERSION = 1 as const;

export interface WorkspaceBackupPayload {
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  kind: 'workspace';
  exportedAt: string;
  accounts: Account[];
  statements: Statement[];
  txns: Txn[];
  rules: Rule[];
  settings: Pick<Settings, 'theme' | 'hideIgnoredRows' | 'unusualMultiplier'>;
}

export interface RulesBackupPayload {
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  kind: 'rules';
  exportedAt: string;
  rules: Rule[];
}

export type ValidatedBackup = WorkspaceBackupPayload | RulesBackupPayload;

const VALID_PRODUCTS = new Set<AccountProduct>(['savings', 'current', 'card']);
const VALID_VERIFICATIONS = new Set<VerificationState>([
  'verified',
  'needs-review',
  'cannot-verify',
]);
const VALID_CATEGORY_SOURCES = new Set<CategorySource>([
  'manual',
  'user-rule',
  'learned',
  'bundled',
  'none',
]);
const VALID_FLAGS = new Set<TxnFlag>([
  'transfer',
  'fee',
  'recurring',
  'unusual',
  'ignored',
  'needs-review',
]);
const VALID_CHANNELS = new Set<TxnChannel>([
  'upi',
  'neft',
  'imps',
  'rtgs',
  'pos',
  'ach',
  'atm',
  'cheque',
  'card',
  'other',
]);
const VALID_RULE_TYPES = new Set<Rule['type']>(['merchant', 'vpa', 'contains', 'regex']);
const VALID_RULE_PRIORITIES = new Set<Rule['priority']>(['user', 'learned', 'bundled']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function assertNonEmptyString(val: unknown, field: string): string {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new Error(`Invalid backup: "${field}" must be a non-empty string.`);
  }
  return val;
}

function assertIsoDate(val: unknown, field: string): IsoDate {
  if (typeof val !== 'string') {
    throw new Error(`Invalid backup: "${field}" must be an ISO date string (YYYY-MM-DD).`);
  }
  const parsed = toIsoDate(val);
  if (!parsed) {
    throw new Error(`Invalid backup: "${field}" contains invalid calendar date "${val}".`);
  }
  return parsed;
}

function assertPaise(val: unknown, field: string): Paise {
  if (typeof val !== 'number' || !Number.isInteger(val) || !Number.isSafeInteger(val)) {
    throw new Error(`Invalid backup: "${field}" must be an integer paise value.`);
  }
  return val as Paise;
}

function validateRule(raw: unknown, idx: number): Rule {
  if (!isRecord(raw)) {
    throw new Error(`Invalid backup: rules[${idx}] must be an object.`);
  }
  const id = assertNonEmptyString(raw.id, `rules[${idx}].id`);
  const pattern = assertNonEmptyString(raw.pattern, `rules[${idx}].pattern`).trim();
  if (typeof raw.type !== 'string' || !VALID_RULE_TYPES.has(raw.type as Rule['type'])) {
    throw new Error(`Invalid backup: rules[${idx}].type is unsupported.`);
  }
  const targetCategory = assertNonEmptyString(
    raw.targetCategory,
    `rules[${idx}].targetCategory`,
  ) as CategoryId;
  if (
    typeof raw.priority !== 'string' ||
    !VALID_RULE_PRIORITIES.has(raw.priority as Rule['priority'])
  ) {
    throw new Error(`Invalid backup: rules[${idx}].priority is unsupported.`);
  }
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : Date.now();

  if (raw.type === 'regex') {
    try {
      new RegExp(pattern, 'i');
    } catch {
      throw new Error(`Invalid backup: rules[${idx}] contains an invalid regular expression.`);
    }
  }

  return {
    id,
    pattern,
    type: raw.type as Rule['type'],
    targetCategory,
    priority: raw.priority as Rule['priority'],
    createdAt,
  };
}

function validateAccount(raw: unknown, idx: number): Account {
  if (!isRecord(raw)) {
    throw new Error(`Invalid backup: accounts[${idx}] must be an object.`);
  }
  const id = assertNonEmptyString(raw.id, `accounts[${idx}].id`);
  const bank = assertNonEmptyString(raw.bank, `accounts[${idx}].bank`) as BankId;
  if (typeof raw.product !== 'string' || !VALID_PRODUCTS.has(raw.product as AccountProduct)) {
    throw new Error(`Invalid backup: accounts[${idx}].product is unsupported.`);
  }
  const last4 = typeof raw.last4 === 'string' ? raw.last4.slice(0, 8) : 'XXXX';
  const label =
    typeof raw.label === 'string' && raw.label.trim().length > 0 ? raw.label.trim() : undefined;

  return {
    id,
    bank,
    product: raw.product as AccountProduct,
    last4,
    label,
  };
}

function validateStatement(raw: unknown, idx: number): Statement {
  if (!isRecord(raw)) {
    throw new Error(`Invalid backup: statements[${idx}] must be an object.`);
  }
  const id = assertNonEmptyString(raw.id, `statements[${idx}].id`);
  const accountId = assertNonEmptyString(raw.accountId, `statements[${idx}].accountId`);
  const periodStart = assertIsoDate(raw.periodStart, `statements[${idx}].periodStart`);
  const periodEnd = assertIsoDate(raw.periodEnd, `statements[${idx}].periodEnd`);

  const opening =
    raw.opening !== undefined ? assertPaise(raw.opening, `statements[${idx}].opening`) : undefined;
  const closing =
    raw.closing !== undefined ? assertPaise(raw.closing, `statements[${idx}].closing`) : undefined;

  let printedTotals: Statement['printedTotals'];
  if (raw.printedTotals !== undefined) {
    if (!isRecord(raw.printedTotals)) {
      throw new Error(`Invalid backup: statements[${idx}].printedTotals must be an object.`);
    }
    printedTotals = {
      moneyIn:
        raw.printedTotals.moneyIn !== undefined
          ? assertPaise(raw.printedTotals.moneyIn, `statements[${idx}].printedTotals.moneyIn`)
          : undefined,
      moneyOut:
        raw.printedTotals.moneyOut !== undefined
          ? assertPaise(raw.printedTotals.moneyOut, `statements[${idx}].printedTotals.moneyOut`)
          : undefined,
    };
  }

  if (
    typeof raw.verification !== 'string' ||
    !VALID_VERIFICATIONS.has(raw.verification as VerificationState)
  ) {
    throw new Error(`Invalid backup: statements[${idx}].verification is unsupported.`);
  }

  const issues: Issue[] = Array.isArray(raw.issues)
    ? raw.issues.filter(
        (i): i is Issue =>
          isRecord(i) &&
          typeof i.code === 'string' &&
          (i.severity === 'error' || i.severity === 'warn') &&
          typeof i.message === 'string',
      )
    : [];

  const parserObj = isRecord(raw.parser) ? raw.parser : {};
  const parser = {
    id: typeof parserObj.id === 'string' && parserObj.id ? parserObj.id : 'generic',
    version: typeof parserObj.version === 'string' ? parserObj.version : '1',
    layoutFingerprint:
      typeof parserObj.layoutFingerprint === 'string' ? parserObj.layoutFingerprint : '',
  };

  const importedAt =
    typeof raw.importedAt === 'number' && Number.isFinite(raw.importedAt)
      ? raw.importedAt
      : Date.now();

  return {
    id,
    accountId,
    periodStart,
    periodEnd,
    opening,
    closing,
    printedTotals,
    verification: raw.verification as VerificationState,
    issues,
    parser,
    importedAt,
  };
}

function validateTxn(raw: unknown, idx: number): Txn {
  if (!isRecord(raw)) {
    throw new Error(`Invalid backup: txns[${idx}] must be an object.`);
  }
  const id = assertNonEmptyString(raw.id, `txns[${idx}].id`);
  const statementId = assertNonEmptyString(raw.statementId, `txns[${idx}].statementId`);
  const accountId = assertNonEmptyString(raw.accountId, `txns[${idx}].accountId`);
  const date = assertIsoDate(raw.date, `txns[${idx}].date`);
  const valueDate =
    raw.valueDate !== undefined
      ? assertIsoDate(raw.valueDate, `txns[${idx}].valueDate`)
      : undefined;
  const amount = assertPaise(raw.amount, `txns[${idx}].amount`);
  const balanceAfter =
    raw.balanceAfter !== undefined
      ? assertPaise(raw.balanceAfter, `txns[${idx}].balanceAfter`)
      : undefined;

  if (typeof raw.narration !== 'string') {
    throw new Error(`Invalid backup: txns[${idx}].narration must be a string.`);
  }

  const category = assertNonEmptyString(raw.category, `txns[${idx}].category`) as CategoryId;
  if (
    typeof raw.categorySource !== 'string' ||
    !VALID_CATEGORY_SOURCES.has(raw.categorySource as CategorySource)
  ) {
    throw new Error(`Invalid backup: txns[${idx}].categorySource is unsupported.`);
  }

  const flags: TxnFlag[] = Array.isArray(raw.flags)
    ? raw.flags.filter((f): f is TxnFlag => typeof f === 'string' && VALID_FLAGS.has(f as TxnFlag))
    : [];

  const sourceObj = isRecord(raw.source) ? raw.source : {};
  const source = {
    page:
      typeof sourceObj.page === 'number' && Number.isInteger(sourceObj.page) ? sourceObj.page : 1,
    line:
      typeof sourceObj.line === 'number' && Number.isInteger(sourceObj.line) ? sourceObj.line : 0,
  };

  const channel =
    typeof raw.channel === 'string' && VALID_CHANNELS.has(raw.channel as TxnChannel)
      ? (raw.channel as TxnChannel)
      : undefined;

  return {
    id,
    statementId,
    accountId,
    date,
    valueDate,
    amount,
    balanceAfter,
    narration: raw.narration,
    merchant: typeof raw.merchant === 'string' && raw.merchant ? raw.merchant : undefined,
    ref: typeof raw.ref === 'string' && raw.ref ? raw.ref : undefined,
    channel,
    category,
    categoryRuleId:
      typeof raw.categoryRuleId === 'string' && raw.categoryRuleId ? raw.categoryRuleId : undefined,
    categorySource: raw.categorySource as CategorySource,
    flags,
    source,
  };
}

/**
 * Serializes the full local workspace (excluding PDF passwords and session flags) to formatted JSON.
 */
export function exportWorkspaceBackup(state: {
  accounts: Account[];
  statements: Statement[];
  txns: Txn[];
  rules: Rule[];
  settings: Settings;
}): string {
  const payload: WorkspaceBackupPayload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kind: 'workspace',
    exportedAt: new Date().toISOString(),
    accounts: state.accounts,
    statements: state.statements,
    txns: state.txns,
    rules: state.rules,
    settings: {
      theme: state.settings.theme,
      hideIgnoredRows: state.settings.hideIgnoredRows,
      unusualMultiplier: state.settings.unusualMultiplier,
    },
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Serializes custom/learned categorization rules to a portable JSON rules pack.
 */
export function exportRulesBackup(rules: Rule[]): string {
  const payload: RulesBackupPayload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kind: 'rules',
    exportedAt: new Date().toISOString(),
    rules,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Strictly parses and validates a Kharcha workspace backup or rules pack JSON file.
 */
export function parseAndValidateBackup(rawJson: string): ValidatedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Could not parse JSON file. Please choose a valid Kharcha backup file.');
  }

  if (!isRecord(parsed)) {
    throw new Error('Invalid backup format: root JSON value must be an object.');
  }

  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported backup schema version (${String(parsed.schemaVersion ?? 'missing')}). Expected version ${BACKUP_SCHEMA_VERSION}.`,
    );
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' && parsed.exportedAt
      ? parsed.exportedAt
      : new Date().toISOString();

  if (parsed.kind === 'rules') {
    if (!Array.isArray(parsed.rules)) {
      throw new Error('Invalid rules pack: "rules" must be an array.');
    }
    const rules = parsed.rules.map((r, i) => validateRule(r, i));
    return {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      kind: 'rules',
      exportedAt,
      rules,
    };
  }

  if (parsed.kind === 'workspace') {
    if (!Array.isArray(parsed.accounts)) {
      throw new Error('Invalid workspace backup: "accounts" must be an array.');
    }
    if (!Array.isArray(parsed.statements)) {
      throw new Error('Invalid workspace backup: "statements" must be an array.');
    }
    if (!Array.isArray(parsed.txns)) {
      throw new Error('Invalid workspace backup: "txns" must be an array.');
    }
    if (!Array.isArray(parsed.rules)) {
      throw new Error('Invalid workspace backup: "rules" must be an array.');
    }

    const accounts = parsed.accounts.map((a, i) => validateAccount(a, i));
    const statements = parsed.statements.map((s, i) => validateStatement(s, i));
    const txns = parsed.txns.map((t, i) => validateTxn(t, i));
    const rules = parsed.rules.map((r, i) => validateRule(r, i));

    const rawSettings = isRecord(parsed.settings) ? parsed.settings : {};
    const theme =
      rawSettings.theme === 'light' ||
      rawSettings.theme === 'dark' ||
      rawSettings.theme === 'system'
        ? rawSettings.theme
        : 'system';
    const hideIgnoredRows =
      typeof rawSettings.hideIgnoredRows === 'boolean' ? rawSettings.hideIgnoredRows : false;
    const unusualMultiplier =
      typeof rawSettings.unusualMultiplier === 'number' &&
      Number.isFinite(rawSettings.unusualMultiplier) &&
      rawSettings.unusualMultiplier >= 1 &&
      rawSettings.unusualMultiplier <= 20
        ? rawSettings.unusualMultiplier
        : 3;

    return {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      kind: 'workspace',
      exportedAt,
      accounts,
      statements,
      txns,
      rules,
      settings: {
        theme,
        hideIgnoredRows,
        unusualMultiplier,
      },
    };
  }

  throw new Error(
    `Invalid backup kind "${String(parsed.kind ?? '')}". Expected "workspace" or "rules".`,
  );
}
