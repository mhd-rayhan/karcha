import { beforeEach, describe, expect, it } from 'vitest';
import { buildSampleStatementFiles } from '@/lib/sample-data';
import { processExtractedDoc } from '@/pipeline';
import { matchesRule } from '@/pipeline/categorise/categoriser';
import { parseDelimitedText } from '@/pipeline/extract/csv-sniffer';
import { validateStatement } from '@/pipeline/validate/validators';
import {
  addRule,
  addStatementData,
  clearAllData,
  deleteRule,
  deleteStatement,
  reapplyAllRules,
  rules,
  statements,
  toggleTxnFlag,
  txns,
  updateTxn,
} from '@/store';
import {
  detectRecurringSubscriptions,
  feeTxnsData,
  recurringTxnsData,
  unusualTxnsData,
} from '@/store/selectors';
import type { CategoryId, IsoDate, Paise } from '@/types/brands';
import type { Statement, Txn } from '@/types/models';

function makeTxn(overrides: Partial<Txn>): Txn {
  return {
    id: overrides.id ?? 'txn-1',
    accountId: overrides.accountId ?? 'acc-1',
    statementId: overrides.statementId ?? 'stmt-1',
    date: (overrides.date ?? '2025-11-01') as IsoDate,
    narration: overrides.narration ?? 'UPI/TEST/test@okaxis',
    amount: (overrides.amount ?? -50000) as Paise,
    balanceAfter: overrides.balanceAfter,
    merchant: overrides.merchant,
    category: (overrides.category ?? 'uncategorised') as CategoryId,
    categorySource: overrides.categorySource ?? 'none',
    flags: overrides.flags ?? [],
    source: overrides.source ?? { page: 1, line: 1 },
  };
}

