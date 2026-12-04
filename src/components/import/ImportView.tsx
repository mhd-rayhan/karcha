import { useRef, useState } from 'preact/hooks';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { importQueue, isProcessing, useFileImport } from '@/hooks/use-file-import';
import { buildSampleStatementFiles } from '@/lib/sample-data';

const SUPPORTED_BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'SBI & SBI Card',
  'Kotak Mahindra',
  'Axis Bank & Card',
  'Bank of Baroda',
  'Federal Bank',
  'IDFC FIRST',
  'IndusInd',
  'Yes Bank',
];

export function FileDropZone() {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { queueFiles, clearQueue } = useFileImport();

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      queueFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInput = (e: any) => {
    if (e.target.files && e.target.files.length > 0) {
      queueFiles(Array.from(e.target.files) as File[]);
      e.target.value = '';
    }
  };

  const handleLoadSample = () => {
    queueFiles(buildSampleStatementFiles());
  };

  return (
    <div className="space-y-6">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 sm:p-14 text-center transition-all ${
          isDragOver
            ? 'border-accent bg-accent/5 scale-[1.005]'
            : 'border-border bg-card/50 hover:border-muted-foreground/40'
        }`}
      >
        <input
          ref={fileInputRef}
          id="file-upload"
          type="file"
          multiple
          accept=".pdf,.csv,.tsv,.txt,.xls,.xlsx"
          onChange={handleFileInput}
          className="sr-only"
          aria-label="Upload bank statements"
        />

        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground mb-4">
          <svg
            className="h-7 w-7"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.75}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
        </div>

        <h3 className="text-base font-semibold text-foreground">
          Drop your bank or credit card statements here
        </h3>
        <p className="mt-1.5 text-xs text-muted-foreground max-w-md">
          Supports encrypted or unencrypted PDF, XLS, XLSX, CSV, TSV, and fixed-width TXT files. Up
          to 20 statements at once.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            size="md"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing.value}
          >
            Choose Files
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={handleLoadSample}
            disabled={isProcessing.value}
          >
            Load Sample Data
          </Button>
        </div>

        <p className="mt-5 text-[11px] text-muted-foreground">
          Your statements never leave this browser tab. Passwords are held in memory only.
        </p>
      </div>

      {/* Import Queue */}
      {importQueue.value.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Import Queue ({importQueue.value.length})
            </h4>
            {isProcessing.value ? (
              <Badge variant="secondary" className="text-[10px]">
                Processing...
              </Badge>
            ) : (
              <button
                type="button"
                onClick={clearQueue}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="divide-y divide-border">
            {importQueue.value.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-2 text-xs">
                <div className="flex items-center space-x-2 min-w-0">
                  <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                    {item.file.name.split('.').pop()?.toUpperCase()}
                  </Badge>
                  <span className="truncate text-foreground font-medium">{item.file.name}</span>
                </div>
                <div className="shrink-0">
                  {item.status === 'pending' && <Badge variant="secondary">Queued</Badge>}
                  {item.status === 'extracting' && <Badge variant="secondary">Extracting...</Badge>}
                  {item.status === 'parsing' && <Badge variant="secondary">Verifying...</Badge>}
                  {item.status === 'done' && <Badge variant="success">Verified</Badge>}
                  {item.status === 'error' && (
                    <Badge variant="destructive" className="max-w-xs truncate">
                      {item.error || 'Error'}
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export function ImportView() {
  return (
    <div className="max-w-4xl mx-auto py-10 px-4 sm:px-6 space-y-8">
      <div className="text-center space-y-3">
        <Badge variant="success" className="text-[11px]">
          100% Private · Zero-Cloud · Runs Offline
        </Badge>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Analyze Your Indian Bank Statements
        </h1>
        <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
          Instant mathematical tie-out verification, Indian merchant &amp; UPI categorization,
          recurring subscription detection, and multi-account analytics—entirely in your browser.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
          {SUPPORTED_BANKS.map((bank) => (
            <Badge key={bank} variant="secondary" className="text-[11px]">
              {bank}
            </Badge>
          ))}
        </div>
      </div>

      <FileDropZone />

      {/* Three feature highlight cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <Card className="p-5 space-y-2">
          <Badge variant="outline" className="text-[10px] font-mono">
            Exact Paise Math
          </Badge>
          <h3 className="text-sm font-semibold text-foreground">Mathematical Tie-Out</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Every statement is verified against running balances and opening-to-closing equations in
            exact integer paise with zero rounding drift.
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <Badge variant="outline" className="text-[10px] font-mono">
            250+ Indian Merchants
          </Badge>
          <h3 className="text-sm font-semibold text-foreground">UPI &amp; Bank Intelligence</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Recognizes UPI PSP handles, counterparty banks, recurring subscriptions, cross-account
            self-transfers, and hidden bank fees automatically.
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <Badge variant="outline" className="text-[10px] font-mono">
            Offline-First
          </Badge>
          <h3 className="text-sm font-semibold text-foreground">Zero-Cloud Privacy</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            PDF unlocking, Excel/CSV extraction, and analytics execute locally in Web Workers.
            Passwords stay in memory only and are never saved.
          </p>
        </Card>
      </div>
    </div>
  );
}
