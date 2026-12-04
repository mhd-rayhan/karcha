import { useEffect } from 'preact/hooks';
import { ImportView } from '@/components/import/ImportView';
import { PasswordDialog } from '@/components/import/PasswordDialog';
import { OverviewView } from '@/components/overview/OverviewView';
import { RecurringView } from '@/components/recurring/RecurringView';
import { ReviewView } from '@/components/review/ReviewView';
import { SettingsView } from '@/components/settings/SettingsView';
import { TransactionsView } from '@/components/transactions/TransactionsView';
import { Badge } from '@/components/ui/Badge';
import { Logo } from '@/components/ui/Logo';
import { useTheme } from '@/hooks/use-theme';
import { activeTab, hasUnsavedData, settings, statements, toastNotice } from '@/store';
import { loadFromDB } from '@/store/persistence';

export function App() {
  const { effectiveTheme, toggleTheme } = useTheme();

  // Try loading saved state on startup if enabled
  useEffect(() => {
    loadFromDB().then((hasData) => {
      if (hasData && activeTab.value === 'import') {
        activeTab.value = 'overview';
      }
    });
  }, []);

  // Unload warning for session-only data
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedData.value && settings.value.persistence === 'session') {
        e.preventDefault();
        e.returnValue =
          'You have unsaved statement data in this session. Are you sure you want to exit?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const hasData = statements.value.length > 0;
  const currentTab = activeTab.value;
  const totalIssues = statements.value.reduce((acc, s) => acc + s.issues.length, 0);
  const toast = toastNotice.value;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/80 backdrop-blur-md no-print">
        <div className="max-w-7xl mx-auto flex h-14 items-center justify-between px-4 sm:px-6 gap-4">
          {/* Brand */}
          <div className="flex items-center space-x-2.5 shrink-0">
            <button
              type="button"
              onClick={() => (activeTab.value = hasData ? 'overview' : 'import')}
              className="flex items-center space-x-2 outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md cursor-pointer"
            >
              <Logo size={26} />
              <span className="font-bold text-base tracking-tight text-foreground">Kharcha</span>
            </button>
            <Badge
              variant="outline"
              className="hidden sm:inline-flex text-[10px] font-medium text-muted-foreground"
            >
              Local-Only
            </Badge>
          </div>

          {/* Primary Navigation (Desktop) */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center space-x-1">
            <NavButton
              label="Import"
              active={currentTab === 'import'}
              onClick={() => (activeTab.value = 'import')}
            />
            <NavButton
              label="Overview"
              active={currentTab === 'overview'}
              disabled={!hasData}
              onClick={() => (activeTab.value = 'overview')}
            />
            <NavButton
              label="Transactions"
              active={currentTab === 'transactions'}
              disabled={!hasData}
              onClick={() => (activeTab.value = 'transactions')}
            />
            <NavButton
              label="Review"
              issueCount={totalIssues}
              active={currentTab === 'review'}
              disabled={!hasData}
              onClick={() => (activeTab.value = 'review')}
            />
            <NavButton
              label="Intelligence"
              active={currentTab === 'intelligence'}
              disabled={!hasData}
              onClick={() => (activeTab.value = 'intelligence')}
            />
            <NavButton
              label="Settings"
              active={currentTab === 'settings'}
              onClick={() => (activeTab.value = 'settings')}
            />
          </nav>

          {/* Right Actions */}
          <div className="flex items-center space-x-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
              }
              title={effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="h-8 w-8 rounded-md border border-border bg-background flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            >
              {effectiveTheme === 'dark' ? (
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                  />
                </svg>
              ) : (
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="flex md:hidden items-center space-x-1 overflow-x-auto border-t border-border/60 px-3 py-1.5"
        >
          <NavButton
            label="Import"
            active={currentTab === 'import'}
            onClick={() => (activeTab.value = 'import')}
          />
          <NavButton
            label="Overview"
            active={currentTab === 'overview'}
            disabled={!hasData}
            onClick={() => (activeTab.value = 'overview')}
          />
          <NavButton
            label="Transactions"
            active={currentTab === 'transactions'}
            disabled={!hasData}
            onClick={() => (activeTab.value = 'transactions')}
          />
          <NavButton
            label="Review"
            issueCount={totalIssues}
            active={currentTab === 'review'}
            disabled={!hasData}
            onClick={() => (activeTab.value = 'review')}
          />
          <NavButton
            label="Intelligence"
            active={currentTab === 'intelligence'}
            disabled={!hasData}
            onClick={() => (activeTab.value = 'intelligence')}
          />
          <NavButton
            label="Settings"
            active={currentTab === 'settings'}
            onClick={() => (activeTab.value = 'settings')}
          />
        </nav>
      </header>

      {/* Main View Area */}
      <main className="flex-1">
        {currentTab === 'import' && <ImportView />}
        {currentTab === 'overview' && <OverviewView />}
        {currentTab === 'transactions' && <TransactionsView />}
        {currentTab === 'review' && <ReviewView />}
        {currentTab === 'intelligence' && <RecurringView />}
        {currentTab === 'settings' && <SettingsView />}
      </main>

      {/* Global Password Dialog */}
      <PasswordDialog />

      {/* Transient Toast Notice */}
      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-4 right-4 z-50 no-print">
          <div className="rounded-lg border border-border bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-md flex items-center space-x-2">
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => (toastNotice.value = null)}
              aria-label="Dismiss notification"
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-border/60 py-4 px-4 text-center text-xs text-muted-foreground flex flex-wrap items-center justify-center gap-x-2 gap-y-1 no-print">
        <span>Kharcha — 100% Client-Side Statement Analyzer</span>
        <span>•</span>
        <span>
          {settings.value.persistence === 'device'
            ? 'Stored locally in IndexedDB'
            : 'Session-only in-memory storage'}
        </span>
        <span>•</span>
        <a
          href="https://github.com/mhd-rayhan/karcha"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-foreground underline underline-offset-2 transition-colors"
        >
          GitHub
        </a>
      </footer>
    </div>
  );
}

function NavButton({
  label,
  active,
  disabled,
  issueCount,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  issueCount?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex items-center space-x-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 select-none ${
        active
          ? 'bg-secondary text-foreground font-semibold'
          : disabled
            ? 'text-muted-foreground/40 cursor-not-allowed'
            : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer'
      }`}
    >
      <span>{label}</span>
      {issueCount !== undefined && issueCount > 0 && (
        <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
          {issueCount}
        </Badge>
      )}
    </button>
  );
}
