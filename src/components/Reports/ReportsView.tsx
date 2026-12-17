import React, { useState, useMemo } from 'react';
import { useStudents } from '../../context/StudentContext';
import { Student } from '../../types/student';
import {
  exportToExcel,
  exportStudentDetailedReport,
  exportReasonWiseMultiSheetReport,
  exportBlockWiseReasonMatrixReport,
  exportBlockWiseMultiSheetReport,
} from '../../lib/excel';
import { generatePDFReport } from '../../lib/pdf';
import { buildBlockReasonMatrix, filterStudentsByReasonCategory } from '../../lib/reasonMatrix';
import {
  FileSpreadsheet,
  Download,
  Filter,
  FileText,
  BarChart2,
  Building,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Eye,
  ArrowUpRight,
  Layers,
  ListFilter,
  TableProperties,
  UserCheck,
  MessageSquare,
} from 'lucide-react';
import { SURVEY_REASONS, SURVEY_STATUS_OPTIONS } from '../../types/student';
import { ReportPreviewModal, ReportPreviewData } from './ReportPreviewModal';
import {
  buildOperatorSummaries,
  buildOperatorRemarkSummaries,
  hasOperatorRemark,
  OperatorSummaryRow,
} from '../../lib/operatorReport';

export const ReportsView: React.FC = () => {
  const { students, filteredStudents, activeFilters, setActiveFilters, resetFilters, currentUser, setActiveTab, operators } = useStudents();
  const isSchoolUser = currentUser?.role === 'SCHOOL_USER';
  const isClusterUser = currentUser?.role === 'CLUSTER_USER';
  const isAdmin = currentUser?.role === 'ADMIN';
  const isBlockLocked = isSchoolUser || isClusterUser;
  const isClusterLocked = isSchoolUser || isClusterUser;
  const [selectedReportView, setSelectedReportView] = useState<'block' | 'school' | 'reason' | 'block_reason' | 'operator' | 'operator_remark' | 'detailed'>(
    isSchoolUser || isClusterUser ? 'school' : 'block'
  );
  const [previewData, setPreviewData] = useState<ReportPreviewData | null>(null);
  const [selectedDetailedReason, setSelectedDetailedReason] = useState<string>('');
  const [selectedDetailedBlock, setSelectedDetailedBlock] = useState<string>('');

  // Dynamic filter options
  const availableReasons = useMemo(() => {
    const set = new Set<string>();
    SURVEY_REASONS.forEach((r) => set.add(r));
    students.forEach((s) => {
      if (s.apaar_pending_reason && s.apaar_pending_reason.trim()) {
        set.add(s.apaar_pending_reason.trim());
      }
    });
    return Array.from(set);
  }, [students]);

  // Dynamic filter options
  const blocks = useMemo(() => {
    if (isBlockLocked && currentUser?.blockName) {
      return [currentUser.blockName.toUpperCase()];
    }
    const set = new Set<string>();
    students.forEach((s) => s.block_name && set.add(s.block_name.toUpperCase()));
    return Array.from(set).sort();
  }, [students, isBlockLocked, currentUser]);

  const sankuls = useMemo(() => {
    if (isClusterLocked && currentUser?.clusterName) {
      return [currentUser.clusterName];
    }
    const set = new Set<string>();
    students.forEach((s) => {
      if (activeFilters.block && s.block_name.toUpperCase() !== activeFilters.block.toUpperCase()) return;
      if (s.sankul_name) set.add(s.sankul_name);
    });
    return Array.from(set).sort();
  }, [students, activeFilters.block, isClusterLocked, currentUser]);

  const schools = useMemo(() => {
    if (isSchoolUser && currentUser?.schoolName) {
      return [currentUser.schoolName];
    }
    const set = new Set<string>();
    students.forEach((s) => {
      if (activeFilters.block && s.block_name.toUpperCase() !== activeFilters.block.toUpperCase()) return;
      if (activeFilters.sankul && s.sankul_name !== activeFilters.sankul) return;
      if (s.school_name) set.add(s.school_name);
    });
    return Array.from(set).sort();
  }, [students, activeFilters.block, activeFilters.sankul, isSchoolUser, currentUser]);

  // 1. Block-wise Report Data
  const blockReportData = useMemo(() => {
    const map = new Map<string, { total: number; completed: number; pending: number; followUp: number; resolved: number }>();
    ['DANTEWADA', 'GEEDAM', 'KUAKONDA', 'KATEKALYAN'].forEach((b) => {
      map.set(b, { total: 0, completed: 0, pending: 0, followUp: 0, resolved: 0 });
    });

    filteredStudents.forEach((s) => {
      const b = (s.block_name || '').toUpperCase().trim();
      let item = map.get(b);
      if (!item) {
        item = { total: 0, completed: 0, pending: 0, followUp: 0, resolved: 0 };
        map.set(b, item);
      }
      item.total++;
      if (s.survey_status === 'SURVEY COMPLETED') item.completed++;
      else if (s.survey_status === 'PENDING') item.pending++;
      else if (s.survey_status === 'FOLLOW-UP REQUIRED') item.followUp++;
      else if (s.survey_status === 'RESOLVED') item.resolved++;
    });

    return Array.from(map.entries()).map(([block, counts]) => {
      const rate = counts.total > 0 ? parseFloat(((counts.completed + counts.resolved) / counts.total * 100).toFixed(1)) : 0;
      return {
        block,
        total: counts.total,
        completed: counts.completed,
        pending: counts.pending,
        followUp: counts.followUp,
        resolved: counts.resolved,
        completionRate: rate,
      };
    });
  }, [filteredStudents]);

  // 2. School-wise Report Data
  const schoolReportData = useMemo(() => {
    const map = new Map<string, { schoolName: string; udise: string; block: string; total: number; completed: number; pending: number; resolved: number }>();

    filteredStudents.forEach((s) => {
      const key = `${s.udise_code}_${s.school_name}`;
      let item = map.get(key);
      if (!item) {
        item = { schoolName: s.school_name, udise: s.udise_code, block: s.block_name, total: 0, completed: 0, pending: 0, resolved: 0 };
        map.set(key, item);
      }
      item.total++;
      if (s.survey_status === 'SURVEY COMPLETED') item.completed++;
      else if (s.survey_status === 'PENDING') item.pending++;
      else if (s.survey_status === 'RESOLVED') item.resolved++;
    });

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredStudents]);

  // 3. Reason-wise Report Data
  const reasonReportData = useMemo(() => {
    const map = new Map<string, { count: number; completed: number; followUp: number; resolved: number }>();

    filteredStudents.forEach((s) => {
      if (s.apaar_pending_reason) {
        const r = s.apaar_pending_reason.trim();
        let item = map.get(r);
        if (!item) {
          item = { count: 0, completed: 0, followUp: 0, resolved: 0 };
          map.set(r, item);
        }
        item.count++;
        if (s.survey_status === 'SURVEY COMPLETED') item.completed++;
        else if (s.survey_status === 'FOLLOW-UP REQUIRED') item.followUp++;
        else if (s.survey_status === 'RESOLVED') item.resolved++;
      }
    });

    const totalSurveyed = filteredStudents.filter((s) => s.apaar_pending_reason).length;

    return Array.from(map.entries())
      .map(([reason, stats]) => ({
        reason,
        count: stats.count,
        percentage: totalSurveyed > 0 ? ((stats.count / totalSurveyed) * 100).toFixed(1) : '0',
        completed: stats.completed,
        followUp: stats.followUp,
        resolved: stats.resolved,
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredStudents]);

  // 3B. Block × Reason Matrix Data
  const distinctBlocks = useMemo(() => {
    const list = ['DANTEWADA', 'GEEDAM', 'KUAKONDA', 'KATEKALYAN'];
    const set = new Set<string>(list);
    students.forEach((s) => {
      if (s.block_name && s.block_name.trim()) set.add(s.block_name.toUpperCase().trim());
    });
    return Array.from(set).sort((a, b) => {
      const idxA = list.indexOf(a);
      const idxB = list.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [students]);

  const blockReasonMatrix = useMemo(() => {
    return buildBlockReasonMatrix(filteredStudents, distinctBlocks);
  }, [filteredStudents, distinctBlocks]);

  // 3C. Operator-wise & Operator Remark-wise Report Data
  const operatorReportData = useMemo(() => {
    return buildOperatorSummaries(filteredStudents, operators);
  }, [filteredStudents, operators]);

  const operatorTotals = useMemo(() => {
    const totals = operatorReportData.reduce(
      (acc, o) => {
        acc.totalStudents += o.totalStudents;
        acc.remarkCompleted += o.remarkCompleted;
        acc.remarkPending += o.remarkPending;
        return acc;
      },
      { totalStudents: 0, remarkCompleted: 0, remarkPending: 0 }
    );
    const completionRate =
      totals.totalStudents > 0
        ? ((totals.remarkCompleted / totals.totalStudents) * 100).toFixed(1)
        : '0.0';
    return { ...totals, completionRate };
  }, [operatorReportData]);

  const operatorRemarkReportData = useMemo(() => {
    return buildOperatorRemarkSummaries(filteredStudents);
  }, [filteredStudents]);

  const operatorRemarkStats = useMemo(() => {
    const completed = filteredStudents.filter(hasOperatorRemark).length;
    const pending = filteredStudents.length - completed;
    return { completed, pending };
  }, [filteredStudents]);

  // Preview Table Helpers
  const formatApaarStatus = (status?: string) => {
    return status === 'YES' ? 'बन गई (YES)' : 'लंबित (Pending)';
  };

  const formatSurveyStatus = (status?: string) => {
    if (status === 'SURVEY COMPLETED') return 'सर्वे पूर्ण (Completed)';
    if (status === 'PENDING') return 'सर्वे लंबित (Pending)';
    if (status === 'FOLLOW-UP REQUIRED') return 'फॉलो-अप (Follow-up)';
    if (status === 'RESOLVED') return 'निराकृत (Resolved)';
    return status || '-';
  };

  const detailedPreviewHeaders = [
    'क्र.',
    'ब्लॉक',
    'संकुल',
    'स्कूल का नाम',
    'UDISE',
    'कक्षा',
    'पेन नंबर',
    'विद्यार्थी नाम (मार्कशीट)',
    'APAAR बन गई?',
    'नाम मिलान',
    'जन्मतिथि मिलान',
    'दस्तावेज़ उपलब्धता',
    'आधार उपलब्ध',
    'अपार न बनने का कारण',
    'सर्वे स्थिति',
    'सर्वेयर'
  ];

  const studentToPreviewRow = (s: Student, idx: number) => [
    idx + 1,
    s.block_name || '',
    s.sankul_name || '',
    s.school_name || '',
    s.udise_code || '',
    s.class_name || '',
    s.student_pen_number || '',
    s.student_name_marksheet || '',
    s.is_apaar_generated === 'YES' ? 'YES (बन गई)' : 'NO (लंबित)',
    s.name_match_status || '-',
    s.dob_match_status || '-',
    s.documents_available || '-',
    s.is_aadhaar_provided || '-',
    s.apaar_pending_reason || '-',
    s.survey_status || '',
    s.surveyor_name || '-'
  ];

  // Operator-wise Preview & Export Handlers
  const handlePreviewOperatorExcel = () => {
    const headers = [
      'क्र.',
      'ऑपरेटर नाम (Operator Name)',
      'स्टेशन / ऑपरेटर ID',
      'ब्लॉक (Block)',
      'आवंटित संकुल (Clusters)',
      'कुल छात्र',
      'रिमार्क पूर्ण (Completed)',
      'रिमार्क लंबित (Pending)',
      'पूर्णता %',
    ];
    const rows = operatorReportData.map((o, idx) => [
      idx + 1,
      o.operatorName,
      o.operatorId,
      o.block,
      o.clusters,
      o.totalStudents,
      o.remarkCompleted,
      o.remarkPending,
      `${o.completionRate}%`,
    ]);
    rows.push([
      '',
      `कुल योग (${operatorReportData.length} ऑपरेटर)`,
      '',
      '',
      '',
      operatorTotals.totalStudents,
      operatorTotals.remarkCompleted,
      operatorTotals.remarkPending,
      `${operatorTotals.completionRate}%`,
    ]);

    setPreviewData({
      title: `Operator-wise Progress Report (${operatorReportData.length} Operators)`,
      subtitle: 'कार्यालय कलेक्टर एवं जिला मिशन संचालक, समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.)',
      format: 'excel',
      filename: 'Dantewada_Operator_Wise_Report',
      sheetName: 'Operator_Summary',
      headers,
      rows,
      totalRecords: operatorReportData.length,
      onDownload: () => exportToExcel([headers, ...rows], 'Dantewada_Operator_Wise_Report', 'Operator_Summary'),
    });
  };

  const handlePreviewOperatorPDF = () => {
    const headers = [
      'क्र.',
      'ऑपरेटर नाम',
      'ID',
      'ब्लॉक',
      'कुल छात्र',
      'रिमार्क पूर्ण',
      'लंबित',
      'पूर्णता %',
    ];
    const rows = operatorReportData.map((o, idx) => [
      idx + 1,
      o.operatorName,
      o.operatorId,
      o.block,
      o.totalStudents,
      o.remarkCompleted,
      o.remarkPending,
      `${o.completionRate}%`,
    ]);

    setPreviewData({
      title: `Operator-wise Progress Report (${operatorReportData.length} Operators)`,
      subtitle: 'कार्यालय कलेक्टर एवं जिला मिशन संचालक, समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.)',
      format: 'pdf',
      filename: 'Dantewada_Operator_Wise_Report',
      headers,
      rows,
      totalRecords: operatorReportData.length,
      onDownload: (onProgress) =>
        generatePDFReport({
          title: 'Operator-wise APAAR Remark Report (ऑपरेटर-वार रिपोर्ट)',
          subtitle: 'कार्यालय कलेक्टर एवं जिला मिशन संचालक, समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.)',
          filename: 'Dantewada_Operator_Wise_Report',
          headers,
          rows,
          onProgress,
        }),
    });
  };

  const handlePreviewOperatorStudentsExcel = (op: OperatorSummaryRow) => {
    const safeName = op.operatorName.replace(/[:\\/?*\[\]\s]/g, '_').slice(0, 25);
    const filename = `Operator_${safeName}_Students`;
    setPreviewData({
      title: `ऑपरेटर: ${op.operatorName} (${op.operatorId}) - छात्र विवरण`,
      subtitle: `${op.block} • कुल ${op.totalStudents} छात्र (${op.remarkCompleted} पूर्ण, ${op.remarkPending} लंबित)`,
      format: 'excel',
      filename,
      sheetName: safeName.slice(0, 25) || 'Operator_Students',
      headers: detailedPreviewHeaders,
      rows: op.students.map(studentToPreviewRow),
      totalRecords: op.students.length,
      onDownload: () => exportStudentDetailedReport(op.students, filename),
    });
  };

  // Operator Remark-wise Preview & Export Handlers
  const handlePreviewOperatorRemarkExcel = () => {
    const headers = [
      'क्र.',
      'ऑपरेटर रिमार्क (Operator Remark)',
      'छात्र संख्या (Count)',
      'प्रतिशत %',
      'APAAR बन गई (YES)',
      'सर्वे पूर्ण (Completed)',
    ];
    const rows = operatorRemarkReportData.map((r, idx) => [
      idx + 1,
      r.remark,
      r.count,
      `${r.percentage}%`,
      r.apaarGenerated,
      r.surveyCompleted,
    ]);
    rows.push([
      '',
      'कुल रिमार्क पूर्ण (Total Remarked)',
      operatorRemarkStats.completed,
      '100.0%',
      operatorRemarkReportData.reduce((acc, r) => acc + r.apaarGenerated, 0),
      operatorRemarkReportData.reduce((acc, r) => acc + r.surveyCompleted, 0),
    ]);

    setPreviewData({
      title: 'Operator Remark-wise Summary Report (ऑपरेटर रिमार्क-वार रिपोर्ट)',
      subtitle: `रिमार्क पूर्ण: ${operatorRemarkStats.completed} • रिमार्क लंबित: ${operatorRemarkStats.pending}`,
      format: 'excel',
      filename: 'Dantewada_Operator_Remark_Wise_Report',
      sheetName: 'Operator_Remark_Summary',
      headers,
      rows,
      totalRecords: operatorRemarkReportData.length,
      onDownload: () =>
        exportToExcel([headers, ...rows], 'Dantewada_Operator_Remark_Wise_Report', 'Operator_Remark_Summary'),
    });
  };

  const handlePreviewOperatorRemarkPDF = () => {
    const headers = [
      'क्र.',
      'ऑपरेटर रिमार्क (Operator Remark)',
      'छात्र संख्या',
      'प्रतिशत %',
      'APAAR बन गई',
      'सर्वे पूर्ण',
    ];
    const rows = operatorRemarkReportData.map((r, idx) => [
      idx + 1,
      r.remark,
      r.count,
      `${r.percentage}%`,
      r.apaarGenerated,
      r.surveyCompleted,
    ]);

    setPreviewData({
      title: 'Operator Remark-wise Summary Report (ऑपरेटर रिमार्क-वार रिपोर्ट)',
      subtitle: `रिमार्क पूर्ण: ${operatorRemarkStats.completed} • रिमार्क लंबित: ${operatorRemarkStats.pending}`,
      format: 'pdf',
      filename: 'Dantewada_Operator_Remark_Wise_Report',
      headers,
      rows,
      totalRecords: operatorRemarkReportData.length,
      onDownload: (onProgress) =>
        generatePDFReport({
          title: 'Operator Remark-wise Report (ऑपरेटर रिमार्क-वार रिपोर्ट)',
          subtitle: 'कार्यालय कलेक्टर एवं जिला मिशन संचालक, समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.)',
          filename: 'Dantewada_Operator_Remark_Wise_Report',
          headers,
          rows,
          onProgress,
        }),
    });
  };

  const handlePreviewOperatorRemarkStudentsExcel = (remarkName: string, targetStudents: Student[]) => {
    const safeName = remarkName.replace(/[:\\/?*\[\]\s]/g, '_').slice(0, 25);
    const filename = `Operator_Remark_${safeName}`;
    setPreviewData({
      title: `ऑपरेटर रिमार्क: ${remarkName}`,
      subtitle: `कुल ${targetStudents.length} छात्र`,
      format: 'excel',
      filename,
      sheetName: 'Remark_Students',
      headers: detailedPreviewHeaders,
      rows: targetStudents.map(studentToPreviewRow),
      totalRecords: targetStudents.length,
      onDownload: () => exportStudentDetailedReport(targetStudents, filename),
    });
  };

  const handlePreviewOperatorRemarkStudentsPDF = (remarkName: string, targetStudents: Student[]) => {
    const pdfHeaders = [
      'क्र.',
      'ब्लॉक',
      'स्कूल का नाम',
      'कक्षा',
      'पेन नंबर',
      'विद्यार्थी नाम',
      'ऑपरेटर रिमार्क',
      'ऑपरेटर नाम',
    ];
    const pdfRows = targetStudents.map((s, idx) => [
      idx + 1,
      s.block_name || '-',
      s.school_name || '-',
      s.class_name || '-',
      s.student_pen_number || '-',
      s.student_name_marksheet || '-',
      s.operator_remark || '-',
      s.operator_name || '-',
    ]);
    const safeName = remarkName.replace(/[:\\/?*\[\]\s]/g, '_').slice(0, 25);
    const filename = `Operator_Remark_${safeName}_PDF`;

    setPreviewData({
      title: `ऑपरेटर रिमार्क: ${remarkName}`,
      subtitle: `कुल ${targetStudents.length} छात्र`,
      format: 'pdf',
      filename,
      headers: pdfHeaders,
      rows: pdfRows,
      totalRecords: targetStudents.length,
      onDownload: (onProgress) =>
        generatePDFReport({
          title: `ऑपरेटर रिमार्क रिपोर्ट: ${remarkName}`,
          subtitle: 'कार्यालय कलेक्टर एवं जिला मिशन संचालक, समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.)',
          filename,
          headers: pdfHeaders,
          rows: pdfRows,
          onProgress,
        }),
    });
  };

  // Helper to fetch students for a particular reason and optional block
  const getReasonStudents = (reasonName: string, blockName: string = '') => {
    return filterStudentsByReasonCategory(filteredStudents, reasonName, blockName);
  };

  // Preview & Export Single Reason Student Details (Excel)
  const handlePreviewReasonDetailsExcel = (reasonName: string, blockName: string = '') => {
    const targetStudents = getReasonStudents(reasonName, blockName);
    const rows = targetStudents.map(studentToPreviewRow);
    const scopeLabel = blockName ? `ब्लॉक: ${blockName}` : '';
    const reasonLabel = reasonName ? `कारण: ${reasonName}` : 'सभी कारण (All Reasons)';
    const safeTitle = scopeLabel ? `कारण-वार विस्तृत छात्र रिपोर्ट (${scopeLabel} - ${reasonLabel})` : `कारण-वार विस्तृत छात्र रिपोर्ट: ${reasonLabel}`;
    
    let safeFilename = 'APAAR';
    if (blockName) safeFilename += `_${blockName.replace(/[:\\/?*\[\]\s]/g, '_')}`;
    if (reasonName) safeFilename += `_Reason_${reasonName.replace(/[:\\/?*\[\]\s]/g, '_').slice(0, 20)}`;
    else safeFilename += '_All_Reasons';
    safeFilename += '_Students';

    setPreviewData({
      title: `${safeTitle} (${targetStudents.length.toLocaleString('en-IN')} छात्र)`,
      format: 'excel',
      filename: safeFilename,
      sheetName: blockName ? `${blockName.slice(0, 15)}_Students` : 'Reason_Students',
      headers: detailedPreviewHeaders,
      rows,
      totalRecords: targetStudents.length,
      onDownload: () => exportStudentDetailedReport(targetStudents, safeFilename)
    });
  };

  // Preview & Export Single Reason Student Details (PDF)
  const handlePreviewReasonDetailsPDF = (reasonName: string, blockName: string = '') => {
    const targetStudents = getReasonStudents(reasonName, blockName);
    const pdfHeaders = [
      'क्र.',
      'ब्लॉक (Block)',
      'संकुल (Cluster)',
      'स्कूल का नाम (School)',
      'कक्षा',
      'PEN नंबर',
      'विद्यार्थी नाम (Student Name)',
      'अपार लंबित कारण (Pending Reason)',
      'APAAR स्थिति',
      'सर्वेक्षण स्थिति'
    ];
    const pdfRows = targetStudents.map((s, idx) => [
      idx + 1,
      s.block_name || '-',
      s.sankul_name || '-',
      s.school_name || '-',
      s.class_name || '-',
      s.student_pen_number || '-',
      s.student_name_marksheet || '-',
      s.apaar_pending_reason || '-',
      formatApaarStatus(s.is_apaar_generated),
      formatSurveyStatus(s.survey_status)
    ]);
    const scopeLabel = blockName ? `[ब्लॉक: ${blockName}] ` : '';
    const reasonLabel = reasonName ? `कारण: ${reasonName}` : 'सभी कारणों की विस्तृत रिपोर्ट';
    const safeTitle = `${scopeLabel}${reasonLabel}`;
    
    let safeFilename = 'APAAR';
    if (blockName) safeFilename += `_${blockName.replace(/[:\\/?*\[\]\s]/g, '_')}`;
    if (reasonName) safeFilename += `_Reason_${reasonName.replace(/[:\\/?*\[\]\s]/g, '_').slice(0, 20)}`;
    else safeFilename += '_All_Reasons';
    safeFilename += '_PDF';

    setPreviewData({
      title: `${safeTitle} (${targetStudents.length.toLocaleString('en-IN')} छात्र)`,
      subtitle: `कार्यालय कलेक्टर एवं जिला मिशन संचालक, समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.)`,
      format: 'pdf',
      filename: safeFilename,
      headers: pdfHeaders,
      rows: pdfRows,
      totalRecords: targetStudents.length,
      onDownload: (onProgress) => generatePDFReport({
        title: safeTitle,
        subtitle: `कार्यालय कलेक्टर एवं जिला मिशन संचालक, समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.)`,
        filename: safeFilename,
        headers: pdfHeaders,
        rows: pdfRows,
        onProgress
      })
    });
  };

  // Export All Reasons Multi-Sheet Excel
  const handleExportAllReasonsMultiSheet = () => {
    const reasonGroups = reasonReportData.map((r) => ({
      reason: r.reason,
      students: filteredStudents.filter((s) => s.apaar_pending_reason?.trim() === r.reason.trim())
    }));
    const summaryRows = reasonReportData.map((r) => ({
      'Reason (अपार न बनने का कारण)': r.reason,
      'Student Count (छात्र संख्या)': r.count,
      'Percentage (प्रतिशत)': `${r.percentage}%`,
      'Survey Completed (पूर्ण)': r.completed,
      'Follow-up Required (फॉलो-अप)': r.followUp,
      'Resolved (निराकृत)': r.resolved
    }));
    exportReasonWiseMultiSheetReport(reasonGroups, summaryRows, 'Dantewada_Reason_Wise_All_Students');
  };

  // Export Multi-Sheet Excel by Block
  const handleExportBlockWiseMultiSheet = () => {
    const { rows, distinctBlocks, blockTotals, totalCount } = blockReasonMatrix;
    const summaryRows = rows.map((r, idx) => {
      const obj: Record<string, any> = {
        'क्र.': idx + 1,
        'Pending Reason': r.reason,
      };
      distinctBlocks.forEach((b) => {
        obj[b] = r.counts[b] || 0;
      });
      obj['Total'] = r.total;
      obj['Percentage'] = `${r.percentage}%`;
      return obj;
    });

    const blockGroups = distinctBlocks.map((b) => ({
      block: b,
      students: filteredStudents.filter((s) => (s.block_name || '').toUpperCase().trim() === b && !!s.apaar_pending_reason)
    }));

    exportBlockWiseMultiSheetReport(blockGroups, summaryRows, 'Dantewada_Block_Wise_Reason_Students');
  };

  // Preview & Export Block-wise Reason Matrix (Excel)
  const handlePreviewBlockReasonMatrixExcel = () => {
    const { rows, distinctBlocks, blockTotals, totalCount } = blockReasonMatrix;
    const excelRows = rows.map((r, idx) => {
      const obj: Record<string, any> = {
        'क्र. (S.No.)': idx + 1,
        'लंबित कारण (Pending Reason)': r.reason,
      };
      distinctBlocks.forEach((b) => {
        obj[b] = r.counts[b] || 0;
      });
      obj['कुल योग (Total)'] = r.total;
      obj['प्रतिशत (%)'] = `${r.percentage}%`;
      return obj;
    });

    const totalRow: Record<string, any> = {
      'क्र. (S.No.)': '',
      'लंबित कारण (Pending Reason)': 'कुल योग (Grand Total)',
    };
    distinctBlocks.forEach((b) => {
      totalRow[b] = blockTotals[b] || 0;
    });
    totalRow['कुल योग (Total)'] = totalCount;
    totalRow['प्रतिशत (%)'] = '100%';
    excelRows.push(totalRow);

    const headers = ['क्र.', 'लंबित कारण (Pending Reason)', ...distinctBlocks, 'कुल योग (Total)', 'प्रतिशत (%)'];
    const previewRows = rows.map((r, idx) => [
      idx + 1,
      r.reason,
      ...distinctBlocks.map((b) => r.counts[b] || 0),
      r.total,
      `${r.percentage}%`
    ]);
    previewRows.push([
      '',
      'कुल योग (Grand Total)',
      ...distinctBlocks.map((b) => blockTotals[b] || 0),
      totalCount,
      '100%'
    ]);

    setPreviewData({
      title: `Block-wise Reason Analysis Matrix (ब्लॉक-वार कारण विश्लेषण) - ${totalCount.toLocaleString('en-IN')} छात्र`,
      subtitle: 'District Dantewada - Reason Breakdown across Blocks',
      format: 'excel',
      filename: 'Dantewada_Block_Wise_Reason_Matrix',
      sheetName: 'Block_Reason_Matrix',
      headers,
      rows: previewRows,
      totalRecords: rows.length,
      onDownload: () => exportBlockWiseReasonMatrixReport(excelRows, 'Dantewada_Block_Wise_Reason_Matrix')
    });
  };

  // Preview & Export Block-wise Reason Matrix (PDF)
  const handlePreviewBlockReasonMatrixPDF = () => {
    const { rows, distinctBlocks, blockTotals, totalCount } = blockReasonMatrix;
    const pdfHeaders = ['क्र.', 'लंबित कारण (Pending Reason)', ...distinctBlocks, 'कुल छात्र (Total)', 'प्रतिशत (%)'];
    const pdfRows = rows.map((r, idx) => [
      idx + 1,
      r.reason,
      ...distinctBlocks.map((b) => r.counts[b] || 0),
      r.total,
      `${r.percentage}%`
    ]);
    pdfRows.push([
      '',
      'कुल योग (Grand Total)',
      ...distinctBlocks.map((b) => blockTotals[b] || 0),
      totalCount,
      '100%'
    ]);

    setPreviewData({
      title: 'BLOCK-WISE APAAR PENDING REASON REPORT (ब्लॉक-वार कारण विश्लेषण रिपोर्ट)',
      subtitle: `समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.) - सभी 4 ब्लॉकों में अपार लंबित कारणों की तुलना (कुल: ${totalCount} छात्र)`,
      format: 'pdf',
      filename: 'Dantewada_Block_Wise_Reason_Report_PDF',
      headers: pdfHeaders,
      rows: pdfRows,
      totalRecords: rows.length,
      onDownload: (onProgress) => generatePDFReport({
        title: 'BLOCK-WISE APAAR PENDING REASON REPORT',
        subtitle: `समग्र शिक्षा, जिला-दंतेवाड़ा (छ.ग.) - ब्लॉक-वार कारण तुलना (कुल: ${totalCount} छात्र)`,
        filename: 'Dantewada_Block_Wise_Reason_Report_PDF',
        headers: pdfHeaders,
        rows: pdfRows,
        onProgress
      })
    });
  };

  // Navigate to Students list filtered by reason & optional block
  const handleNavigateToReasonStudents = (reasonName: string, blockName: string = '') => {
    setActiveFilters((prev) => ({
      ...prev,
      reason: reasonName,
      block: blockName || prev.block,
    }));
    setActiveTab('students');
  };

  // 1. Block Wise
  const handlePreviewBlockExcel = () => {
    const rows = blockReportData.map((b) => ({
      'Block': b.block,
      'Total Students': b.total,
      'Survey Completed': b.completed,
      'Survey Pending': b.pending,
      'Follow-up Required': b.followUp,
      'Resolved': b.resolved,
      'Completion %': `${b.completionRate}%`
    }));
    setPreviewData({
      title: 'Block Wise Survey Report (ब्लॉक-वार सर्वेक्षण रिपोर्ट)',
      format: 'excel',
      filename: 'Dantewada_Block_Wise_APAAR_Report',
      sheetName: 'Block_Summary',
      headers: ['Block', 'Total Students', 'Survey Completed', 'Survey Pending', 'Follow-up Required', 'Resolved', 'Completion %'],
      rows: blockReportData.map((b) => [b.block, b.total, b.completed, b.pending, b.followUp, b.resolved, `${b.completionRate}%`]),
      totalRecords: blockReportData.length,
      onDownload: () => exportToExcel(rows, 'Dantewada_Block_Wise_APAAR_Report', 'Block_Summary')
    });
  };

  const handlePreviewBlockPDF = () => {
    const headers = ['क्र.', 'ब्लॉक का नाम (Block)', 'कुल छात्र (Total)', 'सर्वेक्षण पूर्ण (Completed)', 'सर्वेक्षण लंबित (Pending)', 'फॉलो-अप (Follow-up)', 'निराकृत (Resolved)', 'पूर्णता % (Rate)'];
    const rows = blockReportData.map((b, idx) => [idx + 1, b.block, b.total, b.completed, b.pending, b.followUp, b.resolved, `${b.completionRate}%`]);
    setPreviewData({
      title: 'BLOCK-WISE APAAR PENDING SURVEY REPORT (ब्लॉक-वार अपार सर्वेक्षण रिपोर्ट)',
      format: 'pdf',
      filename: 'Dantewada_Block_Wise_Report',
      headers,
      rows,
      totalRecords: rows.length,
      onDownload: (onProgress) => generatePDFReport({
        title: 'BLOCK-WISE APAAR PENDING SURVEY REPORT',
        filename: 'Dantewada_Block_Wise_Report',
        headers,
        rows,
        onProgress
      })
    });
  };

  // 2. School Wise
  const handlePreviewSchoolExcel = () => {
    const rows = schoolReportData.map((s) => ({
      'School Name': s.schoolName,
      'UDISE Code': s.udise,
      'Block': s.block,
      'Total Students': s.total,
      'Survey Completed': s.completed,
      'Survey Pending': s.pending,
      'Resolved': s.resolved,
      'Completion %': `${s.total > 0 ? ((s.completed + s.resolved) / s.total * 100).toFixed(1) : 0}%`
    }));
    const previewRows = schoolReportData.map((s) => [
      s.schoolName,
      s.udise,
      s.block,
      s.total,
      s.completed,
      s.pending,
      s.resolved,
      `${s.total > 0 ? ((s.completed + s.resolved) / s.total * 100).toFixed(1) : 0}%`
    ]);
    setPreviewData({
      title: 'School Wise Survey Report (स्कूल-वार सर्वेक्षण रिपोर्ट)',
      format: 'excel',
      filename: 'Dantewada_School_Wise_APAAR_Report',
      sheetName: 'School_Summary',
      headers: ['School Name', 'UDISE Code', 'Block', 'Total Students', 'Survey Completed', 'Survey Pending', 'Resolved', 'Completion %'],
      rows: previewRows,
      totalRecords: schoolReportData.length,
      onDownload: () => exportToExcel(rows, 'Dantewada_School_Wise_APAAR_Report', 'School_Summary')
    });
  };

  const handlePreviewSchoolPDF = () => {
    const headers = ['क्र.', 'स्कूल का नाम (School)', 'UDISE कोड', 'ब्लॉक (Block)', 'कुल छात्र (Total)', 'सर्वे पूर्ण (Completed)', 'लंबित (Pending)', 'निराकृत (Resolved)', 'पूर्णता % (Rate)'];
    const rows = schoolReportData.map((s, idx) => [
      idx + 1,
      s.schoolName,
      s.udise,
      s.block,
      s.total,
      s.completed,
      s.pending,
      s.resolved,
      `${s.total > 0 ? ((s.completed + s.resolved) / s.total * 100).toFixed(1) : 0}%`
    ]);
    setPreviewData({
      title: 'SCHOOL-WISE APAAR PENDING SURVEY REPORT (स्कूल-वार सर्वेक्षण रिपोर्ट)',
      format: 'pdf',
      filename: 'Dantewada_School_Wise_Report',
      headers,
      rows,
      totalRecords: rows.length,
      onDownload: (onProgress) => generatePDFReport({
        title: 'SCHOOL-WISE APAAR PENDING SURVEY REPORT',
        filename: 'Dantewada_School_Wise_Report',
        headers,
        rows,
        onProgress
      })
    });
  };

  // 3. Reason Wise
  const handlePreviewReasonExcel = () => {
    const rows = reasonReportData.map((r) => ({
      'Reason': r.reason,
      'Student Count': r.count,
      'Percentage': `${r.percentage}%`,
      'Survey Completed': r.completed,
      'Follow-up Required': r.followUp,
      'Resolved': r.resolved
    }));
    const previewRows = reasonReportData.map((r) => [
      r.reason,
      r.count,
      `${r.percentage}%`,
      r.completed,
      r.followUp,
      r.resolved
    ]);
    setPreviewData({
      title: 'Reason Wise Analysis Report (कारण-वार विश्लेषण रिपोर्ट)',
      format: 'excel',
      filename: 'Dantewada_Reason_Wise_APAAR_Report',
      sheetName: 'Reason_Analysis',
      headers: ['Reason', 'Student Count', 'Percentage', 'Survey Completed', 'Follow-up Required', 'Resolved'],
      rows: previewRows,
      totalRecords: reasonReportData.length,
      onDownload: () => exportToExcel(rows, 'Dantewada_Reason_Wise_APAAR_Report', 'Reason_Analysis')
    });
  };

  const handlePreviewReasonPDF = () => {
    const headers = ['क्र.', 'अपार लंबित कारण (Pending Reason)', 'छात्र संख्या (Count)', 'प्रतिशत (%)', 'सर्वे पूर्ण (Completed)', 'फॉलो-अप (Follow-up)', 'निराकृत (Resolved)'];
    const rows = reasonReportData.map((r, idx) => [idx + 1, r.reason, r.count, `${r.percentage}%`, r.completed, r.followUp, r.resolved]);
    setPreviewData({
      title: 'REASON-WISE APAAR PENDING ANALYSIS REPORT (कारण-वार विश्लेषण रिपोर्ट)',
      format: 'pdf',
      filename: 'Dantewada_Reason_Wise_Report',
      headers,
      rows,
      totalRecords: rows.length,
      onDownload: (onProgress) => generatePDFReport({
        title: 'REASON-WISE APAAR PENDING ANALYSIS REPORT',
        filename: 'Dantewada_Reason_Wise_Report',
        headers,
        rows,
        onProgress
      })
    });
  };

  // 4. Survey Status
  const handlePreviewStatusExcel = () => {
    const statusStats = [
      { status: 'SURVEY COMPLETED', count: filteredStudents.filter((s) => s.survey_status === 'SURVEY COMPLETED').length },
      { status: 'PENDING', count: filteredStudents.filter((s) => s.survey_status === 'PENDING').length },
      { status: 'FOLLOW-UP REQUIRED', count: filteredStudents.filter((s) => s.survey_status === 'FOLLOW-UP REQUIRED').length },
      { status: 'RESOLVED', count: filteredStudents.filter((s) => s.survey_status === 'RESOLVED').length },
    ];
    const total = filteredStudents.length;
    const rows = statusStats.map((s) => ({
      'Survey Status': s.status,
      'Student Count': s.count,
      'Percentage': `${total > 0 ? ((s.count / total) * 100).toFixed(1) : 0}%`
    }));
    setPreviewData({
      title: 'Survey Status Summary Report (सर्वेक्षण स्थिति रिपोर्ट)',
      format: 'excel',
      filename: 'Dantewada_Survey_Status_Report',
      sheetName: 'Status_Summary',
      headers: ['Survey Status', 'Student Count', 'Percentage %'],
      rows: statusStats.map((s) => [s.status, s.count, `${total > 0 ? ((s.count / total) * 100).toFixed(1) : 0}%`]),
      totalRecords: statusStats.length,
      onDownload: () => exportToExcel(rows, 'Dantewada_Survey_Status_Report', 'Status_Summary')
    });
  };

  const handlePreviewStatusPDF = () => {
    const statusStats = [
      { status: 'सर्वेक्षण पूर्ण (Survey Completed)', count: filteredStudents.filter((s) => s.survey_status === 'SURVEY COMPLETED').length },
      { status: 'सर्वेक्षण लंबित (Survey Pending)', count: filteredStudents.filter((s) => s.survey_status === 'PENDING').length },
      { status: 'फॉलो-अप आवश्यक (Follow-up Required)', count: filteredStudents.filter((s) => s.survey_status === 'FOLLOW-UP REQUIRED').length },
      { status: 'निराकृत (Resolved)', count: filteredStudents.filter((s) => s.survey_status === 'RESOLVED').length },
    ];
    const total = filteredStudents.length;
    const headers = ['क्र.', 'सर्वेक्षण स्थिति (Survey Status)', 'विद्यार्थी संख्या (Student Count)', 'प्रतिशत (%)'];
    const rows = statusStats.map((s, idx) => [idx + 1, s.status, s.count, `${total > 0 ? ((s.count / total) * 100).toFixed(1) : 0}%`]);
    setPreviewData({
      title: 'SURVEY STATUS SUMMARY REPORT (सर्वेक्षण स्थिति सारांश रिपोर्ट)',
      format: 'pdf',
      filename: 'Dantewada_Survey_Status_Report',
      headers,
      rows,
      totalRecords: rows.length,
      onDownload: (onProgress) => generatePDFReport({
        title: 'SURVEY STATUS SUMMARY REPORT',
        filename: 'Dantewada_Survey_Status_Report',
        headers,
        rows,
        onProgress
      })
    });
  };

  // 5. Pending Survey
  const handlePreviewPendingExcel = () => {
    const pendings = filteredStudents.filter((s) => s.survey_status === 'PENDING');
    const rows = pendings.map(studentToPreviewRow);
    setPreviewData({
      title: 'Pending Survey Students Report (लंबित सर्वेक्षण विद्यार्थी सूची)',
      format: 'excel',
      filename: 'Dantewada_Pending_Students_Report',
      sheetName: 'Pending_Students',
      headers: detailedPreviewHeaders,
      rows,
      totalRecords: pendings.length,
      onDownload: () => exportStudentDetailedReport(pendings, 'Dantewada_Pending_Students_Report')
    });
  };

  const handlePreviewPendingPDF = () => {
    const pendings = filteredStudents.filter((s) => s.survey_status === 'PENDING');
    const pdfHeaders = ['क्र.', 'ब्लॉक (Block)', 'संकुल (Cluster)', 'स्कूल (School)', 'कक्षा', 'PEN नंबर', 'विद्यार्थी नाम (Student Name)', 'अपार लंबित कारण', 'सर्वेक्षण स्थिति'];
    const pdfRows = pendings.map((s, idx) => [
      idx + 1,
      s.block_name || '-',
      s.sankul_name || '-',
      s.school_name || '-',
      s.class_name || '-',
      s.student_pen_number || '-',
      s.student_name_marksheet || '-',
      s.apaar_pending_reason || 'लंबित (Pending)',
      '⏳ सर्वे लंबित (Pending)'
    ]);
    setPreviewData({
      title: `PENDING SURVEY STUDENTS REPORT - लंबित सर्वेक्षण विद्यार्थी (कुल: ${pendings.length} छात्र)`,
      format: 'pdf',
      filename: 'Dantewada_Pending_Students_PDF',
      headers: pdfHeaders,
      rows: pdfRows,
      totalRecords: pendings.length,
      onDownload: (onProgress) => generatePDFReport({
        title: `PENDING SURVEY STUDENTS REPORT (कुल: ${pendings.length} छात्र)`,
        filename: 'Dantewada_Pending_Students_PDF',
        headers: pdfHeaders,
        rows: pdfRows,
        onProgress
      })
    });
  };

  // 6. Completed Survey
  const handlePreviewCompletedExcel = () => {
    const completed = filteredStudents.filter((s) => s.survey_status === 'SURVEY COMPLETED');
    const rows = completed.map(studentToPreviewRow);
    setPreviewData({
      title: 'Completed Survey Students Report (पूर्ण सर्वेक्षण विद्यार्थी सूची)',
      format: 'excel',
      filename: 'Dantewada_Completed_Survey_Report',
      sheetName: 'Completed_Survey',
      headers: detailedPreviewHeaders,
      rows,
      totalRecords: completed.length,
      onDownload: () => exportStudentDetailedReport(completed, 'Dantewada_Completed_Survey_Report')
    });
  };

  const handlePreviewCompletedPDF = () => {
    const completed = filteredStudents.filter((s) => s.survey_status === 'SURVEY COMPLETED');
    const pdfHeaders = ['क्र.', 'ब्लॉक (Block)', 'संकुल (Cluster)', 'स्कूल (School)', 'कक्षा', 'PEN नंबर', 'विद्यार्थी नाम (Student Name)', 'अपार लंबित कारण (Pending Reason)', 'APAAR स्थिति', 'सर्वे स्थिति'];
    const pdfRows = completed.map((s, idx) => [
      idx + 1,
      s.block_name || '-',
      s.sankul_name || '-',
      s.school_name || '-',
      s.class_name || '-',
      s.student_pen_number || '-',
      s.student_name_marksheet || '-',
      s.apaar_pending_reason || 'कारण दर्ज नहीं',
      formatApaarStatus(s.is_apaar_generated),
      '✓ सर्वे पूर्ण (Completed)'
    ]);
    setPreviewData({
      title: `COMPLETED SURVEY STUDENTS REPORT - पूर्ण सर्वेक्षण विद्यार्थी (कुल: ${completed.length} छात्र)`,
      format: 'pdf',
      filename: 'Dantewada_Completed_Survey_PDF',
      headers: pdfHeaders,
      rows: pdfRows,
      totalRecords: completed.length,
      onDownload: (onProgress) => generatePDFReport({
        title: `COMPLETED SURVEY STUDENTS REPORT (कुल: ${completed.length} छात्र)`,
        filename: 'Dantewada_Completed_Survey_PDF',
        headers: pdfHeaders,
        rows: pdfRows,
        onProgress
      })
    });
  };

  // 6B. APAAR ID Generated Report (बन गई है - YES)
  const handlePreviewApaarGeneratedExcel = () => {
    const apaarStudents = filteredStudents.filter((s) => s.is_apaar_generated === 'YES');
    const rows = apaarStudents.map(studentToPreviewRow);
    setPreviewData({
      title: `APAAR ID Generated Students Report - बन गई (YES) (${apaarStudents.length.toLocaleString('en-IN')} छात्र)`,
      format: 'excel',
      filename: 'Dantewada_APAAR_ID_Generated_Students_Report',
      sheetName: 'APAAR_Generated',
      headers: detailedPreviewHeaders,
      rows,
      totalRecords: apaarStudents.length,
      onDownload: () => exportStudentDetailedReport(apaarStudents, 'Dantewada_APAAR_ID_Generated_Students_Report')
    });
  };

  const handlePreviewApaarGeneratedPDF = () => {
    const apaarStudents = filteredStudents.filter((s) => s.is_apaar_generated === 'YES');
    const pdfHeaders = ['क्र.', 'ब्लॉक (Block)', 'संकुल (Cluster)', 'स्कूल (School)', 'कक्षा', 'PEN नंबर', 'विद्यार्थी नाम (Student Name)', 'APAAR स्थिति'];
    const pdfRows = apaarStudents.map((s, idx) => [
      idx + 1,
      s.block_name || '-',
      s.sankul_name || '-',
      s.school_name || '-',
      s.class_name || '-',
      s.student_pen_number || '-',
      s.student_name_marksheet || '-',
      '✓ बन गई (YES)'
    ]);
    setPreviewData({
      title: `APAAR ID GENERATED STUDENTS REPORT - बन गई (कुल: ${apaarStudents.length} छात्र)`,
      format: 'pdf',
      filename: 'Dantewada_APAAR_Generated_Students_PDF',
      headers: pdfHeaders,
      rows: pdfRows,
      totalRecords: apaarStudents.length,
      onDownload: (onProgress) => generatePDFReport({
        title: `APAAR ID GENERATED STUDENTS REPORT (कुल: ${apaarStudents.length} छात्र)`,
        filename: 'Dantewada_APAAR_Generated_Students_PDF',
        headers: pdfHeaders,
        rows: pdfRows,
        onProgress
      })
    });
  };

  // 7. Master Detailed Survey
  const handlePreviewDetailedExcel = () => {
    const rows = filteredStudents.map(studentToPreviewRow);
    setPreviewData({
      title: 'Detailed Student Survey Master Report (मास्टर विद्यार्थी सर्वेक्षण विस्तृत रिपोर्ट)',
      format: 'excel',
      filename: 'Dantewada_Detailed_Student_Survey_Report',
      sheetName: 'Student_Survey',
      headers: detailedPreviewHeaders,
      rows,
      totalRecords: filteredStudents.length,
      onDownload: () => exportStudentDetailedReport(filteredStudents, 'Dantewada_Detailed_Student_Survey_Report')
    });
  };

  const handlePreviewDetailedPDF = () => {
    const pdfHeaders = ['क्र.', 'ब्लॉक (Block)', 'संकुल (Cluster)', 'स्कूल (School)', 'कक्षा', 'PEN नंबर', 'विद्यार्थी नाम (Student Name)', 'अपार लंबित कारण (Pending Reason)', 'APAAR स्थिति', 'सर्वे स्थिति'];
    const pdfRows = filteredStudents.map((s, idx) => [
      idx + 1,
      s.block_name || '-',
      s.sankul_name || '-',
      s.school_name || '-',
      s.class_name || '-',
      s.student_pen_number || '-',
      s.student_name_marksheet || '-',
      s.apaar_pending_reason || '-',
      formatApaarStatus(s.is_apaar_generated),
      formatSurveyStatus(s.survey_status)
    ]);
    setPreviewData({
      title: `DETAILED STUDENT SURVEY MASTER REPORT - विस्तृत मास्टर रिपोर्ट (कुल: ${filteredStudents.length} छात्र)`,
      filename: 'Dantewada_Student_Survey_Master',
      format: 'pdf',
      headers: pdfHeaders,
      rows: pdfRows,
      totalRecords: filteredStudents.length,
      onDownload: (onProgress) => generatePDFReport({
        title: `DETAILED STUDENT SURVEY MASTER REPORT (कुल: ${filteredStudents.length} छात्र)`,
        filename: 'Dantewada_Student_Survey_Master',
        headers: pdfHeaders,
        rows: pdfRows,
        onProgress
      })
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Title */}
      <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Survey Reports (सर्वेक्षण रिपोर्ट्स एवं विश्लेषण)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Download standard Excel & PDF administrative reports filtered by block, school, or status.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
            <Filter className="w-3.5 h-3.5 text-blue-700" />
            <span>Filter Report Scope (रिपोर्ट फ़िल्टर)</span>
          </span>
          {(activeFilters.block || activeFilters.sankul || activeFilters.school || activeFilters.surveyStatus || activeFilters.reason || activeFilters.apaarStatus) && (
            <button
              onClick={resetFilters}
              className="text-xs text-rose-600 hover:text-rose-800 font-medium flex items-center space-x-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div>
            <label className="text-[10px] text-slate-500 block mb-0.5">Block</label>
            <select
              value={isBlockLocked ? currentUser?.blockName || '' : activeFilters.block}
              disabled={isBlockLocked}
              onChange={(e) => setActiveFilters((prev) => ({ ...prev, block: e.target.value, sankul: '', school: '' }))}
              className={`w-full border rounded p-1.5 text-xs ${
                isBlockLocked ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              {isBlockLocked ? (
                <option value={currentUser?.blockName || ''}>{currentUser?.blockName}</option>
              ) : (
                <>
                  <option value="">All Blocks</option>
                  {blocks.map((b) => <option key={b} value={b}>{b}</option>)}
                </>
              )}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-500 block mb-0.5">Cluster</label>
            <select
              value={isClusterLocked ? currentUser?.clusterName || '' : activeFilters.sankul}
              disabled={isClusterLocked}
              onChange={(e) => setActiveFilters((prev) => ({ ...prev, sankul: e.target.value, school: '' }))}
              className={`w-full border rounded p-1.5 text-xs ${
                isClusterLocked ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              {isClusterLocked ? (
                <option value={currentUser?.clusterName || ''}>{currentUser?.clusterName}</option>
              ) : (
                <>
                  <option value="">All Clusters</option>
                  {sankuls.map((s) => <option key={s} value={s}>{s}</option>)}
                </>
              )}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-500 block mb-0.5">School</label>
            <select
              value={isSchoolUser ? currentUser?.schoolName || '' : activeFilters.school}
              disabled={isSchoolUser}
              onChange={(e) => setActiveFilters((prev) => ({ ...prev, school: e.target.value }))}
              className={`w-full border rounded p-1.5 text-xs truncate ${
                isSchoolUser ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              {isSchoolUser ? (
                <option value={currentUser?.schoolName || ''}>{currentUser?.schoolName}</option>
              ) : (
                <>
                  <option value="">All Schools</option>
                  {schools.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
                </>
              )}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-500 block mb-0.5">Survey Status</label>
            <select
              value={activeFilters.surveyStatus}
              onChange={(e) => setActiveFilters((prev) => ({ ...prev, surveyStatus: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 text-slate-800"
            >
              <option value="">All Statuses</option>
              {SURVEY_STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-500 block mb-0.5">Reason (कारण)</label>
            <select
              value={activeFilters.reason}
              onChange={(e) => setActiveFilters((prev) => ({ ...prev, reason: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 text-slate-800 text-xs truncate"
            >
              <option value="">All Reasons (सभी कारण)</option>
              {availableReasons.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-500 block mb-0.5 font-medium text-emerald-800">APAAR स्थिति</label>
            <select
              value={activeFilters.apaarStatus || ''}
              onChange={(e) => setActiveFilters((prev) => ({ ...prev, apaarStatus: e.target.value }))}
              className="w-full bg-slate-50 border border-emerald-300 rounded p-1.5 text-slate-800 text-xs font-semibold"
            >
              <option value="">All (सभी छात्र)</option>
              <option value="YES">✓ APAAR बन गई (YES)</option>
              <option value="NO">⏳ APAAR लंबित (NO)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 7 Report Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        
        {/* Card 1: Block Wise (Admin Only) */}
        {!isBlockLocked && (
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded uppercase">
                Administrative
              </span>
              <h3 className="text-sm font-bold text-slate-900 mt-2">1. Block Wise Report</h3>
              <p className="text-xs text-slate-500 mt-1">
                Summary across 4 blocks (Dantewada, Geedam, Kuakonda, Katekalyan) with completion rates.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-2">
              <button
                onClick={handlePreviewBlockExcel}
                className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                onClick={handlePreviewBlockPDF}
                className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
          </div>
        )}

        {/* Card 2: School Wise */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded uppercase">
              School Breakdown
            </span>
            <h3 className="text-sm font-bold text-slate-900 mt-2">2. School Wise Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              Detailed tracking for each of the 724 schools in the district with UDISE codes.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-2">
            <button
              onClick={handlePreviewSchoolExcel}
              className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handlePreviewSchoolPDF}
              className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Card 3: Reason Wise */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded uppercase">
              Root Cause
            </span>
            <h3 className="text-sm font-bold text-slate-900 mt-2">3. Reason Wise Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              Analysis of name mismatch, DOB mismatch, missing Aadhaar, and consent issues.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-2">
            <button
              onClick={handlePreviewReasonExcel}
              className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (Summary)</span>
            </button>
            <button
              onClick={handlePreviewReasonPDF}
              className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF (Summary)</span>
            </button>
          </div>
        </div>

        {/* Card 3B: Reason-Wise Student Detailed Report */}
        <div className="bg-white border-2 border-amber-300/80 rounded-lg p-4 shadow-2xs flex flex-col justify-between relative overflow-hidden bg-linear-to-b from-amber-50/40 to-white">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-amber-900 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded uppercase">
                Reason Student Details (विस्तृत)
              </span>
              <span className="text-[11px] font-bold text-amber-900 tabular-nums">
                {selectedDetailedBlock ? `${selectedDetailedBlock}: ` : ''}
                {getReasonStudents(selectedDetailedReason, selectedDetailedBlock).length} छात्र
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-2">
              Reason-wise Detailed Report
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              किसी भी विशिष्ट कारण व ब्लॉक के छात्रों की विस्तृत सूची (PEN, नाम, स्कूल, कक्षा, आदि) डाउनलोड करें।
            </p>

            {/* Select Block & Reason */}
            <div className="mt-2.5 space-y-2">
              <div>
                <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                  ब्लॉक चुनें (Select Block):
                </label>
                <select
                  value={selectedDetailedBlock}
                  disabled={isBlockLocked}
                  onChange={(e) => setSelectedDetailedBlock(e.target.value)}
                  className={`w-full border rounded p-1.5 text-xs truncate font-medium ${
                    isBlockLocked
                      ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                      : 'bg-white border-amber-300 text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500'
                  }`}
                >
                  <option value="">-- सभी ब्लॉक (All Blocks) --</option>
                  {blocks.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                  विशिष्ट कारण चुनें (Select Reason):
                </label>
                <select
                  value={selectedDetailedReason}
                  onChange={(e) => setSelectedDetailedReason(e.target.value)}
                  className="w-full bg-white border border-amber-300 rounded p-1.5 text-xs text-slate-800 truncate focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-medium"
                >
                  <option value="">-- सभी कारण (All Reasons) --</option>
                  {reasonReportData.map((r) => {
                    const blockCount = selectedDetailedBlock
                      ? getReasonStudents(r.reason, selectedDetailedBlock).length
                      : r.count;
                    return (
                      <option key={r.reason} value={r.reason}>
                        {r.reason} ({blockCount} छात्र)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-amber-100 space-y-2">
            <div className="flex items-center space-x-2">
              <button
                onClick={() => handlePreviewReasonDetailsExcel(selectedDetailedReason, selectedDetailedBlock)}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
                title="चयनित ब्लॉक व कारण के छात्रों की विस्तृत एक्सेल रिपोर्ट डाउनलोड/प्रिव्यू करें"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel विवरण</span>
              </button>
              <button
                onClick={() => handlePreviewReasonDetailsPDF(selectedDetailedReason, selectedDetailedBlock)}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
                title="चयनित ब्लॉक व कारण के छात्रों की पीडीएफ रिपोर्ट डाउनलोड/प्रिव्यू करें"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF विवरण</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={handleExportAllReasonsMultiSheet}
                className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold py-1 px-1.5 rounded flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                title="सिंगल एक्सेल जिसमें प्रत्येक कारण की अलग शीट हो"
              >
                <Layers className="w-3 h-3 text-amber-700 shrink-0" />
                <span className="truncate">ऑल-रीजन शीट</span>
              </button>
              <button
                onClick={handleExportBlockWiseMultiSheet}
                className="bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-300 text-[11px] font-semibold py-1 px-1.5 rounded flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                title="सिंगल एक्सेल जिसमें प्रत्येक ब्लॉक की अलग शीट हो"
              >
                <Building className="w-3 h-3 text-indigo-700 shrink-0" />
                <span className="truncate">ऑल-ब्लॉक शीट</span>
              </button>
            </div>
          </div>
        </div>

        {/* Card 3C: Block-Wise Reason Matrix Report */}
        {!isBlockLocked && (
          <div className="bg-white border-2 border-indigo-300/80 rounded-lg p-4 shadow-2xs flex flex-col justify-between relative overflow-hidden bg-linear-to-b from-indigo-50/40 to-white">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-indigo-900 bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded uppercase">
                  Block × Reason Matrix
                </span>
                <span className="text-[11px] font-bold text-indigo-900 tabular-nums">
                  {blockReasonMatrix.totalCount} छात्र
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 mt-2">
                3C. Block-wise Reason Report
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                चारों ब्लॉकों (दंतेवाड़ा, गीदम, कुआकोंडा, कटेकल्याण) में प्रत्येक कारण के छात्रों का क्रॉस-टैब मैट्रिक्स, सारांश व तुलना।
              </p>
            </div>

            <div className="mt-3 pt-3 border-t border-indigo-100 space-y-2">
              <div className="flex items-center space-x-2">
                <button
                  onClick={handlePreviewBlockReasonMatrixExcel}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
                  title="ब्लॉक-वार कारण मैट्रिक्स एक्सेल डाउनलोड/प्रिव्यू करें"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel मैट्रिक्स</span>
                </button>
                <button
                  onClick={handlePreviewBlockReasonMatrixPDF}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
                  title="ब्लॉक-वार कारण सारांश पीडीएफ डाउनलोड/प्रिव्यू करें"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF सारांश</span>
                </button>
              </div>

              <div className="flex items-center space-x-1.5">
                <button
                  onClick={handleExportBlockWiseMultiSheet}
                  className="flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-300 text-[11px] font-semibold py-1 px-2 rounded flex items-center justify-center space-x-1.5 cursor-pointer transition-colors"
                  title="प्रत्येक ब्लॉक की अलग शीट वाला एक्सेल डाउनलोड करें"
                >
                  <Layers className="w-3.5 h-3.5 text-indigo-700" />
                  <span>ब्लॉक-वार मल्टी-शीट Excel</span>
                </button>
                <button
                  onClick={() => setSelectedReportView('block_reason')}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-semibold py-1 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                  title="नीचे लाइव टेबल में देखें"
                >
                  <Eye className="w-3 h-3 text-slate-600" />
                  <span>टेबल देखें</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Card 4: Survey Status Report */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded uppercase">
              Status Metrics
            </span>
            <h3 className="text-sm font-bold text-slate-900 mt-2">4. Survey Status Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              Counts by Completed, Pending, Follow-up Required, and Resolved categories.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-2">
            <button
              onClick={handlePreviewStatusExcel}
              className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handlePreviewStatusPDF}
              className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Card 5: Pending Survey Report */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded uppercase">
              Action Priority
            </span>
            <h3 className="text-sm font-bold text-slate-900 mt-2">5. Pending Survey Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              List of all students whose field survey is still pending for targeted surveyor follow-up.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-2">
            <button
              onClick={handlePreviewPendingExcel}
              className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handlePreviewPendingPDF}
              className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Card 6: Completed Survey Report */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded uppercase">
              Verified Records
            </span>
            <h3 className="text-sm font-bold text-slate-900 mt-2">6. Completed Survey Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              List of surveyed students with recorded reasons and document availability status.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-2">
            <button
              onClick={handlePreviewCompletedExcel}
              className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handlePreviewCompletedPDF}
              className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Card 6B: APAAR ID Generated Report (बन गई है - YES) */}
        <div className="bg-white border-2 border-emerald-400 rounded-lg p-4 shadow-2xs flex flex-col justify-between bg-gradient-to-b from-emerald-50/50 to-white">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-emerald-900 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded uppercase">
                APAAR ID बन गई (YES)
              </span>
              <span className="text-[11px] font-bold text-emerald-800 tabular-nums">
                {filteredStudents.filter(s => s.is_apaar_generated === 'YES').length} छात्र
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-2">6B. APAAR Generated Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              उन सभी विद्यार्थियों की विशेष सूची जिनकी APAAR ID बन चुकी है (YES)। एक्सेल व पीडीएफ डाउनलोड करें।
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-emerald-100 flex items-center space-x-2">
            <button
              onClick={handlePreviewApaarGeneratedExcel}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handlePreviewApaarGeneratedPDF}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Card 6C: Operator Wise Report (Admin Only) */}
        {isAdmin && (
        <>
        <div className="bg-white border-2 border-teal-300/80 rounded-lg p-4 shadow-2xs flex flex-col justify-between bg-linear-to-b from-teal-50/40 to-white">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-teal-900 bg-teal-100 border border-teal-200 px-2 py-0.5 rounded uppercase">
                Operator-wise
              </span>
              <span className="text-[11px] font-bold text-teal-800 tabular-nums">
                {operatorReportData.length} ऑपरेटर
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-2">6C. Operator Wise Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              प्रत्येक ऑपरेटर के अंतर्गत कुल छात्र, ऑपरेटर रिमार्क पूर्ण व लंबित प्रगति रिपोर्ट।
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-teal-100 space-y-2">
            <div className="flex items-center space-x-2">
              <button
                onClick={handlePreviewOperatorExcel}
                disabled={operatorReportData.length === 0}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                onClick={handlePreviewOperatorPDF}
                disabled={operatorReportData.length === 0}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
            <button
              onClick={() => setSelectedReportView('operator')}
              className="w-full bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-300 text-[11px] font-semibold py-1 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer transition-colors"
            >
              <Eye className="w-3 h-3 text-teal-700" />
              <span>लाइव टेबल देखें</span>
            </button>
          </div>
        </div>

        {/* Card 6D: Operator Remark Wise Report */}
        <div className="bg-white border-2 border-indigo-300/80 rounded-lg p-4 shadow-2xs flex flex-col justify-between bg-linear-to-b from-indigo-50/40 to-white">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-indigo-900 bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded uppercase">
                Operator Remark-wise
              </span>
              <span className="text-[11px] font-bold text-indigo-800 tabular-nums">
                {operatorRemarkStats.completed} पूर्ण
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-2">6D. Operator Remark Wise Report</h3>
            <p className="text-xs text-slate-500 mt-1">
              ऑपरेटर रिमार्क श्रेणियों (ANNEXURE, Birth Certificate, e-Gazette आदि) के अनुसार रिपोर्ट।
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-indigo-100 space-y-2">
            <div className="flex items-center space-x-2">
              <button
                onClick={handlePreviewOperatorRemarkExcel}
                disabled={operatorRemarkReportData.length === 0}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                onClick={handlePreviewOperatorRemarkPDF}
                disabled={operatorRemarkReportData.length === 0}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold py-1.5 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer shadow-2xs transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
            <button
              onClick={() => setSelectedReportView('operator_remark')}
              className="w-full bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-300 text-[11px] font-semibold py-1 px-2 rounded flex items-center justify-center space-x-1 cursor-pointer transition-colors"
            >
              <Eye className="w-3 h-3 text-indigo-700" />
              <span>लाइव टेबल देखें</span>
            </button>
          </div>
        </div>
        </>
        )}

        {/* Card 7: Detailed Student Survey Master Report */}
        <div className="col-span-1 sm:col-span-2 lg:col-span-3 xl:col-span-4 bg-linear-to-r from-blue-900 to-slate-900 text-white border border-blue-950 rounded-lg p-4 sm:p-5 shadow-sm flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold text-blue-200 bg-blue-800/80 px-2 py-0.5 rounded uppercase">
              Complete Dataset Export
            </span>
            <h3 className="text-sm sm:text-base font-bold text-white mt-2">7. Detailed Student Survey Report (Master)</h3>
            <p className="text-xs text-slate-300 mt-1 max-w-4xl">
              Full student records export matching the 19 original Excel columns + all survey answers, action items, remarks, surveyor names, and dates.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-blue-800/60 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              onClick={handlePreviewDetailedExcel}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-2.5 sm:py-2 px-4 rounded-md shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Full Excel (.xlsx)</span>
            </button>
            <button
              onClick={handlePreviewDetailedPDF}
              className="bg-blue-700 hover:bg-blue-600 text-white text-xs font-bold py-2.5 sm:py-2 px-4 rounded-md shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Export PDF Snapshot</span>
            </button>
          </div>
        </div>

      </div>

      {/* Live Data Preview Section */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
          <div className="flex items-center space-x-2">
            <BarChart2 className="w-4 h-4 text-blue-700" />
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Report Data Tables Preview
            </h3>
          </div>

          <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg text-xs">
            {!isBlockLocked && (
              <button
                onClick={() => setSelectedReportView('block')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  selectedReportView === 'block' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Block Summary
              </button>
            )}
            <button
              onClick={() => setSelectedReportView('school')}
              className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                selectedReportView === 'school' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isSchoolUser ? 'School Summary' : isClusterUser ? 'Cluster Schools' : 'Top Schools'}
            </button>
            <button
              onClick={() => setSelectedReportView('reason')}
              className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                selectedReportView === 'reason' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reason Breakdown
            </button>
            {!isBlockLocked && (
              <button
                onClick={() => setSelectedReportView('block_reason')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer flex items-center space-x-1 ${
                  selectedReportView === 'block_reason' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TableProperties className="w-3.5 h-3.5" />
                <span>Block × Reason</span>
              </button>
            )}
            {isAdmin && (
              <>
                <button
                  onClick={() => setSelectedReportView('operator')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer flex items-center space-x-1 ${
                    selectedReportView === 'operator' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Operator Wise</span>
                </button>
                <button
                  onClick={() => setSelectedReportView('operator_remark')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer flex items-center space-x-1 ${
                    selectedReportView === 'operator_remark' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Operator Remark Wise</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* View 1: Block Table */}
        {selectedReportView === 'block' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-2.5 px-3">Block (ब्लॉक)</th>
                  <th className="py-2.5 px-3 text-right">Total Students</th>
                  <th className="py-2.5 px-3 text-right">Survey Completed</th>
                  <th className="py-2.5 px-3 text-right">Survey Pending</th>
                  <th className="py-2.5 px-3 text-right">Follow-up Req.</th>
                  <th className="py-2.5 px-3 text-right">Resolved</th>
                  <th className="py-2.5 px-3 text-right">Completion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {blockReportData.map((b) => (
                  <tr key={b.block} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{b.block}</td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-700">{b.total.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">{b.completed.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3 text-right font-medium text-amber-700">{b.pending.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{b.followUp}</td>
                    <td className="py-2.5 px-3 text-right text-blue-700">{b.resolved}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{b.completionRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* View 2: School Table */}
        {selectedReportView === 'school' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-2.5 px-3">School Name</th>
                  <th className="py-2.5 px-3 font-mono">UDISE Code</th>
                  <th className="py-2.5 px-3">Block</th>
                  <th className="py-2.5 px-3 text-right">Total Students</th>
                  <th className="py-2.5 px-3 text-right">Completed</th>
                  <th className="py-2.5 px-3 text-right">Pending</th>
                  <th className="py-2.5 px-3 text-right">Completion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schoolReportData.slice(0, 15).map((s) => {
                  const rate = s.total > 0 ? ((s.completed + s.resolved) / s.total * 100).toFixed(1) : '0';
                  return (
                    <tr key={`${s.udise}_${s.schoolName}`} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900 max-w-[250px] truncate" title={s.schoolName}>
                        {s.schoolName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{s.udise}</td>
                      <td className="py-2.5 px-3 text-slate-700">{s.block}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-900">{s.total}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">{s.completed}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-amber-700">{s.pending}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">{rate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-right text-[11px] text-slate-400 mt-2">Showing top 15 schools of {schoolReportData.length} total schools.</p>
          </div>
        )}

        {/* View 3: Reason Table */}
        {selectedReportView === 'reason' && (
          <div>
            {reasonReportData.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No survey reason data recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {/* Header Action Bar */}
                <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="text-xs text-amber-950 flex items-center space-x-2">
                    <span className="font-bold bg-amber-200/70 text-amber-900 px-2 py-0.5 rounded text-[10px] uppercase">
                      कारण-वार विस्तृत रिपोर्ट
                    </span>
                    <span className="hidden sm:inline text-slate-600">
                      प्रत्येक कारण के छात्र विवरण देखने या Excel / PDF डाउनलोड करने हेतु पंक्ति में दिए गए विकल्पों का उपयोग करें।
                    </span>
                  </div>

                  <button
                    onClick={handleExportAllReasonsMultiSheet}
                    className="inline-flex items-center justify-center space-x-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-md shadow-2xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>सभी कारणों का मल्टी-शीट Excel डाउनलोड करें</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[750px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                        <th className="py-2.5 px-3">Pending Reason (कारण)</th>
                        <th className="py-2.5 px-3 text-right">Student Count</th>
                        <th className="py-2.5 px-3 text-right">Percentage %</th>
                        <th className="py-2.5 px-3 text-right">Completed</th>
                        <th className="py-2.5 px-3 text-right">Follow-up</th>
                        <th className="py-2.5 px-3 text-right">Resolved</th>
                        <th className="py-2.5 px-3 text-right min-w-[230px]">Student Details & Reports (विस्तृत छात्र रिपोर्ट)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reasonReportData.map((r) => (
                        <tr key={r.reason} className="hover:bg-slate-50/80 transition-colors">
                          <td
                            className="py-2.5 px-3 font-semibold text-slate-900 hover:text-blue-700 cursor-pointer"
                            onClick={() => handlePreviewReasonDetailsExcel(r.reason)}
                            title={`क्लिक करके "${r.reason}" के सभी ${r.count} छात्रों का विवरण देखें`}
                          >
                            <span>{r.reason}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-amber-700 tabular-nums">{r.count}</td>
                          <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">{r.percentage}%</td>
                          <td className="py-2.5 px-3 text-right text-emerald-700 tabular-nums">{r.completed}</td>
                          <td className="py-2.5 px-3 text-right text-amber-700 tabular-nums">{r.followUp}</td>
                          <td className="py-2.5 px-3 text-right text-blue-700 tabular-nums">{r.resolved}</td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end space-x-1.5">
                              {/* 1. Preview Student Details */}
                              <button
                                onClick={() => handlePreviewReasonDetailsExcel(r.reason)}
                                className="inline-flex items-center space-x-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer"
                                title={`इस कारण के ${r.count} छात्रों का विवरण प्रिव्यू करें`}
                              >
                                <Eye className="w-3 h-3 text-slate-500" />
                                <span>विवरण</span>
                              </button>

                              {/* 2. Download Excel */}
                              <button
                                onClick={() => {
                                  const reasonStudents = getReasonStudents(r.reason);
                                  exportStudentDetailedReport(
                                    reasonStudents,
                                    `APAAR_${r.reason.replace(/[:\\/?*\[\]\s]/g, '_').slice(0, 25)}_Students`
                                  );
                                }}
                                className="inline-flex items-center space-x-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                                title={`इस कारण के ${r.count} छात्रों की एक्सेल फाइल डाउनलोड करें`}
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                <span>Excel</span>
                              </button>

                              {/* 3. Download PDF */}
                              <button
                                onClick={() => handlePreviewReasonDetailsPDF(r.reason)}
                                className="inline-flex items-center space-x-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                                title={`इस कारण के ${r.count} छात्रों की पीडीएफ फाइल डाउनलोड करें`}
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>PDF</span>
                              </button>

                              {/* 4. Navigate to Students list */}
                              <button
                                onClick={() => handleNavigateToReasonStudents(r.reason)}
                                className="inline-flex items-center space-x-0.5 text-blue-700 hover:text-blue-900 font-semibold px-1.5 py-1 text-[11px] cursor-pointer hover:bg-blue-50 rounded"
                                title={`छात्र सूची में देखें और संपादन करें`}
                              >
                                <span>छात्र</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* View 4: Block × Reason Matrix Table */}
        {selectedReportView === 'block_reason' && !isBlockLocked && (
          <div className="space-y-3">
            {/* Header Action Bar */}
            <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-lg p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-indigo-950 flex items-center space-x-2">
                <span className="font-bold bg-indigo-200/70 text-indigo-900 px-2 py-0.5 rounded text-[10px] uppercase">
                  ब्लॉक × कारण मैट्रिक्स (Cross-Tab)
                </span>
                <span className="hidden sm:inline text-slate-600">
                  चारों ब्लॉकों में लंबित कारणों का तुलनात्मक वितरण एवं छात्र संख्या।
                </span>
              </div>

              <div className="flex items-center space-x-2 self-start sm:self-auto shrink-0 flex-wrap gap-y-1">
                <button
                  onClick={handlePreviewBlockReasonMatrixExcel}
                  className="inline-flex items-center space-x-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-md shadow-2xs transition-colors cursor-pointer"
                  title="ब्लॉक-वार कारण मैट्रिक्स एक्सेल डाउनलोड करें"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel मैट्रिक्स</span>
                </button>
                <button
                  onClick={handlePreviewBlockReasonMatrixPDF}
                  className="inline-flex items-center space-x-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-md shadow-2xs transition-colors cursor-pointer"
                  title="ब्लॉक-वार कारण सारांश पीडीएफ डाउनलोड करें"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF सारांश</span>
                </button>
                <button
                  onClick={handleExportBlockWiseMultiSheet}
                  className="inline-flex items-center space-x-1.5 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-md shadow-2xs transition-colors cursor-pointer"
                  title="प्रत्येक ब्लॉक की अलग शीट वाला एक्सेल"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>ब्लॉक मल्टी-शीट</span>
                </button>
              </div>
            </div>

            {blockReasonMatrix.rows.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No survey reason data recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-2.5 px-3 w-10 text-center">क्र.</th>
                      <th className="py-2.5 px-3">Pending Reason (कारण)</th>
                      {blockReasonMatrix.distinctBlocks.map((b) => (
                        <th key={b} className="py-2.5 px-3 text-right">
                          {b}
                        </th>
                      ))}
                      <th className="py-2.5 px-3 text-right font-bold text-slate-900 bg-slate-100/60">
                        Total (कुल)
                      </th>
                      <th className="py-2.5 px-3 text-right">प्रतिशत %</th>
                      <th className="py-2.5 px-3 text-right min-w-[150px]">Reports (डाउनलोड)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {blockReasonMatrix.rows.map((r, idx) => (
                      <tr key={r.reason} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                          {idx + 1}
                        </td>
                        <td
                          className="py-2.5 px-3 font-semibold text-slate-900 hover:text-indigo-700 cursor-pointer"
                          onClick={() => handlePreviewReasonDetailsExcel(r.reason)}
                          title={`क्लिक करके "${r.reason}" का विस्तृत विवरण देखें`}
                        >
                          {r.reason}
                        </td>
                        {blockReasonMatrix.distinctBlocks.map((b) => {
                          const cnt = r.counts[b] || 0;
                          return (
                            <td
                              key={b}
                              className={`py-2.5 px-3 text-right tabular-nums font-medium ${
                                cnt > 0
                                  ? 'text-slate-800 hover:text-indigo-600 hover:underline cursor-pointer'
                                  : 'text-slate-300'
                              }`}
                              onClick={() => {
                                if (cnt > 0) {
                                  handlePreviewReasonDetailsExcel(r.reason, b);
                                }
                              }}
                              title={cnt > 0 ? `${b} में "${r.reason}" के ${cnt} छात्र (क्लिक करके विवरण देखें)` : 'शून्य छात्र'}
                            >
                              {cnt > 0 ? cnt.toLocaleString('en-IN') : '-'}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 text-right font-bold text-indigo-900 tabular-nums bg-indigo-50/30">
                          {r.total.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                          {r.percentage}%
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end space-x-1">
                            <button
                              onClick={() => handlePreviewReasonDetailsExcel(r.reason)}
                              className="inline-flex items-center space-x-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                              title={`इस कारण के सभी ${r.total} छात्रों की एक्सेल फाइल`}
                            >
                              <FileSpreadsheet className="w-3 h-3" />
                              <span>Excel</span>
                            </button>
                            <button
                              onClick={() => handlePreviewReasonDetailsPDF(r.reason)}
                              className="inline-flex items-center space-x-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                              title={`इस कारण के सभी ${r.total} छात्रों की पीडीएफ फाइल`}
                            >
                              <FileText className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100/90 border-t-2 border-slate-300 font-bold text-slate-900 text-xs">
                      <td colSpan={2} className="py-2.5 px-3 text-left">
                        कुल योग (Grand Total)
                      </td>
                      {blockReasonMatrix.distinctBlocks.map((b) => (
                        <td key={b} className="py-2.5 px-3 text-right tabular-nums text-slate-900">
                          {(blockReasonMatrix.blockTotals[b] || 0).toLocaleString('en-IN')}
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-right tabular-nums text-indigo-950 font-extrabold bg-indigo-100/60">
                        {blockReasonMatrix.totalCount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        100%
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={handlePreviewBlockReasonMatrixExcel}
                          className="text-[11px] text-indigo-700 hover:text-indigo-900 underline font-semibold cursor-pointer"
                        >
                          मैट्रिक्स डाउनलोड
                        </button>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {/* View 5: Operator-wise Summary Table (Admin Only) */}
        {isAdmin && selectedReportView === 'operator' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-teal-50/70 border border-teal-200 rounded-lg px-3 py-2 text-xs">
              <div className="flex items-center space-x-2 text-teal-900 font-semibold">
                <UserCheck className="w-4 h-4 text-teal-700" />
                <span>ऑपरेटर-वार प्रगति तालिका ({operatorReportData.length} ऑपरेटर)</span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handlePreviewOperatorExcel}
                  disabled={operatorReportData.length === 0}
                  className="inline-flex items-center space-x-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={handlePreviewOperatorPDF}
                  disabled={operatorReportData.length === 0}
                  className="inline-flex items-center space-x-1 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {operatorReportData.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                कोई ऑपरेटर रिकॉर्ड उपलब्ध नहीं है।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[750px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-2.5 px-3">क्र.</th>
                      <th className="py-2.5 px-3">Operator Name</th>
                      <th className="py-2.5 px-3">ID</th>
                      <th className="py-2.5 px-3">Block</th>
                      <th className="py-2.5 px-3">Clusters</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3 text-right">रिमार्क पूर्ण</th>
                      <th className="py-2.5 px-3 text-right">रिमार्क लंबित</th>
                      <th className="py-2.5 px-3 text-right">Completion %</th>
                      <th className="py-2.5 px-3 text-right">विवरण</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {operatorReportData.map((op, idx) => (
                      <tr key={op.operatorId} className="hover:bg-teal-50/40 transition-colors">
                        <td className="py-2.5 px-3 text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{op.operatorName}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{op.operatorId}</td>
                        <td className="py-2.5 px-3 text-slate-600">{op.block}</td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-[180px] truncate" title={op.clusters}>
                          {op.clusters}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-800 tabular-nums">
                          {op.totalStudents.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-teal-700 tabular-nums">
                          {op.remarkCompleted.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-rose-700 tabular-nums">
                          {op.remarkPending.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-800 tabular-nums">
                          {op.completionRate}%
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => handlePreviewOperatorStudentsExcel(op)}
                            className="inline-flex items-center space-x-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3 h-3" />
                            <span>Excel</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* View 6: Operator Remark-wise Summary Table (Admin Only) */}
        {isAdmin && selectedReportView === 'operator_remark' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/70 border border-indigo-200 rounded-lg px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-indigo-900 font-semibold">
                <MessageSquare className="w-4 h-4 text-indigo-700" />
                <span>ऑपरेटर रिमार्क-वार रिपोर्ट</span>
                <span className="bg-teal-100 text-teal-900 px-2 py-0.5 rounded text-[11px]">
                  पूर्ण: {operatorRemarkStats.completed.toLocaleString('en-IN')}
                </span>
                <span className="bg-rose-100 text-rose-900 px-2 py-0.5 rounded text-[11px]">
                  लंबित: {operatorRemarkStats.pending.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handlePreviewOperatorRemarkExcel}
                  disabled={operatorRemarkReportData.length === 0}
                  className="inline-flex items-center space-x-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={handlePreviewOperatorRemarkPDF}
                  disabled={operatorRemarkReportData.length === 0}
                  className="inline-flex items-center space-x-1 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {operatorRemarkReportData.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                अभी तक कोई ऑपरेटर रिमार्क दर्ज नहीं किया गया है।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-2.5 px-3">क्र.</th>
                      <th className="py-2.5 px-3">Operator Remark (ऑपरेटर रिमार्क)</th>
                      <th className="py-2.5 px-3 text-right">Student Count</th>
                      <th className="py-2.5 px-3 text-right">Share %</th>
                      <th className="py-2.5 px-3 text-right">APAAR बन गई</th>
                      <th className="py-2.5 px-3 text-right">सर्वे पूर्ण</th>
                      <th className="py-2.5 px-3 text-right">Reports (डाउनलोड)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {operatorRemarkReportData.map((r, idx) => (
                      <tr key={r.remark} className="hover:bg-indigo-50/40 transition-colors">
                        <td className="py-2.5 px-3 text-slate-400 tabular-nums">{idx + 1}</td>
                        <td
                          onClick={() => handlePreviewOperatorRemarkStudentsExcel(r.remark, r.students)}
                          className="py-2.5 px-3 font-semibold text-slate-900 hover:text-indigo-700 cursor-pointer"
                        >
                          {r.remark}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-indigo-800 tabular-nums">
                          {r.count.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">{r.percentage}%</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                          {r.apaarGenerated.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-blue-700 tabular-nums">
                          {r.surveyCompleted.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end space-x-1.5">
                            <button
                              onClick={() => handlePreviewOperatorRemarkStudentsExcel(r.remark, r.students)}
                              className="inline-flex items-center space-x-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3 h-3" />
                              <span>Excel</span>
                            </button>
                            <button
                              onClick={() => handlePreviewOperatorRemarkStudentsPDF(r.remark, r.students)}
                              className="inline-flex items-center space-x-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </div>

      {/* Report Preview Modal */}
      <ReportPreviewModal
        data={previewData}
        onClose={() => setPreviewData(null)}
      />

    </div>
  );
};
