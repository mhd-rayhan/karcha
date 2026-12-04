import { parseDate, toIsoDate } from '@/lib/dates';
import { toPaise } from '@/lib/money';
import type { BankId, IsoDate, Paise } from '@/types/brands';
import type { ExtractedDoc, TextItem } from '../extract/types';
import type { ParseResult, RawParsedTxn } from './types';

export function parseGenericStatement(doc: ExtractedDoc): ParseResult {
  // Sort items top-to-bottom, left-to-right
  const items = [...doc.items].sort((a, b) => a.page - b.page || b.y - a.y || a.x0 - b.x0);

  // Group into lines by page & Y
  const lines: Array<{ items: TextItem[]; page: number; y: number }> = [];
  for (const it of items) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - it.y) <= 4 && last.page === it.page) {
      last.items.push(it);
    } else {
      lines.push({ items: [it], page: it.page, y: it.y });
    }
  }

  const txns: RawParsedTxn[] = [];
  let minDate: IsoDate = toIsoDate('2099-12-31')!;
  let maxDate: IsoDate = toIsoDate('1970-01-01')!;

  // Detect optional header positions (Withdrawal / Debit, Deposit / Credit, Dr/Cr, Balance)
  let debitColX: number | null = null;
  let creditColX: number | null = null;
  let drCrColX: number | null = null;
  let balanceColX: number | null = null;

  for (const l of lines.slice(0, 20)) {
    const hasDate = l.items.some((it) => /\b(date|txn date|tran date)\b/i.test(it.text));
    const hasDesc = l.items.some((it) =>
      /\b(description|narration|particulars|remarks|details)\b/i.test(it.text),
    );
    if (hasDate && hasDesc) {
      for (const it of l.items) {
        const text = it.text.trim();
        if (/^(?:dr\s*\/\s*cr|cr\s*\/\s*dr|type)$/i.test(text) && drCrColX === null) {
          drCrColX = (it.x0 + it.x1) / 2;
        } else if (/\b(withdrawal|debit|dr)\b/i.test(text) && debitColX === null) {
          debitColX = (it.x0 + it.x1) / 2;
        } else if (/\b(deposit|credit|cr)\b/i.test(text) && creditColX === null) {
          creditColX = (it.x0 + it.x1) / 2;
        } else if (/\b(balance|closing)\b/i.test(text) && balanceColX === null) {
          balanceColX = (it.x0 + it.x1) / 2;
        }
      }
      break;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.items.length < 2) continue;

    // Look for date in the first cell, or second cell if leading column is a serial index (e.g. S.No.)
    let dateIdx = 0;
    let date = parseDate(l.items[0].text.trim());
    if (!date && /^\d{1,4}\.?$/.test(l.items[0].text.trim()) && l.items.length >= 3) {
      date = parseDate(l.items[1].text.trim());
      if (date) dateIdx = 1;
    }
    if (!date) continue;

    const amountCandidates: Array<{ paise: Paise; midX: number; hasExplicitSign: boolean }> = [];
    const narrationParts: string[] = [];
    let rowDrCrIndicator: 'dr' | 'cr' | null = null;

    for (let tIdx = dateIdx + 1; tIdx < l.items.length; tIdx++) {
      const it = l.items[tIdx];
      const tok = it.text.trim();
      const midX = (it.x0 + it.x1) / 2;

      if (
        (drCrColX !== null && Math.abs(midX - drCrColX) < 110 && /^(?:DR|CR|D|C)\.?$/i.test(tok)) ||
        /^(?:DR|CR)$/i.test(tok)
      ) {
        rowDrCrIndicator = /^C/i.test(tok) ? 'cr' : 'dr';
        continue;
      }

      const numMatch = tok.match(
        /^([+-])?\s*(?:INR|Rs\.?|₹)?\s*\(?([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)\)?\s*(Cr|Dr)?\.?$/i,
      );
      if (numMatch) {
        let p = toPaise(numMatch[2]);
        let hasExplicitSign = false;
        if (numMatch[1] === '-' || /^\(.*\)$/.test(tok) || /Dr/i.test(numMatch[3] || '')) {
          p = -Math.abs(p) as Paise;
          hasExplicitSign = true;
        } else if (numMatch[1] === '+' || /Cr/i.test(numMatch[3] || '')) {
          p = Math.abs(p) as Paise;
          hasExplicitSign = true;
        }
        amountCandidates.push({
          paise: p,
          midX,
          hasExplicitSign,
        });
      } else {
        narrationParts.push(tok);
      }
    }

    if (amountCandidates.length > 0) {
      let amount = amountCandidates[0].paise;
      let balance: Paise | undefined;

      if (balanceColX !== null) {
        const balCandidate = amountCandidates.find((c) => Math.abs(c.midX - balanceColX!) < 110);
        if (balCandidate) balance = balCandidate.paise;

        const nonBal = amountCandidates.filter((c) => c !== balCandidate);
        if (nonBal.length > 0) {
          const picked = nonBal[0];
          amount = picked.paise;
          if (!picked.hasExplicitSign) {
            if (rowDrCrIndicator === 'dr') {
              amount = -Math.abs(amount) as Paise;
            } else if (rowDrCrIndicator === 'cr') {
              amount = Math.abs(amount) as Paise;
            } else if (debitColX !== null && creditColX !== null) {
              const distDebit = Math.abs(picked.midX - debitColX);
              const distCredit = Math.abs(picked.midX - creditColX);
              amount =
                distDebit < distCredit ? (-Math.abs(amount) as Paise) : (Math.abs(amount) as Paise);
            }
          }
        }
      } else {
        if (amountCandidates.length > 1) {
          balance = amountCandidates[amountCandidates.length - 1].paise;
        }
        if (!amountCandidates[0].hasExplicitSign && rowDrCrIndicator) {
          amount =
            rowDrCrIndicator === 'dr' ? (-Math.abs(amount) as Paise) : (Math.abs(amount) as Paise);
        }
      }

      const narration = narrationParts.join(' ').trim() || 'Bank Entry';

      if (date < minDate) minDate = date;
      if (date > maxDate) maxDate = date;

      txns.push({
        date,
        narration,
        amount,
        balanceAfter: balance,
        source: { page: l.page, line: i },
      });
    }
  }

  if (minDate > maxDate) {
    minDate = toIsoDate('2024-01-01')!;
    maxDate = toIsoDate('2024-12-31')!;
  }

  // Derive opening / closing balances if running balance is present
  let opening: Paise | undefined;
  let closing: Paise | undefined;
  if (txns.length > 0) {
    const isDescending = txns.length > 1 && txns[0].date > txns[txns.length - 1].date;
    const earliest = isDescending ? txns[txns.length - 1] : txns[0];
    const latest = isDescending ? txns[0] : txns[txns.length - 1];
    if (earliest.balanceAfter !== undefined) {
      opening = (earliest.balanceAfter - earliest.amount) as Paise;
    }
    if (latest.balanceAfter !== undefined) {
      closing = latest.balanceAfter;
    }
  }

  return {
    statement: {
      accountId: 'generic-account-XXXX',
      periodStart: minDate,
      periodEnd: maxDate,
      opening,
      closing,
      parser: {
        id: 'generic-fallback',
        version: '1.2',
        layoutFingerprint: 'generic-heuristic',
      },
    },
    account: {
      bank: 'Generic' as BankId,
      product: 'savings',
      last4: 'XXXX',
    },
    txns,
    issues: [
      {
        code: 'LAYOUT_UNKNOWN',
        severity: 'warn',
        message:
          'No bank template matched with high confidence. Parsed with best-effort generic table heuristics.',
      },
    ],
  };
}
