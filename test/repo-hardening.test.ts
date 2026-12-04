import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { hdfcSavingsTemplate } from '@/banks/hdfc-savings';
import { exportRulesBackup, exportWorkspaceBackup, parseAndValidateBackup } from '@/lib/backup';
import { excelSerialToIsoDate, parseDate, toIsoDate } from '@/lib/dates';
import { exportTransactionsToCsv } from '@/lib/export';
import { processExtractedDoc } from '@/pipeline';
import { categoriseTxn } from '@/pipeline/categorise/categoriser';
import { resolveCounterpartyBank, resolveUpiApp } from '@/pipeline/categorise/merchant';
import { detectBankTemplate } from '@/pipeline/detect/detector';
import { parseDelimitedText } from '@/pipeline/extract/csv-sniffer';
import { parseExcelWorkbook } from '@/pipeline/extract/excel-parser';
import type { ExtractedDoc } from '@/pipeline/extract/types';
import { parseGenericStatement } from '@/pipeline/parse/generic-parser';
import { parseWithTemplate } from '@/pipeline/parse/template-engine';
import { detectTransfers } from '@/pipeline/transfers/matcher';
import {
  accounts,
  addRule,
  addStatementData,
  clearAllData,
  groupByField,
  importRulesPack,
  restoreWorkspaceState,
  rules,
  settings,
  statements,
  toggleTxnFlag,
  txns,
  updateAccountLabel,
  updateTxn,
} from '@/store';
import { hydrateSettings } from '@/store/persistence';
import { groupedTxns } from '@/store/selectors';
import type { CategoryId, IsoDate, Paise, Txn } from '@/types/models';

describe('Calendar Date & Excel Serial Validation', () => {
  it('rejects impossible calendar dates and accepts leap-year Feb 29', () => {
    expect(toIsoDate('2025-02-29')).toBeNull();
    expect(toIsoDate('2025-04-31')).toBeNull();
    expect(toIsoDate('2024-02-29')).toBe('2024-02-29');
    expect(parseDate('29/02/2025')).toBeNull();
    expect(parseDate('29/02/2024')).toBe('2024-02-29');
    expect(parseDate('2026/01/15')).toBe('2026-01-15');
  });

  it('converts Excel numeric serial dates accurately without locale drift', () => {
    // 2025-01-01 is Excel serial 45658
    expect(excelSerialToIsoDate(45658)).toBe('2025-01-01');
    // 2024-02-29 is Excel serial 45351
    expect(excelSerialToIsoDate(45351)).toBe('2024-02-29');
  });
});

