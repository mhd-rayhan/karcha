import { type DateRangePreset, filterDateEnd, filterDatePreset, filterDateStart } from '@/store';

const PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'all', label: 'All' },
  { id: '30d', label: '30D' },
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: 'custom', label: 'Custom' },
];

export function DateRangeBar() {
  const active = filterDatePreset.value;

  return (
    <div className="flex flex-wrap items-center gap-2 no-print">
      <div
        role="group"
        aria-label="Date range filter"
        className="inline-flex rounded-md border border-input p-0.5 bg-muted/30"
      >
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              filterDatePreset.value = p.id;
              if (p.id !== 'custom') {
                filterDateStart.value = '';
                filterDateEnd.value = '';
              }
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active === p.id
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {active === 'custom' && (
        <div className="flex items-center gap-1.5 text-xs">
          <input
            type="date"
            aria-label="Start date"
            value={filterDateStart.value}
            onInput={(e: any) => (filterDateStart.value = e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs font-mono text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <span className="text-muted-foreground">to</span>
          <input
            type="date"
            aria-label="End date"
            value={filterDateEnd.value}
            onInput={(e: any) => (filterDateEnd.value = e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs font-mono text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
      )}
    </div>
  );
}
