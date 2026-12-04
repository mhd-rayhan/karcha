import type { BankTemplate } from '@/pipeline/parse/types';
import type { BankId } from '@/types/brands';

export const indusindSavingsTemplate: BankTemplate = {
  id: 'indusind-savings',
  version: 1,
  bank: 'INDUSIND' as BankId,
  product: 'savings',
  detect: {
    allOf: ['INDUSIND|INDB0'],
    anyOf: [
      'Statement of Account',
      'Account Statement',
      'Customer ID',
      'Savings Account',
      'Particulars',
    ],
    noneOf: ['Credit Card Statement', 'Payment Due Date', 'Card Member'],
  },
  header: {
    date: ['Date', 'Txn Date', 'Transaction Date'],
    valueDate: ['Value Date'],
    narration: ['Particulars', 'Description', 'Narration'],
    ref: ['Chq / Ref No', 'Chq No.', 'Ref No', 'Cheque No'],
    debit: ['Withdrawal', 'Debit', 'Debit (INR)'],
    credit: ['Deposit', 'Credit', 'Credit (INR)'],
    balance: ['Balance', 'Balance (INR)', 'Closing Balance'],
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
    ignoreLines: ['^IndusInd Bank', '^Page \\d+', '^Statement Generated'],
    stopLines: ['^End of Statement', '^Account Summary', '^Abbreviations Used'],
  },
};