describe('CSV/TSV Sniffer, Excel Parser, Generic Parser & Multi-Page Template', () => {
  it('sniffs TSV files properly before tab expansion and preserves quoted multi-line CSV cells', () => {
    const tsv = [
      'Date\tDescription\tWithdrawal\tDeposit\tBalance',
      '01/01/2026\tSWIGGY ORDER\t450.00\t\t9550.00',
      '02/01/2026\tSALARY CREDIT\t\t50000.00\t59550.00',
    ].join('\n');

    const tsvDoc = parseDelimitedText(tsv, 'sample.tsv');
    const tsvParsed = parseGenericStatement(tsvDoc);
    expect(tsvParsed.txns.length).toBe(2);
    expect(tsvParsed.txns[0].amount).toBe(-45000);
    expect(tsvParsed.txns[1].amount).toBe(5000000);

    const multilineCsv = [
      'Date,Narration,Debit,Credit,Balance',
      '05/01/2026,"UPI/DR/100112233445/SWIGGY\nLINE TWO NOTE",650.00,,9350.00',
      '06/01/2026,"AMAZON PAY INDIA",1200.00,,8150.00',
    ].join('\n');

    const csvDoc = parseDelimitedText(multilineCsv, 'multiline.csv');
    const csvParsed = parseGenericStatement(csvDoc);
    expect(csvParsed.txns.length).toBe(2);
    expect(csvParsed.txns[0].narration).toContain('SWIGGY');
    expect(csvParsed.txns[0].narration).toContain('LINE TWO NOTE');
  });

  it('normalizes Excel numeric date cells to YYYY-MM-DD IsoDate strings', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Date', 'Narration', 'Withdrawal', 'Deposit', 'Balance'],
      [45658, 'UPI/DR/100112233445/ZOMATO', 500, '', 9500],
      [45659, 'NEFT CR EMPLOYER SALARY', '', 40000, 49500],
    ]);
    ws.A2.z = 'dd/mm/yyyy';
    ws.A3.z = 'dd/mm/yyyy';
    XLSX.utils.book_append_sheet(wb, ws, 'Statement');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const doc = parseExcelWorkbook(buf, 'excel-serial-dates.xlsx');
    const parsed = parseGenericStatement(doc);
    expect(parsed.txns.length).toBe(2);
    expect(parsed.txns[0].date).toBe('2025-01-01');
    expect(parsed.txns[1].date).toBe('2025-01-02');
  });

  it('supports generic statements with leading S.No. and separate Dr/Cr columns', () => {
    const csv = [
      'S.No.,Date,Description,Amount,Dr/Cr,Balance',
      '1,02/01/2026,SWIGGY FOOD,350.00,DR,9650.00',
      '2,03/01/2026,DIVIDEND CREDIT,1500.00,CR,11150.00',
    ].join('\n');

    const doc = parseDelimitedText(csv, 'generic-sno-drcr.csv');
    const parsed = parseGenericStatement(doc);
    expect(parsed.txns.length).toBe(2);
    expect(parsed.txns[0].amount).toBe(-35000);
    expect(parsed.txns[1].amount).toBe(150000);
  });

  it('skips repeated column headers and boilerplate footers across multi-page PDFs', () => {
    const doc: ExtractedDoc = {
      pages: 2,
      items: [
        // Page 1 header & row (PDF Y coordinates decrease from top to bottom)
        { page: 1, x0: 10, x1: 60, y: 700, text: 'Date' },
        { page: 1, x0: 80, x1: 260, y: 700, text: 'Narration' },
        { page: 1, x0: 320, x1: 390, y: 700, text: 'Withdrawal Amt.' },
        { page: 1, x0: 410, x1: 480, y: 700, text: 'Deposit Amt.' },
        { page: 1, x0: 500, x1: 570, y: 700, text: 'Closing Balance' },
        { page: 1, x0: 10, x1: 60, y: 680, text: '01/01/2026' },
        { page: 1, x0: 80, x1: 260, y: 680, text: 'UPI-SWIGGY ORDER' },
        { page: 1, x0: 320, x1: 390, y: 680, text: '500.00' },
        { page: 1, x0: 500, x1: 570, y: 680, text: '9,500.00' },
        { page: 1, x0: 80, x1: 260, y: 40, text: 'This is a computer generated statement' },
        // Page 2 repeated header & row
        { page: 2, x0: 10, x1: 60, y: 700, text: 'Date' },
        { page: 2, x0: 80, x1: 260, y: 700, text: 'Narration' },
        { page: 2, x0: 320, x1: 390, y: 700, text: 'Withdrawal Amt.' },
        { page: 2, x0: 410, x1: 480, y: 700, text: 'Deposit Amt.' },
        { page: 2, x0: 500, x1: 570, y: 700, text: 'Closing Balance' },
        { page: 2, x0: 10, x1: 60, y: 680, text: '02/01/2026' },
        { page: 2, x0: 80, x1: 260, y: 680, text: 'UPI-ZOMATO ORDER' },
        { page: 2, x0: 320, x1: 390, y: 680, text: '300.00' },
        { page: 2, x0: 500, x1: 570, y: 680, text: '9,200.00' },
      ],
      meta: { filenameHint: 'hdfc-multi-page.pdf' },
    };

    const parsed = parseWithTemplate(doc, hdfcSavingsTemplate);
    expect(parsed.txns.length).toBe(2);
    expect(parsed.txns[0].narration).toBe('UPI-SWIGGY ORDER');
    expect(parsed.txns[0].narration).not.toContain('computer generated');
    expect(parsed.txns[0].narration).not.toContain('Narration');
  });
});

