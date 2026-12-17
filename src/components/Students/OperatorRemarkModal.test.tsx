import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { StudentListView } from './StudentListView';
import * as StudentContextModule from '../../context/StudentContext';
import { Student } from '../../types/student';

vi.mock('../../context/StudentContext', () => ({
  useStudents: vi.fn(),
}));

const sampleStudent: Student = {
  id: 'STU-OP-1',
  block_name: 'DANTEWADA',
  sankul_name: 'DHURLI(2216220010)',
  category: 'Primary',
  school_name: 'GPS Dantewada',
  udise_code: '22160100101',
  class_name: '5',
  section: 'A',
  student_pen_number: 'PEN111222',
  student_name_marksheet: 'Aarav Kumar',
  student_name_aadhaar: 'Aarav Kumar',
  dob_marksheet: '10/05/2015',
  dob_aadhaar: '10/05/2015',
  father_name: 'Suresh Kumar',
  survey_status: 'PENDING',
};

const baseContext = {
  students: [sampleStudent],
  filteredStudents: [sampleStudent],
  activeFilters: {
    block: '',
    sankul: '',
    school: '',
    className: '',
    surveyStatus: '',
    reason: '',
    searchQuery: '',
    apaarStatus: '',
  },
  setActiveFilters: vi.fn(),
  resetFilters: vi.fn(),
  updateStudentSurvey: vi.fn().mockResolvedValue(true),
  updateOperatorRemark: vi.fn().mockResolvedValue(true),
};

describe('Operator role in StudentListView & OperatorRemarkModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hides survey/view button and shows Operator Remark action for OPERATOR_USER', async () => {
    vi.mocked(StudentContextModule.useStudents).mockReturnValue({
      ...baseContext,
      currentUser: {
        name: 'Operator 1',
        role: 'OPERATOR_USER',
        operatorId: 'OP001',
      },
    } as any);

    render(<StudentListView />);

    expect(screen.queryByText('सर्वे / विवरण')).not.toBeInTheDocument();
    expect(screen.queryByText('सर्वेक्षण फॉर्म भरें / विवरण देखें')).not.toBeInTheDocument();

    const opButtons = screen.getAllByRole('button', { name: /Operator's Remark/i });
    expect(opButtons.length).toBeGreaterThan(0);

    fireEvent.click(opButtons[0]);

    expect(screen.getByText(/View-Only Mode/i)).toBeInTheDocument();
    expect(screen.getByText(/Student Summary/i)).toBeInTheDocument();

    const optionBtn = screen.getByRole('button', { name: /10TH MARKSHEET/i });
    fireEvent.click(optionBtn);

    const gazetteBtn = screen.getByRole('button', { name: /e-Gazette/i });
    fireEvent.click(gazetteBtn);

    expect(screen.queryByRole('button', { name: /Save & Next/i })).not.toBeInTheDocument();
    const saveBtn = screen.getByRole('button', { name: /^Save$/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(baseContext.updateOperatorRemark).toHaveBeenCalledWith(
        'STU-OP-1',
        'राजपत्र प्रकाशन (e-Gazette)'
      );
    });
  });

  it('keeps normal survey/view button for non-operator roles (ADMIN)', () => {
    vi.mocked(StudentContextModule.useStudents).mockReturnValue({
      ...baseContext,
      currentUser: {
        name: 'District Admin',
        role: 'ADMIN',
      },
    } as any);

    render(<StudentListView />);

    expect(screen.getByText('सर्वे / विवरण')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Operator's Remark/i })).not.toBeInTheDocument();
  });
});
