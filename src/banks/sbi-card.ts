import type { BankTemplate } from '@/pipeline/parse/types';
import type { BankId } from '@/types/brands';

export const sbiCardTemplate: BankTemplate = {
  id: 'sbi-card',
  version: 1,
  bank: 'SBI' as BankId,
  product: 'card',
  detect: {
    allOf: ['SBI CARD|SBICARD'],
    anyOf: [
      'Credit Card Statement',
      'Payment Due Date',
      'Total Amount Due',
      'Minimum Amount Due',
      'Credit Limit',
      'Reward Summary',
    ],
    noneOf: ['INB Reference', 'Savings Account', 'Statement of Account'],
  },
  header: {
    date: ['Date', 'Txn Date', 'Transaction Date'],
    narration: ['Transaction Details', 'Description', 'Particulars'],
    amount: ['Amount (in Rs.)', 'Amount (Rs.)', 'Amount (INR)', 'Amount'],
    ref: ['Ref No', 'Reference'],
  },
  dates: {
    formats: ['DD MMM YY', 'DD MMM YYYY', 'DD/MM/YYYY', 'DD-MM-YYYY'],
  },
  amounts: {
    style: 'drcr-suffix',
  },
  balanceModel: 'cycle-summary',
  rows: {
    continuation: 'no-date-in-date-column',
    ignoreLines: ['^SBI Card', '^Page \\d+', '^Total', '^TRANSACTIONS FOR'],
    stopLines: ['^End of Statement', '^Reward Points Summary', '^Important Information'],
  },
};
