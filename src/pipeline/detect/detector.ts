import { allTemplates } from '@/banks/registry';
import type { ExtractedDoc } from '../extract/types';
import type { BankTemplate } from '../parse/types';

export interface DetectionResult {
  template: BankTemplate | null;
  confidence: number;
}

function stripUpiVpas(text: string): string {
  return text.replace(/\b[\w.-]+@[a-z0-9.-]+\b/gi, ' ');
}

function buildMetadataText(doc: ExtractedDoc): string {
  const filenameHint = doc.meta?.filenameHint || '';
  const page1Items = doc.items.filter((i) => i.page === 1);
  const sourceItems = page1Items.length > 0 ? page1Items : doc.items;

  // Group items by Y-line (within 4pt) so we take only the top metadata lines above transaction rows
  const lines: Array<{ y: number; text: string }> = [];
  for (const item of sourceItems) {
    let line = lines.find((l) => Math.abs(l.y - item.y) <= 4);
    if (!line) {
      line = { y: item.y, text: item.text };
      lines.push(line);
    } else {
      line.text += ` ${item.text}`;
    }
  }

  // Stop before transaction rows (lines starting with a date or containing UPI/NEFT/IMPS narrations)
  const metaLines: string[] = [];
  for (const line of lines) {
    if (metaLines.length >= 14) break;
    const trimmed = line.text.trim();
    if (/^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}\b/.test(trimmed)) break;
    if (/^\d{1,2}[\s-][A-Za-z]{3}[\s-]\d{2,4}\b/.test(trimmed)) break;
    if (/\b(?:UPI\/|NEFT\s+(?:CR|DR)|IMPS\s+(?:CR|DR))\b/i.test(trimmed)) break;
    metaLines.push(trimmed);
  }

  return stripUpiVpas(`${filenameHint} ${metaLines.join(' ')}`);
}

export function detectBankTemplate(doc: ExtractedDoc): DetectionResult {
  const filenameHint = doc.meta?.filenameHint || '';
  const metadataText = buildMetadataText(doc);
  const fullText = `${filenameHint} ${doc.items.map((i) => i.text).join(' ')}`;
  const fullTextClean = stripUpiVpas(fullText);

  let bestTemplate: BankTemplate | null = null;
  let highestConfidence = 0;
  let earliestAllOfIdx = Number.POSITIVE_INFINITY;

  for (const template of allTemplates) {
    const { score, firstMatchIdx } = scoreTemplate(metadataText, fullText, fullTextClean, template);
    if (
      score > highestConfidence ||
      (score === highestConfidence && score > 0 && firstMatchIdx < earliestAllOfIdx)
    ) {
      highestConfidence = score;
      earliestAllOfIdx = firstMatchIdx;
      bestTemplate = template;
    }
  }

  if (highestConfidence >= 0.6 && bestTemplate) {
    return { template: bestTemplate, confidence: highestConfidence };
  }

  return { template: null, confidence: highestConfidence };
}

function scoreTemplate(
  metadataText: string,
  fullText: string,
  fullTextClean: string,
  template: BankTemplate,
): { score: number; firstMatchIdx: number } {
  const { allOf, anyOf, noneOf } = template.detect;

  // Disqualify if any noneOf pattern matches the statement metadata/body
  if (noneOf?.some((pat) => new RegExp(pat, 'i').test(metadataText))) {
    return { score: 0, firstMatchIdx: Number.POSITIVE_INFINITY };
  }

  let score = 0;
  let firstMatchIdx = Number.POSITIVE_INFINITY;

  if (allOf && allOf.length > 0) {
    const matchedInMeta = allOf.every((pat) => new RegExp(pat, 'i').test(metadataText));
    const matchedInBody =
      matchedInMeta || allOf.every((pat) => new RegExp(pat, 'i').test(fullTextClean));

    if (!matchedInBody) {
      return { score: 0, firstMatchIdx: Number.POSITIVE_INFINITY };
    }

    for (const pat of allOf) {
      const m = new RegExp(pat, 'i').exec(matchedInMeta ? metadataText : fullTextClean);
      if (m && m.index < firstMatchIdx) {
        firstMatchIdx = m.index;
      }
    }

    // Strongly prefer templates whose bank identity appears in the header metadata/filename
    score += matchedInMeta ? 0.6 : 0.35;
  }

  if (anyOf && anyOf.length > 0) {
    const matchedAny = anyOf.some((pat) => new RegExp(pat, 'i').test(fullText));
    if (matchedAny) {
      score += 0.3;
    }
  }

  // Bonus: header synonyms present in document
  const hasDateHeader = template.header.date.some((h) => new RegExp(h, 'i').test(fullText));
  const hasNarrHeader = template.header.narration.some((h) => new RegExp(h, 'i').test(fullText));
  if (hasDateHeader && hasNarrHeader) {
    score += 0.1;
  }

  return { score: Math.min(1, score), firstMatchIdx };
}
