import { signal } from '@preact/signals';
import { processExtractedDoc } from '@/pipeline';
import { parseDelimitedText } from '@/pipeline/extract/csv-sniffer';
import { parseExcelWorkbook } from '@/pipeline/extract/excel-parser';
import type { ExtractedDoc, WorkerMessage } from '@/pipeline/extract/types';
import { activeTab, addStatementData, rules, showToast, txns } from '@/store';

export interface FileImportItem {
  id: string;
  file: File;
  status: 'pending' | 'extracting' | 'parsing' | 'done' | 'error';
  error?: string;
  progress?: number;
}

const MAX_FILES_PER_BATCH = 20;

export const importQueue = signal<FileImportItem[]>([]);
export const isProcessing = signal<boolean>(false);
export const passwordPrompt = signal<{
  fileId: string;
  filename: string;
  isRetry: boolean;
  resolve: (password: string) => void;
  cancel: () => void;
} | null>(null);

// In-memory password cache for the active batch only (never persisted, auto-cleared on batch finish)
let batchPasswordCache: string | null = null;

export function clearBatchPasswordCache() {
  batchPasswordCache = null;
}

export function useFileImport() {
  const queueFiles = (files: File[]) => {
    if (files.length > MAX_FILES_PER_BATCH) {
      showToast(
        `Only the first ${MAX_FILES_PER_BATCH} files were queued (maximum ${MAX_FILES_PER_BATCH} statements per batch).`,
        'warn',
      );
    }

    const valid = files.slice(0, MAX_FILES_PER_BATCH).map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      file,
      status: 'pending' as const,
    }));
    importQueue.value = [...importQueue.value, ...valid];
    if (!isProcessing.value) {
      processQueue();
    }
  };

  const processQueue = async () => {
    if (isProcessing.value) return;
    isProcessing.value = true;

    let succeededCount = 0;
    let mergedCount = 0;
    let totalPreservedEdits = 0;
    let hasReviewIssues = false;

    try {
      while (true) {
        const item = importQueue.value.find((i) => i.status === 'pending');
        if (!item) break;

        updateItemStatus(item.id, 'extracting');

        try {
          let doc: ExtractedDoc;
          const fileName = item.file.name.toLowerCase();
          const isPdf = item.file.type === 'application/pdf' || fileName.endsWith('.pdf');
          const isExcel =
            item.file.type === 'application/vnd.ms-excel' ||
            item.file.type ===
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
            fileName.endsWith('.xls') ||
            fileName.endsWith('.xlsx');

          if (isPdf) {
            doc = await extractPdfInWorker(item);
          } else if (isExcel) {
            const buffer = await item.file.arrayBuffer();
            try {
              doc = parseExcelWorkbook(buffer, item.file.name);
            } catch {
              const text = await item.file.text();
              doc = parseDelimitedText(text, item.file.name);
            }
          } else {
            const buffer = await item.file.arrayBuffer();
            const header = new Uint8Array(buffer.slice(0, 4));
            const isOle2 =
              header[0] === 0xd0 && header[1] === 0xcf && header[2] === 0x11 && header[3] === 0xe0;
            const isZip =
              header[0] === 0x50 && header[1] === 0x4b && header[2] === 0x03 && header[3] === 0x04;

            if (isOle2 || isZip) {
              doc = parseExcelWorkbook(buffer, item.file.name);
            } else {
              const text = new TextDecoder('utf-8').decode(buffer);
              doc = parseDelimitedText(text, item.file.name);
            }
          }

          updateItemStatus(item.id, 'parsing');

          // Run processing pipeline
          const result = await processExtractedDoc(doc, rules.value, txns.value);
          const summary = addStatementData(result.account, result.statement, result.txns, {
            autoNavigate: false,
            matchedExistingTransferIds: result.matchedExistingTransferIds,
          });

          succeededCount++;
          if (summary.mergedExisting) mergedCount++;
          totalPreservedEdits += summary.preservedManualEdits;

          if (
            result.statement.issues.some((i) => i.severity === 'error') ||
            result.statement.verification === 'needs-review'
          ) {
            hasReviewIssues = true;
          }

          updateItemStatus(item.id, 'done');
        } catch (err: any) {
          updateItemStatus(item.id, 'error', err?.message || 'Processing failed');
        }
      }

      // Navigate once the entire batch completes
      if (succeededCount > 0) {
        activeTab.value = hasReviewIssues ? 'review' : 'overview';
        const stmtWord = succeededCount === 1 ? 'statement' : 'statements';
        const verb = mergedCount === succeededCount ? 'Updated' : 'Imported';
        const preservedNote =
          totalPreservedEdits > 0
            ? ` · preserved ${totalPreservedEdits} manual ${totalPreservedEdits === 1 ? 'edit' : 'edits'}`
            : '';
        showToast(
          `${verb} ${succeededCount} ${stmtWord} locally${preservedNote}`,
          hasReviewIssues ? 'warn' : 'success',
        );
      }
    } finally {
      // Strict memory-only password lifecycle: never retain PDF passwords after batch completes
      batchPasswordCache = null;
      isProcessing.value = false;
    }
  };

  const updateItemStatus = (id: string, status: FileImportItem['status'], error?: string) => {
    importQueue.value = importQueue.value.map((item) =>
      item.id === id ? { ...item, status, error } : item,
    );
  };

  const submitPassword = (password: string, rememberForBatch: boolean) => {
    if (rememberForBatch) {
      batchPasswordCache = password;
    }
    if (passwordPrompt.value) {
      const current = passwordPrompt.value;
      passwordPrompt.value = null;
      current.resolve(password);
    }
  };

  const cancelPassword = () => {
    if (passwordPrompt.value) {
      const current = passwordPrompt.value;
      passwordPrompt.value = null;
      current.cancel();
    }
  };

  const clearQueue = () => {
    importQueue.value = [];
    batchPasswordCache = null;
  };

  return {
    queue: importQueue.value,
    isProcessing: isProcessing.value,
    passwordPrompt: passwordPrompt.value,
    queueFiles,
    submitPassword,
    cancelPassword,
    clearQueue,
  };
}

