import type { CategoryId, Paise } from '@/types/brands';
import type { CategorySource, Rule, TxnChannel, TxnFlag } from '@/types/models';
import { getCanonicalMerchant, parseNarration } from './merchant';

export interface CategoriseResult {
  category: CategoryId;
  categoryRuleId?: string;
  categorySource: CategorySource;
  merchant?: string;
  channel: TxnChannel;
  ref?: string;
  flags: TxnFlag[];
}

const FEE_KEYWORDS = [
  'ANNUAL FEE',
  'GST ON',
  'BANK CHARGES',
  'FINANCE CHARGE',
  'LATE PAYMENT',
  'FOREX MARKUP',
  'INTEREST CHG',
  'IMPS CHG',
  'SMS ALERT',
  'MIN BAL',
  'NON MAINTENANCE',
  'CONVENIENCE FEE',
  'FUEL SURCHARGE',
  'CASH ADVANCE FEE',
  'OVERLIMIT FEE',
  'CHEQUE RETURN',
  'ECS RETURN',
  'NACH RETURN',
  'DEBIT CARD CHG',
  'CARD RENEWAL',
];

export function categoriseTxn(
  narration: string,
  amount: Paise,
  activeRules: Rule[],
): CategoriseResult {
  const norm = narration.trim();
  const upper = norm.toUpperCase();
  const parsed = parseNarration(norm);
  const flags: TxnFlag[] = [];

  // Fee flag detection (only outflows or explicit fee narrations)
  if (amount <= 0 && FEE_KEYWORDS.some((kw) => upper.includes(kw))) {
    flags.push('fee');
  }

  const canonical = getCanonicalMerchant(norm);
  const resolvedMerchant = canonical.merchantName || parsed.payee || parsed.cleanMerchant;

  // 1. Check User Rules
  const userRules = activeRules.filter((r) => r.priority === 'user');
  for (const rule of userRules) {
    if (matchesRule(norm, parsed.vpa, rule, resolvedMerchant)) {
      return {
        category: rule.targetCategory,
        categoryRuleId: rule.id,
        categorySource: 'user-rule',
        merchant: resolvedMerchant,
        channel: parsed.channel,
        ref: parsed.ref,
        flags,
      };
    }
  }

  // 2. Check Learned Rules
  const learnedRules = activeRules.filter((r) => r.priority === 'learned');
  for (const rule of learnedRules) {
    if (matchesRule(norm, parsed.vpa, rule, resolvedMerchant)) {
      return {
        category: rule.targetCategory,
        categoryRuleId: rule.id,
        categorySource: 'learned',
        merchant: resolvedMerchant,
        channel: parsed.channel,
        ref: parsed.ref,
        flags,
      };
    }
  }

  // 3. Bundled Merchant Dictionary
  if (canonical.categoryId) {
    return {
      category: canonical.categoryId as CategoryId,
      categorySource: 'bundled',
      merchant: canonical.merchantName,
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  // 4. Default rules based on channel, fee flags, or amount direction
  if (flags.includes('fee')) {
    return {
      category: 'fees:bank_charges' as CategoryId,
      categorySource: 'bundled',
      merchant: resolvedMerchant,
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  if (parsed.channel === 'atm') {
    return {
      category: 'cash:atm' as CategoryId,
      categorySource: 'bundled',
      merchant: 'ATM Cash Withdrawal',
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  if (
    amount > 0 &&
    (upper.includes('SALARY') || upper.includes('SAL ') || upper.includes('PAYROLL'))
  ) {
    return {
      category: 'income:salary' as CategoryId,
      categorySource: 'bundled',
      merchant: 'Employer Salary',
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  if (
    amount > 0 &&
    (upper.includes('INT.PD') || upper.includes('INTEREST PAID') || upper.includes('SB INT'))
  ) {
    return {
      category: 'income:interest' as CategoryId,
      categorySource: 'bundled',
      merchant: 'Bank Interest',
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  if (amount > 0 && (upper.includes('DIVIDEND') || upper.includes('ACH CR DIV'))) {
    return {
      category: 'income:dividend' as CategoryId,
      categorySource: 'bundled',
      merchant: resolvedMerchant || 'Dividend Payout',
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  if (
    amount > 0 &&
    (upper.includes('CASHBACK') ||
      upper.includes('REWARD REDEMPTION') ||
      upper.includes('TAX REFUND') ||
      upper.includes('REFUND'))
  ) {
    return {
      category: 'income:refund' as CategoryId,
      categorySource: 'bundled',
      merchant: resolvedMerchant || 'Refund / Cashback',
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  if (
    amount < 0 &&
    /\b(?:HOUSE\s+RENT|FLAT\s+RENT|HOME\s+RENT|RENT\s+PAYMENT|APARTMENT.*RENT)\b/i.test(upper)
  ) {
    return {
      category: 'housing:rent' as CategoryId,
      categorySource: 'bundled',
      merchant: resolvedMerchant,
      channel: parsed.channel,
      ref: parsed.ref,
      flags,
    };
  }

  return {
    category: 'uncategorised' as CategoryId,
    categorySource: 'none',
    merchant: resolvedMerchant,
    channel: parsed.channel,
    ref: parsed.ref,
    flags,
  };
}

export function matchesRule(
  narration: string,
  vpa: string | undefined,
  rule: Pick<Rule, 'pattern' | 'type'>,
  merchant?: string,
): boolean {
  const pattern = rule.pattern.trim();
  if (!pattern) return false;
  const lowerPattern = pattern.toLowerCase();
  const text = narration.toLowerCase();

  switch (rule.type) {
    case 'merchant':
      return Boolean(merchant?.toLowerCase().includes(lowerPattern)) || text.includes(lowerPattern);
    case 'contains':
      return text.includes(lowerPattern) || Boolean(merchant?.toLowerCase().includes(lowerPattern));
    case 'vpa':
      return Boolean(vpa?.toLowerCase().includes(lowerPattern)) || text.includes(lowerPattern);
    case 'regex':
      try {
        return new RegExp(pattern, 'i').test(narration);
      } catch {
        return false;
      }
    default:
      return false;
  }
}