describe('New Indian Bank Templates & Expanded UPI/Merchant Intelligence', () => {
  it('detects and parses Axis Credit Card without colliding with Axis Savings', async () => {
    const content = fs.readFileSync(
      path.resolve(__dirname, 'fixtures/axis-card-sample.csv'),
      'utf-8',
    );
    const doc = parseDelimitedText(content, 'axis-card-sample.csv');
    const det = detectBankTemplate(doc);
    expect(det.template?.id).toBe('axis-card');

    const result = await processExtractedDoc(doc, [], []);
    expect(result.account.bank).toBe('AXIS');
    expect(result.account.product).toBe('card');
    expect(result.txns.length).toBe(4);
    expect(result.txns[0].category).toBe('entertainment:movies'); // District by Zomato before Zomato
    expect(result.txns[1].merchant).toBe('Perplexity AI');
    expect(result.txns[2].merchant).toBe('Zudio');
    expect(result.txns[3].amount).toBe(100000); // Cr repayment
  });

  it('detects and verifies Bank of Baroda savings statement with exact tie-out', async () => {
    const content = fs.readFileSync(
      path.resolve(__dirname, 'fixtures/bob-savings-sample.csv'),
      'utf-8',
    );
    const doc = parseDelimitedText(content, 'bob-savings-sample.csv');
    const det = detectBankTemplate(doc);
    expect(det.template?.id).toBe('bob-savings');

    const result = await processExtractedDoc(doc, [], []);
    expect(result.statement.verification).toBe('verified');
    expect(result.txns.length).toBe(4);
    expect(result.txns[2].category).toBe('bills:broadband'); // JioFiber before Jio
    expect(result.txns[3].merchant).toBe('Kuvera');
  });

  it('detects and verifies Federal Bank savings statement with exact tie-out', async () => {
    const content = fs.readFileSync(
      path.resolve(__dirname, 'fixtures/federal-savings-sample.csv'),
      'utf-8',
    );
    const doc = parseDelimitedText(content, 'federal-savings-sample.csv');
    const det = detectBankTemplate(doc);
    expect(det.template?.id).toBe('federal-savings');

    const result = await processExtractedDoc(doc, [], []);
    expect(result.statement.verification).toBe('verified');
    expect(result.txns.length).toBe(3);
    expect(result.txns[0].category).toBe('bills:broadband'); // Airtel Xstream before Airtel
    expect(result.txns[1].merchant).toBe('smallcase');
    expect(result.txns[2].category).toBe('income:refund'); // Cashback credit
  });

  it('recognizes modern UPI handles, counterparty banks, and avoids false fee flags on credits', () => {
    expect(resolveUpiApp('UPI/DR/100123456789/SHOP/payee@ptsbi')).toBe('Paytm');
    expect(resolveUpiApp('UPI/DR/100123456789/SHOP/payee@yescred')).toBe('CRED');
    expect(resolveUpiApp('UPI/DR/100123456789/SHOP/payee@barodampay')).toBe('bob World UPI');
    expect(resolveUpiApp('UPI/DR/100123456789/SHOP/payee@fbl')).toBe('Federal Bank UPI');
    expect(resolveCounterpartyBank('UPI/DR/100123456789/SHOP/BARB0/payee@barodampay')).toBe(
      'Bank of Baroda',
    );

    const debitFee = categoriseTxn('CONVENIENCE FEE CHARGED', -5900 as Paise, []);
    expect(debitFee.flags).toContain('fee');

    const creditReversal = categoriseTxn('LATE FEE REVERSAL CREDIT', 5900 as Paise, []);
    expect(creditReversal.flags).not.toContain('fee');
  });
});

