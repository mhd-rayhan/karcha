import type { BankTemplate } from '@/pipeline/parse/types';
import type { BankId } from '@/types/brands';

export const axisCardTemplate: BankTemplate = {
  id: 'axis-card',
  version: 1,
  bank: 'AXIS' as BankId,
  product: 'card',
  detect: {
    allOf: ['AXIS BANK', 'CARD'],
    anyOf: [
      'Credit Card Statement',
      'Payment Due Date',
      'Total Payment Due',
      'Minimum Amount Due',
      'EDGE Reward Points',
    ],
  },
  header: {
    date: ['Date', 'Txn Date', 'Transaction Date'],
    narration: ['Transaction Details', 'Transaction Description', 'Description', 'Particulars'],
    amount: ['Amount (Rs.)', 'Amount (INR)', 'Amount'],
  },
  dates: {
    formats: ['DD/MM/YYYY', 'DD-MM-YYYY', 'DD/MM/YY'],
  },
  amounts: {
    style: 'drcr-suffix',
  },
  balanceModel: 'cycle-summary',
  rows: {
    continuation: 'no-date-in-date-column',
    ignoreLines: ['^AXIS BANK', '^Card Number', '^Credit Card Statement', '^Page \\d+'],
  },
};
