import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as XLSX from 'xlsx';
import { exportToExcel, exportStudentDetailedReport, exportBlockWiseReasonMatrixReport, exportBlockWiseMultiSheetReport } from './excel';
import { Student } from '../types/student';

vi.mock('xlsx', () => {
  return {
    utils: {
      json_to_sheet: vi.fn().mockReturnValue({ '!ref': 'A1:C2' }),
      book_new: vi.fn().mockReturnValue({ SheetNames: [], Sheets: {} }),
      book_append_sheet: vi.fn(),
    },
    writeFile: vi.fn(),
  };
});

describe('excel utility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('exportToExcel', () => {
    it('creates a sheet and writes file with given filename and default sheet name', () => {
      const data = [{ name: 'Test', score: 100 }];
      exportToExcel(data, 'TestReport');

      expect(XLSX.utils.json_to_sheet).toHaveBeenCalledWith(data);
      expect(XLSX.utils.book_new).toHaveBeenCalled();
      expect(XLSX.utils.book_append_sheet).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        'Sheet1'
      );
      expect(XLSX.writeFile).toHaveBeenCalledWith(expect.any(Object), 'TestReport.xlsx');
    });

    it('supports custom sheet names', () => {
      const data = [{ id: 1 }];
      exportToExcel(data, 'CustomReport', 'MyCustomSheet');

      expect(XLSX.utils.book_append_sheet).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        'MyCustomSheet'
      );
    });
  });

  describe('exportStudentDetailedReport', () => {
    const mockStudents: Student[] = [
      {
        id: 'STU-001',
        block_name: 'Dantewada',
        sankul_name: 'Cluster A',
        category: 'Primary',
        school_name: 'GPS School',
        udise_code: '22160100101',
        class_name: '4',
        section: 'A',
        student_pen_number: 'PEN99999',
        student_name_marksheet: 'Ramesh',
        student_name_aadhaar: 'Ramesh Patel',
        name_match_status: 'Mismatch',
        dob_marksheet: '2015-05-10',
        dob_aadhaar: '2015-05-12',
        dob_match_status: 'Mismatch',
        father_name: 'Suresh Patel',
        district_name: 'Dantewada',
        documents_available: 'YES',
        is_aadhaar_provided: 'YES',
        is_aadhaar_verified: 'NO',
        apaar_pending_reason: 'नाम में अंतर',
        remarks: 'Correction needed',
        survey_status: 'FOLLOW-UP REQUIRED',
        surveyor_name: 'Teacher 1',
        survey_date: '2026-09-28T10:00:00Z',
      },
    ];

    it('maps student records to detailed survey columns in Hindi & English', () => {
      exportStudentDetailedReport(mockStudents, 'Dantewada_Survey');

      expect(XLSX.utils.json_to_sheet).toHaveBeenCalledWith([
        expect.objectContaining({
          'क्र. (S.No.)': 1,
          'ब्लॉक का नाम': 'Dantewada',
          'CLUSTER': 'Cluster A',
          'स्कूल का नाम': 'GPS School',
          'UDISE Code': '22160100101',
          'विद्यार्थी का पेन नंबर': 'PEN99999',
          'विद्यार्थी का नाम (मार्कशीट के अनुसार)': 'Ramesh',
          'विद्यार्थी का नाम (आधार के अनुसार)': 'Ramesh Patel',
          'Name Match Status (नाम मिलान स्थिति)': 'Mismatch',
          'विद्यार्थी का जन्मतिथि (मार्कशीट के अनुसार)': '10/05/2015',
          'विद्यार्थी का जन्मतिथि (आधार के अनुसार)': '12/05/2015',
          'DOB Match Status (जन्मतिथि मिलान स्थिति)': 'Mismatch',
          'सर्वे स्थिति (Status)': 'FOLLOW-UP REQUIRED',
          'सर्वे दिनांक': '2026-09-28',
        }),
      ]);

      expect(XLSX.writeFile).toHaveBeenCalledWith(
        expect.any(Object),
        expect.stringMatching(/^Dantewada_Survey_\d{4}-\d{2}-\d{2}\.xlsx$/)
      );
    });

    it('normalizes UTC ISO timestamps, JS Date strings, and Excel serials to DD/MM/YYYY on export', () => {
      const mixedDobStudents: Student[] = [
        {
          ...mockStudents[0],
          dob_marksheet: '2014-05-09T18:30:00.000Z',
          dob_aadhaar: 'Sat May 10 2014 05:30:00 GMT+0530 (India Standard Time)',
        },
        {
          ...mockStudents[0],
          id: 'STU-002',
          dob_marksheet: '41769',
          dob_aadhaar: '2014/05/10',
        },
      ];

      exportStudentDetailedReport(mixedDobStudents, 'DOB_Check');

      expect(XLSX.utils.json_to_sheet).toHaveBeenCalledWith([
        expect.objectContaining({
          'विद्यार्थी का जन्मतिथि (मार्कशीट के अनुसार)': '10/05/2014',
          'विद्यार्थी का जन्मतिथि (आधार के अनुसार)': '10/05/2014',
        }),
        expect.objectContaining({
          'विद्यार्थी का जन्मतिथि (मार्कशीट के अनुसार)': '10/05/2014',
          'विद्यार्थी का जन्मतिथि (आधार के अनुसार)': '10/05/2014',
        }),
      ]);
    });
  });

  describe('exportBlockWiseReasonMatrixReport', () => {
    it('creates Block_Reason_Matrix sheet and writes workbook', () => {
      const matrixData = [
        { 'Pending Reason': 'नाम में अंतर', DANTEWADA: 10, GEEDAM: 5, Total: 15 }
      ];
      exportBlockWiseReasonMatrixReport(matrixData, 'Test_Block_Reason');

      expect(XLSX.utils.json_to_sheet).toHaveBeenCalledWith(matrixData);
      expect(XLSX.utils.book_append_sheet).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        'Block_Reason_Matrix'
      );
      expect(XLSX.writeFile).toHaveBeenCalledWith(
        expect.any(Object),
        expect.stringMatching(/^Test_Block_Reason_\d{4}-\d{2}-\d{2}\.xlsx$/)
      );
    });
  });

  describe('exportBlockWiseMultiSheetReport', () => {
    it('creates summary sheet and one sheet per block with formatted students', () => {
      const blockGroups = [
        {
          block: 'DANTEWADA',
          students: [
            {
              id: 'STU-1',
              block_name: 'Dantewada',
              student_pen_number: 'P123',
              student_name_marksheet: 'Aman'
            } as any
          ]
        }
      ];
      const summaryRows = [{ 'Pending Reason': 'नाम में अंतर', DANTEWADA: 1 }];

      exportBlockWiseMultiSheetReport(blockGroups, summaryRows, 'Block_Wise_Full');

      expect(XLSX.utils.book_append_sheet).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        'Matrix_Summary'
      );
      expect(XLSX.utils.book_append_sheet).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        'DANTEWADA'
      );
      expect(XLSX.writeFile).toHaveBeenCalledWith(
        expect.any(Object),
        expect.stringMatching(/^Block_Wise_Full_\d{4}-\d{2}-\d{2}\.xlsx$/)
      );
    });
  });
});
