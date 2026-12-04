import * as XLSX from 'xlsx';
import { excelSerialToIsoDate, toIsoDate } from '@/lib/dates';
import type { ExtractedDoc, TextItem } from './types';

function isExcelDateNumberFormat(fmt?: string | number): boolean {
  if (typeof fmt !== 'string') return false;
  // Strip quoted literal text and bracket color/locale modifiers before checking date tokens
  const stripped = fmt.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '');
  return /[dmy]/i.test(stripped) && !/[#0]/.test(stripped);
}

function formatCellValue(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';

  // Native Date object cell
  if (cell.t === 'd' && cell.v instanceof Date && !Number.isNaN(cell.v.getTime())) {
    const y = cell.v.getUTCFullYear();
    const m = String(cell.v.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cell.v.getUTCDate()).padStart(2, '0');
    return toIsoDate(`${y}-${m}-${d}`) ?? String(cell.w ?? '').trim();
  }

  // Numeric cell formatted as an Excel date serial (avoids US MM/DD/YY locale drift from SheetJS .w)
  if (cell.t === 'n' && typeof cell.v === 'number' && isExcelDateNumberFormat(cell.z)) {
    const iso = excelSerialToIsoDate(cell.v);
    if (iso) return iso;
  }

  if (typeof cell.w === 'string' && cell.w.trim().length > 0) {
    return cell.w.trim();
  }

  return String(cell.v).trim();
}

export function parseExcelWorkbook(data: ArrayBuffer | Uint8Array, filename: string): ExtractedDoc {
  const wb = XLSX.read(data, { type: 'array', cellDates: false, cellNF: true });
  const items: TextItem[] = [];

  const pageNum = 1;

  // Choose first sheet with >= 3 non-empty rows, falling back to the densest sheet
  let targetSheetName = wb.SheetNames[0];
  let bestRowCount = -1;
  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const previewRows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: false,
      defval: '',
    }) as (string | number)[][];
    const nonEmptyCount = previewRows.filter((row) =>
      row.some((cell) => String(cell ?? '').trim().length > 0),
    ).length;
    if (nonEmptyCount >= 3) {
      targetSheetName = sheetName;
      break;
    }
    if (nonEmptyCount > bestRowCount) {
      bestRowCount = nonEmptyCount;
      targetSheetName = sheetName;
    }
  }

  const sheet = targetSheetName ? wb.Sheets[targetSheetName] : undefined;
  if (sheet && targetSheetName) {
    // Add sheet name as a text item at top to assist bank detection
    items.push({
      text: targetSheetName,
      x0: 50,
      x1: 250,
      y: 99999,
      page: pageNum,
    });

    const ref = sheet['!ref'];
    if (ref) {
      const range = XLSX.utils.decode_range(ref);
      for (let r = range.s.r; r <= range.e.r; r++) {
        const rowIdx = r - range.s.r;
        const y = 90000 - rowIdx * 20;

        for (let c = range.s.c; c <= range.e.c; c++) {
          const cellRef = XLSX.utils.encode_cell({ r, c });
          const val = formatCellValue(sheet[cellRef]);
          if (val) {
            const colIdx = c - range.s.c;
            items.push({
              text: val,
              x0: colIdx * 200,
              x1: colIdx * 200 + 150,
              y,
              page: pageNum,
            });
          }
        }
      }
    }
  }

  return {
    pages: 1,
    items,
    meta: {
      source: 'excel',
      filenameHint: filename,
    },
  };
}
