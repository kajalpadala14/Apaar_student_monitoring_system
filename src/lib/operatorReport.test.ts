import { describe, it, expect } from 'vitest';
import { buildOperatorSummaries, buildOperatorRemarkSummaries, hasOperatorRemark } from './operatorReport';
import { Student } from '../types/student';
import { OperatorCredential } from './auth';

const makeStudent = (overrides: Partial<Student>): Student => ({
  id: 'STU-1',
  block_name: 'DANTEWADA',
  sankul_name: 'BALPET(2216220029)',
  category: 'GOVT',
  school_name: 'GPS BALPET',
  udise_code: '22162200291',
  class_name: 'IV',
  section: 'A',
  student_pen_number: '111',
  student_name_marksheet: 'TEST STUDENT',
  survey_status: 'SURVEY COMPLETED',
  ...overrides,
});

describe('operatorReport helpers', () => {
  it('detects operator remark completion accurately', () => {
    expect(hasOperatorRemark(makeStudent({ operator_remark: 'ANNEXURE - C' }))).toBe(true);
    expect(hasOperatorRemark(makeStudent({ operator_remark: '   ' }))).toBe(false);
    expect(hasOperatorRemark(makeStudent({ operator_remark: undefined }))).toBe(false);
  });

  it('builds operator-wise summaries using assigned clusters and operator_id', () => {
    const operators: OperatorCredential[] = [
      { id: 'OP01', name: 'Ramesh', blockName: 'DANTEWADA', clusterName: 'BALPET' },
      { id: 'OP02', name: 'Suresh', blockName: 'GEEDAM', clusterName: 'GEEDAM' },
    ];
    const students: Student[] = [
      makeStudent({ id: '1', sankul_name: 'BALPET(2216220029)', operator_remark: 'ANNEXURE - C', operator_id: 'OP01' }),
      makeStudent({ id: '2', sankul_name: 'BALPET(2216220029)', operator_remark: '' }),
      makeStudent({ id: '3', block_name: 'GEEDAM', sankul_name: 'GEEDAM(2216220001)', operator_remark: 'BIRTH CERTIFICATE', operator_id: 'OP02' }),
    ];

    const summary = buildOperatorSummaries(students, operators);
    expect(summary).toHaveLength(2);

    const op1 = summary.find((r) => r.operatorId === 'OP01')!;
    expect(op1.totalStudents).toBe(2);
    expect(op1.remarkCompleted).toBe(1);
    expect(op1.remarkPending).toBe(1);
    expect(op1.completionRate).toBe('50.0');

    const op2 = summary.find((r) => r.operatorId === 'OP02')!;
    expect(op2.totalStudents).toBe(1);
    expect(op2.remarkCompleted).toBe(1);
    expect(op2.remarkPending).toBe(0);
    expect(op2.completionRate).toBe('100.0');
  });

  it('builds operator remark-wise summaries sorted by count descending', () => {
    const students: Student[] = [
      makeStudent({ id: '1', operator_remark: 'ANNEXURE - C', is_apaar_generated: 'YES' }),
      makeStudent({ id: '2', operator_remark: 'ANNEXURE - C', is_apaar_generated: 'NO' }),
      makeStudent({ id: '3', operator_remark: 'BIRTH CERTIFICATE', is_apaar_generated: 'NO' }),
      makeStudent({ id: '4', operator_remark: '' }),
    ];

    const remarkSummary = buildOperatorRemarkSummaries(students);
    expect(remarkSummary).toHaveLength(2);
    expect(remarkSummary[0].remark).toBe('ANNEXURE - C');
    expect(remarkSummary[0].count).toBe(2);
    expect(remarkSummary[0].percentage).toBe('66.7');
    expect(remarkSummary[0].apaarGenerated).toBe(1);

    expect(remarkSummary[1].remark).toBe('BIRTH CERTIFICATE');
    expect(remarkSummary[1].count).toBe(1);
    expect(remarkSummary[1].percentage).toBe('33.3');
  });
});
