import type { BankTemplate } from '@/pipeline/parse/types';
import type { BankId } from '@/types/brands';

export const yesSavingsTemplate: BankTemplate = {
  id: 'yes-savings',
  version: 1,
  bank: 'YES BANK' as BankId,
  product: 'savings',
  detect: {
    allOf: ['YES BANK|YESB0'],
    anyOf: [
      'Statement of Account',
      'Account Statement',
      'Customer ID',
      'Savings Account',
      'Transaction Date',
    ],
    noneOf: ['Credit Card Statement', 'Payment Due Date', 'Total Amount Due'],
  },
  header: {
    date: ['Transaction Date', 'Txn Date', 'Date'],
    valueDate: ['Value Date'],
    narration: ['Description', 'Particulars', 'Narration'],
    ref: ['Cheque No / Ref No', 'Ref No.', 'Chq / Ref No', 'Reference No'],
    debit: ['Withdrawals', 'Withdrawal', 'Debit'],
    credit: ['Deposits', 'Deposit', 'Credit'],
    balance: ['Running Balance', 'Balance', 'Closing Balance'],
  },
  dates: {
    formats: ['DD-MMM-YYYY', 'DD/MM/YYYY', 'DD-MM-YYYY'],
  },
  amounts: {
    style: 'split-columns',
  },
  balanceModel: 'running',
  rows: {
    continuation: 'no-date-in-date-column',
    ignoreLines: ['^YES BANK', '^Page \\d+ of \\d+', '^Computer Generated'],
    stopLines: ['^End of Statement', '^Summary of Accounts', '^Disclaimer'],
  },
};
