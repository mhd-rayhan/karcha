import type { BankTemplate } from '@/pipeline/parse/types';
import type { BankId } from '@/types/brands';

export const federalSavingsTemplate: BankTemplate = {
  id: 'federal-savings',
  version: 1,
  bank: 'FEDERAL' as BankId,
  product: 'savings',
  detect: {
    allOf: ['FEDERAL BANK|FDRL0'],
    anyOf: [
      'Statement of Account',
      'Account Statement',
      'FedNet',
      'Opening Balance',
      'Closing Balance',
    ],
  },
  header: {
    date: ['Date', 'Txn Date', 'Tran Date'],
    valueDate: ['Value Date'],
    narration: ['Particulars', 'Narration', 'Description'],
    ref: ['Cheque Details', 'Chq No', 'Ref No'],
    debit: ['Withdrawals', 'Withdrawal', 'Debit', 'Dr'],
    credit: ['Deposits', 'Deposit', 'Credit', 'Cr'],
    balance: ['Balance', 'Closing Balance'],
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
    ignoreLines: ['^THE FEDERAL BANK', '^FEDERAL BANK', '^Page \\d+'],
  },
};
