import type { BankTemplate } from '@/pipeline/parse/types';
import type { BankId } from '@/types/brands';

export const idfcSavingsTemplate: BankTemplate = {
  id: 'idfc-savings',
  version: 1,
  bank: 'IDFC FIRST' as BankId,
  product: 'savings',
  detect: {
    allOf: ['IDFC FIRST|IDFC BANK|IDFB0'],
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
    valueDate: ['Value Date', 'Value Dt'],
    narration: ['Particulars', 'Description', 'Transaction Remarks', 'Narration'],
    ref: ['Cheque No.', 'Cheque No', 'Chq / Ref No', 'Ref No.', 'Ref No'],
    debit: ['Debit', 'Withdrawal', 'Debit Amount'],
    credit: ['Credit', 'Deposit', 'Credit Amount'],
    balance: ['Balance', 'Closing Balance', 'Running Balance'],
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
    ignoreLines: ['^IDFC FIRST', '^Page \\d+ of \\d+', '^Generated on', '^REGISTERED OFFICE'],
    stopLines: ['^End of Statement', '^STATEMENT SUMMARY', '^Important Information'],
  },
};
