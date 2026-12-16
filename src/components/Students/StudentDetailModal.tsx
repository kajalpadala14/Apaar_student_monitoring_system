import React, { useState, useEffect } from 'react';
import { Student, SurveyStatus, SURVEY_REASONS, OPERATOR_REMARK_OPTIONS } from '../../types/student';
import { formatDobToDDMMYYYY } from '../../lib/dateFormat';
import { useStudents } from '../../context/StudentContext';
import {
  X,
  Save,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ArrowRight,
  ShieldCheck,
  Check,
  Ban,
  User,
  Calendar,
  MapPin,
  Files,
  AlertCircle,
  MessageSquarePlus,
  UserCheck
} from 'lucide-react';

function parseExistingOperatorRemark(rawRemark?: string): {
  selected: string[];
  note: string;
} {
  if (!rawRemark || !rawRemark.trim()) {
    return { selected: [], note: '' };
  }

  const parts = rawRemark
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);

  const selected: string[] = [];
  const remainingParts: string[] = [];

  for (const part of parts) {
    if ((OPERATOR_REMARK_OPTIONS as readonly string[]).includes(part)) {
      selected.push(part);
    } else {
      remainingParts.push(part);
    }
  }

  return {
    selected,
    note: remainingParts.join(' | '),
  };
}

interface StudentDetailModalProps {
  student: Student;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  hasNext?: boolean;
  hasPrev?: boolean;
}

