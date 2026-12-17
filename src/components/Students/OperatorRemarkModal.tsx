import React, { useState, useEffect } from 'react';
import { Student, OPERATOR_REMARK_OPTIONS } from '../../types/student';
import { formatDobToDDMMYYYY } from '../../lib/dateFormat';
import { useStudents } from '../../context/StudentContext';
import {
  X,
  Save,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  UserCheck,
  AlertCircle,
  Check,
} from 'lucide-react';

interface OperatorRemarkModalProps {
  student: Student;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  hasNext?: boolean;
  hasPrev?: boolean;
}

function parseExistingRemark(rawRemark?: string): {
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
    selected: selected.slice(0, 1),
    note: remainingParts.join(' | '),
  };
}

export const OperatorRemarkModal: React.FC<OperatorRemarkModalProps> = ({
  student,
  onClose,
  onNext,
  onPrev,
  hasNext = false,
  hasPrev = false,
}) => {
  const { updateOperatorRemark, currentUser } = useStudents();

  const [selectedOptions, setSelectedOptions] = useState<string[]>(() =>
    parseExistingRemark(student.operator_remark).selected
  );
  const [additionalNote, setAdditionalNote] = useState<string>(() =>
    parseExistingRemark(student.operator_remark).note
  );
  const [isSaving, setIsSaving] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    const parsed = parseExistingRemark(student.operator_remark);
    setSelectedOptions(parsed.selected);
    setAdditionalNote(parsed.note);
    setSuccessNotice(null);
    setErrorNotice(null);
  }, [student.id, student.operator_remark]);

  const toggleOption = (option: string) => {
    setSelectedOptions((prev) => (prev.includes(option) ? [] : [option]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessNotice(null);
    setErrorNotice(null);

    const combinedParts = [...selectedOptions];
    if (additionalNote.trim()) {
      combinedParts.push(additionalNote.trim());
    }

    if (combinedParts.length === 0) {
      setErrorNotice('कृपया कम से कम एक ऑपरेटर रिमार्क विकल्प चुनें या टिप्पणी दर्ज करें।');
      return;
    }

    setIsSaving(true);
    try {
      const ok = await updateOperatorRemark(student.id, combinedParts.join(' | '));
      if (ok) {
        setSuccessNotice('ऑपरेटर रिमार्क सफलतापूर्वक सेव हो गया।');
      } else {
        setErrorNotice('रिमार्क सेव करने में त्रुटि हुई। कृपया पुनः प्रयास करें।');
      }
    } catch (err: any) {
      setErrorNotice(err?.message || 'रिमार्क सेव करने में त्रुटि हुई।');
    } finally {
      setIsSaving(false);
    }
  };

  const dobMarksheet = formatDobToDDMMYYYY(student.dob_marksheet || '');
  const dobAadhaar = formatDobToDDMMYYYY(student.dob_aadhaar || '');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="operator-remark-modal-title"
    >
      <div className="bg-white w-full max-w-2xl rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Modal Header */}
        <div className="bg-linear-to-r from-teal-800 to-teal-900 text-white px-4 sm:px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="min-w-0 pr-2">
            <div className="flex items-center space-x-2">
              <MessageSquarePlus className="w-4 h-4 text-teal-200 shrink-0" />
              <h3 id="operator-remark-modal-title" className="text-sm sm:text-base font-bold truncate">
                Operator&apos;s Remark (ऑपरेटर रिमार्क)
              </h3>
            </div>
            <p className="text-[11px] text-teal-100 truncate mt-0.5">
              {student.student_name_marksheet} &bull; PEN: {student.student_pen_number}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-teal-700/60 transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Read-only Student Details */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                Student Details (केवल देखने हेतु / Read-Only)
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  student.survey_status === 'SURVEY COMPLETED'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                    : student.survey_status === 'FOLLOW-UP REQUIRED'
                    ? 'bg-amber-50 text-amber-700 border border-amber-300'
                    : student.survey_status === 'RESOLVED'
                    ? 'bg-blue-50 text-blue-700 border border-blue-300'
                    : 'bg-slate-100 text-slate-600 border border-slate-300'
                }`}
              >
                {student.survey_status}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <span className="text-[10px] text-slate-500 block">Student Name (Marksheet)</span>
                <span className="font-semibold text-slate-900">{student.student_name_marksheet || '-'}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Student Name (Aadhaar)</span>
                <span className="font-semibold text-slate-900">{student.student_name_aadhaar || '-'}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">DOB (Marksheet / Aadhaar)</span>
                <span className="font-medium text-slate-800">
                  {dobMarksheet || '-'} / {dobAadhaar || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Father&apos;s Name</span>
                <span className="font-medium text-slate-800">{student.father_name || '-'}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">School &amp; Class</span>
                <span className="font-medium text-slate-800">
                  {student.school_name} (Class {student.class_name} - {student.section || 'A'})
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Block &amp; Cluster</span>
                <span className="font-medium text-slate-800">
                  {student.block_name} &bull; {student.sankul_name}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">APAAR Generated / Aadhaar Status</span>
                <span className="font-medium text-slate-800">
                  APAAR: {student.is_apaar_generated || '-'} &bull; Aadhaar: {student.is_aadhaar_provided || '-'} /{' '}
                  {student.is_aadhaar_verified || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Documents Available</span>
                <span className="font-medium text-slate-800">{student.documents_available || '-'}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] text-slate-500 block">Pending Reason</span>
                <span className="font-medium text-amber-900">
                  {student.apaar_pending_reason || '-'}
                  {student.other_reason ? ` (${student.other_reason})` : ''}
                </span>
              </div>
              {student.remarks && (
                <div className="sm:col-span-2">
                  <span className="text-[10px] text-slate-500 block">School / Surveyor Remarks</span>
                  <span className="font-medium text-slate-800">{student.remarks}</span>
                </div>
              )}
            </div>
          </div>

          {/* Operator Remark Form */}
          <form onSubmit={handleSave} className="space-y-3">
            <div className="flex items-center justify-between bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 text-xs">
              <div className="flex items-center space-x-2 text-teal-900">
                <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  Operator: <strong>{currentUser?.name}</strong> (ID: <strong className="font-mono">{currentUser?.operatorId}</strong>)
                  {currentUser?.blockName ? ` • ${currentUser.blockName}` : ''}
                  {currentUser?.clusterName ? ` (${currentUser.clusterName})` : ''}
                </span>
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 mb-2">
                Operator&apos;s Remark (आवश्यक दस्तावेज़ / रिमार्क चुनें) <span className="text-rose-500">*</span>
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OPERATOR_REMARK_OPTIONS.map((option) => {
                  const isSelected = selectedOptions.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleOption(option)}
                      aria-pressed={isSelected}
                      className={`text-left px-3 py-2 rounded-lg border text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:border-teal-400'
                      }`}
                    >
                      <span className="leading-snug">{option}</span>
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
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
            </div>

            <div>
              <label htmlFor="operatorAdditionalNote" className="block text-xs font-semibold text-slate-700 mb-1">
                अतिरिक्त टिप्पणी / नोट (Optional)
              </label>
              <textarea
                id="operatorAdditionalNote"
                rows={2}
                value={additionalNote}
                onChange={(e) => setAdditionalNote(e.target.value)}
                placeholder="यदि कोई अतिरिक्त जानकारी लिखनी हो तो यहाँ दर्ज करें..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>

            {errorNotice && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center space-x-2 text-rose-800 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorNotice}</span>
              </div>
            )}

            {successNotice && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center space-x-2 text-emerald-800 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{successNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={onPrev}
                  disabled={!hasPrev}
                  className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 rounded-lg border border-slate-300 inline-flex items-center space-x-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  disabled={!hasNext}
                  className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 rounded-lg border border-slate-300 inline-flex items-center space-x-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-teal-400 rounded-lg shadow-sm inline-flex items-center space-x-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Remark'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
