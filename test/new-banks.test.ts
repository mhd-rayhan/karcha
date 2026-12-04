import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { processExtractedDoc } from '@/pipeline';
import { detectBankTemplate } from '@/pipeline/detect/detector';
import { parseDelimitedText } from '@/pipeline/extract/csv-sniffer';

describe('Expanded Indian Bank Templates', () => {
  it('parses IDFC FIRST Bank savings statement with verified tie-out and apostrophe safety', async () => {
    const fixturePath = path.resolve(__dirname, 'fixtures/idfc-sample.csv');
    const content = fs.readFileSync(fixturePath, 'utf-8');
    const doc = parseDelimitedText(content, 'idfc-sample.csv');

    const detection = detectBankTemplate(doc);
    expect(detection.template?.id).toBe('idfc-savings');

    const result = await processExtractedDoc(doc, [], []);
    expect(result.statement.verification).toBe('verified');
    expect(result.statement.issues).toHaveLength(0);
    expect(result.txns).toHaveLength(5);

    const dominos = result.txns.find((t) => t.narration.includes("DOMINO'S PIZZA"));
    expect(dominos).toBeDefined();
    expect(dominos?.amount).toBe(-89900);
    expect(result.statement.opening).toBe(5000000);
    expect(result.statement.closing).toBe(12252100);
  });

  it('parses IndusInd Bank savings statement with verified tie-out and fee detection', async () => {
    const fixturePath = path.resolve(__dirname, 'fixtures/indusind-sample.csv');
    const content = fs.readFileSync(fixturePath, 'utf-8');
    const doc = parseDelimitedText(content, 'indusind-sample.csv');

    const detection = detectBankTemplate(doc);
    expect(detection.template?.id).toBe('indusind-savings');

    const result = await processExtractedDoc(doc, [], []);
    expect(result.statement.verification).toBe('verified');
    expect(result.txns).toHaveLength(4);
    expect(result.statement.opening).toBe(4000000);
    expect(result.statement.closing).toBe(3996330);

    const smsFee = result.txns.find((t) => t.narration.includes('SMS ALERT'));
    expect(smsFee?.flags).toContain('fee');
    expect(smsFee?.category).toBe('fees:bank_charges');
  });

  it('parses Yes Bank savings statement with verified tie-out and ATM categorisation', async () => {
    const fixturePath = path.resolve(__dirname, 'fixtures/yes-sample.csv');
    const content = fs.readFileSync(fixturePath, 'utf-8');
    const doc = parseDelimitedText(content, 'yes-sample.csv');

    const detection = detectBankTemplate(doc);
    expect(detection.template?.id).toBe('yes-savings');

    const result = await processExtractedDoc(doc, [], []);
    expect(result.statement.verification).toBe('verified');
    expect(result.txns).toHaveLength(4);
    expect(result.statement.opening).toBe(2500000);
    expect(result.statement.closing).toBe(4840000);

    const atmTxn = result.txns.find((t) => t.narration.includes('ATM CASH'));
    expect(atmTxn?.category).toBe('cash:atm');
    expect(atmTxn?.channel).toBe('atm');
  });

  it('parses SBI Card statement with single-letter C/D suffixes', async () => {
    const fixturePath = path.resolve(__dirname, 'fixtures/sbi-card-sample.csv');
    const content = fs.readFileSync(fixturePath, 'utf-8');
    const doc = parseDelimitedText(content, 'sbi-card-sample.csv');

    const detection = detectBankTemplate(doc);
    expect(detection.template?.id).toBe('sbi-card');

    const result = await processExtractedDoc(doc, [], []);
    expect(result.account.product).toBe('card');
    expect(result.txns).toHaveLength(4);

    const payment = result.txns.find((t) => t.narration.includes('CRED PAYMENT'));
    expect(payment?.amount).toBe(1200000);

    const netflix = result.txns.find((t) => t.narration.includes('NETFLIX'));
    expect(netflix?.amount).toBe(-64900);
  });
});