export const StudentDetailModal: React.FC<StudentDetailModalProps> = ({
  student,
  onClose,
  onNext,
  onPrev,
  hasNext = false,
  hasPrev = false,
}) => {
  const { updateStudentSurvey, updateOperatorRemark, currentUser } = useStudents();
  const isOperatorMode = currentUser?.role === 'OPERATOR_USER';

  // 0. क्या विद्यार्थी की APAAR ID बन गई है? (Gatekeeper Question: 'YES' | 'NO' | null)
  const [isApaarGenerated, setIsApaarGenerated] = useState<'YES' | 'NO' | null>(null);

  // 1. Name Section
  const [studentNameMarksheet, setStudentNameMarksheet] = useState<string>('');
  const [studentNameAadhaar, setStudentNameAadhaar] = useState<string>('');
  const [nameMatchStatus, setNameMatchStatus] = useState<string>('');

  // 2. Date of Birth Section
  const [dobMarksheet, setDobMarksheet] = useState<string>('');
  const [dobAadhaar, setDobAadhaar] = useState<string>('');
  const [dobMatchStatus, setDobMatchStatus] = useState<string>('');

  // 3. Father's Name & District
  const [fatherName, setFatherName] = useState<string>('');
  const [districtName, setDistrictName] = useState<string>('');

  // 4. Documents Availability
  const [documentsAvailable, setDocumentsAvailable] = useState<string>('');
  const [documentType, setDocumentType] = useState<string>('');

  // 5. Aadhaar & APAAR Reason
  const [isAadhaarProvided, setIsAadhaarProvided] = useState<string>('');
  const [isAadhaarVerified, setIsAadhaarVerified] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [otherReason, setOtherReason] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [surveyStatus, setSurveyStatus] = useState<SurveyStatus>('SURVEY COMPLETED');
  
  const [isSaving, setIsSaving] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Operator Remark states (used only when isOperatorMode is true)
  const [selectedOperatorOptions, setSelectedOperatorOptions] = useState<string[]>(() =>
    parseExistingOperatorRemark(student.operator_remark).selected
  );
  const [operatorAdditionalNote, setOperatorAdditionalNote] = useState<string>(() =>
    parseExistingOperatorRemark(student.operator_remark).note
  );

  // Sync state whenever student prop changes
  useEffect(() => {
    // 0. APAAR Generated status gatekeeper
    if (student.is_apaar_generated === 'YES') {
      setIsApaarGenerated('YES');
    } else if (student.is_apaar_generated === 'NO') {
      setIsApaarGenerated('NO');
    } else if (student.apaar_pending_reason && student.apaar_pending_reason.trim() !== '') {
      setIsApaarGenerated('NO');
    } else if (student.survey_status === 'SURVEY COMPLETED' && !student.apaar_pending_reason) {
      setIsApaarGenerated('YES');
    } else {
      setIsApaarGenerated(null);
    }
    // Name
    const initialMarksheetName = student.student_name_marksheet || '';
    const initialAadhaarName = student.student_name_aadhaar || '';
    setStudentNameMarksheet(initialMarksheetName);
    setStudentNameAadhaar(initialAadhaarName);
    if (student.name_match_status) {
      setNameMatchStatus(student.name_match_status);
    } else if (initialMarksheetName && initialAadhaarName) {
      setNameMatchStatus(
        initialMarksheetName.trim().toLowerCase() === initialAadhaarName.trim().toLowerCase() ? 'Match' : 'Mismatch'
      );
    } else {
      setNameMatchStatus('');
    }

    // DOB
    const initialDobMarksheet = formatDobToDDMMYYYY(student.dob_marksheet || '');
    const initialDobAadhaar = formatDobToDDMMYYYY(student.dob_aadhaar || '');
    setDobMarksheet(initialDobMarksheet);
    setDobAadhaar(initialDobAadhaar);
    if (student.dob_match_status) {
      setDobMatchStatus(student.dob_match_status);
    } else if (initialDobMarksheet && initialDobAadhaar) {
      setDobMatchStatus(initialDobMarksheet.trim() === initialDobAadhaar.trim() ? 'Match' : 'Mismatch');
    } else {
      setDobMatchStatus('');
    }

    // Father & District
    setFatherName(student.father_name || '');
    setDistrictName(student.district_name || student.student_district || 'Dantewada');

    // Documents Availability & Type
    const initialDocAvail = student.documents_available || '';
    if (initialDocAvail.startsWith('YES')) {
      setDocumentsAvailable('YES');
      if (initialDocAvail.includes('मार्कशीट') && initialDocAvail.includes('जन्म प्रमाण पत्र')) {
        setDocumentType('दोनों उपलब्ध हैं (Both - Marksheet & Birth Certificate)');
      } else if (initialDocAvail.includes('मार्कशीट') || initialDocAvail.toLowerCase().includes('marksheet')) {
        setDocumentType('मार्कशीट (Marksheet)');
      } else if (initialDocAvail.includes('जन्म प्रमाण पत्र') || initialDocAvail.toLowerCase().includes('birth')) {
        setDocumentType('जन्म प्रमाण पत्र (Birth Certificate)');
      } else {
        setDocumentType('');
      }
    } else if (initialDocAvail === 'NO') {
      setDocumentsAvailable('NO');
      setDocumentType('');
    } else if (initialDocAvail.includes('मार्कशीट') || initialDocAvail.includes('जन्म प्रमाण पत्र')) {
      setDocumentsAvailable('YES');
      if (initialDocAvail.includes('मार्कशीट') && initialDocAvail.includes('जन्म प्रमाण पत्र')) {
        setDocumentType('दोनों उपलब्ध हैं (Both - Marksheet & Birth Certificate)');
      } else if (initialDocAvail.includes('मार्कशीट')) {
        setDocumentType('मार्कशीट (Marksheet)');
      } else {
        setDocumentType('जन्म प्रमाण पत्र (Birth Certificate)');
      }
    } else {
      setDocumentsAvailable(initialDocAvail);
      setDocumentType('');
    }

    // Aadhaar & Reason
    setIsAadhaarProvided(student.is_aadhaar_provided || '');
    setIsAadhaarVerified(student.is_aadhaar_verified || '');
    setReason(student.apaar_pending_reason || '');
    setOtherReason(student.other_reason || '');
    setRemarks(student.remarks || '');
    setSurveyStatus(
      student.survey_status === 'PENDING' ? 'SURVEY COMPLETED' : student.survey_status
    );
    setSuccessNotice(null);
    setValidationErrors([]);

    const parsedOp = parseExistingOperatorRemark(student.operator_remark);
    setSelectedOperatorOptions(parsedOp.selected);
    setOperatorAdditionalNote(parsedOp.note);
  }, [student.id, student.operator_remark]);

  // Auto update Name match status when typing if both are present
  const handleAadhaarNameChange = (val: string) => {
    setStudentNameAadhaar(val);
    if (studentNameMarksheet.trim() && val.trim()) {
      setNameMatchStatus(
        studentNameMarksheet.trim().toLowerCase() === val.trim().toLowerCase() ? 'Match' : 'Mismatch'
      );
    }
  };

  const handleMarksheetNameChange = (val: string) => {
    setStudentNameMarksheet(val);
    if (val.trim() && studentNameAadhaar.trim()) {
      setNameMatchStatus(
        val.trim().toLowerCase() === studentNameAadhaar.trim().toLowerCase() ? 'Match' : 'Mismatch'
      );
    }
  };

  // Auto update DOB match status when typing if both are present
  const handleAadhaarDobChange = (val: string) => {
    setDobAadhaar(val);
    if (dobMarksheet.trim() && val.trim()) {
      setDobMatchStatus(dobMarksheet.trim() === val.trim() ? 'Match' : 'Mismatch');
    }
  };

  const handleMarksheetDobChange = (val: string) => {
    setDobMarksheet(val);
    if (val.trim() && dobAadhaar.trim()) {
      setDobMatchStatus(val.trim() === dobAadhaar.trim() ? 'Match' : 'Mismatch');
    }
  };

  // Compute Name and DOB Match Status automatically
  const resolvedNameMatchStatus = (studentNameMarksheet.trim() && studentNameAadhaar.trim())
    ? (studentNameMarksheet.trim().toLowerCase() === studentNameAadhaar.trim().toLowerCase() ? 'Match' : 'Mismatch')
    : (nameMatchStatus || (isAadhaarProvided === 'NO' ? 'Mismatch' : ''));

  const resolvedDobMatchStatus = (dobMarksheet.trim() && dobAadhaar.trim())
    ? (dobMarksheet.trim() === dobAadhaar.trim() ? 'Match' : 'Mismatch')
    : (dobMatchStatus || (isAadhaarProvided === 'NO' ? 'Mismatch' : ''));

  // Check if all verification checks are matched and YES
  const isNameMatched = resolvedNameMatchStatus?.trim().toLowerCase() === 'match';
  const isDobMatched = resolvedDobMatchStatus?.trim().toLowerCase() === 'match';
  const isAadhaarYes = isAadhaarProvided?.trim().toUpperCase() === 'YES';
  const isVerifiedYes = isAadhaarVerified?.trim().toUpperCase() === 'YES';
  const isDocsNotNo = !documentsAvailable || documentsAvailable?.trim().toUpperCase() !== 'NO';

  // When both Name & DOB match, and Aadhaar provided/verified are YES (and documents not NO), no pending reason is needed
  const isAllMatchedAndYes = isNameMatched && isDobMatched && isAadhaarYes && isVerifiedYes && isDocsNotNo;

  // Remarks are only shown and saved when one of the two UDISE portal entry reasons is selected
  const shouldShowRemarks =
    !isAllMatchedAndYes &&
    (reason === 'आधार कार्ड उपलब्ध हैं एवं UDISE पोर्टल में एंट्री पूर्ण कर लिया गया हैं ।।' ||
     reason === 'आधार कार्ड उपलब्ध हैं परन्तु UDISE पोर्टल में एंट्री नहीं हुआ हैं' ||
     (reason.includes('आधार कार्ड उपलब्ध हैं') && reason.includes('UDISE पोर्टल')));

  // Direct Submit when user answers 'हाँ' (YES) to "क्या विद्यार्थी की APAAR ID बन गई है?"
  const handleDirectSubmitApaarYes = async () => {
    setIsSaving(true);
    setIsApaarGenerated('YES');
    setValidationErrors([]);

    const payload: Partial<Student> = {
      is_apaar_generated: 'YES',
      is_aadhaar_provided: isAadhaarProvided || student.is_aadhaar_provided || 'YES',
      is_aadhaar_verified: isAadhaarVerified || student.is_aadhaar_verified || 'YES',
      apaar_pending_reason: '', // APAAR ID बन गई है, इसलिए लंबित कारण खाली
      survey_status: 'SURVEY COMPLETED',
      surveyor_name: currentUser?.name || 'Surveyor',
      survey_date: new Date().toISOString(),
    };

    const success = await updateStudentSurvey(student.id, payload);
    setIsSaving(false);

    if (success) {
      setSuccessNotice('विद्यार्थी की APAAR ID बन गई है - सर्वेक्षण सफलतापूर्वक सहेजा गया! (APAAR ID Generated)');
      setTimeout(() => {
        setSuccessNotice(null);
        onClose();
      }, 700);
    }
  };

  // Open Full Form when user answers 'नहीं' (NO)
  const handleSelectApaarNo = () => {
    setIsApaarGenerated('NO');
    setValidationErrors([]);
  };

  const getPayload = (): Partial<Student> => ({
    is_apaar_generated: isApaarGenerated || 'NO',
    student_name_marksheet: studentNameMarksheet,
    student_name_aadhaar: isAadhaarProvided === 'NO' ? '' : studentNameAadhaar,
    name_match_status: resolvedNameMatchStatus,
    dob_marksheet: formatDobToDDMMYYYY(dobMarksheet),
    dob_aadhaar: isAadhaarProvided === 'NO' ? '' : formatDobToDDMMYYYY(dobAadhaar),
    dob_match_status: resolvedDobMatchStatus,
    father_name: fatherName,
    district_name: districtName,
    student_district: districtName,
    documents_available: documentsAvailable === 'YES'
      ? (documentType ? `YES - ${documentType}` : 'YES')
      : (documentsAvailable || ''),
    is_aadhaar_provided: isAadhaarProvided,
    is_aadhaar_verified: isAadhaarVerified,
    apaar_pending_reason: isAllMatchedAndYes ? '' : reason,
    other_reason: isAllMatchedAndYes ? '' : (reason === 'Other' || reason === 'अन्य (Other)' ? otherReason : ''),
    remarks: shouldShowRemarks ? remarks : '',
    survey_status: (isAllMatchedAndYes || reason || isAadhaarProvided || documentsAvailable || nameMatchStatus || dobMatchStatus) ? 'SURVEY COMPLETED' : surveyStatus,
    surveyor_name: currentUser?.name || 'Surveyor',
    survey_date: new Date().toISOString(),
  });

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSave = async (autoAdvance: boolean = false) => {
    // If APAAR ID is YES, direct submit
    if (isApaarGenerated === 'YES') {
      await handleDirectSubmitApaarYes();
      return;
    }

    if (!isApaarGenerated) {
      setValidationErrors(['कृपया पहले चुनें: क्या विद्यार्थी की APAAR ID बन गई है? (हाँ या नहीं चुनें)']);
      const scrollContainer = document.getElementById('survey-modal-scroll');
      if (scrollContainer) {
        scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    const errors: string[] = [];

    // 1. Aadhaar Provided & Verified (सबसे पहले)
    if (!isAadhaarProvided) {
      errors.push('1. Is AADHAAR Provided ? (आधार उपलब्ध कराया गया है? - YES या NO चुनें)');
    }
    if (!isAadhaarVerified) {
      errors.push('2. Is AADHAAR Verified ? (आधार सत्यापित है? - YES या NO चुनें)');
    }

    // 2. Name Section
    if (!studentNameMarksheet.trim()) {
      errors.push('विद्यार्थी का नाम (मार्कशीट अनुसार)');
    }
    if (isAadhaarProvided !== 'NO' && !studentNameAadhaar.trim()) {
      errors.push('विद्यार्थी का नाम (आधार अनुसार)');
    }

    // 3. DOB Section
    if (!dobMarksheet.trim()) {
      errors.push('जन्मतिथि (मार्कशीट अनुसार)');
    }
    if (isAadhaarProvided !== 'NO' && !dobAadhaar.trim()) {
      errors.push('जन्मतिथि (आधार अनुसार)');
    }

    // 4. Father & District
    if (!fatherName.trim()) {
      errors.push('पिता का नाम (Father\'s Name)');
    }
    if (!districtName.trim()) {
      errors.push('जिला (District Name)');
    }

    // 5. Documents Availability
    if (!documentsAvailable) {
      errors.push('दस्तावेज़ उपलब्धता (YES या NO चुनें)');
    } else if (documentsAvailable === 'YES' && !documentType) {
      errors.push('उपलब्ध दस्तावेज़ का प्रकार (मार्कशीट / जन्म प्रमाण पत्र चुनें)');
    }

    // 6. Reason if not fully matched & verified
    if (!isAllMatchedAndYes) {
      if (!reason) {
        errors.push('अपार आईडी नहीं बनने का कारण (Select Reason)');
      }
    }

    // 7. Remarks if mandatory (when shown)
    if (shouldShowRemarks && !remarks.trim()) {
      errors.push('रिमार्क्स / टिप्पणी (Remarks)');
    }

    if (errors.length > 0) {
      setValidationErrors(errors);
      const scrollContainer = document.getElementById('survey-modal-scroll');
      if (scrollContainer) {
        scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    setValidationErrors([]);
    setIsSaving(true);
    const payload = getPayload();
    const success = await updateStudentSurvey(student.id, payload);
    setIsSaving(false);

    if (success) {
      setSuccessNotice('सर्वेक्षण सफलतापूर्वक सहेजा गया! (Survey Saved)');
      setTimeout(() => {
        setSuccessNotice(null);
        if (autoAdvance) {
          if (onNext) {
            onNext();
          } else {
            onClose(); // Automatically close if no next student
          }
        } else {
          onClose(); // Automatically close modal after saving
        }
      }, 450);
    }
  };

  const toggleOperatorOption = (option: string) => {
    setSelectedOperatorOptions((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const handleSaveOperatorRemark = async (autoAdvance = false) => {
    if (!isOperatorMode) return;
    const combinedParts = [...selectedOperatorOptions];
    if (operatorAdditionalNote.trim()) {
      combinedParts.push(operatorAdditionalNote.trim());
    }

    if (combinedParts.length === 0) {
      setValidationErrors(['कृपया कम से कम एक Operator Remark विकल्प चुनें या टिप्पणी दर्ज करें।']);
      const scrollContainer = document.getElementById('survey-modal-scroll');
      if (scrollContainer) {
        scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    setValidationErrors([]);
    setIsSaving(true);
    const success = await updateOperatorRemark(student.id, combinedParts.join(' | '));
    setIsSaving(false);

    if (success) {
      setSuccessNotice('ऑपरेटर रिमार्क सफलतापूर्वक सहेजा गया! (Operator Remark Saved)');
      setTimeout(() => {
        setSuccessNotice(null);
        if (autoAdvance) {
          if (onNext) {
            onNext();
          } else {
            onClose();
          }
        } else {
          onClose();
        }
      }, 450);
    } else {
      setValidationErrors(['ऑपरेटर रिमार्क सहेजने में त्रुटि हुई। कृपया पुनः प्रयास करें।']);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-none sm:rounded-xl shadow-2xl border-0 sm:border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col h-full sm:h-auto sm:max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="bg-blue-900 text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-blue-800 flex items-center justify-center text-blue-200">
              <ClipboardCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">APAAR Pending Survey Form</h3>
              <p className="text-xs text-blue-200 font-mono">
                PEN: {student.student_pen_number || 'N/A'} &bull; {student.student_name_marksheet}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-blue-300 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
            title="बंद करें (Close)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div id="survey-modal-scroll" className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs flex-1">
          
          {/* Validation Error Alert Banner */}
          {validationErrors.length > 0 && (
            <div className="bg-rose-50 border border-rose-300 text-rose-800 p-3 rounded-lg flex items-start space-x-2.5 animate-in fade-in duration-150">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <span className="font-bold block mb-1">कृपया निम्नलिखित अनिवार्य फ़ील्ड भरें (All Fields Are Mandatory):</span>
                <ul className="list-disc list-inside space-y-0.5 text-rose-700">
                  {validationErrors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Save Success Alert Banner */}
          {successNotice && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-2.5 rounded-lg flex items-center space-x-2 animate-in fade-in duration-150">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-bold">{successNotice}</span>
            </div>
          )}

          {/* SECTION 1: STUDENT SUMMARY CARD */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 mb-2.5">
              <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                <span>Student Summary (विद्यार्थी विवरण)</span>
              </span>
              <span className="text-[10px] font-semibold text-slate-500">
                Block: <strong className="text-slate-800">{student.block_name}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <span className="text-[10px] text-slate-400 block">विद्यार्थी का नाम:</span>
                <span className="font-bold text-slate-900 text-xs block truncate" title={student.student_name_marksheet}>
                  {student.student_name_marksheet}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">पिता का नाम:</span>
                <span className="font-medium text-slate-800 block truncate" title={student.father_name || '-'}>
                  {student.father_name || 'N/A in Excel'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">स्कूल का नाम:</span>
                <span className="font-medium text-slate-800 block truncate" title={student.school_name}>
                  {student.school_name}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">UDISE Code:</span>
                <span className="font-mono font-medium text-slate-800 block">
                  {student.udise_code}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">कक्षा व वर्ग:</span>
                <span className="font-medium text-slate-800 block">
                  Class {student.class_name} ({student.section || 'A'})
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">पेन नंबर (PEN):</span>
                <span className="font-mono font-semibold text-blue-900 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 inline-block">
                  {student.student_pen_number}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">CLUSTER:</span>
                <span className="font-medium text-slate-800 block truncate" title={student.sankul_name}>
                  {student.sankul_name}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">श्रेणी:</span>
                <span className="font-medium text-slate-800 block">
                  {student.category || '-'}
                </span>
              </div>
            </div>
          </div>

          {isOperatorMode && (
            <div className="bg-teal-50 border border-teal-300 text-teal-900 px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center space-x-2">
                <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  <strong>View-Only Mode (केवल देखने हेतु):</strong> छात्र व सर्वे विवरण केवल देखने के लिए है। नीचे अपना <strong>Operator&apos;s Remark</strong> जोड़ें।
                </span>
              </div>
              <span className="text-[11px] font-mono bg-white border border-teal-200 px-2 py-0.5 rounded shrink-0">
                ID: {currentUser?.operatorId}
              </span>
            </div>
          )}

          <fieldset
            disabled={isOperatorMode}
            className={isOperatorMode ? 'space-y-4 pointer-events-none select-text opacity-95' : 'space-y-4'}
          >
          {/* PRIMARY QUESTION: क्या विद्यार्थी की APAAR ID बन गई है? */}
          <div className="bg-gradient-to-r from-blue-50 via-indigo-50/50 to-blue-50 border-2 border-blue-300 rounded-xl p-4 sm:p-5 shadow-xs transition-all">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3.5 pb-2.5 border-b border-blue-200/80">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-xs font-black text-sm">
                  ?
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-1.5 flex-wrap">
                    <span>क्या विद्यार्थी की APAAR ID बन गई है?</span>
                    <span className="text-rose-500 font-bold">*</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 font-medium">
                    (Has the student's APAAR ID been generated?)
                  </p>
                </div>
              </div>

              {isApaarGenerated && (
                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full self-start sm:self-auto border ${
                  isApaarGenerated === 'YES'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}>
                  {isApaarGenerated === 'YES' ? '✓ स्थिति: हाँ (APAAR ID बन गई है)' : 'स्थिति: नहीं (लंबित - पूरा फॉर्म खुला है)'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* BUTTON 1: हाँ (YES) - Direct Submit */}
              <button
                type="button"
                onClick={handleDirectSubmitApaarYes}
                disabled={isSaving}
                className={`group relative p-3.5 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center space-x-3 active:scale-[0.99] ${
                  isApaarGenerated === 'YES'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-3 ring-emerald-300'
                    : 'bg-white hover:bg-emerald-50/80 border-slate-300 hover:border-emerald-500 text-slate-800 shadow-2xs'
                }`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isApaarGenerated === 'YES' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700 group-hover:bg-emerald-200'
                }`}>
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-2 flex-wrap">
                    <span className={`text-sm sm:text-base font-extrabold ${isApaarGenerated === 'YES' ? 'text-white' : 'text-emerald-800'}`}>
                      हाँ (YES)
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isApaarGenerated === 'YES' ? 'bg-emerald-800/80 text-emerald-100' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    }`}>
                      ⚡ डायरेक्ट सबमिट
                    </span>
                  </div>
                  <p className={`text-[11px] mt-0.5 leading-snug ${isApaarGenerated === 'YES' ? 'text-emerald-100' : 'text-slate-500'}`}>
                    {isSaving && isApaarGenerated === 'YES' ? 'सहेजा जा रहा है...' : 'APAAR ID बन गई है (क्लिक करते ही तुरंत सबमिट होगा)'}
                  </p>
                </div>
              </button>

              {/* BUTTON 2: नहीं (NO) - Open Full Form */}
              <button
                type="button"
                onClick={handleSelectApaarNo}
                disabled={isSaving}
                className={`group relative p-3.5 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center space-x-3 active:scale-[0.99] ${
                  isApaarGenerated === 'NO'
                    ? 'bg-amber-600 text-white border-amber-700 shadow-md ring-3 ring-amber-300'
                    : 'bg-white hover:bg-amber-50/80 border-slate-300 hover:border-amber-500 text-slate-800 shadow-2xs'
                }`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isApaarGenerated === 'NO' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700 group-hover:bg-amber-200'
                }`}>
                  <Ban className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-2 flex-wrap">
                    <span className={`text-sm sm:text-base font-extrabold ${isApaarGenerated === 'NO' ? 'text-white' : 'text-amber-900'}`}>
                      नहीं (NO)
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isApaarGenerated === 'NO' ? 'bg-amber-800/80 text-amber-100' : 'bg-amber-100 text-amber-900 border border-amber-200'
                    }`}>
                      📋 पूरा फॉर्म खोलें
                    </span>
                  </div>
                  <p className={`text-[11px] mt-0.5 leading-snug ${isApaarGenerated === 'NO' ? 'text-amber-100' : 'text-slate-500'}`}>
                    लंबित है (आधार, दस्तावेज़ व लंबित रहने का कारण दर्ज करें)
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* GUIDANCE MESSAGE WHEN NOT SELECTED */}
          {isApaarGenerated === null && (
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-6 text-center text-slate-500 space-y-2 animate-in fade-in duration-150">
              <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 mx-auto flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-800">
                कृपया ऊपर दिए गए विकल्प में से चुनें:
              </p>
              <p className="text-[11px] text-slate-600 max-w-md mx-auto leading-relaxed">
                यदि विद्यार्थी की <strong>APAAR ID बन गई है</strong>, तो <strong>"हाँ (YES)"</strong> पर क्लिक करें — यह तुरंत डायरेक्ट सबमिट हो जाएगा।<br />
                यदि APAAR ID अभी <strong>नहीं बनी है</strong>, तो <strong>"नहीं (NO)"</strong> पर क्लिक करें — पूरा सर्वेक्षण फॉर्म नीचे खुल जाएगा।
              </p>
            </div>
          )}

          {/* CONFIRMATION MESSAGE WHEN YES IS SELECTED */}
          {isApaarGenerated === 'YES' && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 sm:p-5 text-emerald-900 space-y-2 animate-in fade-in duration-150 shadow-2xs">
              <div className="flex items-start space-x-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-emerald-900">
                    विद्यार्थी की APAAR ID बन चुकी है (APAAR ID Generated - Survey Completed)
                  </h4>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    इस विद्यार्थी का सर्वेक्षण पूर्ण रूप से दर्ज कर दिया गया है।<br />
                    यदि आप इस विद्यार्थी का विवरण या लंबित रहने का कारण बदलना चाहते हैं, तो ऊपर <strong>"नहीं (NO)"</strong> पर क्लिक करके पूरा फॉर्म खोल सकते हैं।
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: FULL SURVEY FORM (ONLY WHEN 'नहीं' IS SELECTED) */}
          {isApaarGenerated === 'NO' && (
            <div className="bg-white border-2 border-blue-200 rounded-lg p-4 space-y-4 shadow-xs animate-in fade-in duration-150">
              <div className="border-b border-blue-100 pb-2 flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-blue-900 uppercase tracking-wider flex items-center space-x-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-700"></span>
                  <span>APAAR Pending Verification & Survey Details</span>
                </span>
                <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                  * सभी फ़ील्ड भरना अनिवार्य है (All Fields Mandatory)
                </span>
              </div>

            {/* 1. AADHAAR AVAILABILITY & VERIFICATION (आधार उपलब्धता व सत्यापन) - SABSE PAHLE */}
            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-lg border border-slate-200 space-y-3">
              {/* FIELD 1: Is AADHAAR Provided */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
                    <span className="w-4 h-4 rounded-full bg-blue-700 text-white text-[10px] font-bold flex items-center justify-center">1</span>
                    <span>Is AADHAAR Provided ? <span className="text-rose-500 font-bold">*</span></span>
                    <span className="text-slate-500 font-normal text-[11px]">(आधार उपलब्ध कराया गया है?)</span>
                  </label>
                  {isAadhaarProvided && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      isAadhaarProvided === 'YES' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {isAadhaarProvided}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsAadhaarProvided('YES')}
                    className={`py-2 sm:py-1.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                      isAadhaarProvided === 'YES'
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs ring-2 ring-emerald-300'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>YES (हाँ)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAadhaarProvided('NO')}
                    className={`py-2 sm:py-1.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                      isAadhaarProvided === 'NO'
                        ? 'bg-rose-600 text-white border-rose-700 shadow-2xs ring-2 ring-rose-300'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-rose-50'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>NO (नहीं)</span>
                  </button>
                </div>
              </div>

              {/* FIELD 2: Is AADHAAR Verified */}
              <div className="space-y-1.5 pt-2.5 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
                    <span className="w-4 h-4 rounded-full bg-blue-700 text-white text-[10px] font-bold flex items-center justify-center">2</span>
                    <span>Is AADHAAR Verified ? <span className="text-rose-500 font-bold">*</span></span>
                    <span className="text-slate-500 font-normal text-[11px]">(आधार सत्यापित है?)</span>
                  </label>
                  {isAadhaarVerified && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      isAadhaarVerified === 'YES' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {isAadhaarVerified}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsAadhaarVerified('YES')}
                    className={`py-2 sm:py-1.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                      isAadhaarVerified === 'YES'
                        ? 'bg-blue-600 text-white border-blue-700 shadow-2xs ring-2 ring-blue-300'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>YES (सत्यापित है)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAadhaarVerified('NO')}
                    className={`py-2 sm:py-1.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                      isAadhaarVerified === 'NO'
                        ? 'bg-amber-600 text-white border-amber-700 shadow-2xs ring-2 ring-amber-300'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>NO (सत्यापित नहीं है)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2. NAME SECTION */}
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-3">
              <label className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
                <User className="w-4 h-4 text-blue-700" />
                <span>Name (विद्यार्थी का नाम) <span className="text-rose-500 font-bold">*</span></span>
              </label>

              <div className={`grid grid-cols-1 ${isAadhaarProvided === 'NO' ? '' : 'sm:grid-cols-2'} gap-3`}>
                {/* Marksheet-wise Name */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Marksheet-wise Name <span className="text-rose-500 font-bold">*</span> <span className="text-slate-400 font-normal">(मार्कशीट अनुसार)</span>:
                  </label>
                  <input
                    type="text"
                    value={studentNameMarksheet}
                    onChange={(e) => handleMarksheetNameChange(e.target.value)}
                    placeholder="मार्कशीट के अनुसार नाम..."
                    className="w-full bg-white border border-slate-300 rounded-md py-1.5 px-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Aadhaar-wise Name (Hidden if Aadhaar not provided) */}
                {isAadhaarProvided !== 'NO' && (
                  <div className="animate-in fade-in duration-150">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Aadhaar-wise Name <span className="text-rose-500 font-bold">*</span> <span className="text-slate-400 font-normal">(आधार अनुसार)</span>:
                    </label>
                    <input
                      type="text"
                      value={studentNameAadhaar}
                      onChange={(e) => handleAadhaarNameChange(e.target.value)}
                      placeholder="आधार कार्ड के अनुसार नाम..."
                      className="w-full bg-white border border-slate-300 rounded-md py-1.5 px-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 3. DATE OF BIRTH (D.O.B.) SECTION */}
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-3">
              <label className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
                <Calendar className="w-4 h-4 text-blue-700" />
                <span>Date of Birth (D.O.B. / जन्मतिथि) <span className="text-rose-500 font-bold">*</span></span>
              </label>

              <div className={`grid grid-cols-1 ${isAadhaarProvided === 'NO' ? '' : 'sm:grid-cols-2'} gap-3`}>
                {/* Marksheet-wise DOB */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Marksheet-wise DOB <span className="text-rose-500 font-bold">*</span> <span className="text-slate-400 font-normal">(मार्कशीट अनुसार)</span>:
                  </label>
                  <input
                    type="text"
                    value={dobMarksheet}
                    onChange={(e) => handleMarksheetDobChange(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="w-full bg-white border border-slate-300 rounded-md py-1.5 px-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Aadhaar-wise DOB (Hidden if Aadhaar not provided) */}
                {isAadhaarProvided !== 'NO' && (
                  <div className="animate-in fade-in duration-150">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Aadhaar-wise DOB <span className="text-rose-500 font-bold">*</span> <span className="text-slate-400 font-normal">(आधार अनुसार)</span>:
                    </label>
                    <input
                      type="text"
                      value={dobAadhaar}
                      onChange={(e) => handleAadhaarDobChange(e.target.value)}
                      placeholder="DD/MM/YYYY"
                      className="w-full bg-white border border-slate-300 rounded-md py-1.5 px-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 4. FATHER'S NAME & DISTRICT NAME */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Father's Name */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <label className="block text-xs font-bold text-slate-900 mb-1 flex items-center space-x-1.5">
                  <User className="w-3.5 h-3.5 text-blue-700" />
                  <span>Father's Name (पिता का नाम) <span className="text-rose-500 font-bold">*</span></span>
                </label>
                <input
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="पिता का नाम दर्ज करें..."
                  className="w-full bg-white border border-slate-300 rounded-md py-1.5 px-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* District Name */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <label className="block text-xs font-bold text-slate-900 mb-1 flex items-center space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-700" />
                  <span>District Name (जिला) <span className="text-rose-500 font-bold">*</span></span>
                </label>
                <input
                  type="text"
                  value={districtName}
                  onChange={(e) => setDistrictName(e.target.value)}
                  placeholder="जिले का नाम (जैसे Dantewada)..."
                  className="w-full bg-white border border-slate-300 rounded-md py-1.5 px-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* 5. DOCUMENTS AVAILABILITY */}
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
                  <Files className="w-4 h-4 text-blue-700" />
                  <span>Documents Availability (दस्तावेज़ उपलब्धता) <span className="text-rose-500 font-bold">*</span></span>
                </label>
                {documentsAvailable && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    documentsAvailable === 'YES' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}>
                    {documentsAvailable === 'YES'
                      ? (documentType ? `उपलब्ध: ${documentType.split('(')[0].trim()}` : 'Available (उपलब्ध)')
                      : 'Not Available (अनुपलब्ध)'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setDocumentsAvailable('YES')}
                  className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                    documentsAvailable === 'YES'
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50 hover:border-emerald-300'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>YES (हाँ - दस्तावेज़ उपलब्ध हैं)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDocumentsAvailable('NO');
                    setDocumentType('');
                  }}
                  className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                    documentsAvailable === 'NO'
                      ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-rose-50 hover:border-rose-300'
                  }`}
                >
                  <Ban className="w-4 h-4" />
                  <span>NO (नहीं - दस्तावेज़ उपलब्ध नहीं हैं)</span>
                </button>
              </div>

              {/* Dropdown when YES is selected */}
              {documentsAvailable === 'YES' && (
                <div className="pt-2 border-t border-slate-200 animate-in fade-in duration-150 space-y-1">
                  <label className="block text-[11px] font-bold text-slate-800 flex items-center justify-between">
                    <span>उपलब्ध दस्तावेज़ का प्रकार (Select Document Type): <span className="text-rose-500 font-bold">*</span></span>
                    {documentType && (
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                        चयनित: {documentType.split('(')[0].trim()}
                      </span>
                    )}
                  </label>
                  <select
                    value={documentType}
                    onChange={(e) => setDocumentType(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-md py-1.5 px-2.5 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 shadow-2xs"
                  >
                    <option value="">-- उपलब्ध दस्तावेज़ चुनें (Select Document) --</option>
                    <option value="मार्कशीट (Marksheet)">मार्कशीट (Marksheet)</option>
                    <option value="जन्म प्रमाण पत्र (Birth Certificate)">जन्म प्रमाण पत्र (Birth Certificate)</option>
                    <option value="दोनों उपलब्ध हैं (Both - Marksheet & Birth Certificate)">दोनों उपलब्ध हैं (Both - Marksheet & Birth Certificate)</option>
                  </select>
                </div>
              )}
            </div>

            {/* 6. REASON FOR NOT GENERATED APAAR ID (अपार आईडी नहीं बनने का कारण) */}
            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-lg border border-slate-200">
              {isAllMatchedAndYes ? (
                <div className="animate-in fade-in duration-150">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-start space-x-2.5 text-xs text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">सभी विवरण सत्यापित एवं मिलान पूर्ण (All Details Matched & Verified)</span>
                      <p className="text-[11px] text-emerald-700 mt-0.5">
                        नाम, जन्मतिथि, आधार एवं दस्तावेज़ सत्यापित हैं। अपार आईडी लंबित रहने का कोई कारण नहीं है।
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 animate-in fade-in duration-150">
                  <label className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span>Reason For Not Generated Apaar Id <span className="text-rose-500 font-bold">*</span></span>
                    <span className="text-slate-500 font-normal text-[11px]">(अपार आईडी नहीं बनने का कारण)</span>
                  </label>

                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-md py-2 px-3 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 shadow-2xs"
                  >
                    <option value="">-- कारण चुनें (Select Reason) --</option>
                    {SURVEY_REASONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Remarks (Shown only when UDISE portal entry reasons are selected) */}
            {shouldShowRemarks && (
              <div className="bg-slate-50 p-3 sm:p-3.5 rounded-lg border border-slate-200 animate-in fade-in duration-150 space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700">
                  रिमार्क्स / टिप्पणी (Remarks) <span className="text-rose-500 font-bold">*</span>:
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="यू-डाइस (UDISE) या फील्ड सत्यापन संबंधी टिप्पणी लिखें..."
                  className="w-full bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 font-medium"
                />
              </div>
            )}

            {/* Surveyor details */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
              <span>सर्वेयर: <strong className="text-slate-700">{currentUser?.name || 'Surveyor'}</strong></span>
              <span>दिनांक: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
            </div>

          </div>
          )}
          </fieldset>

          {/* OPERATOR'S REMARK SECTION (Only for OPERATOR_USER) */}
          {isOperatorMode && (
            <div className="bg-teal-50/60 border-2 border-teal-300 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-teal-200 pb-2.5">
                <div className="flex items-center space-x-2">
                  <MessageSquarePlus className="w-4 h-4 text-teal-700 shrink-0" />
                  <h4 className="text-sm font-bold text-teal-950">
                    Operator&apos;s Remark (ऑपरेटर रिमार्क) <span className="text-rose-500">*</span>
                  </h4>
                </div>
                <span className="text-[11px] text-teal-800 font-medium">
                  Operator: <strong>{currentUser?.name}</strong> ({currentUser?.operatorId})
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OPERATOR_REMARK_OPTIONS.map((option) => {
                  const isSelected = selectedOperatorOptions.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleOperatorOption(option)}
                      aria-pressed={isSelected}
                      className={`text-left px-3 py-2 rounded-lg border text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:border-teal-400'
                      }`}
                    >
                      <span className="leading-snug">{option}</span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-white text-teal-700 border-white'
                            : 'bg-slate-50 border-slate-300'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="operatorAdditionalNote" className="block text-xs font-semibold text-slate-700 mb-1">
                  अतिरिक्त टिप्पणी / नोट (Optional)
                </label>
                <textarea
                  id="operatorAdditionalNote"
                  rows={2}
                  value={operatorAdditionalNote}
                  onChange={(e) => setOperatorAdditionalNote(e.target.value)}
                  placeholder="यदि कोई अतिरिक्त जानकारी लिखनी हो तो यहाँ दर्ज करें..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                />
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 border-t border-slate-200 px-3.5 sm:px-5 py-2.5 sm:py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0 shadow-[0_-4px_10px_rgba(0,0,0,0.04)]">
          
          {/* Prev / Next Student in Modal */}
          <div className="flex items-center space-x-1.5 w-full sm:w-auto justify-between sm:justify-start">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="flex-1 sm:flex-none text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed px-3 py-2 sm:py-1.5 rounded-lg flex items-center justify-center space-x-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>पिछला (Prev)</span>
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="flex-1 sm:flex-none text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed px-3 py-2 sm:py-1.5 rounded-lg flex items-center justify-center space-x-1 cursor-pointer"
            >
              <span>अगला (Next)</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Save / Close buttons */}
          <div className="flex items-center space-x-1.5 sm:space-x-2 w-full sm:w-auto justify-end flex-wrap gap-y-1.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none text-xs font-semibold text-slate-600 hover:text-slate-800 px-3 sm:px-3.5 py-2.5 sm:py-2 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer text-center"
            >
              Close (बंद करें)
            </button>
            
            {isOperatorMode ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSaveOperatorRemark(false)}
                  disabled={isSaving}
                  className="flex-1 sm:flex-none bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white text-xs font-bold px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-lg shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'सहेजा जा रहा है...' : 'Save Remark'}</span>
                </button>

                {hasNext && (
                  <button
                    type="button"
                    onClick={() => handleSaveOperatorRemark(true)}
                    disabled={isSaving}
                    className="w-full sm:w-auto bg-teal-900 hover:bg-teal-950 text-white text-xs font-bold px-4 py-2.5 sm:py-2 rounded-lg shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <span>Save &amp; Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            ) : (
              <>
            {isApaarGenerated === 'NO' && (
              <>
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  disabled={isSaving}
                  className="flex-1 sm:flex-none bg-slate-800 hover:bg-slate-900 active:bg-slate-950 text-white text-xs font-bold px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-lg shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'सहेजा जा रहा है...' : 'Save (सहेजें)'}</span>
                </button>

                {hasNext && (
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    disabled={isSaving}
                    className="w-full sm:w-auto bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white text-xs font-bold px-4 py-2.5 sm:py-2 rounded-lg shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <span>Save & Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}

            {isApaarGenerated === 'YES' && (
              <button
                type="button"
                onClick={handleDirectSubmitApaarYes}
                disabled={isSaving}
                className="flex-1 sm:flex-none bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white text-xs font-bold px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-lg shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isSaving ? 'सहेजा जा रहा है...' : 'पुनः सहेजें (Save APAAR)'}</span>
              </button>
            )}
              </>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};
