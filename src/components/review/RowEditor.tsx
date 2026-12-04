import { useEffect, useState } from 'preact/hooks';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import categoriesJson from '@/data/categories.json';
import { toIsoDate } from '@/lib/dates';
import { paiseToRupees, toPaise } from '@/lib/money';
import { showToast, updateTxn } from '@/store';
import type { CategoryId, Paise } from '@/types/brands';
import type { Txn, TxnFlag } from '@/types/models';

export function RowEditor({
  txn,
  isOpen,
  onClose,
}: {
  txn: Txn | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [date, setDate] = useState('');
  const [merchant, setMerchant] = useState('');
  const [narration, setNarration] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [isCredit, setIsCredit] = useState(false);
  const [category, setCategory] = useState<CategoryId>('uncategorised' as CategoryId);
  const [isIgnored, setIsIgnored] = useState(false);
  const [isTransfer, setIsTransfer] = useState(false);
  const [applyToSimilar, setApplyToSimilar] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!txn) return;
    setDate(txn.date);
    setMerchant(txn.merchant || '');
    setNarration(txn.narration);
    setAmountRupees(Math.abs(paiseToRupees(txn.amount)).toFixed(2));
    setIsCredit(txn.amount > 0);
    setCategory(txn.category);
    setIsIgnored(txn.flags.includes('ignored'));
    setIsTransfer(txn.flags.includes('transfer'));
    setApplyToSimilar(Boolean(txn.merchant));
    setError(null);
  }, [txn, isOpen]);

  if (!txn) return null;

  const handleSave = (e: Event) => {
    e.preventDefault();
    setError(null);

    const validIso = toIsoDate(date.trim());
    if (!validIso) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }

    const numericAmount = Number(amountRupees);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid positive amount greater than 0.');
      return;
    }

    const trimmedNarration = narration.trim();
    if (!trimmedNarration) {
      setError('Narration cannot be empty.');
      return;
    }

    const parsedPaise = toPaise(numericAmount);
    const finalAmount = (isCredit ? parsedPaise : -parsedPaise) as Paise;

    const nextFlags = new Set<TxnFlag>(txn.flags);
    if (isIgnored) nextFlags.add('ignored');
    else nextFlags.delete('ignored');

    if (isTransfer) nextFlags.add('transfer');
    else nextFlags.delete('transfer');

    updateTxn(
      txn.id,
      {
        date: validIso,
        merchant: merchant.trim() || undefined,
        narration: trimmedNarration,
        amount: finalAmount,
        category,
        categorySource: 'manual',
        flags: Array.from(nextFlags),
      },
      applyToSimilar && Boolean(merchant.trim() || txn.merchant),
    );

    showToast('Transaction updated and tie-out recalculated.', 'success');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Transaction"
      description={`Ref ID: ${txn.id.slice(0, 14)}`}
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="edit-date" className="text-xs font-medium text-foreground">
              Date (YYYY-MM-DD)
            </label>
            <Input
              id="edit-date"
              type="date"
              value={date}
              onInput={(e: any) => setDate(e.target.value)}
              className="font-mono"
              required
            />
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-foreground block">Direction</span>
            <div className="flex rounded-md border border-input p-0.5 bg-muted/40 h-9">
              <button
                type="button"
                onClick={() => setIsCredit(false)}
                className={`flex-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  !isCredit ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
                }`}
              >
                Withdrawal
              </button>
              <button
                type="button"
                onClick={() => setIsCredit(true)}
                className={`flex-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  isCredit ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
                }`}
              >
                Deposit
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="edit-amount" className="text-xs font-medium text-foreground">
              Amount (₹ Rupees)
            </label>
            <Input
              id="edit-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amountRupees}
              onInput={(e: any) => setAmountRupees(e.target.value)}
              className="font-mono num"
              required
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="edit-merchant" className="text-xs font-medium text-foreground">
              Merchant / Payee
            </label>
            <Input
              id="edit-merchant"
              type="text"
              value={merchant}
              onInput={(e: any) => setMerchant(e.target.value)}
              placeholder="e.g. Swiggy, Netflix"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="edit-narration" className="text-xs font-medium text-foreground">
            Narration / Description
          </label>
          <Input
            id="edit-narration"
            type="text"
            value={narration}
            onInput={(e: any) => setNarration(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="edit-category" className="text-xs font-medium text-foreground">
            Category
          </label>
          <Select
            id="edit-category"
            value={category}
            onChange={(e: any) => setCategory(e.target.value as CategoryId)}
          >
            {categoriesJson.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.parent ? `  ↳ ${cat.name}` : cat.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-2 pt-1 border-t border-border">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isTransfer}
                onChange={(e: any) => setIsTransfer(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary focus:ring-ring"
              />
              Self-Transfer (exclude from spend)
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isIgnored}
                onChange={(e: any) => setIsIgnored(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary focus:ring-ring"
              />
              Ignore row
            </label>
          </div>

          {(merchant.trim() || txn.merchant) && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground select-none cursor-pointer">
              <input
                id="apply-similar"
                type="checkbox"
                checked={applyToSimilar}
                onChange={(e: any) => setApplyToSimilar(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary focus:ring-ring"
              />
              <span>
                Learn rule &amp; apply category to similar transactions from &ldquo;
                {merchant.trim() || txn.merchant}&rdquo;
              </span>
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit">
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
