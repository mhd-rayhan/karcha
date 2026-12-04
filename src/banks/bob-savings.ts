import type { BankTemplate } from '@/pipeline/parse/types';
import type { BankId } from '@/types/brands';

export const bobSavingsTemplate: BankTemplate = {
  id: 'bob-savings',
  version: 1,
  bank: 'BOB' as BankId,
  product: 'savings',
  detect: {
    allOf: ['BANK OF BARODA|BARB0'],
    anyOf: [
      'Statement of Account',
      'Account Statement',
      'Baroda Connect',
      'bob World',
      'Opening Balance',
      'Closing Balance',
    ],
  },
  header: {
    date: ['Tran Date', 'Txn Date', 'Date'],
    valueDate: ['Value Date'],
    narration: ['Narration', 'Particulars', 'Description'],
    ref: ['Chq No', 'Cheque No', 'Ref No'],
    debit: ['Withdrawal', 'Debit', 'Dr'],
    credit: ['Deposit', 'Credit', 'Cr'],
    balance: ['Balance', 'Running Balance'],
  },
  dates: {
    formats: ['DD/MM/YYYY', 'DD-MM-YYYY', 'DD-MMM-YYYY'],
  },
  amounts: {
    style: 'split-columns',
  },
  balanceModel: 'running',
  rows: {
    continuation: 'no-date-in-date-column',
    ignoreLines: ['^BANK OF BARODA', '^Statement of Account', '^Page \\d+'],
  },
};