describe('Idempotent Duplicate Merge, Store Safety, Transfers, Selectors & Backup/Restore', () => {
  beforeEach(() => {
    clearAllData();
  });

  it('merges duplicate re-imports deterministically while preserving manual edits and flags', async () => {
    const content = fs.readFileSync(
      path.resolve(__dirname, 'fixtures/bob-savings-sample.csv'),
      'utf-8',
    );
    const doc1 = parseDelimitedText(content, 'bob-savings-sample.csv');
    const res1 = await processExtractedDoc(doc1, [], []);
    const doc2 = parseDelimitedText(content, 'bob-savings-sample.csv');
    const res2 = await processExtractedDoc(doc2, [], []);

    // Pure pipeline yields identical deterministic statement ID
    expect(res1.statement.id).toBe(res2.statement.id);

    const first = addStatementData(res1.account, res1.statement, res1.txns, {
      autoNavigate: false,
    });
    expect(first.mergedExisting).toBe(false);
    expect(statements.value.length).toBe(1);

    // Apply a manual edit & ignored flag to first transaction
    const editedTxnId = txns.value[0].id;
    updateTxn(editedTxnId, {
      category: 'shopping:home' as CategoryId,
      categorySource: 'manual',
      merchant: 'Custom Edited Merchant',
    });
    toggleTxnFlag(editedTxnId, 'ignored');

    // Re-import the exact same statement
    const second = addStatementData(res2.account, res2.statement, res2.txns, {
      autoNavigate: false,
    });
    expect(second.mergedExisting).toBe(true);
    expect(second.addedCount).toBe(0);
    expect(second.preservedManualEdits).toBeGreaterThanOrEqual(1);
    expect(statements.value.length).toBe(1);

    const after = txns.value.find((t) => t.id === editedTxnId);
    expect(after?.category).toBe('shopping:home');
    expect(after?.categorySource).toBe('manual');
    expect(after?.merchant).toBe('Custom Edited Merchant');
    expect(after?.flags).toContain('ignored');
  });

  it('does not overwrite other unattributed transactions when applyToSimilar is enabled on a merchantless row', () => {
    const baseTxns: Txn[] = [
      {
        id: 't1',
        statementId: 'stmt-1',
        accountId: 'acc-1',
        date: '2026-01-01' as IsoDate,
        amount: -10000 as Paise,
        narration: 'MISC DEBIT ONE',
        merchant: undefined,
        category: 'uncategorised' as CategoryId,
        categorySource: 'none',
        flags: [],
        source: { page: 1, line: 1 },
      },
      {
        id: 't2',
        statementId: 'stmt-1',
        accountId: 'acc-1',
        date: '2026-01-02' as IsoDate,
        amount: -20000 as Paise,
        narration: 'MISC DEBIT TWO',
        merchant: undefined,
        category: 'uncategorised' as CategoryId,
        categorySource: 'none',
        flags: [],
        source: { page: 1, line: 2 },
      },
    ];
    txns.value = baseTxns;

    updateTxn(
      't1',
      {
        merchant: 'Local Kirana',
        category: 'food:groceries' as CategoryId,
        categorySource: 'manual',
      },
      true,
    );

    expect(txns.value.find((t) => t.id === 't1')?.category).toBe('food:groceries');
    expect(txns.value.find((t) => t.id === 't2')?.category).toBe('uncategorised');
  });

  it('excludes ignored transactions from group subtotals and renders readable statement batch labels', async () => {
    const content = fs.readFileSync(
      path.resolve(__dirname, 'fixtures/federal-savings-sample.csv'),
      'utf-8',
    );
    const doc = parseDelimitedText(content, 'federal-savings-sample.csv');
    const res = await processExtractedDoc(doc, [], []);
    addStatementData(res.account, res.statement, res.txns, { autoNavigate: false });
    updateAccountLabel(res.account.id, 'Federal Primary');

    const debitRow = txns.value.find((t) => t.amount === (-117900 as Paise));
    expect(debitRow).toBeDefined();
    toggleTxnFlag(debitRow!.id, 'ignored');
    groupByField.value = 'statement';

    const groups = groupedTxns.value;
    expect(groups.length).toBe(1);
    expect(groups[0].label).toContain('Federal Primary');
    expect(groups[0].label).toContain('2026');
    // Ignored debit (-117900) must be excluded from totalOut; only -300000 remains
    expect(groups[0].totalOut).toBe(300000);
    expect(groups[0].totalIn).toBe(32900);
  });

  it('matches cross-account NEFT/BBPS transfers up to 4 days apart with UTR boost', () => {
    const debit: Txn = {
      id: 'tr-1',
      statementId: 's1',
      accountId: 'acc-hdfc',
      date: '2026-01-10' as IsoDate,
      amount: -2500000 as Paise,
      narration: 'NEFT DR CRED CLUB CARD BILL',
      ref: 'UTR100234567891',
      category: 'transfers:card_payment' as CategoryId,
      categorySource: 'bundled',
      flags: [],
      source: { page: 1, line: 1 },
    };
    const credit: Txn = {
      id: 'tr-2',
      statementId: 's2',
      accountId: 'acc-icici-card',
      date: '2026-01-14' as IsoDate,
      amount: 2500000 as Paise,
      narration: 'BBPS PAYMENT RECEIVED',
      ref: 'UTR100234567891',
      category: 'uncategorised' as CategoryId,
      categorySource: 'none',
      flags: [],
      source: { page: 1, line: 1 },
    };

    const matches = detectTransfers([debit, credit]);
    expect(matches.length).toBe(1);
    expect(matches[0].score).toBeGreaterThanOrEqual(0.9);
  });

  it('hydrates legacy partial settings safely and includes Account column in CSV export', () => {
    const hydrated = hydrateSettings({ persistence: 'device', unusualMultiplier: Number.NaN });
    expect(hydrated.persistence).toBe('device');
    expect(hydrated.unusualMultiplier).toBe(3);
    expect(hydrated.hideIgnoredRows).toBe(false);

    const csv = exportTransactionsToCsv(
      [
        {
          id: 'csv-1',
          statementId: 's1',
          accountId: 'acc-1',
          date: '2026-01-10' as IsoDate,
          amount: -12500 as Paise,
          narration: '=SUM(A1:A2)',
          merchant: 'Test',
          category: 'food:cafes' as CategoryId,
          categorySource: 'bundled',
          flags: [],
          source: { page: 1, line: 1 },
        },
      ],
      new Map([['acc-1', 'HDFC Salary']]),
    );

    const lines = csv.split('\r\n');
    expect(lines[0]).toContain('Account');
    expect(lines[1]).toContain('HDFC Salary');
    expect(lines[1]).toContain("'=SUM(A1:A2)");
  });

  it('round-trips full workspace & rules JSON backups and rejects corrupted payloads', async () => {
    const content = fs.readFileSync(
      path.resolve(__dirname, 'fixtures/federal-savings-sample.csv'),
      'utf-8',
    );
    const doc = parseDelimitedText(content, 'federal-savings-sample.csv');
    const res = await processExtractedDoc(doc, [], []);
    addStatementData(res.account, res.statement, res.txns, { autoNavigate: false });
    addRule({
      pattern: 'SMALLCASE',
      type: 'contains',
      targetCategory: 'investments:mutual_funds' as CategoryId,
    });

    const workspaceJson = exportWorkspaceBackup({
      accounts: accounts.value,
      statements: statements.value,
      txns: txns.value,
      rules: rules.value,
      settings: settings.value,
    });
    const rulesJson = exportRulesBackup(rules.value);

    // Wipe and restore full workspace
    clearAllData();
    expect(statements.value.length).toBe(0);
    expect(rules.value.length).toBe(0);

    const parsedWs = parseAndValidateBackup(workspaceJson);
    expect(parsedWs.kind).toBe('workspace');
    if (parsedWs.kind === 'workspace') {
      restoreWorkspaceState(parsedWs);
    }
    expect(statements.value.length).toBe(1);
    expect(txns.value.length).toBe(3);
    expect(rules.value.length).toBe(1);

    // Import rules pack deduplication
    const parsedRules = parseAndValidateBackup(rulesJson);
    expect(parsedRules.kind).toBe('rules');
    if (parsedRules.kind === 'rules') {
      const stats = importRulesPack(parsedRules.rules);
      expect(stats.addedRules).toBe(0); // already present
    }

    // Reject float paise
    const badFloatJson = workspaceJson.replace(/-117900/, '-1179.5');
    expect(() => parseAndValidateBackup(badFloatJson)).toThrow(/integer paise/i);

    // Reject impossible calendar date
    const badDateJson = workspaceJson.replace(/2026-01-03/, '2025-02-29');
    expect(() => parseAndValidateBackup(badDateJson)).toThrow(/calendar date/i);

    // Reject unsupported schemaVersion
    const badSchemaJson = JSON.stringify({ schemaVersion: 99, kind: 'rules', rules: [] });
    expect(() => parseAndValidateBackup(badSchemaJson)).toThrow(/schema version/i);
  });
});
