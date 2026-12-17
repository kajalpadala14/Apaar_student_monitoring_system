import { Student } from '../types/student';
import { OperatorCredential, normalizeClusterName } from './auth';

export interface OperatorSummaryRow {
  operatorId: string;
  operatorName: string;
  block: string;
  clusters: string;
  totalStudents: number;
  remarkCompleted: number;
  remarkPending: number;
  completionRate: string;
  students: Student[];
}

export interface OperatorRemarkSummaryRow {
  remark: string;
  count: number;
  percentage: string;
  apaarGenerated: number;
  surveyCompleted: number;
  students: Student[];
}

export function hasOperatorRemark(student: Student): boolean {
  return Boolean(student.operator_remark && student.operator_remark.trim());
}

/**
 * Build Operator-wise progress summary by matching operators' assigned clusters
 * (and recorded operator_id) against the given student list.
 */
export function buildOperatorSummaries(
  students: Student[] = [],
  operators: OperatorCredential[] = []
): OperatorSummaryRow[] {
  const safeStudents = students || [];
  const safeOperators = operators || [];
  const operatorGroups = new Map<
    string,
    {
      operatorId: string;
      operatorName: string;
      blocks: Set<string>;
      rawClusters: Set<string>;
      normalizedClusters: Set<string>;
    }
  >();

  safeOperators.forEach((op) => {
    const id = (op.id || '').trim();
    const key = id.toLowerCase();
    if (!key) return;

    let group = operatorGroups.get(key);
    if (!group) {
      group = {
        operatorId: id,
        operatorName: (op.name || id).trim(),
        blocks: new Set<string>(),
        rawClusters: new Set<string>(),
        normalizedClusters: new Set<string>(),
      };
      operatorGroups.set(key, group);
    }

    if (op.blockName && op.blockName.trim()) {
      group.blocks.add(op.blockName.trim().toUpperCase());
    }
    if (op.clusterName && op.clusterName.trim()) {
      group.rawClusters.add(op.clusterName.trim());
      const norm = normalizeClusterName(op.clusterName);
      if (norm) group.normalizedClusters.add(norm);
    }
  });

  // Include any operator_id present on students that isn't in the operators list
  safeStudents.forEach((s) => {
    const opId = (s.operator_id || '').trim();
    if (!opId) return;
    const key = opId.toLowerCase();
    if (!operatorGroups.has(key)) {
      const blocks = new Set<string>();
      if (s.block_name && s.block_name.trim()) blocks.add(s.block_name.trim().toUpperCase());
      const rawClusters = new Set<string>();
      if (s.sankul_name && s.sankul_name.trim()) rawClusters.add(s.sankul_name.trim());
      operatorGroups.set(key, {
        operatorId: opId,
        operatorName: (s.operator_name || opId).trim(),
        blocks,
        rawClusters,
        normalizedClusters: new Set<string>(),
      });
    }
  });

  const rows: OperatorSummaryRow[] = [];

  operatorGroups.forEach((group, opKey) => {
    const matchedStudents = safeStudents.filter((s) => {
      const studentOpId = (s.operator_id || '').trim().toLowerCase();
      if (studentOpId && studentOpId === opKey) return true;
      if (group.normalizedClusters.size > 0) {
        const studentCluster = normalizeClusterName(s.sankul_name || '');
        return Boolean(studentCluster && group.normalizedClusters.has(studentCluster));
      }
      return false;
    });

    if (matchedStudents.length === 0) return;

    const remarkCompleted = matchedStudents.filter(hasOperatorRemark).length;
    const remarkPending = matchedStudents.length - remarkCompleted;
    const completionRate = ((remarkCompleted / matchedStudents.length) * 100).toFixed(1);

    const studentBlocks = new Set<string>(group.blocks);
    if (studentBlocks.size === 0) {
      matchedStudents.forEach((s) => {
        if (s.block_name && s.block_name.trim()) {
          studentBlocks.add(s.block_name.trim().toUpperCase());
        }
      });
    }

    const clusterList = Array.from(group.rawClusters);
    if (clusterList.length === 0) {
      const fromStudents = new Set<string>();
      matchedStudents.forEach((s) => {
        if (s.sankul_name && s.sankul_name.trim()) fromStudents.add(s.sankul_name.trim());
      });
      clusterList.push(...Array.from(fromStudents));
    }

    rows.push({
      operatorId: group.operatorId,
      operatorName: group.operatorName,
      block: Array.from(studentBlocks).sort().join(', ') || '-',
      clusters: clusterList.sort().join(', ') || '-',
      totalStudents: matchedStudents.length,
      remarkCompleted,
      remarkPending,
      completionRate,
      students: matchedStudents,
    });
  });

  return rows.sort((a, b) => {
    if (b.remarkCompleted !== a.remarkCompleted) return b.remarkCompleted - a.remarkCompleted;
    if (b.totalStudents !== a.totalStudents) return b.totalStudents - a.totalStudents;
    return a.operatorName.localeCompare(b.operatorName);
  });
}

/**
 * Build Operator Remark-wise summary across students who have an operator remark.
 */
export function buildOperatorRemarkSummaries(students: Student[] = []): OperatorRemarkSummaryRow[] {
  const safeStudents = students || [];
  const map = new Map<
    string,
    {
      students: Student[];
      apaarGenerated: number;
      surveyCompleted: number;
    }
  >();

  let totalRemarked = 0;

  safeStudents.forEach((s) => {
    if (!hasOperatorRemark(s)) return;
    totalRemarked++;
    const remark = s.operator_remark!.trim();
    let entry = map.get(remark);
    if (!entry) {
      entry = { students: [], apaarGenerated: 0, surveyCompleted: 0 };
      map.set(remark, entry);
    }
    entry.students.push(s);
    if (s.is_apaar_generated === 'YES') entry.apaarGenerated++;
    if (s.survey_status === 'SURVEY COMPLETED') entry.surveyCompleted++;
  });

  return Array.from(map.entries())
    .map(([remark, data]) => ({
      remark,
      count: data.students.length,
      percentage: totalRemarked > 0 ? ((data.students.length / totalRemarked) * 100).toFixed(1) : '0.0',
      apaarGenerated: data.apaarGenerated,
      surveyCompleted: data.surveyCompleted,
      students: data.students,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.remark.localeCompare(b.remark);
    });
}
