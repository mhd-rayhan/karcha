import { useMemo, useState } from 'preact/hooks';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import categoriesJson from '@/data/categories.json';
import { matchesRule } from '@/pipeline/categorise/categoriser';
import { parseNarration } from '@/pipeline/categorise/merchant';
import { addRule, deleteRule, reapplyAllRules, rules, showToast, txns } from '@/store';
import type { CategoryId } from '@/types/brands';
import type { Rule } from '@/types/models';

const categoryNameMap = new Map(categoriesJson.map((c) => [c.id, c.name]));

const RULE_TYPE_LABELS: Record<Rule['type'], string> = {
  contains: 'Narration contains',
  merchant: 'Merchant matches',
  vpa: 'UPI VPA contains',
  regex: 'Regular expression',
};

export function RulesManager() {
  const [pattern, setPattern] = useState('');
  const [ruleType, setRuleType] = useState<Rule['type']>('contains');
  const [targetCategory, setTargetCategory] = useState<CategoryId>('food:cafes' as CategoryId);
  const [error, setError] = useState<string | null>(null);

  const allTxns = txns.value;
  const activeRules = rules.value;

  const previewMatchCount = useMemo(() => {
    const trimmed = pattern.trim();
    if (!trimmed) return 0;

    if (ruleType === 'regex') {
      try {
        new RegExp(trimmed, 'i');
      } catch {
        return -1; // invalid regex indicator
      }
    }

    let count = 0;
    for (const t of allTxns) {
      if (t.flags.includes('transfer')) continue;
      const vpa = ruleType === 'vpa' ? parseNarration(t.narration).vpa : undefined;
      if (matchesRule(t.narration, vpa, { pattern: trimmed, type: ruleType }, t.merchant)) {
        count++;
      }
    }
    return count;
  }, [pattern, ruleType, allTxns]);

  const handleAddRule = (e: Event) => {
    e.preventDefault();
    setError(null);

    const trimmed = pattern.trim();
    if (!trimmed) {
      setError('Enter a keyword, merchant name, VPA, or regex pattern.');
      return;
    }

    if (ruleType === 'regex') {
      try {
        new RegExp(trimmed, 'i');
      } catch {
        setError('Invalid regular expression syntax.');
        return;
      }
    }

    const created = addRule({
      pattern: trimmed,
      type: ruleType,
      targetCategory,
      priority: 'user',
    });

    if (created) {
      const updated = reapplyAllRules(false);
      setPattern('');
      showToast(
        updated > 0
          ? `Rule saved and applied to ${updated} transaction${updated === 1 ? '' : 's'}.`
          : 'Rule saved for future statement imports.',
        'success',
      );
    }
  };

  const handleReapplyAll = () => {
    const updated = reapplyAllRules(false);
    showToast(
      updated > 0
        ? `Re-applied rules: ${updated} transaction${updated === 1 ? '' : 's'} recategorised.`
        : 'All transactions already match active rules.',
    );
  };

  return (
    <Card className="border-border/60">
      <CardHeader className="pb-3 border-b border-border/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Categorization Rules
              </CardTitle>
              <Badge variant="secondary" className="text-[10px]">
                {activeRules.length} active
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Custom rules take highest priority over learned edits and the bundled Indian merchant
              dictionary.
            </p>
          </div>
          {allTxns.length > 0 && activeRules.length > 0 && (
            <Button variant="outline" size="sm" className="shrink-0" onClick={handleReapplyAll}>
              Re-apply All Rules
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-5">
        <form onSubmit={handleAddRule} className="space-y-3">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-3 space-y-1">
              <label htmlFor="rule-type" className="text-[11px] font-medium text-muted-foreground">
                Match Type
              </label>
              <Select
                id="rule-type"
                value={ruleType}
                onChange={(e: any) => setRuleType(e.target.value as Rule['type'])}
              >
                <option value="contains">Contains text</option>
                <option value="merchant">Merchant</option>
                <option value="vpa">UPI VPA</option>
                <option value="regex">Regex</option>
              </Select>
            </div>

            <div className="sm:col-span-5 space-y-1">
              <label
                htmlFor="rule-pattern"
                className="text-[11px] font-medium text-muted-foreground"
              >
                Pattern
              </label>
              <Input
                id="rule-pattern"
                type="text"
                value={pattern}
                onInput={(e: any) => setPattern(e.target.value)}
                placeholder={
                  ruleType === 'vpa'
                    ? 'e.g. swiggy@axisbank'
                    : ruleType === 'regex'
                      ? 'e.g. ^UPI/(ZEPTO|BLINKIT)'
                      : 'e.g. BLUE TOKAI or CULT.FIT'
                }
              />
            </div>

            <div className="sm:col-span-4 space-y-1">
              <label
                htmlFor="rule-category"
                className="text-[11px] font-medium text-muted-foreground"
              >
                Assign Category
              </label>
              <Select
                id="rule-category"
                value={targetCategory}
                onChange={(e: any) => setTargetCategory(e.target.value as CategoryId)}
              >
                {categoriesJson.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.parent ? `  ↳ ${cat.name}` : cat.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-xs text-muted-foreground">
              {pattern.trim() ? (
                previewMatchCount === -1 ? (
                  <span className="text-destructive">Invalid regular expression</span>
                ) : (
                  <span>
                    Matches{' '}
                    <strong className="font-mono text-foreground num">{previewMatchCount}</strong>{' '}
                    existing transaction{previewMatchCount === 1 ? '' : 's'}
                  </span>
                )
              ) : (
                <span>Type a pattern to preview matches across loaded transactions.</span>
              )}
            </div>

            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={!pattern.trim() || previewMatchCount === -1}
            >
              Save &amp; Apply Rule
            </Button>
          </div>
        </form>

        {/* Active Rules Table */}
        <div className="border-t border-border/50 pt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Active Rules ({activeRules.length})
            </span>
          </div>

          {activeRules.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">
              No custom or learned rules yet. Add a rule above or edit a transaction&apos;s category
              to learn automatically.
            </p>
          ) : (
            <div className="divide-y divide-border/50 border border-border/60 rounded-lg overflow-hidden">
              {activeRules.map((r) => (
                <div
                  key={r.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-card hover:bg-muted/20 transition-colors text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-medium text-foreground truncate">
                        {r.pattern}
                      </span>
                      <span className="text-[11px] text-muted-foreground">→</span>
                      <Badge variant="secondary" className="text-[10px] font-normal">
                        {categoryNameMap.get(r.targetCategory) || r.targetCategory}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <span>{RULE_TYPE_LABELS[r.type]}</span>
                      <Badge
                        variant={r.priority === 'user' ? 'default' : 'outline'}
                        className="text-[9px] px-1.5 py-0"
                      >
                        {r.priority === 'user' ? 'Custom' : 'Learned'}
                      </Badge>
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      deleteRule(r.id);
                      showToast('Rule deleted.');
                    }}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