describe('Core Accounting, Transfer Symmetry, Recurring & Rules', () => {
  beforeEach(() => {
    clearAllData();
  });

  it('strips UTF-8 BOM and handles apostrophes inside CSV narrations', () => {
    const csv = `\uFEFFDate,Narration,Debit,Credit,Balance\n05/11/2025,UPI/DOMINO'S PIZZA/order1,450.00,,9550.00\n`;
    const doc = parseDelimitedText(csv, 'bom-apostrophe.csv');
    const rowItems = doc.items.filter((i) => i.y === 99980);
    expect(rowItems.map((i) => i.text)).toEqual([
      '05/11/2025',
      "UPI/DOMINO'S PIZZA/order1",
      '450.00',
      '9550.00',
    ]);
  });

  it('validates reverse-chronological statements with multiple same-day transactions without false BAL_CHAIN errors', () => {
    const statement: Statement = {
      id: 'stmt-desc',
      accountId: 'acc-desc',
      periodStart: '2025-11-01' as IsoDate,
      periodEnd: '2025-11-02' as IsoDate,
      opening: 100000 as Paise,
      closing: 105000 as Paise,
      parser: { id: 'test', version: 1, confidence: 1 },
      verification: 'cannot-verify',
      issues: [],
      fileHash: 'hash-desc',
    };

    // Newest-first order with two transactions on the same day (2025-11-01)
    const descendingTxns: Txn[] = [
      makeTxn({
        id: 't3',
        statementId: 'stmt-desc',
        date: '2025-11-02' as IsoDate,
        amount: 20000 as Paise,
        balanceAfter: 105000 as Paise,
        source: { page: 1, line: 1 },
      }),
      makeTxn({
        id: 't2',
        statementId: 'stmt-desc',
        date: '2025-11-01' as IsoDate,
        amount: -5000 as Paise,
        balanceAfter: 85000 as Paise,
        source: { page: 1, line: 2 },
      }),
      makeTxn({
        id: 't1',
        statementId: 'stmt-desc',
        date: '2025-11-01' as IsoDate,
        amount: -10000 as Paise,
        balanceAfter: 90000 as Paise,
        source: { page: 1, line: 3 },
      }),
    ];

    const res = validateStatement({ statement, txns: descendingTxns });
    expect(res.verification).toBe('verified');
    expect(res.issues).toHaveLength(0);
  });

  it('re-validates statement live when editing an amount or ignoring a duplicate row', () => {
    const statement: Statement = {
      id: 'stmt-live',
      accountId: 'acc-live',
      periodStart: '2025-11-01' as IsoDate,
      periodEnd: '2025-11-05' as IsoDate,
      opening: 100000 as Paise,
      closing: 90000 as Paise,
      parser: { id: 'test', version: 1, confidence: 1 },
      verification: 'verified',
      issues: [],
      fileHash: 'hash-live',
    };

    const t1 = makeTxn({
      id: 'live-1',
      accountId: 'acc-live',
      statementId: 'stmt-live',
      date: '2025-11-02' as IsoDate,
      amount: -10000 as Paise,
      balanceAfter: 90000 as Paise,
    });

    addStatementData(
      { id: 'acc-live', bank: 'HDFC' as any, type: 'savings', last4: '1111' },
      statement,
      [t1],
      { autoNavigate: false },
    );

    // Edit amount to break tie-out
    updateTxn('live-1', { amount: -15000 as Paise });
    expect(statements.value[0].verification).toBe('needs-review');
    expect(statements.value[0].issues.some((i) => i.code === 'OPEN_CLOSE')).toBe(true);

    // Restore exact amount -> immediately returns to verified
    updateTxn('live-1', { amount: -10000 as Paise });
    expect(statements.value[0].verification).toBe('verified');
    expect(statements.value[0].issues).toHaveLength(0);

    // Ignore row -> discrepancy appears, restoring fixes it
    toggleTxnFlag('live-1', 'ignored');
    expect(statements.value[0].verification).toBe('needs-review');
    toggleTxnFlag('live-1', 'ignored');
    expect(statements.value[0].verification).toBe('verified');
  });

  it('detects monthly recurring subscriptions while rejecting same-day bursts', () => {
    const input: Txn[] = [
      // True monthly subscription (Netflix on 5th of Oct, Nov, Dec)
      makeTxn({
        id: 'n1',
        date: '2025-10-05' as IsoDate,
        merchant: 'Netflix',
        amount: -64900 as Paise,
      }),
      makeTxn({
        id: 'n2',
        date: '2025-11-05' as IsoDate,
        merchant: 'Netflix',
        amount: -64900 as Paise,
      }),
      makeTxn({
        id: 'n3',
        date: '2025-12-05' as IsoDate,
        merchant: 'Netflix',
        amount: -64900 as Paise,
      }),
      // False-positive burst: 3 Swiggy orders on the exact same day
      makeTxn({
        id: 's1',
        date: '2025-11-10' as IsoDate,
        merchant: 'Swiggy',
        amount: -35000 as Paise,
      }),
      makeTxn({
        id: 's2',
        date: '2025-11-10' as IsoDate,
        merchant: 'Swiggy',
        amount: -35000 as Paise,
      }),
      makeTxn({
        id: 's3',
        date: '2025-11-10' as IsoDate,
        merchant: 'Swiggy',
        amount: -35000 as Paise,
      }),
    ];

    const detected = detectRecurringSubscriptions(input);
    expect(detected).toHaveLength(1);
    expect(detected[0].merchant).toBe('Netflix');
    expect(detected[0].cadence).toBe('Monthly');
    expect(detected[0].avgAmountPaise).toBe(64900);
    expect(detected[0].nextExpectedDate).toBe('2026-01-04');
  });

  it('supports Rule CRUD, live matchesRule preview, and re-applying rules to existing transactions', () => {
    const stmt: Statement = {
      id: 'stmt-rules',
      accountId: 'acc-rules',
      periodStart: '2025-11-01' as IsoDate,
      periodEnd: '2025-11-30' as IsoDate,
      parser: { id: 'test', version: 1, confidence: 1 },
      verification: 'cannot-verify',
      issues: [],
      fileHash: 'hash-rules',
    };

    addStatementData(
      { id: 'acc-rules', bank: 'HDFC' as any, type: 'savings', last4: '2222' },
      stmt,
      [
        makeTxn({
          id: 'r1',
          accountId: 'acc-rules',
          statementId: 'stmt-rules',
          narration: 'UPI/BLUE TOKAI COFFEE/bluetokai@okhdfcbank',
          merchant: 'BLUE TOKAI COFFEE',
          amount: -42000 as Paise,
        }),
      ],
      { autoNavigate: false },
    );

    expect(
      matchesRule('UPI/BLUE TOKAI COFFEE/bluetokai@okhdfcbank', 'bluetokai@okhdfcbank', {
        pattern: 'BLUE TOKAI',
        type: 'contains',
      }),
    ).toBe(true);

    const rule = addRule({
      pattern: 'BLUE TOKAI',
      type: 'contains',
      targetCategory: 'food:dining' as CategoryId,
    });
    expect(rule).not.toBeNull();
    expect(rules.value).toHaveLength(1);

    const updated = reapplyAllRules(false);
    expect(updated).toBe(1);
    expect(txns.value[0].category).toBe('food:dining');
    expect(txns.value[0].categorySource).toBe('user-rule');

    deleteRule(rule!.id);
    expect(rules.value).toHaveLength(0);
  });

  it('loads multi-month multi-account sample data with verified tie-out, symmetric self-transfers, recurring subscriptions, fees, and unusual spikes', async () => {
    const sampleFiles = buildSampleStatementFiles();
    expect(sampleFiles).toHaveLength(2);

    for (const file of sampleFiles) {
      const text = await file.text();
      const doc = parseDelimitedText(text, file.name);
      const res = await processExtractedDoc(doc, txns.value, rules.value);
      addStatementData(res.account, res.statement, res.txns, {
        autoNavigate: false,
        matchedExistingTransferIds: res.matchedExistingTransferIds,
      });
    }

    expect(statements.value).toHaveLength(2);

    // HDFC savings statement must tie out to exact integer Paise
    const hdfcStmt = statements.value.find((s) => s.parser.id === 'hdfc-savings');
    expect(hdfcStmt).toBeDefined();
    expect(hdfcStmt?.verification).toBe('verified');
    expect(hdfcStmt?.issues).toHaveLength(0);

    // ICICI card rows must preserve full merchant narrations (never fallback 'Bank Transaction')
    const iciciStmt = statements.value.find((s) => s.parser.id === 'icici-card');
    expect(iciciStmt).toBeDefined();
    const iciciTxns = txns.value.filter((t) => t.statementId === iciciStmt!.id);
    expect(iciciTxns.length).toBe(12);
    expect(iciciTxns.every((t) => t.narration !== 'Bank Transaction')).toBe(true);
    expect(iciciTxns.some((t) => t.narration.includes('AMAZON INDIA'))).toBe(true);
    expect(
      iciciTxns.some((t) => t.narration.includes('ANNUAL FEE') && t.flags.includes('fee')),
    ).toBe(true);

    // House rent NEFT should be categorised under housing:rent
    expect(
      txns.value.some((t) => t.narration.includes('HOUSE RENT') && t.category === 'housing:rent'),
    ).toBe(true);

    // Both legs of the CRED credit card bill payment must be flagged symmetrically as transfer
    const transferTxns = txns.value.filter((t) => t.flags.includes('transfer'));
    expect(transferTxns.length).toBeGreaterThanOrEqual(4); // 2 months x 2 legs

    // Intelligence views must all populate cleanly
    expect(recurringTxnsData.value.length).toBeGreaterThanOrEqual(3);
    expect(feeTxnsData.value.length).toBeGreaterThanOrEqual(4);
    expect(unusualTxnsData.value.length).toBeGreaterThanOrEqual(1);

    // Deleting the ICICI credit card statement must unlink the HDFC transfer legs symmetrically
    deleteStatement(iciciStmt!.id);
    expect(statements.value).toHaveLength(1);
    expect(txns.value.filter((t) => t.flags.includes('transfer'))).toHaveLength(0);
  });
});
