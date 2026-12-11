import { describe, it, expect } from 'vitest';
import {
  buildBlockReasonMatrix,
  filterStudentsByReasonCategory,
  getStudentReasonCategory,
  REASON_APAAR_GENERATED,
  REASON_NO_PENDING,
  REASON_RE_SURVEY,
  REASON_NOT_SURVEYED,
} from './reasonMatrix';
import { Student } from '../types/student';

const makeStudent = (overrides: Partial<Student>): Student => ({
  id: 'STU-1',
  block_name: 'DANTEWADA',
  sankul_name: 'DHURLI(2216220010)',
  category: 'Primary',
  school_name: 'PS Dhurli',
  udise_code: '22162225901',
  class_name: '3',
  section: 'A',
  student_pen_number: 'PEN1',
  student_name_marksheet: 'Test Student',
  survey_status: 'PENDING',
  ...overrides,
});

describe('reasonMatrix', () => {
  it('categorizes students with pending reason, APAAR generated, completed without reason, re-survey, and not surveyed', () => {
    expect(getStudentReasonCategory(makeStudent({ apaar_pending_reason: 'अन्य (Other)' }))).toBe('अन्य (Other)');
    expect(getStudentReasonCategory(makeStudent({ is_apaar_generated: 'YES', survey_status: 'SURVEY COMPLETED' }))).toBe(REASON_APAAR_GENERATED);
    expect(getStudentReasonCategory(makeStudent({ is_apaar_generated: 'NO', survey_status: 'SURVEY COMPLETED' }))).toBe(REASON_NO_PENDING);
    expect(getStudentReasonCategory(makeStudent({ is_apaar_generated: 'NO', survey_status: 'FOLLOW-UP REQUIRED' }))).toBe(REASON_RE_SURVEY);
    expect(getStudentReasonCategory(makeStudent({ survey_status: 'PENDING' }))).toBe(REASON_NOT_SURVEYED);
  });

  it('includes all students in buildBlockReasonMatrix so totalCount equals total students', () => {
    const students: Student[] = [
      makeStudent({ id: '1', apaar_pending_reason: 'अन्य (Other)', survey_status: 'SURVEY COMPLETED' }),
      makeStudent({ id: '2', is_apaar_generated: 'YES', survey_status: 'SURVEY COMPLETED' }),
      makeStudent({ id: '3', is_apaar_generated: 'NO', survey_status: 'SURVEY COMPLETED' }),
      makeStudent({ id: '4', survey_status: 'PENDING' }),
    ];

    const matrix = buildBlockReasonMatrix(students, ['DANTEWADA']);
    expect(matrix.totalCount).toBe(4);
    expect(matrix.blockTotals['DANTEWADA']).toBe(4);
    expect(matrix.rows.map((r) => r.reason)).toEqual(
      expect.arrayContaining(['अन्य (Other)', REASON_APAAR_GENERATED, REASON_NO_PENDING, REASON_NOT_SURVEYED])
    );

    const apaarGeneratedMatches = filterStudentsByReasonCategory(students, REASON_APAAR_GENERATED, 'DANTEWADA');
    expect(apaarGeneratedMatches).toHaveLength(1);
    expect(apaarGeneratedMatches[0].id).toBe('2');
  });
});
