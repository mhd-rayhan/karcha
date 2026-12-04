import { useEffect, useRef, useState } from 'preact/hooks';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useTheme } from '@/hooks/use-theme';
import {
  exportRulesBackup,
  exportWorkspaceBackup,
  parseAndValidateBackup,
  type ValidatedBackup,
} from '@/lib/backup';
import { generateRedactedDiagnostics } from '@/lib/diagnostics';
import { downloadFile } from '@/lib/export';
import {
  accounts,
  clearAllData,
  importRulesPack,
  restoreWorkspaceState,
  rules,
  settings,
  showToast,
  statements,
  txns,
  updateAccountLabel,
  updateSettings,
} from '@/store';
import { getAccountDisplayName } from '@/store/selectors';
import { RulesManager } from './RulesManager';

const MULTIPLIER_OPTIONS = [2, 3, 4, 5];

export function SettingsView() {
  const { theme, setTheme } = useTheme();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<ValidatedBackup | null>(null);
  const [selectedDiagStmtId, setSelectedDiagStmtId] = useState<string>('');
  const [labelDrafts, setLabelDrafts] = useState<Record<string, string>>({});
  const backupInputRef = useRef<HTMLInputElement>(null);

  const stmtList = statements.value;
  const accList = accounts.value;
  const ruleList = rules.value;
  const currentSettings = settings.value;

  useEffect(() => {
    if (stmtList.length > 0 && !stmtList.some((s) => s.id === selectedDiagStmtId)) {
      setSelectedDiagStmtId(stmtList[0].id);
    }
  }, [stmtList, selectedDiagStmtId]);

  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    for (const acc of accList) {
      nextDrafts[acc.id] = acc.label || '';
    }
    setLabelDrafts(nextDrafts);
  }, [accList]);

  const handleTogglePersistence = async (enabled: boolean) => {
    await updateSettings({ persistence: enabled ? 'device' : 'session' });
    showToast(
      enabled
        ? 'Device persistence enabled. Data is stored locally in IndexedDB.'
        : 'Switched to session-only mode and wiped local IndexedDB.',
    );
  };

  const handleExportDiagnostics = () => {
    if (stmtList.length === 0) return;
    const target = stmtList.find((s) => s.id === selectedDiagStmtId) || stmtList[0];
    const diag = generateRedactedDiagnostics(target, txns.value);
    downloadFile(diag, `kharcha_diagnostics_${target.id}.json`, 'application/json');
    showToast('Redacted diagnostics JSON downloaded.', 'success');
  };

  const handleExportWorkspace = () => {
    const json = exportWorkspaceBackup({
      accounts: accList,
      statements: stmtList,
      txns: txns.value,
      rules: ruleList,
      settings: currentSettings,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(json, `kharcha_workspace_${stamp}.json`, 'application/json');
    showToast('Full workspace backup JSON downloaded.', 'success');
  };

  const handleExportRules = () => {
    if (ruleList.length === 0) return;
    const json = exportRulesBackup(ruleList);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(json, `kharcha_rules_${stamp}.json`, 'application/json');
    showToast('Categorization rules JSON downloaded.', 'success');
  };

  const handleBackupFileSelected = async (e: any) => {
    const file = e.target?.files?.[0] as File | undefined;
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const validated = parseAndValidateBackup(text);
      setPendingBackup(validated);
    } catch (err: any) {
      showToast(err?.message || 'Failed to read backup file.', 'warn');
    }
  };

  const handleConfirmRestoreBackup = () => {
    if (!pendingBackup) return;
    const backup = pendingBackup;
    setPendingBackup(null);

    if (backup.kind === 'workspace') {
      restoreWorkspaceState({
        accounts: backup.accounts,
        statements: backup.statements,
        txns: backup.txns,
        rules: backup.rules,
        settings: backup.settings,
      });
      if (backup.settings.theme) {
        setTheme(backup.settings.theme);
      }
      showToast(
        `Restored ${backup.statements.length} statement${backup.statements.length === 1 ? '' : 's'}, ${backup.txns.length} transactions, and ${backup.rules.length} rules.`,
        'success',
      );
      return;
    }

    const { addedRules, updatedTxns } = importRulesPack(backup.rules);
    showToast(
      `Imported ${addedRules} new rule${addedRules === 1 ? '' : 's'}${updatedTxns > 0 ? ` and recategorised ${updatedTxns} transaction${updatedTxns === 1 ? '' : 's'}` : ''}.`,
      'success',
    );
  };

  return (
    <div className="max-w-3xl mx-auto py-8 px-4 sm:px-6 space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Settings &amp; Privacy
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Manage appearance, categorization rules, analysis thresholds, and local browser storage
        </p>
      </div>

      {/* 1. Appearance */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 border-b border-border/40">
          <CardTitle className="text-sm font-semibold text-foreground">Appearance</CardTitle>
          <p className="text-xs text-muted-foreground">
            Choose between light, dark, or your system default theme
          </p>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="flex rounded-md border border-input p-0.5 bg-muted/30 w-full sm:w-64">
            {(['light', 'dark', 'system'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`flex-1 rounded py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  theme === mode
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2. Categorization Rules Manager */}
      <RulesManager />

      {/* 3. Account Nicknames (shown when accounts exist) */}
      {accList.length > 0 && (
        <Card className="border-border/60">
          <CardHeader className="pb-3 border-b border-border/40">
            <CardTitle className="text-sm font-semibold text-foreground">
              Account Nicknames
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Give imported bank accounts or credit cards friendly names across all dashboards and
              filters.
            </p>
          </CardHeader>
          <CardContent className="pt-4 space-y-3">
            {accList.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between"
              >
                <div className="flex items-center gap-2 min-w-[180px]">
                  <span className="text-xs font-semibold text-foreground">
                    {acc.bank} ••{acc.last4}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {acc.product === 'card'
                      ? 'Credit Card'
                      : acc.product === 'current'
                        ? 'Current'
                        : 'Savings'}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 flex-1 max-w-sm">
                  <Input
                    aria-label={`Nickname for ${acc.bank} ${acc.last4}`}
                    type="text"
                    value={labelDrafts[acc.id] ?? ''}
                    onInput={(e: any) =>
                      setLabelDrafts((prev) => ({ ...prev, [acc.id]: e.target.value }))
                    }
                    placeholder={`${acc.bank} ••${acc.last4}`}
                    className="h-8 text-xs"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      updateAccountLabel(acc.id, labelDrafts[acc.id] ?? '');
                      showToast('Account nickname updated.', 'success');
                    }}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 4. Analysis Preferences */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 border-b border-border/40">
          <CardTitle className="text-sm font-semibold text-foreground">
            Analysis Preferences
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Control ignored-row visibility and unusual spending sensitivity
          </p>
        </CardHeader>
        <CardContent className="pt-4 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <label
                htmlFor="setting-hide-ignored"
                className="text-xs font-medium text-foreground block cursor-pointer"
              >
                Hide ignored rows in Transactions table
              </label>
              <span className="text-[11px] text-muted-foreground block">
                Ignored rows are always excluded from KPIs and tie-out; enable to hide them from the
                ledger too.
              </span>
            </div>
            <input
              id="setting-hide-ignored"
              type="checkbox"
              checked={currentSettings.hideIgnoredRows}
              onChange={(e: any) => updateSettings({ hideIgnoredRows: e.target.checked })}
              className="h-4 w-4 rounded border-border text-primary focus:ring-ring cursor-pointer shrink-0"
            />
          </div>

          <div className="pt-4 border-t border-border/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-foreground block">
                Unusual spend spike threshold
              </span>
              <span className="text-[11px] text-muted-foreground block">
                Flag outflows greater than this multiple of your median spend (minimum ₹1,000)
              </span>
            </div>
            <div className="flex rounded-md border border-input p-0.5 bg-muted/30 w-full sm:w-48">
              {MULTIPLIER_OPTIONS.map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => updateSettings({ unusualMultiplier: mult })}
                  className={`flex-1 rounded py-1 text-xs font-mono font-medium transition-colors cursor-pointer num ${
                    currentSettings.unusualMultiplier === mult
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {mult}×
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 5. Device Persistence */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 border-b border-border/40">
          <CardTitle className="text-sm font-semibold text-foreground">
            Device Persistence
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            By default, Kharcha runs in memory only. Enable below to keep data across reloads.
          </p>
        </CardHeader>
        <CardContent className="pt-4 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 max-w-md">
              <label
                htmlFor="setting-device-persistence"
                className="text-xs font-medium text-foreground block cursor-pointer"
              >
                Keep data on this device (IndexedDB)
              </label>
              <span className="text-[11px] text-muted-foreground block">
                When turned off, local IndexedDB storage is wiped immediately and all data
                disappears when you close or reload this tab.
              </span>
            </div>
            <input
              id="setting-device-persistence"
              type="checkbox"
              checked={currentSettings.persistence === 'device'}
              onChange={(e: any) => handleTogglePersistence(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-ring cursor-pointer shrink-0"
            />
          </div>

          <div className="pt-4 border-t border-border/50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-destructive block">
                Clear All Local Data
              </span>
              <span className="text-[11px] text-muted-foreground block">
                Erases all imported statements, accounts, transactions, and rules from memory and
                IndexedDB.
              </span>
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setConfirmClearOpen(true)}
              disabled={stmtList.length === 0 && txns.value.length === 0 && accList.length === 0}
            >
              Erase Everything
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 6. Local Workspace & Rules Backup */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 border-b border-border/40">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold text-foreground">
              Workspace Backup &amp; Restore
            </CardTitle>
            <Badge variant="outline" className="text-[10px] font-mono">
              Local JSON
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Export or restore your full workspace (accounts, statements, manual edits, and rules) or
            share a rules pack across devices—strictly offline.
          </p>
        </CardHeader>
        <CardContent className="pt-4 space-y-3">
          <input
            ref={backupInputRef}
            id="backup-json-upload"
            type="file"
            accept=".json,application/json"
            onChange={handleBackupFileSelected}
            className="sr-only"
            aria-label="Import Kharcha backup or rules JSON"
          />
          <p className="text-xs text-muted-foreground leading-relaxed">
            Backups are validated locally before applying and never include PDF passwords. Restoring
            a workspace backup replaces your current in-memory session; importing a rules pack
            merges new rules without touching manual edits.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportWorkspace}
              disabled={stmtList.length === 0 && ruleList.length === 0}
            >
              Export Workspace (JSON)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportRules}
              disabled={ruleList.length === 0}
            >
              Export Rules ({ruleList.length})
            </Button>
            <Button variant="secondary" size="sm" onClick={() => backupInputRef.current?.click()}>
              Import Backup / Rules (JSON)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 7. Support & Diagnostics */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 border-b border-border/40">
          <CardTitle className="text-sm font-semibold text-foreground">
            Support &amp; Diagnostics
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Export PII-redacted layout metadata when reporting parser issues or requesting a new
            bank template.
          </p>
        </CardHeader>
        <CardContent className="pt-4 space-y-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Diagnostics strictly exclude narrations, amounts, account numbers, and dates. Only
            parser template IDs, issue codes, and row counts are included.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {stmtList.length > 1 && (
              <Select
                aria-label="Select statement for diagnostics"
                value={selectedDiagStmtId}
                onChange={(e: any) => setSelectedDiagStmtId(e.target.value)}
                className="h-8 text-xs w-auto min-w-[220px]"
              >
                {stmtList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getAccountDisplayName(s.accountId)} ({s.periodStart})
                  </option>
                ))}
              </Select>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportDiagnostics}
              disabled={stmtList.length === 0}
            >
              Download Redacted Diagnostics (JSON)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 7. Verifiable Privacy Guarantee */}
      <Card className="border-border/60 bg-muted/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-semibold text-foreground uppercase tracking-wider">
            Verifiable Privacy Guarantee
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground">
            &ldquo;Statements are parsed entirely inside this browser tab and never uploaded. You
            can verify this in your browser&apos;s Network inspector.&rdquo;
          </p>
          <p>
            PDF unlocking, Excel/CSV extraction, accounting tie-out, and categorization run locally
            in Web Workers and memory-only closures.
          </p>
        </CardContent>
      </Card>

      {/* 8. Open Source */}
      <Card className="border-border/60">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">Open Source</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>
            Kharcha is open-source software. Inspect the code, verify the zero-cloud guarantee, or
            contribute bank templates on GitHub.
          </p>
          <a
            href="https://github.com/mhd-rayhan/karcha"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background text-xs font-medium text-foreground hover:bg-accent/10 transition-colors shrink-0"
          >
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fillRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                clipRule="evenodd"
              />
            </svg>
            GitHub Repository
          </a>
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={confirmClearOpen}
        title="Erase All Local Data"
        description="This permanently removes all imported statements, accounts, transactions, and custom rules from memory and IndexedDB. This action cannot be undone."
        confirmLabel="Erase Everything"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          clearAllData();
          showToast('All local workspace data erased.');
        }}
      />

      <ConfirmDialog
        isOpen={pendingBackup !== null}
        title={
          pendingBackup?.kind === 'workspace'
            ? 'Restore Workspace Backup'
            : 'Import Categorization Rules'
        }
        description={
          pendingBackup?.kind === 'workspace'
            ? `Replace your current session with ${pendingBackup.accounts.length} account${pendingBackup.accounts.length === 1 ? '' : 's'}, ${pendingBackup.statements.length} statement${pendingBackup.statements.length === 1 ? '' : 's'}, ${pendingBackup.txns.length} transaction${pendingBackup.txns.length === 1 ? '' : 's'}, and ${pendingBackup.rules.length} rule${pendingBackup.rules.length === 1 ? '' : 's'}?`
            : pendingBackup?.kind === 'rules'
              ? `Merge ${pendingBackup.rules.length} categorization rule${pendingBackup.rules.length === 1 ? '' : 's'} into your workspace and reapply them to auto-categorised transactions?`
              : ''
        }
        confirmLabel={pendingBackup?.kind === 'workspace' ? 'Restore Workspace' : 'Import Rules'}
        variant="primary"
        onCancel={() => setPendingBackup(null)}
        onConfirm={handleConfirmRestoreBackup}
      />
    </div>
  );
}
