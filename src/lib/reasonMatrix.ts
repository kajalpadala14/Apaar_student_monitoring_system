import { Student } from '../types/student';

export const REASON_APAAR_GENERATED = 'APAAR ID बन गई है (Generated)';
export const REASON_NO_PENDING = 'आधार की सभी जानकारी एवं दस्तावेज सही और सत्यापित हैं परंतु APAAR ID जनरेट नहीं हो पा रही है।';
export const REASON_RE_SURVEY = 'री-सर्वे आवश्यक (अधूरा डेटा / Re-Survey)';
export const REASON_NOT_SURVEYED = 'सर्वे लंबित / कारण दर्ज नहीं (Not Surveyed)';

/**
 * Resolve the display reason category for a student so every student
 * (including APAAR-generated and no-issue completed surveys) is accounted for.
 */
export function getStudentReasonCategory(student: Student): string {
  const pendingReason = student.apaar_pending_reason?.trim();
  if (pendingReason) {
    return pendingReason;
  }
  if (student.is_apaar_generated === 'YES') {
    return REASON_APAAR_GENERATED;
  }
  if (student.survey_status === 'FOLLOW-UP REQUIRED') {
    return REASON_RE_SURVEY;
  }
  if (student.survey_status === 'SURVEY COMPLETED' || student.survey_status === 'RESOLVED') {
    return REASON_NO_PENDING;
  }
  return REASON_NOT_SURVEYED;
}

export interface ReasonMatrixRow {
  reason: string;
  counts: Record<string, number>;
  total: number;
  percentage: string;
}

export interface BlockReasonMatrixResult {
  rows: ReasonMatrixRow[];
  distinctBlocks: string[];
  blockTotals: Record<string, number>;
  totalCount: number;
}

/**
 * Build block-wise reason breakdown matrix across all provided students.
 */
export function buildBlockReasonMatrix(
  students: Student[],
  distinctBlocks: string[]
): BlockReasonMatrixResult {
  const matrixMap = new Map<string, Record<string, number>>();
  const blockTotals: Record<string, number> = {};
  distinctBlocks.forEach((b) => {
    blockTotals[b] = 0;
  });
  let totalCount = 0;

  students.forEach((s) => {
    const r = getStudentReasonCategory(s);
    const b = (s.block_name || '').toUpperCase().trim();
    if (!matrixMap.has(r)) {
      const init: Record<string, number> = {};
      distinctBlocks.forEach((blk) => {
        init[blk] = 0;
      });
      matrixMap.set(r, init);
    }
    const counts = matrixMap.get(r)!;
    if (b in counts) {
      counts[b]++;
    } else {
      counts[b] = 1;
    }
    blockTotals[b] = (blockTotals[b] || 0) + 1;
    totalCount++;
  });

  const rows = Array.from(matrixMap.entries())
    .map(([reason, counts]) => {
      const rowTotal = Object.values(counts).reduce((sum, val) => sum + val, 0);
      const percentage = totalCount > 0 ? ((rowTotal / totalCount) * 100).toFixed(1) : '0';
      return {
        reason,
        counts,
        total: rowTotal,
        percentage,
      };
    })
    .sort((a, b) => b.total - a.total);

  return {
    rows,
    distinctBlocks,
    blockTotals,
    totalCount,
  };
}

/**
 * Filter students matching a given reason category (and optional block).
 */
export function filterStudentsByReasonCategory(
  students: Student[],
  reasonName: string,
  blockName: string = ''
): Student[] {
  const cleanReason = reasonName.trim();
  const cleanBlock = blockName.toUpperCase().trim();

  return students.filter((s) => {
    if (cleanBlock && (s.block_name || '').toUpperCase().trim() !== cleanBlock) {
      return false;
    }
    if (cleanReason) {
      return getStudentReasonCategory(s) === cleanReason;
    }
    return !!s.apaar_pending_reason?.trim();
  });
}