function extractPdfInWorker(item: FileImportItem): Promise<ExtractedDoc> {
  return new Promise(async (resolve, reject) => {
    const worker = new Worker(new URL('../pipeline/extract/pdf-worker.ts', import.meta.url), {
      type: 'module',
    });

    let settled = false;
    const cleanupAndResolve = (doc: ExtractedDoc) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      resolve(doc);
    };
    const cleanupAndReject = (err: Error) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      reject(err);
    };

    try {
      const fileBuffer = await item.file.arrayBuffer();

      worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
        const msg = e.data;

        if (msg.type === 'need_password') {
          if (batchPasswordCache && !msg.isRetry) {
            worker.postMessage({ type: 'submit_password', password: batchPasswordCache });
            return;
          }

          passwordPrompt.value = {
            fileId: item.id,
            filename: item.file.name,
            isRetry: msg.isRetry,
            resolve: (pwd: string) => {
              worker.postMessage({ type: 'submit_password', password: pwd });
            },
            cancel: () => {
              cleanupAndReject(new Error('Password prompt cancelled'));
            },
          };
        } else if (msg.type === 'success') {
          cleanupAndResolve(msg.doc);
        } else if (msg.type === 'error') {
          cleanupAndReject(new Error(msg.error));
        }
      };

      worker.onerror = (err) => {
        cleanupAndReject(new Error(err.message || 'Worker extraction failed'));
      };

      worker.postMessage({
        type: 'extract',
        fileData: fileBuffer,
        filename: item.file.name,
        password: batchPasswordCache || undefined,
      });
    } catch (err: any) {
      cleanupAndReject(new Error(err?.message || 'Unable to read PDF file'));
    }
  });
}
